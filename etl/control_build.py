"""Construye data/control_resumen.json para control.html.

Entrada: data/obras.json (Anexo 01, 2,238 obras) y data/control.json (Anexo 02, 3,975 filas servicio x obra),
         + muestra SPIC descargada por etl/control_spic_muestra.py (ruta como 1er argumento, opcional).
Uso: ~/.venvs/obras-paralizadas/bin/python -I etl/control_build.py <scratch>/control/spic
Notas de método:
 - Una fila del Anexo 02 = un servicio de control vinculado a una obra. Un mismo informe puede cubrir varias obras:
   3,975 filas = 3,581 informes únicos (coincide con la Tabla 14 del informe CGR).
 - El cruce es por codigo_infobras (Anexo 02) = infobras (Anexo 01). Dos códigos Infobras se repiten en el Anexo 01.
 - costo_act es el "costo actualizado" de la inversión (CUI) según el Anexo 01; puede abarcar más que la obra paralizada.
"""
import json, re, sys, pathlib
import pandas as pd

R = pathlib.Path(__file__).resolve().parent.parent
o = pd.DataFrame(json.load(open(R/'data/obras.json')))
c = pd.DataFrame(json.load(open(R/'data/control.json')))
c['tipo_organo'] = c.tipo_organo.str.strip().str.lower().map(
    {'organo de control institucional': 'OCI de la entidad', 'contraloria general': 'Contraloría (sede/gerencias)'})
o['anio'] = pd.to_numeric(o.anio_inicio, errors='coerce')
o['et'] = pd.to_numeric(o.costo_et, errors='coerce')
L2 = 514406  # Línea 2 del Metro (CUI 2233850): costo_act S/ 17,105 M de la inversión; la obra paralizada cuesta S/ 19.1 M (exp. técnico). Ver AGENTS_BRIEF "Hallazgo transversal".
# Rango por costo de obra según expediente técnico (mismos umbrales que el Anexo 01)
BINS_ET = [(-1, 1e6, '<= 1 millón'), (1e6, 3e6, '> 1 millón y <=3 millones'), (3e6, 1e7, '> 3 millones y <=10 millones'), (1e7, 1e8, '> 10 millones y <=100 millones'),
           (1e8, 2e8, '> 100 millones y <=200 millones'), (2e8, 1e9, '> 200 millones y <=1000 millones'), (1e9, 1e15, '>1000 millones')]
def rango_et(v):
    if pd.isna(v): return None
    for a, b, k in BINS_ET:
        if a < v <= b: return k
ids = set(c.codigo_infobras)
o['ctrl'] = o.infobras.isin(ids)
nserv = c.groupby('codigo_infobras').size()
o['n_serv'] = o.infobras.map(nserv).fillna(0).astype(int)
u = c.drop_duplicates('numero_informe')  # informes únicos
M = 1e6
def r2(x): return None if pd.isna(x) else round(float(x), 2)

out = {'meta': {
    'fuente': 'Contraloría General de la República — Informe de obras paralizadas a setiembre 2026, Anexos 01 y 02',
    'corte': '2026-09-30', 'generado_por': 'etl/control_build.py'}}

# ---------- 1. Cobertura ----------
tot_c, tot_s = o.costo_act.sum(), o.saldo_inv.sum()
oc = o[o.ctrl]
out['cobertura'] = {
    'obras': len(o), 'obras_con_control': int(o.ctrl.sum()), 'codigos_infobras_con_control': int(c.codigo_infobras.nunique()),
    'pct_obras': r2(100*o.ctrl.mean()),
    'costo_total_M': r2(tot_c/M), 'costo_con_control_M': r2(oc.costo_act.sum()/M), 'pct_costo': r2(100*oc.costo_act.sum()/tot_c),
    'saldo_total_M': r2(tot_s/M), 'saldo_con_control_M': r2(oc.saldo_inv.sum()/M), 'pct_saldo': r2(100*oc.saldo_inv.sum()/tot_s),
    'obras_sin_control': int((~o.ctrl).sum()), 'costo_sin_control_M': r2(o[~o.ctrl].costo_act.sum()/M),
    'saldo_sin_control_M': r2(o[~o.ctrl].saldo_inv.sum()/M),
    'filas_anexo02': len(c), 'informes_unicos': int(c.numero_informe.nunique()),
    'sin_control_mas_100M': int(((~o.ctrl) & (o.costo_act > 1e8)).sum()),
    'sin_control_mas_10M': int(((~o.ctrl) & (o.costo_act > 1e7)).sum()),
}
orden_rango = ['<= 1 millón', '> 1 millón y <=3 millones', '> 3 millones y <=10 millones', '> 10 millones y <=100 millones',
               '> 100 millones y <=200 millones', '> 200 millones y <=1000 millones', '>1000 millones']
g = o.groupby('rango').agg(n=('n', 'size'), con=('ctrl', 'sum')).reindex(orden_rango)
sin_odo = set(c[c.tipo_accion != 'ORIENTACIÓN DE OFICIO'].codigo_infobras)
m_odo = o.infobras.isin(sin_odo)
out['cobertura']['sin_orientacion_obras'] = int(m_odo.sum())
out['cobertura']['sin_orientacion_pct'] = r2(100*m_odo.mean())
out['cobertura']['sin_orientacion_pct_costo'] = r2(100*o[m_odo].costo_act.sum()/tot_c)
odo = c[c.tipo_accion == 'ORIENTACIÓN DE OFICIO'].groupby(['codigo_infobras', 'ano_emision_de_informe']).size()
out['cobertura']['obras_odo_masivas'] = int(odo[odo >= 10].reset_index().codigo_infobras.nunique())  # >=10 orientaciones de oficio en un mismo año
out['por_rango'] = [{'rango': k, 'obras': int(v.n), 'con_control': int(v.con), 'pct': r2(100*v.con/v.n)} for k, v in g.iterrows()]
o['rango_et'] = o.et.map(rango_et)
g = o.groupby('rango_et').agg(n=('n', 'size'), con=('ctrl', 'sum')).reindex(orden_rango)
out['por_rango_et'] = [{'rango': k, 'obras': int(v.n), 'con_control': int(v.con), 'pct': r2(100*v.con/v.n)} for k, v in g.dropna().iterrows()]
# Sensibilidad Línea 2 y costo de obra según expediente
x = o[o.infobras != L2]; l2 = o[o.infobras == L2].iloc[0]
cv = out['cobertura']
cv.update({
    'l2': {'infobras': L2, 'obra': l2.obra, 'costo_act_M': r2(l2.costo_act/M), 'costo_et_M': r2(l2.et/M), 'con_control': bool(l2.ctrl)},
    'sin_l2_costo_total_M': r2(x.costo_act.sum()/M), 'sin_l2_costo_con_control_M': r2(x[x.ctrl].costo_act.sum()/M),
    'sin_l2_pct_costo': r2(100*x[x.ctrl].costo_act.sum()/x.costo_act.sum()), 'sin_l2_pct_saldo': r2(100*x[x.ctrl].saldo_inv.sum()/x.saldo_inv.sum()),
    'et_total_M': r2(o.et.sum()/M), 'et_con_control_M': r2(o[o.ctrl].et.sum()/M), 'pct_costo_et': r2(100*o[o.ctrl].et.sum()/o.et.sum()),
    'et_sin_control_M': r2(o[~o.ctrl].et.sum()/M),
    'sin_control_et_mas_100M': int(((~o.ctrl) & (o.et > 1e8)).sum()), 'sin_control_et_mas_10M': int(((~o.ctrl) & (o.et > 1e7)).sum()),
    'conteo': 'Obras contadas por fila del Anexo 01 (2,238). Los códigos Infobras 26346 y 539557 aparecen dos veces: 1,185 códigos con control = 1,186 filas.'})
g = o.groupby('nivel').agg(n=('n', 'size'), con=('ctrl', 'sum'), serv=('n_serv', 'sum'))
out['por_nivel'] = [{'nivel': k, 'obras': int(v.n), 'con_control': int(v.con), 'pct': r2(100*v.con/v.n), 'servicios': int(v.serv)} for k, v in g.iterrows()]

# grandes obras sin control (top 25 por costo actualizado)
nc = o[~o.ctrl].sort_values('costo_act', ascending=False).head(25)
def fila_sin(r): return {
    'infobras': int(r.infobras), 'obra': r.obra, 'entidad': r.entidad, 'nivel': r.nivel, 'dep': r.dep,
    'costo_M': r2(r.costo_act/M), 'costo_et_M': r2(r.costo_et/M) if isinstance(r.costo_et, (int, float)) else None,
    'verificar': bool(isinstance(r.costo_et, (int, float)) and r.costo_et > 0 and r.costo_act / r.costo_et > 10), 'saldo_M': r2((r.saldo_inv or 0)/M), 'avance': r.avance, 'anio_inicio': r.anio_inicio,
    'modalidad': r.modalidad, 'causal': r.causal}
out['grandes_sin_control'] = [fila_sin(r) for r in nc.itertuples()]
nce = o[~o.ctrl].sort_values('et', ascending=False).head(25)
out['grandes_sin_control_et'] = [fila_sin(r) for r in nce.itertuples()]

# Ley 31358: control concurrente a inversiones > S/ 10 millones (aplicación según fecha/norma; ver nota en la página)
ccset = set(c[c.tipo_accion == 'CONTROL CONCURRENTE'].codigo_infobras)
def l31358(s): return {'obras': int(len(s)), 'con_concurrente': int(s.infobras.isin(ccset).sum()), 'con_cualquier_control': int(s.infobras.isin(ids).sum()),
                       'costo_sin_concurrente_M': r2(s[~s.infobras.isin(ccset)].costo_act.sum()/M)}
out['ley31358'] = {'mayor_10M': l31358(o[o.costo_act > 1e7]), 'mayor_10M_inicio_2022': l31358(o[(o.costo_act > 1e7) & (o.anio >= 2022)]),
                   'mayor_10M_et': l31358(o[o.et > 1e7])}

# ---------- 2. Tipos ----------
out['tipo_control'] = [{'tipo': k, 'informes': int(v)} for k, v in u.tipo_control.value_counts().items()]
ta = c.groupby(['tipo_accion', 'tipo_control']).agg(filas=('numero_informe', 'size'), informes=('numero_informe', 'nunique'),
                                                     obras=('codigo_infobras', 'nunique')).reset_index().sort_values('informes', ascending=False)
out['tipo_accion'] = ta.to_dict('records')

# ---------- 3. Cronología ----------
ya = u.ano_emision_de_informe.value_counts().sort_index()
yt = pd.crosstab(u.ano_emision_de_informe, u.tipo_control)
out['por_anio'] = [{'anio': int(a), 'informes': int(ya[a]), **{k: int(yt.loc[a, k]) for k in yt.columns}} for a in ya.index]
ia = o.anio.value_counts().sort_index()
out['obras_por_anio_inicio'] = [{'anio': int(a), 'obras': int(v)} for a, v in ia.items()]
cc = c.merge(o.drop_duplicates('infobras')[['infobras', 'anio']], left_on='codigo_infobras', right_on='infobras', how='left')
cc['desfase'] = cc.ano_emision_de_informe - cc.anio
d = cc.desfase.dropna()
out['desfase'] = {
    'filas_con_anio': int(d.size), 'mediana': r2(d.median()),
    'antes_inicio': int((d < 0).sum()), 'mismo_anio': int((d == 0).sum()), 'despues_1_3': int(((d >= 1) & (d <= 3)).sum()),
    'despues_4_mas': int((d >= 4).sum()),
    'hist': [{'desfase': int(k), 'servicios': int(v)} for k, v in d.clip(-3, 10).value_counts().sort_index().items()]}
first = cc.groupby('codigo_infobras').agg(primero=('ano_emision_de_informe', 'min'), ultimo=('ano_emision_de_informe', 'max'), anio=('anio', 'first'))
first = first.dropna()
out['primer_control'] = {
    'obras': int(len(first)), 'mediana_anios_inicio_a_primer_control': r2((first.primero - first.anio).median()),
    'ultimo_control_2025_2026': int((first.ultimo >= 2025).sum()),
    'ultimo_control_antes_2022': int((first.ultimo < 2022).sum())}
txt = (c.titulo_informe.fillna('') + ' ' + c.nombre_servicio_control.fillna('')).str.upper()
out['menciona_paralizacion'] = {
    'filas': int(txt.str.contains('PARALIZ').sum()),
    'informes': int(c[txt.str.contains('PARALIZ')].numero_informe.nunique()),
    'control_preventivo_paralizadas_informes': int(u[u.tipo_accion == 'CONTROL PREVENTIVO A LAS OBRAS PUBLICAS PARALIZADAS'].shape[0]),
    'control_preventivo_paralizadas_obras': int(c[c.tipo_accion == 'CONTROL PREVENTIVO A LAS OBRAS PUBLICAS PARALIZADAS'].codigo_infobras.nunique())}

# ---------- 4. Órgano ----------
out['por_organo'] = [{'organo': k, 'informes': int(v)} for k, v in u.tipo_organo.value_counts().items()]
tco = pd.crosstab(u.tipo_organo, u.tipo_control)
out['organo_x_tipo'] = {k: {kk: int(vv) for kk, vv in row.items()} for k, row in tco.iterrows()}
out['top_auditores'] = [{'organo': k, 'informes': int(v), 'tipo': u[u.organo_auditor == k].tipo_organo.iloc[0]}
                        for k, v in u.organo_auditor.value_counts().head(12).items()]
out['estado'] = {k: int(v) for k, v in u.estado_servicio_de_control.value_counts().items()}
out['nivel_gob_anexo02'] = {k: int(v) for k, v in u.nivel_gobierno.value_counts().items()}

# ---------- 5. Control posterior / responsabilidades ----------
RESP = ['SERVICIO DE CONTROL ESPECIFICO A HECHOS CON PRESUNTA IRREGULARIDAD', 'AUDITORIA DE CUMPLIMIENTO']
rp = c[c.tipo_accion.isin(RESP)]
out['posterior'] = {
    'informes_scehpi': int(u[u.tipo_accion == RESP[0]].shape[0]), 'informes_ac': int(u[u.tipo_accion == RESP[1]].shape[0]),
    'obras_con_posterior_resp': int(rp.codigo_infobras.nunique()),
    'costo_obras_con_posterior_resp_M': r2(o[o.infobras.isin(set(rp.codigo_infobras))].costo_act.sum()/M),
    'con_url_resumen': int(rp.drop_duplicates('numero_informe').url_spic_resumen.notna().sum())}

# ---------- 6. Modalidad ----------
mods = ['Contrata', 'Administración directa']
o['costo_sl2'] = o.costo_act.where(o.infobras != L2)
o['et_ctrl'] = o.et.where(o.ctrl, 0); o['ca_ctrl_sl2'] = o.costo_sl2.where(o.ctrl, 0)
g = o.groupby('modalidad').agg(n=('n', 'size'), con=('ctrl', 'sum'), serv=('n_serv', 'sum'), costo=('costo_act', 'sum'),
                               costo_med=('costo_act', 'median'), et=('et', 'sum'), et_med=('et', 'median'), et_c=('et_ctrl', 'sum'),
                               sl2=('costo_sl2', 'sum'), sl2_c=('ca_ctrl_sl2', 'sum'))
out['por_modalidad'] = [{'modalidad': k, 'obras': int(v.n), 'con_control': int(v.con), 'pct': r2(100*v.con/v.n),
                         'servicios': int(v.serv), 'serv_por_obra': r2(v.serv/v.n), 'costo_M': r2(v.costo/M),
                         'costo_mediano_M': r2(v.costo_med/M), 'costo_sin_l2_M': r2(v.sl2/M), 'pct_costo_con_control_sin_l2': r2(100*v.sl2_c/v.sl2) if v.sl2 else None,
                         'costo_et_M': r2(v.et/M), 'costo_et_mediano_M': r2(v.et_med/M), 'pct_costo_et_con_control': r2(100*v.et_c/v.et) if v.et else None}
                        for k, v in g.sort_values('n', ascending=False).iterrows()]
m2 = o[o.modalidad.isin(mods)]
x = m2.groupby(['rango', 'modalidad']).agg(n=('n', 'size'), con=('ctrl', 'mean')).reset_index()
out['modalidad_x_rango'] = [{'rango': r, **{m: (lambda s: {'obras': int(s.n.iloc[0]), 'pct': r2(100*s.con.iloc[0])} if len(s) else None)(x[(x.rango == r) & (x.modalidad == m)]) for m in mods}} for r in orden_rango]
x = m2.groupby(['rango_et', 'modalidad']).agg(n=('n', 'size'), con=('ctrl', 'mean')).reset_index()
out['modalidad_x_rango_et'] = [{'rango': r, **{m: (lambda s: {'obras': int(s.n.iloc[0]), 'pct': r2(100*s.con.iloc[0])} if len(s) else None)(x[(x.rango_et == r) & (x.modalidad == m)]) for m in mods}} for r in orden_rango]
pr = pd.crosstab(m2.modalidad, m2.infobras.map(c.groupby('codigo_infobras').tipo_control.agg(lambda s: 'Posterior' if (s == 'Control Posterior').any() else 'Solo simultáneo/previo')).fillna('Sin control'))
out['modalidad_x_tipo'] = {k: {kk: int(vv) for kk, vv in row.items()} for k, row in pr.iterrows()}

# ---------- 7. Carga por obra ----------
dist = nserv.value_counts().sort_index()
bins = [(1, 1), (2, 2), (3, 3), (4, 5), (6, 10), (11, 20), (21, 1000)]
out['servicios_por_obra'] = {
    'media': r2(nserv.mean()), 'mediana': r2(nserv.median()), 'max': int(nserv.max()),
    'bins': [{'rango': f'{a}' if a == b else (f'{a}–{b}' if b < 1000 else f'{a}+'), 'obras': int(dist[(dist.index >= a) & (dist.index <= b)].sum())} for a, b in bins],
    'top': [{'infobras': int(k), 'servicios': int(v), 'obra': c[c.codigo_infobras == k].obra.iloc[0],
             'costo_M': r2(o[o.infobras == k].costo_act.max()/M)} for k, v in nserv.sort_values(ascending=False).head(8).items()]}
top10 = nserv.sort_values(ascending=False)
out['servicios_por_obra']['pct_servicios_top10pct_obras'] = r2(100*top10.head(int(len(top10)*0.1)).sum()/top10.sum())

# Escala (cifras oficiales citadas en la página; estimación propia, marcada)
PNC2026, PRES2027, SERV2027 = 28579, 988.7e6, 30600
anios = u.ano_emision_de_informe.nunique()
out['escala'] = {
    'pnc_2026_servicios': PNC2026, 'presupuesto_2027_M': PRES2027/M, 'servicios_2027': SERV2027,
    'costo_medio_servicio_est': round(PRES2027/SERV2027),
    'informes_por_anio_promedio_2017_2026': r2(u[u.ano_emision_de_informe >= 2017].shape[0]/10),
    'informes_2024': int(ya.get(2024, 0)),
    'costo_un_servicio_cada_obra_sin_control_M': r2((~o.ctrl).sum()*PRES2027/SERV2027/M),
    'costo_trimestral_todas_M': r2(len(o)*4*PRES2027/SERV2027/M)}

# ---------- 8. Informes clave (posteriores con indicios) para tabla ----------
co = o.groupby('infobras').agg(costo=('costo_act', 'max'), et=('et', 'max'), obra=('obra', 'first'), entidad=('entidad', 'first')).reset_index()
k = rp.drop_duplicates('numero_informe').merge(co, left_on='codigo_infobras', right_on='infobras', how='left').sort_values('costo', ascending=False)
out['informes_posteriores'] = [{'numero': r.numero_informe, 'tipo': 'SCEHPI' if r.tipo_accion == RESP[0] else 'Auditoría de cumplimiento',
                                'anio': int(r.ano_emision_de_informe), 'titulo': r.titulo_informe or r.nombre_servicio_control,
                                'entidad': r.entidad_auditada, 'organo': r.organo_auditor, 'costo_obra_M': r2(r.costo/M), 'costo_et_M': r2(r.et/M),
                                'url_resumen': r.url_spic_resumen, 'url_informe': r.url_spic_informe} for r in k.itertuples()]

# ---------- 9. Muestra SPIC (lectura de resúmenes; sin nombres ni DNI) ----------
CUR = {  # lectura de la ficha resumen SPIC; montos tal como figuran en la ficha
 '1325-2018-CG/MPROY-AC': ('Expediente técnico incompleto; sobrecostos', 'Se inició la obra sin expediente técnico completo; sobrecostos por gastos generales y maquinaria y sin avance en presa y túnel en tres años.', 'S/ 75.6 M en sobrecostos + S/ 0.8 M de perjuicio'),
 '10149-2025-CG/MPROY-AC': ('Terreno no disponible; ampliaciones de plazo', 'Sin libre disponibilidad de terreno ni reubicación de interferencias: 256 días de prórroga y mayores costos de supervisión.', 'S/ 9.0 M pagados + S/ 11.8 M en riesgo arbitral'),
 '20836-2023-CG/MPROY-AC': ('Pagos/adelantos indebidos', 'Se pagaron adelantos para materiales con la obra atrasada; pagos a supervisión sin prestación efectiva evidenciada.', 'S/ 49.9 M de liquidez no correspondiente + S/ 3.7 M'),
 '10570-2026-CG/MPROY-AC': ('Reconocimientos indebidos al contratista', 'Se aceptaron "eventos compensables" por crecidas del río sin sustento oficial y pese a fallas del plan de protección del contratista.', 'S/ 4.9 M reconocidos (S/ 2.8 M pagados) y otros'),
 '059-2024-2-6403': ('Bienes sin custodia', 'La entidad no aceptó los bienes de la red de transporte y no los supervisó ni custodió.', 'US$ 2.6 M de perjuicio'),
 '349-2018-CG/MPROY-AC': ('Terreno no disponible; selección irregular; expediente deficiente', 'Licitación sin disponibilidad total de terrenos; resolución de contrato, abandono y arbitraje; buena pro a consultor sin la experiencia requerida.', 'S/ 22.7 M en riesgo + S/ 1.3 M de perjuicio'),
 '30562-2021-CG/GRTA-AC': ('Pagos indebidos', 'Cambio de forma de pago y conformidad a valorizaciones por metrados no ejecutados.', 'S/ 20.7 M en beneficio del contratista'),
 '4467-2022-CG/MPROY-AC': ('Ampliaciones de plazo / mayores gastos generales', 'Demora en resolver falta de material afectó la ruta crítica; se reconocieron ampliaciones con mayores gastos generales.', 'S/ 12.5 M'),
 '30326-2022-CG/GRAP-AC': ('Pagos indebidos; supervisión', 'Pagos de mayores gastos generales por paralización, a supervisión sin el personal propuesto y reajustes que no correspondían.', '≈ S/ 2.6 M de perjuicio'),
 '023-2025-2-6403': ('Resolución contractual indebida; arbitraje', 'Denegatoria de ampliación y resolución del contrato de financiamiento; la entidad terminó indemnizando por lucro cesante.', 'US$ 10.0 M'),
 '1337-2018-CG/MPROY-AC': ('Expediente técnico incompleto', 'Se contrató expediente y obra sin colectores secundarios; su inclusión posterior amplió el plazo 224 días.', '—'),
 '006-2018-2-3378': ('Selección irregular', 'El comité admitió a un postor que no acreditó capacidad legal, solvencia ni experiencia del personal clave.', '—'),
 '007-2021-2-5341': ('Terreno no disponible; adelantos indebidos', 'Contratación sin terreno disponible y adelanto para materiales que no correspondía tras el cambio de ubicación.', 'S/ 8.3 M de adelanto no destinado a su fin'),
 '015-2022-2-5348': ('Expediente técnico deficiente; adicionales', 'Deficiencias del expediente y del proceso constructivo causaron derrumbes y adicionales tramitados por emergencia.', 'S/ 3.6 M de perjuicio'),
 '28473-2024-CG/GRUC-AC': ('Adicionales y valorizaciones indebidas', 'Adicional que no calificaba como tal, partidas pagadas no ejecutadas y personal que no cumplía requisitos.', '≈ S/ 1.5 M de perjuicio'),
 '015-2022-2-0419': ('Presupuesto sobrevalorado; selección irregular', 'Expediente técnico aprobado con presupuesto sobrevalorado y buena pro a postor sin solvencia acreditada.', 'S/ 5.3 M sobrevalorado + S/ 1.3 M pagado en exceso'),
 '022-2022-2-0453': ('Selección irregular', 'Cuatro ofertas declaradas inadmisibles al margen de la norma; ganó el único postor admitido, con la oferta más alta.', 'S/ 3.6 M de mayor costo'),
 '008-2025-2-3921': ('Valorizaciones por partidas no ejecutadas', 'Conformidad a una valorización que incluía una partida no ejecutada.', 'S/ 0.05 M'),
 '166-2022-2-5303': ('Términos de referencia deficientes', 'Consultoría contratada sin exigir estudios obligatorios; expediente con deficiencias insalvables.', 'S/ 0.03 M + retraso'),
 '5670-2019-CG/GRIC-SCE': ('Terreno no disponible; ampliaciones de plazo', 'La falta de terreno obligó a ampliar plazo y pagar mayores gastos generales.', 'S/ 0.4 M de perjuicio'),
 '001-2025-OCI/6402-SCC': ('Retraso; personal y seguros', 'Retraso constante; cambios de personal sin penalidad; trabajadores sin seguro SCTR.', 'riesgo'),
 '1934-2022-CG/MPROY-SCC': ('Calidad constructiva; garantías', 'Juntas de pavimento valorizadas sin cumplir dimensiones; póliza de responsabilidad civil por debajo de lo pactado.', 'S/ 0.4 M valorizado; póliza S/ 3.4 M menor'),
 '016-2025-OCI/6403-SCC': ('Bienes sin custodia', 'Falta de seguridad y custodia de nodos de la red: riesgo de pérdida total.', 'riesgo'),
 '006-2025-OCI/0281-SCC': ('Expediente técnico / permisos', 'Expediente del saldo de obra sin Declaración de Impacto Ambiental aprobada.', 'riesgo de demora'),
 '015-2025-OCI/0661-SCC': ('Permisos (arqueología)', 'Gestión inoportuna del Plan de Monitoreo Arqueológico.', 'riesgo de demora'),
 '5893-2026-CG/MPROY-SCC': ('Calidad constructiva', 'Deficiencias recurrentes en geotextil y enrocado de protección.', 'riesgo'),
 '064-2025-OCI/0661-SCC': ('Estudio definitivo atrasado; garantías', 'El consultor no culmina el estudio definitivo; la entidad no tiene garantía de fiel cumplimiento.', 'S/ 38.3 M de perjuicio estimado'),
 '128-2024-OCI/5303-SCC': ('Rediseño / expediente de saldo', 'Nuevo planteamiento técnico del expediente de saldo podría generar controversias con el consultor.', 'riesgo'),
 '032-2026-OCI/5303-SCC': ('Expediente técnico de saldo', 'Inconsistencias en entregables del consultor del expediente de saldo.', 'riesgo'),
 '7259-2023-CG/GRTA-SCC': ('Metrados sobrestimados', 'Sobredimensionamiento de partidas y precios unitarios deficientes en el expediente del saldo.', 'S/ 2.5 M de riesgo potencial'),
}
TEMAS = {'T': 'Terreno no disponible / interferencias', 'E': 'Expediente técnico o estudios deficientes', 'P': 'Pagos, adelantos o valorizaciones indebidas',
         'A': 'Ampliaciones de plazo y mayores gastos generales', 'S': 'Selección o contratación irregular', 'C': 'Calidad constructiva',
         'G': 'Garantías, seguros o personal', 'B': 'Bienes sin custodia', 'R': 'Resolución de contrato / arbitraje', 'D': 'Permisos y retrasos de gestión'}
TAG = {'1325-2018-CG/MPROY-AC': 'EP', '10149-2025-CG/MPROY-AC': 'TAR', '20836-2023-CG/MPROY-AC': 'PA', '10570-2026-CG/MPROY-AC': 'P',
       '059-2024-2-6403': 'B', '349-2018-CG/MPROY-AC': 'TESR', '30562-2021-CG/GRTA-AC': 'P', '4467-2022-CG/MPROY-AC': 'AD',
       '30326-2022-CG/GRAP-AC': 'PG', '023-2025-2-6403': 'R', '1337-2018-CG/MPROY-AC': 'EA', '006-2018-2-3378': 'S',
       '007-2021-2-5341': 'TPE', '015-2022-2-5348': 'EP', '28473-2024-CG/GRUC-AC': 'PG', '015-2022-2-0419': 'ESP',
       '022-2022-2-0453': 'S', '008-2025-2-3921': 'P', '166-2022-2-5303': 'E', '5670-2019-CG/GRIC-SCE': 'TA',
       '001-2025-OCI/6402-SCC': 'DG', '1934-2022-CG/MPROY-SCC': 'CG', '016-2025-OCI/6403-SCC': 'B', '006-2025-OCI/0281-SCC': 'ED',
       '015-2025-OCI/0661-SCC': 'D', '5893-2026-CG/MPROY-SCC': 'C', '064-2025-OCI/0661-SCC': 'EG', '128-2024-OCI/5303-SCC': 'E',
       '032-2026-OCI/5303-SCC': 'E', '7259-2023-CG/GRTA-SCC': 'E'}
spic_dir = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
muestra = []
ET = o.groupby('infobras').et.max().dropna().to_dict()
if spic_dir and (spic_dir/'muestra.json').exists():
    for r in json.load(open(spic_dir/'muestra.json')):
        t = r['texto']
        n_func = len(re.findall(r'^\d{8} ', t, re.M))  # filas del Apéndice 1 (solo se cuentan; no se publican)
        cat, res, monto = CUR.get(r['numero_informe'], ('', '', ''))
        temas = [TEMAS[t] for t in TAG.get(r['numero_informe'], '')]
        muestra.append({'grupo': r['grupo'], 'numero': r['numero_informe'], 'tipo_accion': r['tipo_accion'], 'anio': r['anio'],
                        'organo': r['organo'], 'obra': r['obra'], 'costo_obra_M': r2(r['costo_obra']/M), 'costo_et_M': r2(ET.get(r['codigo_infobras'])/M) if ET.get(r['codigo_infobras']) is not None else None, 'categoria': cat, 'temas': temas,
                        'hallazgo': res, 'monto': monto, 'funcionarios_comprendidos': n_func if r['grupo'] == 'posterior' else None,
                        'recomienda_procuraduria': ('Procuradur' in t) if r['grupo'] == 'posterior' else None,
                        'url_resumen': r['url_resumen'], 'estado_descarga': r['estado_descarga']})
out['muestra_spic'] = muestra
out['muestra_temas'] = sorted([{'tema': t, 'posterior': sum(t in m['temas'] for m in muestra if m['grupo'] == 'posterior'),
                               'concurrente': sum(t in m['temas'] for m in muestra if m['grupo'] == 'concurrente')} for t in TEMAS.values()],
                             key=lambda d: -(d['posterior'] + d['concurrente']))
out['muestra_meta'] = {'n': len(muestra), 'posterior': sum(m['grupo'] == 'posterior' for m in muestra),
                       'concurrente': sum(m['grupo'] == 'concurrente' for m in muestra),
                       'descargados_ok': sum(m['estado_descarga'] in ('ok', 'cache') for m in muestra),
                       'con_procuraduria': sum(bool(m['recomienda_procuraduria']) for m in muestra),
                       'funcionarios_comprendidos_total': sum(m['funcionarios_comprendidos'] or 0 for m in muestra),
                       'fecha_descarga': '2026-12-16'}

def clean(v):
    if isinstance(v, dict): return {k: clean(x) for k, x in v.items()}
    if isinstance(v, list): return [clean(x) for x in v]
    if isinstance(v, float) and v != v: return None
    if hasattr(v, 'item'): return clean(v.item())
    return v
out = clean(out)
(R/'data/control_resumen.json').write_text(json.dumps(out, allow_nan=False, ensure_ascii=False, separators=(',', ':'), default=lambda v: None if pd.isna(v) else str(v)))
print(json.dumps({k: out[k] for k in ['cobertura', 'desfase', 'primer_control', 'menciona_paralizacion', 'posterior', 'por_modalidad', 'escala', 'servicios_por_obra', 'por_organo', 'modalidad_x_tipo']}, ensure_ascii=False, indent=1))
print(out['muestra_temas']); print(out['muestra_meta'])
