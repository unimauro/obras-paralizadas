/* Obras Paralizadas — portada (index.html). Datos: data/resumen.json (etl/build_resumen.py). */
(function () {
  'use strict';

  // ---------- utilidades ----------
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var safeUrl = function (u) {
    try { var x = new URL(String(u), location.href); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; }
  };
  var nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var M = function (v) { return nf0.format(Math.round(v / 1e6)); };            // S/ millones
  var pct = function (a, b) { return nf1.format(100 * a / b) + ' %'; };
  var css = function (name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isDark = function () { return document.documentElement.getAttribute('data-theme') === 'dark'; };
  var $ = function (id) { return document.getElementById(id); };
  var cap = function (s) { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };

  var CAUSAL_CORTA = {
    'FALTA DE RECURSOS FINANCIEROS Y LIQUIDEZ': 'Falta de recursos',
    'INCUMPLIMIENTO DE CONTRATO': 'Incumplimiento de contrato',
    'OTROS': 'Otros',
    'DISCREPANCIAS, CONTROVERSIAS Y ARBITRAJE': 'Controversias y arbitraje',
    'DEFICIENCIAS EN EL EXPEDIENTE TÉCNICO': 'Expediente técnico deficiente',
    'ABANDONO DE OBRA': 'Abandono de obra',
    'INCUMPLIMIENTO DEL PAGO DE VALORIZACIONES U OTROS': 'Impago de valorizaciones',
    'CONFLICTOS SOCIALES': 'Conflictos sociales',
    'EVENTOS CLIMÁTICOS': 'Eventos climáticos',
    'DESABASTECIMIENTO SOSTENIDO DE MATERIALES': 'Desabastecimiento de materiales',
    'DISPONIBILIDAD DE TERRENO': 'Disponibilidad de terreno',
    'FALTA DE PERMISOS, LICENCIAS Y AUTORIZACIONES': 'Falta de permisos',
    'INTERFERENCIAS': 'Interferencias',
    'OTRAS SITUACIONES IMPREVISIBLES POSTERIORES AL PERFECCIONAMIENTO DEL CONTRATO': 'Imprevistos posteriores al contrato',
    'FALTA DE PERSONAL CLAVE': 'Falta de personal clave'
  };
  var NIVEL = { 'GOBIERNO NACIONAL': 'Nacional', 'GOBIERNO REGIONAL': 'Regional', 'GOBIERNO LOCAL': 'Local' };

  // ---------- paleta desde variables CSS ----------
  function pal() {
    var dark = isDark();
    return {
      ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'), line: css('--line'), card: css('--card'),
      contrata: css('--s1'), ad: css('--s2'), otras: dark ? '#8a8172' : '#9a917f',
      alert: css('--alert'), steel: css('--steel'), tape: css('--tape'),
      seq: dark ? ['#4a3418', '#7a4f1a', '#b0731f', '#dc9d3a', '#f5d28a']
                : ['#f4e4c1', '#e8c27a', '#d39036', '#a9581c', '#6f2a10'],
      sans: 'Inter, system-ui, sans-serif'
    };
  }

  // ---------- count-up ----------
  function countUp() {
    var els = document.querySelectorAll('[data-count]');
    if (reduced) return;
    els.forEach(function (el) {
      var end = +el.getAttribute('data-count'), t0 = null, dur = 1400;
      function step(t) {
        if (!t0) t0 = t;
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = nf0.format(Math.round(end * e));
        if (p < 1) requestAnimationFrame(step); else el.textContent = nf0.format(end);
      }
      el.textContent = '0';
      requestAnimationFrame(step);
    });
  }

  // ---------- aparición al scroll ----------
  function reveal() {
    var els = document.querySelectorAll('.reveal');
    if (reduced || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    document.documentElement.classList.add('js-reveal');
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in'); io.unobserve(en.target);
          en.target.querySelectorAll('.chart').forEach(function (c) { var ch = echarts && echarts.getInstanceByDom(c); if (ch) ch.resize(); });
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    els.forEach(function (e) { io.observe(e); });
  }

  // ---------- retícula (waffle) del hero ----------
  var waffleMode = 'n', D = null, GEO = null;
  function drawWaffle(animate) {
    var cv = $('waffle'); if (!cv || !D) return;
    var tot = D.total, mt = {};
    D.modalidad_total.forEach(function (m) { mt[m.modalidad] = m; });
    var c = mt['Contrata'], a = mt['Administración directa'];
    var cells = tot.n; // 2,238 cuadritos en ambos modos
    var nC, nA;
    if (waffleMode === 'n') { nC = c.n; nA = a.n; }
    else { nC = Math.round(cells * c.costo / tot.costo); nA = Math.round(cells * a.costo / tot.costo); }
    var nO = cells - nC - nA;
    var colors = { c: '#e8673f', a: '#5aa0d4', o: '#6f675a' }; // validados sobre fondo oscuro
    var par = cv.parentElement, cs = getComputedStyle(par);
    var w = (par.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 1000;
    var cols = w < 520 ? 60 : (w < 900 ? 90 : 120);
    var gap = 1, size = Math.max(3, Math.floor((w - gap * (cols - 1)) / cols));
    var rows = Math.ceil(cells / cols);
    var dpr = window.devicePixelRatio || 1;
    var W = cols * (size + gap) - gap, H = rows * (size + gap) - gap;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px'; cv.style.width = W + 'px';
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // orden: contrata, administración directa, otras — llenado por columnas para leerse como proporción horizontal
    var seq = [];
    for (var i = 0; i < nC; i++) seq.push(colors.c);
    for (i = 0; i < nA; i++) seq.push(colors.a);
    for (i = 0; i < nO; i++) seq.push(colors.o);
    function pos(k) { var col = Math.floor(k / rows), row = k % rows; return [col * (size + gap), row * (size + gap)]; }
    function paint(upto) {
      ctx.clearRect(0, 0, W, H);
      for (var k = 0; k < cells; k++) {
        var p = pos(k);
        ctx.fillStyle = k < upto ? seq[k] : 'rgba(246,241,231,.07)';
        ctx.fillRect(p[0], p[1], size, size);
      }
    }
    if (!animate || reduced) { paint(cells); }
    else {
      var t0 = null, dur = 1600;
      var step = function (t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / dur); paint(Math.round(cells * (1 - Math.pow(1 - p, 2)))); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
    var lbl = waffleMode === 'n'
      ? [['c', 'Contrata', nf0.format(c.n) + ' obras'], ['a', 'Administración directa', nf0.format(a.n) + ' obras'], ['o', 'Otras modalidades', nf0.format(tot.n - c.n - a.n) + ' obras']]
      : [['c', 'Contrata', 'S/ ' + M(c.costo) + ' M (' + pct(c.costo, tot.costo) + ')'], ['a', 'Administración directa', 'S/ ' + M(a.costo) + ' M (' + pct(a.costo, tot.costo) + ')'], ['o', 'Otras modalidades', 'S/ ' + M(tot.costo - c.costo - a.costo) + ' M']];
    $('waffleKey').innerHTML = lbl.map(function (l) { return '<span><i style="background:' + colors[l[0]] + '"></i>' + esc(l[1]) + ': <b>' + esc(l[2]) + '</b></span>'; }).join('');
    $('waffleNote').textContent = waffleMode === 'n'
      ? 'Cada cuadrito es una de las 2,238 obras. Cambia a "S/ 30 millones por cuadrito" y verás que casi todo el dinero está en obras por contrata.'
      : 'Los mismos 2,238 cuadritos, ahora cada uno vale unos S/ 30 millones del costo actualizado (S/ 67,853 M ÷ 2,238).';
    cv.setAttribute('aria-label', 'Retícula: ' + lbl.map(function (l) { return l[1] + ' ' + l[2]; }).join('; '));
  }

  // ---------- gráficos ----------
  var charts = {};
  function mk(id) {
    var el = $(id); if (!el || !window.echarts) return null;
    var old = echarts.getInstanceByDom(el); if (old) old.dispose();
    charts[id] = echarts.init(el, null, { renderer: 'svg' });
    return charts[id];
  }
  function base(P) {
    return {
      textStyle: { fontFamily: P.sans, color: P.ink2 },
      animationDuration: reduced ? 0 : 700,
      tooltip: { trigger: 'item', backgroundColor: P.card, borderColor: P.line, textStyle: { color: P.ink, fontFamily: P.sans, fontSize: 13 }, extraCssText: 'box-shadow:0 6px 20px rgba(0,0,0,.15);border-radius:10px;' }
    };
  }
  var axisCommon = function (P) {
    return {
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: P.muted, fontSize: 12 },
      splitLine: { lineStyle: { color: P.line, type: 'dashed' } }
    };
  };
  var narrow = function () { return window.innerWidth < 600; };

  function chartModalidad(P) {
    var mt = {}; D.modalidad_total.forEach(function (m) { mt[m.modalidad] = m; });
    var c = mt['Contrata'], a = mt['Administración directa'], t = D.total;
    var o = { n: t.n - c.n - a.n, costo: t.costo - c.costo - a.costo };
    $('modLegend').innerHTML = [['Contrata', P.contrata], ['Administración directa', P.ad], ['Otras modalidades', P.otras]]
      .map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + esc(x[0]) + '</span>'; }).join('');
    var ch = mk('chMod'); if (!ch) return;
    var cats = ['Nº de obras', 'Costo actualizado'];
    var raw = { 'Contrata': [c.n, c.costo], 'Administración directa': [a.n, a.costo], 'Otras modalidades': [o.n, o.costo] };
    var tot = [t.n, t.costo];
    var ser = Object.keys(raw).map(function (k, i) {
      return {
        name: k, type: 'bar', stack: 's', barWidth: 34,
        itemStyle: { color: [P.contrata, P.ad, P.otras][i], borderColor: P.card, borderWidth: 2, borderRadius: 4 },
        label: { show: true, color: '#fff', fontWeight: 600, fontSize: 12, formatter: function (p) { return p.value >= (narrow() ? 16 : 8) ? nf0.format(p.value) + ' %' : ''; } },
        data: raw[k].map(function (v, j) { return { value: 100 * v / tot[j], raw: v, j: j }; })
      };
    });
    ch.setOption(Object.assign(base(P), {
      grid: { left: 4, right: 10, top: 6, bottom: 24, containLabel: true },
      xAxis: Object.assign({ type: 'value', max: 100, axisLabel: { show: !narrow(), color: P.muted, formatter: '{value} %' } }, { splitLine: { lineStyle: { color: P.line, type: 'dashed' } } }),
      yAxis: Object.assign({ type: 'category', data: cats, inverse: true }, axisCommon(P), { axisLabel: { color: P.ink, fontSize: 13, fontWeight: 600 } }),
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var r = p.data.raw; return esc(p.seriesName) + '<br><b>' + (p.data.j === 0 ? nf0.format(r) + ' obras' : 'S/ ' + M(r) + ' millones') + '</b> (' + nf1.format(p.value) + ' %)'; } }),
      series: ser
    }));
  }

  function chartNivel(P, id, key) {
    var ch = mk(id); if (!ch) return;
    var niv = ['GOBIERNO NACIONAL', 'GOBIERNO REGIONAL', 'GOBIERNO LOCAL'];
    var get = function (mod, nv) { var r = D.modalidad.filter(function (m) { return m.modalidad === mod && m.nivel === nv; })[0]; return r ? r[key] : 0; };
    var mods = [['Contrata', P.contrata], ['Administración directa', P.ad]];
    ch.setOption(Object.assign(base(P), {
      grid: { left: 4, right: 56, top: 6, bottom: 6, containLabel: true },
      xAxis: Object.assign({ type: 'value', axisLabel: { show: false } }, { splitLine: { show: false } }),
      yAxis: Object.assign({ type: 'category', data: niv.map(function (n) { return NIVEL[n]; }), inverse: true }, axisCommon(P), { axisLabel: { color: P.ink, fontSize: 12 } }),
      series: mods.map(function (m) {
        return {
          name: m[0], type: 'bar', barWidth: 12, barGap: '30%',
          itemStyle: { color: m[1], borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', color: P.ink2, fontSize: 11, formatter: function (p) { return key === 'n' ? nf0.format(p.value) : nf0.format(Math.round(p.value / 1e6)); } },
          data: niv.map(function (n) { return get(m[0], n); })
        };
      }),
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { return esc(p.seriesName) + ' · Gob. ' + esc(p.name) + '<br><b>' + (key === 'n' ? nf0.format(p.value) + ' obras' : 'S/ ' + M(p.value) + ' millones') + '</b>'; } })
    }));
  }

  function chartCausal(P, id, key) {
    var ch = mk(id); if (!ch) return;
    var rows = D.causal.slice(); // ordenado por nº de obras (mismo orden en ambos gráficos)
    var tot = D.total[key];
    ch.setOption(Object.assign(base(P), {
      grid: { left: 12, right: narrow() ? 64 : 92, top: 4, bottom: 4, containLabel: true },
      xAxis: { type: 'value', show: false },
      yAxis: Object.assign({ type: 'category', inverse: true, data: rows.map(function (r) { return CAUSAL_CORTA[r.causal] || cap(r.causal); }) }, axisCommon(P), { axisLabel: { color: P.ink2, fontSize: narrow() ? 10.5 : 12, width: narrow() ? 110 : 190, overflow: 'truncate' } }),
      series: [{
        type: 'bar', barWidth: '62%',
        data: rows.map(function (r) {
          var hl = r.causal === 'INCUMPLIMIENTO DE CONTRATO';
          return { value: key === 'n' ? r.n : r.costo / 1e6, raw: r, itemStyle: { color: hl ? P.alert : P.steel, opacity: hl ? 1 : 0.55, borderRadius: [0, 4, 4, 0] } };
        }),
        label: { show: true, position: 'right', color: P.ink2, fontSize: 11, formatter: function (p) { var r = p.data.raw; return (key === 'n' ? nf0.format(r.n) : nf0.format(Math.round(r.costo / 1e6))) + '  ' + pct(r[key], tot); } }
      }],
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var r = p.data.raw; return '<b>' + esc(cap(r.causal)) + '</b><br>' + nf0.format(r.n) + ' obras (' + pct(r.n, D.total.n) + ')<br>Costo: S/ ' + M(r.costo) + ' M (' + pct(r.costo, D.total.costo) + ')<br>Saldo: S/ ' + M(r.saldo) + ' M'; } })
    }));
  }

  var mapKey = 'n';
  var MAP_LBL = { n: 'Nº de obras', costo: 'Costo actualizado (S/ M)', saldo: 'Saldo por ejecutar (S/ M)', pct_contrata: '% de obras por contrata' };
  var fmtMap = function (k, v) { return k === 'n' ? nf0.format(v) : k === 'pct_contrata' ? nf1.format(v) + ' %' : 'S/ ' + M(v) + ' M'; };
  function chartMap(P) {
    if (!GEO || !window.echarts) return;
    if (!echarts.getMap('peru')) echarts.registerMap('peru', GEO);
    var ch = mk('chMap'); if (!ch) return;
    var rows = D.departamento.map(function (d) { return { name: d.geo, value: d[mapKey], raw: d }; });
    var vals = rows.map(function (r) { return r.value; }).sort(function (a, b) { return a - b; });
    var q = function (p) { return vals[Math.min(vals.length - 1, Math.floor(p * vals.length))]; };
    var cuts = [q(0.2), q(0.4), q(0.6), q(0.8)];
    var lo = vals[0], hi = vals[vals.length - 1];
    var edges = [lo].concat(cuts).concat([hi]);
    var pieces = [];
    for (var i = 0; i < 5; i++) {
      pieces.push({ min: edges[i], max: i === 4 ? hi : edges[i + 1] - 1e-9, color: P.seq[i], label: fmtMap(mapKey, edges[i]) + ' – ' + fmtMap(mapKey, edges[i + 1]) });
    }
    ch.setOption(Object.assign(base(P), {
      visualMap: { type: 'piecewise', showLabel: true, pieces: pieces.reverse(), left: 0, bottom: 0, orient: 'vertical', itemWidth: 14, itemHeight: 10, textStyle: { color: P.ink2, fontSize: 11 }, text: [MAP_LBL[mapKey]], textGap: 6 },
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var d = p.data && p.data.raw; if (!d) return esc(p.name); return '<b>' + esc(cap(d.dep)) + '</b><br>' + nf0.format(d.n) + ' obras · ' + nf1.format(d.pct_contrata) + ' % por contrata<br>Costo: S/ ' + M(d.costo) + ' M<br>Saldo: S/ ' + M(d.saldo) + ' M'; } }),
      series: [{
        type: 'map', map: 'peru', roam: false, aspectScale: 1, layoutCenter: ['55%', '50%'], layoutSize: '98%',
        itemStyle: { borderColor: P.card, borderWidth: 1, areaColor: P.line },
        emphasis: { label: { show: true, color: P.ink, fontWeight: 600 }, itemStyle: { areaColor: P.tape } },
        select: { disabled: true },
        label: { show: false },
        data: rows
      }]
    }));
    // ranking
    var sorted = D.departamento.slice().sort(function (a, b) { return b[mapKey] - a[mapKey]; });
    var max = sorted[0][mapKey];
    $('rankTitle').textContent = 'Ranking: ' + MAP_LBL[mapKey].toLowerCase();
    $('rank').innerHTML = sorted.map(function (d, i) {
      return '<li><span class="note">' + (i + 1) + '</span><span>' + esc(cap(d.dep)) + '</span><span class="num">' + esc(fmtMap(mapKey, d[mapKey])) + '</span>' +
        '<span class="bar" style="width:' + (100 * d[mapKey] / max).toFixed(1) + '%"></span></li>';
    }).join('');
  }

  var avKey = 'n';
  function chartAvance(P) {
    var ch = mk('chAv'); if (!ch) return;
    var t = D.avance.tramos;
    ch.setOption(Object.assign(base(P), {
      grid: { left: 4, right: 8, top: 24, bottom: 4, containLabel: true },
      xAxis: Object.assign({ type: 'category', data: t.map(function (b) { return b.desde + '–' + b.hasta + ' %'; }) }, axisCommon(P), { axisLabel: { color: P.muted, fontSize: narrow() ? 9.5 : 12, interval: 0, rotate: narrow() ? 40 : 0 } }),
      yAxis: Object.assign({ type: 'value', axisLabel: { color: P.muted, formatter: function (v) { return avKey === 'n' ? nf0.format(v) : nf0.format(v / 1e6); } } }, { splitLine: { lineStyle: { color: P.line, type: 'dashed' } } }),
      series: [{
        type: 'bar', barWidth: '78%',
        data: t.map(function (b, i) {
          var hl = i === 0 || i === 9;
          return { value: b[avKey], raw: b, itemStyle: { color: hl ? P.alert : P.steel, opacity: hl ? 1 : 0.55, borderRadius: [4, 4, 0, 0] } };
        }),
        label: { show: !narrow() || avKey === 'n', position: 'top', color: P.ink2, fontSize: 11, formatter: function (p) { return avKey === 'n' ? nf0.format(p.value) : nf0.format(Math.round(p.value / 1e6)); } }
      }],
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var b = p.data.raw; return '<b>Avance ' + esc(p.name) + '</b><br>' + nf0.format(b.n) + ' obras<br>Costo: S/ ' + M(b.costo) + ' M<br>Saldo: S/ ' + M(b.saldo) + ' M'; } })
    }));
  }

  function chartAnio(P) {
    var ch = mk('chAnio'); if (!ch) return;
    var rows = D.anio_inicio, lim = D.antiguedad.corte_anio - 10;
    ch.setOption(Object.assign(base(P), {
      grid: { left: 4, right: 8, top: 30, bottom: 4, containLabel: true },
      xAxis: Object.assign({ type: 'category', data: rows.map(function (r) { return String(r.anio); }) }, axisCommon(P), { axisLabel: { color: P.muted, fontSize: 11, interval: narrow() ? 2 : 0 } }),
      yAxis: Object.assign({ type: 'value' }, { axisLabel: { color: P.muted }, splitLine: { lineStyle: { color: P.line, type: 'dashed' } } }),
      series: [{
        type: 'bar', barWidth: '72%',
        data: rows.map(function (r) { var old = r.anio < lim; return { value: r.n, raw: r, itemStyle: { color: old ? P.alert : P.steel, opacity: old ? 1 : 0.55, borderRadius: [4, 4, 0, 0] } }; }),
        markArea: { silent: true, itemStyle: { color: 'transparent' }, label: { color: P.alert, fontSize: 12, fontWeight: 600, position: 'insideTop' }, data: [[{ name: 'Más de 10 años: ' + nf0.format(D.antiguedad.mas_de_10.n) + ' obras', xAxis: String(rows[0].anio) }, { xAxis: String(lim - 1) }]] }
      }],
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var r = p.data.raw; return '<b>Iniciadas en ' + esc(r.anio) + '</b> (' + (D.antiguedad.corte_anio - r.anio) + ' años desde el inicio)<br>' + nf0.format(r.n) + ' obras<br>Costo: S/ ' + M(r.costo) + ' M'; } })
    }));
  }

  var tipoKey = 'n';
  function chartTipo(P) {
    var ch = mk('chTipo'); if (!ch) return;
    var flat = [];
    D.tipo.forEach(function (t) { t.hijos.forEach(function (h) { flat.push({ name: h.tipo2 === 'Otra Infraestructura' ? (t.tipo1 === 'Otras Infraestructuras' ? 'Otra infraestructura (sin tipo específico)' : 'Otra infraestructura (' + t.tipo1.split(/[ ,/]/)[0].toLowerCase() + ')') : h.tipo2, t1: t.tipo1, n: h.n, costo: h.costo, saldo: h.saldo }); }); });
    flat.sort(function (a, b) { return b[tipoKey] - a[tipoKey]; });
    flat = flat.slice(0, 15);
    var tot = D.total[tipoKey];
    ch.setOption(Object.assign(base(P), {
      grid: { left: 12, right: narrow() ? 70 : 100, top: 4, bottom: 4, containLabel: true },
      xAxis: { type: 'value', show: false },
      yAxis: Object.assign({ type: 'category', inverse: true, data: flat.map(function (f) { return cap(f.name); }) }, axisCommon(P), { axisLabel: { color: P.ink2, fontSize: narrow() ? 10.5 : 12, width: narrow() ? 120 : 220, overflow: 'truncate' } }),
      series: [{
        type: 'bar', barWidth: '62%', itemStyle: { color: P.steel, borderRadius: [0, 4, 4, 0] },
        data: flat.map(function (f) { return { value: tipoKey === 'n' ? f.n : f[tipoKey] / 1e6, raw: f }; }),
        label: { show: true, position: 'right', color: P.ink2, fontSize: 11, formatter: function (p) { var f = p.data.raw; return (tipoKey === 'n' ? nf0.format(f.n) : nf0.format(Math.round(f[tipoKey] / 1e6))) + '  ' + pct(f[tipoKey], tot); } }
      }],
      tooltip: Object.assign(base(P).tooltip, { formatter: function (p) { var f = p.data.raw; return '<b>' + esc(cap(f.name)) + '</b><br><span style="opacity:.7">' + esc(f.t1) + '</span><br>' + nf0.format(f.n) + ' obras<br>Costo: S/ ' + M(f.costo) + ' M<br>Saldo: S/ ' + M(f.saldo) + ' M'; } })
    }));
  }

  function tableTop() {
    var tb = document.querySelector('#tblTop tbody'); if (!tb) return;
    tb.innerHTML = D.top15.map(function (r, i) {
      var url = safeUrl('https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/Sumario?ObraId=' + encodeURIComponent(r.infobras));
      var cut = function (x, n) { x = String(x || ''); return x.length > n ? x.slice(0, n - 3) + '…' : x; };
      var nombre = cut(r.inversion || r.obra, 130), comp = (r.inversion && r.obra && r.obra.slice(0, 60) !== r.inversion.slice(0, 60)) ? cut(r.obra, 110) : '';
      return '<tr><td class="note">' + (i + 1) + '</td>' +
        '<td class="obra-name">' + esc(cap(nombre)) + (comp ? '<small>Obra paralizada: ' + esc(cap(comp)) + '</small>' : '') + '<small>' + esc(r.entidad) + ' · ' + esc(r.modalidad) + '</small></td>' +
        '<td data-l="Departamento">' + esc(cap(r.dep)) + '</td>' +
        '<td data-l="Causal">' + esc(CAUSAL_CORTA[r.causal] || cap(r.causal)) + '</td>' +
        '<td class="num" data-l="Avance">' + esc(nf1.format(r.avance)) + ' %</td>' +
        '<td class="num" data-l="Costo inversión (S/ M)"><b>' + esc(M(r.costo_act)) + '</b></td>' +
        '<td class="num" data-l="Expediente obra (S/ M)">' + (typeof r.costo_et === 'number' ? esc(r.costo_et >= 1e6 ? nf1.format(r.costo_et / 1e6) : nf0.format(r.costo_et) + ' soles') : '–') +
          ((typeof r.costo_et === 'number' && r.costo_et > 0 && r.costo_act > 10 * r.costo_et) ? '<br><span class="pill alert">inversión ≫ obra</span>' : '') + '</td>' +
        '<td data-l="Ver"><a href="explorador.html?ficha=' + encodeURIComponent(r.n) + '">Ficha</a> · <a href="' + esc(url) + '" rel="noopener" target="_blank">Infobras ' + esc(r.infobras) + '</a></td></tr>';
    }).join('');
  }

  function drawAll() {
    if (!D || !window.echarts) return;
    var P = pal();
    chartModalidad(P);
    chartNivel(P, 'chNivN', 'n');
    chartNivel(P, 'chNivC', 'costo');
    chartCausal(P, 'chCauN', 'n');
    chartCausal(P, 'chCauC', 'costo');
    chartMap(P);
    chartAvance(P);
    chartAnio(P);
    chartTipo(P);
  }

  // ---------- controles ----------
  function seg(attr, onPick) {
    document.querySelectorAll('[data-' + attr + ']').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-' + attr + ']').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onPick(b.getAttribute('data-' + attr));
      });
    });
  }

  function init() {
    countUp();
    reveal();
    seg('waffle', function (v) { waffleMode = v; drawWaffle(true); });
    seg('map', function (v) { mapKey = v; chartMap(pal()); });
    seg('av', function (v) { avKey = v; chartAvance(pal()); });
    seg('tipo', function (v) { tipoKey = v; chartTipo(pal()); });

    Promise.all([
      fetch('data/resumen.json').then(function (r) { if (!r.ok) throw new Error('resumen ' + r.status); return r.json(); }),
      fetch('assets/geo/peru_departamentos.geojson').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (res) {
      D = res[0]; GEO = res[1];
      drawWaffle(true);
      tableTop();
      drawAll();
    }).catch(function (e) {
      var w = $('waffleNote'); if (w) w.textContent = 'No se pudieron cargar los datos (' + e.message + '). Recarga la página.';
    });

    // redibuja al cambiar data-theme en <html> (lo hace el botón ◐ de cada página)
    new MutationObserver(function () { drawAll(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    var rt = null, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        Object.keys(charts).forEach(function (k) { charts[k] && charts[k].resize(); });
        if (Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; drawWaffle(false); drawAll(); }
      }, 160);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
