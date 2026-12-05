// ============================================================
// LÔ GOM HÀNG (CONSOL): tính (B) COST TO OPL, (C) THU HỘ shipper FOB, NET = B − C.
// Chạy được trong Node để test. Luật lấy từ Sheet: CONSOL_PHI, KHACH, BIEU_GIA, CAI_DAT.
// ============================================================
(function (root) {
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.FmsEngine;
  const num = E.num;
  const up = (s) => String(s || '').trim().toUpperCase();
  const r2 = (n) => Math.round(n * 100) / 100;
  const scopes = (v) => String(v || '').split(';').map(up).filter(Boolean);

  // Đoán shipper từ HBL Remark theo cột nhan_dien_hbl (từ khoá cách nhau bằng ;)
  function matchShipper(rules, route, remark) {
    const R = up(remark);
    const hits = (rules.KHACH || []).filter((k) => up(k.ma_luong) === up(route) && up(k.shipper) &&
      [up(k.shipper), ...String(k.nhan_dien_hbl || '').split(';').map(up)].filter(Boolean).some((kw) => R.includes(kw)));
    const ids = [...new Set(hits.map((k) => up(k.shipper)))];
    return ids.length === 1 ? ids[0] : ''; // 0 hoặc nhiều kết quả → để người dùng chọn
  }

  // Dòng BIEU_GIA của shipper dùng cho lô gom: loại hàng có chữ CONSOL; mức <10CBM / >10CBM chọn theo CBM
  function shipperRows(rules, route, shipper, cbm) {
    return (rules.BIEU_GIA || []).filter((r) => {
      if (up(r.ma_luong) !== up(route) || up(r.shipper) !== up(shipper)) return false;
      const sc = scopes(r.loai_hang);
      if (sc.length && !sc.some((s) => s.includes('CONSOL'))) return false;
      const t = sc.join(' ');
      if (/<\s*10\s*CBM/.test(t) && !(cbm < 10)) return false;
      if (/>\s*10\s*CBM/.test(t) && !(cbm >= 10)) return false;
      return true;
    }).sort((a, b) => (num(a.thu_tu) || 999) - (num(b.thu_tu) || 999));
  }

  /**
   * input = { route, pol, c20, c40, fsc, rate,
   *           hbls: [{ hbl, remark, shipper, pkgs, kgs, cbm }],
   *           manual: { 'key': giá } }   // giá nhập tay (O/F, EPLA fee, trucking lô lớn…)
   */
  function calcConsol(rules, input) {
    const route = up(input.route), pol = up(input.pol);
    const c20 = num(input.c20) || 0, c40 = num(input.c40) || 0;
    const hbls = input.hbls || [];
    const manual = input.manual || {};
    const totCBM = r2(hbls.reduce((s, h) => s + (num(h.cbm) || 0), 0) * 1000) / 1000;
    const totKGS = r2(hbls.reduce((s, h) => s + (num(h.kgs) || 0), 0));
    const need = [];
    const B = [];
    const ov = (k, v) => { const m = num(manual[k]); return m == null ? v : m; }; // giá sửa tay trên bảng thắng giá Sheet

    // ---- (B1) phí theo lô: tab CONSOL_PHI ----
    const rows = (rules.CONSOL_PHI || []).filter((r) => up(r.ma_luong) === route && (!up(r.pol) || up(r.pol) === pol))
      .sort((a, b) => (num(a.thu_tu) || 999) - (num(b.thu_tu) || 999));
    if (!rows.length) need.push('Chưa có phí lô gom cho ' + route + ' / ' + pol + ' trong tab CONSOL_PHI');
    for (const r of rows) {
      const basis = up(r.cach_tinh), label = r.ten_phi, p = num(r.gia), p20 = num(r.gia_20), p40 = num(r.gia_40);
      const key = 'L:' + up(label);
      const base = { key, label, note: r.ghi_chu || '', fms: r.ma_phi || '' };
      if (basis === 'CONT' || (basis === 'NHAP' && up(r.unit) === 'CONT')) {
        [['20', c20, p20], ['40', c40, p40]].forEach(([t, q, pp]) => {
          if (!q) return;
          const k = key + ':' + t;
          const price = ov(k, pp ?? p);
          B.push({ ...base, key: k, price, qty: q, unit: t === '20' ? "20'DC" : "40'HQ", manual: basis === 'NHAP' });
        });
      } else if (basis === 'SET' || basis === 'SHIPMENT') {
        B.push({ ...base, price: ov(key, p), qty: 1, unit: basis });
      } else if (basis === 'CBM') {
        const min = (num(r.min_20) || 0) * c20 + (num(r.min_40) || 0) * c40;
        B.push({ ...base, price: ov(key, p), qty: r2(Math.max(totCBM, min) * 1000) / 1000, unit: 'CBM',
          qtyF: min ? `MAX(${min},{CBM})` : '{CBM}' });
      } else if (basis === 'RT') {
        const per = num(r.cbm_moi_rt) || 1;
        const min = (num(r.min_20) || 0) * c20 + (num(r.min_40) || 0) * c40;
        const rt = Math.max(totCBM / per, totKGS / 1000, min);
        B.push({ ...base, price: ov(key, p), qty: Math.round(rt * 1000) / 1000, unit: 'RT',
          qtyF: `MAX(${min},{CBM}/${per},{KGS}/1000)` });
      } else if (basis === 'HBL') {
        const lo = num(r.min), hi = num(r.max), pr = ov(key, p);
        let amt = pr * hbls.length;
        if (lo != null) amt = Math.max(lo, amt);
        if (hi != null) amt = Math.min(hi, amt);
        B.push({ ...base, price: pr, qty: hbls.length, unit: 'HBL', amount: amt, lo, hi,
          note: base.note || `${p}/HBL × ${hbls.length} HBL${lo != null ? ', min ' + lo : ''}${hi != null ? ', max ' + hi : ''}` });
      } else if (basis === 'NHAP') {
        B.push({ ...base, price: ov(key, p), qty: 1, unit: r.unit || 'SHIPMENT', manual: true });
      }
    }

    // ---- (B2) + (C): theo từng shipper ----
    const byShipper = new Map();
    hbls.forEach((h, i) => {
      const s = up(h.shipper);
      if (!s) { need.push('HBL ' + (h.hbl || i + 1) + ': chưa chọn shipper'); return; }
      if (!byShipper.has(s)) byShipper.set(s, { shipper: s, idx: [], cbm: 0, kgs: 0 });
      const g = byShipper.get(s); g.idx.push(i); g.cbm += num(h.cbm) || 0; g.kgs += num(h.kgs) || 0;
    });

    const C = [];         // thu hộ: mỗi shipper FOB 1 dòng
    const fobRuns = [];   // dòng nhập FMS cho từng shipper FOB
    for (const g of byShipper.values()) {
      g.cbm = Math.round(g.cbm * 1000) / 1000;
      const k = (rules.KHACH || []).find((x) => up(x.ma_luong) === route && up(x.shipper) === g.shipper);
      if (!k) { need.push('Shipper ' + g.shipper + ' chưa có trong KHACH'); continue; }
      const term = up(k.dieu_kien) || 'FOB';
      const rws = shipperRows(rules, route, g.shipper, g.cbm);
      if (term === 'FOB' || term === 'CIF') {
        // (C) thu hộ: tính USD theo biểu giá shipper; FMS nhập VND (cvt)
        let perCbm = 0, perSet = 0; const parts = [];
        for (const r of rws) {
          const pr = num(r.gia) || 0; if (!pr) continue;
          if (up(r.cach_tinh) === 'CBM') { perCbm += pr; parts.push(`${r.ten_phi} ${pr}/CBM`); }
          else { perSet += pr; parts.push(`${r.ten_phi} ${pr}/${up(r.cach_tinh) === 'SET' ? 'set' : up(r.cach_tinh).toLowerCase()}`); }
        }
        if (!rws.length) need.push('Shipper FOB ' + g.shipper + ' chưa có biểu giá CONSOL trong BIEU_GIA');
        const total = r2(perCbm * g.cbm + perSet);
        C.push({ shipper: g.shipper, name: k.ten, idx: g.idx, cbm: g.cbm, perCbm, perSet, total, note: parts.join(' + ') });
        // dòng FMS: dùng engine thường với shipper này, loại hàng phù hợp
        const sc = [...new Set(rws.flatMap((r) => scopes(r.loai_hang)))][0] || '';
        try {
          const res = E.calculate(rules, { route, shipper: g.shipper, scope: sc, cbm: g.cbm, rt: g.cbm, sets: 1, hbl: g.idx.length, rate: input.rate, fsc: input.fsc });
          fobRuns.push({ shipper: g.shipper, customer: res.customer, lines: res.lines, totals: res.totals });
        } catch (e) { need.push(e.message); }
      } else {
        // FCA / EXW: phí của shipper tính VÀO OPL (B), không nhập dòng riêng
        const local = [];
        for (const r of rws) {
          const basis = up(r.cach_tinh), mk = 'S:' + g.shipper + ':' + up(r.ten_phi);
          const label = up(r.ten_phi) + ' – ' + g.shipper;
          let price = num(r.gia), qty = 1, unit = r.unit || 'SET';
          price = ov(mk, price);
          if (basis === 'CBM') { qty = g.cbm; unit = 'CBM'; }
          else if (basis === 'PCT') continue;
          const line = { key: mk, label, price, qty, unit, note: r.ghi_chu || term + ' shipper', manual: basis === 'NHAP', code: String(r.ma_phi || '') };
          local.push(line); B.push(line);
        }
        // FSC = % × trucking nội địa của shipper
        for (const r of rws.filter((x) => up(x.cach_tinh) === 'PCT')) {
          const pct = num(r.gia) ?? num(input.fsc);
          if (!pct) continue;
          const of = String(r.pct_cua || '').split(/[;,\s]+/).filter(Boolean).map((c) => c.padStart(3, '0'));
          const bases = local.filter((l) => of.includes(l.code.padStart(3, '0')));
          if (!bases.length) continue;
          const amt = bases.reduce((s, l) => s + (l.price || 0) * l.qty, 0);
          B.push({ key: 'S:' + g.shipper + ':FSC', label: 'FSC – ' + g.shipper, price: r2(amt * pct / 100), qty: 1, unit: 'SET',
            note: pct + '% × local trucking only', pct, pctOfKeys: bases.map((l) => l.key) });
        }
      }
    }

    B.forEach((l) => {
      if (l.amount == null) l.amount = l.price == null ? null : r2(l.price * l.qty);
      if (l.price == null) need.push('Nhập giá: ' + l.label + (l.unit && /'/.test(l.unit) ? ' ' + l.unit : ''));
    });
    const totalB = r2(B.reduce((s, l) => s + (l.amount || 0), 0));
    const totalC = r2(C.reduce((s, c) => s + c.total, 0));
    const net = r2(totalB - totalC);

    // Dòng OPL duy nhất trên FMS: OCEAN FREIGHT; NET âm → AP trả OPL
    const opl = (rules.KHACH || []).find((x) => up(x.ma_luong) === route && up(x.loai_khach) === 'NN');
    const single = (c20 + c40 === 1);
    const oplRun = opl ? {
      customer: { route, name: opl.ten, keyword: opl.tu_khoa_fms, code: opl.ma_fms, type: 'NN', currency: 'USD', accType: 'Foreign Bill' },
      lines: [{ code: '419', name: 'OCEAN FREIGHT', price: Math.abs(net), qty: 1, ar: net >= 0, mode: 'USD', vat: null,
        unit: single ? (c40 ? "40'HQ" : "20'DC") : 'SHIPMENT', priceCur: 'USD', need: '' }],
    } : null;
    if (!opl) need.push('Không tìm thấy khách nước ngoài (OPL) của luồng ' + route + ' trong KHACH');

    return { route, pol, c20, c40, totCBM, totKGS, hbls, B, C, totalB, totalC, net, fobRuns, oplRun, need: [...new Set(need)] };
  }

  const api = { calcConsol, matchShipper };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FmsConsol = api;
})(typeof self !== 'undefined' ? self : this);
