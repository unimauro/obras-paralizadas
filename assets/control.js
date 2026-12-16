/* control.html — servicios de control sobre obras paralizadas. Datos: data/control_resumen.json (etl/control_build.py) */
(function () {
  'use strict';
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return v == null ? '' : String(v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function safeUrl(u) {
    if (!u) return '';
    try {
      var x = new URL(String(u), location.href);
      if (x.protocol !== 'http:' && x.protocol !== 'https:') return '';
      if (x.hostname === 'apps8.contraloria.gob.pe') x.protocol = 'https:'; // el http redirige 301 a https
      return x.href;
    } catch (e) { return ''; }
  }
  function ext(u, label) {
    var s = safeUrl(u); if (!s) return '';
    return '<a href="' + esc(s) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
  }
  var nf0 = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function n0(v) { return v == null ? '—' : nf0.format(v); }
  function n1(v) { return v == null ? '—' : nf1.format(v); }
  function pct(a, b) { return n1(100 * a / b) + ' %'; }
  function cap(s) { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function short(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function costoCell(m, et) {
    var big = et && m && m / et > 10;
    return 'S/ ' + n1(m) + ' M' + (big ? ' <span class="pill" title="El costo actualizado es de la inversión completa (CUI); la obra cuesta S/ ' + esc(n1(et)) + ' M según su expediente">inversión ≫ obra</span>' : '') +
      (et != null ? '<br>obra (exp. técnico): S/ ' + n1(et) + ' M' : '');
  }
  function $(id) { return document.getElementById(id); }

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function theme() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      ink: css('--ink'), ink2: css('--ink-2'), muted: css('--muted'), line: css('--line'), card: css('--card'),
      sim: dark ? '#8fbfdf' : css('--steel'), post: css('--alert'), prev: css('--s3'),
      no: dark ? '#5a5247' : '#cfc4b0', ok: css('--steel'), alt: css('--s3'), dark: dark
    };
  }
  var TIPO_COLOR = function (t, T) { return t === 'Control Posterior' ? T.post : t === 'Control Previo' ? T.prev : T.sim; };

  var charts = [], D = null, MEDIDA = 'act';
  function mk(id, optFn) {
    var el = $(id); if (!el || !window.echarts) return;
    var c = echarts.getInstanceByDom(el) || echarts.init(el, null, { renderer: 'svg' });
    c.setOption(optFn(theme()), true);
    if (charts.indexOf(c) < 0) charts.push(c);
  }
  function base(T) {
    return {
      textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: T.ink2 },
      tooltip: { trigger: 'item', backgroundColor: T.card, borderColor: T.line, textStyle: { color: T.ink, fontSize: 12 }, confine: true },
      animationDuration: 400
    };
  }
  function axisX(T, extra) { return Object.assign({ axisLine: { lineStyle: { color: T.line } }, axisTick: { show: false }, axisLabel: { color: T.muted, fontSize: 11 }, splitLine: { show: false } }, extra || {}); }
  function axisV(T, extra) { return Object.assign({ axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: T.muted, fontSize: 11 }, splitLine: { lineStyle: { color: T.line, type: 'dashed' } } }, extra || {}); }
  var BAR = { borderRadius: [0, 4, 4, 0] }, BARV = { borderRadius: [4, 4, 0, 0] };

  /* ---------------- texto ---------------- */
  function kpis(d) {
    var c = d.cobertura, p = d.posterior;
    var items = [
      { v: n1(c.pct_obras) + '<small>%</small>', l: 'de las obras paralizadas tuvo al menos un servicio de control', s: n0(c.obras_con_control) + ' de ' + n0(c.obras) + ' obras' },
      { v: n1(c.pct_costo) + '<small>%</small>', l: 'del costo actualizado está en obras con control', s: 'S/ ' + n0(c.costo_con_control_M) + ' M de S/ ' + n0(c.costo_total_M) + ' M. Sin la Línea 2: ' + n1(c.sin_l2_pct_costo) + ' %. Por costo de obra (exp. técnico): ' + n1(c.pct_costo_et) + ' %' },
      { v: n0(c.obras_sin_control), l: 'obras sin ningún servicio de control registrado', s: 'S/ ' + n0(c.costo_sin_control_M) + ' M de costo; ' + n0(c.sin_control_mas_100M) + ' superan S/ 100 M (' + n0(c.sin_control_et_mas_100M) + ' por costo de expediente)', a: 1 },
      { v: n0(c.informes_unicos), l: 'informes de control concluidos sobre estas obras', s: n0(c.filas_anexo02) + ' vínculos informe–obra (2015–2026)' },
      { v: n0(p.informes_scehpi + p.informes_ac), l: 'informes posteriores que pueden identificar presuntas responsabilidades', s: 'en ' + n0(p.obras_con_posterior_resp) + ' obras (' + p.informes_ac + ' auditorías de cumplimiento, ' + p.informes_scehpi + ' SCEHPI)', a: 1 }
    ];
    $('kpis').innerHTML = items.map(function (k) {
      return '<div class="card kpi' + (k.a ? ' alert' : '') + '"><div class="v">' + k.v + '</div><div class="l">' + esc(k.l) + '</div><div class="sub">' + esc(k.s) + '</div></div>';
    }).join('');
  }

  function textos(d) {
    var c = d.cobertura, r = d.por_rango;
    var peq = r.slice(0, 2).reduce(function (a, x) { return [a[0] + x.obras, a[1] + x.con_control]; }, [0, 0]);
    var gra = r.slice(4).reduce(function (a, x) { return [a[0] + x.obras, a[1] + x.con_control]; }, [0, 0]);
    $('cob-lead').innerHTML = 'Entre las obras de hasta S/ 3 millones, solo ' + pct(peq[1], peq[0]) + ' registra control (' + n0(peq[1]) + ' de ' + n0(peq[0]) +
      '). Entre las de más de S/ 100 millones, ' + pct(gra[1], gra[0]) + ' (' + n0(gra[1]) + ' de ' + n0(gra[0]) + '). Por eso, aunque solo ' + n1(c.pct_obras) +
      ' % de las obras tuvo control, esas obras suman el ' + n1(c.pct_costo) + ' % del costo y el ' + n1(c.pct_saldo) + ' % del saldo por ejecutar. Aun así, ' +
      n0(c.sin_control_mas_10M) + ' obras de más de S/ 10 millones no registran ningún servicio. Y si no contamos las orientaciones de oficio (alertas puntuales a la entidad), solo ' + n0(c.sin_orientacion_obras) + ' obras (' + n1(c.sin_orientacion_pct) + ' %) tuvieron algún otro tipo de servicio de control.';
    $('l2-note').innerHTML = '<b>Ojo con los montos.</b> El costo que publica la Contraloría es el de la inversión completa (CUI), no el del tramo paralizado. El caso extremo es la Línea 2 del Metro (Infobras ' + esc(c.l2.infobras) +
      '): figura con S/ ' + n0(c.l2.costo_act_M) + ' M (un cuarto del total) por una obra paralizada —la reubicación de un complejo canino de la PNP— cuyo expediente cuesta S/ ' + n1(c.l2.costo_et_M) + ' M, y que sí tiene control. ' +
      'Sin esa fila, el costo en obras con control baja del ' + n1(c.pct_costo) + ' % al ' + n1(c.sin_l2_pct_costo) + ' % (S/ ' + n0(c.sin_l2_costo_con_control_M) + ' M de S/ ' + n0(c.sin_l2_costo_total_M) + ' M) y el saldo del ' + n1(c.pct_saldo) + ' % al ' + n1(c.sin_l2_pct_saldo) +
      ' %. Medido por el costo de cada obra según su expediente técnico (total S/ ' + n0(c.et_total_M) + ' M), la cobertura es ' + n1(c.pct_costo_et) + ' %; las obras sin control suman S/ ' + n0(c.et_sin_control_M) + ' M, y ' + n0(c.sin_control_et_mas_10M) + ' superan S/ 10 M (' + n0(c.sin_control_et_mas_100M) +
      ' más de S/ 100 M). Detalle en <a href="metodologia.html">Metodología</a>.';
    var L = d.ley31358, a = L.mayor_10M, b = L.mayor_10M_inicio_2022;
    $('ley31358').innerHTML = '<b>Control concurrente y la Ley 31358.</b> Esa ley amplió el control concurrente a inversiones de más de S/ 10 millones<sup class="fn"><a href="#ref4">4</a></sup>. De las ' +
      n0(a.obras) + ' obras paralizadas con costo actualizado mayor a S/ 10 millones, ' + n0(a.con_concurrente) + ' (' + pct(a.con_concurrente, a.obras) + ') registran al menos un informe de control concurrente y ' +
      n0(a.con_cualquier_control) + ' algún tipo de control. Entre las iniciadas desde 2022: ' + n0(b.con_concurrente) + ' de ' + n0(b.obras) + ' (' + pct(b.con_concurrente, b.obras) + '). Si se usa el costo de obra del expediente, ' + n0(L.mayor_10M_et.con_concurrente) + ' de ' + n0(L.mayor_10M_et.obras) + ' (' + pct(L.mayor_10M_et.con_concurrente, L.mayor_10M_et.obras) + ').' +
      ' <span class="note">Cautela: la obligación depende de la fecha y del marco normativo de cada inversión, y el umbral se aplica al monto de inversión, no al costo actualizado; esto no prueba incumplimiento.</span>';

    var tc = {}; d.tipo_control.forEach(function (x) { tc[x.tipo] = x.informes; });
    var tot = c.informes_unicos, ta = {}; d.tipo_accion.forEach(function (x) { ta[x.tipo_accion] = x; });
    $('tipos-lead').innerHTML = 'De los ' + n0(tot) + ' informes, ' + n0(tc['Control Simultáneo']) + ' (' + pct(tc['Control Simultáneo'], tot) + ') fueron de control simultáneo, ' +
      n0(tc['Control Posterior']) + ' de control posterior y ' + n0(tc['Control Previo']) + ' de control previo; las mismas cifras de la Tabla 14 del informe<sup class="fn"><a href="#ref1">1</a></sup>. Solo el control concurrente suma ' +
      n0(ta['CONTROL CONCURRENTE'].informes) + ' informes (muchos son hitos sucesivos de una misma obra) y las orientaciones de oficio ' + n0(ta['ORIENTACIÓN DE OFICIO'].informes) + '.';

    var ds = d.desfase, pc = d.primer_control, mp = d.menciona_paralizacion;
    var post = d.por_anio.filter(function (x) { return x.anio >= 2021; }).reduce(function (s, x) { return s + x.informes; }, 0);
    var y24 = d.por_anio.filter(function (x) { return x.anio === 2024; })[0];
    $('crono-lead').innerHTML = 'El ' + pct(post, c.informes_unicos) + ' de los informes se emitió desde 2021, con pico en 2024 (' + n0(y24 && y24.informes) + '), coincidiendo con la expansión del control concurrente. ' +
      'La mediana entre el año de inicio de una obra y cada informe es de ' + n1(ds.mediana) + ' año, pero ' + n0(ds.despues_4_mas) + ' servicios (' + pct(ds.despues_4_mas, ds.filas_con_anio) + ') llegaron cuatro años o más después de iniciada la obra. ' +
      'De las ' + n0(pc.obras) + ' obras con control y año de inicio, ' + n0(pc.ultimo_control_antes_2022) + ' no tienen ningún informe desde 2022.';
    $('crono-paraliz').textContent = n0(mp.informes) + ' informes mencionan expresamente la paralización en su título o materia, y la modalidad específica "Control preventivo a obras públicas paralizadas", creada en 2025, suma ' + n0(mp.control_preventivo_paralizadas_informes) + ' informes sobre ' + n0(mp.control_preventivo_paralizadas_obras) + ' obras (' + pct(mp.control_preventivo_paralizadas_obras, c.obras) + ' del total).';

    var po = {}; d.por_organo.forEach(function (x) { po[x.organo] = x.informes; });
    var den = d.top_auditores.filter(function (x) { return /DENUNCIAS/.test(x.organo); })[0];
    $('org-lead').innerHTML = 'Los OCI —oficinas de control dentro de cada entidad— emitieron ' + n0(po['OCI de la entidad']) + ' informes (' + pct(po['OCI de la entidad'], c.informes_unicos) + '); la Contraloría desde su sede y sus gerencias regionales, ' +
      n0(po['Contraloría (sede/gerencias)']) + '. ' + (den ? 'El órgano con más informes es la Subgerencia de Gestión de Denuncias de la Contraloría (' + n0(den.informes) + ', casi todos orientaciones de oficio), lo que <i>sugiere</i> —como hipótesis que el Anexo 02 no permite confirmar, porque no registra el origen de cada servicio— que una parte importante del control pudo activarse a partir de denuncias. ' : '') +
      'El control posterior lo hicieron sobre todo los OCI (' + n0(d.organo_x_tipo['OCI de la entidad']['Control Posterior']) + ' de ' + n0(tc['Control Posterior']) + ').';

    var mm = d.muestra_meta, p = d.posterior;
    $('resp-lead').innerHTML = 'El Anexo 02 no dice si un informe encontró responsabilidades: solo da el tipo de servicio y un enlace a su ficha. Los ' + n0(p.informes_ac + p.informes_scehpi) +
      ' informes de auditoría de cumplimiento y SCEHPI cubren ' + n0(p.obras_con_posterior_resp) + ' obras (S/ ' + n0(p.costo_obras_con_posterior_resp_M) + ' M de costo actualizado). Leímos ' + mm.n +
      ' fichas resumen de las obras más caras. En los ' + mm.posterior + ' informes posteriores, la Contraloría identificó presuntas responsabilidades en todos (' + n0(mm.funcionarios_comprendidos_total) +
      ' funcionarios y servidores comprendidos en total) y en ' + mm.con_procuraduria + ' recomendó a una procuraduría pública iniciar acciones civiles o penales. Lo más repetido: pagos o adelantos que no correspondían, expedientes técnicos deficientes y obras licitadas sin terreno disponible.';
    $('muestra-metodo').innerHTML = [
      '<b>15 informes posteriores</b> (auditoría de cumplimiento o SCEHPI) con ficha disponible, de las obras con mayor costo actualizado; uno por obra.',
      '<b>5 SCEHPI adicionales</b>, mismo criterio, porque en el primer grupo predominaban las auditorías de cumplimiento.',
      '<b>10 informes de control concurrente</b> (el más reciente por obra) de las obras más caras, para ver qué riesgos se alertaron durante la ejecución.',
      'Descarga automatizada el 16/12/2026 con pausas entre peticiones (' + mm.descargados_ok + '/' + mm.n + ' fichas leídas). El resumen de cada hallazgo y su clasificación en temas son nuestros.',
      'No es una muestra aleatoria: describe las obras grandes, no el universo.'
    ].map(function (s) { return '<li>' + s + '</li>'; }).join('');

    var pm = {}; d.por_modalidad.forEach(function (x) { pm[x.modalidad] = x; });
    var ct = pm['Contrata'], ad = pm['Administración directa'], mt = d.modalidad_x_tipo;
    $('mod-lead').innerHTML = 'Las obras por contrata tienen más control: ' + n1(ct.pct) + ' % registra al menos un servicio, frente a ' + n1(ad.pct) + ' % de las de administración directa, y reciben ' + n1(ct.serv_por_obra) +
      ' servicios por obra frente a ' + n1(ad.serv_por_obra) + '. Pero gran parte de la diferencia es tamaño: la obra mediana por contrata cuesta S/ ' + n1(ct.costo_mediano_M) + ' M y la de administración directa S/ ' + n1(ad.costo_mediano_M) +
      ' M. Comparando obras del mismo rango, la brecha persiste en las pequeñas y medianas (sobre todo entre S/ 3 y 10 M) y desaparece en las de S/ 10–100 M. Control posterior: ' + n0(mt['Contrata']['Posterior']) + ' obras por contrata y ' + n0(mt['Administración directa']['Posterior']) + ' por administración directa. Por monto: sin la Línea 2, el ' + n1(ct.pct_costo_con_control_sin_l2) + ' % del costo de las obras por contrata tiene control, frente al ' + n1(ad.pct_costo_con_control_sin_l2) + ' % en administración directa; por costo de expediente, ' + n1(ct.pct_costo_et_con_control) + ' % frente a ' + n1(ad.pct_costo_et_con_control) + ' %. Si el tamaño se mide por el costo del expediente, el patrón es el mismo: brecha en las obras pequeñas y medianas, y ninguna (incluso a favor de la administración directa) entre S/ 10 y 100 M.';
    tablaMod(d);
  }
  function tablaMod(d) {
    $('tb-mod').querySelector('tbody').innerHTML = d.por_modalidad.map(function (x) {
      return '<tr><td>' + esc(x.modalidad) + '</td><td class="num">' + n0(x.obras) + '</td><td class="num">' + n1(x.pct) + ' %</td><td class="num">' + n1(x.serv_por_obra) + '</td><td class="num">' + n1(MEDIDA === 'et' ? x.costo_et_mediano_M : x.costo_mediano_M) + '</td><td class="num">' + (MEDIDA === 'et' ? (x.pct_costo_et_con_control == null ? '—' : n1(x.pct_costo_et_con_control) + ' %') : (x.pct_costo_con_control_sin_l2 == null ? '—' : n1(x.pct_costo_con_control_sin_l2) + ' %')) + '</td></tr>';
    }).join('');
  }
  function textos2(d) {
    var c = d.cobertura;
    var so = d.servicios_por_obra, e = d.escala, top = so.top[0];
    $('esc-lead').innerHTML = 'Las ' + n0(c.obras_con_control) + ' obras con control recibieron en promedio ' + n1(so.media) + ' servicios (mediana: ' + n0(so.mediana) + '), pero muy desigualmente: el 10 % de obras más revisadas concentra el ' + n1(so.pct_servicios_top10pct_obras) +
      ' % de los servicios. Una sola obra, "' + esc(cap(short(top.obra, 70))) + '" (S/ ' + n1(top.costo_M) + ' M), acumula ' + n0(top.servicios) + ' orientaciones de oficio de 2017 cuyos títulos tratan de asistencia alimentaria a damnificados: en algunos casos (' + n0(c.obras_odo_masivas) + ' obras con 10 o más orientaciones en un mismo año, todas de 2017–2018) la vinculación informe–obra del Anexo 02 parece laxa. Mientras, ' + n0(c.obras_sin_control) + ' obras no tienen ninguno. El problema no es solo cuántos auditores hay, sino a dónde se dirigen.';
    $('carga-note').textContent = 'Obras con al menos un servicio (' + n0(c.codigos_infobras_con_control) + ' códigos Infobras). Máximo: ' + so.max + ' servicios en una obra.';
    var rows = [
      ['Servicios de control que la Contraloría programó para 2026, en todo el Estado<sup class="fn"><a href="#ref6">6</a></sup>', n0(e.pnc_2026_servicios)],
      ['Presupuesto de la Contraloría para 2027 / meta de servicios<sup class="fn"><a href="#ref7">7</a></sup>', 'S/ ' + n1(e.presupuesto_2027_M) + ' M / ' + n0(e.servicios_2027)],
      ['Costo promedio por servicio (presupuesto ÷ meta; incluye todo el gasto institucional)', '≈ S/ ' + n0(e.costo_medio_servicio_est)],
      ['Informes por año sobre estas obras, promedio 2017–2026', n0(e.informes_por_anio_promedio_2017_2026)],
      ['Un servicio para cada obra hoy sin control', '≈ S/ ' + n1(e.costo_un_servicio_cada_obra_sin_control_M) + ' M'],
      ['Una revisión trimestral a las ' + n0(c.obras) + ' obras paralizadas, un año', '≈ S/ ' + n0(e.costo_trimestral_todas_M) + ' M (' + n0(100 * e.costo_trimestral_todas_M / e.presupuesto_2027_M) + ' % del presupuesto 2027)']
    ];
    $('escala').innerHTML = rows.map(function (r) { return '<div class="esc-row"><span>' + r[0] + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('') +
      '<p class="note">Estimación propia, de orden de magnitud: el costo por servicio es un promedio institucional (un hito de control concurrente no cuesta lo mismo que una auditoría). No encontramos una cifra oficial reciente de auditores, por eso no la convertimos en "auditores necesarios".</p>';
    $('auto').innerHTML = '<b>Personas donde hacen falta; datos para todo lo demás.</b> Hacer seguimiento humano y continuo a miles de obras no escala. Una alternativa razonable (propuesta nuestra, no de la Contraloría): usar lo que las entidades ya reportan en Infobras<sup class="fn"><a href="#ref2">2</a></sup> y en el Banco de Inversiones —avance físico, saldo, presupuesto asignado, causal, fechas— para un tamizaje automático de alertas (p. ej., obra sin avance reportado, saldo sin presupuesto, causal "incumplimiento de contrato") y reservar a los auditores para las obras que el tamizaje marque y para el control posterior, que es el único que puede identificar responsabilidades. Hoy, el ' +
      pct(c.obras_sin_control, c.obras) + ' de las obras paralizadas no tiene ni una revisión registrada.';
  }

  /* ---------------- tablas ---------------- */
  function infobrasUrl(id) { return 'https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/Sumario?ObraId=' + encodeURIComponent(id); }
  function tablaSin(d) {
    $('tb-sin').querySelector('tbody').innerHTML = (MEDIDA === 'et' ? d.grandes_sin_control_et : d.grandes_sin_control).map(function (r) {
      return '<tr><td class="ob">' + esc(cap(short(r.obra, 150))) + (r.verificar ? ' <span class="pill" title="Costo de la inversión > 10× costo de la obra en su expediente (S/ ' + esc(n1(r.costo_et_M)) + ' M)">inversión ≫ obra</span>' : '') +
        '<small>Infobras ' + esc(r.infobras) + ' · ' + esc(cap(r.dep)) + ' · ' + esc(r.modalidad) + '</small></td><td>' + esc(r.entidad) + '</td><td class="num">' + (r.costo_M ? n1(r.costo_M) : '<span class="note">compartido</span>') + '</td><td class="num">' + n1(r.costo_et_M) + '</td><td class="num">' + (r.costo_M ? n1(r.saldo_M) : '—') +
        '</td><td class="num">' + (r.avance == null ? '—' : n1(r.avance) + ' %') + '</td><td>' + esc(r.anio_inicio) + '</td><td>' + esc(cap(r.causal)) + '</td><td>' + ext(infobrasUrl(r.infobras), 'Infobras') + '</td></tr>';
    }).join('');
  }
  function tablas(d) {
    tablaSin(d);

    $('tb-org').querySelector('tbody').innerHTML = d.top_auditores.map(function (r) {
      return '<tr><td>' + esc(cap(r.organo)) + '</td><td>' + esc(r.tipo === 'OCI de la entidad' ? 'OCI' : 'Contraloría') + '</td><td class="num">' + n0(r.informes) + '</td></tr>';
    }).join('');

    $('tb-muestra').querySelector('tbody').innerHTML = d.muestra_spic.map(function (r) {
      var tipo = r.grupo === 'concurrente' ? 'Control concurrente' : (/ESPECIFICO/.test(r.tipo_accion) ? 'SCEHPI' : 'Auditoría de cumplimiento');
      var extra = r.grupo === 'posterior' ? '<small>' + esc(r.funcionarios_comprendidos) + ' funcionarios/servidores comprendidos' + (r.recomienda_procuraduria ? ' · recomienda acciones civiles o penales (Procuraduría)' : '') + '</small>' : '<small>Alerta de riesgo; no determina responsabilidades</small>';
      return '<tr><td><b>' + esc(r.numero) + '</b><small>' + esc(tipo) + ' · ' + esc(r.anio) + '</small></td><td class="ob">' + esc(cap(short(r.obra, 120))) + '<small>Inversión: ' + costoCell(r.costo_obra_M, r.costo_et_M) + '</small></td><td class="hz">' + esc(r.hallazgo) +
        '<div>' + (r.temas || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>' + extra + '</td><td>' + esc(r.monto) + '</td><td>' + ext(r.url_resumen, 'Ficha SPIC') + '</td></tr>';
    }).join('');

    var all = d.informes_posteriores, shown = 30, q = '';
    $('post-count').textContent = all.length + ' informes (auditorías de cumplimiento y SCEHPI), ordenados por costo de la inversión.';
    function renderPost() {
      var f = q ? all.filter(function (r) { return (r.numero + ' ' + r.titulo + ' ' + r.entidad + ' ' + r.organo).toLowerCase().indexOf(q) >= 0; }) : all;
      $('tb-post').querySelector('tbody').innerHTML = f.slice(0, shown).map(function (r) {
        return '<tr><td><b>' + esc(r.numero) + '</b></td><td>' + esc(r.anio) + '</td><td>' + esc(r.tipo) + '</td><td class="ob">' + esc(cap(short(r.titulo, 180))) + '</td><td>' + esc(r.entidad) + '</td><td class="num">' + costoCell(r.costo_obra_M, r.costo_et_M).replace(/^S\/ /, '') +
          '</td><td>' + (ext(r.url_resumen, 'Resumen') || '<span class="note">sin enlace</span>') + (r.url_informe ? ' · ' + ext(r.url_informe, 'Informe') : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="7" class="note">Sin resultados.</td></tr>';
      $('more-post').hidden = f.length <= shown;
    }
    $('q-post').addEventListener('input', function (e) { q = e.target.value.trim().toLowerCase(); shown = 30; renderPost(); });
    $('more-post').addEventListener('click', function () { shown += 50; renderPost(); });
    renderPost();
  }

  /* ---------------- gráficos ---------------- */
  var RANGO_LBL = { '<= 1 millón': '≤ 1 M', '> 1 millón y <=3 millones': '1–3 M', '> 3 millones y <=10 millones': '3–10 M', '> 10 millones y <=100 millones': '10–100 M',
    '> 100 millones y <=200 millones': '100–200 M', '> 200 millones y <=1000 millones': '200–1,000 M', '>1000 millones': '> 1,000 M' };
  function graficos(d) {
    mk('ch-rango', function (T) {
      var r = MEDIDA === 'et' ? d.por_rango_et : d.por_rango;
      return Object.assign(base(T), {
        grid: { left: 8, right: 52, top: 10, bottom: 10, containLabel: true },
        xAxis: axisV(T, { type: 'value', max: 100, axisLabel: { color: T.muted, formatter: '{value} %' } }),
        yAxis: axisX(T, { type: 'category', inverse: true, data: r.map(function (x) { return 'S/ ' + RANGO_LBL[x.rango]; }) }),
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { var x = r[p.dataIndex]; return esc(p.name) + '<br>' + n0(x.con_control) + ' de ' + n0(x.obras) + ' obras con control (' + n1(x.pct) + ' %)'; } }),
        series: [{ type: 'bar', barWidth: '58%', data: r.map(function (x) { return x.pct; }), itemStyle: Object.assign({ color: T.sim }, BAR),
          label: { show: true, position: 'right', color: T.ink2, fontSize: 11, formatter: function (p) { return n0(p.value) + ' %'; } } }]
      });
    });
    mk('ch-nivel', function (T) {
      var r = d.por_nivel;
      return Object.assign(base(T), {
        grid: { left: 8, right: 52, top: 10, bottom: 10, containLabel: true },
        xAxis: axisV(T, { type: 'value', max: 100, axisLabel: { color: T.muted, formatter: '{value} %' } }),
        yAxis: axisX(T, { type: 'category', inverse: true, data: r.map(function (x) { return cap(x.nivel.replace('GOBIERNO ', 'Gob. ')); }) }),
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { var x = r[p.dataIndex]; return esc(p.name) + '<br>' + n0(x.con_control) + ' de ' + n0(x.obras) + ' obras con control (' + n1(x.pct) + ' %)<br>' + n0(x.servicios) + ' vínculos informe–obra'; } }),
        series: [{ type: 'bar', barWidth: '50%', data: r.map(function (x) { return x.pct; }), itemStyle: Object.assign({ color: T.sim }, BAR),
          label: { show: true, position: 'right', color: T.ink2, fontSize: 11, formatter: function (p) { return n0(p.value) + ' %'; } } }]
      });
    });
    mk('ch-accion', function (T) {
      var agg = {};
      d.tipo_accion.forEach(function (x) { var k = x.tipo_accion; agg[k] = agg[k] || { n: 0, t: x.tipo_control }; agg[k].n += x.informes; });
      var r = Object.keys(agg).map(function (k) { return { k: k, n: agg[k].n, t: agg[k].t }; }).sort(function (a, b) { return b.n - a.n; });
      return Object.assign(base(T), {
        grid: { left: 8, right: 50, top: 30, bottom: 10, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: T.ink2, fontSize: 11 }, data: ['Control Simultáneo', 'Control Posterior', 'Control Previo'] },
        xAxis: axisV(T, { type: 'value' }),
        yAxis: axisX(T, { type: 'category', inverse: true, data: r.map(function (x) { return short(cap(x.k), 38); }), axisLabel: { color: T.ink2, fontSize: 11, width: 170, overflow: 'break' } }),
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { var x = r[p.dataIndex]; return esc(cap(x.k)) + '<br>' + esc(x.t) + ': ' + n0(x.n) + ' informes'; } }),
        series: ['Control Simultáneo', 'Control Posterior', 'Control Previo'].map(function (t) {
          return { name: t, type: 'bar', stack: 's', barWidth: '62%', itemStyle: Object.assign({ color: TIPO_COLOR(t, T) }, BAR),
            data: r.map(function (x) { return x.t === t ? x.n : null; }),
            label: { show: true, position: 'right', color: T.ink2, fontSize: 11, formatter: function (p) { return p.value ? n0(p.value) : ''; } } };
        })
      });
    });
    mk('ch-anio', function (T) {
      var r = d.por_anio, tipos = ['Control Simultáneo', 'Control Posterior', 'Control Previo'];
      return Object.assign(base(T), {
        grid: { left: 8, right: 12, top: 34, bottom: 8, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: T.ink2, fontSize: 11 } },
        tooltip: Object.assign(base(T).tooltip, { trigger: 'axis', axisPointer: { type: 'shadow' } }),
        xAxis: axisX(T, { type: 'category', data: r.map(function (x) { return String(x.anio); }) }),
        yAxis: axisV(T, { type: 'value' }),
        series: tipos.map(function (t, i) {
          return { name: t, type: 'bar', stack: 'a', barWidth: '62%', itemStyle: { color: TIPO_COLOR(t, T), borderColor: T.card, borderWidth: 1, borderRadius: i === 0 ? 0 : [4, 4, 0, 0] }, data: r.map(function (x) { return x[t] || 0; }) };
        })
      });
    });
    mk('ch-desfase', function (T) {
      var h = d.desfase.hist;
      return Object.assign(base(T), {
        grid: { left: 8, right: 12, top: 14, bottom: 28, containLabel: true },
        xAxis: axisX(T, { type: 'category', name: 'años desde el inicio de la obra', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: T.muted, fontSize: 11 },
          data: h.map(function (x) { return x.desfase <= -3 ? '≤−3' : x.desfase >= 10 ? '10+' : String(x.desfase); }) }),
        yAxis: axisV(T, { type: 'value' }),
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { return esc(p.name) + ' años: ' + n0(p.value) + ' servicios'; } }),
        series: [{ type: 'bar', barWidth: '70%', data: h.map(function (x) { return { value: x.servicios, itemStyle: { color: x.desfase >= 4 ? T.post : x.desfase < 0 ? T.prev : T.sim } }; }), itemStyle: BARV }]
      });
    });
    mk('ch-organo', function (T) {
      var ox = d.organo_x_tipo, orgs = Object.keys(ox), tipos = ['Control Simultáneo', 'Control Posterior', 'Control Previo'];
      return Object.assign(base(T), {
        grid: { left: 8, right: 16, top: 34, bottom: 8, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: T.ink2, fontSize: 11 } },
        tooltip: Object.assign(base(T).tooltip, { trigger: 'axis', axisPointer: { type: 'shadow' } }),
        xAxis: axisV(T, { type: 'value' }),
        yAxis: axisX(T, { type: 'category', data: orgs, axisLabel: { color: T.ink2, fontSize: 11, width: 110, overflow: 'break' } }),
        series: tipos.map(function (t, i) {
          return { name: t, type: 'bar', stack: 'o', barWidth: '46%', itemStyle: { color: TIPO_COLOR(t, T), borderColor: T.card, borderWidth: 1, borderRadius: i === 2 ? [0, 4, 4, 0] : 0 }, data: orgs.map(function (o) { return ox[o][t] || 0; }) };
        })
      });
    });
    mk('ch-temas', function (T) {
      var r = d.muestra_temas.filter(function (x) { return x.posterior + x.concurrente > 0; });
      return Object.assign(base(T), {
        grid: { left: 8, right: 30, top: 34, bottom: 8, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: T.ink2, fontSize: 11 } },
        tooltip: Object.assign(base(T).tooltip, { trigger: 'axis', axisPointer: { type: 'shadow' } }),
        xAxis: axisV(T, { type: 'value', minInterval: 1 }),
        yAxis: axisX(T, { type: 'category', inverse: true, data: r.map(function (x) { return x.tema; }), axisLabel: { color: T.ink2, fontSize: 11, width: 160, overflow: 'break' } }),
        series: [
          { name: 'Informes posteriores (20)', type: 'bar', stack: 't', barWidth: '60%', itemStyle: { color: T.post, borderColor: T.card, borderWidth: 1 }, data: r.map(function (x) { return x.posterior; }) },
          { name: 'Control concurrente (10)', type: 'bar', stack: 't', barWidth: '60%', itemStyle: { color: T.sim, borderColor: T.card, borderWidth: 1, borderRadius: [0, 4, 4, 0] }, data: r.map(function (x) { return x.concurrente; }) }
        ]
      });
    });
    mk('ch-mod', function (T) {
      var r = (MEDIDA === 'et' ? d.modalidad_x_rango_et : d.modalidad_x_rango).filter(function (x) { return x.Contrata && x['Administración directa'] && x['Administración directa'].obras >= 9; });
      function ser(m, col, last) {
        return { name: m, type: 'bar', barGap: '12%', barWidth: '30%', itemStyle: Object.assign({ color: col }, BARV),
          data: r.map(function (x) { return { value: x[m].pct, n: x[m].obras }; }),
          label: { show: true, position: 'top', color: T.ink2, fontSize: 10, formatter: function (p) { return n0(p.value); } } };
      }
      return Object.assign(base(T), {
        grid: { left: 8, right: 8, top: 40, bottom: 8, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: T.ink2, fontSize: 11 } },
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { return esc(p.seriesName) + ' · S/ ' + esc(p.name) + '<br>' + n1(p.value) + ' % con control (' + n0(p.data.n) + ' obras)'; } }),
        xAxis: axisX(T, { type: 'category', data: r.map(function (x) { return RANGO_LBL[x.rango]; }), axisLabel: { color: T.muted, fontSize: 10, interval: 0 } }),
        yAxis: axisV(T, { type: 'value', max: 100, axisLabel: { color: T.muted, formatter: '{value} %' } }),
        series: [ser('Contrata', T.sim), ser('Administración directa', T.alt)]
      });
    });
    mk('ch-carga', function (T) {
      var b = d.servicios_por_obra.bins;
      return Object.assign(base(T), {
        grid: { left: 8, right: 12, top: 22, bottom: 28, containLabel: true },
        xAxis: axisX(T, { type: 'category', name: 'servicios por obra', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: T.muted, fontSize: 11 }, data: b.map(function (x) { return x.rango; }) }),
        yAxis: axisV(T, { type: 'value' }),
        tooltip: Object.assign(base(T).tooltip, { formatter: function (p) { return n0(p.value) + ' obras con ' + esc(p.name) + ' servicio(s)'; } }),
        series: [{ type: 'bar', barWidth: '64%', data: b.map(function (x) { return x.obras; }), itemStyle: Object.assign({ color: T.sim }, BARV),
          label: { show: true, position: 'top', color: T.ink2, fontSize: 11, formatter: function (p) { return n0(p.value); } } }]
      });
    });
  }

  function renderAll() { if (D) graficos(D); }
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { charts.forEach(function (c) { c.resize(); }); }, 150); });
  new MutationObserver(function () { renderAll(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  fetch('data/control_resumen.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    D = d;
    kpis(d); textos(d); textos2(d); tablas(d); graficos(d);
    Array.prototype.forEach.call(document.querySelectorAll('.ct-tog input'), function (inp) {
      inp.addEventListener('change', function () {
        MEDIDA = inp.value;
        Array.prototype.forEach.call(document.querySelectorAll('.ct-tog input'), function (o) { o.checked = o.value === MEDIDA; });
        $('rango-note').textContent = MEDIDA === 'et' ? 'Rangos calculados con el costo de la obra según su expediente técnico (mismos umbrales del Anexo 01). Pasa el cursor (o toca) para ver obras con y sin control.' : 'Rangos de inversión del Anexo 01 (costo actualizado de la inversión). Pasa el cursor (o toca) para ver obras con y sin control.';
        tablaSin(d); tablaMod(d); graficos(d);
      });
    });
    $('ct-status').textContent = 'Corte de datos: 30/09/2026 · ' + n0(d.cobertura.obras) + ' obras · ' + n0(d.cobertura.informes_unicos) + ' informes de control.';
  }).catch(function (e) {
    $('ct-status').textContent = 'No se pudieron cargar los datos (' + e.message + '). Esta página necesita servirse desde un sitio web, no abrirse como archivo local.';
  });
})();
