/* costo.html — costo de oportunidad (estimación propia). Datos: data/costo.json (etl/costo_oportunidad.py) */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { try { var x = new URL(String(u), location.href); return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : ''; } catch (e) { return ''; } }
  var $ = function (id) { return document.getElementById(id); };
  var nf0 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  function M(v) { return 'S/ ' + nf0.format(v / 1e6) + ' M'; }
  function MM(v) { return v >= 1e9 ? 'S/ ' + nf1.format(v / 1e9) + ' mil M' : M(v); }
  function mil(v) { return nf0.format(v / 1e6); }
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function title(s) { return String(s || '').toLowerCase().replace(/(^|[\s(\/-])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); }); }

  var D, charts = {}, state = { r: 8, tol: 0, extra: 0, base: 'obra', enc: 0 }, casiShown = 25;

  fetch('data/costo.json').then(function (r) { return r.json(); }).then(function (d) { D = d; init(); })
    .catch(function () { $('kpiNote').textContent = 'No se pudo cargar data/costo.json.'; });

  function init() {
    var T = D.totales, E = D.escenarios;
    var fill = { k_fin: MM(T.k_obra), k_inv: MM(T.k_fin), flujo_central: MM(E.central.flujo_anual), co_central: MM(E.central.costo) };
    document.querySelectorAll('[data-k]').forEach(function (el) { el.textContent = fill[el.getAttribute('data-k')] || '—'; });
    $('kpiNote').textContent = 'Rango del acumulado: ' + MM(E.bajo.costo) + ' (bajo) a ' + MM(E.alto.costo) + ' (alto). ' +
      'Para comparar: todo el presupuesto 2026 (PIM) asignado a estas obras suma S/ 3,535 M (Contraloría, Tabla 12). Retraso típico (mediana) respecto del fin previsto: ' +
      nf1.format(T.t_mediana) + ' años.';
    renderScen(); renderAjuste(); renderSens(); renderGroups(); renderCasi(); renderServ(); renderLimits(); bindCalc(); calc();
    document.addEventListener('themechange', function () { setTimeout(function () { calc(); drawTipo(); }, 30); });
    window.addEventListener('resize', function () { Object.keys(charts).forEach(function (k) { charts[k].resize(); }); });
  }

  function renderScen() {
    var E = D.escenarios, names = { bajo: 'Bajo', central: 'Central', alto: 'Alto' };
    $('scen').innerHTML = ['bajo', 'central', 'alto'].map(function (k) {
      var s = E[k];
      return '<div class="card ' + (k === 'central' ? 'central' : '') + '"><div class="tag">' + names[k] + ' · tasa ' + nf1.format(s.r * 100) + ' %</div>' +
        '<div class="v">' + esc(MM(s.costo)) + '</div><div class="sub">acumulado al 30/09/2026 · ' + esc(MM(s.flujo_anual)) + ' por cada año más</div>' +
        '<div class="d">' + esc(s.desc) + '</div></div>';
    }).join('');
    var R = D.robustez;
    $('robust').textContent = 'Robustez: ' + R.n_mega + ' megaobras (más de S/ 1,000 M de costo actualizado) concentran ' + MM(R.k_mega) +
      ' del capital atribuible (ya acotado). Sin ellas, el escenario central queda en ' + MM(R.central_sin_mega) + ': el resultado no depende de unos pocos proyectos grandes.';
  }

  function renderAjuste() {
    var T = D.totales, F = D.ref_inversion_completa, L = F.linea2, E = D.escenarios;
    $('ajuste').innerHTML = '<p><b>Por qué no usamos el monto completo de cada inversión.</b> El costo actualizado y el saldo del anexo son de la <b>inversión completa</b> (CUI), no del pedazo que está paralizado. ' +
      'El caso extremo es la <b>Línea 2 del Metro de Lima</b> (Infobras 514406): su inversión registra ' + esc(MM(L.k_fin)) + ' devengados, pero lo paralizado es la reubicación de unas instalaciones, con un expediente de ' + esc(M(L.costo_et)) +
      '. Lo que está detenido es ese componente, no toda la inversión de la línea. Contarlo entero sumaba por sí solo ' + esc(MM(L.co_inv)) + ' al costo acumulado.</p>' +
      '<p>Por eso el escenario central <b>acota el capital al componente paralizado</b> en ' + nf0.format(T.n_parcial) + ' obras donde el costo de expediente es menor al ' + nf0.format(T.ratio_parcial * 100) +
      ' % del costo de la inversión y la descripción de la obra no coincide con la de la inversión (tramos, componentes, otra cosa): su capital pasa de ' + esc(MM(T.k_fin_parcial)) + ' a ' + esc(MM(T.k_obra_parcial)) + '. ' +
      'Otras ' + nf0.format(T.n_dudoso) + ' obras tienen la misma proporción pero la misma descripción (' + esc(MM(T.k_fin_dudoso)) + '); no sabemos si lo paralizado es todo o una parte, así que solo el escenario bajo las acota.</p>' +
      '<p class="note">Efecto: con la inversión completa el costo acumulado era ' + esc(MM(F.costo)) + ' y el costo por año ' + esc(MM(F.flujo_anual)) +
      '. Con el capital acotado: ' + esc(MM(E.central.costo)) + ' y ' + esc(MM(E.central.flujo_anual)) + ' por año. Lima es el departamento que más cambia (ver tabla).</p>';
    var P = D.parciales.slice(0, 10);
    $('tParc').innerHTML = '<thead><tr><th>Obra paralizada / inversión</th><th class="num">Devengado inversión</th><th class="num">Atribuible a la obra</th></tr></thead><tbody>' +
      P.map(function (x) {
        return '<tr><td><span class="o">' + esc(x.obra) + '</span><span class="m">Inversión: ' + esc(x.inversion) + ' · ' + esc(x.dep) + ' · Infobras ' + esc(x.infobras) + '</span></td>' +
          '<td class="num">' + esc(M(x.k_fin)) + '</td><td class="num">' + esc(M(x.k_obra)) + '</td></tr>';
      }).join('') + '</tbody>';
    var G = D.grupos.dep.slice().sort(function (a, b) { return (b.co_inv - b.co_central) - (a.co_inv - a.co_central); }).slice(0, 6);
    table('tAjDep', G, [{ h: 'Departamento', f: function (r) { return r.g; } },
      { h: 'Inversión completa S/ M', num: 1, f: function (r) { return mil(r.co_inv); } },
      { h: 'Acotado (central) S/ M', num: 1, f: function (r) { return mil(r.co_central); } }]);
  }

  function renderSens() {
    var S = D.sensibilidad;
    var h = '<thead><tr><th>Tasa</th>' + S.tols.map(function (t) { return '<th class="num">+' + t + (t === 1 ? ' año' : ' años') + '</th>'; }).join('') + '</tr></thead><tbody>';
    S.rates.forEach(function (r, i) {
      h += '<tr><th>' + nf1.format(r * 100) + ' %</th>' + S.m[i].map(function (v, j) {
        var cls = (r === 0.08 && j === 0) ? 'hl' : ((r === 0.045 && j === 1) ? 'lo' : '');
        return '<td class="num ' + cls + '">' + mil(v) + '</td>';
      }).join('') + '</tr>';
    });
    $('sens').innerHTML = h + '</tbody>';
  }

  function table(id, rows, cols) {
    $(id).innerHTML = '<thead><tr>' + cols.map(function (c) { return '<th class="' + (c.num ? 'num' : '') + '">' + esc(c.h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td class="' + (c.num ? 'num' : '') + '">' + esc(c.f(r)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
  }

  var gcols = [
    { h: 'Grupo', f: function (r) { return title(r.g); } },
    { h: 'Obras', num: 1, f: function (r) { return nf0.format(r.n); } },
    { h: 'Ejecutado atribuible S/ M', num: 1, f: function (r) { return mil(r.k_obra); } },
    { h: 'Oportunidad central S/ M', num: 1, f: function (r) { return mil(r.co_central); } },
    { h: 'Retraso mediano (años)', num: 1, f: function (r) { return r.t_mediana == null ? '—' : nf1.format(r.t_mediana); } }
  ];
  function renderGroups() {
    table('tTipo', D.grupos.tipo, gcols);
    table('tMod', D.grupos.modalidad, [{ h: 'Modalidad', f: function (r) { return r.g; } }].concat(gcols.slice(1)));
    table('tNiv', D.grupos.nivel, [{ h: 'Nivel', f: function (r) { return title(r.g); } }].concat(gcols.slice(1)));
    drawTipo();
  }

  function barChart(id, labels, vals, color, fmtTip) {
    if (!window.echarts) return;
    var el = $(id); if (!el) return;
    if (charts[id]) charts[id].dispose();
    var c = echarts.init(el, null, { renderer: 'svg' }); charts[id] = c;
    var ink = css('--ink-2'), muted = css('--muted'), line = css('--line');
    c.setOption({
      animation: false,
      grid: { left: 8, right: 56, top: 6, bottom: 6, containLabel: true },
      tooltip: { trigger: 'item', confine: true, backgroundColor: css('--card'), borderColor: line, textStyle: { color: css('--ink') }, formatter: function (p) { return esc(p.name) + '<br><b>' + esc(fmtTip(p.value, p.dataIndex)) + '</b>'; } },
      xAxis: { type: 'value', axisLabel: { color: muted, formatter: function (v) { return nf0.format(v / 1e6); } }, splitLine: { lineStyle: { color: line, type: 'dashed' } } },
      yAxis: { type: 'category', inverse: true, data: labels, axisLabel: { color: ink, fontSize: 11, width: 120, overflow: 'truncate' }, axisLine: { lineStyle: { color: line } }, axisTick: { show: false } },
      series: [{ type: 'bar', data: vals, barMaxWidth: 16, itemStyle: { color: color, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: muted, fontSize: 10, formatter: function (p) { return nf0.format(p.value / 1e6); } } }]
    });
  }

  function drawTipo() {
    var g = D.grupos.tipo.filter(function (r) { return r.co_central > 0; });
    barChart('chTipo', g.map(function (r) { return title(r.g); }), g.map(function (r) { return r.co_central; }), css('--steel'),
      function (v, i) { return M(v) + ' · ' + g[i].n + ' obras'; });
  }

  function bindCalc() {
    [['rRate', 'r'], ['rTol', 'tol'], ['rExtra', 'extra'], ['rEnc', 'enc']].forEach(function (p) {
      $(p[0]).addEventListener('input', function (e) { state[p[1]] = parseFloat(e.target.value); calc(); });
    });
    $('segBase').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      state.base = b.getAttribute('data-b');
      this.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      calc();
    });
  }

  function calc() {
    var r = state.r / 100, rows = D.calc.rows, deps = D.calc.deps, byDep = deps.map(function () { return 0; });
    var tot = 0, K = 0;
    rows.forEach(function (x) {
      var k = state.base === 'obra' ? x[0] : state.base === 'min' ? x[1] : state.base === 'max' ? x[2] : x[3];
      var t = Math.max(0, x[4] - state.tol) + state.extra;
      var v = (k && t > 0) ? k * (Math.pow(1 + r, t) - 1) : 0;
      tot += v; K += k; byDep[x[5]] += v;
    });
    var enc = D.totales.saldo * state.enc / 100;
    $('oRate').textContent = nf1.format(state.r) + ' %';
    $('oTol').textContent = nf1.format(state.tol) + ' años';
    $('oExtra').textContent = '+' + state.extra + (state.extra === 1 ? ' año' : ' años');
    $('oEnc').textContent = state.enc + ' %';
    $('cBig').textContent = MM(tot);
    $('cFlow').textContent = MM(K * r);
    $('cK').textContent = MM(K);
    $('cEnc').textContent = MM(enc);
    $('cTot').textContent = MM(tot + enc);
    var pim = 3534762642;
    $('cEq').textContent = 'Equivale a ' + nf1.format(tot / pim) + ' veces todo el PIM 2026 asignado a estas obras (S/ 3,535 M). ' +
      (state.extra ? 'Incluye ' + state.extra + ' año(s) proyectado(s) desde el corte. ' : '') +
      'Se calcula sobre ' + nf0.format(rows.length) + ' obras con año de inicio y plazo declarados.';
    var order = deps.map(function (d, i) { return i; }).sort(function (a, b) { return byDep[b] - byDep[a]; });
    barChart('chDep', order.map(function (i) { return deps[i]; }), order.map(function (i) { return byDep[i]; }), css('--alert'), function (v) { return M(v); });
    table('tDep', order.map(function (i) { return { g: deps[i], v: byDep[i] }; }), [{ h: 'Departamento', f: function (x) { return x.g; } }, { h: 'S/ millones', num: 1, f: function (x) { return mil(x.v); } }]);
  }

  function renderCasi() {
    var C = D.casi.totales;
    $('casiLead').innerHTML = 'Hay <b>' + nf0.format(C.n) + ' obras</b> paralizadas con avance físico de 90 % o más. Ya se ejecutaron en ellas <b>' + esc(MM(C.k_fin)) +
      '</b> (capital atribuible). El saldo que el Banco de Inversiones registra para terminarlas es <b>' + esc(MM(C.saldo)) + '</b>.' +
      ' <span class="note">Son ' + nf0.format(C.n) + ' de las 260 obras con avance ≥ 90 % de la portada: las otras 9 comparten CUI con otra fila y el anexo deja su costo y saldo vacíos (el monto está en esa otra fila). ' +
      'El saldo usado (' + esc(MM(C.saldo)) + ') es menor que el saldo de inversión sumado (' + esc(MM(C.saldo_inv_completo)) + ') porque en ' + C.n_parcial +
      ' obras que son solo un componente de una inversión mayor se toma el saldo de la obra, no el de toda la inversión.</span>';
    $('lever').innerHTML =
      '<div class="card ok"><div class="v">' + esc(MM(C.saldo)) + '</div><div class="note">saldo registrado para terminarlas</div></div>' +
      '<div class="card al"><div class="v">' + esc(MM(C.k_fin)) + '</div><div class="note">inversión ya ejecutada que se pondría en uso</div></div>' +
      '<div class="card"><div class="v">' + esc(MM(C.flujo_anual_tsd)) + '</div><div class="note">costo de oportunidad por cada año que sigan detenidas (8 %) <span class="est">estimación</span></div></div>' +
      '<div class="card"><div class="v">' + esc(MM(C.falta_fis)) + '</div><div class="note">lo que falta según avance físico (10 % o menos × costo): cota inferior <span class="est">estimación</span></div></div>';
    $('casiNote').innerHTML = '<b>Con ' + esc(MM(C.saldo)) + ' se pondrían en servicio ' + esc(MM(C.k_fin)) + ' ya invertidos</b>: cada sol de saldo pondría en uso ' + nf1.format(C.k_fin / C.saldo) +
      ' soles ya ejecutados. Ojo: el saldo registrado puede incluir liquidaciones, adicionales y otros componentes, por eso es mucho mayor que lo que falta físicamente (' + esc(MM(C.falta_fis)) +
      '). El costo real de terminarlas estaría entre ambos, más el posible encarecimiento por deterioro. Solo ' + nf0.format(C.con_pim) + ' de ' + nf0.format(C.n) +
      ' tienen presupuesto 2026 (' + esc(MM(C.pim)) + '). ' + (C.n_sin_cui ? nf0.format(C.n_sin_cui) + ' no tienen CUI ni costo actualizado en el anexo y figuran con saldo 0.' : '');
    var L = D.casi.lista, dsel = $('fDep'), tsel = $('fTipo');
    uniq(L.map(function (x) { return x.dep; })).forEach(function (v) { dsel.insertAdjacentHTML('beforeend', '<option>' + esc(v) + '</option>'); });
    uniq(L.map(function (x) { return x.tipo; })).forEach(function (v) { tsel.insertAdjacentHTML('beforeend', '<option value="' + esc(v) + '">' + esc(title(v)) + '</option>'); });
    [dsel, tsel, $('fSort')].forEach(function (el) { el.addEventListener('change', function () { casiShown = 25; drawCasi(); }); });
    $('btnMore').addEventListener('click', function () { casiShown += 50; drawCasi(); });
    drawCasi();
  }
  function uniq(a) { return Array.from(new Set(a)).filter(Boolean).sort(function (x, y) { return x.localeCompare(y, 'es'); }); }

  function drawCasi() {
    var d = $('fDep').value, t = $('fTipo').value, s = $('fSort').value;
    var L = D.casi.lista.filter(function (x) { return (!d || x.dep === d) && (!t || x.tipo === t); });
    L = L.slice().sort(function (a, b) {
      if (s === 'palanca') return (b.palanca || -1) - (a.palanca || -1);
      if (s === 'saldo_asc') return (a.saldo_c || 0) - (b.saldo_c || 0) || b.k_lib - a.k_lib;
      if (s === 't') return (b.t || 0) - (a.t || 0);
      return b.k_lib - a.k_lib;
    });
    var shown = L.slice(0, casiShown);
    $('tCasi').innerHTML = '<thead><tr><th>#</th><th>Obra</th><th class="num">Avance</th><th class="num">Ejecutado</th><th class="num">Saldo</th><th class="num hide-s">S/ en uso por S/ 1</th><th class="num hide-s">Retraso</th></tr></thead><tbody>' +
      shown.map(function (x, i) { x = Object.assign({}, x, { k_fin: x.k_lib, saldo: x.saldo_c });
        var u = safeUrl(x.inf_sit);
        return '<tr><td>' + (i + 1) + '</td><td><span class="o">' + esc(x.obra) + '</span><span class="m">' + esc(title(x.dist) + ', ' + x.dep + ' · ' + x.modalidad + ' · ' + title(x.nivel)) +
          (x.tiene_pim === 'SI' ? ' · con PIM 2026' : ' · sin PIM 2026') + (x.sin_cui ? ' · sin CUI' : '') + (x.parcial ? ' · componente de una inversión mayor' : '') +
          (u ? ' · <a href="' + esc(u) + '" rel="noopener" target="_blank">informe situacional</a>' : '') + '</span></td>' +
          '<td class="num">' + nf1.format(x.avance) + ' %<div class="bar-mini"><i style="width:' + Math.min(100, x.avance) + '%"></i></div></td>' +
          '<td class="num">' + esc(M(x.k_fin)) + '</td><td class="num">' + esc(M(x.saldo)) + '</td>' +
          '<td class="num hide-s">' + (x.palanca ? nf1.format(x.palanca) : '—') + '</td>' +
          '<td class="num hide-s">' + (x.t == null ? '—' : nf1.format(x.t) + ' a') + '</td></tr>';
      }).join('') + '</tbody>';
    $('casiCount').textContent = 'Mostrando ' + shown.length + ' de ' + L.length;
    $('btnMore').style.display = shown.length < L.length ? '' : 'none';
  }

  function renderServ() {
    table('tServ', D.servicios, [
      { h: 'Servicio (tipo nivel 2)', f: function (r) { return r.g; } },
      { h: 'Obras', num: 1, f: function (r) { return nf0.format(r.n); } },
      { h: '≥ 90 %', num: 1, f: function (r) { return nf0.format(r.n90); } },
      { h: 'Ejecutado (atribuible)', num: 1, f: function (r) { return mil(r.k_obra); } },
      { h: 'Saldo inversión', num: 1, f: function (r) { return mil(r.saldo); } }
    ]);
  }

  function renderLimits() {
    var T = D.totales, ex = T.excluidas || {};
    var li = [
      'El anexo no trae fecha de paralización: no medimos “años paralizada”, sino años desde el fin del plazo previsto (año de inicio + plazo), un supuesto. Obras con ampliaciones legales o paralizadas temprano pueden quedar sobre o subestimadas.',
      'Costo actualizado y saldo son de la inversión completa (CUI). Acotamos al componente paralizado con una regla (costo de expediente < 30 % del costo de la inversión y descripción distinta); la regla puede fallar en casos puntuales. Las 8 inversiones de más de S/ 1,000 M se revisaron una a una.',
      'Se excluyen del cálculo temporal ' + nf0.format(ex.sin_anio_o_plazo || 0) + ' obras sin año de inicio o plazo declarado, y ' + nf0.format(ex.sin_costo_o_saldo || 0) + ' sin costo actualizado o saldo.',
      nf0.format(T.obras_devengado_cero) + ' obras figuran con devengado cero (saldo igual al costo), aunque muchas tienen avance físico; ' + nf0.format(T.obras_sin_cui_costo0) +
        ' de ellas no tienen CUI. El escenario alto las recoge con avance físico × costo de expediente. Un registro (terminal terrestre de Jesús, Huánuco) tiene costo actualizado de S/ 1,346 M con devengado casi nulo: no se usa ese costo.',
      'El retraso ponderado por monto (' + nf1.format(T.t_ponderada) + ' años) es menor que la mediana por obra (' + nf1.format(T.t_mediana) + '): las obras grandes son más recientes.',
      'Montos en soles corrientes, sin deflactar; se aplica una tasa real. El sesgo es conservador (subestima) para obras antiguas.',
      'No se incluye el encarecimiento por reactivar (deterioro, reprecios, nuevos expedientes) en los escenarios: no encontramos un dato oficial agregado verificable. La calculadora permite simularlo.',
      'No hay beneficiarios en el anexo; no se traducen a personas.'
    ];
    $('limits').innerHTML = li.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
  }
})();
