// ============================================================
// LÔ GOM HÀNG: tính (B) COST TO OPL, (C) THU HỘ shipper, NET = B − C → 1 dòng OCEAN FREIGHT cho OPL.
// Hai kiểu lô (cột "loai" trong CONSOL_PHI): CFS-CY (đóng cont gom) và LCL (CFS-CFS, hàng lẻ thuần).
// Chạy được trong Node để test. Luật lấy từ Sheet: CONSOL_PHI, KHACH, BIEU_GIA, TEN_PHI, CAI_DAT.
// ============================================================
(function (root) {
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.FmsEngine;
  const num = E.num;
  const up = (s) => String(s || '').trim().toUpperCase();
  const r2 = (n) => Number(Math.round(Number(n) + 'e2') + 'e-2');
  const r3 = (n) => Math.round(Number(n) * 1000) / 1000;
  const scopes = (v) => String(v || '').split(';').map(up).filter(Boolean);

  // ---------- Nhận diện shipper từ HBL Remark ----------
  // Chữ Hán phồn thể → giản thể (để người nhập gõ kiểu nào cũng nhận ra)
  const T2S_PAIRS = '樂乐寶宝亞亚興兴億亿華华來来鴻鸿業业東东發发達达國国廠厂貿贸際际運运輸输製制實实豐丰協协聯联進进錦锦龍龙鳳凤馬马灣湾臺台號号萬万與与為为廣广開开間间門门關关長长陳陈張张鄭郑劉刘楊杨黃黄吳吴葉叶蘇苏鄧邓謝谢羅罗韓韩嚴严鍾钟馮冯歐欧線线紡纺織织絲丝紙纸綠绿藍蓝紅红銀银鐵铁鋼钢鋁铝銅铜機机電电膠胶頭头體体藝艺術术書书學学園园圓圆環环寧宁靜静昇升時时會会車车貨货倉仓庫库記记設设計计創创麗丽寶宝儀仪產产務务員员衛卫視视質质資资讓让認认說说農农氣气價价覺觉當当廳厅總总濟济數数東东傑杰師师氣气嵐岚順顺雲云偉伟榮荣輝辉鵬鹏濤涛綸纶縫缝範范勝胜慶庆圖图濱滨島岛鑽钻鋒锋銳锐聖圣誠诚謙谦鎂镁鋅锌齊齐擁拥匯汇滙汇檢检測测試试驗验鞏巩彥彦濰潍廈厦愛爱戰战盧卢陸陆劍剑鐘钟頓顿聲声橋桥';
  const T2S = {};
  for (let i = 0; i + 1 < T2S_PAIRS.length; i += 2) T2S[T2S_PAIRS[i]] = T2S_PAIRS[i + 1];
  const norm = (s) => [...up(s)].map((c) => T2S[c] || c).join('').replace(/[\s.\-_,，;；、()（）/\\:：'"]/g, '');
  const kwList = (k) => [k.shipper, ...String(k.nhan_dien_hbl || '').split(/[;,，；、|]/)].map(norm).filter((x) => x.length >= 2);

  function matchShipper(rules, route, remark) {
    const R = norm(remark);
    if (!R) return '';
    // Từ khoá Latin ngắn (≤ 2 chữ, vd HY, PH, EP) chỉ khớp khi đứng riêng thành 1 chữ trong remark (không khớp PH trong PHONG)
    const tokens = up(remark).split(/[^A-Z0-9]+/).filter(Boolean);
    const hit = (kw) => (/^[A-Z0-9]{1,2}$/.test(kw) ? tokens.includes(kw) : R.includes(kw));
    const hits = (rules.KHACH || []).filter((k) => up(k.ma_luong) === up(route) && up(k.shipper))
      .map((k) => ({ id: up(k.shipper), kws: kwList(k).filter(hit) })).filter((h) => h.kws.length);
    // từ khoá ngắn nằm trong từ khoá dài hơn của shipper khác (vd PAIHO trong PAIHONG) → bỏ, ưu tiên khớp dài hơn
    const all = hits.flatMap((h) => h.kws.map((kw) => ({ id: h.id, kw })));
    const keep = hits.filter((h) => h.kws.some((kw) => !all.some((o) => o.id !== h.id && o.kw.length > kw.length && o.kw.includes(kw))));
    const ids = [...new Set(keep.map((h) => h.id))];
    return ids.length === 1 ? ids[0] : ''; // 0 hoặc nhiều kết quả → để người dùng chọn
  }

  // ---------- Biểu giá của shipper dùng cho lô gom ----------
  // CFS-CY: dòng có loại hàng chứa "CONSOL". LCL: ưu tiên dòng chứa "LCL", không có thì dùng chung biểu "CONSOL".
  function shipperRows(rules, route, shipper, cbm, mode) {
    const all = (rules.BIEU_GIA || []).filter((r) => up(r.ma_luong) === up(route) && up(r.shipper) === up(shipper));
    const pick = (word) => all.filter((r) => {
      const sc = scopes(r.loai_hang);
      if (sc.length && !sc.some((s) => s.includes(word))) return false;
      const t = sc.join(' ');
      if (/<\s*10\s*CBM/.test(t) && !(cbm < 10)) return false;
      if (/>\s*10\s*CBM/.test(t) && !(cbm >= 10)) return false;
      return true;
    });
    let rows = mode === 'LCL' ? pick('LCL') : [];
    if (!rows.length) rows = pick('CONSOL');
    return rows.sort((a, b) => (num(a.thu_tu) || 999) - (num(b.thu_tu) || 999));
  }

  /**
   * input = { route, pol, mode: 'CFS-CY' | 'LCL', c20, c40, fsc, rate,
   *           hbls: [{ hbl, remark, shipper, pkgs, kgs, cbm }],
   *           manual: { key: giá },          // giá sửa tay ở bảng (B)
   *           off: { key: true/false },       // bỏ tick / tick dòng (B)
   *           fobEdits: { 'SHIPPER|i': { price, off } } }  // sửa dòng thu shipper (C)
   */
  // Mã phí FMS theo tên phí trên sheet COST (cột ma_phi ở CONSOL_PHI ghi đè nếu có)
  const FEE_CODES = { 'OCEAN FREIGHT': '419', 'O/F': '419', THC: '006', DOC: '411', SEAL: '624', 'TELEX RELEASE': '768', TLX: '768',
    CFS: '282', 'LCL HANDLING FEE': '705', 'CONSOL HANDLING': '705', 'LCL FEE': '705', 'LCL CHARGE': '705', 'SRVN HANDLING': '407',
    HANDLING: '407', HDL: '407', 'CUSTOMS LIQUIDATION': '672', 'LIFT ON/OFF': '761', LOLO: '761', CUSTOMS: '629', LSS: '532',
    EBS: '281', RR: '729', EFS: '862', AFR: '649', BL: '748', 'INFRASTRUCTURE FEE': '669' };
  function codeOf(name) {
    const n = up(name).replace(/\s+/g, ' ').trim();
    if (FEE_CODES[n]) return FEE_CODES[n];
    if (/^FSC\b|FUEL/.test(n)) return '865';
    if (/^TRUCKING\b/.test(n)) return '421';
    if (/O\/F|OCEAN FREIGHT/.test(n)) return '419';
    return '';
  }

  function calcConsol(rules, input) {
    const route = up(input.route), pol = up(input.pol), mode = up(input.mode) === 'LCL' ? 'LCL' : 'CFS-CY';
    const c20 = num(input.c20) || 0, c40 = num(input.c40) || 0;
    const hbls = input.hbls || [];
    const manual = input.manual || {}, offMap = input.off || {}, fobEdits = input.fobEdits || {};
    const fsc = num(input.fsc) || 0;
    const totCBM = r3(hbls.reduce((s, h) => s + (num(h.cbm) || 0), 0));
    const totKGS = r2(hbls.reduce((s, h) => s + (num(h.kgs) || 0), 0));
    const need = [];
    const B = [];
    const ov = (k, v) => { const m = num(manual[k]); return m == null ? v : m; };
    const isOff = (k, dflt) => (offMap[k] === undefined ? dflt : !!offMap[k]);
    // Thêm dòng FSC đi kèm 1 dòng trucking (FSC % nhập ở ô FSC)
    const addFsc = (l, label) => {
      if (!fsc) return;
      B.push({ key: l.key + ':FSC', label: 'FSC – ' + label, code: '865', price: l.price == null ? null : r2(l.price * l.qty * fsc / 100), qty: 1, unit: 'SET',
        note: fsc + '% × ' + label, pct: fsc, pctOfKeys: [l.key], off: isOff(l.key + ':FSC', !!l.off), follows: l.key });
    };

    // ---- (B1) phí theo lô: tab CONSOL_PHI (theo luồng + cảng + kiểu lô) ----
    const rows = (rules.CONSOL_PHI || []).filter((r) => up(r.ma_luong) === route && (!up(r.pol) || up(r.pol) === pol) &&
      (up(r.loai) || 'CFS-CY') === mode).sort((a, b) => (num(a.thu_tu) || 999) - (num(b.thu_tu) || 999));
    if (!rows.length) need.push(`Chưa có phí ${mode} cho ${route} / ${pol} trong tab CONSOL_PHI`);
    for (const r of rows) {
      const basis = up(r.cach_tinh), label = r.ten_phi, p = num(r.gia), p20 = num(r.gia_20), p40 = num(r.gia_40);
      const key = 'L:' + up(label);
      const base = { key, label, note: r.ghi_chu || '', code: String(r.ma_phi || '').trim() || codeOf(label) };
      const kemFsc = !!String(r.kem_fsc || '').trim();
      const push = (l) => { B.push(l); if (kemFsc) addFsc(l, label); };
      if (basis === 'CONT' || ((basis === 'NHAP' || basis === 'TUY_CHON') && up(r.unit) === 'CONT')) {
        [['20', c20, p20], ['40', c40, p40]].forEach(([t, q, pp]) => {
          if (!q) return;
          const k = key + ':' + t, price = ov(k, pp ?? p);
          push({ ...base, key: k, price, qty: q, unit: t === '20' ? "20'DC" : "40'HQ", manual: basis !== 'CONT',
            optional: basis === 'TUY_CHON', off: isOff(k, basis === 'TUY_CHON' && price == null) });
        });
      } else if (basis === 'SET' || basis === 'SHIPMENT') {
        push({ ...base, price: ov(key, p), qty: 1, unit: basis, off: isOff(key, false) });
      } else if (basis === 'CBM') {
        const min = (num(r.min_20) || 0) * c20 + (num(r.min_40) || 0) * c40;
        push({ ...base, price: ov(key, p), qty: r3(Math.max(totCBM, min)), unit: 'CBM', qtyF: min ? `MAX(${min},{CBM})` : '{CBM}', off: isOff(key, false) });
      } else if (basis === 'RT') {
        const per = num(r.cbm_moi_rt) || 1;
        const min = (num(r.min_20) || 0) * c20 + (num(r.min_40) || 0) * c40;
        const rt = Math.max(totCBM / per, totKGS / 1000, min);
        push({ ...base, price: ov(key, p), qty: r3(rt), unit: 'RT', qtyF: `MAX(${min},{CBM}/${per},{KGS}/1000)`, off: isOff(key, false) });
      } else if (basis === 'HBL') {
        const lo = num(r.min), hi = num(r.max), pr = ov(key, p);
        let amt = pr * hbls.length;
        if (lo != null) amt = Math.max(lo, amt);
        if (hi != null) amt = Math.min(hi, amt);
        push({ ...base, price: pr, qty: hbls.length, unit: 'HBL', amount: amt, lo, hi, off: isOff(key, false),
          note: base.note || `${p}/HBL × ${hbls.length} HBL${lo != null ? ', min ' + lo : ''}${hi != null ? ', max ' + hi : ''}` });
      } else if (basis === 'NHAP' || basis === 'TUY_CHON') {
        const price = ov(key, p), u = up(r.unit) || 'SHIPMENT';
        const per = num(r.cbm_moi_rt) || 1;
        const qty = u === 'RT' ? r3(Math.max(totCBM / per, totKGS / 1000)) : u === 'CBM' ? totCBM : 1;
        push({ ...base, price, qty, unit: u, qtyF: u === 'RT' ? `MAX({CBM}/${per},{KGS}/1000)` : u === 'CBM' ? '{CBM}' : undefined,
          manual: true, optional: basis === 'TUY_CHON',
          off: isOff(key, basis === 'TUY_CHON' && price == null) });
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

    const C = [];
    const fobRuns = [];
    for (const g of byShipper.values()) {
      g.cbm = r3(g.cbm);
      const k = (rules.KHACH || []).find((x) => up(x.ma_luong) === route && up(x.shipper) === g.shipper);
      if (!k) { need.push('Shipper ' + g.shipper + ' chưa có trong KHACH'); continue; }
      const term = up(k.dieu_kien) || 'FOB';
      const rws = shipperRows(rules, route, g.shipper, g.cbm, mode);
      const noCharge = /kh[oô]ng\s*thu|不收/i.test(String(k.ghi_chu || '') + ' ' + String(k.ten || ''));
      if ((term === 'FOB' || term === 'CIF') && noCharge) continue; // FOB nhưng không thu shipper → không có (C)
      if (term === 'FOB' || term === 'CIF') {
        if (!rws.length) { need.push(`Shipper ${g.shipper} (${term}) chưa có biểu giá thu shipper (loại hàng CONSOL${mode === 'LCL' ? '/LCL' : ''})`); continue; }
        const sc = [...new Set(rws.flatMap((r) => scopes(r.loai_hang)))][0] || '';
        let res;
        try {
          res = E.calculate(rules, { route, shipper: g.shipper, scope: sc, cbm: g.cbm, rt: Math.max(g.cbm, g.kgs / 1000), sets: 1, hbl: g.idx.length, rate: input.rate, fsc: input.fsc });
        } catch (e) { need.push(e.message); continue; }
        // áp sửa tay của người dùng (giá / bỏ tick) cho từng dòng thu shipper
        res.lines.forEach((l, i) => {
          const ed = fobEdits[g.shipper + '|' + i];
          if (!ed) return;
          if (ed.price !== undefined && ed.price !== null) { l.price = ed.price; if (/^(Nhập giá|Thiếu giá)/.test(l.need)) l.need = ''; }
          if (ed.off !== undefined) { l.off = !!ed.off; if (l.pctBase) l.userOff = !!ed.off; }
        });
        E.applyPct(res.lines);
        // (C) = tổng các dòng thu shipper đang được tick (USD)
        let perCbm = 0, perSet = 0; const parts = [];
        res.lines.forEach((l) => {
          if (l.off || l.price == null) return;
          if (l.priceCur !== 'USD') { need.push(`${g.shipper}: dòng ${l.label || l.code} tính bằng ${l.priceCur} – (C) chỉ cộng dòng USD`); return; }
          if (l.unit === 'CBM' || l.unit === 'RT') { perCbm += l.price; parts.push(`${l.label || l.name} ${l.price}/${l.unit}`); }
          else { perSet += r2(l.price * l.qty); parts.push(`${l.label || l.name} ${l.price}${l.qty !== 1 ? '×' + l.qty : ''}/${String(l.unit).toLowerCase()}`); }
        });
        const q = r2(g.cbm);
        const total = r2(perCbm * q + perSet);
        C.push({ shipper: g.shipper, name: k.ten, idx: g.idx, cbm: q, perCbm: r2(perCbm), perSet: r2(perSet), total, note: parts.join(' + '), term });
        fobRuns.push({ shipper: g.shipper, customer: res.customer, lines: res.lines, totals: res.totals });
      } else {
        // FCA / EXW: phí của shipper (customs, trucking…) tính VÀO OPL (B), không nhập dòng riêng
        const local = [];
        for (const r of rws) {
          const basis = up(r.cach_tinh), mk = 'S:' + g.shipper + ':' + up(r.ten_phi);
          if (basis === 'PCT') continue;
          const label = up(r.ten_phi) + ' – ' + g.shipper;
          let qty = 1, unit = r.unit || 'SET';
          const price = ov(mk, num(r.gia));
          if (basis === 'CBM') { qty = r2(g.cbm); unit = 'CBM'; }
          const optional = basis === 'TUY_CHON';
          const line = { key: mk, label, price, qty, unit, note: r.ghi_chu || term + ' shipper', manual: basis === 'NHAP' || optional,
            optional, off: isOff(mk, optional && price == null), code: String(r.ma_phi || '') || codeOf(r.ten_phi) };
          local.push(line); B.push(line);
        }
        // FSC = % × trucking nội địa của shipper (gia trống → lấy % ở ô FSC)
        for (const r of rws.filter((x) => up(x.cach_tinh) === 'PCT')) {
          const pct = num(r.gia) ?? fsc;
          if (!pct) continue;
          const of = String(r.pct_cua || '').split(/[;,\s]+/).filter(Boolean).map((c) => c.padStart(3, '0'));
          const bases = local.filter((l) => of.includes(l.code.padStart(3, '0')));
          if (!bases.length) continue;
          const on = bases.filter((l) => !l.off);
          const amt = on.reduce((s, l) => s + (l.price || 0) * l.qty, 0);
          const fk = 'S:' + g.shipper + ':FSC';
          B.push({ key: fk, label: 'FSC – ' + g.shipper, code: '865', price: r2(amt * pct / 100), qty: 1, unit: 'SET',
            note: pct + '% × local trucking only', pct, pctOfKeys: bases.map((l) => l.key), off: isOff(fk, !on.length) });
        }
      }
    }

    // FSC đi kèm: tính lại theo dòng gốc (khi gốc bỏ tick thì FSC cũng bỏ)
    B.forEach((l) => {
      if (!l.follows) return;
      const b = B.find((x) => x.key === l.follows);
      if (b) { l.price = b.price == null ? null : r2(b.price * b.qty * l.pct / 100); if (b.off && offMap[l.key] === undefined) l.off = true; }
    });
    B.forEach((l) => {
      if (l.price == null) l.amount = null;
      else if (l.unit === 'HBL') { let a = l.price * l.qty; if (l.lo != null) a = Math.max(l.lo, a); if (l.hi != null) a = Math.min(l.hi, a); l.amount = r2(a); }
      else l.amount = r2(l.price * l.qty);
      if (l.price == null && !l.off) need.push('Nhập giá: ' + l.label + (l.unit && /'/.test(l.unit) ? ' ' + l.unit : ''));
    });
    const totalB = r2(B.reduce((s, l) => s + (l.off ? 0 : (l.amount || 0)), 0));
    const totalC = r2(C.reduce((s, c) => s + c.total, 0));
    const net = r2(totalB - totalC);

    // Dòng OPL duy nhất trên FMS: OCEAN FREIGHT; NET âm → AP trả OPL
    const opl = (rules.KHACH || []).find((x) => up(x.ma_luong) === route && up(x.loai_khach) === 'NN');
    const single = mode === 'CFS-CY' && (c20 + c40 === 1);
    // Tách từng dòng: chỉ khi lô thuần OPL (C = 0), NET ≥ 0 và không có dòng âm
    const onB = B.filter((l) => !l.off);
    const canSplit = !C.length && net >= 0 && onB.every((l) => (l.amount || 0) >= 0);
    const splitWant = input.split === 'split' ? true : input.split === 'single' ? false : canSplit;
    const split = splitWant && canSplit;
    let lines, splitTotal = null;
    if (split) {
      lines = onB.map((l) => {
        const clamp = l.unit === 'HBL' && r2(l.price * l.qty) !== l.amount; // min/max HBL → nhập thành tiền 1 dòng
        const qty = clamp ? 1 : r2(l.qty), price = clamp ? l.amount : l.price;
        if (!l.code) need.push('Thiếu mã phí FMS cho dòng ' + l.label + ' (thêm cột ma_phi ở CONSOL_PHI)');
        return { code: l.code, name: l.label, price, qty, ar: true, mode: 'USD', vat: null, unit: clamp ? 'SET' : l.unit, priceCur: 'USD', need: '' };
      });
      splitTotal = r2(lines.reduce((s, l) => s + r2(l.price * l.qty), 0));
    } else {
      lines = [{ code: '419', name: 'OCEAN FREIGHT', price: Math.abs(net), qty: 1, ar: net >= 0, mode: 'USD', vat: null,
        unit: single ? (c40 ? "40'HQ" : "20'DC") : 'SHIPMENT', priceCur: 'USD', need: '' }];
    }
    const oplRun = opl ? {
      customer: { route, name: opl.ten, keyword: opl.tu_khoa_fms, code: opl.ma_fms, type: 'NN', currency: 'USD', accType: 'Foreign Bill' },
      lines, split, canSplit, splitTotal,
    } : null;
    if (!opl) need.push('Không tìm thấy khách nước ngoài (OPL) của luồng ' + route + ' trong KHACH');

    return { route, pol, mode, c20, c40, totCBM, totKGS, hbls, B, C, totalB, totalC, net, fobRuns, oplRun, need: [...new Set(need)] };
  }

  // Danh sách kiểu lô có trong CONSOL_PHI của 1 luồng + cảng
  function listModes(rules, route, pol) {
    const s = new Set((rules.CONSOL_PHI || []).filter((r) => up(r.ma_luong) === up(route) && (!up(r.pol) || up(r.pol) === up(pol)))
      .map((r) => up(r.loai) || 'CFS-CY'));
    return [...s];
  }

  const api = { codeOf, FEE_CODES, calcConsol, matchShipper, listModes, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FmsConsol = api;
})(typeof self !== 'undefined' ? self : this);
