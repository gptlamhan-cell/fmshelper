// ============================================================
// BẢNG ĐIỀU KHIỂN (nút cam trên FMS): nhập thông tin lô → tính giá → xem trước → Chạy.
// ============================================================
(function () {
  if (window.top !== window) return;
  const E = self.FmsEngine;
  let rules = null, result = null, saved = new Set();

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
*{box-sizing:border-box;font:13px system-ui,Segoe UI,Arial}
#fab{background:#e8701a;color:#fff;border:0;border-radius:24px;padding:10px 16px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px #0004}
#box{display:none;width:560px;max-height:82vh;overflow:auto;background:#fffaf0;border:2px solid #e8701a;border-radius:10px;box-shadow:0 4px 18px #0005;margin-bottom:8px}
.hd{background:#bf1f1f;color:#fff;padding:8px 12px;font-weight:700;display:flex;justify-content:space-between;align-items:center}
.hd button{background:transparent;border:0;color:#fff;cursor:pointer;font-size:15px}
.bd{padding:10px 12px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 8px}
label{font-size:11px;color:#7a3a00;font-weight:600}
input,select{width:100%;padding:5px;border:1px solid #e8a060;border-radius:5px;background:#fff}
.btn{background:#e8701a;color:#fff;border:0;border-radius:6px;padding:7px 12px;font-weight:700;cursor:pointer;margin:8px 6px 0 0}
.btn.red{background:#bf1f1f}.btn:disabled{background:#ccc;cursor:not-allowed}
table{width:100%;border-collapse:collapse;margin-top:10px}
th{background:#f9bf73;padding:4px;font-size:11px;text-align:left}
td{border-bottom:1px solid #f3d9b0;padding:3px 4px;font-size:12px}
td input{padding:2px 4px;width:80px}
tr.need td{background:#ffe1e1}tr.ok td{background:#e4f7e4}
#msg{margin-top:8px;padding:6px 8px;border-radius:6px;background:#fff7d1;white-space:pre-wrap;display:none}
.tot{margin-top:6px;font-weight:700;color:#bf1f1f}
.small{font-size:11px;color:#7a3a00}
</style>
<div id="box">
  <div class="hd"><span>🟠 SUN-REIGN – Nhập giá FMS</span><span><button id="sync" title="Đồng bộ luật giá">↻</button><button id="x">✕</button></span></div>
  <div class="bd">
    <div class="grid">
      <div><label>Luồng / khách</label><select id="route"></select></div>
      <div><label>Shipper (nếu có)</label><select id="shipper"></select></div>
      <div><label>Loại hàng</label><select id="scope"></select></div>
      <div><label>Số 20'DC</label><input id="c20" type="number" value="0" min="0"></div>
      <div><label>Số 40'HQ</label><input id="c40" type="number" value="1" min="0"></div>
      <div><label>Số bộ (SET)</label><input id="sets" type="number" value="1" min="1"></div>
      <div><label>CBM</label><input id="cbm" type="number" step="0.001" value="0"></div>
      <div><label>Số HBL</label><input id="hbl" type="number" value="1" min="1"></div>
      <div><label>Tỷ giá bán VCB</label><input id="rate" type="number" placeholder="vd 26000"></div>
      <div><label>FSC % (0 = không thu)</label><input id="fsc" type="number" step="0.1" min="0"></div>
    </div>
    <button class="btn" id="getRate">Lấy tỷ giá VCB</button>
    <button class="btn" id="calc">Tính giá</button>
    <div class="small" id="syncInfo"></div>
    <div id="out"></div>
    <div id="msg"></div>
  </div>
</div>
<button id="fab">💰 Nhập giá</button>`;
  const $ = (id) => root.getElementById(id);
  const fmt = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const msg = (t) => { $('msg').style.display = t ? 'block' : 'none'; $('msg').textContent = t || ''; };

  async function loadRules() {
    const s = await chrome.storage.local.get(['rules', 'syncedAt']);
    rules = s.rules || null;
    $('syncInfo').textContent = rules ? 'Luật giá đồng bộ lúc ' + new Date(s.syncedAt).toLocaleString('vi-VN') : 'Chưa có luật giá – bấm ↻';
    const st = rules ? E.settings(rules) : {};
    if (st.FSC !== undefined && st.FSC !== '') $('fsc').value = st.FSC;
    $('route').innerHTML = rules ? E.listRoutes(rules).map((r) => `<option value="${r.id}">${r.id} – ${r.name}</option>`).join('') : '';
    fillShippers();
  }
  function fillShippers() {
    const list = rules ? E.listShippers(rules, $('route').value) : [];
    const must = rules && E.shipperRequired(rules, $('route').value);
    $('shipper').innerHTML = (must ? '<option value="">— chọn shipper —</option>' : '<option value="">(chung)</option>') +
      list.map((s) => `<option value="${s.id}">${s.name === s.id ? s.id : s.name + ' (' + s.id + ')'}</option>`).join('');
    if (must && list.length === 1) $('shipper').value = list[0].id;
    fillScopes();
  }
  function fillScopes() {
    const scopes = rules ? E.listScopes(rules, $('route').value, $('shipper').value) : [];
    $('scope').innerHTML = scopes.length ? scopes.map((s) => `<option>${s}</option>`).join('') : '<option value="">(tất cả)</option>';
  }

  function render() {
    if (!result) { $('out').innerHTML = ''; return; }
    const c = result.customer;
    const rows = result.lines.map((l, i) => `
      <tr class="${saved.has(i) ? 'ok' : l.need ? 'need' : ''}">
        <td><input type="checkbox" data-k="on" data-i="${i}" ${l.off ? '' : 'checked'} ${saved.has(i) ? 'disabled' : ''}></td>
        <td>${l.code} ${l.name || l.label}</td>
        <td><input data-k="price" data-i="${i}" value="${l.price ?? ''}"> ${l.priceCur}</td>
        <td><input data-k="qty" data-i="${i}" value="${l.qty ?? ''}" style="width:50px"></td>
        <td><input data-k="unit" data-i="${i}" value="${l.unit}" style="width:62px"></td>
        <td>${l.vat == null ? '–' : l.vat + '%'}</td>
        <td class="small">${saved.has(i) ? '✔ đã lưu' : l.need || l.note || ''}</td>
      </tr>`).join('');
    const t = result.totals;
    $('out').innerHTML = `
      <div class="small" style="margin-top:8px">${$('scope').value ? 'Loại hàng: <b>' + $('scope').value + '</b> · ' : ''}Fee Object: <b>${c.code} ${c.name}</b> · ${c.currency} · ${c.accType} · AR${result.rate ? ' · tỷ giá ' + fmt(result.rate) : ''}</div>
      <table><tr><th></th><th>Phí</th><th>Đơn giá</th><th>Qty</th><th>Unit</th><th>VAT</th><th>Ghi chú</th></tr>${rows}</table>
      <div class="tot">Tổng chưa VAT: ${t.USD ? 'USD ' + fmt(t.USD) + ' ' : ''}${t.VND ? 'VND ' + fmt(t.VND) : ''}</div>
      <button class="btn red" id="run">▶ Chạy (tự Save từng dòng)</button>
      <button class="btn" id="stop">⏸ Dừng</button>`;
    root.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('change', onEdit));
    $('run').onclick = run; $('stop').onclick = () => window.postMessage({ src: 'srfms-panel', cmd: 'stop' }, '*');
    const pending = result.lines.filter((l, i) => !l.off && !saved.has(i));
    $('run').disabled = !pending.length || pending.some((l) => l.need || l.price == null);
  }
  function onEdit(e) {
    const el = e.target, l = result.lines[+el.dataset.i], k = el.dataset.k;
    if (k === 'on') l.off = !el.checked;
    else if (k === 'unit') l.unit = el.value.trim();
    else {
      l[k] = E.num(el.value);
      if (l[k] != null && /^(Nhập giá|Thiếu giá|Thiếu tỷ giá)/.test(l.need) && l.price != null && (l.mode !== 'CVT' || result.rate)) l.need = '';
    }
    E.applyPct(result.lines); recalcTotals(); render();
  }
  function recalcTotals() {
    const t = { USD: 0, VND: 0 };
    result.lines.forEach((l) => {
      if (l.off || l.price == null || l.qty == null) return;
      if (l.mode === 'USD') t.USD += l.price * l.qty;
      else if (l.mode === 'CVT') t.VND += Math.round(l.price * result.rate) * l.qty;
      else t.VND += l.price * l.qty;
    });
    result.totals = t;
  }

  function calc() {
    if (!rules) return msg('Chưa có luật giá. Bấm ↻ để đồng bộ.');
    if (E.shipperRequired(rules, $('route').value) && !$('shipper').value) return msg('⚠️ Luồng này có nhiều khách – hãy chọn Shipper.');
    try {
      saved = new Set();
      result = E.calculate(rules, {
        route: $('route').value, shipper: $('shipper').value, scope: $('scope').value,
        c20: $('c20').value, c40: $('c40').value, sets: $('sets').value, cbm: $('cbm').value, hbl: $('hbl').value, rate: $('rate').value, fsc: $('fsc').value,
      });
      msg(''); render();
    } catch (e) { msg('❌ ' + e.message); }
  }

  function run() {
    const idx = result.lines.map((l, i) => i).filter((i) => !result.lines[i].off && !saved.has(i));
    runIdx = idx;
    msg('Đang chạy... đừng bấm vào FMS.');
    window.postMessage({ src: 'srfms-panel', cmd: 'run', payload: {
      customer: result.customer, rate: result.rate,
      lines: idx.map((i) => { const { baseRef, ...l } = result.lines[i]; return l; }) } }, '*');
  }
  let runIdx = [];
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || m.src !== 'srfms-filler') return;
    if (m.type === 'progress') msg(`(${m.i + 1}/${m.n}) ${m.text}`);
    if (m.type === 'saved') { saved.add(runIdx[m.i]); render(); msg(`(${m.i + 1}) ✔ ${m.code} – ${m.sec}s (${m.how})`); if (m.unsure) msg('(' + (m.i + 1) + ') Đã bấm Save ' + m.code + ' – lưới chưa cập nhật, nhớ kiểm tra lại cuối job.'); }
    if (m.type === 'need') { msg(m.text); $('run').textContent = '▶ Tiếp tục'; }
    if (m.type === 'error' || m.type === 'done') { msg(m.text); render(); }
  });

  $('fab').onclick = () => { const b = $('box'); b.style.display = b.style.display === 'block' ? 'none' : 'block'; };
  $('x').onclick = () => ($('box').style.display = 'none');
  $('route').onchange = () => { fillShippers(); result = null; render(); };
  $('shipper').onchange = () => { fillScopes(); result = null; render(); };
  $('calc').onclick = calc;
  $('sync').onclick = async () => {
    msg('Đang đồng bộ...');
    const r = await chrome.runtime.sendMessage({ cmd: 'sync' });
    msg(r.ok ? `✅ ${r.routes} luồng, ${r.fees} dòng giá` : '❌ ' + r.error);
    loadRules();
  };
  $('getRate').onclick = async () => {
    msg('Đang lấy tỷ giá VCB...');
    const r = await chrome.runtime.sendMessage({ cmd: 'rate' });
    if (r.ok) { $('rate').value = r.rate; msg('Tỷ giá bán VCB: ' + fmt(r.rate) + (r.time ? ' (cập nhật ' + r.time + ')' : '')); }
    else msg('❌ ' + r.error);
  };
  loadRules();
})();
