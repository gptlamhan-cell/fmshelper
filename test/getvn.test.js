// Luồng GETVN (lô thường): EXW → SALEM (USD), CIF → GREAT EASTERN (VND), FCL / LCL
const E = require('../extension/engine.js'); const H = require('./getvn-rows.json');
const toObj = (keys, rows) => rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
const KK = ['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl','chay_ca_luong'];
const BK = ['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang','bac_thang'];
const rules = { TEN_PHI: [], CAI_DAT: [{ ten: 'FSC', gia_tri: 15 }], KHACH: toObj(KK, H.K), BIEU_GIA: toObj(BK, H.B) };
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('✓', m); };
const on = (r) => r.lines.filter((l) => !l.off);
const sum = (r) => Math.round(on(r).reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;
ok(E.listScopes(rules, 'GETVN').join('/').includes('FCL') && E.listScopes(rules, 'GETVN').join('/').includes('LCL'), 'loại hàng FCL / LCL');

let r = E.calculate(rules, { route: 'GETVN', shipper: 'EXW', scope: 'FCL', c20: 1, c40: 1, fsc: 15, sets: 1 });
ok(r.customer.code === 'VN24163' && r.customer.currency === 'USD', 'EXW → SALEM VN24163 USD');
ok(!r.lines.some((l) => l.need), 'không chặn chạy (O/F, TELEX trống = bỏ tick)');
ok(r.lines.filter((l) => l.code === '419').length === 2 && r.lines.filter((l) => l.code === '419').every((l) => l.off), 'O/F 2 dòng 20/40 đang bỏ tick');
// 20+40: THC 360, DOC 40, SEAL 20, CUSTOMS 50, TRUCKING 270, FSC 40.5, LOLO 200, C/O 40 = 1020.5
ok(sum(r) === 1020.5, 'EXW FCL 1×20 + 1×40 = 1020.5 (' + sum(r) + ')');
ok(r.lines.every((l) => l.vat == null), 'SALEM không VAT');

r = E.calculate(rules, { route: 'GETVN', shipper: 'CIF', scope: 'FCL', c20: 0, c40: 1, fsc: 15, sets: 1, rate: 26160 });
ok(r.customer.code === 'VN25025' && r.lines.every((l) => l.mode === 'CVT'), 'CIF → GREAT EASTERN VN25025, USD→VND (cvt)');
// 40: CUSTOMS 50, TRUCKING 140, FSC 21, LOLO 120, C/O 40 = 371; THC/DOC/SEAL/TELEX/AFS/HANDLING trống
ok(sum(r) === 371 && r.lines.filter((l) => l.off).length === 6, 'CIF FCL 1×40 = 371, 6 dòng nhập tay đang bỏ tick');
ok(r.lines.find((l) => l.code === '674') && r.lines.every((l) => l.vat === 8), 'có AFS 674, VAT 8%');

r = E.calculate(rules, { route: 'GETVN', shipper: 'CIF', scope: 'LCL', cbm: 3.25, fsc: 15, sets: 1, rate: 26160 });
ok(sum(r) === 90 && r.lines.filter((l) => l.optional).length === 9, 'CIF LCL: chỉ Customs 50 + C/O 40, 9 dòng nhập tay');
const cfs = r.lines.find((l) => l.code === '282');
ok(cfs.qty === 3.25 && cfs.unit === 'CBM', 'CFS LCL qty = 3.25 CBM');
r = E.calculate(rules, { route: 'GETVN', shipper: 'EXW', scope: 'LCL', cbm: 2, fsc: 15, sets: 1 });
ok(r.customer.code === 'VN24163' && !r.lines.some((l) => l.code === '761'), 'EXW LCL → SALEM, không có LOLO');
console.log('OK GETVN');
