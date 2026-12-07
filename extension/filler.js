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

  // ĐỌC DANH SÁCH HBL ở cuối trang job (chỉ đọc lưới trên màn hình, không gọi API)
  function readHbl() {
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
        return { ok: true, job: m ? m[0].toUpperCase() : '', rows };
      } catch (_) {}
    }
    return { ok: false, error: 'Không thấy bảng HBL. Mở job, kéo xuống cuối trang cho hiện bảng HBL rồi thử lại.' };
  }

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (!m || m.src !== 'srfms-panel') return;
    if (m.cmd === 'stop') { stopFlag = true; return; }
    if (m.cmd === 'check') { say('check', { ready: !!newFeeWin() }); return; }
    if (m.cmd === 'readHbl') { say('hbl', readHbl()); return; }
    if (m.cmd === 'run') {
      try { await run(m.payload); } catch (err) { say('error', { text: '❌ ' + err.message }); }
    }
  });
})();
