"""Genera data/obras_lite.json para el Explorador (explorador.html).

Entrada (no se modifica): data/obras.json (Anexo 01, 2,238 obras) y data/control.json (Anexo 02: 3,975 vínculos obra-servicio = 3,581 servicios de control distintos por número de informe).
Salida: data/obras_lite.json, compacto y columnar:

  meta  -> fuente, corte, conteos, descripción de campos
  d     -> diccionarios de categorías (los campos categóricos de las filas guardan el índice en estos arreglos)
  f     -> nombres de columnas de cada fila de r
  r     -> filas (una por obra, mismo orden que obras.json)
  c     -> servicios de control por fila de obra: { "<índice de fila>": [[tc, ta, numero, anio, titulo, spic, url_resumen, organo], ...] }
           tc/ta/organo = índices en d.tc / d.ta / d.org. spic = código CRES_CODIGO cuando las URLs SPIC siguen el patrón
           estándar (informe ...&TIPOARCHIVO=ADJUNTO, resumen ...&TIPOARCHIVO=RE; url_resumen queda null y el front las
           reconstruye en https://apps8.contraloria.gob.pe/SPIC/srvDownload/ViewPDF?CRES_CODIGO=<spic>&TIPOARCHIVO=...);
           si no siguen el patrón, spic = URL completa del informe y url_resumen = URL completa del resumen.

Columnas de r (f):
  n      N° correlativo del Anexo 01            i    código Infobras              cui  Código Único de Inversiones (str|null)
  snip   código SNIP (str|null)                 o    descripción de la obra       inv  descripción de la inversión (null si = o)
  ent    entidad (índice d.ent)                 evt  evento (d.evt)               mod  modalidad (d.mod)
  cet    costo según exp. técnico (S/)          sob  saldo de obra (S/)           ca   costo actualizado Invierte.pe (S/)
  rg     rango de inversión (d.rg)              si   saldo de la inversión por ejecutar (S/)
  pim    PIM 2026 (S/)                          tp   tiene PIM 2026 (1/0)
  t1,t2,t3 tipo de obra niveles 1-3 (d.t1..t3)  dep, prov, dist  ubicación (d.dep, d.prov, d.dist)
  ai     año de inicio de obra (int|null; "No declarado" -> null)                  pl   plazo de ejecución (días)
  av     avance físico (%)                      niv  nivel de gobierno (d.niv)    sec  sector (d.sec)
  cau    causal de paralización (d.cau)         ucgr unidad orgánica CGR (d.ucgr)
  einv   está en el inventario de obras paralizadas del MEF (1/0). OJO: en el Excel la columna
         "ESTA EN EL INVENTARIO" viene vacía y el SI/NO aparece en "FECHA DE REGISTRO EN EL INVENTARIO";
         obras.json lo arrastra como fecha_inventario. Aquí se reubica a einv. No hay fecha de registro.
  tis    cuenta con informe de estado situacional (1/0)    fis  fecha informe situacional    uis  URL informe situacional
  pr     dentro de la lista priorizada (1/0)                fpr  fecha resolución priorización (null si 0/vacío)  upr URL resolución
  nc     nº de servicios de control (Anexo 02) asociados por código Infobras (0 = sin control)
"""
import json, pathlib, datetime, re

R = pathlib.Path(__file__).resolve().parent.parent
obras = json.loads((R/'data/obras.json').read_text())
ctrl = json.loads((R/'data/control.json').read_text())

CATS = {'ent':'entidad','evt':'evento','mod':'modalidad','rg':'rango','t1':'tipo1','t2':'tipo2','t3':'tipo3',
        'dep':'dep','prov':'prov','dist':'dist','niv':'nivel','sec':'sector','cau':'causal','ucgr':'unidad_cgr'}
RG_ORDER = ['<= 1 millón','> 1 millón y <=3 millones','> 3 millones y <=10 millones','> 10 millones y <=100 millones',
            '> 100 millones y <=200 millones','> 200 millones y <=1000 millones','>1000 millones']
d = {}
for k, src in CATS.items():
    vals = sorted({o[src] for o in obras if o[src] is not None}, key=lambda s: s.lower())
    if k == 'rg':
        assert set(vals) <= set(RG_ORDER), vals
        vals = [v for v in RG_ORDER if v in vals]
    d[k] = vals
idx = {k: {v: i for i, v in enumerate(vals)} for k, vals in d.items()}

def yn(v): return 1 if v == 'SI' else 0
def num(v): return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None
def date(v): return v if isinstance(v, str) and len(v) == 10 and v[4] == '-' else None

F = ['n','i','cui','snip','o','inv','ent','evt','mod','cet','sob','ca','rg','si','pim','tp','t1','t2','t3','dep','prov','dist',
     'ai','pl','av','niv','sec','cau','ucgr','einv','tis','fis','uis','pr','fpr','upr','nc']

# servicios de control por código Infobras
d['tc'] = sorted({c['tipo_control'] for c in ctrl if c['tipo_control']})
d['ta'] = sorted({c['tipo_accion'] for c in ctrl if c['tipo_accion']})
d['org'] = sorted({c['organo_auditor'] for c in ctrl if c['organo_auditor']})
tci = {v: i for i, v in enumerate(d['tc'])}; tai = {v: i for i, v in enumerate(d['ta'])}; ogi = {v: i for i, v in enumerate(d['org'])}
SPIC = re.compile(r'^https?://apps8\.contraloria\.gob\.pe/SPIC/srvDownload/ViewPDF\?CRES_CODIGO=([A-Za-z0-9]+)&TIPOARCHIVO=ADJUNTO$')
def spic(c):
    a, b = c['url_spic_informe'], c['url_spic_resumen']
    m = SPIC.match(a or '')
    if m and b == a.replace('ADJUNTO', 'RE'): return m.group(1), None
    return a, b
by_ib = {}
for c in ctrl:
    sp, rs = spic(c)
    by_ib.setdefault(c['codigo_infobras'], []).append([
        tci.get(c['tipo_control']), tai.get(c['tipo_accion']), c['numero_informe'], c['ano_emision_de_informe'],
        c['titulo_informe'] or c['nombre_servicio_control'], sp, rs, ogi.get(c['organo_auditor'])])
for lst in by_ib.values():
    lst.sort(key=lambda x: (-(x[3] or 0), x[2] or ''))

rows, cmap = [], {}
for k, o in enumerate(obras):
    sv = by_ib.get(o['infobras'], [])
    row = {
        'n': o['n'], 'i': o['infobras'], 'cui': o['cui'], 'snip': o['snip'], 'o': o['obra'] or o['inversion'],
        'inv': o['inversion'] if o['inversion'] and o['inversion'] != o['obra'] else None,
        'cet': num(o['costo_et']), 'sob': num(o['saldo_obra']), 'ca': num(o['costo_act']), 'si': num(o['saldo_inv']),
        'pim': num(o['pim2026']), 'tp': yn(o['tiene_pim']), 'ai': o['anio_inicio'] if isinstance(o['anio_inicio'], int) else None,
        'pl': num(o['plazo_dias']), 'av': num(o['avance']),
        'einv': yn(o['fecha_inventario']), 'tis': yn(o['tiene_inf_sit']), 'fis': date(o['fecha_inf_sit']), 'uis': o['url_inf_sit'],
        'pr': yn(o['priorizada']), 'fpr': date(o['fecha_prior']), 'upr': o['url_prior'], 'nc': len(sv),
    }
    for kk, src in CATS.items():
        row[kk] = idx[kk].get(o[src]) if o[src] is not None else None
    rows.append([row[f] for f in F])
    if sv: cmap[str(k)] = sv

total_ca = round(sum(r[F.index('ca')] or 0 for r in rows), 2)
total_si = round(sum(r[F.index('si')] or 0 for r in rows), 2)
assert len(rows) == 2238 and abs(total_ca - 67852656825.33) < 1 and abs(total_si - 30700203038.62) < 1, (total_ca, total_si)
out = {
    'meta': {
        'fuente': 'Contraloría General de la República — Informe de obras paralizadas a setiembre 2026, Anexo 01 (obras) y Anexo 02 (servicios de control)',
        'corte': '2026-09-30', 'generado': datetime.date.today().isoformat(), 'script': 'etl/build_obras_lite.py',
        'obras': len(rows), 'codigos_infobras_con_control': len({r[1] for r in rows if r[-1] > 0}), 'vinculos_obra_servicio_anexo02': len(ctrl), 'servicios_control_distintos': len({c['numero_informe'] for c in ctrl}),
        'nota_duplicados': 'Los códigos Infobras 26346 y 539557 aparecen dos veces en el Anexo 01 (filas distintas); sus servicios de control se muestran en ambas filas.',
        'total_costo_act': total_ca, 'total_saldo_inv': total_si,
        'campos': 'ver docstring de etl/build_obras_lite.py',
    },
    'd': d, 'f': F, 'r': rows, 'c': cmap,
}
p = R/'data/obras_lite.json'
p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(p, p.stat().st_size, 'bytes', out['meta'])
