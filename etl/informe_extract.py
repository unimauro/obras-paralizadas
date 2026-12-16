"""Extrae el Informe N° 003-2026-CG/SESNC (obras paralizadas a setiembre 2026) -> data/informe.json.

Lee el PDF original con pdfplumber, conserva el texto por página y parsea las 16 tablas a partir del texto
(las etiquetas de fila se fijan aquí y se verifica que cada fila numérica exista en la página indicada).
Las citas textuales (definición, conclusiones) se copian del texto extraído, con su página.
Uso: ~/.venvs/obras-paralizadas/bin/python -I etl/informe_extract.py
"""
import json, re, hashlib, pathlib, pdfplumber

R = pathlib.Path(__file__).resolve().parent.parent
PDF = R / 'data/raw/informe_obras_paralizadas_set2026.pdf'

NUM = r'(?:-|[\d.,]+%?)'


def to_num(tok):
    if tok == '-':
        return None
    pct = tok.endswith('%')
    t = tok.rstrip('%')
    # el informe mezcla coma decimal ("34,09%") y punto decimal ("34.09%"); los montos usan coma de miles
    if pct and re.fullmatch(r'\d+,\d{1,2}', t):
        t = t.replace(',', '.')
    t = t.replace(',', '')
    v = float(t)
    if pct:
        return round(v / 100, 6)
    return int(v) if v.is_integer() and '.' not in tok.replace(',', '') else v


def pages_text():
    with pdfplumber.open(PDF) as p:
        return [pg.extract_text() or '' for pg in p.pages]


def num_lines(txt):
    """Líneas que terminan en una secuencia de >=3 números; devuelve (prefijo_texto, [números])."""
    out = []
    for ln in txt.split('\n'):
        m = re.match(r'^(.*?)((?:\s*' + NUM + r'){3,})\s*$', ln)
        if m and re.search(r'\d', m.group(2)):
            toks = m.group(2).split()
            out.append((m.group(1).strip(), [to_num(t) for t in toks]))
    return out


def table(pages, page, start, end, labels, cols, ncols=None):
    txt = pages[page - 1]
    i = txt.index(start)
    j = txt.index(end, i)
    rows = [r for r in num_lines(txt[i:j]) if len(r[1]) >= len(cols)]
    assert len(rows) == len(labels), (start, len(rows), len(labels), rows)
    out = []
    for lab, (pre, nums) in zip(labels, rows):
        if len(nums) > len(cols):  # etiquetas numéricas (p. ej. "90 - 100%"): se toman las últimas columnas
            nums = nums[-len(cols):]
            pre = ''
        if pre:  # verificación: el prefijo impreso en la línea debe ser parte de la etiqueta
            assert pre.split()[0].lower().strip('.') in lab.lower(), (start, pre, lab)
        out.append({'fila': lab, **dict(zip(cols, nums))})
    return out


def quote(pages, page, start, end_excl):
    t = pages[page - 1]
    i = t.index(start)
    j = t.index(end_excl, i) if end_excl else len(t)
    s = t[i:j]
    s = re.sub(r'\s*\n\s*', ' ', s).strip()
    return s


def main():
    P = pages_text()
    sha = hashlib.sha256(PDF.read_bytes()).hexdigest()
    n3 = ['n', 'pct_n', 'costo_act', 'pct_costo', 'saldo_inv', 'pct_saldo']
    deps3 = ['Cusco', 'Puno', 'Lima', 'Ancash', 'Ayacucho', 'Cajamarca', 'Piura', 'Arequipa', 'Huancavelica', 'Apurímac',
             'La Libertad', 'Junin', 'Huánuco', 'Lambayeque', 'Amazonas', 'Moquegua', 'Tacna', 'Loreto', 'Pasco', 'Ica',
             'Ucayali', 'Madre de Dios', 'San Martin', 'P. C. del Callao', 'Tumbes', 'Total']
    niv_cols = ['gn_n', 'gn_costo', 'gr_n', 'gr_costo', 'gl_n', 'gl_costo']
    tablas = [
        {'num': 3, 'pagina': 8, 'titulo': 'Ubicación geográfica de las obras públicas paralizadas y costos de inversión',
         'fuente': 'Infobras y Banco de Inversiones del MEF',
         'filas': table(P, 8, 'Tabla 3.', 'Fuente:', deps3, n3)},
        {'num': 4, 'pagina': 9, 'titulo': 'Obras públicas paralizadas por nivel de gobierno',
         'fuente': 'Infobras – Banco de Inversiones/MEF',
         'filas': table(P, 9, 'Tabla 4.', 'Fuente:', ['Gobierno Nacional', 'Gobierno Regional', 'Gobierno Local', 'Total'], n3)},
        {'num': 5, 'pagina': 9, 'titulo': 'Obras públicas paralizadas por sector de gobierno',
         'fuente': 'Infobras – Banco de Inversiones/MEF',
         'filas': table(P, 9, 'Tabla 5.', 'Fuente:',
                        ['Transportes y Comunicaciones', 'Vivienda, Construcción y Saneamiento', 'Educación', 'Agricultura',
                         'Salud', 'Otros sectores', 'Total'],
                        ['gn_n', 'gr_n', 'gl_n', 'n', 'pct_n', 'costo_act', 'pct_costo'])},
        {'num': 6, 'pagina': 10, 'titulo': 'Obras públicas paralizadas por modalidad de ejecución', 'fuente': 'Infobras',
         'filas': table(P, 10, 'Tabla 6.', 'Fuente:',
                        ['Contrata', 'Administración directa', 'Por núcleo ejecutor', 'Gobierno a Gobierno',
                         'Con organismo internacional', 'Obras por impuestos', 'Por convenio entre entidades', 'Total'],
                        niv_cols + ['n', 'pct_n', 'costo_act'])},
        {'num': 7, 'pagina': 10, 'titulo': 'Obras públicas paralizadas por rango de costo actualizado', 'fuente': 'Infobras',
         'filas': table(P, 10, 'Tabla 7.', 'Fuente:',
                        ['<= 1 millón', 'Entre 1 y 3 millones', 'Entre 3 y 10 millones', 'Entre 10 y 100 millones',
                         'Entre 100 y 200 millones', 'Entre 200 y 1000 millones', '>1000 millones', 'Total'], n3)},
        {'num': 8, 'pagina': 11, 'titulo': 'Obras públicas paralizadas por rango de avance físico', 'fuente': 'Infobras',
         'filas': table(P, 11, 'Tabla 8.', 'Fuente:',
                        ['90 - 100%', '80 - 90%', '70 - 80%', '60 - 70%', '50 - 60%', '40 - 50%', '30 - 40%', '20 - 30%',
                         '10 - 20%', '0 - 10%', 'Total'], n3)},
        {'num': 9, 'pagina': 11, 'titulo': 'Obras públicas paralizadas según causal de paralización reportada por las entidades públicas',
         'fuente': 'Infobras',
         'filas': table(P, 11, 'Tabla 9.', 'Fuente:',
                        ['Falta de recursos financieros y liquidez', 'Incumplimiento de contrato',
                         'Discrepancias, controversias y arbitraje', 'Deficiencias en el expediente técnico',
                         'Abandono de obra', 'Incumplimiento del pago de valorizaciones u otros', 'Conflictos sociales',
                         'Eventos climáticos', 'Desabastecimiento sostenido de materiales', 'Disponibilidad de terreno',
                         'Falta de permisos, licencias y autorizaciones', 'Interferencias',
                         'Otras situaciones imprevisibles posteriores al perfeccionamiento del contrato',
                         'Falta de personal clave', 'Otros', 'Total'], n3)},
        {'num': 10, 'pagina': 12, 'titulo': 'Obras públicas paralizadas según el evento registrado en Infobras, por nivel de gobierno y costo actualizado',
         'fuente': 'Infobras',
         'filas': table(P, 12, 'Tabla 10.', 'Fuente:',
                        ['Proceso Normal', 'Reconstrucción con Cambios', 'Emblemáticas', 'Reactivación Económica', 'Total'],
                        niv_cols + ['n', 'costo_act'])},
        {'num': 11, 'pagina': 12, 'titulo': 'Obras públicas paralizadas según modalidad de ejecución (solo administración directa y contrata)',
         'fuente': 'Infobras',
         'filas': table(P, 12, 'Tabla 11.', 'Fuente:', ['Administración directa', 'Contrata', 'Total'],
                        niv_cols + ['n', 'pct_n', 'costo_act'])},
        {'num': 12, 'pagina': 13, 'titulo': 'Asignación de PIM 2026', 'fuente': 'Consulta Avanzada de Inversiones del Banco de Inversiones',
         'filas': (lambda rows: [rows[0], rows[1], rows[2]])(
             [{'fila': 'Con PIM 2026 (SI)', 'n': 763, 'pct_n': 0.3409, 'costo_act': 56273245487.44, 'pct_costo': 0.8293, 'pim2026': 3534762642.00},
              {'fila': 'Sin PIM 2026 (NO, incluye obras sin CUI)', 'n': 1475, 'pct_n': 0.6591, 'costo_act': 11579411337.89, 'pct_costo': 0.1707, 'pim2026': None},
              {'fila': 'Total', 'n': 2238, 'pct_n': 1.0, 'costo_act': 67852656825.33, 'pct_costo': 1.0, 'pim2026': 3534762642.00}])},
        {'num': 13, 'pagina': 13, 'titulo': 'Asignación de PIM 2026 por Departamento',
         'fuente': 'Consulta Avanzada de Inversiones del Banco de Inversiones',
         'filas': table(P, 13, 'Tabla 13.', 'Fuente:',
                        ['Amazonas', 'Ancash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Cusco', 'Huancavelica',
                         'Huánuco', 'Ica', 'Junin', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios',
                         'Moquegua', 'P. C. del Callao', 'Pasco', 'Piura', 'Puno', 'San Martin', 'Tacna', 'Tumbes',
                         'Ucayali', 'Total'],
                        ['con_pim_n', 'con_pim_pct', 'sin_pim_n', 'sin_pim_pct', 'n'])},
        {'num': 14, 'pagina': 13, 'titulo': 'Total de servicios de control efectuados', 'fuente': 'Sistemas de servicios de control de la CGR',
         'filas': [{'fila': 'Control Previo', 'n': 43, 'pct_n': 0.012}, {'fila': 'Control Simultáneo', 'n': 3383, 'pct_n': 0.9447},
                   {'fila': 'Control Posterior', 'n': 155, 'pct_n': 0.0433}, {'fila': 'Total', 'n': 3581, 'pct_n': 1.0}]},
        {'num': 15, 'pagina': 14, 'titulo': 'Servicios de control por nivel de gobierno', 'fuente': 'Sistemas de servicios de control de la CGR',
         'filas': table(P, 14, 'Tabla 15.', 'Fuente:', ['Control Previo', 'Control Simultáneo', 'Control Posterior', 'Total'],
                        ['gn_n', 'gn_pct', 'gl_n', 'gl_pct', 'gr_n', 'gr_pct', 'n', 'pct_n'])},
        {'num': 16, 'pagina': 14, 'titulo': 'Servicios de control a obras públicas paralizadas, por departamento',
         'fuente': 'Sistemas de servicios de control de la CGR',
         'nota': quote(P, 14, '(*) 24 Servicios', 'Fuente:'),
         'filas': table(P, 14, 'Tabla 16.', 'Fuente:',
                        ['Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Cusco', 'Huancavelica',
                         'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios',
                         'Moquegua', 'P. C. del Callao', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes',
                         'Ucayali', 'Total'], ['previo', 'simultaneo', 'posterior', 'n'])},
    ]
    # Verificación de las tablas tecleadas a mano (12 y 14) contra el texto de su página
    for needle, pg in [('SI 763 34.09% 56,273,245,487.44 82.93% 3,534,762,642.00', 13),
                       ('NO * 1,475 65.91% 11,579,411,337.89 17.07% -', 13),
                       ('Control Previo 43 1.20%', 13), ('Control Simultáneo 3,383 94.47%', 13),
                       ('Control Posterior 155 4.33%', 13), ('Total 3,581 100%', 13)]:
        assert needle in P[pg - 1], needle

    # Tablas 1 y 2 son normativas (texto, no cifras): se resumen en marco_normativo
    conclusiones_txt = P[14].split('4. CONCLUSIONES', 1)[1].split('____', 1)[0]
    conclusiones = [re.sub(r'\s*\n\s*', ' ', c).strip() for c in conclusiones_txt.split('▪') if c.strip()]
    assert len(conclusiones) == 9

    out = {
        'documento': {
            'titulo': 'Informe de obras paralizadas en el territorio nacional — setiembre 2026',
            'numero': 'N° 003-2026-CG/SESNC',
            'emisor': 'Contraloría General de la República — Subgerencia de Seguimiento y Evaluación del Sistema Nacional de Control (SESNC)',
            'lugar_fecha': 'Lima, noviembre 2026',
            'firma': 'Documento firmado digitalmente por la Subgerente de Seguimiento y Evaluación del Sistema Nacional de Control',
            'fecha_corte': '2026-09-30',
            'paginas': len(P),
            'pdf_local': 'data/raw/informe_obras_paralizadas_set2026.pdf',
            'pdf_sha256': sha,
            'pdf_creado': '2026-11-23 (metadatos del PDF)',
            'anexos': [
                {'n': '01', 'titulo': 'Base de datos con la lista de obras públicas paralizadas en el territorio nacional',
                 'archivo': 'data/raw/anexo01_obras_paralizadas.xlsx', 'filas': 2238},
                {'n': '02', 'titulo': 'Base de datos con el listado de servicios de control efectuados a las obras públicas paralizadas',
                 'archivo': 'data/raw/anexo02_servicios_control.xlsx', 'filas': 3975},
            ],
        },
        'objetivo': {
            'texto': 'El informe no contiene una sección titulada "objetivo". Su propósito se infiere de la sección 2.1: '
                     'el seguimiento del estado de las obras públicas paralizadas en los tres niveles de gobierno, y de la '
                     'sección 1.4: la revisión del estado de las obras contenidas en el documento con datos de SSI, SIAF e INFOBRAS.',
            'cita': quote(P, 7, 'Para los fines de revisión', 'plataformas oficiales:') + ' plataformas oficiales […]',
            'pagina': 7, 'inferido': True},
        'alcance': {
            'texto': quote(P, 8, 'A partir de la información recopilada', 'Tabla 3.'),
            'pagina': 8,
            'fuentes_de_datos': ['INFOBRAS (Contraloría)', 'Sistema de Seguimiento de Inversiones — SSI (MEF)',
                                 'SIAF (MEF)', 'Inventario de obras públicas paralizadas del Banco de Inversiones (MEF)',
                                 'Consulta Avanzada de Inversiones del Banco de Inversiones (costo actualizado y PIM 2026)',
                                 'Sistemas de servicios de control de la CGR']},
        'definicion_paralizada': {
            'texto': quote(P, 8, '• No registra avance', '2.2. Obras'),
            'pagina': 8,
            'nota_pie': {'n': 5, 'texto': quote(P, 8, '5 De acuerdo a la Directiva', '6 Las Unidades'), 'pagina': 8}},
        'definiciones': [
            {'termino': 'Obra pública', 'texto': quote(P, 7, '• Obra pública:', '1.4 Fuentes'), 'pagina': 7},
            {'termino': 'Brecha de infraestructura o de acceso a servicios', 'texto': quote(P, 6, '• Brecha de', '• Inversiones:'), 'pagina': 6},
            {'termino': 'IOARR', 'texto': quote(P, 6, '• Inversiones de Optimización', '• Unidad productora'), 'pagina': 6},
            {'termino': 'PIM', 'texto': quote(P, 12, 'El Presupuesto Institucional Modificado', 'De acuerdo con la información'), 'pagina': 12},
            {'termino': 'Administración directa', 'texto': quote(P, 4, 'a) Administración Directa:', 'b) Administración Indirecta'), 'pagina': 4},
            {'termino': 'Por contrata', 'texto': quote(P, 4, '▪ Por Contrata:', '▪ Obras por Impuestos'), 'pagina': 4},
        ],
        'marco_normativo': {
            'pagina': '3-6, 8',
            'nota': 'El informe no cita la Ley N° 31589 (reactivación de obras paralizadas) ni la norma del Inventario del MEF; '
                    'sí usa el Inventario de obras públicas paralizadas del Banco de Inversiones como fuente (p. 8).',
            'normas': [
                {'norma': 'D. L. N° 1252 (Invierte.pe) y su Reglamento (D. S. N° 140-2026-EF, según nota 2)', 'pagina': '3, 6'},
                {'norma': 'R. D. N° 001-2019-EF/63.01 — Directiva General del Invierte.pe', 'pagina': '3, 6'},
                {'norma': 'Ley N° 32441 (APP y Proyectos en Activos) y D. S. N° 316-2025-EF', 'pagina': 3},
                {'norma': 'D. L. N° 1362 y D. S. N° 240-2018-EF', 'pagina': 3},
                {'norma': 'Ley N° 29230 (Obras por Impuestos), D. S. N° 294-2018-EF, D. S. N° 038-2026-EF', 'pagina': '3-4'},
                {'norma': 'Ley N° 32069, Ley General de Contrataciones Públicas; Reglamento D. S. N° 009-2025-EF', 'pagina': 5},
                {'norma': 'Directiva N° 017-2023-CG/GMPL (R. C. N° 432-2023-CG) — ejecución por administración directa', 'pagina': 5},
                {'norma': 'Leyes N° 31015 y N° 30533 — núcleos ejecutores', 'pagina': 5},
                {'norma': 'Directiva N° 005-2023-CG/GMPL — registro mensual en INFOBRAS', 'pagina': 7},
                {'norma': 'Directiva N° 004-2025-CG/VCST "Control Preventivo a las Obras Públicas Paralizadas" (R. C. N° 220-2025-CG, 6-jun-2025) — base de la definición', 'pagina': 8},
            ]},
        'cifras_clave_texto': [
            {'texto': quote(P, 8, 'Los departamentos que concentran', '5 De acuerdo'), 'pagina': 8},
            {'texto': quote(P, 9, 'Según el nivel de gobierno', 'Tabla 4.'), 'pagina': 9},
            {'texto': quote(P, 10, 'Como se observa en la tabla anterior', '2.6.'), 'pagina': 10},
            {'texto': quote(P, 10, 'En la tabla 7 se clasifican', 'Tabla 7.'), 'pagina': 10},
            {'texto': quote(P, 10, 'Respecto al avance físico', '10\n') if '10\n' in P[9][P[9].index('Respecto al avance'):] else quote(P, 10, 'Respecto al avance físico', None), 'pagina': 10},
            {'texto': quote(P, 11, 'De acuerdo con las causales', 'Tabla 9.'), 'pagina': 11},
            {'texto': quote(P, 12, 'Cabe señalar que, provenientes', 'Tabla 10.'), 'pagina': 12},
            {'texto': quote(P, 12, 'De acuerdo con la información obtenida', '12'), 'pagina': 12},
            {'texto': quote(P, 13, 'De acuerdo con la información registrada', 'Tabla 14.'), 'pagina': 13},
        ],
        'tablas': tablas,
        'evolucion_historica': {'en_informe': False,
                                'nota': 'El informe no compara con cortes anteriores; la serie histórica proviene de otros informes (ver data/historico.json).'},
        'conclusiones': [{'n': i + 1, 'texto': c, 'pagina': 15} for i, c in enumerate(conclusiones)],
        'recomendaciones': {'en_informe': False,
                            'nota': 'El informe N° 003-2026-CG/SESNC no tiene sección de recomendaciones: termina en "4. CONCLUSIONES" (p. 15) y anexos (p. 16).'},
        'paginas_texto': [{'pagina': i + 1, 'texto': t} for i, t in enumerate(P)],
    }
    # limpiar cita del avance (corta en el número de página)
    out['cifras_clave_texto'][4]['texto'] = re.sub(r'\s+10$', '', out['cifras_clave_texto'][4]['texto'])
    out['cifras_clave_texto'][7]['texto'] = re.sub(r'\s+12$', '', out['cifras_clave_texto'][7]['texto'])
    (R / 'data/informe.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print('tablas', len(tablas), 'conclusiones', len(conclusiones))


if __name__ == '__main__':
    main()
