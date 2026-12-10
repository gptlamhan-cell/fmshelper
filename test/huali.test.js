const assert = require('assert'); const C = require('../extension/consol.js'); const E = require('../extension/engine.js');
const D = require('./peihai-evi-rows.json'), H = require('./huali-rows.json'), P0 = require('./consol-phi.json');
const toObj = (keys, rows) => rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
const KK = ['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl','chay_ca_luong'];
const BK = ['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang','bac_thang'];
const PK = ['thu_tu','ma_luong','pol','ten_phi','cach_tinh','gia','gia_20','gia_40','min_20','min_40','cbm_moi_rt','min','max','unit','ghi_chu','loai','kem_fsc'];
const TEN_PHI = [['CFS','282','CFS'],['DOC','411','DOCUMENTATION FEE'],['THC','006','THC']].map(([a,b,c]) => ({ ten_bao_gia: a, ma_fms: b, ten_fms: c }));
const rules = { TEN_PHI, CAI_DAT: [{ ten: 'FSC', gia_tri: 15 }],
  KHACH: toObj(KK, [['HUALI','ORIENTAL POWER LOGISTICS (OPLTXG)','ORIENTAL','VN25208','NN','USD','Foreign Bill','','AMARA','FCA','AMARA; 亞欣'], ...H.K]),
  BIEU_GIA: toObj(BK, H.B), CONSOL_PHI: toObj(PK, [...P0.slice(2), ...H.P]) };

// 1) Nhận diện shipper: phồn thể / giản thể / tiếng Anh / dấu câu lẫn lộn
const m = (r) => C.matchShipper(rules, 'HUALI', r);
assert.equal(m('鴻福 INV123'), 'HUNG FU');      // phồn thể 鴻 → 鸿
assert.equal(m('高乐 order'), 'GAOLE');         // giản thể 乐 ↔ 樂
assert.equal(m('Xiang-Jiang Group'), 'XIANG JIANG');
assert.equal(m('亚欣材料'), 'AMARA');
assert.equal(m('宝塑'), 'BAOSU');
assert.equal(m('昶勇 EVAN'), 'ETERNAL PROWESS');
console.log('✓ nhận diện alias (phồn thể/giản thể)');

// 2) Bậc thang Eternal Prowess / Myvi
const t = (cbm) => E.calculate(rules, { route: 'HUALI', shipper: 'MYVI', scope: 'CONSOL', cbm, rate: 26000 }).lines.map((l) => [l.code, l.price, l.qty]);
assert.deepEqual(t(10), [['282', 35, 10], ['411', 60, 1]]);
assert.deepEqual(t(20), [['411', 400, 1]]);
assert.deepEqual(t(39.52), [['411', 600, 1]]);
console.log('✓ bậc thang: 10 CBM → CFS 35×10 + DOC 60 · 20 → DOC 400 · 39,52 → DOC 600');

// 3) HCM CFS-CY: 1×20', shipper FOB + CIF + bậc thang + ISA (EXW), FSC 20%
const hb = [['GB',2.11,300],['子永',2.21,300],['百期',2.72,300],['安安',7.65,800],['ISA',1,150],['昶勇',39.52,3000]]
  .map(([rm, cbm, kgs], i) => ({ hbl: 'H' + i, remark: rm, cbm, kgs, pkgs: 1 }));
hb.forEach((h) => (h.shipper = m(h.remark)));
assert.deepEqual(hb.map((h) => h.shipper), ['GB LIGHT', 'ZING YONG', 'PAIHONG', 'ANAN', 'ISA', 'ETERNAL PROWESS']);
let r = C.calcConsol(rules, { route: 'HUALI', pol: 'HCM', mode: 'CFS-CY', c20: 1, fsc: 20, rate: 26000, hbls: hb, manual: { 'L:OCEAN FREIGHT:20': 300 } });
const cTot = Object.fromEntries(r.C.map((c) => [c.shipper, c.total]));
assert.deepEqual(cTot, { 'GB LIGHT': 102.2, 'ZING YONG': 159.45, PAIHONG: 182.4, ANAN: 227.7, 'ETERNAL PROWESS': 600 });
const isa = r.B.filter((l) => /ISA/.test(l.label)).map((l) => [l.label, l.amount]);
assert.deepEqual(isa, [['CUSTOMS – ISA', 50], ['TRUCKING – ISA', 70], ['FSC – ISA', 14]]);
assert.ok(r.B.filter((l) => /^TRUCKING \d/.test(l.label)).every((l) => l.off), '3 dòng trucking tuỳ chọn mặc định bỏ tick');
assert.equal(r.need.length, 0, r.need.join('; '));
console.log('✓ HCM CFS-CY: B', r.totalB, '· C', r.totalC, '· NET', r.net);

// 4) Tick trucking tuỳ chọn → FSC tự đi kèm
r = C.calcConsol(rules, { route: 'HUALI', pol: 'HCM', mode: 'CFS-CY', c20: 1, fsc: 15, rate: 26000, hbls: hb,
  manual: { 'L:OCEAN FREIGHT:20': 300, 'L:TRUCKING 1': 80 }, off: { 'L:TRUCKING 1': false } });
const tr = r.B.filter((l) => /TRUCKING 1/.test(l.label)).map((l) => [l.label, l.amount, !!l.off]);
assert.deepEqual(tr, [['TRUCKING 1', 80, false], ['FSC – TRUCKING 1', 12, false]]);
console.log('✓ trucking tuỳ chọn + FSC đi kèm');

// 5) LCL HCM: 1 shipper, RT = max(CBM, tấn); O/F −35/RT; NET âm → AP trả OPL
const lcl = [{ hbl: 'L1', remark: 'ZING YONG', cbm: 3.5, kgs: 4200, pkgs: 5 }]; lcl[0].shipper = m(lcl[0].remark);
r = C.calcConsol(rules, { route: 'HUALI', pol: 'HCM', mode: 'LCL', fsc: 15, rate: 26000, hbls: lcl });
assert.equal(r.B.find((l) => l.label === 'LCL O/F TO JKT').qty, 4.2);
assert.equal(r.totalB, 85.2); assert.equal(r.totalC, 217.5); assert.equal(r.net, -132.3);
assert.equal(r.oplRun.lines[0].ar, false); assert.equal(r.oplRun.lines[0].price, 132.3); assert.equal(r.oplRun.lines[0].unit, 'SHIPMENT');
console.log('✓ LCL HCM: B 85,2 · C 217,5 · NET −132,3 → AP trả OPL');

// 6) LCL HPH: LSS tuỳ chọn mặc định bỏ; Yi Sheng thu theo biểu LCL có O/F
const ys = [{ hbl: 'Y1', remark: '亦昇', cbm: 2, kgs: 500, pkgs: 1 }]; ys[0].shipper = m(ys[0].remark);
r = C.calcConsol(rules, { route: 'HUALI', pol: 'HPH', mode: 'LCL', fsc: 15, rate: 26000, hbls: ys });
assert.ok(r.B.find((l) => l.label === 'LSS').off);
assert.equal(r.C[0].total, 18 * 2 + (7 + 10 + 3 + 5) * 2 + 25 + 20 + 20);
console.log('✓ LCL HPH + Yi Sheng:', r.C[0].total, '· NET', r.net);

// 7) Bỏ tick 1 dòng thu shipper → (C) giảm tương ứng
r = C.calcConsol(rules, { route: 'HUALI', pol: 'HCM', mode: 'CFS-CY', c20: 1, fsc: 20, rate: 26000, hbls: hb, manual: { 'L:OCEAN FREIGHT:20': 300 },
  fobEdits: { 'ANAN|4': { off: true } } });
assert.equal(r.C.find((c) => c.shipper === 'ANAN').total, 197.7);
console.log('✓ bỏ tick dòng thu shipper → C giảm');
console.log('OK HUALI – tất cả test đạt');

// Bổ sung 10/12: 宝尊 (giản thể) → XINWEI, 百年和 → BACH NIEN HOA, lô HPH 2578
{
  const ok2 = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } };
  ok2(C.matchShipper(rules, 'HUALI', '宝尊') === 'XINWEI', '宝尊');
  ok2(C.matchShipper(rules, 'HUALI', '寶尊 PO 1') === 'XINWEI', '寶尊');
  ok2(C.matchShipper(rules, 'HUALI', '百年和') === 'BACH NIEN HOA', '百年和');
  const r = C.calcConsol(rules, { route: 'HUALI', pol: 'HPH', mode: 'CFS-CY', c20: 0, c40: 1, fsc: 10, rate: 26160,
    hbls: [{ hbl: 'A', shipper: 'XINWEI', cbm: 55.29, kgs: 7920.28 }, { hbl: 'B', shipper: 'BACH NIEN HOA', cbm: 4.9, kgs: 461.42 }],
    manual: { 'L:OCEAN FREIGHT:40': 1250 } });
  ok2(Math.abs(r.net - 2160.95) < 0.001 && !r.need.length, 'HPH 2578 net ' + r.net + ' need ' + JSON.stringify(r.need));
  console.log('OK bổ sung 2578: NET', r.net);
}

// Tách dòng OPL (lô thuần OPL)
{
  const ok3 = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } };
  const base = { route: 'HUALI', pol: 'HPH', mode: 'CFS-CY', c20: 0, c40: 1, fsc: 10, rate: 26160,
    hbls: [{ hbl: 'A', shipper: 'XINWEI', cbm: 55.29, kgs: 7920.28 }, { hbl: 'B', shipper: 'BACH NIEN HOA', cbm: 4.9, kgs: 461.42 }],
    manual: { 'L:OCEAN FREIGHT:40': 1250 } };
  const r = C.calcConsol(rules, base);
  const L = r.oplRun.lines;
  console.log(L.map((l) => `${l.code} ${l.name} ${l.price}×${l.qty} ${l.unit}`).join('\n'));
  ok3(r.oplRun.split && L.length === 11 && r.oplRun.splitTotal === 2160.95, 'split 2578');
  ok3(L.map((l) => l.code).join(',') === '419,006,411,624,768,705,282,421,761,672,407', 'codes ' + L.map((l) => l.code));
  ok3(L.every((l) => l.ar && l.mode === 'USD'), 'AR USD');
  const r1 = C.calcConsol(rules, { ...base, split: 'single' });
  ok3(r1.oplRun.lines.length === 1 && r1.oplRun.lines[0].price === 2160.95, 'single');
  // trucking tuỳ chọn + FSC → mã 421 + 865; HBL bị chặn min → nhập thành tiền
  const r2 = C.calcConsol(rules, { ...base, manual: { ...base.manual, 'L:TRUCKING 1': 100 } });
  const t = r2.oplRun.lines.slice(-2).map((l) => l.code + ':' + l.price).join(' ');
  ok3(t === '421:100 865:10', 'trucking ' + t);
  // LCL HCM NET âm → 1 dòng AP
  const r3 = C.calcConsol(rules, { route: 'HUALI', pol: 'HCM', mode: 'LCL', fsc: 10, hbls: [{ hbl: 'X', shipper: 'GAOLE', cbm: 3.5, kgs: 4200 }] });
  ok3(!r3.oplRun.split && !r3.oplRun.canSplit && r3.oplRun.lines.length === 1 && r3.oplRun.lines[0].code === '419', 'LCL gom 1 dòng');
  console.log('OK tách dòng OPL');
}

// Shipper mới 10/12: FOB không thu (VENUS, THUAN ICH, ARESA, BACH NIEN HOA), FCA YUECHANG, FOB thu XINXIANG
{
  const ok4 = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } };
  const mm = (t) => C.matchShipper(rules, 'HUALI', t);
  ok4(mm('加久') === 'THUAN ICH' && mm('加九') === 'THUAN ICH' && mm('永弘') === 'VENUS' && mm('百捷') === 'ARESA' && mm('裕昌') === 'YUECHANG' && mm('金岚') === 'XINXIANG' && mm('金嵐') === 'XINXIANG', 'alias mới');
  const r = C.calcConsol(rules, { route: 'HUALI', pol: 'HPH', mode: 'CFS-CY', c20: 0, c40: 1, fsc: 10, rate: 26160, manual: { 'L:OCEAN FREIGHT:40': 1250 },
    hbls: ['VENUS', 'THUAN ICH', 'ARESA', 'BACH NIEN HOA', 'YUECHANG', 'XINXIANG'].map((s, i) => ({ hbl: 'H' + i, shipper: s, cbm: 2, kgs: 100 })) });
  ok4(!r.need.length, 'need ' + r.need);
  ok4(r.C.length === 1 && r.C[0].shipper === 'XINXIANG' && r.C[0].total === 150, 'C ' + JSON.stringify(r.C.map((c) => [c.shipper, c.total])));
  ok4(r.fobRuns.length === 1 && r.fobRuns[0].customer.code === 'VN25267', 'fob run');
  console.log('OK shipper mới: C XINXIANG 150, NET', r.net);
}

// PAIHO ≠ PAIHONG; ISA = 德威 = TANTEC
{
  const ok5 = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } };
  const mm = (t) => C.matchShipper(rules, 'HUALI', t);
  ok5(mm('PAIHO') === 'PAIHO' && mm('PAIHONG') === 'PAIHONG' && mm('PAIHO 123') === 'PAIHO' && mm('百宏') === 'PAIHONG', 'PAIHO/PAIHONG ' + [mm('PAIHO'), mm('PAIHONG')]);
  ok5(mm('德威') === 'ISA' && mm('TANTEC') === 'ISA' && mm('Tan Tec') === 'ISA', 'ISA alias');
  console.log('OK PAIHO/PAIHONG + ISA alias');
}
