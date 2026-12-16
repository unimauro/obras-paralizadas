/* El Niño y las obras paralizadas — datos: data/nino.json (etl/build_nino.py) */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (s) { return document.querySelector(s); };
  var nf0 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
  var M = function (v) { return nf0.format(Math.round((v || 0) / 1e6)); };
  var cap = function (s) { s = String(s || '').toLowerCase(); return s.replace(/(^|[\s(\-/])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); }); };
  var css = function (v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); };
  var GRUPO = { rcc: 'Reconstrucción', proteccion: 'Protección', climaticos: 'Clima' };
  var D, GEO, charts = {};
  var P = function () { return { ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'), line: css('--line'), card: css('--card'), alert: css('--alert'), steel: css('--steel'), tape: css('--tape'), ok: css('--ok') }; };
  var mk = function (id) {
    var el = document.getElementById(id); if (!el || !window.echarts) return null;
    if (charts[id]) charts[id].dispose();
    charts[id] = echarts.init(el, null, { renderer: 'svg' }); return charts[id];
  };
  var base = function (p) {
    return { animation: false, textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: p.ink2 },
      tooltip: { confine: true, backgroundColor: p.card, borderColor: p.line, textStyle: { color: p.ink, fontSize: 12 } } };
  };

  function barsH(id, rows, color, opts) {
    var p = P(), ch = mk(id); if (!ch) return;
    opts = opts || {};
    var src = rows.slice(0, opts.top || 10).reverse();
    var lbl = function (s) { s = cap(s); return s.length > 30 ? s.slice(0, 28) + '…' : s; };
    ch.setOption(Object.assign(base(p), {
      grid: { left: 6, right: 92, top: 6, bottom: 6, containLabel: true },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.muted } },
      yAxis: { type: 'category', data: src.map(function (r) { return lbl(r.k); }), axisLabel: { color: p.ink2, fontSize: 11 }, axisTick: { show: false }, axisLine: { show: false } },
      tooltip: Object.assign(base(p).tooltip, { formatter: function (x) { var r = src[x.dataIndex]; return '<b>' + esc(cap(r.k)) + '</b><br>' + nf0.format(r.n) + ' obras<br>Expediente: S/ ' + M(r.costo_et) + ' M'; } }),
      series: [{ type: 'bar', barMaxWidth: 18, data: src.map(function (r) { return r.n; }), itemStyle: { color: color, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: p.ink2, fontSize: 11, formatter: function (x) { var r = src[x.dataIndex]; return r.n + ' · S/ ' + M(r.costo_et) + ' M'; } } }]
    }));
  }

  function kpis() {
    var t = D.total, g = D.grupos, gg = D.g2g, cn = D.costa_norte.resumen;
    $('#k-total').textContent = nf0.format(t.n);
    var K = [
      [nf0.format(g.rcc.n), 'obras de la <b>Reconstrucción con Cambios</b> (post Niño Costero 2017) siguen paralizadas; S/ ' + M(g.rcc.costo_et) + ' M en expedientes.', 'alert'],
      [gg.g2g_proteccion + ' de ' + gg.g2g_total_anexo, 'obras <b>Gobierno a Gobierno</b> paralizadas son de protección contra inundaciones (la otra es un colegio); ' + gg.avance_90 + ' con avance de 90 % o más.', 'alert'],
      [nf0.format(g.proteccion.n), 'obras de <b>defensa ribereña, drenaje pluvial o protección</b> contra inundaciones detenidas en todo el país.', ''],
      [nf0.format(cn.n), 'obras paralizadas en total en la <b>costa norte</b> (Tumbes a Áncash): S/ ' + M(cn.costo_et) + ' M en expedientes.', '']
    ];
    $('#kpis').innerHTML = K.map(function (k) { return '<div class="kpi ' + k[2] + '"><div class="v">' + esc(k[0]) + '</div><div class="l">' + k[1] + '</div></div>'; }).join('');
    var r = D.rcc, top = r.por_causal[0];
    $('#rcc-lead').innerHTML = 'Son <b>' + nf0.format(g.rcc.n) + '</b> obras con un costo de expediente de <b>S/ ' + M(g.rcc.costo_et) + ' millones</b>. La causa principal es <b>' + esc(cap(top.k).toLowerCase()) + '</b> (' + top.n + ' obras). ' +
      nf0.format(g.rcc.avance_90) + ' tienen 90 % o más de avance y solo <b>' + g.rcc.priorizadas + '</b> está en la lista priorizada de reactivación del MEF; ' + g.rcc.con_pim + ' tienen presupuesto 2026.';
    $('#g2g-lead').innerHTML = 'Suman <b>S/ ' + M(gg.costo_et) + ' millones</b> en expedientes (costo de inversión oficial: S/ ' + M(gg.costo_act) + ' M). <b>' + gg.avance_90 + '</b> de las 12 están al 90 % o más de avance y aun así figuran paralizadas. ' + gg.g2g_proteccion + ' son defensas contra inundaciones y huaicos en ríos y quebradas de la costa (Huaura, Cañete, Chicama, Lacramarca y otras); la restante es la recuperación de un colegio en Áncash.';
    $('#prot-lead').innerHTML = '<b>' + nf0.format(g.proteccion.n) + '</b> obras de prevención (S/ ' + M(g.proteccion.costo_et) + ' M en expedientes), en la costa y también en la sierra y la selva. Solo ' + g.proteccion.con_pim + ' tienen presupuesto 2026 y ' + g.proteccion.priorizadas + ' está priorizada.';
    $('#clima-lead').innerHTML = 'Las entidades reportan <b>' + nf0.format(g.climaticos.n) + '</b> obras detenidas por <b>eventos climáticos</b> (lluvias, huaicos, crecidas), con S/ ' + M(g.climaticos.costo_et) + ' M en expedientes.';
    $('#costa-lead').innerHTML = 'En los cinco departamentos de la costa norte hay <b>' + nf0.format(cn.n) + '</b> obras paralizadas (S/ ' + M(cn.costo_et) + ' M en expedientes), ' + cn.avance_90 + ' de ellas con 90 % o más de avance. Agua, saneamiento, riego y carreteras son los servicios que más sufren cuando llegan las lluvias.';
  }

  function chartsRcc() {
    var p = P(), r = D.rcc;
    barsH('chRccDep', r.por_dep, p.alert);
    barsH('chRccCausal', r.por_causal, p.steel, { top: 8 });
    var ch = mk('chRccAnio');
    if (ch) ch.setOption(Object.assign(base(p), {
      grid: { left: 6, right: 10, top: 20, bottom: 6, containLabel: true },
      xAxis: { type: 'category', data: r.por_anio_inicio.map(function (a) { return a[0]; }), axisLabel: { color: p.muted } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.muted } },
      tooltip: Object.assign(base(p).tooltip, { trigger: 'axis' }),
      series: [{ type: 'bar', name: 'Obras', barMaxWidth: 34, data: r.por_anio_inicio.map(function (a) { return a[1]; }), itemStyle: { color: p.tape, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', color: p.ink2 } }]
    }));
    var ch2 = mk('chRccAvance');
    var bins = ['0–10', '10–20', '20–30', '30–40', '40–50', '50–60', '60–70', '70–80', '80–90', '90–100'];
    if (ch2) ch2.setOption(Object.assign(base(p), {
      grid: { left: 6, right: 10, top: 20, bottom: 6, containLabel: true },
      xAxis: { type: 'category', data: bins, name: '% de avance', nameLocation: 'middle', nameGap: 26, axisLabel: { color: p.muted, fontSize: 10 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: p.line } }, axisLabel: { color: p.muted } },
      tooltip: Object.assign(base(p).tooltip, { trigger: 'axis' }),
      series: [{ type: 'bar', name: 'Obras', data: r.avance_hist.map(function (v, i) { return { value: v, itemStyle: { color: i >= 9 ? p.ok : p.steel } }; }), label: { show: true, position: 'top', color: p.ink2 } }]
    }));
    var ent = {}; D.obras.forEach(function (o) { if (o.grupos.indexOf('rcc') < 0) return; var e = ent[o.entidad] || (ent[o.entidad] = { k: o.entidad, n: 0, costo_et: 0, _s: {} }); e.n++; var key = o.cui + '|' + o.costo_et; if (!e._s[key]) { e._s[key] = 1; e.costo_et += o.costo_et; } });
    barsH('chRccEnt', Object.keys(ent).map(function (k) { return ent[k]; }).sort(function (a, b) { return b.n - a.n; }), p.steel, { top: 8 });
  }

  function tablaG2g() {
    var rows = D.obras.filter(function (o) { return o.modalidad === 'Gobierno a Gobierno'; }).sort(function (a, b) { return (b.avance || 0) - (a.avance || 0); });
    $('#tG2g tbody').innerHTML = rows.map(function (o) {
      var av = o.avance || 0;
      return '<tr><td><a href="explorador.html?ficha=' + encodeURIComponent(o.n) + '">' + esc(cap(o.obra).slice(0, 140)) + (o.obra.length > 140 ? '…' : '') + '</a></td><td>' + esc(cap(o.dep)) + '</td>' +
        '<td><div class="bar"><span style="width:' + Math.min(100, av) + '%"></span></div><small>' + nf1.format(av) + ' %</small></td>' +
        '<td class="num">' + nf1.format(o.costo_et / 1e6) + '</td><td><small>' + esc(cap(o.causal)) + '</small></td></tr>';
    }).join('');
  }

  var mapaModo = 'todas';
  function mapa() {
    var p = P(); if (!GEO || !window.echarts) return;
    if (!echarts.getMap('peru')) echarts.registerMap('peru', GEO);
    var rs = D.obras.filter(function (o) { return mapaModo === 'todas' || o.grupos.indexOf(mapaModo) >= 0; });
    var agg = {}; rs.forEach(function (o) { var a = agg[o.dep] || (agg[o.dep] = { n: 0, et: 0, s: {} }); a.n++; var k = o.cui + '|' + o.costo_et; if (!a.s[k]) { a.s[k] = 1; a.et += o.costo_et; } });
    var data = Object.keys(agg).map(function (k) { return { name: k, value: agg[k].n, et: agg[k].et }; });
    var max = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    var ch = mk('chMapa'); if (!ch) return;
    ch.setOption(Object.assign(base(p), {
      visualMap: { min: 0, max: max, left: 0, bottom: 0, calculable: false, text: ['más obras', '0'], textStyle: { color: p.ink2, fontSize: 11 }, inRange: { color: [p.line, p.tape, p.alert] }, itemHeight: 90 },
      tooltip: Object.assign(base(p).tooltip, { formatter: function (x) { var d = x.data; return '<b>' + esc(cap(x.name)) + '</b><br>' + (d ? nf0.format(d.value) + ' obras<br>Expediente: S/ ' + M(d.et) + ' M' : 'Sin obras en este grupo'); } }),
      series: [{ type: 'map', map: 'peru', roam: false, layoutCenter: ['55%', '50%'], layoutSize: '98%', itemStyle: { borderColor: p.card, borderWidth: 1, areaColor: p.line }, emphasis: { label: { show: true, color: p.ink }, itemStyle: { areaColor: p.steel } }, select: { disabled: true }, data: data }]
    }));
    ch.off('click'); ch.on('click', function (x) { if (x.name) { $('#fDep').value = x.name; pag = 0; lista(); document.getElementById('lista').scrollIntoView({ behavior: 'smooth' }); } });
    $('#tMapa tbody').innerHTML = data.sort(function (a, b) { return b.value - a.value; }).map(function (d) { return '<tr><td>' + esc(cap(d.name)) + '</td><td class="num">' + d.value + '</td><td class="num">' + M(d.et) + '</td></tr>'; }).join('');
  }

  function otros() {
    var p = P();
    barsH('chProtDep', D.proteccion.por_dep, p.steel);
    barsH('chProtCausal', D.proteccion.por_causal, p.tape, { top: 8 });
    barsH('chClimaDep', D.climaticos.por_dep, p.alert);
    barsH('chClimaTipo', D.climaticos.por_tipo, p.steel, { top: 8 });
    barsH('chCosta', D.costa_norte.por_tipo2, p.alert, { top: 12 });
  }

  var pag = 0, POR = 20;
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  function lista() {
    var q = norm($('#q').value), g = $('#fGrupo').value, dep = $('#fDep').value;
    var rs = D.obras.filter(function (o) {
      if (g && o.grupos.indexOf(g) < 0) return false;
      if (dep && o.dep !== dep) return false;
      if (q && norm([o.obra, o.entidad, o.dep, o.prov, o.dist].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
    var pages = Math.max(1, Math.ceil(rs.length / POR)); if (pag >= pages) pag = pages - 1;
    $('#cuenta').textContent = nf0.format(rs.length) + ' obras' + (dep ? ' en ' + cap(dep) : '');
    $('#lista-out').innerHTML = rs.slice(pag * POR, pag * POR + POR).map(function (o) {
      var av = o.avance || 0;
      return '<article class="item"><div class="tags">' + o.grupos.map(function (x) { return '<span class="pill g-' + x + '">' + GRUPO[x] + '</span>'; }).join('') + '<span class="pill">' + esc(o.modalidad) + '</span></div>' +
        '<h3><a href="explorador.html?ficha=' + encodeURIComponent(o.n) + '">' + esc(cap(o.obra)) + '</a></h3>' +
        '<p class="note">' + esc(cap(o.dist)) + ', ' + esc(cap(o.prov)) + ' (' + esc(cap(o.dep)) + ') · ' + esc(cap(o.entidad)) + '</p>' +
        '<div class="row"><div class="bar"><span style="width:' + Math.min(100, av) + '%"></span></div><small>' + nf1.format(av) + ' % de avance</small>' +
        '<small>Expediente: S/ ' + nf1.format(o.costo_et / 1e6) + ' M</small><small>' + esc(cap(o.causal)) + '</small></div></article>';
    }).join('') || '<p>No hay obras con esos filtros.</p>';
    $('#pager').innerHTML = pages > 1 ? '<button type="button" data-d="-1"' + (pag === 0 ? ' disabled' : '') + '>‹ Anterior</button><span>Página ' + (pag + 1) + ' de ' + pages + '</span><button type="button" data-d="1"' + (pag >= pages - 1 ? ' disabled' : '') + '>Siguiente ›</button>' : '';
  }

  function dibujar() { kpis(); chartsRcc(); tablaG2g(); mapa(); otros(); }

  Promise.all([
    fetch('data/nino.json').then(function (r) { return r.json(); }),
    fetch('assets/geo/peru_departamentos.geojson').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (res) {
    D = res[0]; GEO = res[1];
    var deps = {}; D.obras.forEach(function (o) { deps[o.dep] = 1; });
    $('#fDep').innerHTML += Object.keys(deps).sort().map(function (d) { return '<option value="' + esc(d) + '">' + esc(cap(d)) + '</option>'; }).join('');
    ['#q', '#fGrupo', '#fDep'].forEach(function (s) { $(s).addEventListener('input', function () { pag = 0; lista(); }); });
    $('#pager').addEventListener('click', function (e) { var b = e.target.closest('button[data-d]'); if (!b) return; pag += +b.getAttribute('data-d'); lista(); document.getElementById('lista').scrollIntoView({ behavior: 'smooth' }); });
    document.querySelectorAll('#segMapa button').forEach(function (b) {
      b.addEventListener('click', function () { mapaModo = b.getAttribute('data-v'); document.querySelectorAll('#segMapa button').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); }); mapa(); });
    });
    dibujar(); lista();
    document.addEventListener('themechange', function () { setTimeout(dibujar, 30); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { Object.keys(charts).forEach(function (k) { charts[k].resize(); }); }, 150); });
  }).catch(function (e) { $('#kpis').textContent = 'No se pudieron cargar los datos.'; console.error(e); });
})();
