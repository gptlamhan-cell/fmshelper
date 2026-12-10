// Luồng BANGLADESH POU HUNG (HCM → CGP): CFS-CY + LCL, 3 shipper FOB + YUCHENG EXW
const C = require('../extension/consol.js'); const H = require('./pouhung-rows.json');
const toObj = (keys, rows) => rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
const KK = ['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl','chay_ca_luong'];
const BK = ['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang','bac_thang'];
const PK = ['thu_tu','ma_luong','pol','ten_phi','cach_tinh','gia','gia_20','gia_40','min_20','min_40','cbm_moi_rt','min','max','unit','ghi_chu','loai','kem_fsc','ma_phi'];
const rules = { TEN_PHI: [], CAI_DAT: [{ ten: 'FSC', gia_tri: 15 }], KHACH: toObj(KK, H.K), BIEU_GIA: toObj(BK, H.B), CONSOL_PHI: toObj(PK, H.P) };
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('✓', m); };
const m = (t) => C.matchShipper(rules, 'POUHUNG', t);
ok(m('PH') === 'PAIHO' && m('PH-001') === 'PAIHO' && m('PHONG') === '' && m('HY 123') === 'HANYOUNG' && m('Han Young') === 'HANYOUNG' && m('GLJ') === 'GOLD LONG JOHN' && m('Yu Cheng') === 'YUCHENG', 'nhận shipper (HY/PH chỉ khớp khi đứng riêng)');
ok(C.listModes(rules, 'POUHUNG', 'HCM').join('/') === 'CFS-CY/LCL', 'kiểu lô CFS-CY / LCL');

const hb = [['HANYOUNG', 10, 2000], ['GLJ', 5, 800], ['PAIHO', 8, 1500], ['YUCHENG', 3, 500]].map(([s, cbm, kgs], i) => ({ hbl: 'H' + i, shipper: m(s), cbm, kgs }));
const r = C.calcConsol(rules, { route: 'POUHUNG', pol: 'HCM', mode: 'CFS-CY', c20: 0, c40: 1, fsc: 15, rate: 26160, hbls: hb, manual: { 'L:OCEAN FREIGHT:40': 1500 } });
ok(!r.need.length, 'không thiếu gì ' + r.need);
const amt = Object.fromEntries(r.B.filter((l) => !l.off).map((l) => [l.label, l.amount]));
ok(amt.CFS === 198 && amt['SRVN HANDLING'] === 100 && amt['FSC – YUCHENG'] === 10.5 && amt['TRUCKING – YUCHENG'] === 70, 'B: CFS min 18RT=198, SRVN 25×4, YUCHENG trucking 70 + FSC 10.5');
ok(r.totalB === 2278.5, 'B = 2278.5 (' + r.totalB + ')');
const c = Object.fromEntries(r.C.map((x) => [x.shipper, x.total]));
ok(c.HANYOUNG === 320 && c['GOLD LONG JOHN'] === 207.5 && c.PAIHO === 305 && r.totalC === 832.5, 'C: HANYOUNG 320, GLJ 207.5, PAIHO 305');
ok(r.net === 1446 && !r.oplRun.split && r.oplRun.lines[0].code === '419', 'NET 1446 → 1 dòng O/F (có shipper thu hộ)');
ok(r.fobRuns.map((f) => f.customer.code).join(',') === 'VN25112,VN25305,VN24075', 'mã FMS shipper FOB');

const l = C.calcConsol(rules, { route: 'POUHUNG', pol: 'HCM', mode: 'LCL', fsc: 15, hbls: [{ hbl: 'L1', shipper: 'HANYOUNG', cbm: 2, kgs: 1000 }], manual: { 'L:LCL O/F TO CGP': 30 } });
ok(l.totalB === 159 && l.totalC === 100 && l.net === 59, `LCL: B 159 (O/F 30×2) − C 100 = 59 (${l.totalB}/${l.totalC}/${l.net})`);
const l2 = C.calcConsol(rules, { route: 'POUHUNG', pol: 'HCM', mode: 'LCL', fsc: 15, hbls: [{ hbl: 'L1', shipper: 'YUCHENG', cbm: 2, kgs: 1000 }], manual: { 'L:LCL O/F TO CGP': 30 } });
ok(l2.oplRun.split && l2.oplRun.lines[0].code === '419' && l2.oplRun.splitTotal === l2.net, 'LCL thuần OPL → tách từng dòng, O/F dương mã 419');
console.log('OK POUHUNG');
