// ============================================================
// BỘ TÍNH GIÁ (engine) — không phụ thuộc FMS, chạy được cả trong Node để test.
// Đầu vào: luật (rules, đọc từ Google Sheet) + thông tin lô (input).
// Đầu ra: danh sách dòng phí sẵn sàng điền vào FMS.
// ============================================================
(function (root) {
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v;
    const s = String(v).replace(/\s/g, '').replace(/,/g, '');
    const n = Number(s);
    return isNaN(n) ? null : n;
  };
  const up = (s) => String(s || '').trim().toUpperCase();
  const round2 = (n) => Math.round(n * 100) / 100;

  // Danh sách luồng (khách) để chọn trên giao diện
  function listRoutes(rules) {
    return (rules.KHACH || []).filter((k) => k.ma_luong).map((k) => ({
      id: up(k.ma_luong), name: k.ten || k.ma_luong,
    }));
  }

  // Danh sách shipper có biểu giá riêng trong 1 luồng
  function listShippers(rules, routeId) {
    const set = new Set();
    (rules.BIEU_GIA || []).forEach((r) => {
      if (up(r.ma_luong) === up(routeId) && up(r.shipper)) set.add(up(r.shipper));
    });
    return [...set];
  }

  /**
   * input = {
   *   route: 'SJS', shipper: '' (tuỳ chọn),
   *   contType: '20' | '40', contQty: 1, sets: 1, cbm: 0, rt: 0, hbl: 1,
   *   rate: 25990 (tỷ giá bán VCB, cần khi thu VND mà giá USD)
   * }
   */
  function calculate(rules, input) {
    const routeId = up(input.route);
    const cust = (rules.KHACH || []).find((k) => up(k.ma_luong) === routeId);
    if (!cust) throw new Error('Không tìm thấy luồng ' + routeId + ' trong sheet KHACH');

    const custType = up(cust.loai_khach); // VN | NN | EPE
    const custCur = up(cust.tien_te) || (custType === 'NN' ? 'USD' : 'VND');
    const accType = cust.acc_type || (custType === 'NN' ? 'Foreign Bill' : 'Freight Invoice');
    const shipper = up(input.shipper);
    const contType = String(input.contType || '40');
    const contQty = num(input.contQty) || 0;
    const sets = num(input.sets) || 1;
    const cbm = num(input.cbm) || 0;
    const rt = num(input.rt) || cbm;
    const hbl = num(input.hbl) || 1;

    // Lấy dòng luật: dòng chung (shipper trống) + dòng riêng shipper.
    // Nếu shipper có dòng riêng cùng mã phí thì dòng riêng thắng.
    const all = (rules.BIEU_GIA || []).filter((r) => up(r.ma_luong) === routeId && r.ma_phi !== '' && r.ma_phi != null);
    const specific = all.filter((r) => shipper && up(r.shipper) === shipper);
    const generic = all.filter((r) => !up(r.shipper));
    const codesSpecific = new Set(specific.map((r) => String(r.ma_phi)));
    const picked = [...generic.filter((r) => !codesSpecific.has(String(r.ma_phi))), ...specific];
    picked.sort((a, b) => (num(a.thu_tu) || 999) - (num(b.thu_tu) || 999));

    const feeName = (code) => {
      const f = (rules.TEN_PHI || []).find((t) => String(t.ma_fms).padStart(3, '0') === String(code).padStart(3, '0'));
      return f ? f.ten_fms : '';
    };

    const lines = [];
    const pctRules = [];
    for (const r of picked) {
      const basis = up(r.cach_tinh);
      const code = String(r.ma_phi).padStart(3, '0');
      const line = {
        code, name: feeName(code) || r.ten_phi || '', label: r.ten_phi || feeName(code),
        basis, priceCur: up(r.tien_te_gia) || 'USD',
        price: null, qty: null, unit: r.unit || '', vat: null, note: r.ghi_chu || '', need: '',
      };
      const p20 = num(r.gia_20), p40 = num(r.gia_40), p = num(r.gia);
      const min = num(r.min) || 0;

      if (basis === 'CONT') {
        line.price = contType === '20' ? (p20 ?? p) : (p40 ?? p);
        line.qty = contQty;
        if (!line.unit) line.unit = contType === '20' ? "20'DC" : "40'HQ";
      } else if (basis === 'SET') {
        line.price = p; line.qty = sets; if (!line.unit) line.unit = 'SET';
      } else if (basis === 'SHIPMENT') {
        line.price = p; line.qty = 1; if (!line.unit) line.unit = 'SHIPMENT';
      } else if (basis === 'CBM') {
        line.price = p; line.qty = round2(Math.max(cbm, min)); if (!line.unit) line.unit = 'CBM';
      } else if (basis === 'RT') {
        line.price = p; line.qty = round2(Math.max(rt, min)); if (!line.unit) line.unit = 'RT';
      } else if (basis === 'HBL') {
        line.price = p; line.qty = hbl; if (!line.unit) line.unit = 'SET';
      } else if (basis === 'PCT') {
        line.pct = p; line.pctOf = String(r.pct_cua || '').split(/[;,\s]+/).filter(Boolean).map((c) => c.padStart(3, '0'));
        line.qty = 1; if (!line.unit) line.unit = 'SHIPMENT';
        pctRules.push(line);
      } else if (basis === 'NHAP') {
        line.price = p; line.qty = /CONT|20|40/.test(up(r.unit)) ? contQty : 1;
        if (/^CONT$/.test(up(r.unit))) line.unit = contType === '20' ? "20'DC" : "40'HQ";
        line.need = 'Nhập giá tay';
      } else {
        line.need = 'Cách tính lạ: ' + basis;
      }

      // VAT
      if (custType === 'VN') {
        const v = num(r.vat);
        line.vat = v === null ? 8 : v;
      } else line.vat = null; // NN và EPE: không VAT

      if (basis !== 'PCT' && (line.price === null || line.price === undefined)) {
        line.need = line.need || 'Thiếu giá trong biểu giá';
      }
      if (basis !== 'PCT' && (line.qty === 0)) continue; // không có cont/CBM → bỏ dòng
      lines.push(line);
    }

    // Phí % (vd FSC = 15% × trucking): tính sau cùng
    for (const l of pctRules) {
      const base = lines.filter((x) => l.pctOf.includes(x.code) && x.price != null)
        .reduce((s, x) => s + x.price * x.qty, 0);
      l.price = round2(base * (l.pct || 0) / 100);
      if (!base) l.need = 'Không có phí gốc để tính %';
    }

    // Quy đổi theo tiền tệ của khách
    for (const l of lines) {
      if (custCur === 'USD') {
        l.mode = 'USD';
        if (l.priceCur !== 'USD') l.need = l.need || 'Khách USD nhưng giá không phải USD';
      } else if (l.priceCur === 'USD') {
        l.mode = 'CVT'; // điền USD Price + tỷ giá, FMS tự đổi sang VND
        if (!num(input.rate)) l.need = l.need || 'Thiếu tỷ giá';
      } else l.mode = 'VND';
    }

    const totals = { USD: 0, VND: 0 };
    for (const l of lines) {
      if (l.price == null) continue;
      if (l.mode === 'USD') totals.USD += l.price * l.qty;
      else if (l.mode === 'CVT') totals.VND += Math.round(l.price * num(input.rate)) * l.qty;
      else totals.VND += l.price * l.qty;
    }

    return {
      customer: {
        route: routeId, name: cust.ten, keyword: cust.tu_khoa_fms, code: cust.ma_fms,
        type: custType, currency: custCur, accType,
      },
      rate: num(input.rate), lines, totals,
    };
  }

  const api = { calculate, listRoutes, listShippers, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FmsEngine = api;
})(typeof self !== 'undefined' ? self : this);
