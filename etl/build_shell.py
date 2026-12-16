"""Genera el encabezado (menú agrupado), la barra de apoyo y el pie comunes en todas las páginas.
Uso: python3 etl/build_shell.py   (re-ejecutar al agregar páginas; reemplaza lo que esté entre los marcadores)."""
import pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
NAV = [
    ('Panorama', 'index.html', None),
    ('Explorar', None, [('El Niño y las obras', 'nino.html'), ('Por región', 'mapa.html'), ('Causas y modalidad', 'causas.html'), ('Buscar una obra', 'explorador.html')]),
    ('Análisis', None, [('Contratistas', 'contratistas.html'), ('Costo de oportunidad', 'costo.html'), ('Control de la Contraloría', 'control.html')]),
    ('Contexto', None, [('Lo que dice la Contraloría', 'informe.html'), ('Qué hacer', 'propuestas.html'), ('Mitos y la ley', 'mitos.html'), ('Metodología', 'metodologia.html')]),
]
def head(page):
    items = []
    for label, href, sub in NAV:
        if sub is not None:
            sub = [(l, h) for l, h in sub if (R / h).exists()]  # solo páginas que existen
        if sub is None:
            cur = ' aria-current="page"' if href == page else ''
            items.append(f'<a class="nav-top" href="{href}"{cur}>{label}</a>')
        else:
            active = any(h == page for _, h in sub)
            links = ''.join(f'<a href="{h}"{" aria-current=\"page\"" if h == page else ""}>{l}</a>' for l, h in sub)
            items.append(f'<details class="nav-group{" active" if active else ""}"><summary>{label}</summary><div class="nav-menu">{links}</div></details>')
    return ('<!-- shell:head -->\n<a class="skip" href="#main">Saltar al contenido</a>\n<div class="tape"></div>\n'
            '<header class="site-head"><div class="wrap">\n'
            '  <a class="brand" href="index.html">Obras <b>Paralizadas</b></a>\n'
            '  <button class="burger" id="burger" aria-expanded="false" aria-controls="mainNav" aria-label="Abrir menú">☰</button>\n'
            f'  <nav class="nav" id="mainNav" aria-label="Secciones">{"".join(items)}<a class="nav-top nav-apoya" href="#apoya">♥ Apoyar</a></nav>\n'
            '  <button class="theme-btn" id="themeBtn" aria-label="Cambiar tema">◐</button>\n'
            '</div></header>\n<!-- /shell:head -->')
FOOT = '''<!-- shell:foot -->
<section class="apoya" id="apoya" aria-labelledby="apoya-t"><div class="wrap">
  <div class="apoya-txt">
    <h2 id="apoya-t">¿Te sirvió? Apoya este observatorio</h2>
    <p>Proyecto ciudadano, abierto y sin fines de lucro. Tu aporte cubre datos, hosting y el tiempo para mantenerlo actualizado con cada nuevo informe de la Contraloría.</p>
  </div>
  <div class="apoya-btns">
    <button type="button" class="pay pay-yape" data-op-toggle="yapeBox" aria-expanded="false">Yape</button>
    <button type="button" class="pay pay-plin" data-op-copy="940584307">Plin · 940 584 307</button>
    <a class="pay pay-paypal" href="https://paypal.me/unimauro" target="_blank" rel="noopener">PayPal</a>
    <a class="pay pay-cafe" href="https://buymeacoffee.com/unimauro" target="_blank" rel="noopener">Invítame un café</a>
    <a class="pay pay-wa" href="https://wa.me/51940584307" target="_blank" rel="noopener">Escríbenos por WhatsApp</a>
    <button type="button" class="pay pay-share" data-op-share>Compartir esta página</button>
  </div>
  <div class="yape-box" id="yapeBox" hidden>
    <img src="assets/yape.png" alt="Código QR de Yape" width="180" height="180" loading="lazy">
    <p>Yape o Plin al <b>940 584 307</b> (Carlos Cárdenas). <button type="button" class="link-btn" data-op-copy="940584307">Copiar número</button></p>
  </div>
  <p class="apoya-msg" role="status" aria-live="polite"></p>
</div></section>
<footer class="site-foot"><div class="wrap">
  <div class="foot-grid">
    <div><b>Obras Paralizadas</b><br>Fuente: Contraloría General de la República — <a href="https://www.gob.pe/institucion/contraloria/informes-publicaciones/8855208" target="_blank" rel="noopener">Informe de obras paralizadas a setiembre de 2026</a> (corte 30/09/2026) e Infobras. Elaboración propia.</div>
    <div>Datos y código abiertos: <a href="https://github.com/unimauro/obras-paralizadas" target="_blank" rel="noopener">GitHub</a> · <a href="metodologia.html">Metodología</a> · Licencia CC BY 4.0.<br>Una obra paralizada no implica corrupción; las cifras propias están marcadas como estimaciones.</div>
  </div>
</div></footer>
<script src="assets/shell.js" defer></script>
<!-- /shell:foot -->'''
pages = sorted(p.name for p in R.glob('*.html'))
for name in pages:
    p = R / name; s = p.read_text()
    if '<!-- shell:head -->' in s:
        s = re.sub(r'<!-- shell:head -->.*?<!-- /shell:head -->', lambda m: head(name), s, flags=re.S)
    else:
        s = re.sub(r'<div class="tape"></div>\s*<header class="site-head">.*?</header>', lambda m: head(name), s, count=1, flags=re.S)
    if '<!-- shell:foot -->' in s:
        s = re.sub(r'<!-- shell:foot -->.*?<!-- /shell:foot -->', lambda m: FOOT, s, flags=re.S)
    else:
        s = re.sub(r'<footer class="site-foot">.*?</footer>', lambda m: FOOT, s, count=1, flags=re.S)
    # el bloque <main id="main"> marca el inicio del contenido para el enlace "Saltar"
    if 'id="main"' not in s:
        s = s.replace('<!-- /shell:head -->', '<!-- /shell:head -->\n<div id="main" tabindex="-1"></div>', 1)
    assert s.count('<!-- shell:head -->') == 1 and s.count('<!-- shell:foot -->') == 1, name
    p.write_text(s); print('ok', name)
