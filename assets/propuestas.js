/* propuestas.html — gráficos y embudo. Dueño: agente "propuestas". Datos: data/propuestas.json */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { try { var x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; } }
  window.esc = window.esc || esc; window.safeUrl = window.safeUrl || safeUrl;

  var fmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
  var fmt0 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });

  // Etiquetas cortas para causales (el texto completo va en el tooltip y la tabla)
  var SHORT = {
    'FALTA DE RECURSOS FINANCIEROS Y LIQUIDEZ': 'Falta de recursos',
    'INCUMPLIMIENTO DE CONTRATO': 'Incumplimiento de contrato',
    'OTROS': 'Otros',
    'DISCREPANCIAS, CONTROVERSIAS Y ARBITRAJE': 'Controversias y arbitraje',
    'DEFICIENCIAS EN EL EXPEDIENTE TÉCNICO': 'Expediente técnico deficiente',
    'ABANDONO DE OBRA': 'Abandono de obra',
    'INCUMPLIMIENTO DEL PAGO DE VALORIZACIONES U OTROS': 'Impago de valorizaciones',
    'CONFLICTOS SOCIALES': 'Conflictos sociales',
    'EVENTOS CLIMÁTICOS': 'Eventos climáticos',
    'DESABASTECIMIENTO SOSTENIDO DE MATERIALES': 'Desabastecimiento',
    'DISPONIBILIDAD DE TERRENO': 'Terreno',
    'FALTA DE PERMISOS, LICENCIAS Y AUTORIZACIONES': 'Permisos y licencias',
    'INTERFERENCIAS': 'Interferencias',
    'OTRAS SITUACIONES IMPREVISIBLES POSTERIORES AL PERFECCIONAMIENTO DEL CONTRATO': 'Otras imprevisibles',
    'FALTA DE PERSONAL CLAVE': 'Falta de personal clave'
  };
  function short(k) { return SHORT[k] || k; }

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function theme() {
    return { a: css('--pv-a'), b: css('--pv-b'), ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'), line: css('--line'), card: css('--card') };
  }

  var charts = [], DATA = null;

  function tooltipBase(t) {
    return { backgroundColor: t.card, borderColor: t.line, textStyle: { color: t.ink, fontSize: 12 }, confine: true };
  }

  function drawCausal(t) {
    var el = document.getElementById('chCausal'); if (!el || !window.echarts) return;
    var rows = DATA.causales.slice().reverse(); // mayor arriba
    var c = echarts.init(el); charts.push(c);
    var narrow = el.clientWidth < 520;
    c.setOption({
      animation: false,
      grid: { left: narrow ? 128 : 190, right: 46, top: 8, bottom: 26 },
      tooltip: Object.assign(tooltipBase(t), {
        trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,.08)' } },
        formatter: function (ps) {
          var r = rows[ps[0].dataIndex];
          return '<b>' + esc(r.k) + '</b><br>' + fmt0.format(r.n) + ' obras (' + fmt.format(r.pct_n) + ' %)<br>' +
            fmt.format(r.pct_costo) + ' % del costo · saldo S/ ' + fmt0.format(r.saldo_m) + ' M<br>Avance promedio: ' + fmt.format(r.avance_prom) + ' %';
        }
      }),
      xAxis: { type: 'value', axisLabel: { color: t.muted, formatter: '{value} %' }, splitLine: { lineStyle: { color: t.line, type: 'dashed' } } },
      yAxis: { type: 'category', data: rows.map(function (r) { return short(r.k); }), axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } },
        axisLabel: { color: t.ink2, fontSize: narrow ? 11 : 12, width: narrow ? 120 : 180, overflow: 'truncate' } },
      series: [
        { name: '% obras', type: 'bar', data: rows.map(function (r) { return r.pct_n; }), barWidth: 7, barGap: '40%',
          itemStyle: { color: t.a, borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', color: t.ink2, fontSize: 10, formatter: function (p) { return p.value >= 3 ? fmt.format(p.value) : ''; } } },
        { name: '% costo', type: 'bar', data: rows.map(function (r) { return r.pct_costo; }), barWidth: 7,
          itemStyle: { color: t.b, borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', color: t.ink2, fontSize: 10, formatter: function (p) { return p.value >= 3 ? fmt.format(p.value) : ''; } } }
      ]
    });
  }

  function drawMod(id, mod, t) {
    var el = document.getElementById(id); if (!el || !window.echarts) return;
    var obj = DATA.causal_x_modalidad[mod] || {};
    var all = Object.keys(obj).map(function (k) { return { k: k, n: obj[k] }; }).sort(function (a, b) { return b.n - a.n; });
    var top = all.slice(0, 7), rest = all.slice(7).reduce(function (s, x) { return s + x.n; }, 0);
    if (rest) top.push({ k: 'Resto de causales', n: rest });
    var rows = top.reverse();
    var total = all.reduce(function (s, x) { return s + x.n; }, 0);
    var c = echarts.init(el); charts.push(c);
    c.setOption({
      animation: false,
      grid: { left: 150, right: 54, top: 4, bottom: 22 },
      tooltip: Object.assign(tooltipBase(t), { trigger: 'item', formatter: function (p) {
        var r = rows[p.dataIndex];
        return '<b>' + esc(r.k) + '</b><br>' + fmt0.format(r.n) + ' obras (' + fmt.format(100 * r.n / total) + ' % de ' + esc(mod.toLowerCase()) + ')';
      } }),
      xAxis: { type: 'value', axisLabel: { color: t.muted }, splitLine: { lineStyle: { color: t.line, type: 'dashed' } } },
      yAxis: { type: 'category', data: rows.map(function (r) { return short(r.k); }), axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } },
        axisLabel: { color: t.ink2, fontSize: 11, width: 142, overflow: 'truncate' } },
      series: [{ type: 'bar', data: rows.map(function (r) { return r.n; }), barWidth: 12, itemStyle: { color: t.a, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: t.ink2, fontSize: 11, formatter: function (p) { return fmt0.format(p.value); } } }]
    });
  }

  function fillTable() {
    var tb = document.querySelector('#tbCausal tbody'); if (!tb) return;
    tb.innerHTML = DATA.causales.map(function (r) {
      return '<tr><td>' + esc(r.k) + '</td><td class="num">' + fmt0.format(r.n) + '</td><td class="num">' + fmt.format(r.pct_n) +
        '</td><td class="num">' + fmt.format(r.pct_costo) + '</td><td class="num">' + fmt0.format(r.saldo_m) + '</td><td class="num">' + fmt.format(r.avance_prom) + ' %</td></tr>';
    }).join('');
  }

  function fillFunnel() {
    var el = document.getElementById('funnel'); if (!el) return;
    var L = DATA.ley31589, N = DATA.total.n;
    var steps = [
      ['Obras paralizadas (informe CGR)', N],
      ['Registradas en el inventario del Banco de Inversiones', L.en_inventario],
      ['Con informe de estado situacional', L.con_informe_situacional],
      ['Priorizadas para reactivar', L.priorizadas]
    ];
    el.innerHTML = steps.map(function (s) {
      var pct = 100 * s[1] / N;
      return '<div class="row"><div class="lab">' + esc(s[0]) + '</div><div class="bar"><div class="fill" style="width:' + pct.toFixed(2) +
        '%"></div><span class="val">' + fmt0.format(s[1]) + (s[1] === N ? '' : ' · ' + fmt.format(pct) + ' %') + '</span></div></div>';
    }).join('');
    var e = document.getElementById('elegN'); if (e) e.textContent = fmt0.format(L.elegibles_por_avance_estimado);
  }

  function fillModKpis() {
    var el = document.getElementById('modKpis'); if (!el) return;
    var by = {}; DATA.modalidad.forEach(function (m) { by[m.k] = m; });
    var ad = by['Administración directa'], ct = by['Contrata'];
    var k = [
      [fmt0.format(ad.n) + ' / ' + fmt0.format(ct.n), 'obras paralizadas: administración directa / contrata'],
      ['S/ ' + ad.mediana_costo_m.toFixed(2) + ' M / S/ ' + ct.mediana_costo_m.toFixed(2) + ' M', 'costo mediano por obra con monto registrado (AD / contrata)'],
      [fmt.format(ad.pct_costo) + ' % / ' + fmt.format(ct.pct_costo) + ' %', 'del costo actualizado (AD / contrata); contrata = ' + fmt.format(DATA.sin_linea2.pct_costo_contrata) + ' % sin la Línea 2'],
      [fmt.format(ad.avance_prom) + ' % / ' + fmt.format(ct.avance_prom) + ' %', 'avance físico promedio al corte']
    ];
    el.innerHTML = k.map(function (x) { return '<div class="card kpi"><div class="v" style="font-size:1.35rem">' + esc(x[0]) + '</div><div class="l">' + esc(x[1]) + '</div></div>'; }).join('');
  }

  function drawAll() {
    charts.forEach(function (c) { c.dispose(); }); charts = [];
    var t = theme();
    drawCausal(t); drawMod('chModAD', 'Administración directa', t); drawMod('chModCT', 'Contrata', t);
  }

  // Tema (compartido): alterna y persiste en localStorage 'op_theme'
  var btn = document.getElementById('themeBtn');
  if (btn) btn.addEventListener('click', function () {
    var root = document.documentElement;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('op_theme', next); } catch (e) {}
    if (DATA) drawAll();
  });

  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (DATA) drawAll(); }, 200); });

  fetch('data/propuestas.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    DATA = d; fillTable(); fillFunnel(); fillModKpis(); drawAll();
  }).catch(function (e) {
    ['chCausal', 'chModAD', 'chModCT'].forEach(function (id) { var el = document.getElementById(id); if (el) el.innerHTML = '<p class="note">No se pudieron cargar los datos (' + esc(e.message) + ').</p>'; });
  });
})();
