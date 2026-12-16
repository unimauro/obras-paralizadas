"""Serie histórica de obras paralizadas según los informes/reportes de la Contraloría (CGR) -> data/historico.json.

Cada punto se tomó del PDF oficial publicado en gob.pe (colección "Obras paralizadas - documentos",
https://www.gob.pe/institucion/contraloria/colecciones/18230-obras-paralizadas-documentos) o en doc.contraloria.gob.pe.
Las cifras son las de la fila "Total" de la tabla departamental (costo/monto y saldo) y el conteo de obras;
'cita' guarda la cadena exacta que se buscó en el PDF; 'pagina' es la página del archivo PDF (no la impresa).

Verificación opcional (descarga previa de los PDF en un directorio, un archivo <id>.pdf por informe):
  ~/.venvs/obras-paralizadas/bin/python -I etl/informe_historico.py --verificar /ruta/a/pdfs
Sin argumentos sólo escribe data/historico.json.
"""
import json, re, sys, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
GOB = 'https://www.gob.pe/institucion/contraloria/informes-publicaciones/'
CDN = 'https://cdn.www.gob.pe/uploads/document/file/'

# (id, corte, numero, obras, costo, saldo, pagina, slug, pdf_path, cita_en_pdf, notas)
P = [
    ('2019', '2018-07-31', 'Reporte de Obras Paralizadas 2019 (Gerencia de Control de Servicios Públicos Básicos)', 867,
     16870855767, None, 2, None, None, 'tienen 867 obras paralizadas por un monto contratado de S/ 16,870,855,767',
     'Sólo Gobierno Nacional y Regional (excluye gobiernos locales); monto contratado, no costo actualizado. NO comparable con la serie 2022+.'),
    ('3567010', '2022-06-30', 'Reporte de obras paralizadas — II trimestre 2022', 2346, 29732207833, 14653696867, 12,
     '3567010-reporte-de-obras-paralizadas-en-el-territorio-nacional-ii-trimestre-2022',
     '3720744/Reporte%20obras%20paralizadas.pdf.pdf', 'Total 29 732 207 833 100% 2346 100% 14 653 696 867',
     'Definición: sin avance físico por tres meses o más.'),
    ('3647997', '2022-09-30', 'Reporte de obras paralizadas a setiembre 2022', 2302, 41867153939, 28043347952, 12,
     '3647997-reporte-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2022',
     '3830642/Reporte%20obras%20paralizadas%20a%20setiembre%202022.pdf.pdf', '41 867 153 939',
     'Definición: sin avance físico por tres meses o más.'),
    ('3868032', '2022-12-31', 'Reporte de obras paralizadas a diciembre 2022 (N° 001-2023-CG/SESNC)', 1879, 21595042322, 10374283194, 12,
     '3868032-reporte-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2022',
     '4084578/Reporte%20de%20Obras%20Paralizadas%20en%20el%20territorio%20nacional%20a%20diciembre%202022.pdf.pdf',
     '21 595 042 322', 'QUIEBRE: desde este corte la definición exige seis meses sin avance (antes, tres).'),
    ('4113637', '2023-02-28', 'N° 002-2023-CG/SESNC', 1751, 22778095110, 11421449617, 10,
     '4113637-reporte-de-obras-paralizadas-en-el-territorio-nacional-a-febrero-2023',
     '4411084/Reporte%20de%20obras%20paralizadas%20en%20el%20territorio%20nacional%20a%20febrero%202023.pdf.pdf',
     'Total 22,778,095,110 100% 1751 100% 11,421,449,617', ''),
    ('4157828', '2023-05-31', 'N° 005-2023-CG/SESNC', 1609, 22648949901, 11264563990, 10,
     '4157828-reporte-de-obras-paralizadas-en-el-territorio-nacional-a-mayo-2023',
     '4784364/Reporte%20de%20obras%20paralizadas%20en%20el%20territorio%20nacional%20a%20mayo%202023.PDF',
     'Total 22,648,949,901 100.0% 1609 100.0% 11,264,563,990', ''),
    ('4444468', '2023-06-30', 'N° 006-2023-CG/SESNC', 1826, 24090361809, 11776833831, 10,
     '4444468-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-2023',
     '5080175/Informe%20de%20Obras%20Paralizadas%20en%20el%20Territorio%20Nacional%20a%20junio%202023.PDF',
     'Total 24,090,361,809 100.0% 1826 100.0% 11,776,833,831', ''),
    ('4598498', '2023-07-31', 'N° 007-2023-CG/SESNC', 2055, 25421733908, 12681128974, 10,
     '4598498-informe-de-obras-paralizadas-en-el-territorio-nacional-a-julio-2023',
     '5080181/Informe%20de%20Obras%20Paralizadas%20en%20el%20Territorio%20Nacional%20a%20julio%202023.PDF',
     'Total 25,421,733,908 100% 2055 100% 12,681,128,974', ''),
    ('4673796', '2023-08-30', 'N° 008-2023-CG/SESNC', 2010, 26984506441, 12292292462, 10,
     '4673796-informe-de-obras-paralizadas-en-el-territorio-nacional-a-agosto-2023',
     '5182085/Informe%20de%20Obras%20Paralizadas%20en%20el%20Territorio%20Nacional%20a%20agosto%202023.PDF',
     'Total general 26,984,506,441 100.0% 2010 100.0% 12,292,292,462', ''),
    ('4785130', '2023-09-30', 'N° 0009-2023-CG/SESNC', 2066, 27104552566, 14022522392, 10,
     '4785130-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2023',
     '5340671/4785130-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2023.PDF',
     'Total 27,104,552,566 100.0% 2066 100.0% 14,022,522,392', ''),
    ('4876411', '2023-10-31', 'N° 0010-2023-CG/SESNC', 2171, 28199818162, 14766432276, 10,
     '4876411-informe-de-obras-paralizadas-en-el-territorio-nacional-a-octubre-2023',
     '5464666/4876411-informe-de-obras-paralizadas-octubre-2023.PDF',
     'Total general 28,199,818,162 100.0% 2171 100.0% 14,766,432,276', ''),
    ('5056992', '2023-12-31', 'N° 0001-2024-CG/SESNC', 2298, 26992199613, 13772416368, 10,
     '5056992-informe-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2023',
     '5695104/5056992-informe-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2023.PDF',
     'Total 26,992,199,613 100.0% 2298 100.0% 13,772,416,368', ''),
    ('5522683', '2024-03-31', 'N° 0004-2024-CG/SESNC', 2324, 33167158078, 16237413871, 10,
     '5522683-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2024',
     '6280881/5522683-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2024.PDF',
     'Total 33,167,158,078 100.0% 2324 100.0% 16,237,413,871', 'Desde este corte se usa también el Inventario de obras paralizadas del Banco de Inversiones (MEF) como fuente.'),
    ('5826870', '2024-06-30', 'N° 0007-2024-CG/SESNC', 2256, 36122327887, 17228056076, 10,
     '5826870-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-2024',
     '6712546/5826870-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-2024.pdf',
     'Total 36,122,327,887 100.0% 2256 100.0% 17,228,056,076', ''),
    ('6146671', '2024-09-30', 'N° 0008-2024-CG/SESNC', 2648, 43555315763, 19178708907, 10,
     '6146671-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2024',
     '7167319/6146671-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2024.pdf',
     'Total 43,555,315,763 100.0% 2648 100.0% 19,178,708,907',
     'El texto del informe dice "S/ 43 mil 55 millones"; la tabla suma S/ 43,555 millones (se usa la tabla).'),
    ('6555301', '2024-12-31', 'N° 001-2025-CG/SESNC', 2476, 43118881205, 22601086085, 10,
     '6555301-informe-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2024',
     '7757259/6555301-informe-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2024.pdf',
     'Total 43,118,881,205 100% 2476 100% 22,601,086,085', ''),
    ('6792710', '2025-03-31', 'N° 002-2025-CG/SESNC', 2572, 43163367307, 22512058100, 10,
     '6792710-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2025',
     '8102466/6792710-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2025.PDF',
     'Total 43,163,367,307 100% 2572 100% 22,512,058,100', ''),
    ('7026192', '2025-06-30', 'N° 003-2025-CG/SESNC', 2428, 44297953975, 21812778855, 10,
     '7026192-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-2025',
     '8469261/7026192-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-2025.PDF',
     'Total 44,297,953,975 100% 2428 100% 21,812,778,855', ''),
    ('7491799', '2025-09-30', 'N° 004-2025-CG/SESNC', 2215, 42325631682, 20717884680, 10,
     '7491799-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-2025',
     '9129607/7491799-informe-de-obras-publicas-paralizadas-en-el-territorio-nacional-a-setiembre-2025.PDF',
     'Total 42,325,631,682 100% 2215 100% 20,717,884,680', ''),
    ('7715417', '2025-12-31', 'N° 001-2026-CG/SESNC', 2416, 67139130298, 32243494945, 10,
     '7715417-informe-de-obras-paralizadas-en-el-territorio-nacional-a-diciembre-2025',
     '9416533/7715417-informe-de-obras-publicas-paralizadas-en-el-territorio-nacional-a-diciembre-2025f.PDF',
     'Total 67,139,130,298 100% 2416 100% 32,243,494,945',
     'QUIEBRE: desde este corte la definición incluye toda obra con contrato resuelto o declarado nulo no culminado '
     '(Directiva N° 004-2025-CG/VCST). El costo salta de S/ 42 mil a S/ 67 mil millones; no atribuir el salto sólo a nuevas paralizaciones.'),
    ('8147812', '2026-03-31', 'N° 001-2026-CG/SESNC (mismo número que el informe a dic-2025, según portada)', 2241, 73166004078, 35196467535, 10,
     '8147812-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2026',
     '9989705/8147812-informe-de-obras-paralizadas-en-el-territorio-nacional-a-marzo-2026.PDF',
     'Total 73,166,004,078 100% 2241 100% 35,196,467,535',
     'El texto (p. 9) dice saldo "S/ 32 mil 196 millones"; la tabla suma S/ 35,196 millones (se usa la tabla).'),
    ('8489152', '2026-06-30', 'N° 002-2026-CG/SESNC', 2262, 62828613846, 27548021050.8, 10,
     '8489152-informe-de-obras-paralizadas-en-el-territorio-nacional-a-junio-de-2026',
     '10466636/8489152-informe-de-obras-publicas-paralizadas-junio-2026f.PDF',
     'Total 2262 100.00% 62,828,613,846 100.00% 27,548,021,050.8', ''),
    ('8855208', '2026-09-30', 'N° 003-2026-CG/SESNC', 2238, 67852656825.33, 30700203038.62, 8,
     '8855208-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-de-2026',
     '11011946/8855208-informe-de-obras-paralizadas-en-el-territorio-nacional-a-setiembre-de-2026.PDF',
     'Total 2,238 100% 67,852,656,825.33 100% 30,700,203,038.62',
     'Corte de este sitio. El PDF de gob.pe es idéntico (SHA-256) a data/raw/informe_obras_paralizadas_set2026.pdf.'),
]


def build():
    pts = []
    for (pid, corte, numero, n, costo, saldo, pag, slug, pdf, cita, notas) in P:
        if pid == '2019':
            url = 'https://doc.contraloria.gob.pe/estudios-especiales/documento_trabajo/2019/Reporte_Obras_Paralizadas.pdf'
            pdf_url = url
        else:
            url = GOB + slug
            pdf_url = CDN + pdf
        pts.append({'corte': corte, 'informe': numero, 'obras': n, 'costo_mill': round(costo / 1e6, 2),
                    'saldo_mill': round(saldo / 1e6, 2) if saldo else None, 'pagina': pag, 'url': url, 'pdf': pdf_url,
                    'cita': cita, 'notas': notas,
                    'comparable': pid != '2019',
                    'serie': 'contratado_GN_GR' if pid == '2019' else (
                        '3_meses' if corte < '2022-12-31' else ('6_meses' if corte < '2025-12-31' else '6_meses_mas_resueltos'))})
    return {
        'descripcion': 'Obras públicas paralizadas en el Perú según los informes/reportes periódicos de la Contraloría General '
                       'de la República. Sólo puntos leídos en el PDF oficial.',
        'metrica_monto': 'Costo actualizado de la inversión (S/ millones), fila Total de la tabla departamental; '
                         'en el punto 2018 es "monto contratado".',
        'quiebres': [
            {'desde': '2022-12-31', 'texto': 'La definición pasa de 3 a 6 meses sin avance físico.'},
            {'desde': '2025-12-31', 'texto': 'La definición agrega obras con contrato resuelto o nulo no culminado (Directiva N° 004-2025-CG/VCST).'},
        ],
        'vacios': 'No se hallaron informes nacionales oficiales para cortes entre ago-2018 y may-2022 en la colección de gob.pe; '
                  'hay cifras en prensa (p. ej. 2,369 o 2,445 obras) que no se incluyen por no estar verificadas en un PDF oficial.',
        'coleccion': 'https://www.gob.pe/institucion/contraloria/colecciones/18230-obras-paralizadas-documentos',
        'consultado': '2026-12-16',
        'puntos': pts,
    }


def verificar(d):
    import pdfplumber
    d = pathlib.Path(d)
    for (pid, *_rest) in P:
        cita = _rest[8]
        f = d / f'{pid}.pdf'
        if not f.exists():
            print(pid, 'sin PDF local'); continue
        with pdfplumber.open(f) as p:
            txt = ' '.join(re.sub(r'\s+', ' ', pg.extract_text() or '') for pg in p.pages[:16])
        print(pid, 'OK' if cita in txt else 'NO ENCONTRADO', cita[:60])


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--verificar':
        verificar(sys.argv[2])
    (R / 'data/historico.json').write_text(json.dumps(build(), ensure_ascii=False, indent=1))
    print('puntos', len(P))
