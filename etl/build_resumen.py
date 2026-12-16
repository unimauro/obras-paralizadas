"""Agregados para la portada (index.html) a partir de data/obras.json.

Uso: ~/.venvs/obras-paralizadas/bin/python -I etl/build_resumen.py
Salida: data/resumen.json. Solo lee data/obras.json (no lo modifica).
Cuadra contra las Tablas 6, 9 y 11 del informe de la Contraloría (corte 30/09/2026).
"""
import json, pathlib, collections

R = pathlib.Path(__file__).resolve().parent.parent
CORTE_ANIO = 2026
obras = json.loads((R / 'data/obras.json').read_text())

def num(v):
    return float(v) if isinstance(v, (int, float)) else 0.0

def agg(rows):
    return {'n': len(rows),
            'costo': round(sum(num(r['costo_act']) for r in rows), 2),
            'saldo': round(sum(num(r['saldo_inv']) for r in rows), 2)}

def group(key, rows=obras):
    g = collections.defaultdict(list)
    for r in rows:
        g[key(r)].append(r)
    return g

def anio(r):
    v = r.get('anio_inicio')
    if isinstance(v, (int, float)) and 1950 < v <= CORTE_ANIO:
        return int(v)
    if isinstance(v, str) and v.strip()[:4].isdigit():
        y = int(v.strip()[:4])
        return y if 1950 < y <= CORTE_ANIO else None
    return None  # "No declarado" u otros textos

DEP_GEO = {'P. C. DEL CALLAO': 'CALLAO'}  # nombre en el Excel -> nombre en el GeoJSON

out = {'corte': '2026-09-30', 'fuente': 'Contraloría General de la República, Anexo 01 del informe de obras paralizadas a setiembre 2026'}
out['total'] = agg(obras)
out['total']['con_pim'] = sum(1 for r in obras if r.get('tiene_pim') == 'SI')
# PIM 2026: usar la cifra de la Tabla 12 del informe (S/ 3,534.76 M); la suma de la columna del anexo no la reproduce.

# Modalidad x nivel (Tablas 6 y 11)
out['modalidad'] = []
for (m, nv), rows in sorted(group(lambda r: (r['modalidad'], r['nivel'])).items()):
    out['modalidad'].append({'modalidad': m, 'nivel': nv, **agg(rows)})
out['modalidad_total'] = [{'modalidad': m, **agg(rows)} for m, rows in
                          sorted(group(lambda r: r['modalidad']).items(), key=lambda kv: -len(kv[1]))]
out['nivel'] = [{'nivel': k, **agg(v)} for k, v in sorted(group(lambda r: r['nivel']).items())]

# Causales (Tabla 9)
out['causal'] = [{'causal': k, **agg(v)} for k, v in
                 sorted(group(lambda r: r['causal'] or 'SIN DATO').items(), key=lambda kv: -len(kv[1]))]
out['causal_modalidad'] = [{'causal': c, 'modalidad': m, 'n': len(v)} for (c, m), v in
                           sorted(group(lambda r: (r['causal'], r['modalidad'])).items())]

# Departamentos
deps = group(lambda r: r['dep'])
out['departamento'] = sorted([{'dep': k, 'geo': DEP_GEO.get(k, k), **agg(v),
                               'pct_contrata': round(100 * sum(1 for r in v if r['modalidad'] == 'Contrata') / len(v), 1)}
                              for k, v in deps.items()], key=lambda d: -d['n'])

# Avance físico: tramos de 10 puntos (100 % cae en el último tramo)
bins = [{'desde': i * 10, 'hasta': i * 10 + 10, 'n': 0, 'costo': 0.0, 'saldo': 0.0} for i in range(10)]
for r in obras:
    a = num(r['avance'])
    b = bins[min(int(a // 10), 9)]
    b['n'] += 1; b['costo'] += num(r['costo_act']); b['saldo'] += num(r['saldo_inv'])
for b in bins:
    b['costo'] = round(b['costo'], 2); b['saldo'] = round(b['saldo'], 2)
out['avance'] = {
    'tramos': bins,
    'mediana': sorted(num(r['avance']) for r in obras)[len(obras) // 2],
    'ge90': agg([r for r in obras if num(r['avance']) >= 90]),
    'ge80': agg([r for r in obras if num(r['avance']) >= 80]),
    'lt10': agg([r for r in obras if num(r['avance']) < 10]),
    'ge50': agg([r for r in obras if num(r['avance']) >= 50]),
}

# Antigüedad: año de inicio limpio
anios = group(lambda r: anio(r))
out['anio_inicio'] = [{'anio': k, **agg(v)} for k, v in sorted(((k, v) for k, v in anios.items() if k), key=lambda kv: kv[0])]
out['anio_no_declarado'] = len(anios.get(None, []))
mas10 = [r for r in obras if anio(r) and CORTE_ANIO - anio(r) > 10]
out['antiguedad'] = {'corte_anio': CORTE_ANIO,
                     'mas_de_10': agg(mas10),
                     'mas_de_5': agg([r for r in obras if anio(r) and CORTE_ANIO - anio(r) > 5]),
                     'mas_antigua': min(k for k in anios if k)}

# Tipo de obra (nivel 1 -> nivel 2)
out['tipo'] = []
for t1, rows in sorted(group(lambda r: r['tipo1'] or 'Sin dato').items(), key=lambda kv: -len(kv[1])):
    hijos = [{'tipo2': t2, **agg(v)} for t2, v in sorted(group(lambda r: r['tipo2'] or 'Sin dato', rows).items(), key=lambda kv: -len(kv[1]))]
    out['tipo'].append({'tipo1': t1, **agg(rows), 'hijos': hijos})
out['tipo3_top'] = [{'tipo3': k, **agg(v)} for k, v in
                    sorted(group(lambda r: r['tipo3'] or 'Sin dato').items(), key=lambda kv: -len(kv[1]))[:20]]

# Top 15 por costo actualizado
keep = ('n', 'infobras', 'cui', 'inversion', 'obra', 'costo_et', 'entidad', 'dep', 'prov', 'modalidad', 'nivel', 'causal', 'avance', 'costo_act', 'saldo_inv', 'anio_inicio', 'tipo2')
out['top15'] = [{k: r.get(k) for k in keep} for r in sorted(obras, key=lambda r: -num(r['costo_act']))[:15]]

# Advertencia de lectura: costo_act/saldo_inv son de la INVERSIÓN (CUI) completa, no del componente
# paralizado. La mayor fila (Línea 2 del Metro, CUI 2233850) se registra contra una obra de S/ 19 M.
mayor = max(obras, key=lambda r: num(r['costo_act']))
resto = [r for r in obras if r is not mayor]
out['mayor_inversion'] = {k: mayor.get(k) for k in ('infobras', 'cui', 'inversion', 'obra', 'entidad', 'modalidad', 'nivel',
                                                     'causal', 'avance', 'costo_et', 'costo_act', 'saldo_inv')}
out['sin_mayor'] = {'total': agg(resto),
                    'contrata_gn': agg([r for r in resto if r['modalidad'] == 'Contrata' and r['nivel'] == 'GOBIERNO NACIONAL']),
                    'contrata': agg([r for r in resto if r['modalidad'] == 'Contrata'])}
out['costo_obra_et'] = {'total': round(sum(num(r['costo_et']) for r in obras), 2),
                        'por_modalidad': {m: round(sum(num(r['costo_et']) for r in v), 2)
                                          for m, v in group(lambda r: r['modalidad']).items()}}
out['costo_act_vacio'] = sum(1 for r in obras if not isinstance(r['costo_act'], (int, float)))

(R / 'data/resumen.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

# Chequeos contra el informe
t = out['total']
print('obras', t['n'], 'costo', t['costo'], 'saldo', t['saldo'])
assert t['n'] == 2238 and abs(t['costo'] - 67852656825.33) < 1 and abs(t['saldo'] - 30700203038.62) < 1
mt = {m['modalidad']: m for m in out['modalidad_total']}
assert mt['Contrata']['n'] == 1077 and mt['Administración directa']['n'] == 1116
assert abs(mt['Contrata']['costo'] - 55774118442.04) < 5
gn = [m for m in out['modalidad'] if m['modalidad'] == 'Contrata' and m['nivel'] == 'GOBIERNO NACIONAL'][0]
assert gn['n'] == 299 and abs(gn['costo'] - 37984517402.65) < 5
inc = [c for c in out['causal'] if c['causal'] == 'INCUMPLIMIENTO DE CONTRATO'][0]
assert inc['n'] == 551 and abs(inc['costo'] - 39231470400.43) < 5
print('contrata %', round(100 * mt['Contrata']['costo'] / t['costo'], 2), 'incumpl % n', round(100 * inc['n'] / t['n'], 2), '% costo', round(100 * inc['costo'] / t['costo'], 2))
print('avance>=90', out['avance']['ge90'], '<10', out['avance']['lt10'], 'mediana', out['avance']['mediana'])
print('>10 años', out['antiguedad']['mas_de_10'], 'no declarado', out['anio_no_declarado'])
print('OK')
