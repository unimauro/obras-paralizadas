/* Obras Paralizadas — "Lo que dice la Contraloría" (informe.html) y Metodología (metodologia.html).
   Datos: data/informe.json (etl/informe_extract.py), data/historico.json (etl/informe_historico.py),
   data/informe_conciliacion.json (etl/informe_conciliacion.py). */
(function () {
  'use strict';
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var safeUrl = function (u) {
    try { var x = new URL(String(u), location.href); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; }
  };
  var $ = function (id) { return document.getElementById(id); };
  var nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var Mill = function (v) { return v == null ? '—' : nf0.format(Math.round(v / 1e6)); };
  var P1 = function (f) { return f == null ? '—' : nf1.format(f * 100) + ' %'; };
  var css = function (n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); };
  var isDark = function () { return document.documentElement.getAttribute('data-theme') === 'dark'; };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var getJSON = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); };

  // Paleta: contexto (gris) vs foco (alerta); una serie = acero. Validada con el validador dataviz (claro y oscuro).
  function pal() {
    var d = isDark();
    return {
      ctx: d ? '#a39a88' : '#8a8173', focus: d ? '#e8603c' : '#c8401f', one: d ? '#6fa3c7' : '#2f5d7c',
      ok: d ? '#6fae80' : '#3d7a4f', ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'),
      line: css('--line'), card: css('--card'), paper: css('--paper')
    };
  }
  var charts = [];
  function mk(id, optFn) {
    var el = $(id); if (!el || !window.echarts) return;
    var c = echarts.init(el, null, { renderer: 'svg' });
    var item = { c: c, f: optFn };
    c.setOption(optFn(pal()));
    charts.push(item);
    return item;
  }
  function redrawAll() { charts.forEach(function (it) { it.c.setOption(it.f(pal()), true); }); }
  window.addEventListener('resize', function () { charts.forEach(function (it) { it.c.resize(); }); });
  new MutationObserver(redrawAll).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function base(p) {
    return {
      animation: !reduced,
      textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: p.ink2 },
      tooltip: { trigger: 'axis', backgroundColor: p.card, borderColor: p.line, textStyle: { color: p.ink, fontSize: 12 },
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(128,128,128,.08)' } }, confine: true },
      grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true }
    };
  }
  var axisCommon = function (p) {
    return { axisLine: { lineStyle: { color: p.line } }, axisTick: { show: false }, axisLabel: { color: p.muted, fontSize: 11 },
      splitLine: { lineStyle: { color: p.line, type: [3, 4] } } };
  };
  var narrow = function () { return window.innerWidth < 560; };

  // Tabla HTML genérica para "ver como tabla"
  function tableHTML(cols, rows) {
    var h = '<table class="data"><thead><tr>' + cols.map(function (c) {
      return '<th' + (c.num ? ' class="num"' : '') + '>' + esc(c.t) + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr>' + cols.map(function (c) { var v = c.f ? c.f(r) : r[c.k];
        return '<td' + (c.num ? ' class="num"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>';
    });
    return h + '</tbody></table>';
  }
  function tv(id, cols, rows) { var el = $(id); if (el) el.innerHTML = tableHTML(cols, rows); }

  // Barras horizontales comparando % de obras (contexto) vs % del costo (foco)
  function shareBars(id, filas, opts) {
    opts = opts || {};
    var lab = filas.map(function (f) { return f.fila; });
    return mk(id, function (p) {
      var o = base(p);
      o.grid.left = 8; o.grid.right = 40;
      o.tooltip.formatter = function (ps) {
        var f = filas[ps[0].dataIndex];
        return '<b>' + esc(f.fila) + '</b><br>' + nf0.format(f.n) + ' obras (' + P1(f.pct_n) + ')<br>S/ ' + Mill(f.costo_act) +
          ' millones (' + P1(f.pct_costo) + ' del costo actualizado)' + (opts.extra ? opts.extra(f) : '');
      };
      o.yAxis = Object.assign({ type: 'category', data: lab, inverse: true }, axisCommon(p),
        { axisLabel: { color: p.ink2, fontSize: 11, width: narrow() ? 110 : 210, overflow: 'break', lineHeight: 13 } });
      o.xAxis = Object.assign({ type: 'value', max: opts.max || null, axisLabel: { color: p.muted, fontSize: 11, formatter: '{value} %' } }, { splitLine: { lineStyle: { color: p.line, type: [3, 4] } } });
      var lbl = { show: true, position: 'right', color: p.ink2, fontSize: 10, formatter: function (x) { return nf1.format(x.value) + '%'; } };
      o.series = [
        { name: '% de obras', type: 'bar', barGap: '15%', barMaxWidth: 12, data: filas.map(function (f) { return +(f.pct_n * 100).toFixed(2); }),
          itemStyle: { color: p.ctx, borderRadius: [0, 4, 4, 0] }, label: lbl },
        { name: '% del costo actualizado', type: 'bar', barMaxWidth: 12, data: filas.map(function (f) { return +(f.pct_costo * 100).toFixed(2); }),
          itemStyle: { color: p.focus, borderRadius: [0, 4, 4, 0] }, label: lbl }
      ];
      return o;
    });
  }
  var shareCols = [{ t: 'Categoría', k: 'fila' }, { t: 'Obras', num: 1, f: function (r) { return nf0.format(r.n); } },
    { t: '% obras', num: 1, f: function (r) { return P1(r.pct_n); } }, { t: 'Costo act. (S/ M)', num: 1, f: function (r) { return Mill(r.costo_act); } },
    { t: '% costo', num: 1, f: function (r) { return P1(r.pct_costo); } }];

  function T(inf, n) { return inf.tablas.filter(function (t) { return t.num === n; })[0]; }
  function sinTotal(t) { return t.filas.filter(function (f) { return !/^Total/.test(f.fila); }); }

  // ---------------------------------------------------------------- informe.html
  function initInforme() {
    Promise.all([getJSON('data/informe.json'), getJSON('data/historico.json'), getJSON('data/informe_conciliacion.json')])
      .then(function (r) { var inf = r[0], his = r[1], con = r[2];
        historico(his); territorio(inf); nivel(inf); modalidad(inf); rango(inf); avance(inf); causal(inf); evento(inf); pim(inf, con); control(inf);
        conclusiones(inf);
      })
      .catch(function (e) { var el = $('loadErr'); if (el) { el.hidden = false; el.textContent = 'No se pudieron cargar los datos: ' + e.message; } });
  }

  function historico(h) {
    var pts = h.puntos.filter(function (x) { return x.comparable; });
    var lab = pts.map(function (x) { return x.corte.slice(0, 7); });
    var marks = function (p) {
      return { symbol: 'none', silent: true, lineStyle: { color: p.muted, type: 'dashed', width: 1 },
        label: { color: p.muted, fontSize: 10, formatter: '{b}', position: 'insideEndTop' },
        data: [{ name: 'Definición: 6 meses', xAxis: '2022-12' }, { name: '+ contratos resueltos', xAxis: '2025-12' }] };
    };
    mk('chHistObras', function (p) {
      var o = base(p); o.tooltip.axisPointer = { type: 'line', lineStyle: { color: p.muted } };
      o.tooltip.formatter = function (ps) { var x = pts[ps[0].dataIndex];
        return '<b>Corte ' + esc(x.corte) + '</b><br>' + nf0.format(x.obras) + ' obras paralizadas<br><span style="opacity:.7">' + esc(x.informe) + '</span>'; };
      o.grid.top = 30;
      o.xAxis = Object.assign({ type: 'category', data: lab, boundaryGap: false }, axisCommon(p), { splitLine: { show: false } });
      o.yAxis = Object.assign({ type: 'value', min: 0 }, axisCommon(p));
      o.series = [{ name: 'Obras paralizadas', type: 'line', data: pts.map(function (x) { return x.obras; }), lineStyle: { width: 2, color: p.one },
        itemStyle: { color: p.one, borderColor: p.card, borderWidth: 2 }, symbolSize: 8, symbol: 'circle', markLine: marks(p),
        label: { show: true, fontSize: 10, color: p.ink2, formatter: function (x) {
          var i = x.dataIndex; return (i === 0 || i === pts.length - 1 || x.value === Math.max.apply(null, pts.map(function (q) { return q.obras; }))) ? nf0.format(x.value) : ''; } } }];
      return o;
    });
    mk('chHistCosto', function (p) {
      var o = base(p); o.tooltip.axisPointer = { type: 'line', lineStyle: { color: p.muted } };
      o.tooltip.formatter = function (ps) { var x = pts[ps[0].dataIndex];
        return '<b>Corte ' + esc(x.corte) + '</b><br>Costo actualizado: S/ ' + nf0.format(x.costo_mill) + ' M<br>Saldo por ejecutar: ' +
          (x.saldo_mill == null ? '—' : 'S/ ' + nf0.format(x.saldo_mill) + ' M') + (x.notas ? '<br><span style="opacity:.7;white-space:normal">' + esc(x.notas.slice(0, 140)) + '</span>' : ''); };
      o.tooltip.extraCssText = 'max-width:300px;white-space:normal';
      o.grid.top = 30;
      o.xAxis = Object.assign({ type: 'category', data: lab, boundaryGap: false }, axisCommon(p), { splitLine: { show: false } });
      o.yAxis = Object.assign({ type: 'value', min: 0 }, axisCommon(p), { axisLabel: { color: p.muted, fontSize: 11, formatter: function (v) { return nf0.format(v / 1000) + ' mil M'; } } });
      var endLbl = function (name) { return { show: true, fontSize: 10, color: p.ink2, formatter: function (x) { return x.dataIndex === pts.length - 1 ? name : ''; }, position: 'top' }; };
      o.series = [
        { name: 'Costo actualizado', type: 'line', data: pts.map(function (x) { return x.costo_mill; }), lineStyle: { width: 2, color: p.ctx },
          itemStyle: { color: p.ctx, borderColor: p.card, borderWidth: 2 }, symbolSize: 8, symbol: 'circle', markLine: marks(p), label: endLbl('Costo') },
        { name: 'Saldo por ejecutar', type: 'line', data: pts.map(function (x) { return x.saldo_mill; }), lineStyle: { width: 2, color: p.focus },
          itemStyle: { color: p.focus, borderColor: p.card, borderWidth: 2 }, symbolSize: 8, symbol: 'diamond', label: endLbl('Saldo') }
      ];
      return o;
    });
    tv('tvHist', [{ t: 'Corte', k: 'corte' }, { t: 'Documento', k: 'informe' }, { t: 'Obras', num: 1, f: function (r) { return nf0.format(r.obras); } },
      { t: 'Costo (S/ M)', num: 1, f: function (r) { return nf0.format(r.costo_mill); } },
      { t: 'Saldo (S/ M)', num: 1, f: function (r) { return r.saldo_mill == null ? '—' : nf0.format(r.saldo_mill); } },
      { t: 'Pág. PDF', num: 1, k: 'pagina' }, { t: 'Nota', k: 'notas' }], h.puntos);
    // fuentes enlazadas (fuera de la tabla genérica, con safeUrl)
    var el = $('histFuentes');
    if (el) el.innerHTML = h.puntos.map(function (x) {
      return '<li>' + esc(x.corte) + ' — <a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener">' + esc(x.informe) + '</a> (<a href="' +
        esc(safeUrl(x.pdf)) + '" target="_blank" rel="noopener">PDF</a>, p. ' + esc(x.pagina) + ')</li>'; }).join('');
    var first = pts[0], last = pts[pts.length - 1], peak = pts.reduce(function (a, b) { return b.obras > a.obras ? b : a; });
    var k = $('histTxt');
    if (k) k.innerHTML = 'Entre ' + esc(first.corte.slice(0, 7)) + ' y ' + esc(last.corte.slice(0, 7)) + ' el número de obras paralizadas osciló entre ' +
      nf0.format(Math.min.apply(null, pts.map(function (x) { return x.obras; }))) + ' y ' + nf0.format(peak.obras) + ' (pico en ' + esc(peak.corte.slice(0, 7)) +
      '). El conteo no sube de forma sostenida; el <b>monto</b> sí crece: el costo actualizado pasó de S/ ' + nf0.format(first.costo_mill) + ' M a S/ ' + nf0.format(last.costo_mill) + ' M, en parte por los cambios de definición (ver quiebres).';
  }

  function territorio(inf) {
    var t = T(inf, 3), filas = sinTotal(t), modo = 'n';
    var key = { n: ['n', 'obras'], costo: ['costo_act', 'S/ M costo actualizado'], saldo: ['saldo_inv', 'S/ M saldo por ejecutar'] };
    var sorted = function () { return filas.slice().sort(function (a, b) { return b[key[modo][0]] - a[key[modo][0]]; }); };
    var it = mk('chDep', function (p) {
      var s = sorted(), k = key[modo][0];
      var o = base(p); o.grid.right = 56;
      o.tooltip.formatter = function (ps) { var f = s[ps[0].dataIndex];
        return '<b>' + esc(f.fila) + '</b><br>' + nf0.format(f.n) + ' obras (' + P1(f.pct_n) + ')<br>Costo act.: S/ ' + Mill(f.costo_act) + ' M (' + P1(f.pct_costo) +
          ')<br>Saldo: S/ ' + Mill(f.saldo_inv) + ' M (' + P1(f.pct_saldo) + ')'; };
      o.yAxis = Object.assign({ type: 'category', data: s.map(function (f) { return f.fila; }), inverse: true }, axisCommon(p), { axisLabel: { color: p.ink2, fontSize: 11 } });
      o.xAxis = Object.assign({ type: 'value' }, axisCommon(p), { axisLabel: { color: p.muted, fontSize: 11, formatter: function (v) { return modo === 'n' ? v : nf0.format(v / 1e6); } } });
      o.series = [{ type: 'bar', barMaxWidth: 14, data: s.map(function (f) { return { value: f[k], itemStyle: { color: f.fila === 'Lima' && modo !== 'n' ? p.focus : p.one, borderRadius: [0, 4, 4, 0] } }; }),
        label: { show: true, position: 'right', fontSize: 10, color: p.ink2, formatter: function (x) { return modo === 'n' ? nf0.format(x.value) : nf0.format(x.value / 1e6); } } }];
      return o;
    });
    document.querySelectorAll('#segDep button').forEach(function (b) {
      b.addEventListener('click', function () {
        modo = b.dataset.k;
        document.querySelectorAll('#segDep button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        $('depUnit').textContent = key[modo][1];
        if (it) it.c.setOption(it.f(pal()), true);
      });
    });
    tv('tvDep', [{ t: 'Departamento', k: 'fila' }, { t: 'Obras', num: 1, k: 'n' }, { t: '% obras', num: 1, f: function (r) { return P1(r.pct_n); } },
      { t: 'Costo act. (S/ M)', num: 1, f: function (r) { return Mill(r.costo_act); } }, { t: 'Saldo (S/ M)', num: 1, f: function (r) { return Mill(r.saldo_inv); } }], t.filas);
  }

  function nivel(inf) { var t = T(inf, 4); shareBars('chNivel', sinTotal(t), { extra: function (f) { return '<br>Saldo: S/ ' + Mill(f.saldo_inv) + ' M (' + P1(f.pct_saldo) + ')'; } }); tv('tvNivel', shareCols, t.filas); }
  function modalidad(inf) {
    var t = T(inf, 6), tot = t.filas[t.filas.length - 1].costo_act;
    var filas = sinTotal(t).map(function (f) { return Object.assign({}, f, { pct_costo: f.costo_act / tot }); });
    shareBars('chModal', filas); tv('tvModal', shareCols, filas);
  }
  function rango(inf) { var t = T(inf, 7); shareBars('chRango', sinTotal(t)); tv('tvRango', shareCols, t.filas); }
  function causal(inf) { var t = T(inf, 9); shareBars('chCausal', sinTotal(t), { extra: function (f) { return '<br>Saldo: S/ ' + Mill(f.saldo_inv) + ' M'; } }); tv('tvCausal', shareCols, t.filas); }

  function avance(inf) {
    var t = T(inf, 8), filas = sinTotal(t).slice().reverse(); // 0-10 … 90-100
    mk('chAvance', function (p) {
      var o = base(p);
      o.tooltip.formatter = function (ps) { var f = filas[ps[0].dataIndex];
        return '<b>Avance ' + esc(f.fila) + '</b><br>' + nf0.format(f.n) + ' obras (' + P1(f.pct_n) + ')<br>Costo act.: S/ ' + Mill(f.costo_act) + ' M<br>Saldo: S/ ' + Mill(f.saldo_inv) + ' M'; };
      o.xAxis = Object.assign({ type: 'category', data: filas.map(function (f) { return f.fila.replace(' - ', '–'); }) }, axisCommon(p), { splitLine: { show: false }, axisLabel: { color: p.muted, fontSize: 10, interval: 0, rotate: narrow() ? 45 : 0 } });
      o.yAxis = Object.assign({ type: 'value' }, axisCommon(p));
      o.series = [{ type: 'bar', barMaxWidth: 34, data: filas.map(function (f) { var hi = /^(80|90)/.test(f.fila);
        return { value: f.n, itemStyle: { color: hi ? p.focus : p.ctx, borderRadius: [4, 4, 0, 0] } }; }),
        label: { show: true, position: 'top', fontSize: 10, color: p.ink2 } }];
      return o;
    });
    tv('tvAvance', [{ t: 'Avance físico', k: 'fila' }, { t: 'Obras', num: 1, k: 'n' }, { t: '% obras', num: 1, f: function (r) { return P1(r.pct_n); } },
      { t: 'Costo act. (S/ M)', num: 1, f: function (r) { return Mill(r.costo_act); } }, { t: 'Saldo (S/ M)', num: 1, f: function (r) { return Mill(r.saldo_inv); } }], t.filas);
  }

  function evento(inf) {
    var t = T(inf, 10);
    tv('tvEvento', [{ t: 'Evento', k: 'fila' }, { t: 'G. Nacional', num: 1, k: 'gn_n' }, { t: 'G. Regional', num: 1, k: 'gr_n' }, { t: 'G. Local', num: 1, k: 'gl_n' },
      { t: 'Total obras', num: 1, k: 'n' }, { t: 'Costo act. (S/ M)', num: 1, f: function (r) { return Mill(r.costo_act); } }], t.filas);
  }

  function pim(inf, con) {
    var t13 = T(inf, 13), filas = sinTotal(t13).slice().sort(function (a, b) { return b.sin_pim_pct - a.sin_pim_pct; });
    mk('chPim', function (p) {
      var o = base(p); o.grid.right = 48;
      o.tooltip.formatter = function (ps) { var f = filas[ps[0].dataIndex];
        return '<b>' + esc(f.fila) + '</b><br>' + nf0.format(f.sin_pim_n) + ' de ' + nf0.format(f.n) + ' obras sin PIM 2026 (' + P1(f.sin_pim_pct) + ')'; };
      o.yAxis = Object.assign({ type: 'category', data: filas.map(function (f) { return f.fila; }), inverse: true }, axisCommon(p), { axisLabel: { color: p.ink2, fontSize: 11 } });
      o.xAxis = Object.assign({ type: 'value', max: 100 }, axisCommon(p), { axisLabel: { color: p.muted, fontSize: 11, formatter: '{value} %' } });
      o.series = [{ type: 'bar', barMaxWidth: 12, data: filas.map(function (f) { return { value: +(f.sin_pim_pct * 100).toFixed(2), itemStyle: { color: p.one, borderRadius: [0, 4, 4, 0] } }; }),
        markLine: { symbol: 'none', silent: true, lineStyle: { color: p.muted, type: 'dashed' }, label: { color: p.muted, fontSize: 10, formatter: 'Nacional 65.9 %' }, data: [{ xAxis: 65.91 }] },
        label: { show: true, position: 'right', fontSize: 10, color: p.ink2, formatter: function (x) { return nf1.format(x.value) + '%'; } } }];
      return o;
    });
    tv('tvPim', [{ t: 'Departamento', k: 'fila' }, { t: 'Con PIM', num: 1, k: 'con_pim_n' }, { t: 'Sin PIM', num: 1, k: 'sin_pim_n' },
      { t: '% sin PIM', num: 1, f: function (r) { return P1(r.sin_pim_pct); } }, { t: 'Total', num: 1, k: 'n' }], t13.filas);
    var q = con && con.calidad_datos && con.calidad_datos.pim2026;
    if (q && $('pimNota')) $('pimNota').textContent = 'Al recalcular desde el Anexo 01, el PIM 2026 suma S/ ' + nf2.format(q.suma_anexo01 / 1e6) +
      ' millones, S/ ' + nf2.format(-q.diferencia / 1e6) + ' millones menos que la Tabla 12; el número de obras con PIM (763) sí coincide. ' + q.obras_tiene_pim_SI_con_monto_vacio_o_cero +
      ' obras marcadas "con PIM" tienen el monto vacío o en cero en el anexo.';
  }

  function control(inf) {
    var t = T(inf, 15), filas = sinTotal(t);
    var niv = [['gl', 'Gobierno Local'], ['gn', 'Gobierno Nacional'], ['gr', 'Gobierno Regional']];
    mk('chControl', function (p) {
      var o = base(p); o.grid.right = 48;
      var tot = t.filas[t.filas.length - 1];
      o.tooltip.formatter = function (ps) { var n = niv[ps[0].dataIndex];
        return '<b>' + n[1] + '</b><br>' + filas.map(function (f) { return esc(f.fila) + ': ' + nf0.format(f[n[0] + '_n']); }).join('<br>') + '<br><b>Total: ' + nf0.format(tot[n[0] + '_n']) + '</b>'; };
      o.yAxis = Object.assign({ type: 'category', data: niv.map(function (n) { return n[1]; }), inverse: true }, axisCommon(p), { axisLabel: { color: p.ink2, fontSize: 11 } });
      o.xAxis = Object.assign({ type: 'value' }, axisCommon(p));
      o.series = [{ type: 'bar', barMaxWidth: 18, data: niv.map(function (n) { return { value: tot[n[0] + '_n'], itemStyle: { color: p.one, borderRadius: [0, 4, 4, 0] } }; }),
        label: { show: true, position: 'right', fontSize: 11, color: p.ink2, formatter: function (x) { return nf0.format(x.value); } } }];
      return o;
    });
    tv('tvControl', [{ t: 'Tipo de servicio', k: 'fila' }, { t: 'G. Nacional', num: 1, k: 'gn_n' }, { t: 'G. Local', num: 1, k: 'gl_n' }, { t: 'G. Regional', num: 1, k: 'gr_n' },
      { t: 'Total', num: 1, k: 'n' }, { t: '%', num: 1, f: function (r) { return P1(r.pct_n); } }], t.filas);
  }

  function conclusiones(inf) {
    var el = $('concl'); if (!el) return;
    el.innerHTML = inf.conclusiones.map(function (c) {
      return '<li><blockquote class="cita" style="border:0;padding:0;background:none;font-size:1rem">«' + esc(c.texto) + '»</blockquote><span class="pg">Informe N° 003-2026-CG/SESNC, p. ' + esc(c.pagina) + '</span></li>';
    }).join('');
  }

  // ---------------------------------------------------------------- metodologia.html
  function initMetodologia() {
    getJSON('data/informe_conciliacion.json').then(function (c) {
      var r = c.resumen;
      $('conRes').textContent = nf0.format(r.celdas_ok) + ' de ' + nf0.format(r.celdas) + ' celdas coinciden (' + r.tablas_ok + ' de ' + r.tablas + ' tablas completas).';
      var h = '<table class="data"><thead><tr><th>Tabla</th><th>Tema</th><th class="num">Pág.</th><th class="num">Celdas</th><th>Estado</th></tr></thead><tbody>';
      c.tablas.forEach(function (t) {
        h += '<tr class="' + (t.ok ? 'row-ok' : 'row-bad') + '"><td>' + esc(t.num) + '</td><td>' + esc(t.titulo) + '</td><td class="num">' + esc(t.pagina) +
          '</td><td class="num">' + esc(t.celdas_ok) + '/' + esc(t.celdas) + '</td><td>' + (t.ok ? '<span class="badge ok">✓ coincide</span>' : '<span class="badge bad">✗ difiere</span>') + '</td></tr>';
        if (!t.ok) t.filas.forEach(function (f) { f.celdas.forEach(function (x) { if (!x.ok) {
          h += '<tr class="row-bad"><td></td><td colspan="4"><b>' + esc(f.fila) + '</b> · ' + esc(x.col) + ': informe ' + esc(nf2.format(x.informe)) + ' — recalculado ' + esc(nf2.format(x.calculado)) +
            ' — diferencia ' + esc(nf2.format(x.diferencia)) + '</td></tr>'; } }); });
      });
      $('conTabla').innerHTML = h + '</tbody></table>';
      var a = '<table class="data"><thead><tr><th>Afirmación del texto</th><th class="num">Pág.</th><th>Estado</th></tr></thead><tbody>';
      c.afirmaciones_texto.forEach(function (x) {
        a += '<tr class="' + (x.ok ? 'row-ok' : 'row-bad') + '"><td>' + esc(x.afirmacion) + '</td><td class="num">' + esc(x.pagina) + '</td><td>' +
          (x.ok ? '<span class="badge ok">✓</span>' : '<span class="badge bad">✗</span>') + '</td></tr>';
      });
      $('conTexto').innerHTML = a + '</tbody></table>';
      var iv = c.inventario_mef.conteos, ivEl = $('invConteos');
      if (ivEl) ivEl.innerHTML = tableHTML([{ t: 'Prueba', k: 'k' }, { t: 'Obras', num: 1, k: 'v' }], Object.keys(iv).map(function (k) { return { k: k.replace(/_/g, ' '), v: nf0.format(iv[k]) }; }));
    }).catch(function (e) { var el = $('conRes'); if (el) el.textContent = 'No se pudo cargar la conciliación: ' + e.message; });
  }

  var page = document.body.getAttribute('data-page');
  var start = function () { if (page === 'informe') initInforme(); else if (page === 'metodologia') initMetodologia(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
