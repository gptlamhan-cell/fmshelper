// ============================================================
// BỘ ĐIỀN FMS — chạy trong trang FMS (world MAIN) để dùng được ExtJS của FMS.
// Chỉ thao tác trên form "New fee" đang mở: điền ô, bấm nút. Không gọi API.
// v0.4: chờ bằng cách KIỂM TRA LIÊN TỤC (không chờ cố định), nhớ danh sách phí để chọn nhanh.
// ============================================================
(function () {
  if (window.top !== window) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const POLL = 40; // kiểm tra rất dày để không phí thời gian chờ
  let stopFlag = false;
  const feeCache = {}; // mã phí '006' → data của dòng trong bảng tra (id, no, name…)

  const say = (type, data) => window.postMessage({ src: 'srfms-filler', type, ...data }, '*');

  // Chờ đến khi cond() trả về giá trị "đúng", kiểm tra mỗi 120ms
  async function until(cond, timeout, label) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      let v;
      try { v = cond(); } catch (e) { if (/^FMS báo/.test(e.message)) throw e; }
      if (v) return v;
      await sleep(POLL);
    }
    if (label) throw new Error(label);
    return null;
  }

  function allWins(win = window, out = []) {
    out.push(win);
    for (const f of win.document.querySelectorAll('iframe')) {
      try { const w = f.contentWindow; if (w && w.document) allWins(w, out); } catch (_) {}
    }
    return out;
  }
  function field(w, name) {
    const a = w.Ext.ComponentQuery.query('[name=' + name + ']');
    return a.find((c) => c.isVisible && c.isVisible(true)) || a[0];
  }
  const rawOf = (f) => String((f && f.getRawValue()) || '').trim();
  function newFeeWin() {
    return allWins().find((w) => {
      try { return /\/fees\/new/.test(w.location.href) && w.Ext && field(w, 'fee_type_id'); } catch (_) { return false; }
    });
  }
  // Form sẵn sàng: trang tải xong, ExtJS sẵn sàng, ô Fee Name đã vẽ
  const readyWin = () => {
    const w = newFeeWin();
    if (!w || w.document.readyState !== 'complete' || !w.Ext.isReady) return null;
    const f = field(w, 'fee_type_id');
    return f && f.rendered && !f.disabled ? w : null;
  };
  const waitNewFee = () => until(readyWin, 15000, 'Không thấy form New fee (hãy mở job → Fees → New)');

  function setVal(w, name, v) {
    const f = field(w, name);
    if (!f) throw new Error('Không thấy ô ' + name);
    f.setValue(v);
    ['select', 'change', 'blur'].forEach((e) => { try { f.fireEvent(e, f, v); } catch (_) {} });
  }

  // Mở bảng tra, chờ dữ liệu tải xong, double-click dòng khớp. Đồng thời ghi nhớ danh sách phí.
  async function pickFromGrid(w, f, match, cacheFees) {
    if (!f || !f.openGrid) return false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { f.openGrid(); } catch (_) {}
      const hit = await until(() => {
        const grids = w.Ext.ComponentQuery.query('gridpanel').filter((g) => g.isVisible(true)).reverse();
        for (const g of grids) {
          const st = g.getStore();
          if (!st || st.isLoading() || !st.getCount()) continue;
          const idx = st.findBy(match);
          if (idx >= 0) return { g, st, idx };
        }
        return null;
      }, 6000);
      if (!hit) continue;
      if (cacheFees) hit.st.each((r) => { if (r.data && r.data.no != null) feeCache[String(r.data.no).padStart(3, '0')] = r.data; });
      const rec = hit.st.getAt(hit.idx);
      if (hit.g.ensureVisible) hit.g.ensureVisible(rec);
      await sleep(30);
      const view = hit.g.getView(); const tr = view.getNode(rec); const td = tr && tr.querySelector('td');
      hit.g.fireEvent('celldblclick', view, td, 0, rec, tr, hit.idx);
      return true;
    }
    return false;
  }

  // Chọn phí: thử chọn thẳng từ danh sách đã nhớ; kiểm tra chặt (đúng id + đúng chữ), không được thì mở bảng tra
  async function pickFee(w, code) {
    const f = field(w, 'fee_type_id');
    const okRaw = () => rawOf(f).startsWith(code);
    const d = feeCache[code];
    if (d && d.id != null) {
      try {
        f.setValue(d.id);
        ['select', 'change'].forEach((e) => { try { f.fireEvent(e, f, d.id); } catch (_) {} });
        if (String(f.getValue()) === String(d.id) && okRaw()) return 'nhanh';
      } catch (_) {}
      try { f.setValue(null); f.setRawValue(''); } catch (_) {}
    }
    const m = (r) => String(r.data.no).padStart(3, '0') === code;
    if (await pickFromGrid(w, f, m, true) && await until(okRaw, 2500)) return 'bảng tra';
    if (await pickFromGrid(w, f, m, true) && await until(okRaw, 2500)) return 'bảng tra';
    throw new Error('Không chọn được phí ' + code + ' – bấm Chạy để thử tiếp');
  }

  // Tìm dialog chứa iframe /fees/new → chỉ bấm nút BÊN TRONG dialog đó
  function dialogOf(w) {
    const iframeEl = w.frameElement; const P = w.parent;
    if (!iframeEl || !P || !P.Ext) return null;
    return P.Ext.ComponentQuery.query('window').filter((c) => c.isVisible(true) && c.el && c.el.dom.contains(iframeEl)).pop() || null;
  }
  function findBtn(w, text) {
    const hit = (b) => b.isVisible(true) && String(b.text || '').trim() === text;
    const dlg = dialogOf(w);
    return (dlg && dlg.query('button').find(hit)) || (w.Ext && w.Ext.ComponentQuery.query('button').find(hit)) || null;
  }
  function clickIn(w, text) {
    const b = findBtn(w, text);
    if (b && !b.disabled) { b.el.dom.click(); return true; }
    if (b) return false;
    const dlg = dialogOf(w);
    for (const r of [dlg && dlg.el.dom, w.document.body].filter(Boolean)) {
      const el = [...r.querySelectorAll('a,span,div,button,td')]
        .find((e) => e.children.length === 0 && e.textContent.trim() === text && e.offsetParent !== null);
      if (el) { el.click(); return true; }
    }
    return false;
  }
  function feeRowCount(w) {
    try {
      const P = w.parent; const dlg = dialogOf(w);
      const grids = P.Ext.ComponentQuery.query('gridpanel').filter((g) => g.isVisible(true) && !(dlg && dlg.el.dom.contains(g.el.dom)));
      const g = grids.find((g) => g.getColumns && g.getColumns().some((c) => /Fee Name/i.test(c.text || ''))) || grids[0];
      return g ? g.getStore().getCount() : -1;
    } catch (_) { return -1; }
  }
  function errorBox() {
    for (const w of allWins()) {
      try {
        const box = w.Ext && w.Ext.ComponentQuery.query('messagebox').find((m) => m.isVisible(true));
        if (box) return (box.msg && box.msg.getValue && box.msg.getValue()) || box.el.dom.innerText;
      } catch (_) {}
    }
    return '';
  }

  // Hộp thông báo "已保存 [ N ] 个费用" (đã lưu N phí) của FMS → trả về N; không phải thì null
  function savedCount(text) {
    const m = /已保存\s*\[?\s*(\d+)\s*\]?\s*个费用/.exec(String(text || '')) || /saved\s*\[?\s*(\d+)/i.exec(String(text || ''));
    return m ? +m[1] : null;
  }
  // Bấm OK để đóng hộp thông báo đang mở
  function closeMsgBox() {
    for (const w of allWins()) {
      try {
        const box = w.Ext && w.Ext.ComponentQuery.query('messagebox').find((m) => m.isVisible(true));
        if (!box) continue;
        const b = box.query('button').find((x) => x.isVisible(true) && /^(OK|确定|Yes)$/i.test(String(x.text || '').trim()));
        if (b) b.el.dom.click(); else box.close();
        return true;
      } catch (_) {}
    }
    return false;
  }

  async function ensureFeeObject(w, cust) {
    const f = field(w, 'fee_object_id');
    const ok = () => { const v = rawOf(f).toUpperCase(); return v && (v.includes(String(cust.code).toUpperCase()) || v.includes(String(cust.keyword).toUpperCase())); };
    if (ok()) return true;
    if (f.setRawValue) f.setRawValue(cust.keyword);
    const code = String(cust.code).toUpperCase();
    await pickFromGrid(w, f, (r) => JSON.stringify(r.data).toUpperCase().includes(code));
    return !!(await until(ok, 2500));
  }

  async function fillLine(w, line, cust, rate) {
    setVal(w, 'currency_type', cust.currency === 'USD' ? 1 : 7);
    setVal(w, 'account_type', cust.accType === 'Foreign Bill' ? 1 : cust.accType === 'Domestic Bill' ? 2 : 0);
    setVal(w, 'credit_debit_type', line.ar === false ? 0 : 1); // AR (AP khi NET âm)
    const how = await pickFee(w, line.code);

    if (line.mode === 'CVT') {
      setVal(w, 'original_usd_unit_price', line.price);
      setVal(w, 'original_usd_unit', line.qty);
      setVal(w, 'original_usd_exchange_rate', rate);
      if (!clickIn(w, 'cvt')) throw new Error('Không thấy nút cvt');
      await until(() => Number(field(w, 'unit_price').getValue()) > 0, 3000, 'cvt không ra giá VND (' + line.code + ')');
    } else {
      setVal(w, 'unit_price', line.price);
      setVal(w, 'unit', line.qty);
    }
    setVal(w, 'unit_desc', line.unit);
    if (line.vat > 0) {
      setVal(w, 'vat_tax_rate', line.vat);
      clickIn(w, 'calc');
      await sleep(60);
    } else {
      setVal(w, 'vat_tax_rate', ''); // VAT 0%: để trống, không bấm calc
    }
    return how;
  }

  async function run({ customer, lines, rate, keepOpen }) {
    stopFlag = false;
    const T0 = Date.now();
    let w = await waitNewFee();
    if (!(await ensureFeeObject(w, customer))) {
      say('need', { text: 'Chưa chọn được Fee Object ' + customer.code + '. Hãy chọn tay trong form rồi bấm "Tiếp tục".' });
      return;
    }
    for (let i = 0; i < lines.length; i++) {
      if (stopFlag) { say('error', { text: 'Đã dừng ở dòng ' + (i + 1) }); return; }
      const l = lines[i], t1 = Date.now();
      say('progress', { i, n: lines.length, text: 'Đang điền ' + l.code + ' ' + (l.name || '') });
      w = await waitNewFee();
      // An toàn: form phải TRỐNG phí (dòng mới), nếu không sẽ ghi đè dòng vừa lưu
      if (rawOf(field(w, 'fee_type_id'))) throw new Error('Form không phải dòng mới (đang có phí ' + rawOf(field(w, 'fee_type_id')) + '). Dừng để tránh ghi đè.');
      if (i > 0 && !(await ensureFeeObject(w, customer))) throw new Error('Mất Fee Object ở dòng ' + (i + 1));
      const how = await fillLine(w, l, customer, rate);

      const nb0 = findBtn(w, 'New');
      const newWasDisabled = !!(nb0 && nb0.disabled);
      if (!clickIn(w, 'Save')) throw new Error('Không thấy nút Save trong form New fee');
      // Chờ TỐI ĐA 1 giây: thoát sớm khi nút New sáng lên (đã lưu) hoặc có hộp lỗi
      let errText = '';
      await until(() => {
        errText = errorBox(); if (errText) return true;
        const nb = findBtn(w, 'New');
        return newWasDisabled && nb && !nb.disabled;
      }, 1000);
      if (errText) throw new Error('FMS báo: ' + errText.slice(0, 150) + ' (dòng ' + l.code + ')');
      say('saved', { i, code: l.code, sec: ((Date.now() - t1) / 1000).toFixed(1), how });

      if (i < lines.length - 1 || keepOpen) {
        // Bấm New ngay; nếu nút còn tắt (FMS đang lưu) thì chờ thêm, tối đa 3 giây
        const ok = await until(() => clickIn(w, 'New'), 3000);
        if (!ok) throw new Error('Không bấm được nút New sau khi Save dòng ' + l.code);
        // Chờ form mới trống (FMS tải lại khung New fee). Có lỗi lưu muộn thì dừng.
        await until(() => {
          const e2 = errorBox(); if (e2) throw new Error('FMS báo: ' + e2.slice(0, 150) + ' (dòng ' + l.code + ')');
          const w2 = readyWin(); return w2 && !rawOf(field(w2, 'fee_type_id')) ? w2 : null;
        }, 10000, 'Bấm New nhưng form không trống – dừng để tránh ghi đè');
      }
    }
    w = newFeeWin();
    if (w && !keepOpen) {
      // Dòng cuối: chỉ đóng form khi FMS đã lưu xong (nút New sáng lên), tối đa 3 giây
      await until(() => { const nb = findBtn(w, 'New'); return !nb || !nb.disabled; }, 3000);
      clickIn(w, 'Close');
    }
    const sec = ((Date.now() - T0) / 1000).toFixed(1);
    say('done', { text: '✅ ' + (customer.name || customer.code) + ': nhập ' + lines.length + '/' + lines.length + ' dòng trong ' + sec + ' giây.' });
  }


  // =================== ⚡ QUICK NEW (fees/batch_new): điền tối đa 5 dòng rồi Save 1 lần ===================
  let directOk; // null: chưa biết; true/false: chọn thẳng Fee Name có dùng được không
  const BATCH_ROWS = 5; // số dòng khi KHÔNG dùng template
  // Số dòng hiện có trong Quick New (template có thể làm form dài ra, vd 14 dòng)
  function rowCount(w) {
    let n = 0;
    w.Ext.ComponentQuery.query('field').forEach((f) => { const m = /^\[sub_attributes\]\[(\d+)\]fee_type_id$/.exec(f.name || ''); if (m && f.isVisible(true)) n = Math.max(n, +m[1] + 1); });
    return n;
  }
  // Chọn Fee Group (template) → FMS đổ sẵn nhiều dòng phí
  async function applyTemplate(w, tpl) {
    const g = fieldByName(w, 'fee_group_id');
    if (!g || !tpl) return false;
    const before = rowCount(w);
    if (rawOf(g).toUpperCase().includes(tpl.toUpperCase()) && before > BATCH_ROWS) return true; // template đã có sẵn trên form
    if (!rawOf(g).toUpperCase().includes(tpl.toUpperCase())) {
      if (g.setRawValue) g.setRawValue(tpl.split(/[ /-]/)[1] || tpl);
      const T = tpl.toUpperCase();
      if (!(await pickFromGrid(w, g, (r) => JSON.stringify(r.data).toUpperCase().includes(T)))) return false;
    }
    // chờ FMS đổ dòng template xong (form dài ra hoặc dòng 1 có phí)
    return !!(await until(() => rowCount(w) > before || rawOf(rf(w, 0, 'fee_type_id')), 5000));
  }
  // Xoá sạch 1 dòng (dòng template không dùng tới) để FMS không lưu dòng đó
  function clearRow(w, i) {
    const ft = rf(w, i, 'fee_type_id');
    try { ft.setValue(null); ft.setRawValue(''); ['change', 'blur'].forEach((e) => ft.fireEvent(e, ft, null)); } catch (_) {}
    ['unit_price', 'unit', 'fee_amount', 'vat_tax_rate', 'vat_tax_amount', 'wt_tax_rate', 'wt_tax_amount',
      'original_usd_unit_price', 'original_usd_unit', 'original_usd_fee_amount', 'unit_desc'].forEach((n) => { const f = rf(w, i, n); if (f && String(f.getValue() ?? '') !== '') setF(f, ''); });
  }
  const isBlankRow = (w, i) => !rawOf(rf(w, i, 'fee_type_id')) && !num0(rf(w, i, 'original_usd_unit_price')) && !num0(rf(w, i, 'unit_price'));
  function fieldByName(w, name) {
    return w.Ext.ComponentQuery.query('field').find((f) => f.name === name && f.isVisible(true)) ||
      w.Ext.ComponentQuery.query('field').find((f) => f.name === name);
  }
  const rf = (w, i, n) => fieldByName(w, '[sub_attributes][' + i + ']' + n);
  function batchWin() {
    return allWins().find((w) => {
      try { return /\/fees\/batch_new/.test(w.location.href) && w.document.readyState === 'complete' && w.Ext && w.Ext.isReady && rf(w, 0, 'fee_type_id') && rf(w, 0, 'fee_type_id').rendered; } catch (_) { return false; }
    });
  }
  function feesWin() {
    return allWins().find((w) => { try { return /\/fees\/index_of_order/.test(w.location.href) && w.Ext; } catch (_) { return false; } });
  }
  function setF(f, v) {
    if (!f) throw new Error('Không thấy ô trong Quick New');
    if (String(f.getValue() ?? '') === String(v ?? '')) return; // đã đúng → bỏ qua, tránh FMS tính lại
    f.setValue(v);
    ['select', 'change', 'blur'].forEach((e) => { try { f.fireEvent(e, f, v); } catch (_) {} });
  }
  // Số dòng trong lưới Fees (cửa sổ phía sau Quick New) – dùng để xác nhận Save thành công
  function feesGridCount() {
    try {
      const fw = feesWin(); if (!fw) return -1;
      const g = fw.Ext.ComponentQuery.query('gridpanel').find((g) => g.isVisible(true) && g.getColumns && g.getColumns().some((c) => /Fee Name/i.test(c.text || '')));
      return g ? g.getStore().getCount() : -1;
    } catch (_) { return -1; }
  }
  async function closeQuickNew() {
    const bw = batchWin(); if (!bw) return;
    clickIn(bw, 'Close');
    await until(() => !batchWin(), 4000, 'Không đóng được Quick New');
  }
  async function openQuickNew(fresh) {
    if (fresh) await closeQuickNew();
    let w = batchWin(); if (w) return w;
    const fw = feesWin();
    if (!fw) throw new Error('Hãy mở job → Fees trước (cửa sổ có nút Quick New)');
    const b = fw.Ext.ComponentQuery.query('button').find((x) => x.isVisible(true) && String(x.text || '').trim() === 'Quick New');
    if (!b) throw new Error('Không thấy nút Quick New');
    (b.btnEl || b.btnWrap || b.el).dom.click();
    return until(batchWin, 10000, 'Bấm Quick New nhưng form không mở');
  }
  async function pickObj(w, f, cust) {
    const v = () => rawOf(f).toUpperCase();
    const ok = () => v() && (v().includes(String(cust.code).toUpperCase()) || v().includes(String(cust.keyword).toUpperCase()));
    if (ok()) return true;
    if (f.setRawValue) f.setRawValue(cust.keyword);
    const code = String(cust.code).toUpperCase();
    await pickFromGrid(w, f, (r) => JSON.stringify(r.data).toUpperCase().includes(code));
    return !!(await until(ok, 2500));
  }
  // Chép Fee Object/Fee Name từ ô đã chọn sang ô khác (không mở bảng tra); kiểm tra lại cả id lẫn chữ
  function copyPick(src, dst) {
    try {
      const val = src.getValue(), raw = rawOf(src);
      if (dst.store && src.store && src.findRecordByValue) { const rec = src.findRecordByValue(val); if (rec && dst.store.indexOf(rec) < 0) dst.store.add(rec.copy ? rec.copy() : rec); }
      dst.setValue(val);
      if (rawOf(dst) !== raw && dst.setRawValue) dst.setRawValue(raw);
      ['select', 'change'].forEach((e) => { try { dst.fireEvent(e, dst, val); } catch (_) {} });
      return String(dst.getValue()) === String(val) && rawOf(dst) === raw;
    } catch (_) { return false; }
  }
  async function pickFeeRow(w, i, code) {
    const f = rf(w, i, 'fee_type_id');
    const okRaw = () => rawOf(f).startsWith(code);
    if (okRaw()) return 'có sẵn';
    const d = feeCache[code];
    if (d && d.id != null && directOk !== false) {
      try { f.setValue(d.id); ['select', 'change'].forEach((e) => { try { f.fireEvent(e, f, d.id); } catch (_) {} }); if (String(f.getValue()) === String(d.id) && okRaw()) { directOk = true; return 'nhanh'; } } catch (_) {}
      try { f.setValue(null); f.setRawValue(''); } catch (_) {}
      directOk = false; // cách chọn thẳng không hợp với ô này → từ giờ dùng bảng tra luôn, khỏi mất thời gian thử
    }
    const m = (r) => String(r.data.no).padStart(3, '0') === code;
    if (await pickFromGrid(w, f, m, true) && await until(okRaw, 1000)) return 'bảng tra';
    throw new Error('Không chọn được phí ' + code + ' ở dòng ' + (i + 1));
  }
  const num0 = (f) => Number(f && f.getValue()) || 0;
  // BƯỚC A – điền từng dòng (CHƯA điền Fee Object, CHƯA điền tỷ giá)
  const q2 = (n) => Number(Math.round(Number(n) + 'e2') + 'e-2'); // làm tròn 2 số lẻ chuẩn (tránh lỗi 1.005)
  async function fillRow(w, i, line, cust) {
    line = { ...line, qty: q2(line.qty) }; // Qty làm tròn 2 số lẻ
    const how = await pickFeeRow(w, i, line.code);
    setF(rf(w, i, 'currency_type'), cust.currency === 'USD' ? 1 : 7);
    setF(rf(w, i, 'credit_debit_type'), line.ar === false ? 0 : 1);
    setF(rf(w, i, 'account_type'), cust.accType === 'Foreign Bill' ? 1 : cust.accType === 'Domestic Bill' ? 2 : 0);
    setF(rf(w, i, 'vat_tax_amount'), ''); // xoá VAT cũ của template TRƯỚC khi điền giá (FMS sẽ tự tính lại)
    if (line.mode === 'CVT') {
      setF(rf(w, i, 'unit_price'), ''); setF(rf(w, i, 'unit'), '');
      setF(rf(w, i, 'original_usd_unit_price'), line.price); setF(rf(w, i, 'original_usd_unit'), line.qty);
    } else {
      setF(rf(w, i, 'original_usd_unit_price'), ''); setF(rf(w, i, 'original_usd_unit'), '');
      setF(rf(w, i, 'unit_price'), line.price); setF(rf(w, i, 'unit'), line.qty);
    }
    setF(rf(w, i, 'unit_desc'), line.unit);
    setF(rf(w, i, 'vat_tax_rate'), line.vat > 0 ? line.vat : '');
    return how;
  }
  // BƯỚC B – tỷ giá USD CHUNG (góc trên bên phải) → FMS quy đổi các dòng USD sang VND
  // Gõ giá trị vào ô giống người thật: focus → nhập → Enter → rời ô (để FMS chạy cvt)
  function realKey(el, type, key) {
    const ev = new el.ownerDocument.defaultView.KeyboardEvent(type, { key, bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'keyCode', { get: () => 13 }); Object.defineProperty(ev, 'which', { get: () => 13 });
    el.dispatchEvent(ev);
  }
  async function typeEnter(f, value) {
    const inp = f.inputEl && f.inputEl.dom;
    try { f.focus && f.focus(); } catch (_) {}
    setF(f, value);
    if (inp) { inp.value = String(value); ['input', 'change'].forEach((t) => inp.dispatchEvent(new inp.ownerDocument.defaultView.Event(t, { bubbles: true }))); }
    try { f.fireEvent('specialkey', f, { getKey: () => 13, ENTER: 13, stopEvent() {}, preventDefault() {}, stopPropagation() {} }); } catch (_) {}
    if (inp) { realKey(inp, 'keydown', 'Enter'); realKey(inp, 'keypress', 'Enter'); realKey(inp, 'keyup', 'Enter'); }
  }
  function clickEl(el) {
    if (!el) return;
    const W = el.ownerDocument.defaultView;
    ['mousedown', 'mouseup', 'click'].forEach((t) => el.dispatchEvent(new W.MouseEvent(t, { bubbles: true, cancelable: true, view: W })));
  }
  // BƯỚC B – gõ tỷ giá vào ô tỷ giá CHUNG rồi bấm cvt chung 1 lần → FMS tự điền VND, VAT, tổng cho mọi dòng
  function findTopCvt(w, top) {
    // 1) nút ExtJS tên "cvt"
    const b = w.Ext.ComponentQuery.query('button').find((x) => x.isVisible(true) && /^cvt$/i.test(String(x.text || '').trim()));
    if (b) return { el: (b.btnEl || b.el).dom, kind: 'nút cvt' };
    // 2) phần tử chữ "cvt" nằm trên hàng tiêu đề (cao hơn dòng phí đầu tiên) – nút cvt chung, không phải cvt từng dòng
    const row0 = rf(w, 0, 'unit_price'); const y0 = row0 && row0.el ? row0.el.dom.getBoundingClientRect().top : 1e9;
    const cands = [...w.document.querySelectorAll('a,span,div,button,label,td')]
      .filter((e) => e.children.length === 0 && /^cvt$/i.test(e.textContent.trim()) && e.offsetParent !== null && e.getBoundingClientRect().top < y0 - 5);
    if (cands.length) return { el: cands[0], kind: 'chữ cvt' };
    // 3) nút gắn trong ô tỷ giá chung (trigger)
    try { const t = Object.values(top.getTriggers ? top.getTriggers() : {}).find((t) => t.el && t.el.dom.offsetParent !== null); if (t) return { el: t.el.dom, kind: 'trigger cvt' }; } catch (_) {}
    return null;
  }
  async function applyTopRate(w, slots, rate) {
    const cvtRows = slots.map((l, i) => (l && l.mode === 'CVT' ? i : -1)).filter((i) => i >= 0);
    if (!cvtRows.length) return { how: '' };
    const top = fieldByName(w, 'original_usd_exchange_rate');
    if (!top) throw new Error('Không thấy ô tỷ giá USD chung');
    const allDone = () => cvtRows.every((i) => num0(rf(w, i, 'unit_price')) > 0);
    setF(top, rate);
    const inp = top.inputEl && top.inputEl.dom; if (inp && String(inp.value) !== String(rate)) inp.value = String(rate);
    const btn = findTopCvt(w, top);
    if (btn) {
      if (btn.el.click) btn.el.click(); else clickEl(btn.el);   // bấm cvt chung ĐÚNG 1 LẦN
      if (await until(allDone, 2000)) return { how: btn.kind };
    }
    // Không thấy nút / bấm không ăn: thử Enter (một số ô ExtJS chạy cvt khi Enter)
    await typeEnter(top, rate);
    if (await until(allDone, 1000)) return { how: 'Enter' };
    throw new Error('Đã nhập tỷ giá chung nhưng cvt không quy đổi được các dòng USD – chưa Save. Bạn bấm cvt tay rồi tự Save, và báo mình để sửa.');
  }
  // BƯỚC C – Fee Object CHUNG (góc trên) SAU CÙNG → FMS điền xuống tất cả các dòng
  async function applyTopObject(w, slots, cust) {
    const okRow = (i) => { const v = rawOf(rf(w, i, 'fee_object_id')).toUpperCase(); return v && (v.includes(String(cust.code).toUpperCase()) || v.includes(String(cust.keyword).toUpperCase())); };
    const used = slots.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    const allOk = () => used.every(okRow);
    const top = fieldByName(w, 'fee_object_id');
    if (top && !(await pickObj(w, top, cust))) throw new Error('Không chọn được Fee Object chung');
    if (await until(allOk, 1500)) return;
    // dự phòng: dòng nào chưa nhận thì chép từ ô chung, không được thì chọn qua bảng tra
    for (const i of used) {
      if (okRow(i)) continue;
      const f = rf(w, i, 'fee_object_id');
      if (!(top && copyPick(top, f)) && !(await pickObj(w, f, cust))) throw new Error('Không chọn được Fee Object ở dòng ' + (i + 1));
    }
  }
  // VAT Amount: nếu FMS không tự tính thì tính như nút calc (sau khi đã có giá VND)
  async function fixVat(w, slots, cust) {
    for (let i = 0; i < slots.length; i++) {
      const l = slots[i]; if (!l || !(l.vat > 0)) continue;
      await until(() => num0(rf(w, i, 'vat_tax_amount')) > 0, 500); // FMS tự tính; chỉ chờ, không tự điền
    }
  }
  // BƯỚC D – tự tính & dán đè số đã làm tròn (Quick New không tự làm tròn)
  //   VND: Thành tiền = làm tròn đồng (USD × Qty × tỷ giá) hoặc (giá VND × Qty); VAT = làm tròn đồng (Thành tiền × VAT%)
  //   USD: Thành tiền làm tròn 2 số lẻ; không VAT
  function quietSet(f, v) {
    if (!f) return;
    try { f.suspendEvents(false); f.setValue(v); } finally { try { f.resumeEvents(); } catch (_) {} } // không để FMS tính lại đè lên
    const inp = f.inputEl && f.inputEl.dom; if (inp && Number(inp.value.replace(/,/g, '')) !== v) try { f.setRawValue(f.valueToRaw ? f.valueToRaw(v) : String(v)); } catch (_) {}
  }
  // Quy tắc làm tròn (cách B): Unit Price VND làm tròn đồng → Thành tiền = làm tròn (Unit Price × Qty) → VAT = làm tròn (Thành tiền × VAT%)
  // làm tròn đến đồng, khử sai số dấu phẩy động (vd 294986.49999999 → 294987 như phép tính tay)
  const r0 = (n) => Math.round(Number(Number(n).toPrecision(12)));
  function expected(line, cust, rate) {
    const q = q2(line.qty);
    if (cust.currency === 'USD') { const a = q2(Number((line.price * q).toPrecision(12))); return { up: null, amt: a, vat: 0 }; }
    const up = r0(line.mode === 'CVT' ? line.price * rate : line.price);
    const a = r0(up * q);
    return { up, amt: a, vat: line.vat > 0 ? r0(a * line.vat / 100) : 0 };
  }
  async function roundRows(w, slots, cust, rate) {
    const changed = [];
    const fieldsOf = (i) => ({ fu: rf(w, i, 'unit_price'), fa: rf(w, i, 'fee_amount'), fv: rf(w, i, 'vat_tax_amount') });
    slots.forEach((l, i) => {
      if (!l) return;
      const e = expected(l, cust, rate), { fu, fa, fv } = fieldsOf(i);
      const u0 = num0(fu), a0 = num0(fa), v0 = num0(fv);
      const part = [];
      if (e.up != null && u0 !== e.up) { quietSet(fu, e.up); part.push(`giá ${fmtN(u0)}→${fmtN(e.up)}`); }
      if (a0 !== e.amt) { quietSet(fa, e.amt); part.push(`tiền ${fmtN(a0)}→${fmtN(e.amt)}`); }
      if (l.vat > 0 && v0 !== e.vat) { quietSet(fv, e.vat); part.push(`VAT ${fmtN(v0)}→${fmtN(e.vat)}`); }
      if (part.length) changed.push(l.code + ': ' + part.join(' · '));
    });
    await sleep(300);
    // đọc lại: FMS có tự tính đè lên không?
    const bad = [];
    slots.forEach((l, i) => {
      if (!l) return;
      const e = expected(l, cust, rate), { fu, fa, fv } = fieldsOf(i);
      if (e.up != null && num0(fu) !== e.up) bad.push(`${l.code} Unit Price ${fmtN(num0(fu))} ≠ ${fmtN(e.up)}`);
      if (num0(fa) !== e.amt) bad.push(`${l.code} Amount ${fmtN(num0(fa))} ≠ ${fmtN(e.amt)}`);
      if (l.vat > 0 && num0(fv) !== e.vat) bad.push(`${l.code} VAT ${fmtN(num0(fv))} ≠ ${fmtN(e.vat)}`);
    });
    if (bad.length) throw new Error('FMS ghi đè số đã làm tròn – chưa Save:\n• ' + bad.join('\n• '));
    return changed;
  }
  const fmtN = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

  // Kiểm tra từng dòng trước khi Save; sai là KHÔNG Save
  function verifyRows(w, slots, cust) {
    const errs = [];
    slots.forEach((l, i) => {
      if (!l) { if (!isBlankRow(w, i)) errs.push(`dòng ${i + 1} thừa (template) chưa xoá sạch: ${rawOf(rf(w, i, 'fee_type_id')) || 'còn giá'}`); return; }
      const fo = rawOf(rf(w, i, 'fee_object_id')).toUpperCase();
      if (!fo.includes(String(cust.code).toUpperCase()) && !fo.includes(String(cust.keyword).toUpperCase())) errs.push(`dòng ${i + 1}: Fee Object "${fo}"`);
      if (!rawOf(rf(w, i, 'fee_type_id')).startsWith(l.code)) errs.push(`dòng ${i + 1}: phí ${rawOf(rf(w, i, 'fee_type_id'))} ≠ ${l.code}`);
      if (!(num0(rf(w, i, 'unit_price')) > 0)) errs.push(`dòng ${i + 1}: chưa có Unit Price`);
      if (!(num0(rf(w, i, 'unit')) > 0)) errs.push(`dòng ${i + 1}: chưa có Qty`);
      if (l.vat > 0 && !(num0(rf(w, i, 'vat_tax_amount')) > 0)) errs.push(`dòng ${i + 1}: FMS chưa tính VAT Amount`);
      if (String(rf(w, i, 'credit_debit_type').getValue()) !== String(l.ar === false ? 0 : 1)) errs.push(`dòng ${i + 1}: AR/AP sai`);
    });
    return errs;
  }
  async function runBatch({ customer, lines, rate, keepOpen, template }) {
    stopFlag = false;
    const T0 = Date.now(); let doneCount = 0; const notes = []; let s = 0, round = 0;
    while (s < lines.length) {
      round++;
      // Mỗi đợt mở Quick New (đợt sau mở form MỚI), chọn template để có nhiều dòng
      let w = await openQuickNew(round > 1);
      say('progress', { i: s, n: lines.length, text: '⚡ Quick New đợt ' + round + ': chọn template ' + (template || '(không)') });
      const tplOk = await applyTemplate(w, template);
      if (template && !tplOk) notes.push('không chọn được template, dùng 5 dòng');
      const nRows = Math.max(1, rowCount(w) || BATCH_ROWS);
      const chunk = lines.slice(s, s + nRows);
      // Xếp dòng: ưu tiên đặt phí vào dòng template ĐÃ có đúng mã phí (khỏi phải chọn Fee Name)
      const slots = Array(nRows).fill(null);
      const codeAt = (i) => rawOf(rf(w, i, 'fee_type_id')).split('/')[0].trim();
      const rest = [];
      chunk.forEach((l) => { const i = slots.findIndex((x, k) => !x && codeAt(k) === l.code); if (i >= 0) slots[i] = l; else rest.push(l); });
      rest.forEach((l) => { const i = slots.findIndex((x) => !x); slots[i] = l; });
      // xoá các dòng template không dùng tới
      slots.forEach((l, i) => { if (!l) clearRow(w, i); });
      // A. điền các dòng phí trước
      for (let i = 0; i < nRows; i++) {
        if (!slots[i]) continue;
        if (stopFlag) { say('error', { text: 'Đã dừng (chưa Save đợt này)' }); return; }
        say('progress', { i: s, n: lines.length, text: '⚡ Điền ' + slots[i].code + ' ' + (slots[i].name || '') });
        await fillRow(w, i, slots[i], customer);
      }
      // B. tỷ giá USD chung (góc trên bên phải)
      say('progress', { i: s, n: lines.length, text: '⚡ Tỷ giá chung ' + rate + ' → bấm cvt' });
      const cv = await applyTopRate(w, slots, rate);
      if (cv.how) notes.push('cvt: ' + cv.how);
      // C. Fee Object chung (góc trên) – SAU CÙNG để FMS điền xuống mọi dòng
      say('progress', { i: s, n: lines.length, text: '⚡ Điền Fee Object chung ' + customer.code });
      await applyTopObject(w, slots, customer);
      await fixVat(w, slots, customer);
      say('progress', { i: s, n: lines.length, text: '⚡ Làm tròn Thành tiền / VAT...' });
      const rd = await roundRows(w, slots, customer, rate);
      if (rd.length) notes.push('làm tròn: ' + rd.join(' | '));
      const errs = verifyRows(w, slots, customer);
      if (errs.length) { say('error', { text: '❌ Chưa Save vì:\n• ' + errs.join('\n• ') + '\nBạn sửa tay trong Quick New rồi tự bấm Save.' }); return; }
      const gBefore = feesGridCount();
      say('progress', { i: s, n: lines.length, text: '⚡ Save đợt ' + round + ' (' + chunk.length + ' dòng)...' });
      if (!clickIn(w, 'Save')) throw new Error('Không thấy nút Save trong Quick New');
      // Lưu xong khi: Quick New đóng, hoặc form trống lại, hoặc lưới Fees có thêm dòng. Có hộp lỗi thì dừng.
      let errText = '';
      let nSaved = null;
      const ok = await until(() => {
        errText = errorBox();
        if (errText) { nSaved = savedCount(errText); return nSaved != null ? 'msg' : 'err'; } // "已保存 [N] 个费用" = lưu thành công
        const bw = batchWin();
        if (!bw) return 'closed';
        const firstUsed = slots.findIndex((x) => x);
        if (bw !== w || !rawOf(rf(bw, firstUsed, 'fee_type_id'))) return 'reset';
        if (gBefore >= 0 && feesGridCount() >= gBefore + chunk.length) return 'grid';
        return null;
      }, 8000);
      if (ok === 'err') throw new Error('FMS báo: ' + errText.slice(0, 150));
      if (ok === 'msg') {
        closeMsgBox(); await until(() => !errorBox(), 2000);
        if (nSaved !== chunk.length) throw new Error(`FMS báo đã lưu ${nSaved} phí nhưng đợt này có ${chunk.length} dòng – kiểm tra lưới Fees trước khi chạy tiếp`);
      }
      if (!ok) throw new Error('Đã bấm Save nhưng chưa thấy FMS xác nhận – kiểm tra lưới Fees trước khi chạy lại (tránh nhập trùng)');
      doneCount += chunk.length;
      chunk.forEach((l, k) => say('saved', { i: s + k, code: l.code, sec: ((Date.now() - T0) / 1000).toFixed(1), how: 'quick' }));
      s += chunk.length;
    }
    const bw = batchWin();
    if (bw) clickIn(bw, 'Close');
    const sec = ((Date.now() - T0) / 1000).toFixed(1);
    say('done', { text: '✅ ' + (customer.name || customer.code) + ': ⚡ nhập ' + doneCount + '/' + lines.length + ' dòng trong ' + sec + ' giây.' + (notes.length ? '\nℹ️ ' + notes.join(', ') : '') });
  }

  // ĐỌC DANH SÁCH HBL ở cuối trang job (chỉ đọc lưới trên màn hình, không gọi API)
  // Đọc thông tin job (MBL, tàu/chuyến, ETD, hãng tàu, số cont) từ các ô ExtJS – không cần cuộn trang
  const CARRIER_BY_PREFIX = { SITG: 'SITC', SITC: 'SITC', EGLV: 'EVERGREEN (EMC)', COSU: 'COSCO', ONEY: 'ONE', OOLU: 'OOCL', KMTC: 'KMTC',
    YMLU: 'YANG MING', YMJA: 'YANG MING', MEDU: 'MSC', MAEU: 'MAERSK', HDMU: 'HMM', WHLC: 'WAN HAI', CMDU: 'CMA CGM', HLCU: 'HAPAG-LLOYD',
    TSLU: 'TS LINES', IAAU: 'IAL', SNKO: 'SINOKOR', HASL: 'HEUNG-A', ZIMU: 'ZIM', PCIU: 'PIL', GOSU: 'GOLD STAR', CKLU: 'CK LINE' };
  const isCntrGrid = (g) => (g.getColumns ? g.getColumns() : []).some((c) => /^(Container|Cntr|CTNR)\s*No/i.test(String(c.text || '').trim()));
  function readCntrGrid(w) {
    const cg = w.Ext.ComponentQuery.query('gridpanel').find(isCntrGrid);
    if (!cg) return null;
    const col = (re) => { const c = cg.getColumns().find((c) => re.test(String(c.text || '').trim())); return c && c.dataIndex; };
    const dn = col(/^(Container|Cntr|CTNR)\s*No/i), dt = col(/^(Cntr\s*Type|Container\s*Type|Type|Size)/i), dc = col(/^Count/i);
    const nos = []; let c20 = 0, c40 = 0, any = false;
    cg.getStore().each((r) => {
      const n = dn ? String(r.get(dn) || '').trim() : ''; if (n) nos.push(n);
      const t = dt ? String(r.get(dt) || '') : '', k = (dc && Number(r.get(dc))) || 1;
      if (/^\s*20/.test(t)) { c20 += k; any = true; } else if (/^\s*4[05]/.test(t)) { c40 += k; any = true; }
    });
    const out = { cntrNo: nos.join(', ') };
    if (any) { out.c20 = c20; out.c40 = c40; }
    return out;
  }
  // Số cont nằm trong hộp thoại "Containers" (chỉ tải khi bấm nút) → tool tự bấm, đọc, rồi đóng lại
  async function readContainersByClick() {
    const btnWin = allWins().find((w) => { try { return w.Ext && w.Ext.ComponentQuery.query('button').some((b) => /^\s*Containers\s*$/i.test(String(b.text || '')) && b.isVisible(true)); } catch (_) { return false; } });
    if (!btnWin) return null;
    const b = btnWin.Ext.ComponentQuery.query('button').find((x) => /^\s*Containers\s*$/i.test(String(x.text || '')) && x.isVisible(true));
    if (b.el && b.el.dom) b.el.dom.click(); else b.fireEvent('click', b);
    for (let t = 0; t < 30; t++) { // tối đa ~6 giây
      await sleep(200);
      for (const w of allWins()) {
        try {
          if (!w.Ext) continue;
          const g = w.Ext.ComponentQuery.query('gridpanel').find((x) => isCntrGrid(x) && x.isVisible(true));
          if (!g || g.getStore().isLoading && g.getStore().isLoading()) continue;
          if (!g.getStore().getCount() && t < 15) continue; // chờ dữ liệu
          const res = readCntrGrid(w);
          const win = g.up && g.up('window');
          if (win && win.close) win.close();
          else { const c = w.Ext.ComponentQuery.query('button').find((x) => /^\s*Close\s*$/i.test(String(x.text || '')) && x.isVisible(true)); if (c && c.el) c.el.dom.click(); }
          return res;
        } catch (_) {}
      }
    }
    return null;
  }

  function readJobInfo(prefer) {
    const pick = (w) => {
      const out = {};
      const fs = w.Ext.ComponentQuery.query('field').filter((f) => f.fieldLabel);
      const val = (f) => { let v = f.getRawValue ? f.getRawValue() : f.getValue(); if (v instanceof Date) v = w.Ext.Date.format(v, 'Y-m-d'); return String(v == null ? '' : v).trim(); };
      // ô của job thường bị khoá (readOnly, nền xám) → ưu tiên trước ô tìm kiếm ở màn hình Profits
      fs.sort((a, b) => (b.readOnly ? 1 : 0) - (a.readOnly ? 1 : 0) || (b.isVisible(true) ? 1 : 0) - (a.isVisible(true) ? 1 : 0));
      const get = (re) => { const f = fs.find((x) => re.test(String(x.fieldLabel).replace(/<[^>]+>/g, '').trim()) && val(x)); return f ? val(f) : ''; };
      out.mbl = get(/^M\.?B\/?L\s*(Code|No)/i) || get(/^MBL/i);
      out.vessel = get(/^(Mother\s*)?Vessel/i) || get(/^Feeder/i);
      out.voyage = get(/^Voy/i);
      out.etd = get(/^(ETD|Shipping\s*Date)/i);
      out.eta = get(/^ETA/i);
      const port = (v) => v.replace(/^\d+\s*\//, '').trim(); // "1028/HAIPHONG" → HAIPHONG
      out.pol = port(get(/^POL$/i) || get(/^Port\s*Name\s*of\s*Loading/i));
      out.pod = port(get(/^POD$/i) || get(/^Port\s*Name\s*of\s*Destination/i));
      const cf = get(/^(Carrier|Liner|Shipping\s*Line|Ship\s*Line)/i); // vd "SJL/CONG TY TNHH SITC ..." → lấy phần sau dấu /
      out.carrierFull = cf.replace(/^[^/]{1,12}\//, '').trim();
      out.cntrNo = get(/^(Container|Cntr|CTNR)\s*No/i);
      const ct = readCntrGrid(w);
      if (ct) Object.assign(out, ct);
      out.carrier = (out.mbl && CARRIER_BY_PREFIX[out.mbl.slice(0, 4).toUpperCase()]) || out.carrierFull || '';
      return out;
    };
    const wins = [prefer, ...allWins()].filter((w, i, a) => w && a.indexOf(w) === i);
    let best = {};
    for (const w of wins) {
      try { if (!w.Ext) continue; const o = pick(w); if (o.mbl) return o; if (!best.vessel && o.vessel) best = o; } catch (_) {}
    }
    return best;
  }

  async function readHbl() {
    for (const w of allWins()) {
      try {
        if (!w.Ext) continue;
        const grids = w.Ext.ComponentQuery.query('gridpanel').filter((g) => {
          const t = (g.getColumns ? g.getColumns() : []).map((c) => String(c.text || '').trim());
          return t.includes('HBL Code') && t.some((x) => /^Volume/i.test(x));
        });
        const g = grids.find((x) => x.isVisible(true)) || grids[0];
        if (!g) continue;
        const col = (re) => { const c = g.getColumns().find((c) => re.test(String(c.text || '').trim())); return c && c.dataIndex; };
        const di = { sub: col(/^Sub Order/i), hbl: col(/^HBL Code/i), qty: col(/^Quantity/i), gw: col(/^G\.?W/i), vol: col(/^Volume/i), rm: col(/^HBL Remark/i) };
        const rows = [];
        g.getStore().each((r) => {
          const v = (k) => (di[k] ? r.get(di[k]) : '');
          rows.push({ sub: v('sub'), hbl: v('hbl') || v('sub'), pkgs: Number(v('qty')) || 0, kgs: Number(v('gw')) || 0, cbm: Number(v('vol')) || 0, remark: String(v('rm') || '') });
        });
        const m = String(rows[0] && (rows[0].sub || rows[0].hbl) || '').match(/VN\d{2}[A-Z]\d{4}/i);
        let info = {};
        try { info = readJobInfo(w); } catch (_) {}
        if (!info.cntrNo) { try { const ct = await readContainersByClick(); if (ct) Object.assign(info, ct); } catch (_) {} }
        return { ok: true, job: m ? m[0].toUpperCase() : '', rows, info };
      } catch (_) {}
    }
    return { ok: false, error: 'Không thấy bảng HBL. Mở job, kéo xuống cuối trang cho hiện bảng HBL rồi thử lại.' };
  }

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (!m || m.src !== 'srfms-panel') return;
    if (m.cmd === 'stop') { stopFlag = true; return; }
    if (m.cmd === 'check') { say('check', { ready: !!newFeeWin() }); return; }
    if (m.cmd === 'readHbl') { say('hbl', await readHbl()); return; }
    if (m.cmd === 'run') {
      try { await (m.payload.quick ? runBatch(m.payload) : run(m.payload)); } catch (err) { say('error', { text: '❌ ' + err.message }); }
    }
  });
})();
