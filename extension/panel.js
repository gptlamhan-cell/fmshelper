// ============================================================
// BẢNG ĐIỀU KHIỂN (nút cam trên FMS): nhập thông tin lô → tính giá → xem trước → Chạy.
// ============================================================
(function () {
  if (window.top !== window) return;
  const E = self.FmsEngine, K = self.FmsConsol;
  let rules = null, result = null, saved = new Set();

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
*{box-sizing:border-box;font:13px system-ui,Segoe UI,Arial}
#fab{background:#e8701a;color:#fff;border:0;border-radius:24px;padding:10px 16px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px #0004}
#box{display:none;width:640px;max-height:82vh;overflow:auto;background:#fffaf0;border:2px solid #e8701a;border-radius:10px;box-shadow:0 4px 18px #0005;margin-bottom:8px}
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
.tabs{display:flex;background:#fde3c4}.tabs button{flex:1;border:0;background:transparent;padding:7px;font-weight:700;color:#7a3a00;cursor:pointer}
.tabs button.on{background:#fffaf0;border-bottom:3px solid #e8701a}
h4{margin:10px 0 2px;color:#bf1f1f;font-size:12px}
.net{margin-top:8px;padding:8px;background:#ffd94d;color:#bf1f1f;font-weight:700;border-radius:6px}
.need{margin-top:6px;padding:6px 8px;background:#ffe1e1;border-radius:6px;font-size:12px}
#ask{display:none;margin-top:8px;padding:8px;background:#fff0d6;border:2px solid #e8701a;border-radius:6px}
</style>
<div id="box">
  <div class="hd"><span>🟠 SUN-REIGN – Nhập giá FMS</span><span><label style="color:#fff;font-size:12px;margin-right:8px;cursor:pointer"><input type="checkbox" id="quick" style="width:auto;vertical-align:middle" checked> ⚡ Quick New</label><button id="sync" title="Đồng bộ luật giá">↻</button><button id="x">✕</button></span></div>
  <div class="tabs"><button id="tabS" class="on">💰 Lô thường</button><button id="tabK">📦 Lô gom hàng</button></div>
  <div class="bd" id="kbox" style="display:none">
    <div class="grid">
      <div><label>Luồng</label><select id="k_route"></select></div>
      <div><label>Cảng đi (POL)</label><select id="k_pol"></select></div>
      <div><label>Kiểu lô</label><select id="k_mode"></select></div>
      <div><label>Job</label><input id="k_job" placeholder="tự đọc từ FMS"></div>
      <div><label>Số 20'DC</label><input id="k_c20" type="number" value="0" min="0"></div>
      <div><label>Số 40'HQ</label><input id="k_c40" type="number" value="1" min="0"></div>
      <div><label>FSC %</label><input id="k_fsc" type="number" step="0.1" min="0"></div>
      <div><label>Tỷ giá bán VCB</label><input id="k_rate" type="number"></div>
    </div>
    <button class="btn" id="k_read">📥 Đọc HBL từ FMS</button>
    <button class="btn" id="k_getRate">Lấy tỷ giá VCB</button>
    <button class="btn" id="k_calc">Tính (B) − (C)</button>
    <div id="k_hbl"></div>
    <div id="k_out"></div>
  </div>
  <div class="bd" id="sbox">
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
    <div id="multi" style="display:none;margin-top:8px;padding:6px 8px;background:#fff0d6;border-radius:6px">
      <div class="small"><b>🔁 CHẠY CẢ LUỒNG</b> – tick các khách thu tiền trong job này:</div>
      <div id="mlist"></div>
      <button class="btn red" id="mcalc">🔁 Tính cả luồng</button>
    </div>
    <div id="out"></div>
  </div>
  <div class="bd" style="padding-top:0"><div class="small" id="syncInfo"></div><div id="msg"></div><div id="ask"></div></div>
</div>
<button id="fab">💰 Nhập giá</button>`;
  const $ = (id) => root.getElementById(id);
  // Template Fee Group cho Quick New: lấy từ CAI_DAT (QUICK_NEW_TEMPLATE), mặc định VN20/LYY - CONSOL LCC
  const qnTemplate = () => (rules && E.settings(rules).QUICK_NEW_TEMPLATE) || 'VN20/LYY';
  function esc(t) { return String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  const fmt = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const msg = (t) => { $('msg').style.display = t ? 'block' : 'none'; $('msg').textContent = t || ''; };

  async function loadRules() {
    const s = await chrome.storage.local.get(['rules', 'syncedAt']);
    rules = s.rules || null;
    $('syncInfo').textContent = rules ? 'Luật giá đồng bộ lúc ' + new Date(s.syncedAt).toLocaleString('vi-VN') : 'Chưa có luật giá – bấm ↻';
    const st = rules ? E.settings(rules) : {};
    if (st.FSC !== undefined && st.FSC !== '') { $('fsc').value = st.FSC; $('k_fsc').value = st.FSC; }
    fillConsolRoutes();
    $('route').innerHTML = rules ? E.listRoutes(rules).map((r) => `<option value="${r.id}">${r.id}</option>`).join('') : '';
    fillShippers();
  }
  function fillShippers() {
    const list = rules ? E.listShippers(rules, $('route').value) : [];
    const must = rules && E.shipperRequired(rules, $('route').value);
    $('shipper').innerHTML = (must ? '<option value="">— chọn shipper —</option>' : '<option value="">(chung)</option>') +
      list.map((s) => `<option value="${s.id}" title="${esc(s.name)}">${s.id}</option>`).join('');
    if (list.length === 1) $('shipper').value = list[0].id; // chỉ 1 shipper → chọn sẵn
    fillScopes(); fillMulti();
  }
  // Danh sách khách (dòng KHACH) của luồng; tick sẵn theo cột chay_ca_luong
  function fillMulti() {
    const route = $('route').value;
    const ks = rules ? (rules.KHACH || []).filter((k) => String(k.ma_luong).toUpperCase() === route && String(k.shipper || '').trim()) : [];
    $('multi').style.display = ks.length > 1 ? 'block' : 'none';
    $('mlist').innerHTML = ks.map((k) => `<label style="display:inline-block;margin:4px 10px 0 0;font-size:12px;color:#3a1a00">
      <input type="checkbox" data-mk="${String(k.shipper).toUpperCase()}" style="width:auto" ${String(k.chay_ca_luong || '').trim() ? 'checked' : ''}>
      ${String(k.shipper).toUpperCase()} <span class="small">(${k.ma_fms || '?'} · ${k.tien_te || ''})</span></label>`).join('');
  }
  function fillScopes() {
    const scopes = (rules ? E.listScopes(rules, $('route').value, $('shipper').value) : []).filter((x) => !/VÀO OPL/.test(x));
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
    if (k === 'on') { l.off = !el.checked; if (l.pctBase) l.userOff = l.off; }
    else if (k === 'unit') l.unit = el.value.trim();
    else {
      l[k] = E.num(el.value);
      if (k === 'price' && l.optional) l.off = l.price == null; // điền giá dòng tuỳ chọn → tự tick
      if (l[k] != null && /^(Nhập giá|Thiếu giá|Thiếu tỷ giá)/.test(l.need) && l.price != null && (l.mode !== 'CVT' || result.rate)) l.need = '';
    }
    E.applyPct(result.lines); recalcTotals(); render();
  }
  function recalcTotals() {
    const t = { USD: 0, VND: 0 };
    result.lines.forEach((l) => {
      if (l.off || l.price == null || l.qty == null) return;
      if (l.mode === 'USD') t.USD += l.price * l.qty;
      else if (l.mode === 'CVT') t.VND += Math.round(Math.round(Number((l.price * result.rate).toPrecision(12))) * Number(Math.round(Number(l.qty) + 'e2') + 'e-2'));
      else t.VND += l.price * l.qty;
    });
    result.totals = t;
  }

  function calc() {
    if (!rules) return msg('Chưa có luật giá. Bấm ↻ để đồng bộ.');
    if (E.shipperRequired(rules, $('route').value) && !$('shipper').value) return msg('⚠️ Luồng này có nhiều khách – hãy chọn Shipper.');
    try {
      saved = new Set(); mres = null;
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
    window.postMessage({ src: 'srfms-panel', cmd: 'run', payload: { quick: $('quick').checked, template: qnTemplate(),
      customer: result.customer, rate: result.rate,
      lines: idx.map((i) => { const { baseRef, ...l } = result.lines[i]; return l; }) } }, '*');
  }
  let runIdx = [];
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || m.src !== 'srfms-filler') return;
    if (m.type === 'hbl') return onHbl(m);
    if (krun) return onConsolMsg(m);
    if (m.type === 'progress') msg(`(${m.i + 1}/${m.n}) ${m.text}`);
    if (m.type === 'saved') { saved.add(runIdx[m.i]); render(); msg(`(${m.i + 1}) ✔ ${m.code} – ${m.sec}s (${m.how})`); if (m.unsure) msg('(' + (m.i + 1) + ') Đã bấm Save ' + m.code + ' – lưới chưa cập nhật, nhớ kiểm tra lại cuối job.'); }
    if (m.type === 'need') { msg(m.text); $('run').textContent = '▶ Tiếp tục'; }
    if (m.type === 'error' || m.type === 'done') { msg(m.text); render(); }
  });

  $('fab').onclick = () => { const b = $('box'); b.style.display = b.style.display === 'block' ? 'none' : 'block'; };
  $('x').onclick = () => ($('box').style.display = 'none');
  $('route').onchange = () => { fillShippers(); result = null; mres = null; render(); };
  $('shipper').onchange = () => { fillScopes(); result = null; render(); };
  $('calc').onclick = calc;
  $('sync').onclick = async () => {
    msg('Đang đồng bộ...');
    const r = await chrome.runtime.sendMessage({ cmd: 'sync' });
    msg(r.ok ? `✅ ${r.routes} luồng · ${r.customers} khách · ${r.fees} dòng giá` : '❌ ' + r.error);
    loadRules();
  };
  $('getRate').onclick = async () => {
    msg('Đang lấy tỷ giá VCB...');
    const r = await chrome.runtime.sendMessage({ cmd: 'rate' });
    if (r.ok) { $('rate').value = r.rate; msg('Tỷ giá bán VCB: ' + fmt(r.rate) + (r.time ? ' (cập nhật ' + r.time + ')' : '')); }
    else msg('❌ ' + r.error);
  };

  // =================== 🔁 CHẠY CẢ LUỒNG ===================
  let mres = null; // [{ shipper, res }]
  function mcalc() {
    if (!rules) return msg('Chưa có luật giá – bấm ↻');
    const ids = [...root.querySelectorAll('[data-mk]')].filter((x) => x.checked).map((x) => x.dataset.mk);
    if (!ids.length) return msg('⚠️ Hãy tick ít nhất 1 khách');
    const route = $('route').value, errs = [];
    mres = [];
    for (const sid of ids) {
      // loại hàng: dùng loại đang chọn nếu khách có, không thì loại đầu tiên của khách
      const sc = E.listScopes(rules, route, sid).filter((x) => !/VÀO OPL/.test(x));
      const scope = sc.includes($('scope').value) ? $('scope').value : (sc[0] || '');
      try {
        const res = E.calculate(rules, { route, shipper: sid, scope, c20: $('c20').value, c40: $('c40').value, sets: $('sets').value,
          cbm: $('cbm').value, hbl: $('hbl').value, rate: $('rate').value, fsc: $('fsc').value });
        mres.push({ shipper: sid, scope, res });
      } catch (e) { errs.push(sid + ': ' + e.message); }
    }
    result = null; render();
    msg(errs.length ? '❌ ' + errs.join('\n') : '');
    renderMulti();
  }
  function mTotals(r) {
    const t = { USD: 0, VND: 0 };
    r.lines.forEach((l) => {
      if (l.off || l.price == null || l.qty == null) return;
      if (l.mode === 'USD') t.USD += l.price * l.qty;
      else if (l.mode === 'CVT') t.VND += Math.round(Math.round(Number((l.price * r.rate).toPrecision(12))) * Number(Math.round(Number(l.qty) + 'e2') + 'e-2'));
      else t.VND += l.price * l.qty;
    });
    return t;
  }
  function renderMulti() {
    if (!mres) { $('out').innerHTML = ''; return; }
    let blocked = false;
    const html = mres.map((g, gi) => {
      const r = g.res, c = r.customer;
      const rows = r.lines.map((l, i) => {
        if (!l.off && (l.need || l.price == null)) blocked = true;
        return `<tr class="${l.need ? 'need' : ''}">
        <td><input type="checkbox" data-g="${gi}" data-k="on" data-i="${i}" ${l.off ? '' : 'checked'} style="width:auto"></td>
        <td>${l.code} ${l.name || l.label}</td>
        <td><input data-g="${gi}" data-k="price" data-i="${i}" value="${l.price ?? ''}"> ${l.priceCur}</td>
        <td><input data-g="${gi}" data-k="qty" data-i="${i}" value="${l.qty ?? ''}" style="width:50px"></td>
        <td><input data-g="${gi}" data-k="unit" data-i="${i}" value="${l.unit}" style="width:62px"></td>
        <td>${l.vat == null ? '–' : l.vat + '%'}</td><td class="small">${l.need || l.note || ''}</td></tr>`;
      }).join('');
      const t = mTotals(r);
      return `<h4>${gi + 1}. ${esc(g.shipper)} – ${c.code} ${esc(c.name)} · ${c.currency} · ${c.accType}${g.scope ? ' · ' + esc(g.scope) : ''}</h4>
        <table><tr><th></th><th>Phí</th><th>Đơn giá</th><th>Qty</th><th>Unit</th><th>VAT</th><th>Ghi chú</th></tr>${rows}</table>
        <div class="tot">Tổng ${esc(g.shipper)}: ${t.USD ? 'USD ' + fmt(t.USD) + ' ' : ''}${t.VND ? 'VND ' + fmt(t.VND) : ''}</div>`;
    }).join('');
    $('out').innerHTML = html + `<button class="btn red" id="mrun" ${blocked ? 'disabled' : ''}>▶ Chạy cả luồng (${mres.length} khách, lần lượt)</button>
      <button class="btn" id="mstop">⏸ Dừng</button>`;
    root.querySelectorAll('[data-g]').forEach((el) => el.addEventListener('change', (e) => {
      const g = mres[+el.dataset.g].res, l = g.lines[+el.dataset.i], k = el.dataset.k;
      if (k === 'on') { l.off = !el.checked; if (l.pctBase) l.userOff = l.off; }
      else if (k === 'unit') l.unit = el.value.trim();
      else {
        l[k] = E.num(el.value);
        if (k === 'price' && l.optional) l.off = l.price == null;
        if (l[k] != null && /^(Nhập giá|Thiếu giá|Thiếu tỷ giá)/.test(l.need) && l.price != null && (l.mode !== 'CVT' || g.rate)) l.need = '';
      }
      E.applyPct(g.lines); renderMulti();
    }));
    $('mrun').onclick = () => {
      const groups = mres.map((g) => ({ label: g.shipper, customer: g.res.customer, rate: g.res.rate,
        lines: g.res.lines.filter((l) => !l.off).map(({ baseRef, ...l }) => l), done: 0 })).filter((g) => g.lines.length);
      krun = { groups, gi: 0, opl: null, phase: 'fob', multi: true };
      nextGroup();
    };
    $('mstop').onclick = () => window.postMessage({ src: 'srfms-panel', cmd: 'stop' }, '*');
  }
  $('mcalc').onclick = mcalc;

  // =================== 📦 LÔ GOM HÀNG ===================
  let ksplit = 'auto', kinfo = {};
  let kres = null, khbls = [], kmanual = {}, koff = {}, kfob = {}, ksheet = null, krun = null;
  const resetEdits = () => { kmanual = {}; koff = {}; kfob = {}; };
  const setTab = (k) => {
    $('kbox').style.display = k ? 'block' : 'none'; $('sbox').style.display = k ? 'none' : 'block';
    $('tabK').className = k ? 'on' : ''; $('tabS').className = k ? '' : 'on';
  };
  function fillConsolRoutes() {
    const ids = rules ? [...new Set((rules.CONSOL_PHI || []).map((r) => String(r.ma_luong || '').toUpperCase()).filter(Boolean))] : [];
    $('k_route').innerHTML = ids.map((x) => `<option>${x}</option>`).join('');
    fillPols();
  }
  function fillPols() {
    const r = $('k_route').value;
    const pols = rules ? [...new Set((rules.CONSOL_PHI || []).filter((x) => String(x.ma_luong).toUpperCase() === r).map((x) => String(x.pol || '').toUpperCase()).filter(Boolean))] : [];
    $('k_pol').innerHTML = pols.map((x) => `<option>${x}</option>`).join('');
    fillModes();
  }
  function fillModes() {
    const ms = rules ? K.listModes(rules, $('k_route').value, $('k_pol').value) : [];
    const label = { 'CFS-CY': 'CFS-CY (đóng cont gom)', LCL: 'LCL (CFS-CFS, hàng lẻ)' };
    $('k_mode').innerHTML = (ms.length ? ms : ['CFS-CY']).map((x) => `<option value="${x}">${label[x] || x}</option>`).join('');
  }
  const shipOpts = () => rules ? E.listShippers(rules, $('k_route').value) : [];
  const termOf = (sid) => {
    const k = (rules.KHACH || []).find((x) => String(x.ma_luong).toUpperCase() === $('k_route').value && String(x.shipper || '').toUpperCase() === sid);
    return k ? (String(k.dieu_kien || '').toUpperCase() || 'FOB') : '';
  };
  function renderHbl() {
    const opts = shipOpts();
    const rows = khbls.map((h, i) => `<tr class="${h.shipper ? '' : 'need'}">
      <td>${esc(h.hbl)}</td><td class="small">${esc(h.remark)}</td>
      <td><select data-h="${i}" style="width:150px"><option value="">— chọn —</option>${opts.map((o) => `<option value="${o.id}" ${o.id === h.shipper ? 'selected' : ''}>${esc(o.id)}</option>`).join('')}</select></td>
      <td>${termOf(h.shipper)}</td><td>${h.pkgs}</td><td>${fmt(h.kgs)}</td>
      <td><input data-c="${i}" value="${h.cbm}" style="width:62px"></td></tr>`).join('');
    const inf = [['mbl', 'MBL'], ['carrier', 'Hãng tàu'], ['vessel', 'Tàu'], ['voyage', 'Chuyến'], ['etd', 'ETD'], ['eta', 'ETA'], ['pol', 'POL'], ['pod', 'POD'], ['cntrNo', 'Số cont']];
    const infHtml = khbls.length ? `<h4>THÔNG TIN LÔ <span class="small">(đọc từ FMS – sửa được)</span></h4><div class="grid">${inf.map(([k, t]) =>
      `<div><label>${t}</label><input data-inf="${k}" value="${esc(kinfo[k] || '')}" ${kinfo[k] ? '' : 'placeholder="không thấy – nhập tay"'}></div>`).join('')}</div>` : '';
    $('k_hbl').innerHTML = infHtml + (khbls.length ? `<h4>A. HBL LIST (${khbls.length} HBL)</h4><table><tr><th>HBL</th><th>Remark</th><th>Shipper</th><th>Term</th><th>Kiện</th><th>KGS</th><th>CBM</th></tr>${rows}</table>` : '');
    root.querySelectorAll('[data-inf]').forEach((el) => el.onchange = () => { kinfo[el.dataset.inf] = el.value.trim(); ksheet = null; renderConsol(); });
    root.querySelectorAll('[data-h]').forEach((el) => el.onchange = () => { khbls[+el.dataset.h].shipper = el.value; kres = null; renderHbl(); renderConsol(); });
    root.querySelectorAll('[data-c]').forEach((el) => el.onchange = () => { khbls[+el.dataset.c].cbm = E.num(el.value) || 0; kres = null; renderConsol(); });
  }
  function onHbl(m) {
    if (!m.ok) return msg('❌ ' + m.error);
    $('k_job').value = m.job || $('k_job').value;
    kinfo = m.info || {};
    // tự chọn POL theo cảng đi đọc từ FMS
    const polCode = /HAI\s*PHONG/i.test(kinfo.pol || '') ? 'HPH' : /HO\s*CHI\s*MINH|HOCHIMINH|CAT\s*LAI|SAIGON/i.test(kinfo.pol || '') ? 'HCM' : /DA\s*NANG/i.test(kinfo.pol || '') ? 'DAD' : '';
    if (polCode && polCode !== $('k_pol').value && [...$('k_pol').options].some((o) => o.value === polCode)) { $('k_pol').value = polCode; $('k_pol').onchange && $('k_pol').onchange(); }
    if (kinfo.c20 + kinfo.c40 > 0) { $('k_c20').value = kinfo.c20; $('k_c40').value = kinfo.c40; }
    khbls = m.rows.map((r) => ({ ...r, shipper: K.matchShipper(rules, $('k_route').value, r.remark) }));
    const miss = khbls.filter((h) => !h.shipper).length;
    msg(`📥 Đọc ${khbls.length} HBL của ${m.job || 'job'}` + (miss ? ` – ${miss} HBL chưa nhận ra shipper, hãy chọn tay (ô đỏ)` : ' – đã nhận ra đủ shipper'));
    kres = null; ksheet = null; resetEdits(); renderHbl(); renderConsol();
  }
  function kcalc(keepSheet) {
    if (!rules) return msg('Chưa có luật giá – bấm ↻');
    if (!khbls.length) return msg('Chưa có HBL – bấm "Đọc HBL từ FMS"');
    kres = K.calcConsol(rules, { route: $('k_route').value, pol: $('k_pol').value, mode: $('k_mode').value, c20: $('k_c20').value, c40: $('k_c40').value,
      fsc: $('k_fsc').value, rate: $('k_rate').value, hbls: khbls, manual: kmanual, off: koff, fobEdits: kfob, split: ksplit });
    if (keepSheet !== true) { ksheet = null; msg(''); }
    renderConsol();
  }
  function renderConsol() {
    if (!kres) { $('k_out').innerHTML = ''; return; }
    const B = kres.B.map((l) => `<tr class="${l.price == null && !l.off ? 'need' : ''}" style="${l.off ? 'opacity:.45' : ''}">
      <td><input type="checkbox" data-bo="${esc(l.key)}" style="width:auto" ${l.off ? '' : 'checked'}></td><td>${esc(l.label)}${l.optional ? ' <span class="small">(tuỳ chọn)</span>' : ''}</td>
      <td><input data-m="${esc(l.key)}" value="${l.price ?? ''}" ${l.pctOfKeys ? 'disabled' : ''} style="width:80px"></td>
      <td>${fmt(l.qty)}</td><td>${l.unit}</td><td><b>${l.off ? '–' : fmt(l.amount)}</b></td><td class="small">${esc(l.note)}</td></tr>`).join('');
    const C = kres.C.map((c) => {
      const run = kres.fobRuns.find((f) => f.shipper === c.shipper);
      const det = run ? run.lines.map((l, i) => `<tr style="${l.off ? 'opacity:.45' : ''}"><td></td>
        <td colspan="2"><input type="checkbox" data-fo="${esc(c.shipper)}|${i}" style="width:auto" ${l.off ? '' : 'checked'}> ${esc(l.code)} ${esc(l.label || l.name)}${l.optional ? ' <span class="small">(tuỳ chọn)</span>' : ''}</td>
        <td><input data-fp="${esc(c.shipper)}|${i}" value="${l.price ?? ''}" ${l.pctBase ? 'disabled' : ''} style="width:70px"> ${l.priceCur}</td>
        <td>× ${fmt(l.qty)} ${esc(l.unit)}</td><td class="small">${esc(l.need || l.note || '')}</td></tr>`).join('') : '';
      return `<tr><td><b>${esc(c.shipper)}</b> <span class="small">${esc(c.term)}</span></td><td>${fmt(c.cbm)}</td><td>${fmt(c.perCbm)}</td><td>${fmt(c.perSet)}</td><td><b>${fmt(c.total)}</b></td><td class="small">${esc(c.note)}</td></tr>${det}`;
    }).join('');
    // vấn đề chặn: thiếu giá B, thiếu mã phí/mã khách ở dòng FMS của shipper FOB
    const needs = [...kres.need];
    kres.fobRuns.forEach((f) => f.lines.forEach((l) => { if (l.need && !l.off) needs.push(`${f.shipper}: ${l.label || l.code} – ${l.need}`); }));
    if (!E.num($('k_rate').value) && kres.fobRuns.length) needs.push('Thiếu tỷ giá VCB (để nhập VND cho shipper FOB)');
    kres.blockers = [...new Set(needs)];
    const net = kres.net, opr = kres.oplRun, o = opr && opr.lines[0];
    $('k_out').innerHTML = `
      <h4>B. COST TO OPL (USD) – ${esc(kres.mode)}</h4><table><tr><th></th><th>Phí</th><th>Đơn giá</th><th>Qty</th><th>Unit</th><th>Thành tiền</th><th>Cơ sở</th></tr>${B}
      <tr><td></td><td><b>SUBTOTAL (B)</b></td><td></td><td></td><td></td><td><b>${fmt(kres.totalB)}</b></td><td></td></tr></table>
      ${C ? `<h4>C. THU HỘ – shipper FOB (trừ khỏi B)</h4><table><tr><th>Shipper</th><th>CBM</th><th>USD/CBM</th><th>Theo bộ</th><th>Tổng</th><th>Cơ sở</th></tr>${C}
      <tr><td><b>TOTAL (C)</b></td><td></td><td></td><td></td><td><b>${fmt(kres.totalC)}</b></td><td></td></tr></table>` : ''}
      <div class="net">NET = (B) − (C) = USD ${fmt(net)} → ${net >= 0 ? 'AR thu' : 'AP trả'} OPLTXG · ${opr && opr.split ? `tách ${opr.lines.length} dòng phí (tổng ${fmt(opr.splitTotal)})` : `1 dòng OCEAN FREIGHT (${o ? o.unit : ''})`}</div>
      ${opr ? `<div class="small" style="margin:4px 0">Cách nhập OPL: <select id="k_split" style="width:auto">
        <option value="auto" ${ksplit === 'auto' ? 'selected' : ''}>Tự động</option>
        <option value="split" ${ksplit === 'split' ? 'selected' : ''} ${opr.canSplit ? '' : 'disabled'}>Tách từng dòng phí</option>
        <option value="single" ${ksplit === 'single' ? 'selected' : ''}>Gom 1 dòng O/F</option></select>
        ${opr.canSplit ? '' : ' <i>(có shipper thu hộ hoặc NET âm → chỉ gom 1 dòng)</i>'}
        ${opr.split && Math.abs(opr.splitTotal - net) >= 0.01 ? ` <b style="color:#bf1f1f">⚠️ tổng tách ${fmt(opr.splitTotal)} lệch NET do làm tròn Qty 2 số lẻ</b>` : ''}</div>` : ''}
      ${kres.blockers.length ? `<div class="need">⚠️ Cần xử lý trước:<br>• ${kres.blockers.map(esc).join('<br>• ')}</div>` : ''}
      <button class="btn" id="k_sheet" ${kres.need.length ? 'disabled' : ''}>① Tạo sheet COST</button>
      <button class="btn red" id="k_run" ${ksheet && !kres.blockers.length ? '' : 'disabled'}>② Nhập FMS (shipper FOB → OPL)</button>
      ${ksheet ? `<div class="small">✅ Đã tạo sheet: <a href="${ksheet.url}" target="_blank">${esc(ksheet.name)}</a> (NET trên sheet: ${fmt(ksheet.net)})</div>` : ''}`;
    root.querySelectorAll('[data-m]').forEach((el) => el.onchange = () => {
      const v = E.num(el.value); kmanual[el.dataset.m] = v;
      const l = kres.B.find((x) => x.key === el.dataset.m);
      if (l && l.optional) koff[l.key] = v == null; // điền giá dòng tuỳ chọn → tự tick
      kcalc();
    });
    root.querySelectorAll('[data-bo]').forEach((el) => el.onchange = () => { koff[el.dataset.bo] = !el.checked; kcalc(); });
    root.querySelectorAll('[data-fo]').forEach((el) => el.onchange = () => { const k = el.dataset.fo; kfob[k] = { ...(kfob[k] || {}), off: !el.checked }; kcalc(); });
    root.querySelectorAll('[data-fp]').forEach((el) => el.onchange = () => {
      const k = el.dataset.fp, v = E.num(el.value);
      kfob[k] = { ...(kfob[k] || {}), price: v }; if (v != null) kfob[k].off = false; // điền giá → tự tick
      kcalc();
    });
    if ($('k_split')) $('k_split').onchange = () => { ksplit = $('k_split').value; kcalc(true); };
    $('k_sheet').onclick = () => makeSheet(false);
    $('k_run').onclick = startConsolRun;
  }
  async function makeSheet(overwrite, altName) {
    const st = E.settings(rules), route = $('k_route').value, pol = $('k_pol').value;
    const link = st['SHEET_' + route];
    if (!link) return msg('❌ Chưa có link file luồng: thêm dòng SHEET_' + route + ' vào tab CAI_DAT');
    const job = ($('k_job').value || '').toUpperCase();
    if (!job) return msg('❌ Chưa có số job');
    const c20 = +$('k_c20').value || 0, c40 = +$('k_c40').value || 0;
    const cont = [c20 ? c20 + '×20DC' : '', c40 ? c40 + '×40HQ' : ''].filter(Boolean).join(' + ');
    const polName = { HCM: 'HOCHIMINH', HPH: 'HAIPHONG', DAD: 'DANANG' }[pol] || pol;
    const pod = st['POD_' + route] || (kinfo.pod || '').replace(/,.*$/, '');
    const isLcl = kres.mode === 'LCL';
    const name = altName || ((isLcl ? '[LCL] ' : '') + 'COST ' + pol + ' ' + job.replace(/^VN\d{2}[A-Z]/, ''));
    const data = {
      sheetUrl: link, name, overwrite,
      title: `COST TO OPL — ${job} | ${isLcl ? 'LCL CFS-CFS ' + kres.totCBM + ' CBM' : 'CFS-CY CONSOL ' + cont} | ${polName}${pod ? ' → ' + pod : ''}`,
      info: [['JOB', job, 'CONTAINER', cont], ['MBL', kinfo.mbl || '', 'CARRIER', kinfo.carrier || ''],
        ['VESSEL / VOY', [kinfo.vessel, kinfo.voyage].filter(Boolean).join(' / '), 'POL → POD', [kinfo.pol, kinfo.pod].filter(Boolean).join(' → ')],
        ['ETD', kinfo.etd || '', 'ETA', kinfo.eta || ''],
        ['CONTAINER NO', kinfo.cntrNo || '', 'HBL', khbls.length],
        ['TOTAL CBM', kres.totCBM, 'TOTAL KGS', kres.totKGS], ['FSC', ($('k_fsc').value || 0) + '%', '', '']],
      hbls: khbls.map((h) => ({ hbl: h.hbl, shipper: h.shipper, term: termOf(h.shipper), pkgs: h.pkgs, kgs: h.kgs, cbm: h.cbm })),
      B: kres.B.filter((l) => !l.off).map((l, _, arr) => ({ key: l.key, label: l.label, price: l.price, qty: l.qty, qtyF: l.qtyF, unit: l.unit, lo: l.lo, hi: l.hi, note: l.note, pct: l.pct,
        pctOfKeys: l.pctOfKeys && l.pctOfKeys.filter((k) => arr.some((x) => x.key === k)) })),
      C: kres.C.map((c) => ({ name: c.name || c.shipper, idx: c.idx, perCbm: c.perCbm, perSet: c.perSet, note: c.note })),
    };
    msg('Đang tạo sheet ' + name + '...');
    const r = await chrome.runtime.sendMessage({ cmd: 'cost', data });
    if (!r.ok && r.exists) {
      return ask(`Sheet "${name}" đã có trong file luồng.`, [['Tạo bản mới "' + name + ' (2)"', () => makeSheet(false, name + ' (2)')],
        ['Ghi đè bản cũ', () => makeSheet(true, name)], ['Huỷ', () => msg('Đã huỷ tạo sheet')]]);
    }
    if (!r.ok) return msg('❌ ' + r.error);
    ksheet = r;
    const diff = Math.abs((Number(r.net) || 0) - kres.net);
    if (!Number.isFinite(Number(r.net)) || r.net === '') return msg(`❌ Sheet ${name} bị lỗi công thức (NET = ${r.net}). Hãy dán Code.gs mới + tạo phiên bản triển khai mới rồi tạo lại sheet (chọn Ghi đè).`);
    msg(diff < 0.01 ? `✅ Đã tạo ${name}. NET trên sheet khớp: USD ${fmt(r.net)}` : `⚠️ Đã tạo ${name} nhưng NET trên sheet (${fmt(r.net)}) khác extension (${fmt(kres.net)}) – kiểm tra lại trước khi nhập FMS`);
    if (diff >= 0.01) ksheet = null;
    renderConsol();
  }
  function ask(text, buttons) {
    const a = $('ask'); a.style.display = 'block';
    a.innerHTML = `<div>${esc(text)}</div>` + buttons.map((b, i) => `<button class="btn ${i ? '' : 'red'}" data-a="${i}">${esc(b[0])}</button>`).join('');
    a.querySelectorAll('[data-a]').forEach((el) => el.onclick = () => { a.style.display = 'none'; buttons[+el.dataset.a][1](); });
  }
  // Chạy tuần tự: từng shipper FOB (giữ form mở) → hỏi → OPL
  function startConsolRun() {
    const groups = kres.fobRuns.map((f) => ({ label: f.shipper, customer: f.customer, lines: f.lines.filter((l) => !l.off).map(({ baseRef, ...l }) => l), done: 0 }));
    krun = { groups, gi: 0, opl: { label: 'OPL', customer: kres.oplRun.customer, lines: kres.oplRun.lines, done: 0 }, phase: 'fob' };
    nextGroup();
  }
  function sendGroup(g, keepOpen) {
    msg(`▶ ${g.label}: nhập ${g.lines.length - g.done} dòng...`);
    const rate = g.rate != null ? g.rate : E.num($('k_rate').value);
    window.postMessage({ src: 'srfms-panel', cmd: 'run', payload: { quick: $('quick').checked, template: qnTemplate(), customer: g.customer, rate, lines: g.lines.slice(g.done), keepOpen } }, '*');
  }
  const keepOpenFor = (gi) => !!krun.opl || gi < krun.groups.length - 1; // còn khách sau → giữ form mở (bấm New)
  function nextGroup() {
    if (krun.phase === 'fob' && krun.gi < krun.groups.length) return sendGroup(krun.groups[krun.gi], keepOpenFor(krun.gi));
    if (!krun.opl) { msg(`✅ Xong cả luồng: ${krun.groups.map((g) => g.label + ' ' + g.lines.length + ' dòng').join(' · ')}. Bạn tự Create Accounts từng khách.`); krun = null; return; }
    krun.phase = 'ask';
    const o = krun.opl.lines[0], nL = krun.opl.lines.length;
    const what = nL > 1 ? `${nL} dòng phí AR thu OPLTXG (tổng USD ${fmt(krun.opl.lines.reduce((s, l) => s + l.price * l.qty, 0))})`
      : `dòng OCEAN FREIGHT ${o.ar ? 'AR thu' : 'AP trả'} OPLTXG = USD ${fmt(o.price)}`;
    ask(`${krun.groups.length ? 'Đã xong hết shipper FOB. ' : ''}Nhập ${what} luôn không?`, [
      ['Có, nhập OPL', () => { krun.phase = 'opl'; sendGroup(krun.opl, false); }],
      ['Để sau', () => { msg('Đã nhập xong shipper FOB. Dòng OPL chưa nhập (bấm ② lại sẽ hỏi lại).'); krun = null; }]]);
  }
  function onConsolMsg(m) {
    const g = krun.phase === 'opl' ? krun.opl : krun.groups[krun.gi];
    if (m.type === 'progress') msg(`${g.label} (${g.done + m.i + 1}/${g.lines.length}) ${m.text}`);
    if (m.type === 'saved') g.doneNow = (m.i + 1);
    if (m.type === 'done') {
      g.done = g.lines.length;
      if (krun.phase === 'opl') { msg('✅ Xong lô gom: đã nhập shipper FOB và dòng OPL. Bạn tự Create Accounts từng khách.'); krun = null; return; }
      krun.gi++; nextGroup();
    }
    if (m.type === 'error' || m.type === 'need') {
      g.done += g.doneNow || 0; g.doneNow = 0;
      const k = krun;
      ask(`${m.text}\n(${g.label}: đã lưu ${g.done}/${g.lines.length} dòng)`, [
        ['▶ Chạy tiếp', () => { krun = k; sendGroup(g, k.phase === 'opl' ? false : keepOpenFor(k.gi)); }],
        ['Dừng', () => { krun = null; msg('Đã dừng.'); }]]);
    }
    if (m.type === 'done' || m.type === 'saved') {} // đã xử lý
  }
  $('tabS').onclick = () => setTab(false);
  $('tabK').onclick = () => setTab(true);
  $('k_pol').onchange = () => { fillModes(); resetEdits(); kres = null; renderConsol(); };
  $('k_mode').onchange = () => { resetEdits(); kres = null; renderConsol(); };
  $('k_route').onchange = () => { resetEdits(); fillPols(); khbls = khbls.map((h) => ({ ...h, shipper: K.matchShipper(rules, $('k_route').value, h.remark) })); kres = null; renderHbl(); renderConsol(); };
  $('k_read').onclick = () => { msg('Đang đọc bảng HBL...'); window.postMessage({ src: 'srfms-panel', cmd: 'readHbl' }, '*'); };
  $('k_calc').onclick = kcalc;
  $('k_getRate').onclick = async () => {
    const r = await chrome.runtime.sendMessage({ cmd: 'rate' });
    if (r.ok) { $('k_rate').value = r.rate; msg('Tỷ giá bán VCB: ' + fmt(r.rate)); if (kres) kcalc(); } else msg('❌ ' + r.error);
  };
  chrome.storage.local.get('quick').then((x) => { if (x.quick === false) $('quick').checked = false; });
  $('quick').onchange = () => chrome.storage.local.set({ quick: $('quick').checked });
  loadRules();
})();
