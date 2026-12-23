/* Explorador de obras paralizadas. Datos: data/obras_lite.json (ver etl/build_obras_lite.py). */
(function () {
  'use strict';

  // ---------- utilidades ----------
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return v == null ? '' : String(v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function safeUrl(u) {
    if (!u) return null;
    try { var x = new URL(String(u).trim(), location.href); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : null; }
    catch (e) { return null; }
  }
  function ext(u, label, aria) {
    var s = safeUrl(u); if (!s) return '';
    return '<a href="' + esc(s) + '" rel="noopener" target="_blank"' + (aria ? ' aria-label="' + esc(aria) + '"' : '') + '>' + esc(label) + ' ↗</a>';
  }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  var nfInt = new Intl.NumberFormat('es-PE');
  var nf2 = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nf1 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
  function soles(v) { return v == null ? 's. d.' : 'S/ ' + nf2.format(v); }
  function solesCorto(v) {
    if (v == null) return 's. d.';
    var a = Math.abs(v);
    if (a >= 1e9) return 'S/ ' + nf1.format(v / 1e9) + ' mil M';
    if (a >= 1e6) return 'S/ ' + nf1.format(v / 1e6) + ' M';
    if (a >= 1e3) return 'S/ ' + nf1.format(v / 1e3) + ' mil';
    return 'S/ ' + nfInt.format(Math.round(v));
  }
  function pct(v) { return v == null ? 's. d.' : nf1.format(v) + ' %'; }
  function sino(v) { return v ? 'Sí' : 'No'; }
  function fecha(s) { if (!s) return ''; var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function titleCase(s) { return s == null ? '' : String(s).toLowerCase().replace(/(^|[\s(\/-])(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function $(id) { return document.getElementById(id); }

  var CORTE_ANIO = 2026;
  var PAGE = 30;
 var OTRO_CUI = 'monto registrado en otra obra del mismo CUI';
  var LINEA2 = 514406; // infobras de la fila que concentra la inversión de la Línea 2 del Metro (CUI 2233850)
  function costoInv(o, corto) { return o.ca == null ? (corto ? 'en otra obra del CUI' : OTRO_CUI) : (corto ? solesCorto(o.ca) : soles(o.ca)); }
  var SPIC = 'https://apps8.contraloria.gob.pe/SPIC/srvDownload/ViewPDF?CRES_CODIGO=';

  // ---------- estado ----------
  var D, O = [], CTL = {}, filtered = [];
  var S = defaults();
  function defaults() { return { q: '', dep: '', prov: '', dist: '', niv: '', mod: '', cau: '', tipo: '', rg: '', avmin: '', avmax: '', pim: '', prio: '', ctl: '', inv: '', nino: '', ord: 'ca', dir: 'desc', p: 1, ficha: '' }; }
  var KEYS = Object.keys(defaults());
  var NINO_BIT = { todas: 7, rcc: 1, proteccion: 2, clima: 4 };
  var open = {}; // índices k abiertos

  var els = {};
  ['f-q', 'f-dep', 'f-prov', 'f-dist', 'f-niv', 'f-mod', 'f-cau', 'f-tipo', 'f-rg', 'f-avmin', 'f-avmax', 'f-pim', 'f-prio', 'f-ctl', 'f-inv', 'f-nino', 'f-ord']
    .forEach(function (id) { els[id.slice(2)] = $(id); });

  // ---------- carga ----------
  fetch('data/obras_lite.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init).catch(function (e) {
      $('loading').textContent = 'No se pudieron cargar los datos (' + e.message + '). Descarga data/obras_lite.json directamente.';
    });

  function init(j) {
    D = j.d; CTL = j.c || {};
    var f = j.f, ix = {}; f.forEach(function (n, i) { ix[n] = i; });
    var cat = { ent: 1, evt: 1, mod: 1, rg: 1, t1: 1, t2: 1, t3: 1, dep: 1, prov: 1, dist: 1, niv: 1, sec: 1, cau: 1, ucgr: 1 };
    O = j.r.map(function (a, k) {
      var o = { k: k };
      f.forEach(function (n, i) { o[n] = cat[n] ? (a[i] == null ? null : D[n][a[i]]) : a[i]; });
      o.rgi = a[ix.rg];
      o.lug = [o.dep, o.prov, o.dist].join(' / ');
      o.s = norm([o.o, o.inv, o.ent, o.cui, o.i, o.snip, o.dist, o.prov, o.dep].join(' | '));
      return o;
    });
    readUrl();
    bind();
    $('loading').hidden = true;
    apply(true);
  }

  // ---------- filtros ----------
  function opt(v, label, n) { return '<option value="' + esc(v) + '">' + esc(label) + (n == null ? '' : ' (' + nfInt.format(n) + ')') + '</option>'; }
  function test(o, skip) {
    if (S.q && skip !== 'q') { var t = S._qt; for (var i = 0; i < t.length; i++) if (o.s.indexOf(t[i]) < 0) return false; }
    if (S.dep && skip !== 'dep' && o.dep !== S.dep) return false;
    if (S.prov && skip !== 'prov' && skip !== 'dep' && o.prov !== S.prov) return false;
    if (S.dist && skip !== 'dist' && skip !== 'prov' && skip !== 'dep' && o.dist !== S.dist) return false;
    if (S.niv && skip !== 'niv' && o.niv !== S.niv) return false;
    if (S.mod && skip !== 'mod' && o.mod !== S.mod) return false;
    if (S.cau && skip !== 'cau' && o.cau !== S.cau) return false;
    if (S.tipo && skip !== 'tipo' && o.t1 !== S.tipo) return false;
    if (S.rg && skip !== 'rg' && o.rg !== S.rg) return false;
    if (skip !== 'av') {
      var mn = S.avmin === '' ? null : +S.avmin, mx = S.avmax === '' ? null : +S.avmax;
      if (mn != null && !(o.av >= mn)) return false;
      if (mx != null && !(o.av <= mx)) return false;
    }
    if (S.pim && skip !== 'pim' && (S.pim === 'si') !== !!o.tp) return false;
    if (S.prio && skip !== 'prio' && (S.prio === 'si') !== !!o.pr) return false;
    if (S.ctl && skip !== 'ctl' && (S.ctl === 'con') !== (o.nc > 0)) return false;
    if (S.inv && skip !== 'inv' && (S.inv === 'si') !== !!o.einv) return false;
    if (S.nino && skip !== 'nino' && !(o.nino & NINO_BIT[S.nino])) return false;
    return true;
  }
  function counts(key, field, extra) {
    var m = {};
    for (var i = 0; i < O.length; i++) {
      var o = O[i];
      if (extra && !extra(o)) continue;
      if (!test(o, key)) continue;
      var v = o[field]; if (v == null) continue;
      m[v] = (m[v] || 0) + 1;
    }
    return m;
  }
  function setOptions(sel, allLabel, values, m, cur, labelFn) {
    var h = opt('', allLabel), has = false;
    values.forEach(function (v) {
      var n = m[v] || 0;
      if (v === cur) has = true;
      if (n === 0 && v !== cur) return;
      h += opt(v, labelFn ? labelFn(v) : v, n);
    });
    if (cur && !has) h += opt(cur, labelFn ? labelFn(cur) : cur, 0);
    sel.innerHTML = h;
    sel.value = cur;
  }
  function refreshOptions() {
    setOptions(els.dep, 'Todo el país', D.dep, counts('dep', 'dep'), S.dep, titleCase);
    var provs = D.prov.slice(), dists = D.dist.slice();
    setOptions(els.prov, S.dep ? 'Todas las provincias' : 'Elige un departamento', provs,
      S.dep ? counts('prov', 'prov', function (o) { return o.dep === S.dep; }) : {}, S.prov, titleCase);
    els.prov.disabled = !S.dep;
    setOptions(els.dist, S.prov ? 'Todos los distritos' : 'Elige una provincia', dists,
      S.prov ? counts('dist', 'dist', function (o) { return o.dep === S.dep && o.prov === S.prov; }) : {}, S.dist, titleCase);
    els.dist.disabled = !S.prov;
    setOptions(els.niv, 'Todos', D.niv, counts('niv', 'niv'), S.niv, titleCase);
    setOptions(els.mod, 'Todas', D.mod, counts('mod', 'mod'), S.mod);
    setOptions(els.cau, 'Todas', D.cau, counts('cau', 'cau'), S.cau, function (v) { return v.charAt(0) + v.slice(1).toLowerCase(); });
    setOptions(els.tipo, 'Todos', D.t1, counts('tipo', 't1'), S.tipo);
    setOptions(els.rg, 'Todos los montos', D.rg, counts('rg', 'rg'), S.rg, function (v) {
      return v.replace(/millones?/g, 'M').replace('<=', '≤ ').replace('>', '> ').replace(/\s+/g, ' ').trim();
    });
  }

  // ---------- URL ----------
  function readUrl() {
    var p = new URLSearchParams(location.search);
    KEYS.forEach(function (k) { if (p.has(k)) S[k] = p.get(k); });
    S.p = Math.max(1, parseInt(S.p, 10) || 1);
    if (['ca', 'cet', 'si', 'av', 'ai', 'nc', 'o', 'lug'].indexOf(S.ord) < 0) S.ord = 'ca';
    if (S.dir !== 'asc') S.dir = 'desc';
    if (S.ficha) { var o = O.find(function (x) { return String(x.n) === S.ficha; }); if (o) open[o.k] = true; else S.ficha = ''; }
    // valores categóricos inválidos -> vacío
    [['dep', 'dep'], ['prov', 'prov'], ['dist', 'dist'], ['niv', 'niv'], ['mod', 'mod'], ['cau', 'cau'], ['tipo', 't1'], ['rg', 'rg']]
      .forEach(function (a) { if (S[a[0]] && D[a[1]].indexOf(S[a[0]]) < 0) S[a[0]] = ''; });
    ['pim', 'prio', 'inv'].forEach(function (k) { if (S[k] !== 'si' && S[k] !== 'no') S[k] = ''; });
    if (S.ctl !== 'con' && S.ctl !== 'sin') S.ctl = '';
    if (!NINO_BIT[S.nino]) S.nino = '';
    ['avmin', 'avmax'].forEach(function (k) { if (S[k] !== '' && !isFinite(+S[k])) S[k] = ''; });
    if (!S.dep) { S.prov = ''; S.dist = ''; } if (!S.prov) S.dist = '';
    var hasAdv = S.niv || S.mod || S.cau || S.tipo || S.rg || S.avmin || S.avmax || S.prio || S.inv || (S.nino && S.nino !== 'todas');
    if (hasAdv || window.matchMedia('(min-width: 900px)').matches) $('masFiltros').open = true;
  }
  function writeUrl() {
    var p = new URLSearchParams(), d = defaults();
    KEYS.forEach(function (k) { if (String(S[k]) !== String(d[k]) && S[k] !== '') p.set(k, S[k]); });
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }

  // ---------- aplicar ----------
  function syncInputs() {
    els.q.value = S.q; els.avmin.value = S.avmin; els.avmax.value = S.avmax;
    els.pim.value = S.pim; els.prio.value = S.prio; els.ctl.value = S.ctl; els.inv.value = S.inv; els.nino.value = S.nino;
    var ov = S.ord + ':' + S.dir; els.ord.value = ov;
    if (els.ord.value !== ov) {
      var lab = { ca: 'Costo de la inversión (CUI)', cet: 'Costo de la obra (expediente)', si: 'Saldo por ejecutar', av: 'Avance físico', ai: 'Año de inicio', nc: 'Servicios de control', o: 'Nombre', lug: 'Ubicación' };
      var x = document.createElement('option'); x.value = ov; x.textContent = (lab[S.ord] || S.ord) + (S.dir === 'asc' ? ' (ascendente)' : ' (descendente)');
      els.ord.appendChild(x); els.ord.value = ov;
    }
    $('q-contrata').setAttribute('aria-pressed', S.mod === 'Contrata');
    $('q-ctl').setAttribute('aria-pressed', S.ctl === 'con');
    $('q-pim').setAttribute('aria-pressed', S.pim === 'si');
    $('q-nino').setAttribute('aria-pressed', S.nino === 'todas');
    var nAdv = ['niv', 'mod', 'cau', 'tipo', 'rg', 'pim', 'prio', 'ctl', 'inv', 'nino'].filter(function (k) { return S[k]; }).length + ((S.avmin || S.avmax) ? 1 : 0);
    var b = $('advCount'); b.hidden = !nAdv; b.textContent = nAdv + ' activo' + (nAdv === 1 ? '' : 's');
  }
  function apply(keepPage) {
    S._qt = norm(S.q).split(/\s+/).filter(Boolean);
    filtered = O.filter(function (o) { return test(o); });
    sortRows();
    var pages = Math.max(1, Math.ceil(filtered.length / PAGE));
    if (!keepPage) S.p = 1;
    if (keepPage && S.ficha) {
      var pos = filtered.findIndex(function (o) { return String(o.n) === S.ficha; });
      if (pos >= 0) S.p = Math.floor(pos / PAGE) + 1;
    }
    if (S.p > pages) S.p = pages;
    refreshOptions(); syncInputs(); renderKpis(); render(); writeUrl();
    if (keepPage && S.ficha) {
      var el = document.querySelector('[data-ficha="' + CSS.escape(S.ficha) + '"]');
      if (el) setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 50);
    }
  }
  function sortRows() {
    var k = S.ord, dir = S.dir === 'asc' ? 1 : -1;
    filtered.sort(function (a, b) {
      var x = a[k], y = b[k];
      if (x == null && y == null) return a.n - b.n;
      if (x == null) return 1; if (y == null) return -1; // vacíos al final
      var c = typeof x === 'string' ? x.localeCompare(y, 'es') : x - y;
      return c ? c * dir : a.n - b.n;
    });
  }

  function renderKpis() {
    var ca = 0, si = 0, cet = 0, cont = 0, ctl = 0, sinCa = 0, l2 = null;
    filtered.forEach(function (o) { ca += o.ca || 0; si += o.si || 0; cet += o.cet || 0; if (o.mod === 'Contrata') cont++; if (o.nc > 0) ctl++; if (o.ca == null) sinCa++; if (o.i === LINEA2) l2 = o; });
    $('k-cet').textContent = solesCorto(cet); $('k-cet').title = soles(cet);
    $('k-n').textContent = nfInt.format(filtered.length);
    $('k-ca').textContent = solesCorto(ca); $('k-ca').title = soles(ca);
    $('k-si').textContent = solesCorto(si); $('k-si').title = soles(si);
    var lugar = S.dist ? titleCase(S.dist) + ' (' + titleCase(S.prov) + ', ' + titleCase(S.dep) + ')' : S.prov ? 'la provincia de ' + titleCase(S.prov) + ' (' + titleCase(S.dep) + ')' : S.dep ? titleCase(S.dep) : 'todo el país';
    var sub = 'En ' + lugar + ': ' + nfInt.format(cont) + ' por Contrata · ' + nfInt.format(ctl) + ' con al menos un servicio de control.';
    if (sinCa) sub += ' ' + nfInt.format(sinCa) + ' fila' + (sinCa === 1 ? '' : 's') + ' sin costo de inversión: el monto está registrado en otra obra del mismo CUI (no se duplica al sumar).';
    sub += ' Costo de la inversión (CUI) exacto: ' + soles(ca) + '; costo de las obras según expediente: ' + soles(cet) + '.';
    if (l2 && filtered.length > 1) sub += ' Ojo: incluye ' + solesCorto(l2.ca) + ' de la inversión de la Línea 2 del Metro de Lima (CUI 2233850), registrados en una sola obra paralizada cuyo costo de obra según expediente es ' + solesCorto(l2.cet) + '. Sin esa fila, el costo de la inversión sería ' + solesCorto(ca - l2.ca) + '.';
    $('k-sub').textContent = sub;
  }

  // ---------- render ----------
  function avBar(v, big) {
    var w = v == null ? 0 : Math.max(0, Math.min(100, v));
    return '<div class="av' + (big ? ' big' : '') + '"><div class="track" role="img" aria-label="Avance físico ' + esc(pct(v)) + '"><div class="fill" style="width:' + w + '%"></div></div><span>' + esc(pct(v)) + '</span></div>';
  }
  function pills(o) {
    var h = '';
    h += '<span class="pill' + (o.mod === 'Contrata' ? ' contrata' : '') + '">' + esc(o.mod) + '</span>';
    h += '<span class="pill">' + esc(titleCase(o.niv)) + '</span>';
    if (o.nc) h += '<span class="pill steel">' + o.nc + ' servicio' + (o.nc > 1 ? 's' : '') + ' de control</span>';
    if (o.tp) h += '<span class="pill ok">PIM 2026</span>';
    if (o.pr) h += '<span class="pill ok">Priorizada</span>';
    if (o.nino & 1) h += '<span class="pill nino" title="Marcada en el anexo de la Contraloría como Reconstrucción con Cambios (El Niño Costero 2017)">El Niño 2017 · Reconstrucción</span>';
    if (o.nino & 2) h += '<span class="pill nino" title="Obra de defensa ribereña, encauzamiento, drenaje pluvial o protección contra inundaciones (clasificación por nombre)">Protección contra inundaciones</span>';
    if (o.nino & 4) h += '<span class="pill nino" title="La Contraloría registra «eventos climáticos» como causal de paralización">Parada por clima</span>';
    return '<div class="pills">' + h + '</div>';
  }
  function causal(o) { return o.cau ? o.cau.charAt(0) + o.cau.slice(1).toLowerCase() : ''; }
  function isWide() { return window.matchMedia('(min-width: 900px)').matches; }

  function render() {
    var start = (S.p - 1) * PAGE, page = filtered.slice(start, start + PAGE);
    var wide = isWide();
    $('resTitle').textContent = filtered.length ? 'Resultados: ' + nfInt.format(filtered.length) + ' obra' + (filtered.length === 1 ? '' : 's') : 'Resultados';
    // orden en encabezados
    document.querySelectorAll('table.data.xp th[data-k]').forEach(function (th) {
      th.setAttribute('aria-sort', th.dataset.k === S.ord ? (S.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    });
    if (!filtered.length) {
      var empty = '<li class="xp-empty card">Ninguna obra cumple estos filtros. Prueba quitando alguno o usa «Limpiar filtros».</li>';
      $('cards').innerHTML = wide ? '' : empty;
      $('tbody').innerHTML = wide ? '<tr><td colspan="10" class="xp-empty">Ninguna obra cumple estos filtros.</td></tr>' : '';
    } else if (wide) {
      $('cards').innerHTML = '';
      $('tbody').innerHTML = page.map(rowHtml).join('');
    } else {
      $('tbody').innerHTML = '';
      $('cards').innerHTML = page.map(cardHtml).join('');
    }
    renderPager();
  }
  function rowHtml(o) {
    var isOpen = !!open[o.k], id = 'ficha-' + o.k;
    var h = '<tr class="row' + (isOpen ? ' open' : '') + '" data-ficha="' + esc(o.n) + '">' +
      '<td class="obra-cell"><button type="button" class="linkbtn" data-toggle="' + o.k + '" aria-expanded="' + isOpen + '" aria-controls="' + id + '">' + esc(o.o) + '</button><small>' + esc(o.ent) + '</small></td>' +
      '<td>' + esc(titleCase(o.dist)) + '<small style="display:block;color:var(--muted)">' + esc(titleCase(o.prov + ', ' + o.dep)) + '</small></td>' +
      '<td><span class="pill' + (o.mod === 'Contrata' ? ' contrata' : '') + '">' + esc(o.mod) + '</span></td>' +
      '<td>' + esc(causal(o)) + '</td>' +
      '<td style="min-width:120px">' + avBar(o.av) + '</td>' +
      '<td class="num" title="' + esc(soles(o.cet)) + '">' + esc(solesCorto(o.cet)) + '</td>' +
      '<td class="num" title="' + esc(costoInv(o)) + '">' + (o.ca == null ? '<small>' + esc(costoInv(o, true)) + '</small>' : esc(solesCorto(o.ca))) + (o.i === LINEA2 ? '<small style="display:block;color:var(--alert)">inversión Línea 2</small>' : '') + '</td>' +
      '<td class="num" title="' + esc(o.si == null && o.ca == null ? OTRO_CUI : soles(o.si)) + '">' + esc(o.si == null && o.ca == null ? '—' : solesCorto(o.si)) + '</td>' +
      '<td class="num">' + esc(o.ai == null ? 'n. d.' : o.ai) + '</td>' +
      '<td class="num">' + (o.nc ? esc(o.nc) : '—') + '</td></tr>';
    if (isOpen) h += '<tr class="ficha-row"><td colspan="10"><div id="' + id + '">' + fichaHtml(o) + '</div></td></tr>';
    return h;
  }
  function cardHtml(o) {
    var isOpen = !!open[o.k], id = 'ficha-' + o.k;
    return '<li class="card obra-card" data-ficha="' + esc(o.n) + '">' +
      '<h3>' + esc(o.o) + '</h3>' +
      '<p class="obra-meta">' + esc(o.ent) + ' · ' + esc(titleCase(o.dist)) + ', ' + esc(titleCase(o.prov)) + ' (' + esc(titleCase(o.dep)) + ')</p>' +
      pills(o) +
      '<div class="obra-nums"><div><span>Costo de la obra (expediente)</span><b>' + esc(solesCorto(o.cet)) + '</b></div><div><span>Costo de la inversión (CUI)</span><b' + (o.ca == null ? ' style="font:600 .8rem var(--sans)"' : '') + '>' + esc(o.ca == null ? OTRO_CUI : solesCorto(o.ca)) + '</b></div><div><span>Saldo de la inversión</span><b>' + esc(o.ca == null && o.si == null ? '—' : solesCorto(o.si)) + '</b></div></div>' +
      avBar(o.av) +
      '<p class="obra-meta" style="margin:8px 0 0">Causal: ' + esc(causal(o)) + (o.ai ? ' · Inicio: ' + esc(o.ai) : '') + '</p>' +
      '<button type="button" class="btn toggle" data-toggle="' + o.k + '" aria-expanded="' + isOpen + '" aria-controls="' + id + '">' + (isOpen ? 'Ocultar ficha' : 'Ver ficha completa') + '</button>' +
      '<div id="' + id + '"' + (isOpen ? '' : ' hidden') + '>' + (isOpen ? fichaHtml(o) : '') + '</div></li>';
  }

  function fichaHtml(o) {
    var anios = o.ai == null ? null : CORTE_ANIO - o.ai;
    var rows = [
      ['Código Infobras', o.i], ['CUI', o.cui || 'No registra'], ['Código SNIP', o.snip || '—'],
      ['Entidad', o.ent], ['Nivel de gobierno', titleCase(o.niv)], ['Sector', titleCase(o.sec)],
      ['Modalidad de ejecución', o.mod], ['Evento', o.evt],
      ['Tipo de obra', [o.t1, o.t2, o.t3].filter(Boolean).join(' › ')],
      ['Ubicación', titleCase(o.dist) + ', ' + titleCase(o.prov) + ', ' + titleCase(o.dep)],
      ['Año de inicio de obra', o.ai == null ? 'No declarado' : o.ai],
      ['Años desde el inicio (al 2026)', anios == null ? 'n. d.' : anios + (anios === 1 ? ' año' : ' años')],
      ['Plazo de ejecución', o.pl == null ? 'n. d.' : nfInt.format(o.pl) + ' días'],
      ['Causal de paralización', causal(o)],
      ['Costo de la obra según expediente', soles(o.cet)], ['Saldo de obra', soles(o.sob)],
      ['Costo de la inversión (CUI), actualizado', costoInv(o)], ['Rango de inversión', o.rg],
      ['Saldo de la inversión (CUI) por ejecutar', o.ca == null && o.si == null ? OTRO_CUI : soles(o.si)], ['PIM 2026', soles(o.pim) + (o.tp ? '' : ' (sin PIM)')],
      ['En inventario de obras paralizadas (MEF)', sino(o.einv)],
      ['Informe de estado situacional', o.tis ? 'Sí' + (o.fis ? ', del ' + fecha(o.fis) : '') : 'No'],
      ['En lista priorizada', o.pr ? 'Sí' + (o.fpr ? ', resolución del ' + fecha(o.fpr) : '') : 'No'],
      ['Unidad de la Contraloría', titleCase(o.ucgr)], ['N° en el Anexo 01', o.n]
    ];
    var h = '<div class="ficha" tabindex="-1">';
    h += '<h4>' + esc(o.o) + '</h4>';
    if (o.inv) h += '<p class="inv">Inversión: ' + esc(o.inv) + '</p>';
    h += pills(o);
    if (o.i === LINEA2) h += '<p class="warn" style="color:var(--alert);border:0;padding:0">Esta fila concentra el costo de toda la inversión de la Línea 2 del Metro de Lima (CUI 2233850, ' + esc(soles(o.ca)) + '), pero la obra paralizada es este componente, con un costo según expediente de ' + esc(soles(o.cet)) + '. El costo de la inversión no mide lo que está paralizado.</p>';
    h += '<div style="margin-top:12px">' + avBar(o.av, true) + '</div>';
    h += '<div class="links">' +
      ext('https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/Sumario?ObraId=' + encodeURIComponent(o.i), 'Ficha en Infobras', 'Ficha de la obra en Infobras (código ' + o.i + ')') +
      (o.cui ? ext('https://ofi5.mef.gob.pe/invierte/ejecucion/traeListaEjecucionSimplePublica/' + encodeURIComponent(o.cui), 'Invierte.pe (CUI ' + o.cui + ')', 'Formato de ejecución en Invierte.pe, CUI ' + o.cui) : '') +
      (o.uis ? ext(o.uis, 'Informe situacional (MEF)') : '') +
      (o.upr ? ext(o.upr, 'Resolución de priorización') : '') +
      '</div>';
    h += '<dl>' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>';
    var sv = CTL[o.k] || [];
    h += '<h5>Servicios de control de la Contraloría (' + sv.length + ')</h5>';
    if (!sv.length) {
      h += '<p class="note">El Anexo 02 no registra servicios de control para el código Infobras ' + esc(o.i) + '.</p>';
    } else {
      h += '<ul class="ctl-list">' + sv.map(function (c) {
        var tc = D.tc[c[0]], ta = D.ta[c[1]], org = c[7] == null ? '' : D.org[c[7]];
        var inf, res;
        if (c[5] && c[5].indexOf('://') < 0) { inf = SPIC + encodeURIComponent(c[5]) + '&TIPOARCHIVO=ADJUNTO'; res = SPIC + encodeURIComponent(c[5]) + '&TIPOARCHIVO=RE'; }
        else { inf = c[5]; res = c[6]; }
        var links = [ext(inf, 'Informe', 'Informe ' + c[2]), ext(res, 'Resumen', 'Resumen del informe ' + c[2])].filter(Boolean).join(' · ');
        return '<li><div class="t">' + esc(titleCase(ta || '')) + '</div>' +
          '<div class="m">' + esc(tc || '') + ' · Informe N° ' + esc(c[2]) + (c[3] ? ' · ' + esc(c[3]) : '') + (org ? ' · ' + esc(titleCase(org)) : '') + '</div>' +
          (c[4] ? '<div>' + esc(c[4]) + '</div>' : '') +
          '<div>' + (links || '<span class="m">Sin enlace SPIC en el Anexo 02</span>') + '</div></li>';
      }).join('') + '</ul>';
    }
    h += '<p class="warn">Fuente: Contraloría, Anexos 01 y 02 (corte 30/09/2026). La causal de paralización y la existencia de servicios de control no atribuyen responsabilidad a personas ni empresas. «Años desde el inicio» no equivale a años de paralización.</p>';
    h += '<p style="margin:10px 0 0"><button type="button" class="btn" data-share="' + esc(o.n) + '">Copiar enlace a esta obra</button></p>';
    return h + '</div>';
  }

  function renderPager() {
    var pages = Math.max(1, Math.ceil(filtered.length / PAGE)), el = $('pager');
    if (pages <= 1) { el.innerHTML = ''; return; }
    var a = (S.p - 1) * PAGE + 1, b = Math.min(filtered.length, S.p * PAGE);
    el.innerHTML = '<button type="button" class="btn" data-page="' + (S.p - 1) + '"' + (S.p <= 1 ? ' disabled' : '') + '>← Anteriores</button>' +
      '<span>' + nfInt.format(a) + '–' + nfInt.format(b) + ' de ' + nfInt.format(filtered.length) + ' · página ' + S.p + ' de ' + pages + '</span>' +
      '<button type="button" class="btn" data-page="' + (S.p + 1) + '"' + (S.p >= pages ? ' disabled' : '') + '>Siguientes →</button>';
  }

  // ---------- eventos ----------
  function status(msg) { var s = $('status'); s.textContent = msg; clearTimeout(status._t); status._t = setTimeout(function () { s.textContent = ''; }, 4000); }
  function copy(text, okMsg) {
    var done = function () { status(okMsg); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { status('No se pudo copiar. Copia la dirección de la barra del navegador.'); }
      document.body.removeChild(t);
    }
  }
  function bind() {
    var deb;
    els.q.addEventListener('input', function () { clearTimeout(deb); deb = setTimeout(function () { S.q = els.q.value.trim(); apply(); }, 160); });
    els.dep.addEventListener('change', function () { S.dep = els.dep.value; S.prov = ''; S.dist = ''; apply(); });
    els.prov.addEventListener('change', function () { S.prov = els.prov.value; S.dist = ''; apply(); });
    els.dist.addEventListener('change', function () { S.dist = els.dist.value; apply(); });
    [['niv', 'niv'], ['mod', 'mod'], ['cau', 'cau'], ['tipo', 'tipo'], ['rg', 'rg'], ['pim', 'pim'], ['prio', 'prio'], ['ctl', 'ctl'], ['inv', 'inv'], ['nino', 'nino']]
      .forEach(function (a) { els[a[0]].addEventListener('change', function () { S[a[1]] = els[a[0]].value; apply(); }); });
    ['avmin', 'avmax'].forEach(function (k) {
      els[k].addEventListener('change', function () {
        var v = els[k].value.trim(); if (v !== '') { v = Math.max(0, Math.min(100, +v)); if (!isFinite(v)) v = ''; }
        S[k] = v === '' ? '' : String(v); apply();
      });
    });
    els.ord.addEventListener('change', function () { var p = els.ord.value.split(':'); S.ord = p[0]; S.dir = p[1]; apply(); });
    $('q-contrata').addEventListener('click', function () { S.mod = S.mod === 'Contrata' ? '' : 'Contrata'; apply(); });
    $('q-ctl').addEventListener('click', function () { S.ctl = S.ctl === 'con' ? '' : 'con'; apply(); });
    $('q-pim').addEventListener('click', function () { S.pim = S.pim === 'si' ? '' : 'si'; apply(); });
    $('q-nino').addEventListener('click', function () { S.nino = S.nino === 'todas' ? '' : 'todas'; apply(); });
    $('btnReset').addEventListener('click', function () { S = defaults(); open = {}; apply(); els.q.focus(); status('Filtros borrados.'); });
    $('btnCopy').addEventListener('click', function () { writeUrl(); copy(location.href, 'Enlace copiado: pégalo donde quieras compartirlo.'); });
    $('btnCsv').addEventListener('click', downloadCsv);
    document.querySelector('table.data.xp thead').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-k]'); if (!th) return;
      var k = th.dataset.k;
      if (S.ord === k) S.dir = S.dir === 'asc' ? 'desc' : 'asc';
      else { S.ord = k; S.dir = (k === 'o' || k === 'lug' || k === 'ai') ? 'asc' : 'desc'; }
      S.p = 1; sortRows(); syncInputs(); render(); writeUrl();
    });
    $('resultados').addEventListener('click', function (e) {
      var t = e.target.closest('[data-toggle]');
      if (t) { toggle(+t.dataset.toggle); return; }
      var sh = e.target.closest('[data-share]');
      if (sh) {
        var u = new URL(location.href); u.searchParams.set('ficha', sh.dataset.share);
        copy(u.href, 'Enlace a la obra copiado.');
        return;
      }
      var pg = e.target.closest('[data-page]');
      if (pg && !pg.disabled) { S.p = +pg.dataset.page; render(); writeUrl(); $('resTitle').focus(); $('resTitle').scrollIntoView({ block: 'start' }); }
    });
    var mq = window.matchMedia('(min-width: 900px)');
    var onMq = function () { render(); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }
  function toggle(k) {
    var o = O[k]; if (!o) return;
    if (open[k]) { delete open[k]; if (S.ficha === String(o.n)) S.ficha = ''; }
    else { open[k] = true; S.ficha = String(o.n); }
    render(); writeUrl();
    var btn = document.querySelector('[data-toggle="' + k + '"]');
    if (btn) btn.focus();
  }

  // ---------- CSV ----------
  function csvCell(v) {
    if (v == null) return '';
    var s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita inyección de fórmulas
    return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCsv() {
    var cols = [
      ['n_anexo01', 'n'], ['codigo_infobras', 'i'], ['cui', 'cui'], ['snip', 'snip'], ['obra', 'o'], ['descripcion_inversion', 'inv'],
      ['entidad', 'ent'], ['nivel_gobierno', 'niv'], ['sector', 'sec'], ['modalidad', 'mod'], ['evento', 'evt'],
      ['tipo_obra_1', 't1'], ['tipo_obra_2', 't2'], ['tipo_obra_3', 't3'], ['departamento', 'dep'], ['provincia', 'prov'], ['distrito', 'dist'],
      ['anio_inicio', 'ai'], ['plazo_dias', 'pl'], ['avance_fisico_pct', 'av'], ['causal', 'cau'],
      ['costo_obra_segun_expediente', 'cet'], ['saldo_obra', 'sob'], ['costo_inversion_cui_actualizado', 'ca'], ['rango_inversion', 'rg'], ['saldo_inversion_cui', 'si'],
      ['pim_2026', 'pim'], ['tiene_pim_2026', 'tp'], ['en_inventario_mef', 'einv'], ['tiene_informe_situacional', 'tis'], ['fecha_informe_situacional', 'fis'],
      ['url_informe_situacional', 'uis'], ['priorizada', 'pr'], ['fecha_resolucion_priorizacion', 'fpr'], ['url_resolucion', 'upr'],
      ['n_servicios_control', 'nc'], ['unidad_organica_cgr', 'ucgr'], ['etiqueta_nino', 'nino']
    ];
    var yn = { tp: 1, einv: 1, tis: 1, pr: 1 };
    var ninoTxt = function (b) { return [b & 1 ? 'Reconstruccion El Nino 2017' : '', b & 2 ? 'Proteccion inundaciones' : '', b & 4 ? 'Parada por clima' : ''].filter(Boolean).join(' + '); };
    var lines = [cols.map(function (c) { return c[0]; }).join(',')];
    filtered.forEach(function (o) {
      lines.push(cols.map(function (c) { var v = o[c[1]]; if (yn[c[1]]) v = v ? 'SI' : 'NO'; if (c[1] === 'nino') v = ninoTxt(v || 0); return csvCell(v); }).join(','));
    });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var slug = [S.dep, S.prov, S.dist].filter(Boolean).map(function (s) { return norm(s).replace(/[^a-z0-9]+/g, '-'); }).join('_') || 'peru';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'obras-paralizadas_' + slug + '_corte-2026-09-30.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status('CSV descargado: ' + nfInt.format(filtered.length) + ' obras (fuente: Contraloría, corte 30/09/2026).');
  }
})();
