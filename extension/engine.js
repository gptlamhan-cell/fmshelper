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
  const round2 = (n) => Number(Math.round(Number(n) + 'e2') + 'e-2');

  // Danh sách luồng: mỗi ma_luong chỉ 1 lần
  function listRoutes(rules) {
    const seen = new Map();
    (rules.KHACH || []).forEach((k) => {
      const id = up(k.ma_luong); if (!id) return;
      if (!seen.has(id)) seen.set(id, { id, name: k.ten || id, count: 0 });
      seen.get(id).count++;
    });
    return [...seen.values()].map((r) => ({ id: r.id, name: r.count > 1 ? r.count + ' khách' : r.name }));
  }

  // Shipper của 1 luồng: ưu tiên các dòng KHACH (mỗi shipper = 1 Fee Object riêng),
  // cộng thêm shipper chỉ có trong BIEU_GIA (luồng 1 khách thu, nhiều shipper như PEIHAI)
  function listShippers(rules, routeId) {
    const out = new Map();
    (rules.KHACH || []).forEach((k) => {
      if (up(k.ma_luong) === up(routeId) && up(k.shipper)) out.set(up(k.shipper), { id: up(k.shipper), name: k.ten || k.shipper, own: true });
    });
    (rules.BIEU_GIA || []).forEach((r) => {
      if (up(r.ma_luong) === up(routeId) && up(r.shipper) && !out.has(up(r.shipper))) out.set(up(r.shipper), { id: up(r.shipper), name: up(r.shipper), own: false });
    });
    return [...out.values()];
  }
  // Luồng có nhiều khách thu tiền → bắt buộc chọn shipper
  const shipperRequired = (rules, routeId) => (rules.KHACH || []).filter((k) => up(k.ma_luong) === up(routeId)).length > 1;

  // Tìm khách thu tiền (Fee Object) theo luồng + shipper
  function findCustomer(rules, routeId, shipper) {
    const rows = (rules.KHACH || []).filter((k) => up(k.ma_luong) === routeId);
    if (!rows.length) throw new Error('Không tìm thấy luồng ' + routeId + ' trong sheet KHACH');
    const exact = shipper && rows.find((k) => up(k.shipper) === shipper);
    if (exact) return exact;
    const generic = rows.filter((k) => !up(k.shipper));
    if (generic.length === 1) return generic[0];
    throw new Error(shipper
      ? 'Shipper ' + shipper + ' chưa có dòng trong KHACH của luồng ' + routeId
      : 'Luồng ' + routeId + ' có nhiều khách – hãy chọn Shipper');
  }

  // Đọc tab CAI_DAT → { FSC: 15, ... }
  function settings(rules) {
    const o = {};
    (rules.CAI_DAT || []).forEach((r) => { if (r.ten) o[up(r.ten)] = r.gia_tri; });
    return o;
  }

  // Danh sách loại hàng (phạm vi dịch vụ) của 1 luồng, lấy từ cột loai_hang
  const splitScopes = (v) => String(v || '').split(';').map(up).filter(Boolean);
  function listScopes(rules, routeId, shipper) {
    const set = new Set();
    (rules.BIEU_GIA || []).forEach((r) => {
      if (up(r.ma_luong) === up(routeId) && (!shipper || !up(r.shipper) || up(r.shipper) === up(shipper)))
        splitScopes(r.loai_hang).forEach((x) => set.add(x));
    });
    return [...set];
  }

  /**
   * input = {
   *   route: 'SJS', shipper: '' (tuỳ chọn),
   *   scope: 'FULL CƯỚC' (loại hàng), c20: 0, c40: 1 (số cont mỗi loại), sets: 1, cbm: 0, rt: 0, hbl: 1,
   *   rate: 25990 (tỷ giá bán VCB, cần khi thu VND mà giá USD)
   * }
   */
  function calculate(rules, input) {
    const routeId = up(input.route);
    const cust = findCustomer(rules, routeId, up(input.shipper));

    if (!String(cust.ma_fms || '').trim()) throw new Error('Khách "' + (cust.ten || cust.shipper) + '" chưa có mã FMS (cột ma_fms trong KHACH) – điền vào Sheet rồi ↻ Đồng bộ');
    const custType = up(cust.loai_khach); // VN | NN | EPE
    const custCur = up(cust.tien_te) || (custType === 'NN' ? 'USD' : 'VND');
    const accType = cust.acc_type || (custType === 'NN' ? 'Foreign Bill' : 'Freight Invoice');
    const shipper = up(input.shipper);
    const c20 = num(input.c20) || 0, c40 = num(input.c40) || 0;
    const scope = up(input.scope);
    const sets = num(input.sets) || 1;
    const cbm = num(input.cbm) || 0;
    const rt = num(input.rt) || cbm;
    const hbl = num(input.hbl) || 1;

    // Lấy dòng luật: dòng chung (shipper trống) + dòng riêng shipper.
    // Nếu shipper có dòng riêng cùng mã phí thì dòng riêng thắng.
    const all = (rules.BIEU_GIA || []).filter((r) => up(r.ma_luong) === routeId && (String(r.ma_phi || '').trim() || String(r.ten_phi || '').trim()) &&
      (!scope || !splitScopes(r.loai_hang).length || splitScopes(r.loai_hang).includes(scope)));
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
      const code = String(r.ma_phi || '').trim() ? String(r.ma_phi).trim().padStart(3, '0') : '???';
      const p20 = num(r.gia_20), p40 = num(r.gia_40), p = num(r.gia);
      const min = num(r.min) || 0;
      const vat = custType === 'VN' ? (num(r.vat) === null ? 8 : num(r.vat)) : null; // NN, EPE: không VAT
      const base = () => ({
        code, name: feeName(code) || r.ten_phi || '', label: r.ten_phi || feeName(code),
        basis, priceCur: up(r.tien_te_gia) || 'USD',
        price: null, qty: null, unit: r.unit || '', vat, note: r.ghi_chu || '', need: '',
      });
      const perCont = basis === 'CONT' || ((basis === 'NHAP' || basis === 'TUY_CHON') && /^(CONT|20|40)/.test(up(r.unit)));
      if (perCont) {
        // Tách theo loại cont: mỗi loại có số lượng > 0 thành 1 dòng, Unit = 20'DC / 40'HQ
        [['20', c20, p20], ['40', c40, p40]].forEach(([t, q, pp]) => {
          if (!q) return;
          const line = base();
          line.price = pp ?? p; line.qty = q; line.unit = t === '20' ? "20'DC" : "40'HQ";
          if (basis === 'TUY_CHON') { line.optional = true; line.off = line.price == null; }
          else if (basis === 'NHAP') line.need = line.price == null ? 'Nhập giá tay' : '';
          else if (line.price == null) line.need = 'Thiếu giá ' + line.unit + ' trong biểu giá';
          if (code === '???') line.need = 'Thiếu mã phí FMS (ma_phi) trong Sheet';
          lines.push(line);
        });
        continue;
      }
      const line = base();
      if (basis === 'SET') { line.price = p; line.qty = sets; if (!line.unit) line.unit = 'SET'; }
      else if (basis === 'SHIPMENT') { line.price = p; line.qty = 1; if (!line.unit) line.unit = 'SHIPMENT'; }
      else if (basis === 'CBM') { line.price = p; line.qty = round2(Math.max(cbm, min)); if (!line.unit) line.unit = 'CBM'; }
      else if (basis === 'RT') { line.price = p; line.qty = round2(Math.max(rt, min)); if (!line.unit) line.unit = 'RT'; }
      else if (basis === 'HBL') { line.price = p; line.qty = hbl; if (!line.unit) line.unit = 'SET'; }
      else if (basis === 'PCT') {
        // % của phí khác (vd FSC = % × Trucking). gia trống → lấy % người dùng nhập (input.fsc)
        pctRules.push({ tpl: line, pct: p ?? num(input.fsc), of: String(r.pct_cua || '').split(/[;,\s]+/).filter(Boolean).map((c) => c.padStart(3, '0')) });
        continue;
      } else if (basis === 'NHAP') { line.price = p; line.qty = 1; if (!line.unit) line.unit = 'SHIPMENT'; line.need = p == null ? 'Nhập giá tay' : ''; }
      else if (basis === 'TUY_CHON') {
        // Dòng tuỳ chọn (vd TRUCKING 1/2/3, khai hải quan khi cần): trống giá = bỏ tick, không chặn chạy
        // Số lượng theo cột unit: CBM → số CBM, RT → số RT, SET → số bộ, còn lại 1
        const u = up(r.unit);
        line.price = p; line.qty = u === 'CBM' ? round2(cbm) : u === 'RT' ? round2(rt) : u === 'SET' ? sets : 1;
        if (!line.unit) line.unit = 'SHIPMENT';
        line.optional = true; line.off = p == null;
        if (code === '???') line.need = 'Thiếu mã phí FMS (ma_phi) trong Sheet';
        lines.push(line); continue;
      } else if (basis === 'BAC_THANG') {
        // Giá theo bậc CBM, vd: "<=15: CFS 35/CBM + DOC 60/SET | <=25: DOC 400/SET | >25: DOC 600/SET"
        const tier = pickTier(r.bac_thang, cbm);
        if (!tier) { line.need = 'Không đọc được cột bac_thang'; lines.push(line); continue; }
        for (const it of tier.items) {
          const c = feeCode(rules, it.fee);
          const l2 = { ...base(), code: c || '???', name: feeName(c) || it.fee, label: it.fee,
            price: it.price, qty: it.unit === 'CBM' || it.unit === 'RT' ? round2(cbm) : 1, unit: it.unit,
            note: 'Bậc ' + tier.cond + ' CBM (lô ' + round2(cbm) + ' CBM)', need: c ? '' : 'Không tìm thấy mã phí "' + it.fee + '" trong TEN_PHI' };
          lines.push(l2);
        }
        continue;
      }
      else line.need = 'Cách tính lạ: ' + (basis || '(trống)');
      if (basis !== 'PCT' && line.price == null && !line.need) line.need = 'Thiếu giá trong biểu giá';
      if (code === '???') line.need = 'Thiếu mã phí FMS (ma_phi) trong Sheet';
      if (basis !== 'PCT' && line.qty === 0) continue;
      lines.push(line);
    }

    // Phí % (vd FSC): mỗi dòng phí gốc (Trucking 20'DC, 40'HQ, chuyến...) sinh 1 dòng % tương ứng
    for (const pr of pctRules) {
      if (!pr.pct) continue; // 0% hoặc trống → không có phí này
      lines.filter((b) => pr.of.includes(b.code) && !b.pctBase).forEach((b) => {
        const l = { ...pr.tpl, pct: pr.pct, baseRef: b, qty: b.qty, unit: b.unit, priceCur: b.priceCur, pctBase: true, need: '' };
        l.note = pr.pct + '% × ' + (b.label || b.code);
        lines.splice(lines.indexOf(b) + 1, 0, l);
      });
    }
    applyPct(lines);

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
      if (l.price == null || l.off) continue;
      if (l.mode === 'USD') totals.USD += l.price * l.qty;
      else if (l.mode === 'CVT') totals.VND += Math.round(Math.round(Number((l.price * num(input.rate)).toPrecision(12))) * Number(Math.round(Number(l.qty) + 'e2') + 'e-2'));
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

  // Tính lại các dòng % theo giá hiện tại của dòng gốc (dùng cả khi người dùng sửa giá trên bảng)
  function applyPct(lines) {
    for (const l of lines) {
      if (!l.pctBase) continue;
      const b = l.baseRef;
      l.qty = b.qty; l.unit = b.unit; l.off = !!b.off || !!l.userOff;
      if (b.price == null) { l.price = null; l.need = b.off ? '' : 'Chờ giá ' + (b.label || b.code); continue; }
      const v = b.price * l.pct / 100;
      l.price = b.priceCur === 'VND' ? Math.round(v) : round2(v);
      l.need = '';
    }
  }

  // Đọc chuỗi bậc thang → chọn bậc khớp với CBM
  function pickTier(txt, cbm) {
    const segs = String(txt || '').split('|').map((x) => x.trim()).filter(Boolean);
    for (const sg of segs) {
      const m = /^(<=|>=|<|>|\*)\s*([\d.]*)\s*:\s*(.+)$/.exec(sg); if (!m) return null;
      const v = Number(m[2]), op = m[1];
      const ok = op === '*' || (op === '<=' && cbm <= v) || (op === '<' && cbm < v) || (op === '>=' && cbm >= v) || (op === '>' && cbm > v);
      if (!ok) continue;
      const items = m[3].split('+').map((x) => /^\s*(.+?)\s+([\d.]+)\s*\/\s*([A-Z]+)\s*$/i.exec(x)).filter(Boolean)
        .map((x) => ({ fee: x[1].trim().toUpperCase(), price: Number(x[2]), unit: x[3].toUpperCase() }));
      return { cond: m[1] + (m[2] || ''), items };
    }
    return null;
  }
  // Tên gợi nhớ (CFS, DOC…) → mã phí FMS theo tab TEN_PHI
  function feeCode(rules, name) {
    const N = up(name);
    const t = (rules.TEN_PHI || []).find((x) => up(x.ten_bao_gia) === N || up(x.ten_fms) === N || up(x.ten_bao_gia).split(/[ (]/)[0] === N);
    return t ? String(t.ma_fms).trim().padStart(3, '0') : '';
  }

  const api = { calculate, pickTier, feeCode, listRoutes, listShippers, shipperRequired, listScopes, applyPct, settings, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FmsEngine = api;
})(typeof self !== 'undefined' ? self : this);
