"""Concilia las tablas del Informe N° 003-2026-CG/SESNC (data/informe.json) con los anexos procesados
(data/obras.json = Anexo 01; data/control.json = Anexo 02) -> data/informe_conciliacion.json.

Para cada celda numérica de las Tablas 3-16 recalcula el valor desde los anexos y marca:
  ok      = coincide (conteos exactos; montos con tolerancia de S/ 1; porcentajes ±0.0001 por redondeo)
  dif     = no coincide (se guarda informe, recalculado y diferencia)
Además documenta la interpretación de las columnas del inventario MEF (en_inventario / fecha_inventario).
Uso: ~/.venvs/obras-paralizadas/bin/python -I etl/informe_conciliacion.py
"""
import json, pathlib, unicodedata, collections as C

R = pathlib.Path(__file__).resolve().parent.parent
inf = json.loads((R / 'data/informe.json').read_text())
O = json.loads((R / 'data/obras.json').read_text())
K = json.loads((R / 'data/control.json').read_text())


def norm(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().upper()
    return ' '.join(s.replace('.', ' ').split())


DEP_ALIAS = {'P C DEL CALLAO': 'CALLAO'}
NIV = {'gn': 'GOBIERNO NACIONAL', 'gr': 'GOBIERNO REGIONAL', 'gl': 'GOBIERNO LOCAL'}
TOT = len(O)
TOT_COSTO = sum(o['costo_act'] or 0 for o in O)
TOT_SALDO = sum(o['saldo_inv'] or 0 for o in O)


def dep_key(lbl):
    k = norm(lbl)
    return DEP_ALIAS.get(k, k)


def agg(rows):
    return {'n': len(rows), 'costo_act': round(sum(r['costo_act'] or 0 for r in rows), 2),
            'saldo_inv': round(sum(r['saldo_inv'] or 0 for r in rows), 2),
            'pim2026': round(sum(r['pim2026'] or 0 for r in rows), 2)}


def calc_obras(rows, cols, base_n=TOT, base_costo=TOT_COSTO, base_saldo=TOT_SALDO):
    a = agg(rows)
    out = {}
    for c in cols:
        if c in ('n', 'costo_act', 'saldo_inv', 'pim2026'):
            out[c] = a[c]
        elif c == 'pct_n':
            out[c] = a['n'] / base_n
        elif c == 'pct_costo':
            out[c] = a['costo_act'] / base_costo
        elif c == 'pct_saldo':
            out[c] = a['saldo_inv'] / base_saldo
        elif c[:2] in NIV and c.endswith('_n'):
            out[c] = sum(1 for r in rows if r['nivel'] == NIV[c[:2]])
        elif c[:2] in NIV and c.endswith('_costo'):
            out[c] = round(sum(r['costo_act'] or 0 for r in rows if r['nivel'] == NIV[c[:2]]), 2)
    return out


def cmp(col, a, b):
    if a is None and b in (None, 0, 0.0):
        return True
    if a is None or b is None:
        return False
    if col.startswith('pct') or col.endswith('_pct'):
        return abs(a - b) <= 0.00011
    if isinstance(a, float) or 'costo' in col or 'saldo' in col or 'pim' in col:
        return abs(a - b) <= 1.0
    return a == b


# --- selectores de filas por tabla -------------------------------------------------------------
SECT = {
    'Transportes y Comunicaciones': {'TRANSPORTES Y COMUNICACIONES'},
    'Vivienda, Construcción y Saneamiento': {'VIVIENDA CONSTRUCCIÓN Y SANEAMIENTO'},
    'Educación': {'EDUCACIÓN/CULTURA', 'EDUCACIÓN'},
    'Agricultura': {'AGRICULTURA'},
    'Salud': {'SALUD'},
}
SECT_ALL = set().union(*SECT.values())
RANGO = {'<= 1 millón': '<= 1 millón', 'Entre 1 y 3 millones': '> 1 millón y <=3 millones',
         'Entre 3 y 10 millones': '> 3 millones y <=10 millones', 'Entre 10 y 100 millones': '> 10 millones y <=100 millones',
         'Entre 100 y 200 millones': '> 100 millones y <=200 millones',
         'Entre 200 y 1000 millones': '> 200 millones y <=1000 millones', '>1000 millones': '>1000 millones'}
EVENTO = {'Proceso Normal': 'Proceso Normal', 'Reconstrucción con Cambios': 'Reconstrucción con Cambios',
          'Emblemáticas': 'Emblematicas', 'Reactivación Económica': 'Reactivación Económica'}


def sel(tnum, fila):
    if fila.startswith('Total'):
        if tnum == 11:
            return [o for o in O if o['modalidad'] in ('Contrata', 'Administración directa')]
        return O
    if tnum in (3, 13):
        return [o for o in O if dep_key(o['dep']) == dep_key(fila)]
    if tnum == 4:
        return [o for o in O if o['nivel'] == fila.upper()]
    if tnum == 5:
        if fila == 'Otros sectores':
            return [o for o in O if o['sector'] not in SECT_ALL]
        return [o for o in O if o['sector'] in SECT[fila]]
    if tnum in (6, 11):
        return [o for o in O if o['modalidad'] == fila]
    if tnum == 7:
        return [o for o in O if o['rango'] == RANGO[fila]]
    if tnum == 8:
        return [o for o in O if o['rango_avance'] == fila]
    if tnum == 9:
        return [o for o in O if norm(o['causal']) == norm(fila)]
    if tnum == 10:
        return [o for o in O if o['evento'] == EVENTO[fila]]
    if tnum == 12:
        return [o for o in O if o['tiene_pim'] == ('SI' if fila.startswith('Con') else 'NO')]
    raise KeyError((tnum, fila))


def conciliar_obras(t):
    filas = []
    tnum = t['num']
    for f in t['filas']:
        rows = sel(tnum, f['fila'])
        cols = [c for c in f if c != 'fila']
        base = {}
        if tnum == 11:
            base = dict(base_n=sum(1 for o in O if o['modalidad'] in ('Contrata', 'Administración directa')))
        if tnum == 13:
            calc = {'n': len(rows), 'con_pim_n': sum(1 for o in rows if o['tiene_pim'] == 'SI'),
                    'sin_pim_n': sum(1 for o in rows if o['tiene_pim'] == 'NO')}
            calc['con_pim_pct'] = calc['con_pim_n'] / calc['n']
            calc['sin_pim_pct'] = calc['sin_pim_n'] / calc['n']
        else:
            calc = calc_obras(rows, cols, **base)
        celdas = []
        for c in cols:
            a, b = f[c], calc.get(c)
            ok = cmp(c, a, b)
            celdas.append({'col': c, 'informe': a, 'calculado': round(b, 6) if isinstance(b, float) else b, 'ok': ok,
                           **({} if ok or a is None or b is None else {'diferencia': round(b - a, 4)})})
        filas.append({'fila': f['fila'], 'ok': all(x['ok'] for x in celdas), 'celdas': celdas})
    return filas


# --- control (Tablas 14-16) -----------------------------------------------------------------------
TIPO = {'Control Previo': 'Control Previo', 'Control Simultáneo': 'Control Simultáneo', 'Control Posterior': 'Control Posterior'}
NIVK = {'gn': 'GOBIERNO CENTRAL', 'gr': 'GOBIERNO REGIONAL', 'gl': 'GOBIERNO LOCAL'}
servicios = {}  # numero_informe -> (tipo, nivel)   (servicios únicos)
for k in K:
    servicios.setdefault(k['numero_informe'], (k['tipo_control'], k['nivel_gobierno']))
srv_dep = {(k['numero_informe'], dep_key(k['departamento_obra'])): k['tipo_control'] for k in K}  # registros servicio×departamento
TOTAL_SRV = len(servicios)


def conciliar_control(t):
    filas = []
    for f in t['filas']:
        lab = f['fila']
        if t['num'] in (14, 15):
            S = [v for v in servicios.values() if lab == 'Total' or v[0] == TIPO[lab]]
            calc = {'n': len(S), 'pct_n': len(S) / TOTAL_SRV}
            for p, nv in NIVK.items():
                calc[p + '_n'] = sum(1 for v in S if v[1] == nv)
                calc[p + '_pct'] = calc[p + '_n'] / TOTAL_SRV
        else:  # 16: por departamento, registros únicos servicio×departamento (ver nota (*) del informe)
            D = [tp for (num, d), tp in srv_dep.items() if lab == 'Total' or d == dep_key(lab)]
            if lab == 'Total':  # el total del informe descuenta reiteraciones de Control Simultáneo
                calc = {'previo': sum(1 for v in servicios.values() if v[0] == 'Control Previo'),
                        'simultaneo': sum(1 for v in servicios.values() if v[0] == 'Control Simultáneo'),
                        'posterior': sum(1 for v in servicios.values() if v[0] == 'Control Posterior'), 'n': TOTAL_SRV}
            else:
                calc = {'previo': D.count('Control Previo'), 'simultaneo': D.count('Control Simultáneo'),
                        'posterior': D.count('Control Posterior'), 'n': len(D)}
        cols = [c for c in f if c != 'fila']
        celdas = []
        for c in cols:
            a, b = f[c], calc.get(c)
            if a is None and b == 0:
                ok = True
            else:
                ok = cmp(c, a, b)
            celdas.append({'col': c, 'informe': a, 'calculado': round(b, 6) if isinstance(b, float) else b, 'ok': ok,
                           **({} if ok or a is None or b is None else {'diferencia': round(b - a, 4)})})
        filas.append({'fila': lab, 'ok': all(x['ok'] for x in celdas), 'celdas': celdas})
    return filas


def main():
    tablas = []
    for t in inf['tablas']:
        filas = conciliar_control(t) if t['num'] >= 14 else conciliar_obras(t)
        n_c = sum(len(f['celdas']) for f in filas)
        n_ok = sum(c['ok'] for f in filas for c in f['celdas'])
        tablas.append({'num': t['num'], 'pagina': t['pagina'], 'titulo': t['titulo'], 'celdas': n_c, 'celdas_ok': n_ok,
                       'ok': n_c == n_ok, 'filas': filas})

    # --- verificación interna de cifras del texto del informe ------------------------------------
    srv_dep_sim = sum(1 for v in srv_dep.values() if v == 'Control Simultáneo')
    texto = [
        {'afirmacion': 'Cusco, Puno, Lima, Áncash y Ayacucho suman el 49.60% de las obras', 'pagina': 8,
         'calculado': round((364 + 232 + 177 + 172 + 165) / TOT, 6), 'ok': abs((364 + 232 + 177 + 172 + 165) / TOT - 0.496) < 0.0001},
        {'afirmacion': 'Contrata representa el 82.2% del costo actualizado', 'pagina': 10,
         'calculado': round(sum(o['costo_act'] or 0 for o in O if o['modalidad'] == 'Contrata') / TOT_COSTO, 6),
         'ok': abs(sum(o['costo_act'] or 0 for o in O if o['modalidad'] == 'Contrata') / TOT_COSTO - 0.822) < 0.0005},
        {'afirmacion': '520 obras con avance ≥80% = 23,24% del total', 'pagina': 10,
         'calculado': round(sum(1 for o in O if o['rango_avance'] in ('80 - 90%', '90 - 100%')) / TOT, 6),
         'ok': sum(1 for o in O if o['rango_avance'] in ('80 - 90%', '90 - 100%')) == 520},
        {'afirmacion': '22 obras (0.98%) bajo otras modalidades (distintas de AD, contrata y núcleo ejecutor)', 'pagina': 15,
         'calculado': sum(1 for o in O if o['modalidad'] not in ('Contrata', 'Administración directa', 'Por núcleo ejecutor')),
         'ok': sum(1 for o in O if o['modalidad'] not in ('Contrata', 'Administración directa', 'Por núcleo ejecutor')) == 22},
        {'afirmacion': 'Nota (*) Tabla 16: 3,433 registros de Control Simultáneo por departamento; 3,383 únicos', 'pagina': 14,
         'calculado': {'registros_servicio_x_departamento': srv_dep_sim,
                       'unicos': sum(1 for v in servicios.values() if v[0] == 'Control Simultáneo')},
         'ok': srv_dep_sim == 3433},
        {'afirmacion': 'Suma PIM 2026 de obras con PIM = S/ 3,534.76 millones', 'pagina': 12,
         'calculado': round(sum(o['pim2026'] or 0 for o in O), 2),
         'ok': abs(sum(o['pim2026'] or 0 for o in O) - 3534762642.00) <= 1},
    ]
    # Tabla 5 (p. 9) dice "Gobierno Regional ... S/ 13 060 millones" sin separador: es tipografía, no error.

    # --- columnas del inventario MEF (Anexo 01) --------------------------------------------------
    cnt = lambda f: sum(1 for o in O if f(o))
    inv_si = cnt(lambda o: o['fecha_inventario'] == 'SI')
    inventario = {
        'problema': 'En el Anexo 01, la columna "ESTA EN EL INVENTARIO OBRAS PARALIZADAS MEF" (en_inventario) está vacía en las '
                    '2,238 filas, y la columna siguiente "FECHA DE REGISTRO EN EL INVENTARIO" (fecha_inventario) no contiene '
                    'fechas sino SI/NO.',
        'conteos': {
            'en_inventario_vacio': cnt(lambda o: o['en_inventario'] is None),
            'fecha_inventario_SI': inv_si, 'fecha_inventario_NO': cnt(lambda o: o['fecha_inventario'] == 'NO'),
            'tiene_inf_sit_SI': cnt(lambda o: o['tiene_inf_sit'] == 'SI'),
            'tiene_inf_sit_SI_y_inventario_SI': cnt(lambda o: o['tiene_inf_sit'] == 'SI' and o['fecha_inventario'] == 'SI'),
            'tiene_inf_sit_SI_y_inventario_NO': cnt(lambda o: o['tiene_inf_sit'] == 'SI' and o['fecha_inventario'] == 'NO'),
            'priorizada_SI': cnt(lambda o: o['priorizada'] == 'SI'),
            'priorizada_SI_y_inventario_SI': cnt(lambda o: o['priorizada'] == 'SI' and o['fecha_inventario'] == 'SI'),
            'fecha_prior_vacia_y_inventario_NO': cnt(lambda o: o['fecha_prior'] is None and o['fecha_inventario'] == 'NO'),
            'fecha_prior_cero_y_inventario_SI_no_priorizada': cnt(lambda o: o['fecha_prior'] == 0 and o['fecha_inventario'] == 'SI'),
            'fecha_prior_fecha_y_priorizada_SI': cnt(lambda o: isinstance(o['fecha_prior'], str) and o['priorizada'] == 'SI'),
            'url_inf_sit_presente_si_tiene_inf_sit': cnt(lambda o: o['tiene_inf_sit'] == 'SI' and o['url_inf_sit']),
            'url_prior_presente_si_priorizada': cnt(lambda o: o['priorizada'] == 'SI' and o['url_prior']),
        },
        'interpretacion': 'fecha_inventario contiene en realidad la respuesta SI/NO a "¿Está en el Inventario de obras paralizadas '
                          'del MEF?", y la fecha de registro en el inventario NO viene en el Anexo (la columna en_inventario '
                          'vacía es la que quedó sin datos). No es un corrimiento de todo el bloque: las columnas siguientes '
                          '(informe de estado situacional, lista priorizada y sus fechas/URL) son coherentes entre sí. '
                          'Evidencia: (1) las 306 obras con informe de estado situacional y las 152 en lista priorizada están '
                          'todas marcadas SI en fecha_inventario (sólo una obra del inventario puede tener esos registros); '
                          '(2) fecha_prior está vacía exactamente en las 1,509 obras con NO y vale 0 en las 577 del inventario '
                          'no priorizadas, es decir, sólo se rellenó para obras del inventario. El informe (p. 8) confirma que '
                          'usó el "Inventario de obras públicas paralizadas del Banco de Inversiones" como fuente, pero no '
                          'publica cuántas obras están en él.',
        'uso_recomendado': 'Tratar fecha_inventario como booleano en_inventario_mef (SI/NO). No hay fecha de registro. '
                           'fecha_prior = 0 debe leerse como "sin fecha" (no priorizada).',
        'resultado': {'en_inventario_mef_SI': inv_si, 'pct': round(inv_si / TOT, 6),
                      'fuera_del_inventario': TOT - inv_si},
    }

    # --- otras observaciones de calidad de datos ----------------------------------------------------
    calidad = {
        'saldo_obra_negativo': cnt(lambda o: isinstance(o['saldo_obra'], (int, float)) and o['saldo_obra'] < 0),
        'saldo_obra_nulo': cnt(lambda o: o['saldo_obra'] is None),
        'costo_act_nulo_cui_compartido': cnt(lambda o: o['costo_act'] is None),
        'costo_act_cero': cnt(lambda o: o['costo_act'] == 0),
        'costo_act_cero_sin_cui': cnt(lambda o: o['costo_act'] == 0 and not o['cui']),
        'infobras_duplicados': [k for k, v in C.Counter(o['infobras'] for o in O).items() if v > 1],
        'mayor_fila': (lambda m: {'infobras': m['infobras'], 'cui': m['cui'], 'costo_act': m['costo_act'],
                                  'pct_total': round(m['costo_act'] / TOT_COSTO, 6), 'costo_et': m['costo_et'],
                                  'rango_avance': m['rango_avance']})(max(O, key=lambda o: o['costo_act'] or 0)),
        'saldo_inv_mayor_que_costo_act': cnt(lambda o: (o['saldo_inv'] or 0) > (o['costo_act'] or 0) + 1),
        'cui_nulo': cnt(lambda o: not o['cui']),
        'avance_fuera_0_100': cnt(lambda o: o['avance'] is not None and not (0 <= o['avance'] <= 100)),
        'anio_inicio_min': min(o['anio_inicio'] for o in O if isinstance(o['anio_inicio'], int)),
        'anio_inicio_max': max(o['anio_inicio'] for o in O if isinstance(o['anio_inicio'], int)),
        'anio_inicio_no_declarado': cnt(lambda o: not isinstance(o['anio_inicio'], int)),
        'sectores_en_anexo': dict(C.Counter(o['sector'] for o in O).most_common()),
        'nota_sectores': 'La Tabla 5 agrupa los sectores del Anexo: "Educación" = EDUCACIÓN/CULTURA + EDUCACIÓN; "Otros sectores" = '
                         'todos los no listados (incluye SANEAMIENTO, ENERGÍA Y MINAS, OTRAS INFRAESTRUCTURAS, etc.).',
        'control_url_localhost': sum(1 for k in K if (k.get('url_spic_informe') or '').startswith('http://localhost')),
        'control_sin_url': sum(1 for k in K if not k.get('url_spic_informe')),
        'control_filas_vs_servicios': {'filas_anexo02': len(K), 'servicios_unicos_numero_informe': TOTAL_SRV,
                                       'obras_con_al_menos_un_servicio': len({k['codigo_infobras'] for k in K})},
    }

    pim_vacio = [o for o in O if o['tiene_pim'] == 'SI' and not o['pim2026']]
    calidad['pim2026'] = {
        'informe_tabla12': 3534762642.00, 'suma_anexo01': round(sum(o['pim2026'] or 0 for o in O), 2),
        'diferencia': round(sum(o['pim2026'] or 0 for o in O) - 3534762642.00, 2),
        'obras_tiene_pim_SI_con_monto_vacio_o_cero': len(pim_vacio),
        'infobras_de_esas_obras': [o['infobras'] for o in pim_vacio],
        'cui_repetidos_en_anexo': sum(1 for v in C.Counter(o['cui'] for o in O if o['cui']).values() if v > 1),
        'explicacion': 'No se pudo reproducir el PIM 2026 total de la Tabla 12 (S/ 3,534.76 millones) desde el Anexo 01, que suma '
                       'S/ 3,196.99 millones (S/ 337.77 millones menos). El número de obras con PIM (763) sí coincide. '
                       'Hipótesis no verificada: las obras marcadas "SI" con monto vacío o 0 y los CUI repetidos (una inversión '
                       'con varias obras) cuyo PIM sólo se registró en una fila. Para cifras de PIM se usa la del informe.',
    }

    resumen = {'tablas': len(tablas), 'tablas_ok': sum(t['ok'] for t in tablas),
               'celdas': sum(t['celdas'] for t in tablas), 'celdas_ok': sum(t['celdas_ok'] for t in tablas)}
    out = {'generado_por': 'etl/informe_conciliacion.py', 'criterio': 'conteos exactos; montos ±S/ 1; porcentajes ±0.011 pp',
           'resumen': resumen, 'tablas': tablas, 'afirmaciones_texto': texto, 'inventario_mef': inventario,
           'calidad_datos': calidad}
    (R / 'data/informe_conciliacion.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(resumen)
    for t in tablas:
        if not t['ok']:
            for f in t['filas']:
                for c in f['celdas']:
                    if not c['ok']:
                        print(t['num'], f['fila'], c)
    for x in texto:
        print(x['ok'], x['afirmacion'], x['calculado'])
    print(json.dumps(inventario['conteos'], indent=0))
    print(json.dumps({k: v for k, v in calidad.items() if k != 'sectores_en_anexo'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
