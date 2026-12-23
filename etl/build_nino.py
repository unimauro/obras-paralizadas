"""Obras paralizadas vinculadas al Fenómeno El Niño y a lluvias/inundaciones -> data/nino.json
Grupos (no excluyentes; cada obra se cuenta una vez en el total):
  rcc         evento = 'Reconstrucción con Cambios' (marcador oficial del Anexo 01: obras de reconstrucción tras El Niño Costero 2017)
  proteccion  obras de protección frente a lluvias e inundaciones (defensa ribereña, encauzamiento, drenaje pluvial,
              protección contra inundaciones), por palabras clave en el nombre o tipo de obra nivel 3; revisadas a mano
  climaticos  causal de paralización = 'EVENTOS CLIMÁTICOS'
Montos: costo_et (costo de la obra según expediente). Se informa también costo_act (inversión, cifra oficial)."""
import json, re, pathlib, unicodedata, collections as C
R = pathlib.Path(__file__).resolve().parent.parent
O = json.loads((R/'data/obras.json').read_text())
n = lambda s: unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().upper()
# Protección: solo obras cuyo objeto ES proteger frente a lluvias, ríos o huaicos. "Afectada por el Fenómeno del Niño"
# no se usa aquí: esas obras ya están marcadas como Reconstrucción con Cambios (evento oficial del anexo).
KW = r'DEFENSAS? RIBERE|ENCAUZAMIENTO|ENCAUSAMIENTO|DRENAJE PLUVIAL|EVACUACION PLUVIAL|HUAICO|INUNDACI|DESCOLMATACI|CONTROL DE AVENIDAS|PROTECCION (CONTRA|ANTE|FRENTE)|PROTECCION (EN|DE) (LAS? )?(RIBERAS?|MARGEN)|PROTECCION PARA REDUCIR EL RIESGO|ESPIGON|AGUAS PLUVIALES|ALCANTARILLADO PLUVIAL'
EXCL = r'COSECHA|DESCARGAS ATMOSF|PENITENC|ACUEDUCTO DEL CANAL'
COSTA_NORTE = {'TUMBES', 'PIURA', 'LAMBAYEQUE', 'LA LIBERTAD', 'ANCASH'}
rows = []
for r in O:
    txt = n((r['obra'] or '') + ' ' + (r['inversion'] or ''))
    if r['evento'] != 'Reconstrucción con Cambios': txt = re.sub(r'AFECTAD[AO]S? POR EL FENOMENO DEL? NINO( COSTERO)?', '', txt)
    g = []
    if r['evento'] == 'Reconstrucción con Cambios': g.append('rcc')
    if (re.search(KW, txt) or r['tipo3'] in ('Defensa Ribereña', 'Drenaje')) and not re.search(EXCL, txt): g.append('proteccion')
    if r['causal'] == 'EVENTOS CLIMÁTICOS': g.append('climaticos')
    if not g: continue
    ai = r['anio_inicio'] if isinstance(r['anio_inicio'], int) else None
    rows.append({'n': r['n'], 'infobras': r['infobras'], 'cui': r['cui'], 'obra': r['obra'], 'entidad': r['entidad'], 'nivel': r['nivel'],
                 'modalidad': r['modalidad'], 'dep': r['dep'], 'prov': r['prov'], 'dist': r['dist'], 'tipo1': r['tipo1'], 'tipo3': r['tipo3'],
                 'causal': r['causal'], 'avance': r['avance'], 'anio_inicio': ai, 'costo_et': r['costo_et'] or 0,
                 'costo_act': r['costo_act'] or 0, 'saldo_inv': r['saldo_inv'] or 0, 'pim2026': r['pim2026'] or 0,
                 'priorizada': r['priorizada'], 'grupos': g})
def et_unico(rs):
    # el anexo repite a veces el mismo costo de expediente en varias filas del mismo CUI: se cuenta una vez
    seen, t = set(), 0
    for x in rs:
        k = (x.get('cui'), x['costo_et'])
        if k in seen: continue
        seen.add(k); t += x['costo_et']
    return t
def agg(rs):
    return {'n': len(rs), 'costo_et': round(et_unico(rs)), 'costo_et_filas': round(sum(x['costo_et'] for x in rs)), 'costo_act': round(sum(x['costo_act'] for x in rs)),
            'saldo_inv': round(sum(x['saldo_inv'] for x in rs)), 'con_pim': sum(1 for x in rs if x['pim2026'] > 0),
            'pim2026': round(sum(x['pim2026'] for x in rs)), 'avance_90': sum(1 for x in rs if (x['avance'] or 0) >= 90),
            'priorizadas': sum(1 for x in rs if x['priorizada'] == 'SI')}
def cnt(rs, k, top=None):
    c = C.Counter(x[k] for x in rs)
    return [{'k': a, 'n': b, 'costo_et': round(et_unico([x for x in rs if x[k] == a]))} for a, b in c.most_common(top)]
G = {g: [x for x in rows if g in x['grupos']] for g in ('rcc', 'proteccion', 'climaticos')}
rcc = G['rcc']
anios = C.Counter(x['anio_inicio'] for x in rcc if x['anio_inicio'])
out = {
  'meta': {'fuente': 'Contraloría, Anexo 01 (corte 30/09/2026). Clasificación propia; ver data/nino.json y etl/build_nino.py.',
           'costa_norte': sorted(COSTA_NORTE)},
  'total': agg(rows), 'grupos': {g: agg(v) for g, v in G.items()},
  'rcc': {'por_dep': cnt(rcc, 'dep'), 'por_tipo': cnt(rcc, 'tipo1'), 'por_causal': cnt(rcc, 'causal'), 'por_nivel': cnt(rcc, 'nivel'),
          'por_modalidad': cnt(rcc, 'modalidad'), 'por_anio_inicio': sorted([[a, b] for a, b in anios.items()]),
          'avance_hist': [sum(1 for x in rcc if lo <= (x['avance'] or 0) < lo + 10 or (lo == 90 and (x['avance'] or 0) == 100)) for lo in range(0, 100, 10)]},
  'proteccion': {'por_dep': cnt(G['proteccion'], 'dep'), 'por_causal': cnt(G['proteccion'], 'causal')},
  'climaticos': {'por_dep': cnt(G['climaticos'], 'dep'), 'por_tipo': cnt(G['climaticos'], 'tipo1')},
  'costa_norte': {'todas_las_obras': agg([x for x in O if x['dep'] in COSTA_NORTE and True]) if False else None},
  'g2g': agg([x for x in rows if x['modalidad'] == 'Gobierno a Gobierno']) | {'avance_90': sum(1 for x in rows if x['modalidad'] == 'Gobierno a Gobierno' and (x['avance'] or 0) >= 90), 'g2g_total_anexo': sum(1 for r in O if r['modalidad'] == 'Gobierno a Gobierno'), 'g2g_proteccion': sum(1 for x in rows if x['modalidad'] == 'Gobierno a Gobierno' and 'proteccion' in x['grupos'])},
  'obras': sorted(rows, key=lambda x: -x['costo_et']),
}
# costa norte: todas las obras paralizadas (no solo las vinculadas), por tipo, para ver qué servicios están expuestos
cn = [dict(cui=r['cui'], costo_et=r['costo_et'] or 0, costo_act=r['costo_act'] or 0, saldo_inv=r['saldo_inv'] or 0, pim2026=r['pim2026'] or 0,
           avance=r['avance'], priorizada=r['priorizada'], tipo1=r['tipo1'], tipo2=r['tipo2'], dep=r['dep']) for r in O if r['dep'] in COSTA_NORTE]
out['costa_norte'] = {'resumen': agg(cn), 'por_tipo2': cnt(cn, 'tipo2', 12), 'por_dep': cnt(cn, 'dep')}
(R/'data/nino.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(json.dumps({k: out[k] for k in ('total', 'grupos')}, ensure_ascii=False))
print('rcc dep', out['rcc']['por_dep'][:6]); print('rcc causal', out['rcc']['por_causal'][:4]); print('rcc anio', out['rcc']['por_anio_inicio'])
print('rcc nivel', out['rcc']['por_nivel']); print('costa norte', out['costa_norte']['resumen'], out['costa_norte']['por_tipo2'][:6])

# Etiqueta por obra en data/obras_lite.json (Explorador): campo "nino" = suma de 1 Reconstrucción, 2 Protección, 4 Clima
import json as _j
LP = R/'data/obras_lite.json'; L = _j.loads(LP.read_text())
bit = {'rcc': 1, 'proteccion': 2, 'climaticos': 4}
tag = {x['n']: sum(bit[g] for g in x['grupos']) for x in rows}
if 'nino' not in L['f']: L['f'].append('nino'); [a.append(0) for a in L['r']]
i_n, i_k = L['f'].index('n'), L['f'].index('nino')
for a in L['r']: a[i_k] = tag.get(a[i_n], 0)
L['meta']['nino'] = 'Etiqueta El Niño (etl/build_nino.py): 1 Reconstrucción con Cambios (El Niño Costero 2017), 2 protección contra inundaciones/lluvias, 4 paralizada por eventos climáticos; se suman.'
LP.write_text(_j.dumps(L, ensure_ascii=False, separators=(',', ':')))
print('obras_lite etiquetadas:', sum(1 for a in L['r'] if a[i_k]))
