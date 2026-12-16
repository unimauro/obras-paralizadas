"""Construye data/contratistas.json y data/contratistas_meta.json.

Entradas (todas descargadas desde el Mac, guardadas fuera del repo):
  --infobras   dir con <codigo>.json de etl/contratistas_infobras.py (endpoint JSON del mapa de Infobras)
  --adj        dir con adjudicaciones_<año>.csv.gz (CONOSCE/OECE, datos abiertos 2018-2026)
  --conosce    dir con CONSORCIO<año>.xlsx, sancionados.csv, sancionados_multa.csv,
               inhabilitaciones_judiciales.csv, penalidades.csv (CONOSCE/OECE)

Método (resumen; detalle en contratistas_meta.json):
 1. Contratista principal = campo EmpresaContratista de Infobras (lo registra la entidad).
 2. Validación cruzada con SEACE: procesos de objeto "Obra" de CONOSCE cuya descripción cita el CUI de la obra.
    Si el nombre de Infobras coincide (similitud >= 0.88) con el adjudicatario -> RUC / código de consorcio.
 3. Si no hay CUI en SEACE: búsqueda por nombre exacto normalizado entre adjudicatarios de obras. Solo se acepta
    si el nombre corresponde a UN solo RUC (personas jurídicas) o, para consorcios (nombres muy repetidos),
    si además coincide la entidad o el monto (+-10 %).
 4. Integrantes de consorcio: archivos CONSORCIO<año> de CONOSCE (código de consorcio -> RUC de miembros).
 5. Sanciones: registro de sancionados del Tribunal de Contrataciones (OECE), multas y inhabilitaciones judiciales,
    por RUC exacto (nunca por nombre, salvo inhabilitaciones judiciales que no traen RUC: no se usan).
"""
import argparse, glob, json, os, re, time, unicodedata
from collections import defaultdict
from difflib import SequenceMatcher

import pandas as pd

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument("--infobras", required=True)
ap.add_argument("--adj", required=True)
ap.add_argument("--conosce", required=True)
ap.add_argument("--hoy", default=time.strftime("%Y-%m-%d"))
ap.add_argument("--cruce-lista", default=None, help="opcional: JSON privado (fuera del repo) con nombres a cruzar")
ap.add_argument("--cruce-out", default=None, help="opcional: salida privada del cruce (fuera del repo); nunca en data/")
args = ap.parse_args()
HOY = args.hoy.replace("-", "")

INFOBRAS_API = "https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/MapaEstadistico/Obra?codigo={}&estado="
INFOBRAS_WEB = "https://infobras.contraloria.gob.pe/InfobrasWeb/"
CONOSCE_BASE = "https://conosce.osce.gob.pe/buscador/assets/67ae6c4a/reportes/"

# ---------------------------------------------------------------- utilidades
SUFIJOS = [(r"\bS\.?\s?A\.?\s?C\.?\b", "SAC"), (r"\bS\.?\s?R\.?\s?L\.?\b", "SRL"), (r"\bE\.?\s?I\.?\s?R\.?\s?L\.?\b", "EIRL"),
           (r"\bS\.?\s?A\.?\s?A\.?\b", "SAA"), (r"\bS\.?\s?A\.?(?=\s|$)", "SA"),
           (r"SOCIEDAD ANONIMA CERRADA", "SAC"), (r"SOCIEDAD ANONIMA ABIERTA", "SAA"), (r"SOCIEDAD ANONIMA", "SA"),
           (r"SOCIEDAD COMERCIAL DE RESPONSABILIDAD LIMITADA", "SRL"),
           (r"EMPRESA INDIVIDUAL DE RESPONSABILIDAD LIMITADA", "EIRL")]


def norm(s):
    if s is None:
        return ""
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().upper()
    s = s.replace("&", " Y ")
    for pat, rep in SUFIJOS:
        s = re.sub(pat, rep, s)
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    s = re.sub(r"\bCONSORCIOC\b", "CONSORCIO", s)
    return re.sub(r"\s+", " ", s).strip()


def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    return SequenceMatcher(None, a, b).ratio()


def tipo_id(ruc, nombre=""):
    r = str(ruc or "")
    if re.fullmatch(r"20\d{9}", r):
        return "empresa"
    if re.fullmatch(r"10\d{9}", r):
        return "persona_natural"
    if re.fullmatch(r"1[57]\d{9}", r):
        return "persona_natural"
    if re.fullmatch(r"99\d{9}", r):
        return "no_domiciliado"
    if r and re.fullmatch(r"\d{1,9}", r):
        return "consorcio"
    nn = norm(nombre)
    if nn.startswith("CONSORCIO") and not re.search(r"\b(SAC|SRL|EIRL|SA|SAA)$", nn):
        return "consorcio"
    if re.search(r"\b(SAC|SRL|EIRL|SA|SAA|LTDA|LIMITED|CORPORATION|SUCURSAL|SRLTDA|COMPANY|CO LTD)\b", nn):
        return "empresa_sin_ruc"
    return "desconocido"


def fnum(x):
    try:
        return float(x)
    except Exception:  # noqa
        return None


def fecha_dmy(s):
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", str(s or ""))
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else None


# ---------------------------------------------------------------- obras
obras = json.load(open(os.path.join(REPO, "data", "obras.json"), encoding="utf-8"))
contrata = [o for o in obras if o["modalidad"] == "Contrata"]

# ---------------------------------------------------------------- CONOSCE adjudicaciones (Obra y Consultoría de Obra)
fr = []
for f in sorted(glob.glob(os.path.join(args.adj, "adjudicaciones_20*.csv.gz"))):
    a = pd.read_csv(f, dtype=str)
    fr.append(a[a.objeto.isin(["Obra", "Consultoría de Obra"])])
adj = pd.concat(fr, ignore_index=True)
adj["monto"] = pd.to_numeric(adj.monto_adjudicado_item, errors="coerce")
adj["pnorm"] = adj.proveedor.map(norm)
adj_years = sorted(adj.anio.dropna().unique().tolist())
txt = adj.descripcion.fillna("") + " " + adj.descripcion_item.fillna("")
cui_idx = defaultdict(set)
for i, t in zip(adj.index, txt):
    for m in re.findall(r"(?<!\d)(2\d{6})(?!\d)", t):
        cui_idx[m].add(i)
obra_adj = adj[adj.objeto == "Obra"]
name_idx = defaultdict(list)
for i, n in zip(obra_adj.index, obra_adj.pnorm):
    name_idx[n].append(i)
# nombre por RUC (para cuando Infobras guarda un RUC en vez de nombre)
ruc_nombre = dict(zip(adj.ruc_proveedor, adj.proveedor))

# ---------------------------------------------------------------- consorcios
miembros = defaultdict(dict)  # codigo consorcio -> {ruc_miembro: nombre}
cons_nombre = {}
for f in sorted(glob.glob(os.path.join(args.conosce, "CONSORCIO20*.xlsx"))):
    c = pd.read_excel(f, dtype=str)
    for r in c.itertuples(index=False):
        code, cn, rm, mn = str(r[1]).strip(), r[2], str(r[3]).strip(), r[4]
        miembros[code][rm] = mn
        cons_nombre[code] = cn
        ruc_nombre.setdefault(rm, mn)

# ---------------------------------------------------------------- sanciones (por RUC)
def leer_psv(path, col_texto):
    """CSV con '|' (latin-1). Algunos textos libres contienen '|': las sobras se devuelven a la columna de texto."""
    with open(path, encoding="latin-1", newline="") as fh:
        lines = fh.read().splitlines()
    head = lines[0].split("|")
    n, t = len(head), head.index(col_texto)
    rows = []
    for ln in lines[1:]:
        if not ln.strip():
            continue
        p = ln.split("|")
        if len(p) > n:
            tail = n - t - 1
            p = p[:t] + ["|".join(p[t:len(p) - tail])] + (p[len(p) - tail:] if tail else [])
        p += [""] * (n - len(p))
        rows.append(p)
    return pd.DataFrame(rows, columns=head).fillna("")


sanc = defaultdict(list)
s1 = leer_psv(os.path.join(args.conosce, "sancionados.csv"), "DE_MOTIVO_INFRACCION")
for r in s1.itertuples(index=False):
    ff = r.FECHA_FIN
    sanc[r.RUC].append({
        "tipo": "inhabilitación", "resolucion": r.NUMERO_RESOLUCION, "inicio": r.FECHA_INICIO, "fin": ff,
        "vigente": ff != "" and ff >= HOY and r.FECHA_INICIO <= HOY, "sin_fin": ff == "", "motivo": r.DE_MOTIVO_INFRACCION.strip(),
        "fuente": "sancionados.csv"})
s2 = leer_psv(os.path.join(args.conosce, "sancionados_multa.csv"), "DE_MOTIVO_INFRACCION")
for r in s2.itertuples(index=False):
    ff = r.FECHA_FIN
    sanc[r.RUC].append({
        "tipo": "multa", "resolucion": r.NUMERO_RESOLUCION, "inicio": r.FECHA_INICIO, "fin": ff,
        "vigente": ff != "" and ff >= HOY and r.FECHA_INICIO <= HOY, "sin_fin": ff == "", "motivo": r.DE_MOTIVO_INFRACCION.strip(),
        "monto": fnum(r.MONTO), "fuente": "sancionados_multa.csv"})
corte_sanc = (lambda c: f"{c[:4]}-{c[4:6]}-{c[6:]}")(s1.FECHA_CORTE.max())
pen = leer_psv(os.path.join(args.conosce, "penalidades.csv"), "DESCRIPCION/MOTIVO")
pen_obra = pen[pen["OBJETO CONTRATO"].str.contains("Obra", case=False)]
pen_count = pen_obra.groupby("RUC CONTRATISTA").size().to_dict()
pen_monto = pen_obra.assign(m=pd.to_numeric(pen_obra.MONTO.str.replace(",", ""), errors="coerce")).groupby("RUC CONTRATISTA").m.sum().to_dict()


def sanciones_de(ruc):
    out = []
    for s in sanc.get(ruc, []):
        mot = s["motivo"]
        out.append({**s, "motivo": mot[:260] + ("…" if len(mot) > 260 else "")})
    out.sort(key=lambda s: s["inicio"], reverse=True)
    return out



# ---------------------------------------------------------------- cruce privado opcional (no se publica)
# Lista de nombres a cruzar, en un JSON FUERA del repo ({"empresas": [...]}) vía --cruce-lista; resultado solo a --cruce-out.
CRUCE_N = {}


def norm_cruce(x):
    x = norm(x)
    x = re.sub(r"\bSUCURSAL( DEL?)?( EN EL)? PERU\b", "", x)
    x = re.sub(r"\b(SA|SAC|SRL|EIRL|SAA|S A|LTDA)\b", "", x)
    return re.sub(r"\s+", " ", x).strip()


if args.cruce_lista and os.path.exists(args.cruce_lista):
    CRUCE_N = {norm_cruce(c): c for c in json.load(open(args.cruce_lista, encoding="utf-8")).get("empresas", [])}


def cruce_match(nombre, exacto=True):
    n = norm_cruce(nombre)
    if not n or not CRUCE_N:
        return None
    if n in CRUCE_N:
        return CRUCE_N[n]
    if not exacto:
        for k, v in CRUCE_N.items():
            if len(k) >= 10 and re.search(r"\b" + re.escape(k) + r"\b", n):
                return v
    return None


# ---------------------------------------------------------------- por obra
def _s(v):
    return None if v is None or (isinstance(v, float) and v != v) else v


def fila_adj(i):
    r = adj.loc[i].map(_s)
    return {"ruc": r.ruc_proveedor, "nombre": r.proveedor, "objeto": r.objeto, "proceso": r.proceso,
            "monto": None if r.monto is None else round(float(r.monto), 2), "moneda": r.moneda,
            "fecha_buenapro": r.fecha_buenapro, "anio": r.anio}


def corta(s):
    return {k: s[k] for k in ("ruc", "nombre", "proceso", "monto", "fecha_buenapro", "anio")}


registros = []
fuente_cnt = defaultdict(int)
for o in contrata:
    cod = o["infobras"]
    p = os.path.join(args.infobras, f"{int(cod)}.json") if cod else None
    ib = json.load(open(p, encoding="utf-8")) if p and os.path.exists(p) else None
    res = (ib or {}).get("Result") or {}
    nombre_ib = (res.get("EmpresaContratista") or "").strip()
    rec = {
        "n": o["n"], "infobras": cod, "cui": o["cui"], "obra": o["obra"], "entidad": o["entidad"], "nivel": o["nivel"],
        "dep": o["dep"], "costo_et": o.get("costo_et"), "costo_act": o["costo_act"], "saldo_inv": o["saldo_inv"], "avance": o["avance"],
        "causal": o["causal"], "anio_inicio": o["anio_inicio"],
        "infobras_consultado": bool(ib), "infobras_estado": res.get("Estado"),
        "contratista_infobras": nombre_ib or None,
        "monto_contrato": fnum(res.get("MontoSoles_Contrato")),
        "fecha_inicio_contrato": fecha_dmy(res.get("FechaInicio")), "fecha_fin_contrato": fecha_dmy(res.get("FechaFin")),
        "fuentes": [],
    }
    if ib:
        rec["fuentes"].append("infobras")  # URL: meta.fuentes[id=infobras].patron; fecha en meta.generado
    # RUC guardado como nombre
    ruc = cod_cons = None
    nombre = nombre_ib
    if re.fullmatch(r"\d{11}", nombre_ib):
        ruc = nombre_ib
        nombre = ruc_nombre.get(ruc) or nombre_ib
    # SEACE por CUI
    seace = [fila_adj(i) for i in sorted(cui_idx.get(str(o["cui"]), []))]
    seace_obra = [s for s in seace if s["objeto"] == "Obra" and s["ruc"]]
    seace_cons = [s for s in seace if s["objeto"] == "Consultoría de Obra" and s["ruc"]]
    metodo = None
    rec["difiere_seace"] = False
    if nombre and not ruc and seace_obra:
        best = max(seace_obra, key=lambda s: sim(nombre, s["nombre"]))
        if sim(nombre, best["nombre"]) >= 0.88:
            ruc, metodo = best["ruc"], "infobras+seace_cui"
        else:
            rec["difiere_seace"] = True  # SEACE adjudicó obra(s) con ese CUI a otro(s) proveedor(es)
    if ruc and not metodo:
        metodo = "infobras_ruc"
    if nombre and not ruc:  # nombre exacto en todo SEACE-obras
        cands = name_idx.get(norm(nombre), [])
        rucs = {adj.at[i, "ruc_proveedor"] for i in cands}
        if len(rucs) == 1 and tipo_id(next(iter(rucs)), nombre) in ("empresa", "persona_natural", "otro_ruc"):
            ruc, metodo = next(iter(rucs)), "infobras+seace_nombre_unico"
        elif cands:
            ok = [i for i in cands if norm(adj.at[i, "entidad"]) == norm(o["entidad"]) or (
                rec["monto_contrato"] and adj.at[i, "monto"] == adj.at[i, "monto"]
                and abs(adj.at[i, "monto"] - rec["monto_contrato"]) <= 0.10 * rec["monto_contrato"])]
            rk = {adj.at[i, "ruc_proveedor"] for i in ok}
            if len(rk) == 1:
                ruc, metodo = next(iter(rk)), "infobras+seace_nombre_entidad_o_monto"
    if not nombre and seace_obra:  # Infobras vacío: usar SEACE por CUI si hay un solo adjudicatario de obra
        rk = {s["ruc"] for s in seace_obra}
        if len(rk) == 1:
            s0 = seace_obra[0]
            ruc, nombre, metodo = s0["ruc"], s0["nombre"], "seace_cui_unico"
    if not nombre:
        metodo = "no_identificado"
    elif not metodo:
        metodo = "solo_infobras"
    tipo = tipo_id(ruc, nombre)
    if tipo == "consorcio" and ruc and not re.fullmatch(r"\d{11}", ruc):
        cod_cons, ruc = ruc, None
    rec.update({"contratista": nombre or None, "ruc": ruc, "codigo_consorcio": cod_cons, "tipo": tipo if nombre else None,
                "metodo": metodo})
    if cod_cons and cod_cons in miembros:
        rec["consorciados"] = [{"ruc": k, "nombre": v, "tipo": tipo_id(k, v)} for k, v in sorted(miembros[cod_cons].items())]
    else:
        rec["consorciados"] = []
    # otros adjudicatarios SEACE del mismo CUI (p. ej. saldo de obra) y consultorías (posible supervisión)
    rec["seace_otros_obra"] = [corta(s) for s in seace_obra if s["ruc"] not in (ruc, cod_cons)][:6]
    rec["seace_consultoria"] = [corta(s) for s in seace_cons][:6]
    if seace:
        rec["fuentes"].append("adj")
    # sanciones del contratista y de sus consorciados
    s_ids = ([ruc] if ruc else []) + [m["ruc"] for m in rec["consorciados"]]
    # resumen por RUC (el detalle completo va en empresas_integrantes)
    rec["sanciones"] = {r: {"n": len(sanc[r]), "vigentes": sum(1 for x in sanc[r] if x["vigente"])} for r in s_ids if sanc.get(r)}
    cr = []
    for m in ([{"nombre": nombre, "ruc": ruc}] if ruc else []) + rec["consorciados"]:
        c = cruce_match(m["nombre"])
        if c:
            cr.append({"empresa": m["nombre"], "ruc": m["ruc"], "lista": c, "via": "ruc_verificado"})
    if not cr and nombre:
        c = cruce_match(nombre, exacto=False)
        if c:
            cr.append({"empresa": c, "ruc": None, "lista": c, "via": "mencion_en_nombre"})
    rec["_cruce"] = cr
    fuente_cnt[metodo] += 1
    registros.append(rec)

# ---------------------------------------------------------------- agregados
def clave(rec):
    if rec["ruc"]:
        return "ruc:" + rec["ruc"]
    if rec["codigo_consorcio"]:
        return "cons:" + rec["codigo_consorcio"]
    if rec["tipo"] == "consorcio":  # nombre de consorcio sin código: NO se agrupa (los nombres se repiten entre grupos distintos)
        return "obra:" + str(rec["infobras"])
    return "nom:" + norm(rec["contratista"])


def agrega_contrato(e, rec):
    """Contrato estimado = misma entidad + misma fecha de inicio en Infobras (un contrato puede cubrir varias obras,
    p. ej. un paquete de puentes). Monto del contrato = el mayor registrado para esa clave (no se suma)."""
    if not rec["fecha_inicio_contrato"] and not rec["monto_contrato"]:
        return
    k = (norm(rec["entidad"]), rec["fecha_inicio_contrato"] or f"obra{rec['infobras']}")
    c = e.setdefault("_contratos", {})
    c[k] = max(c.get(k) or 0, rec["monto_contrato"] or 0)


emp = {}
for rec in registros:
    if not rec["contratista"]:
        continue
    k = clave(rec)
    e = emp.setdefault(k, {"clave": k, "nombre": rec["contratista"], "ruc": rec["ruc"], "codigo_consorcio": rec["codigo_consorcio"],
                           "tipo": rec["tipo"], "obras": [], "_metodos": set(), "estados": {}, "costo_et": 0.0, "costo_act": 0.0, "saldo_inv": 0.0, "monto_contrato": 0.0,
                           "n_consorciados": len(rec["consorciados"])})
    e["obras"].append(rec["infobras"])
    e["costo_et"] += fnum(rec["costo_et"]) or 0
    e["costo_act"] += rec["costo_act"] or 0
    e["saldo_inv"] += rec["saldo_inv"] or 0
    agrega_contrato(e, rec)
    e["_metodos"].add(rec["metodo"])
    e["estados"][rec["infobras_estado"] or "sin dato"] = e["estados"].get(rec["infobras_estado"] or "sin dato", 0) + 1

# por empresa integrante (directa o vía consorcio) — solo con RUC verificado
miembro = {}
for rec in registros:
    pares = []
    if rec["ruc"]:
        pares.append((rec["ruc"], rec["contratista"], "directo"))
    for m in rec["consorciados"]:
        pares.append((m["ruc"], m["nombre"], "consorcio:" + (rec["contratista"] or "")))
    for r, n, via in pares:
        e = miembro.setdefault(r, {"ruc": r, "nombre": n, "tipo": tipo_id(r, n), "obras": [], "vias": [],
                                   "costo_et": 0.0, "monto_contrato": 0.0, "costo_act": 0.0, "saldo_inv": 0.0,
                                   "sanciones": sanciones_de(r), "penalidades_obra_n": int(pen_count.get(r, 0)),
                                   "penalidades_obra_monto": round(float(pen_monto.get(r, 0) or 0), 2)})
        if rec["infobras"] in e["obras"]:
            continue
        e["obras"].append(rec["infobras"])
        e["vias"].append(via)
        e["costo_et"] += fnum(rec["costo_et"]) or 0
        agrega_contrato(e, rec)
        e["costo_act"] += rec["costo_act"] or 0
        e["saldo_inv"] += rec["saldo_inv"] or 0

for d in (emp, miembro):
    for e in d.values():
        e["n_obras"] = len(e["obras"])
        cs = e.pop("_contratos", {})
        e["n_contratos_est"] = len(cs)  # contratos estimados: (entidad, fecha de inicio) distintos según Infobras
        e["monto_contrato"] = round(sum(cs.values()), 2)
        if "_metodos" in e:
            m = e.pop("_metodos")
            # verificado = todas sus obras con RUC/código obtenido por CUI, RUC directo o nombre + entidad/monto (no solo nombre)
            e["verificado"] = bool(m) and m <= {"infobras+seace_cui", "infobras_ruc", "seace_cui_unico", "infobras+seace_nombre_entidad_o_monto"}
            e["metodos"] = sorted(m)
        for f in ("costo_et", "costo_act", "saldo_inv", "monto_contrato"):
            if f in e:
                e[f] = round(e[f], 2)

# orden por n.º de obras y luego costo de obra según expediente (NO costo_act: es de la inversión completa)
empresas = sorted(emp.values(), key=lambda e: (-e["n_obras"], -e["costo_et"]))
integrantes = sorted(miembro.values(), key=lambda e: (-e["n_obras"], -e["costo_et"]))

# Cruce privado: solo a --cruce-out (fuera del repo); nunca a data/.
if args.cruce_out:
    json.dump({"generado": args.hoy, "estado": "NO PUBLICAR",
               "obras": [{"infobras": r["infobras"], "obra": r["obra"], "contratista": r["contratista"], "cruce": r["_cruce"]}
                         for r in registros if r["_cruce"]]}, open(args.cruce_out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for r in registros:
    r.pop("_cruce", None)

# ---------------------------------------------------------------- privacidad: personas naturales
# El RUC 10 contiene el DNI; RUC 15/17 también son personas. Infobras además guarda a veces el nombre de una persona sin RUC
# (tipo "desconocido"). En los datos públicos: "Persona natural" sin nombre y RUC enmascarado.
PN_RUC = re.compile(r"^1[057]\d{9}$")
MASK = "10XXXXXXXX"


def es_pn(ruc):
    return bool(ruc) and bool(PN_RUC.match(str(ruc)))


def enmascara(x):
    if isinstance(x, dict):
        if es_pn(x.get("ruc")) or x.get("tipo") in ("persona_natural", "desconocido"):
            pn = es_pn(x.get("ruc")) or x.get("tipo") == "persona_natural"
            etiqueta = "Persona natural" if pn else "Sin tipo identificado (posible persona natural)"
            for k in ("nombre", "contratista", "contratista_infobras"):
                if x.get(k):
                    x[k] = etiqueta
            if es_pn(x.get("ruc")):
                x["ruc"] = MASK
            if "clave" in x:
                x["clave"] = "pn:" + str(id(x))[-6:]
        for v in x.values():
            enmascara(v)
    elif isinstance(x, list):
        for v in x:
            enmascara(v)
    return x


for r in registros:
    r["sanciones"] = {(MASK if es_pn(k) else k): v for k, v in r["sanciones"].items()}
enmascara(registros)
enmascara(empresas)
enmascara(integrantes)

out = {"generado": args.hoy, "obras": registros, "contratistas": empresas, "empresas_integrantes": integrantes}
json.dump(out, open(os.path.join(REPO, "data", "contratistas.json"), "w", encoding="utf-8"), ensure_ascii=False,
          separators=(",", ":"), allow_nan=False)  # NaN no es JSON válido para el navegador

# ---------------------------------------------------------------- meta / cobertura
def cuenta(f, sub=None):
    xs = [r for r in registros if (sub is None or sub(r))]
    return {"total": len(xs), "n": sum(1 for r in xs if f(r))}


gn = lambda r: r["nivel"] == "GOBIERNO NACIONAL"  # noqa
ident = lambda r: bool(r["contratista"])  # noqa
con_id = lambda r: bool(r["ruc"] or r["codigo_consorcio"])  # noqa
total_cost = sum(r["costo_act"] or 0 for r in registros)
meta = {
    "generado": args.hoy,
    "universo": "Obras paralizadas con modalidad de ejecución 'Contrata' en el Anexo 01 del informe de la CGR (corte 30/09/2026)",
    "obras_contrata": len(registros),
    "infobras_consultadas": sum(1 for r in registros if r["infobras_consultado"]),
    "con_nombre_contratista": cuenta(ident),
    "con_nombre_contratista_gn": cuenta(ident, gn),
    "con_ruc_o_codigo": cuenta(con_id),
    "con_consorciados": cuenta(lambda r: bool(r["consorciados"])),
    "costo_cubierto_pct": round(100 * sum(r["costo_act"] or 0 for r in registros if ident(r)) / total_cost, 1) if total_cost else None,
    "costo_et_cubierto_pct": round(100 * sum(fnum(r["costo_et"]) or 0 for r in registros if ident(r)) / (sum(fnum(r["costo_et"]) or 0 for r in registros) or 1), 1),
    "monto_contrato_total": round(sum(r["monto_contrato"] or 0 for r in registros), 2),
    "metodos": dict(fuente_cnt),
    "por_tipo": {t: sum(1 for r in registros if r["tipo"] == t) for t in ("empresa", "empresa_sin_ruc", "persona_natural", "consorcio", "no_domiciliado", "otro_ruc", "desconocido")},
    "infobras_estado": {k: sum(1 for r in registros if r["infobras_estado"] == k) for k in {r["infobras_estado"] for r in registros}},
    "contratistas_distintos": len(empresas),
    "repetidores_2mas": sum(1 for e in empresas if e["n_obras"] >= 2),
    "integrantes_distintos": len(integrantes),
    "integrantes_repetidores_2mas": sum(1 for e in integrantes if e["n_obras"] >= 2),
    "con_sancion_historica": sum(1 for e in integrantes if e["sanciones"]),
    "con_sancion_vigente": sum(1 for e in integrantes if any(s["vigente"] for s in e["sanciones"])),
    # FECHA_FIN vacía en el registro: posiblemente inhabilitación definitiva, no confirmado en el diccionario de datos
    "con_sancion_sin_fin": sum(1 for e in integrantes if any(s.get("sin_fin") for s in e["sanciones"])),
    "corte_sancionados": corte_sanc,
    "difiere_seace": sum(1 for r in registros if r["difiere_seace"]),
    "seace_anios": adj_years,
    "fuentes": [
        {"id": "infobras", "nombre": "Infobras — Contraloría General de la República (endpoint JSON de la ficha resumida del mapa)",
         "url": INFOBRAS_WEB, "patron": INFOBRAS_API.format("<codigo>")},
        {"id": "adj", "nombre": "CONOSCE/OECE — Datos abiertos: adjudicaciones 2018-2026", "url": CONOSCE_BASE + "adjudicaciones/2025/ADJUDICACIONES2025_0.xlsx"},
        {"id": "cons", "nombre": "CONOSCE/OECE — Datos abiertos: consorcios (integrantes) 2018-2026", "url": CONOSCE_BASE + "consorcios/2025/CONSORCIO2025_0.xlsx"},
        {"id": "sanc", "nombre": "OECE — Proveedores sancionados por el Tribunal de Contrataciones (inhabilitación)", "url": CONOSCE_BASE + "sancionados/sancionados.csv"},
        {"id": "multa", "nombre": "OECE — Proveedores sancionados con multa", "url": CONOSCE_BASE + "sancionados/sancionados_multa.csv"},
        {"id": "pen", "nombre": "OECE — Penalidades aplicadas por entidades", "url": CONOSCE_BASE + "penalidades/penalidades.csv"},
    ],
    "limitaciones": [
        "El endpoint de Infobras devuelve UN contratista por obra (el registrado por la entidad); si la obra tuvo varios contratos (p. ej. saldo de obra) puede no ser el que la ejecutaba al paralizarse.",
        "El 'estado' en Infobras lo actualiza la entidad y puede no coincidir con la condición de paralizada que reporta la CGR.",
        "CONOSCE solo cubre procesos convocados desde 2018; obras contratadas antes no tienen RUC ni consorciados por esta vía.",
        "Los nombres de consorcio se repiten entre obras sin relación; solo se agregan como el mismo consorcio cuando coincide el código SEACE.",
        "Una sanción del Tribunal de Contrataciones es una sanción administrativa; no implica delito ni que sea la causa de la paralización.",
    ],
}
json.dump(meta, open(os.path.join(REPO, "data", "contratistas_meta.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1,
          allow_nan=False)
print(json.dumps({k: meta[k] for k in ("obras_contrata", "infobras_consultadas", "con_nombre_contratista", "con_ruc_o_codigo",
                                        "con_consorciados", "metodos", "contratistas_distintos", "repetidores_2mas",
                                        "integrantes_repetidores_2mas", "con_sancion_historica", "con_sancion_vigente")}, ensure_ascii=False))
