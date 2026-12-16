"""Muestreo documentado de resúmenes SPIC (Contraloría) para la página control.html.

Criterio de muestra (reproducible):
  A) Control posterior con potencial de determinar responsabilidades: tipo_accion en
     {SERVICIO DE CONTROL ESPECIFICO A HECHOS CON PRESUNTA IRREGULARIDAD, AUDITORIA DE CUMPLIMIENTO},
     con url_spic_resumen, ordenados por costo_act de la obra (desc), un informe por obra -> top 15.
  C) SERVICIO DE CONTROL ESPECIFICO A HECHOS CON PRESUNTA IRREGULARIDAD (SCEHPI) solo, mismo orden -> top 5
     no repetidos con A (en A predominan auditorías de cumplimiento por el orden por costo).
  B) Control simultáneo (CONTROL CONCURRENTE) sobre las obras más caras, un informe por obra
     (el más reciente) -> top 10.
Descarga educada: 1 petición cada 1.5 s, User-Agent genérico, caché en el scratchpad (no en el repo).
Salida: <scratch>/control/spic/muestra.json (texto extraído) que luego lee control_build.py.
Uso: python -I etl/control_spic_muestra.py <dir_scratch>
"""
import json, sys, time, pathlib, urllib.request, ssl
import pandas as pd, pdfplumber

R = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
UA = 'Mozilla/5.0 (compatible; open-data-research)'
c = pd.DataFrame(json.load(open(R/'data/control.json')))
o = pd.DataFrame(json.load(open(R/'data/obras.json')))
costo = o.groupby('infobras').costo_act.max()
c['costo_obra'] = c.codigo_infobras.map(costo)
c = c[c.url_spic_resumen.notna()]

RESP = ['SERVICIO DE CONTROL ESPECIFICO A HECHOS CON PRESUNTA IRREGULARIDAD', 'AUDITORIA DE CUMPLIMIENTO']
a = (c[c.tipo_accion.isin(RESP)].sort_values(['costo_obra', 'ano_emision_de_informe'], ascending=[False, False])
     .drop_duplicates('codigo_infobras').drop_duplicates('numero_informe').head(15).assign(grupo='posterior'))
b = (c[c.tipo_accion == 'CONTROL CONCURRENTE'].sort_values(['costo_obra', 'ano_emision_de_informe'], ascending=[False, False])
     .drop_duplicates('codigo_infobras').drop_duplicates('numero_informe').head(10).assign(grupo='concurrente'))
SCE = 'SERVICIO DE CONTROL ESPECIFICO A HECHOS CON PRESUNTA IRREGULARIDAD'
cc = (c[(c.tipo_accion == SCE) & ~c.numero_informe.isin(a.numero_informe)]
      .sort_values(['costo_obra', 'ano_emision_de_informe'], ascending=[False, False])
      .drop_duplicates('codigo_infobras').drop_duplicates('numero_informe').head(5).assign(grupo='posterior'))
muestra = pd.concat([a, cc, b])

def fetch(url, dest):
    if dest.exists() and dest.stat().st_size > 1000: return 'cache'
    url = url.replace('http://', 'https://', 1)
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60, context=ssl.create_default_context()) as r:
        data = r.read()
    dest.write_bytes(data); time.sleep(1.5)
    return 'ok'

res = []
for _, r in muestra.iterrows():
    code = r.url_spic_resumen.split('CRES_CODIGO=')[1].split('&')[0]
    dest = OUT/f'{code}_RE.pdf'
    st, txt, pages = None, '', 0
    try:
        st = fetch(r.url_spic_resumen, dest)
        if dest.read_bytes()[:4] == b'%PDF':
            with pdfplumber.open(dest) as p:
                pages = len(p.pages); txt = '\n'.join((pg.extract_text() or '') for pg in p.pages)
        else: st = 'no_pdf'
    except Exception as e:
        st = f'error: {e.__class__.__name__}'
    res.append({'grupo': r.grupo, 'codigo_infobras': int(r.codigo_infobras), 'numero_informe': r.numero_informe,
                'tipo_accion': r.tipo_accion, 'anio': int(r.ano_emision_de_informe), 'organo': r.organo_auditor,
                'costo_obra': r.costo_obra, 'obra': r.obra, 'url_resumen': r.url_spic_resumen,
                'url_informe': r.url_spic_informe, 'estado_descarga': st, 'paginas': pages, 'texto': txt})
    print(r.grupo, r.numero_informe, st, pages, len(txt))
(OUT/'muestra.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
