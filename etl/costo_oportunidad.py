"""Costo de oportunidad de las obras paralizadas (estimación propia).

Entrada : data/obras.json (Anexo 01, Contraloría, corte 30-09-2026) — NO se modifica.
Salida  : data/costo.json

Definiciones (ver costo.html § Metodología):
- Capital ejecutado (K) = costo_act - saldo_inv. Equivale al devengado acumulado de la inversión
  según el Banco de Inversiones (costo actualizado menos saldo por ejecutar). Suma: S/ 37,152 M,
  consistente con Tablas 6-9 del informe (67,853 - 30,700).
- Proxy físico alternativo: K_fis = avance% x costo_act (para sensibilidad y para las 58 obras con
  devengado registrado = 0 pese a tener avance físico).
- Reloj: fin previsto = 1-jul del año de inicio + plazo de ejecución (días). Años de retraso
  t = max(0, corte - fin previsto). El anexo no trae fecha de paralización; por eso se usa el
  retraso respecto al fin previsto: desde ese día la población debía recibir el servicio.
- Costo de oportunidad financiero = K x ((1+r)^t - 1), r = tasa real anual.
  r central = 8 % (Tasa Social de Descuento, Anexo 11 Directiva 001-2019-EF/63.01).
  r baja    = 4.5 % (≈ rendimiento bono soberano 10 años en S/, set-2026 BCRP 6.52 %, menos meta de
              inflación 2 %).
- Flujo anual: K x r = lo que cuesta cada año adicional de paralización.

Ejecutar: ~/.venvs/obras-paralizadas/bin/python -I etl/costo_oportunidad.py
"""
import json, math, pathlib, re, difflib, datetime as dt, statistics as st
from collections import defaultdict

R = pathlib.Path(__file__).resolve().parent.parent
obras = json.loads((R / 'data/obras.json').read_text())
CORTE = dt.date(2026, 9, 30)
TSD = 0.08
R_BAJA = 0.045
RATIO_PARCIAL = 0.3
SIM_MIN = 0.8
BONO10_SET2026 = 6.5219  # BCRP PD31895MM, promedio set-2026 (% nominal)

SCEN = {
    'bajo':    {'r': R_BAJA, 'tol': 1.0, 'base': 'min',
                'desc': 'Tasa real 4.5 % (costo real de la deuda soberana), reloj desde 1 año después del fin del plazo (tolerancia por ampliaciones), capital = devengado acotado al componente paralizado también en los casos dudosos (obra con costo de expediente < 30 % de la inversión aunque la descripción coincida).'},
    'central': {'r': TSD, 'tol': 0.0, 'base': 'obra',
                'desc': 'Tasa Social de Descuento del MEF (8 %), reloj desde el fin del plazo, capital = devengado acotado al componente paralizado (Línea 2 y otras inversiones donde lo paralizado es una parte chica cuentan solo esa parte).'},
    'alto':    {'r': TSD, 'tol': 0.0, 'base': 'max',
                'desc': 'TSD 8 %, reloj desde el fin del plazo, capital = el mayor entre el devengado acotado y el avance físico x costo (recoge obras con devengado 0 pese a tener avance).'},
}
RATES = [0.03, 0.045, 0.06, 0.08, 0.10, 0.12]
TOLS = [0, 1, 2, 3]


def norm(s):
    s = (s or '').upper()
    for a, b in zip('ÁÉÍÓÚÜ', 'AEIOUU'):
        s = s.replace(a, b)
    return re.sub(r'[^A-Z0-9 ]', '', s)


def fnum(v):
    return float(v) if isinstance(v, (int, float)) and not (isinstance(v, float) and math.isnan(v)) else None


def anios_retraso(o):
    a, p = o.get('anio_inicio'), fnum(o.get('plazo_dias'))
    if not isinstance(a, int) or not p:
        return None, None
    fin = dt.date(a, 7, 1) + dt.timedelta(days=int(p))
    return max(0.0, (CORTE - fin).days / 365.25), fin.isoformat()


def co(K, r, t):
    return K * ((1 + r) ** t - 1) if K and t and t > 0 else 0.0


rows, excl = [], defaultdict(int)
for o in obras:
    ca, si, av = fnum(o.get('costo_act')), fnum(o.get('saldo_inv')), fnum(o.get('avance')) or 0.0
    if ca is None or si is None:
        excl['sin_costo_o_saldo'] += 1
        continue
    k_fin = max(0.0, ca - si)
    ce = fnum(o.get('costo_et')) or 0.0
    so = fnum(o.get('saldo_obra'))
    # componente parcial: la obra paralizada es una parte chica de la inversión (CUI). Ej.: Línea 2 del Metro
    # (costo_act S/ 17,105 M) cuya obra paralizada es una reubicación de S/ 19.1 M (costo_et).
    # Dos niveles: "claro" = costo_et/costo_act < 0.3 Y la descripción de la obra difiere de la de la inversión
    # (tramo, componente, otra cosa: similitud < 0.8); "dudoso" = ratio < 0.3 pero misma descripción.
    chico = ca > 0 and ce > 0 and ce / ca < RATIO_PARCIAL
    sim = difflib.SequenceMatcher(None, norm(o.get('inversion'))[:150], norm(o.get('obra'))[:150]).ratio() if chico else 1.0
    parcial = chico and sim < SIM_MIN
    dudoso = chico and not parcial
    # capital del componente: valorizado (costo_et - saldo_obra) si es coherente; si no, avance físico x costo_et
    k_comp = max(av / 100 * ce, (ce - so) if (so is not None and 0 <= so <= ce) else 0.0)
    k_obra = min(k_fin, k_comp) if parcial else k_fin          # central
    k_min = min(k_fin, k_comp) if chico else k_fin              # bajo (acota también los dudosos)
    # proxy físico: sobre costo_act solo si la inversión es "la obra" y tiene devengado; si no, sobre costo_et
    # (evita filas con costo_act anómalo y devengado 0, p. ej. un terminal municipal con costo_act S/ 1,346 M)
    # 142 obras sin CUI tienen costo_act = 0 -> costo_et; devengado < 5 % del costo -> costo_et (costo_act poco fiable)
    base_fis = ca if (ca > 0 and not parcial and k_fin >= 0.05 * ca) else ce
    k_fis = max(0.0, av / 100 * base_fis)
    t, fin = anios_retraso(o)
    if t is None:
        excl['sin_anio_o_plazo'] += 1
    rows.append(dict(n=o['n'], infobras=o.get('infobras'), cui=o.get('cui'), obra=o.get('obra') or o.get('inversion'),
                     entidad=o.get('entidad'), dep=(o.get('dep') or 'SIN DATO').title(), prov=o.get('prov'), dist=o.get('dist'),
                     tipo=o.get('tipo1') or 'Sin dato', tipo2=o.get('tipo2') or 'Sin dato', modalidad=o.get('modalidad') or 'Sin dato',
                     nivel=(o.get('nivel') or 'Sin dato').title(), causal=o.get('causal'), pim=fnum(o.get('pim2026')) or 0.0,
                     tiene_pim=o.get('tiene_pim'), avance=av, costo_act=ca, costo_et=ce, sin_cui=(ca == 0), base_fis=base_fis, saldo=si, saldo_obra=so, parcial=parcial, dudoso=dudoso, sim=round(sim, 2), k_obra=k_obra, k_min=k_min, k_fin=k_fin, inversion=o.get('inversion'), k_fis=k_fis, t=t, fin=fin,
                     anio=o.get('anio_inicio'), inf_sit=o.get('url_inf_sit')))


def k_of(r_, base):
    if base == 'max':
        return max(r_['k_obra'], r_['k_fis'])
    if base == 'min':
        return r_['k_min']
    return r_['k_fin'] if base == 'inv' else r_['k_obra']


def scen_val(r_, s):
    t = None if r_['t'] is None else max(0.0, r_['t'] - s['tol'])
    return co(k_of(r_, s['base']), s['r'], t) if t is not None else 0.0


timed = [r_ for r_ in rows if r_['t'] is not None]
tot = {
    'obras': len(obras), 'obras_con_monto': len(rows), 'obras_con_reloj': len(timed),
    'costo_act': sum(r_['costo_act'] for r_ in rows), 'saldo': sum(r_['saldo'] for r_ in rows),
    'k_fin': sum(r_['k_fin'] for r_ in rows), 'k_fis': sum(r_['k_fis'] for r_ in rows),
    'k_fin_con_reloj': sum(r_['k_fin'] for r_ in timed),
    'k_obra': sum(r_['k_obra'] for r_ in rows),
    'n_parcial': sum(1 for r_ in rows if r_['parcial']),
    'k_fin_parcial': sum(r_['k_fin'] for r_ in rows if r_['parcial']),
    'k_obra_parcial': sum(r_['k_obra'] for r_ in rows if r_['parcial']),
    'n_dudoso': sum(1 for r_ in rows if r_['dudoso']),
    'k_fin_dudoso': sum(r_['k_fin'] for r_ in rows if r_['dudoso']),
    'k_min_dudoso': sum(r_['k_min'] for r_ in rows if r_['dudoso']),
    'k_min': sum(r_['k_min'] for r_ in rows), 'sim_min': SIM_MIN,
    'ratio_parcial': RATIO_PARCIAL,
    'obras_devengado_cero': sum(1 for r_ in rows if r_['k_fin'] < 1),
    'obras_sin_cui_costo0': sum(1 for r_ in rows if r_['sin_cui']),
    'k_fis_sin_cui': sum(r_['k_fis'] for r_ in rows if r_['sin_cui']),
    'k_fis_devengado_cero': sum(r_['k_fis'] for r_ in rows if r_['k_fin'] < 1),
    't_mediana': st.median([r_['t'] for r_ in timed]), 't_media': st.mean([r_['t'] for r_ in timed]),
    't_ponderada': sum(r_['t'] * r_['k_obra'] for r_ in timed) / sum(r_['k_obra'] for r_ in timed),
    'obras_t0': sum(1 for r_ in timed if r_['t'] == 0),
    'excluidas': dict(excl),
}
escen = {}
for name, s in SCEN.items():
    escen[name] = {**{k: v for k, v in s.items()}, 'costo': sum(scen_val(r_, s) for r_ in timed),
                   'flujo_anual': sum(k_of(r_, s['base']) for r_ in timed) * s['r']}
# referencia (no es escenario): lectura literal con la inversión completa del CUI, como en la versión anterior
SIN_ACOTAR = {'r': TSD, 'tol': 0.0, 'base': 'inv'}
ref_inv = {'costo': sum(scen_val(r_, SIN_ACOTAR) for r_ in timed), 'flujo_anual': sum(r_['k_fin'] for r_ in timed) * TSD}
l2 = next((r_ for r_ in rows if r_['infobras'] == 514406), None)
ref_inv['linea2'] = {'k_fin': l2['k_fin'], 'k_obra': l2['k_obra'], 'costo_et': l2['costo_et'], 'co_inv': scen_val(l2, SIN_ACOTAR),
                     'co_central': scen_val(l2, SCEN['central']), 't': l2['t']} if l2 else None
parciales = [{'infobras': r_['infobras'], 'dep': r_['dep'], 'inversion': r_['inversion'], 'obra': r_['obra'], 'costo_act': r_['costo_act'],
              'costo_et': r_['costo_et'], 'k_fin': r_['k_fin'], 'k_obra': r_['k_obra'], 'avance': r_['avance']}
             for r_ in sorted(rows, key=lambda z: -(z['k_fin'] - z['k_obra'])) if r_['parcial']]
# megaobras revisadas a mano (costo_act > S/ 1,000 M)
megas = [{'infobras': r_['infobras'], 'dep': r_['dep'], 'inversion': r_['inversion'], 'obra': r_['obra'], 'costo_act': r_['costo_act'],
          'costo_et': r_['costo_et'], 'k_fin': r_['k_fin'], 'k_obra': r_['k_obra'], 'k_fis': r_['k_fis'], 'avance': r_['avance'],
          'parcial': r_['parcial'], 'dudoso': r_['dudoso'], 'sim': r_['sim'], 't': r_['t'], 'co_central': scen_val(r_, SCEN['central']) if r_['t'] is not None else 0.0}
         for r_ in sorted(rows, key=lambda z: -z['costo_act']) if r_['costo_act'] > 1e9]

# sensibilidad: tasa x tolerancia (capital = devengado)
sens = {'rates': RATES, 'tols': TOLS,
        'm': [[sum(co(r_['k_obra'], r, max(0.0, r_['t'] - tol)) for r_ in timed) for tol in TOLS] for r in RATES]}

# sin megaobras (> S/ 1,000 M de costo actualizado) — robustez
mega = [r_ for r_ in timed if r_['costo_act'] > 1e9]
sin_mega = {'n_mega': len(mega), 'central_sin_mega': sum(scen_val(r_, SCEN['central']) for r_ in timed if r_['costo_act'] <= 1e9),
            'k_mega': sum(r_['k_obra'] for r_ in mega)}


def group(key):
    g = defaultdict(lambda: dict(n=0, costo_act=0.0, saldo=0.0, k_fin=0.0, k_obra=0.0, co_bajo=0.0, co_central=0.0, co_alto=0.0, co_inv=0.0, t=[]))
    for r_ in rows:
        x = g[r_[key]]
        x['n'] += 1; x['costo_act'] += r_['costo_act']; x['saldo'] += r_['saldo']; x['k_fin'] += r_['k_fin']; x['k_obra'] += r_['k_obra']
        if r_['t'] is not None:
            x['t'].append(r_['t']); x['co_inv'] += scen_val(r_, SIN_ACOTAR)
            for nm, s in SCEN.items():
                x['co_' + nm] += scen_val(r_, s)
    out = []
    for k, x in g.items():
        ts = x.pop('t')
        out.append({'g': k, **{a: (round(b) if isinstance(b, float) else b) for a, b in x.items()},
                    't_mediana': round(st.median(ts), 2) if ts else None})
    return sorted(out, key=lambda z: -z['co_central'])


grupos = {k: group(k) for k in ('dep', 'tipo', 'modalidad', 'nivel')}

# casi terminadas: avance >= 90 %
casi = [r_ for r_ in rows if r_['avance'] >= 90]
for r_ in casi:
    # en componentes parciales, lo que falta es el saldo de la obra, no el de toda la inversión
    r_['saldo_c'] = min(r_['saldo'], max(0.0, r_['saldo_obra'] or 0.0)) if r_['parcial'] else r_['saldo']
    r_['k_lib'] = r_['k_obra']
    r_['falta_fis'] = max(0.0, (100 - r_['avance']) / 100 * r_['base_fis'])
    r_['co_central'] = scen_val(r_, SCEN['central'])
casi_tot = {
    'n': len(casi), 'saldo': sum(r_['saldo_c'] for r_ in casi), 'k_fin': sum(r_['k_lib'] for r_ in casi),
    'saldo_inv_completo': sum(r_['saldo'] for r_ in casi), 'k_fin_inv_completo': sum(r_['k_fin'] for r_ in casi),
    'n_parcial': sum(1 for r_ in casi if r_['parcial']),
    'falta_fis': sum(r_['falta_fis'] for r_ in casi), 'costo_act': sum(r_['costo_act'] for r_ in casi),
    'con_pim': sum(1 for r_ in casi if r_['tiene_pim'] == 'SI'), 'pim': sum(r_['pim'] for r_ in casi),
    'co_central': sum(r_['co_central'] for r_ in casi), 'flujo_anual_tsd': sum(r_['k_lib'] for r_ in casi if r_['t'] is not None) * TSD,
    'n_sin_cui': sum(1 for r_ in casi if r_['sin_cui']), 'k_fis_sin_cui': sum(r_['k_fis'] for r_ in casi if r_['sin_cui']),
    'n_saldo_menor_ejec': sum(1 for r_ in casi if r_['saldo_c'] < r_['k_lib']),
    'por_tipo': sorted([{'g': t, 'n': sum(1 for r_ in casi if r_['tipo'] == t),
                         'saldo': round(sum(r_['saldo_c'] for r_ in casi if r_['tipo'] == t)),
                         'k_fin': round(sum(r_['k_lib'] for r_ in casi if r_['tipo'] == t))} for t in {r_['tipo'] for r_ in casi}],
                       key=lambda z: -z['n']),
}
# ranking: mayor inversión liberada por sol de saldo (solo saldo > 0 y K > 0); y lista completa para la tabla
for r_ in casi:
    r_['palanca'] = (r_['k_lib'] / r_['saldo_c']) if r_['saldo_c'] > 0 else None
casi_list = sorted(casi, key=lambda z: -z['k_lib'])
KEEP = ['n', 'infobras', 'cui', 'obra', 'entidad', 'dep', 'prov', 'dist', 'tipo', 'tipo2', 'modalidad', 'nivel', 'causal',
        'avance', 'costo_act', 'costo_et', 'sin_cui', 'dudoso', 'saldo', 'saldo_c', 'k_fin', 'k_lib', 'parcial', 'k_fis', 'falta_fis', 'palanca', 't', 'fin', 'tiene_pim', 'pim', 'co_central', 'inf_sit']


def rnd(v):
    return round(v, 2) if isinstance(v, float) else v


# servicios: obras y capital por tipo nivel 2 (sin beneficiarios: el anexo no los trae)
serv = defaultdict(lambda: dict(n=0, n90=0, k_obra=0.0, saldo=0.0))
for r_ in rows:
    s = serv[r_['tipo2']]
    s['n'] += 1; s['k_obra'] += r_['k_obra']; s['saldo'] += r_['saldo']
    if r_['avance'] >= 90:
        s['n90'] += 1
servicios = sorted([{'g': k, **{a: (round(b) if isinstance(b, float) else b) for a, b in v.items()}} for k, v in serv.items()],
                   key=lambda z: -z['n'])

# arreglo compacto para la calculadora: [k_central, k_bajo, k_alto, k_inversion_completa, t, dep, tipo]
deps = sorted({r_['dep'] for r_ in timed}); tipos = sorted({r_['tipo'] for r_ in timed})
calc = {'deps': deps, 'tipos': tipos,
        'rows': [[round(r_['k_obra']), round(r_['k_min']), round(max(r_['k_obra'], r_['k_fis'])), round(r_['k_fin']), round(r_['t'], 3), deps.index(r_['dep']), tipos.index(r_['tipo'])] for r_ in timed]}

out = {
    'meta': {'generado': dt.date.today().isoformat(), 'corte': CORTE.isoformat(), 'fuente': 'Contraloría, Anexo 01 (2,238 obras), corte 30/09/2026',
             'estimacion_propia': True, 'tsd': TSD, 'r_baja': R_BAJA, 'bono10_set2026': BONO10_SET2026,
             'supuesto_inicio': '1 de julio del año de inicio declarado', 'formula': 'K x ((1+r)^t - 1)'},
    'totales': {k: (round(v, 3) if isinstance(v, float) else v) for k, v in tot.items()},
    'ref_inversion_completa': {k: (v if not isinstance(v, float) else round(v)) if k != 'linea2' else
                               {a: (round(b, 2) if isinstance(b, float) else b) for a, b in v.items()} for k, v in ref_inv.items()},
    'parciales': [{k: rnd(v) for k, v in m.items()} for m in parciales],
    'megaobras': [{k: rnd(v) for k, v in m.items()} for m in megas],
    'escenarios': {k: {a: (round(b, 4) if isinstance(b, float) else b) for a, b in v.items()} for k, v in escen.items()},
    'sensibilidad': {'rates': RATES, 'tols': TOLS, 'm': [[round(v) for v in row] for row in sens['m']]},
    'robustez': {k: (round(v) if isinstance(v, float) else v) for k, v in sin_mega.items()},
    'grupos': grupos,
    'casi': {'totales': {k: (round(v) if isinstance(v, float) else v) for k, v in casi_tot.items()},
             'lista': [{k: rnd(r_[k]) for k in KEEP} for r_ in casi_list]},
    'servicios': servicios,
    'calc': calc,
}
(R / 'data/costo.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

M = 1e6
print(f"obras {tot['obras']} con monto {tot['obras_con_monto']} con reloj {tot['obras_con_reloj']} excl {dict(excl)}")
print(f"K devengado {tot['k_fin']/M:,.1f} M | K fisico {tot['k_fis']/M:,.1f} M | dev=0: {tot['obras_devengado_cero']} obras (fis {tot['k_fis_devengado_cero']/M:,.1f} M)")
print('sin cui', tot['obras_sin_cui_costo0'], round(tot['k_fis_sin_cui']/M,1))
print(f"t mediana {tot['t_mediana']:.2f} media {tot['t_media']:.2f} ponderada {tot['t_ponderada']:.2f} t0={tot['obras_t0']}")
for k, v in escen.items():
    print(f"{k:8s} costo {v['costo']/M:,.1f} M  flujo anual {v['flujo_anual']/M:,.1f} M")
print('ref inversion completa', round(ref_inv['costo']/M,1), 'flujo', round(ref_inv['flujo_anual']/M,1), 'L2', {k:(round(v/M,2) if isinstance(v,float) and k!='t' else v) for k,v in ref_inv['linea2'].items()})
print('dudoso', tot['n_dudoso'], round(tot['k_fin_dudoso']/M,1), '->', round(tot['k_min_dudoso']/M,1), '| K bajo total', round(tot['k_min']/M,1))
print('parcial', tot['n_parcial'], round(tot['k_fin_parcial']/M,1), '->', round(tot['k_obra_parcial']/M,1), '| K obra total', round(tot['k_obra']/M,1))
for m in megas: print(' mega', m['infobras'], m['dep'], round(m['k_fin']/M), '->', round(m['k_obra']/M), 'fis', round(m['k_fis']/M), 'parcial', m['parcial'], 'co', round(m['co_central']/M))
print('sin mega', {k: (round(v / M, 1) if isinstance(v, float) else v) for k, v in sin_mega.items()})
print('casi parcial', casi_tot['n_parcial'], 'saldo inv completo', round(casi_tot['saldo_inv_completo']/M,1), 'k completo', round(casi_tot['k_fin_inv_completo']/M,1))
print(f"casi n {casi_tot['n']} saldo {casi_tot['saldo']/M:,.1f} K {casi_tot['k_fin']/M:,.1f} falta_fis {casi_tot['falta_fis']/M:,.1f} con PIM {casi_tot['con_pim']} pim {casi_tot['pim']/M:,.1f} co {casi_tot['co_central']/M:,.1f} saldo<K {casi_tot['n_saldo_menor_ejec']}")
for i, r in enumerate(RATES):
    print(f"r={r:.3f}", [f"{v/M:,.0f}" for v in sens['m'][i]])
print('top dep', [(g['g'], round(g['co_central'] / M)) for g in grupos['dep'][:5]])
print('size', (R / 'data/costo.json').stat().st_size)
