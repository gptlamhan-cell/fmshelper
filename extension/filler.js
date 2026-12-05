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
  async function pickFromGrid(w, f, match) {
    if (!f.openGrid) return false;
    f.openGrid();
    await sleep(2200);
    const grids = w.Ext.ComponentQuery.query('gridpanel').filter((g) => g.isVisible(true)).reverse();
    for (const g of grids) {
      const st = g.getStore(); const idx = st.findBy(match);
      if (idx < 0) continue;
      const rec = st.getAt(idx);
      if (g.ensureVisible) g.ensureVisible(rec);
      await sleep(200);
      const view = g.getView(); const tr = view.getNode(rec); const td = tr && tr.querySelector('td');
      g.fireEvent('celldblclick', view, td, 0, rec, tr, idx);
      await sleep(500);
      return true;
    }
    return false;
  }
  function clickText(text, onlyWin) {
    const wins = onlyWin ? [onlyWin] : allWins();
    for (const w of wins) {
      try {
        if (w.Ext) {
          const b = w.Ext.ComponentQuery.query('button').find((b) => b.isVisible(true) && !b.disabled && String(b.text || '').trim() === text);
          if (b) { b.el.dom.click(); return true; }
        }
        const el = [...w.document.querySelectorAll('a,span,div,button,td')]
          .find((e) => e.children.length === 0 && e.textContent.trim() === text && e.offsetParent !== null);
        if (el) { el.click(); return true; }
      } catch (_) {}
    }
    return false;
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
    const got = await pickFromGrid(w, ft, (r) => String(r.data.no).padStart(3, '0') === line.code);
    if (!got || !String(ft.getRawValue()).startsWith(line.code)) throw new Error('Không chọn được phí ' + line.code);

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
      if (i > 0 && !(await ensureFeeObject(w, customer))) throw new Error('Mất Fee Object ở dòng ' + (i + 1));
      await fillLine(w, l, customer, rate);
      if (!clickText('Save')) throw new Error('Không thấy nút Save');
      await sleep(2000);
      const err = errorBox();
      if (err) throw new Error('FMS báo: ' + err.slice(0, 150) + ' (dòng ' + l.code + ')');
      say('saved', { i, code: l.code });
      if (i < lines.length - 1) {
        if (!clickText('New')) throw new Error('Không thấy nút New');
        await sleep(2000);
      }
    }
    clickText('Close');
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
