"""Cifras de respaldo para propuestas.html -> data/propuestas.json

Uso (desde el scratchpad, con el venv del proyecto):
  ~/.venvs/obras-paralizadas/bin/python -I etl/propuestas_build.py <ruta_repo>

Solo lee data/obras.json y data/control.json (no los modifica).
Notas de método:
- "en_inventario_31589": la columna fecha_inventario del Anexo 01 trae SI/NO (no fechas);
  se interpreta como "registrada en el inventario de obras paralizadas del Banco de Inversiones"
  (Ley 31589, art. 3). La columna en_inventario está vacía. Ver AGENTS_BRIEF.
- "elegible_31589" es una ESTIMACIÓN PROPIA y solo aplica el umbral de avance físico de la
  Ley 31589 (art. 2: >=40 % en contrata, >=50 % en administración directa). No verifica los
  demás requisitos (6 meses sin avance, contrato resuelto, exclusiones del art. 2.4).
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

repo = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
obras = json.loads((repo / "data/obras.json").read_text(encoding="utf-8"))
control = json.loads((repo / "data/control.json").read_text(encoding="utf-8"))

M = 1e6


def num(v):
    return float(v) if isinstance(v, (int, float)) else 0.0


def r1(v):
    return round(v, 1)


def agg(rows, key):
    d = defaultdict(lambda: {"n": 0, "costo": 0.0, "saldo": 0.0, "av": 0.0})
    for r in rows:
        k = r.get(key) or "(sin dato)"
        x = d[k]
        x["n"] += 1
        x["costo"] += num(r["costo_act"])
        x["saldo"] += num(r["saldo_inv"])
        x["av"] += num(r["avance"])
    out = []
    for k, x in d.items():
        out.append({
            "k": k, "n": x["n"], "costo_m": r1(x["costo"] / M), "saldo_m": r1(x["saldo"] / M),
            "avance_prom": r1(x["av"] / x["n"]),
        })
    return sorted(out, key=lambda e: -e["n"])


N = len(obras)
COSTO = sum(num(r["costo_act"]) for r in obras)
SALDO = sum(num(r["saldo_inv"]) for r in obras)

causales = agg(obras, "causal")
for c in causales:
    c["pct_n"] = r1(100 * c["n"] / N)
    c["pct_costo"] = r1(100 * c["costo_m"] * M / COSTO)

MODS = ["Administración directa", "Contrata"]
modalidad = agg(obras, "modalidad")
for m in modalidad:
    m["pct_n"] = r1(100 * m["n"] / N)
    m["pct_costo"] = r1(100 * m["costo_m"] * M / COSTO)
    # Mediana solo sobre filas con monto > 0 (168 sin costo actualizado: 26 por compartir CUI; el resto con monto 0 en el anexo)
    rows = sorted(num(r["costo_act"]) for r in obras if r["modalidad"] == m["k"] and num(r["costo_act"]) > 0)
    m["n_con_monto"] = len(rows)
    mid = len(rows) // 2
    med = rows[mid] if len(rows) % 2 else (rows[mid - 1] + rows[mid]) / 2
    m["mediana_costo_m"] = round(med / M, 2)

# causales por modalidad (AD vs contrata), top causales comunes
causal_x_mod = {}
for mod in MODS:
    rows = [r for r in obras if r["modalidad"] == mod]
    causal_x_mod[mod] = {c["k"]: c["n"] for c in agg(rows, "causal")}

nivel_x_mod = {}
for mod in MODS:
    rows = [r for r in obras if r["modalidad"] == mod]
    nivel_x_mod[mod] = {c["k"]: {"n": c["n"], "costo_m": c["costo_m"]} for c in agg(rows, "nivel")}

# G2G y Obras por Impuestos
g2g = [r for r in obras if r["modalidad"] == "Gobierno a Gobierno"]
oxi = [r for r in obras if r["modalidad"] == "Obras por impuestos"]


def resumen(rows):
    return {
        "n": len(rows),
        "costo_m": r1(sum(num(r["costo_act"]) for r in rows) / M),
        "saldo_m": r1(sum(num(r["saldo_inv"]) for r in rows) / M),
        "entidades": sorted({r["entidad"] for r in rows}),
        "causales": {c["k"]: c["n"] for c in agg(rows, "causal")},
        "avance_prom": r1(sum(num(r["avance"]) for r in rows) / max(1, len(rows))),
    }


# Embudo Ley 31589 (inventario -> estado situacional -> priorizada)
en_inv = [r for r in obras if r.get("fecha_inventario") == "SI"]
inf_sit = [r for r in obras if r.get("tiene_inf_sit") == "SI"]
prior = [r for r in obras if r.get("priorizada") == "SI"]


def elegible(r):
    av = num(r["avance"])
    if r["modalidad"] == "Contrata":
        return av >= 40
    if r["modalidad"] == "Administración directa":
        return av >= 50
    return False


eleg = [r for r in obras if elegible(r)]

# Antigüedad
ant = {"hasta 2015": 0, "2016-2020": 0, "2021 o después": 0, "no declarado": 0}
for r in obras:
    a = r["anio_inicio"]
    if not isinstance(a, int):
        ant["no declarado"] += 1
    elif a <= 2015:
        ant["hasta 2015"] += 1
    elif a <= 2020:
        ant["2016-2020"] += 1
    else:
        ant["2021 o después"] += 1

casi = [r for r in obras if num(r["avance"]) >= 80]
grandes = [r for r in obras if num(r["costo_act"]) > 10 * M]
con_control = {r["codigo_infobras"] for r in control}
obras_con_control = sum(1 for r in obras if r["infobras"] in con_control)
pim = [r for r in obras if r.get("tiene_pim") == "SI"]

out = {
    "corte": "2026-09-30",
    "fuente": "CGR, Informe de obras paralizadas a setiembre 2026, Anexos 01 y 02. Cálculos propios.",
    "total": {"n": N, "costo_m": r1(COSTO / M), "saldo_m": r1(SALDO / M)},
    "causales": causales,
    "modalidad": modalidad,
    "causal_x_modalidad": causal_x_mod,
    "nivel_x_modalidad": nivel_x_mod,
    "g2g": resumen(g2g),
    "oxi": resumen(oxi),
    "ley31589": {
        "en_inventario": len(en_inv),
        "con_informe_situacional": len(inf_sit),
        "priorizadas": len(prior),
        "elegibles_por_avance_estimado": len(eleg),
        "elegibles_saldo_m": r1(sum(num(r["saldo_inv"]) for r in eleg) / M),
        "nota": "elegibles_por_avance_estimado = estimación propia (solo umbral de avance físico, art. 2).",
    },
    "antiguedad": ant,
    "avance_80_mas": {"n": len(casi), "saldo_m": r1(sum(num(r["saldo_inv"]) for r in casi) / M)},
    "mayores_10m": {"n": len(grandes), "costo_m": r1(sum(num(r["costo_act"]) for r in grandes) / M)},
    "obras_con_servicio_control": obras_con_control,
    "con_pim_2026": len(pim),
}

# Sensibilidad: fila Línea 2 (infobras 514406, CUI 2233850). costo_act/saldo_inv son de la
# inversión completa, pero lo paralizado es un componente menor (ver AGENTS_BRIEF, hallazgo transversal).
L2 = 514406
sin = [r for r in obras if r["infobras"] != L2]
COSTO_SIN = sum(num(r["costo_act"]) for r in sin)
ET = sum(num(r["costo_et"]) for r in obras)


def share(rows, key, val, field, total):
    return r1(100 * sum(num(r[field]) for r in rows if r[key] == val) / total)


out["sin_linea2"] = {
    "nota": "Excluye infobras 514406 (Línea 2): costo de inversión S/ 17,105 M; componente paralizado con costo de expediente S/ 19.1 M.",
    "costo_m": r1(COSTO_SIN / M),
    "pct_costo_contrata": share(sin, "modalidad", "Contrata", "costo_act", COSTO_SIN),
    "pct_costo_incumplimiento": share(sin, "causal", "INCUMPLIMIENTO DE CONTRATO", "costo_act", COSTO_SIN),
    "saldo_incumplimiento_m": r1(sum(num(r["saldo_inv"]) for r in sin if r["causal"] == "INCUMPLIMIENTO DE CONTRATO") / M),
    "saldo_contrata_m": r1(sum(num(r["saldo_inv"]) for r in sin if r["modalidad"] == "Contrata") / M),
}
out["costo_expediente"] = {
    "nota": "costo_et = costo de obra según expediente técnico (no la inversión completa).",
    "total_m": r1(ET / M),
    "pct_contrata": share(obras, "modalidad", "Contrata", "costo_et", ET),
    "pct_incumplimiento": share(obras, "causal", "INCUMPLIMIENTO DE CONTRATO", "costo_et", ET),
}

dest = repo / "data/propuestas.json"
dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

# Controles contra totales verificados del informe (Tablas 6, 9 y 11)
assert N == 2238, N
assert abs(COSTO - 67852656825.33) < 1, COSTO
assert {m["k"]: m["n"] for m in modalidad}["Contrata"] == 1077
assert {m["k"]: m["n"] for m in modalidad}["Administración directa"] == 1116
print(json.dumps({k: out[k] for k in ("total", "ley31589", "antiguedad", "avance_80_mas", "mayores_10m",
                                      "obras_con_servicio_control", "con_pim_2026")}, ensure_ascii=False, indent=1))
print("g2g", out["g2g"]["n"], out["g2g"]["costo_m"], out["g2g"]["causales"])
print("oxi", out["oxi"]["n"], out["oxi"]["costo_m"], out["oxi"]["causales"])
for m in modalidad:
    print(m)
print("OK ->", dest)
