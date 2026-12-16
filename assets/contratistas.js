/* contratistas.html — lógica de página. Datos: data/contratistas.json + data/contratistas_meta.json */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => { try { const x = new URL(String(u), location.href); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; } };
  const $ = s => document.querySelector(s);
  const nf = new Intl.NumberFormat('es-PE');
  const pct = (a, b) => b ? (100 * a / b).toLocaleString('es-PE', { maximumFractionDigits: 1 }) + ' %' : '—';
  const mill = v => v == null ? '—' : 'S/ ' + (v / 1e6).toLocaleString('es-PE', { maximumFractionDigits: v >= 1e8 ? 0 : 1 }) + ' M';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const TIPO = { empresa: 'Empresa (RUC 20)', empresa_sin_ruc: 'Empresa (RUC no verificado)', persona_natural: 'Persona natural (RUC 10)', consorcio: 'Consorcio', no_domiciliado: 'No domiciliada', otro_ruc: 'Otro RUC', desconocido: 'Sin tipo' };
  const tag = t => t ? `<span class="tag ${esc(t)}">${esc(TIPO[t] || t)}</span>` : '';
  const INFOBRAS_FICHA = c => 'https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/DatosGenerales?ObraId=' + encodeURIComponent(c);
  const MET = {
    'infobras+seace_cui': 'Infobras + SEACE (mismo CUI)', 'infobras+seace_nombre_unico': 'Infobras + SEACE (nombre único)',
    'infobras+seace_nombre_entidad_o_monto': 'Infobras + SEACE (nombre y entidad/monto)', 'infobras_ruc': 'Infobras (RUC)',
    'solo_infobras': 'Solo Infobras (sin RUC)', 'seace_cui_unico': 'Solo SEACE (CUI; Infobras vacío)', 'no_identificado': 'No identificado'
  };

  let D, M, charts = [];

  Promise.all([fetch('data/contratistas.json').then(r => r.json()), fetch('data/contratistas_meta.json').then(r => r.json())])
    .then(([d, m]) => { D = d; M = m; render(); })
    .catch(e => { $('#cov').innerHTML = '<p class="note">No se pudieron cargar los datos (' + esc(e.message) + ').</p>'; });

  function render() {
    cobertura(); ranking(); repetidores(); red(); sanciones(); tabla();
    document.addEventListener('op-theme', () => { charts.forEach(f => f()); });
    new MutationObserver(() => charts.forEach(f => f())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /* ---------------- cobertura ---------------- */
  function cobertura() {
    const T = M.obras_contrata, a = M.con_ruc_o_codigo.n, b = M.con_nombre_contratista.n;
    $('#k-total').textContent = nf.format(T);
    $('#k-nombre').textContent = nf.format(b);
    $('#k-nombre-l').textContent = pct(b, T) + ' de las obras por contrata (' + M.costo_et_cubierto_pct.toLocaleString('es-PE') + ' % del costo de obra según expediente)';
    $('#k-ruc').textContent = nf.format(a);
    $('#k-cons').textContent = nf.format(M.con_consorciados.n);
    $('#k-gn').textContent = nf.format(M.con_nombre_contratista_gn.n) + ' / ' + nf.format(M.con_nombre_contratista_gn.total);
    $('#cov-bar').innerHTML = `<span class="a" style="width:${100 * a / T}%" title="Con RUC o código SEACE"></span><span class="b" style="width:${100 * (b - a) / T}%" title="Solo nombre"></span>`;
    $('#cov-legend').innerHTML = `<span><i style="background:var(--steel)"></i>Nombre + RUC/código SEACE: ${nf.format(a)}</span>
      <span><i style="background:color-mix(in srgb,var(--steel) 45%,var(--paper-2))"></i>Solo nombre: ${nf.format(b - a)}</span>
      <span><i style="background:var(--paper-2);border:1px solid var(--line)"></i>Sin dato: ${nf.format(T - b)}</span>`;
    const met = Object.entries(M.metodos).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<li>${esc(MET[k] || k)}: <b>${nf.format(v)}</b></li>`).join('');
    $('#metodos').innerHTML = met;
    const st = Object.entries(M.infobras_estado).filter(([k]) => k && k !== 'null').sort((x, y) => y[1] - x[1])
      .map(([k, v]) => `${esc(k)}: ${nf.format(v)}`).join(' · ');
    $('#estado-ib').textContent = st;
    document.querySelectorAll('[data-m]').forEach(el => { const v = el.dataset.m.split('.').reduce((o, k) => o && o[k], M); el.textContent = typeof v === 'number' ? nf.format(v) : (v ?? '—'); });
  }

  /* ---------------- ranking ---------------- */
  function ranking() {
    const el = $('#ch-rank'); const ch = echarts.init(el, null, { renderer: 'svg' });
    let modo = 'n';
    const draw = () => {
      const src = D.contratistas.filter(e => modo === 'n' ? e.n_obras >= 2 : true)
        .sort((a, b) => modo === 'n' ? ((b.n_contratos_est||0) - (a.n_contratos_est||0) || b.n_obras - a.n_obras || b.monto_contrato - a.monto_contrato) : b.monto_contrato - a.monto_contrato).slice(0, 15).reverse();
      const ink = css('--ink-2'), muted = css('--muted'), line = css('--line');
      ch.setOption({
        animation: false, grid: { left: 8, right: 70, top: 8, bottom: 8, containLabel: true },
        tooltip: { trigger: 'item', confine: true, formatter: p => { const e = src[p.dataIndex]; return `<b>${esc(e.nombre)}</b><br>${esc(TIPO[e.tipo] || '')}${e.ruc ? ' · RUC ' + esc(e.ruc) : ''}<br>${e.n_obras} obra(s) paralizada(s) · ${e.n_contratos_est} contrato(s) distinto(s)<br>Monto de contrato (Infobras, sin duplicar): ${mill(e.monto_contrato)}<br>Costo de obra según expediente: ${mill(e.costo_et)}`; } },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: line } }, axisLabel: { color: muted, formatter: v => modo === 'n' ? v : (v / 1e6).toLocaleString('es-PE') + ' M' } },
        yAxis: { type: 'category', data: src.map(e => e.nombre.length > 38 ? e.nombre.slice(0, 36) + '…' : e.nombre), axisLabel: { color: ink, fontSize: 11 }, axisTick: { show: false }, axisLine: { lineStyle: { color: line } } },
        series: [{ type: 'bar', barMaxWidth: 16, data: src.map(e => modo === 'n' ? e.n_obras : e.monto_contrato), itemStyle: { color: css('--steel'), borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', color: ink, fontSize: 11, formatter: p => modo === 'n' ? p.value : mill(p.value) } }]
      }, true);
      $('#rank-tbl').innerHTML = src.slice().reverse().map(e => `<tr><td>${esc(e.nombre)} ${tag(e.tipo)}</td><td class="num">${e.n_obras}</td><td class="num">${mill(e.monto_contrato)}</td></tr>`).join('');
    };
    document.querySelectorAll('#rank-seg button').forEach(b => b.addEventListener('click', () => {
      modo = b.dataset.v; document.querySelectorAll('#rank-seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw();
    }));
    draw(); charts.push(draw); addEventListener('resize', () => ch.resize());
  }

  /* ---------------- repetidores (por empresa integrante, RUC verificado) ---------------- */
  const obraIdx = () => { const m = {}; D.obras.forEach(o => { m[o.infobras] = o; }); return m; };
  function sancBadge(s) {
    if (!s || !s.length) return '<span class="note">—</span>';
    const v = s.filter(x => x.vigente).length;
    return (v ? `<span class="tag vig">${v} vigente${v > 1 ? 's' : ''}</span> ` : '') + `<span class="tag hist">${s.length} en historial</span>`;
  }
  function repetidores() {
    const idx = obraIdx();
    const rows = D.empresas_integrantes.filter(e => e.n_obras >= 2);
    $('#rep-n').textContent = nf.format(rows.length);
    const box = $('#rep-body'); const q = $('#rep-q');
    const draw = () => {
      const t = q.value.trim().toUpperCase();
      const f = rows.filter(e => !t || (e.nombre + ' ' + e.ruc).toUpperCase().includes(t));
      box.innerHTML = f.map(e => {
        const obs = e.obras.map((c, i) => { const o = idx[c]; return o ? `<li>${esc(o.obra.slice(0, 110))}${o.obra.length > 110 ? '…' : ''} <small>— ${esc(o.entidad)} (${esc(o.dep)}); ${esc(e.vias[i].startsWith('consorcio:') ? 'vía ' + e.vias[i].slice(10) : 'contratista directo')}</small></li>` : ''; }).join('');
        return `<tr><td><b>${esc(e.nombre)}</b><br><span class="mono">${esc(e.ruc)}</span> ${tag(e.tipo)}
          <details class="obra-det"><summary>Ver obras</summary><ul>${obs}</ul></details></td>
          <td class="num">${e.n_obras}</td><td class="num">${mill(e.costo_et)}</td><td>${sancBadge(e.sanciones)}</td></tr>`;
      }).join('') || '<tr><td colspan="4" class="note">Sin resultados.</td></tr>';
    };
    q.addEventListener('input', draw); draw();
  }

  /* ---------------- red de consorcios ---------------- */
  function red() {
    const el = $('#ch-red'); const ch = echarts.init(el, null, { renderer: 'canvas' });
    const rep = new Map(D.empresas_integrantes.filter(e => e.n_obras >= 2).map(e => [e.ruc, e]));
    const nodes = new Map(), links = [];
    D.obras.forEach(o => {
      if (!o.consorciados.length) return;
      const hit = o.consorciados.filter(m => rep.has(m.ruc));
      if (!hit.length) return;
      const cid = 'c:' + (o.codigo_consorcio || o.infobras);
      if (!nodes.has(cid)) nodes.set(cid, { id: cid, name: o.contratista, cat: 0, obra: o.obra, entidad: o.entidad, costo: o.monto_contrato });
      o.consorciados.forEach(m => {
        const mid = 'e:' + m.ruc; const e = rep.get(m.ruc);
        if (!nodes.has(mid)) nodes.set(mid, { id: mid, name: m.nombre, cat: (e && e.sanciones.some(s => s.vigente)) ? 2 : 1, n: e ? e.n_obras : 1, ruc: m.ruc });
        links.push({ source: cid, target: mid });
      });
    });
    $('#red-n').textContent = nf.format([...nodes.values()].filter(n => n.cat === 0).length);
    const draw = () => {
      const col = [css('--tape'), css('--steel'), css('--alert')];
      const data = [...nodes.values()].map(n => ({
        id: n.id, name: n.name, category: n.cat, symbol: n.cat === 0 ? 'roundRect' : 'circle',
        symbolSize: n.cat === 0 ? 12 : Math.min(10 + 4 * (n.n || 1), 34),
        label: { show: n.cat !== 0 && (n.n || 0) >= 3, color: css('--ink'), fontSize: 10, position: 'right', formatter: () => n.name.length > 26 ? n.name.slice(0, 24) + '…' : n.name },
        itemStyle: { color: col[n.cat], borderColor: css('--card'), borderWidth: 2 }, _n: n
      }));
      ch.setOption({
        animation: false,
        tooltip: { confine: true, formatter: p => { if (p.dataType !== 'node') return ''; const n = p.data._n; return n.cat === 0 ? `<b>${esc(n.name)}</b> (consorcio)<br>${esc((n.obra || '').slice(0, 90))}…<br>${esc(n.entidad)}<br>Monto de contrato: ${mill(n.costo)}` : `<b>${esc(n.name)}</b><br>RUC ${esc(n.ruc)}<br>${n.n} obras paralizadas (directo o en consorcio)${n.cat === 2 ? '<br><b>Con sanción vigente del Tribunal de Contrataciones</b>' : ''}`; } },
        series: [{ type: 'graph', layout: 'force', roam: true, draggable: true, data, links, categories: [{ name: 'Consorcio' }, { name: 'Empresa' }, { name: 'Empresa con sanción vigente' }],
          force: { repulsion: 60, edgeLength: [18, 50], gravity: 0.08 }, lineStyle: { color: css('--muted'), opacity: .45, width: 1 },
          emphasis: { focus: 'adjacency', lineStyle: { width: 2, opacity: .9 } } }]
      }, true);
    };
    draw(); charts.push(draw); addEventListener('resize', () => ch.resize());
  }

  /* ---------------- sanciones ---------------- */
  function sanciones() {
    const rows = D.empresas_integrantes.filter(e => e.sanciones.length)
      .sort((a, b) => (b.sanciones.some(s => s.vigente) - a.sanciones.some(s => s.vigente)) || b.n_obras - a.n_obras);
    const res = rows.filter(e => e.sanciones.some(s => /resuelva el contrato/i.test(s.motivo))).length;
    $('#sanc-res').textContent = nf.format(res);
    const fmt = d => d && d.length === 8 ? `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : (d || 'sin fecha fin');
    const box = $('#sanc-body'); const q = $('#sanc-q'); const solo = $('#sanc-vig');
    const draw = () => {
      const t = q.value.trim().toUpperCase();
      const f = rows.filter(e => (!t || (e.nombre + ' ' + e.ruc).toUpperCase().includes(t)) && (!solo.checked || e.sanciones.some(s => s.vigente)));
      box.innerHTML = f.map(e => {
        const ss = e.sanciones.map(s => `<li>${s.vigente ? '<span class="tag vig">vigente</span>' : s.sin_fin ? '<span class="tag hist">sin fecha de fin en el registro</span>' : '<span class="tag hist">cumplida</span>'} <b>${esc(s.tipo)}</b> · Res. ${esc(s.resolucion)} · ${fmt(s.inicio)} → ${fmt(s.fin)}${s.monto ? ' · multa S/ ' + nf.format(s.monto) : ''}<br><small>${esc(s.motivo)}</small></li>`).join('');
        return `<tr><td><b>${esc(e.nombre)}</b><br><span class="mono">${esc(e.ruc)}</span> ${tag(e.tipo)}</td><td class="num">${e.n_obras}</td>
          <td><details class="obra-det"><summary>${sancBadge(e.sanciones)}</summary><ul>${ss}</ul></details></td></tr>`;
      }).join('') || '<tr><td colspan="3" class="note">Sin resultados.</td></tr>';
    };
    q.addEventListener('input', draw); solo.addEventListener('change', draw); draw();
  }


  /* ---------------- tabla general ---------------- */
  function tabla() {
    const q = $('#t-q'), niv = $('#t-niv'), tip = $('#t-tipo'), body = $('#t-body'), pg = $('#t-pg');
    let page = 0; const PS = 25;
    const rows = D.obras.slice().sort((a, b) => (+b.costo_et || 0) - (+a.costo_et || 0));
    const draw = () => {
      const t = q.value.trim().toUpperCase();
      const f = rows.filter(o => (!niv.value || o.nivel === niv.value) && (!tip.value || (tip.value === 'none' ? !o.contratista : o.tipo === tip.value)) &&
        (!t || [o.obra, o.entidad, o.contratista, o.ruc, o.cui, o.infobras, o.dep, ...(o.consorciados || []).map(m => m.nombre + ' ' + m.ruc)].join(' ').toUpperCase().includes(t)));
      const np = Math.max(1, Math.ceil(f.length / PS)); page = Math.min(page, np - 1);
      body.innerHTML = f.slice(page * PS, page * PS + PS).map(o => {
        const cons = o.consorciados.length ? `<details class="obra-det"><summary>${o.consorciados.length} integrantes</summary><ul>${o.consorciados.map(m => `<li>${esc(m.nombre)} <span class="mono">${esc(m.ruc)}</span></li>`).join('')}</ul></details>` : '';
        const otros = o.seace_otros_obra && o.seace_otros_obra.length ? `<details class="obra-det"><summary>Otros adjudicatarios SEACE con este CUI (${o.seace_otros_obra.length})</summary><ul>${o.seace_otros_obra.map(s => `<li>${esc(s.nombre)} — ${esc(s.proceso)} (${esc(s.fecha_buenapro || s.anio)}) ${mill(s.monto)}</li>`).join('')}</ul></details>` : '';
        const sup = o.seace_consultoria && o.seace_consultoria.length ? `<details class="obra-det"><summary>Consultorías de obra con este CUI (${o.seace_consultoria.length})</summary><ul>${o.seace_consultoria.map(s => `<li>${esc(s.nombre)} — ${esc((s.proceso || ''))} ${mill(s.monto)}</li>`).join('')}</ul></details>` : '';
        const ns = Object.values(o.sanciones || {}); const vig = ns.reduce((a, s) => a + s.vigentes, 0);
        return `<tr><td>${esc(o.obra.slice(0, 120))}${o.obra.length > 120 ? '…' : ''}<br><small>${esc(o.entidad)} · ${esc(o.dep)} · ${esc(o.nivel.replace('GOBIERNO ', 'Gob. ').toLowerCase())} · CUI ${esc(o.cui)}</small></td>
          <td>${o.contratista ? `<b>${esc(o.contratista)}</b> ${tag(o.tipo)}<br><span class="mono">${esc(o.ruc || (o.codigo_consorcio ? 'cód. SEACE ' + o.codigo_consorcio : ''))}</span>` : '<span class="note">No identificado</span>'}
            ${o.difiere_seace ? '<br><small>⚠ SEACE registra otro adjudicatario para este CUI</small>' : ''}${cons}${otros}${sup}
            ${ns.length ? `<br>${vig ? '<span class="tag vig">sanción vigente</span>' : '<span class="tag hist">sanción en historial</span>'}` : ''}</td>
          <td class="num">${mill(o.monto_contrato)}</td><td class="num">${mill(+o.costo_et || null)}</td>
          <td><small>${esc(o.infobras_estado || '—')}<br>${esc(MET[o.metodo] || o.metodo || '')}</small><br><a href="${esc(safeUrl(INFOBRAS_FICHA(o.infobras)))}" target="_blank" rel="noopener">Infobras ${esc(o.infobras)}</a></td></tr>`;
      }).join('') || '<tr><td colspan="5" class="note">Sin resultados.</td></tr>';
      pg.innerHTML = `<span>${nf.format(f.length)} obras · pág. ${page + 1}/${np}</span><button ${page ? '' : 'disabled'} data-d="-1">‹ Anterior</button><button ${page < np - 1 ? '' : 'disabled'} data-d="1">Siguiente ›</button>`;
    };
    pg.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { page += +b.dataset.d; draw(); } });
    [q, niv, tip].forEach(x => x.addEventListener('input', () => { page = 0; draw(); }));
    draw();
  }
})();
