// ============================================================
// BỘ ĐIỀN FMS — chạy trong trang FMS (world MAIN) để dùng được ExtJS của FMS.
// Chỉ thao tác trên form "New fee" đang mở: điền ô, bấm nút. Không gọi API.
// Nhận lệnh từ panel.js qua window.postMessage.
// ============================================================
(function () {
  if (window.top !== window) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let stopFlag = false;

  const say = (type, data) => window.postMessage({ src: 'srfms-filler', type, ...data }, '*');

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
  function newFeeWin() {
    return allWins().find((w) => {
      try { return /\/fees\/new/.test(w.location.href) && w.Ext && field(w, 'fee_type_id'); } catch (_) { return false; }
    });
  }
  async function waitNewFee(timeout = 15000) {
    const t = Date.now();
    while (Date.now() - t < timeout) {
      const w = newFeeWin();
      if (w && w.document.readyState === 'complete') { const f = field(w, 'fee_type_id'); if (f && f.rendered) return w; }
      await sleep(300);
    }
    throw new Error('Không thấy form New fee (hãy mở job → Fees → New)');
  }
  function setVal(w, name, v) {
    const f = field(w, name);
    if (!f) throw new Error('Không thấy ô ' + name);
    f.setValue(v);
    ['select', 'change', 'blur'].forEach((e) => { try { f.fireEvent(e, f, v); } catch (_) {} });
  }
  // Mở bảng tra của ô (Fee Name / Fee Object), tìm dòng khớp rồi double-click chọn
  // Mở bảng tra, CHỜ dữ liệu tải xong (tối đa ~12 giây, thử mở lại 1 lần), rồi double-click dòng khớp
  async function pickFromGrid(w, f, match) {
    if (!f || !f.openGrid) return false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { f.openGrid(); } catch (_) {}
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) {
        await sleep(400);
        let grids = [];
        try { grids = w.Ext.ComponentQuery.query('gridpanel').filter((g) => g.isVisible(true)).reverse(); } catch (_) {}
        for (const g of grids) {
          const st = g.getStore();
          if (!st || st.isLoading() || !st.getCount()) continue;
          const idx = st.findBy(match);
          if (idx < 0) continue;
          const rec = st.getAt(idx);
          if (g.ensureVisible) g.ensureVisible(rec);
          await sleep(250);
          const view = g.getView(); const tr = view.getNode(rec); const td = tr && tr.querySelector('td');
          g.fireEvent('celldblclick', view, td, 0, rec, tr, idx);
          await sleep(600);
          return true;
        }
      }
    }
    return false;
  }

  // Tìm cửa sổ (dialog) chứa iframe /fees/new trong khung cha → chỉ bấm nút BÊN TRONG dialog đó
  function dialogOf(w) {
    const iframeEl = w.frameElement; const P = w.parent;
    if (!iframeEl || !P || !P.Ext) return null;
    return P.Ext.ComponentQuery.query('window').filter((c) => c.isVisible(true) && c.el && c.el.dom.contains(iframeEl)).pop() || null;
  }
  function clickIn(w, text) {
    const hit = (b) => b.isVisible(true) && !b.disabled && String(b.text || '').trim() === text;
    const dlg = dialogOf(w);
    let b = dlg && dlg.query('button').find(hit);
    if (!b && w.Ext) b = w.Ext.ComponentQuery.query('button').find(hit);
    if (b) { b.el.dom.click(); return true; }
    // dự phòng: phần tử chữ nằm trong dialog hoặc trong form
    const roots = [dlg && dlg.el.dom, w.document.body].filter(Boolean);
    for (const r of roots) {
      const el = [...r.querySelectorAll('a,span,div,button,td')]
        .find((e) => e.children.length === 0 && e.textContent.trim() === text && e.offsetParent !== null);
      if (el) { el.click(); return true; }
    }
    return false;
  }
  const clickText = (text, w) => clickIn(w, text);
  // Đếm số dòng trong lưới Fees (cửa sổ cha của dialog) để xác nhận Save thật sự thêm dòng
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

  async function ensureFeeObject(w, cust) {
    const f = field(w, 'fee_object_id');
    const ok = () => { const v = String(f.getRawValue() || '').toUpperCase(); return v && (v.includes(String(cust.code).toUpperCase()) || v.includes(String(cust.keyword).toUpperCase())); };
    if (ok()) return true;
    if (f.setRawValue) f.setRawValue(cust.keyword);
    const code = String(cust.code).toUpperCase();
    await pickFromGrid(w, f, (r) => JSON.stringify(r.data).toUpperCase().includes(code));
    return ok();
  }

  async function fillLine(w, line, cust, rate) {
    setVal(w, 'currency_type', cust.currency === 'USD' ? 1 : 7);
    setVal(w, 'account_type', cust.accType === 'Foreign Bill' ? 1 : cust.accType === 'Domestic Bill' ? 2 : 0);
    setVal(w, 'credit_debit_type', 1); // AR

    const ft = field(w, 'fee_type_id');
    const m = (r) => String(r.data.no).padStart(3, '0') === line.code;
    let got = await pickFromGrid(w, ft, m);
    if (!got || !String(ft.getRawValue()).startsWith(line.code)) { await sleep(1000); got = await pickFromGrid(w, ft, m); }
    if (!got || !String(ft.getRawValue()).startsWith(line.code)) throw new Error('Không chọn được phí ' + line.code + ' – bấm Chạy để thử tiếp');

    if (line.mode === 'CVT') {
      setVal(w, 'original_usd_unit_price', line.price);
      setVal(w, 'original_usd_unit', line.qty);
      setVal(w, 'original_usd_exchange_rate', rate);
      if (!clickText('cvt', w)) throw new Error('Không thấy nút cvt');
      await sleep(700);
      if (!(Number(field(w, 'unit_price').getValue()) > 0)) throw new Error('cvt không ra giá VND (' + line.code + ')');
    } else {
      setVal(w, 'unit_price', line.price);
      setVal(w, 'unit', line.qty);
    }
    setVal(w, 'unit_desc', line.unit);
    if (line.vat > 0) {
      setVal(w, 'vat_tax_rate', line.vat);
      clickText('calc', w); await sleep(400);
    } else {
      setVal(w, 'vat_tax_rate', ''); // VAT 0%: để trống, không bấm calc
    }
  }

  async function run({ customer, lines, rate }) {
    stopFlag = false;
    let w = await waitNewFee();
    if (!(await ensureFeeObject(w, customer))) {
      say('need', { text: 'Chưa chọn được Fee Object ' + customer.code + '. Hãy chọn tay trong form rồi bấm "Tiếp tục".' });
      return;
    }
    for (let i = 0; i < lines.length; i++) {
      if (stopFlag) { say('error', { text: 'Đã dừng ở dòng ' + (i + 1) }); return; }
      const l = lines[i];
      say('progress', { i, n: lines.length, text: 'Đang điền ' + l.code + ' ' + (l.name || '') });
      w = await waitNewFee();
      if (i > 0) await sleep(1200); // form mới vừa tải: chờ ExtJS sẵn sàng
      // An toàn: form phải TRỐNG phí (là dòng mới), nếu không sẽ ghi đè dòng vừa lưu
      if (String(field(w, 'fee_type_id').getRawValue() || '').trim())
        throw new Error('Form không phải dòng mới (đang có phí ' + field(w, 'fee_type_id').getRawValue() + '). Dừng để tránh ghi đè.');
      if (i > 0 && !(await ensureFeeObject(w, customer))) throw new Error('Mất Fee Object ở dòng ' + (i + 1));
      await fillLine(w, l, customer, rate);
      const before = feeRowCount(w);
      if (!clickText('Save', w)) throw new Error('Không thấy nút Save trong form New fee');
      // Chờ lưới Fees tăng thêm 1 dòng (tối đa 8 giây)
      let after = before, t0 = Date.now();
      while (Date.now() - t0 < 8000) {
        await sleep(400);
        const err = errorBox();
        if (err) throw new Error('FMS báo: ' + err.slice(0, 150) + ' (dòng ' + l.code + ')');
        after = feeRowCount(w);
        if (before >= 0 && after > before) break;
      }
      say('saved', { i, code: l.code, unsure: !(before >= 0 && after > before) });
      if (i < lines.length - 1) {
        if (!clickText('New', w)) throw new Error('Không thấy nút New trong form New fee');
        // Chờ form mới (ô phí trống)
        let ok = false; t0 = Date.now();
        while (Date.now() - t0 < 10000) {
          await sleep(500);
          const w2 = newFeeWin();
          try { if (w2 && w2.document.readyState === 'complete' && !String(field(w2, 'fee_type_id').getRawValue() || '').trim()) { ok = true; break; } } catch (_) {}
        }
        if (!ok) throw new Error('Bấm New nhưng form không trống – dừng để tránh ghi đè');
      }
    }
    w = newFeeWin();
    if (w) clickText('Close', w);
    say('done', { text: '✅ Đã nhập ' + lines.length + '/' + lines.length + ' dòng. Bạn tự Create Accounts.' });
  }

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (!m || m.src !== 'srfms-panel') return;
    if (m.cmd === 'stop') { stopFlag = true; return; }
    if (m.cmd === 'check') { say('check', { ready: !!newFeeWin() }); return; }
    if (m.cmd === 'run') {
      try { await run(m.payload); } catch (err) { say('error', { text: '❌ ' + err.message }); }
    }
  });
})();
