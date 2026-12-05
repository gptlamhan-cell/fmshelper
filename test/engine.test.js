const assert=require('assert');const E=require('../extension/engine.js');const R=require('./rules-sjs.json');
// Lô thật VN26I0807: 1x40HQ, tỷ giá 25.990, O/F 1.100 → VND Income 40.374.850
let r=E.calculate(R,{route:'sjs',c40:1,sets:1,rate:25990});
const of=r.lines.find(l=>l.code==='419');assert.equal(of.need,'Nhập giá tay');of.price=1100;of.need='';
r=E.calculate(R,{route:'SJS',c40:1,sets:1,rate:25990});r.lines[0].price=1100;
let tot=r.lines.reduce((s,l)=>s+(l.mode==='CVT'?Math.round(l.price*25990):l.price)*l.qty,0);
assert.equal(tot,40374850);assert.equal(r.lines.find(l=>l.code==='419').vat,0);assert.equal(r.lines.find(l=>l.code==='006').unit,"40'HQ");
assert.equal(r.lines.find(l=>l.code==='629').mode,'VND');
// 20': THC chưa có giá → phải báo thiếu
let r2=E.calculate(R,{route:'SJS',c20:2,sets:3,rate:25990});
assert.ok(r2.lines.find(l=>l.code==='006').need);assert.equal(r2.lines.find(l=>l.code==='629').qty,3);
// PCT (FSC) và shipper riêng
const R3={KHACH:[{ma_luong:'PEIHAI',ten:'OPLTXG',ma_fms:'VN25208',loai_khach:'NN',tien_te:'USD'}],TEN_PHI:[],BIEU_GIA:[
{ma_luong:'PEIHAI',shipper:'TAN CUONG',ma_phi:'421',cach_tinh:'CONT',gia_20:170,gia_40:180,tien_te_gia:'USD'},
{ma_luong:'PEIHAI',shipper:'TAN CUONG',ma_phi:'865',cach_tinh:'PCT',gia:15,pct_cua:'421',tien_te_gia:'USD'},
{ma_luong:'PEIHAI',shipper:'',ma_phi:'411',cach_tinh:'SET',gia:40,tien_te_gia:'USD'}]};
let r3=E.calculate(R3,{route:'PEIHAI',shipper:'tan cuong',c40:1});
assert.equal(r3.lines.find(l=>l.code==='865').price,27);assert.equal(r3.totals.USD,247);assert.equal(r3.lines[0].vat,null);
// Lô hỗn hợp 1x20 + 2x40: THC tách 2 dòng
const R4=JSON.parse(JSON.stringify(R));R4.BIEU_GIA[1].gia_20=140;
let r4=E.calculate(R4,{route:'SJS',c20:1,c40:2,rate:25990});
const thc=r4.lines.filter(l=>l.code==='006');assert.equal(thc.length,2);assert.deepEqual(thc.map(l=>[l.unit,l.qty,l.price]),[["20'DC",1,140],["40'HQ",2,220]]);
// Loại hàng: CHỈ HẢI QUAN chỉ ra Customs
R4.BIEU_GIA.forEach(b=>b.loai_hang='FULL CƯỚC');R4.BIEU_GIA[5].loai_hang='FULL CƯỚC; CHỈ HẢI QUAN';
assert.deepEqual(E.listScopes(R4,'SJS'),['FULL CƯỚC','CHỈ HẢI QUAN']);
let r5=E.calculate(R4,{route:'SJS',scope:'chỉ hải quan',c40:1,sets:2});
assert.deepEqual(r5.lines.map(l=>l.code),['629']);assert.equal(r5.totals.VND,2000000);
// FSC theo % người dùng, lô 1x20 + 2x40, trucking VND
const R6={KHACH:[{ma_luong:'CHINLI',ten:'CHINLI',ma_fms:'VN24255',loai_khach:'VN',tien_te:'VND'}],TEN_PHI:[],CAI_DAT:[{ten:'FSC',gia_tri:15}],BIEU_GIA:[
{ma_luong:'CHINLI',ma_phi:'421',cach_tinh:'CONT',gia_20:3300000,gia_40:3400000,tien_te_gia:'VND',vat:8},
{ma_luong:'CHINLI',ma_phi:'865',cach_tinh:'PCT',gia:'',pct_cua:'421',tien_te_gia:'VND',vat:8}]};
assert.equal(E.settings(R6).FSC,15);
let r6=E.calculate(R6,{route:'CHINLI',c20:1,c40:2,fsc:15});
assert.deepEqual(r6.lines.map(l=>[l.code,l.unit,l.qty,l.price]),[['421',"20'DC",1,3300000],['865',"20'DC",1,495000],['421',"40'HQ",2,3400000],['865',"40'HQ",2,510000]]);
// sửa giá trucking trên bảng → FSC tự tính lại
r6.lines[0].price=2000000;E.applyPct(r6.lines);assert.equal(r6.lines[1].price,300000);
// 0% → không có FSC
assert.equal(E.calculate(R6,{route:'CHINLI',c40:1,fsc:0}).lines.filter(l=>l.code==='865').length,0);
// trucking theo chuyến (hàng lẻ)
R6.BIEU_GIA[0]={ma_luong:'CHINLI',ma_phi:'421',cach_tinh:'SHIPMENT',gia:1500000,tien_te_gia:'VND',vat:8};
let r7=E.calculate(R6,{route:'CHINLI',fsc:10});assert.equal(r7.lines[1].price,150000);assert.equal(r7.lines[1].unit,'SHIPMENT');
// Luồng FULLCHAIN: 2 khách, mỗi shipper 1 Fee Object + bảng giá riêng
const R8={TEN_PHI:[],KHACH:[{ma_luong:'FULLCHAIN',shipper:'CHINLI',ten:'CHINLI MY PHUOC',ma_fms:'VN24255',loai_khach:'VN',tien_te:'VND'},
 {ma_luong:'FULLCHAIN',shipper:'GZT',ten:'GARZITTO',ma_fms:'VN24253',loai_khach:'VN',tien_te:'VND'}],BIEU_GIA:[
 {ma_luong:'FULLCHAIN',shipper:'CHINLI',ma_phi:'768',cach_tinh:'SET',gia:650000,tien_te_gia:'VND'},
 {ma_luong:'FULLCHAIN',shipper:'GZT',ma_phi:'768',cach_tinh:'SET',gia:800000,tien_te_gia:'VND'}]};
assert.deepEqual(E.listRoutes(R8).map(r=>r.id),['FULLCHAIN']);
assert.deepEqual(E.listShippers(R8,'FULLCHAIN').map(s=>s.id),['CHINLI','GZT']);
assert.ok(E.shipperRequired(R8,'FULLCHAIN'));
assert.throws(()=>E.calculate(R8,{route:'FULLCHAIN'}),/chọn Shipper/);
let r8=E.calculate(R8,{route:'FULLCHAIN',shipper:'GZT'});
assert.equal(r8.customer.code,'VN24253');assert.equal(r8.lines.length,1);assert.equal(r8.lines[0].price,800000);
// SJS (1 khách, không shipper) vẫn chạy
assert.equal(E.calculate(R,{route:'SJS',c40:1,rate:25990}).customer.code,'VN23019');
// Thiếu mã phí → báo; thiếu mã FMS khách → lỗi
const R9={TEN_PHI:[],KHACH:[{ma_luong:'EVI',shipper:'JOIL',ten:'JOIL',ma_fms:'VN26215',loai_khach:'VN'},{ma_luong:'EVI',shipper:'X',ten:'X',ma_fms:'',loai_khach:'VN'}],
 BIEU_GIA:[{ma_luong:'EVI',shipper:'JOIL',ma_phi:'',ten_phi:'RR',cach_tinh:'CBM',gia:5,tien_te_gia:'USD'}]};
assert.equal(E.calculate(R9,{route:'EVI',shipper:'JOIL',cbm:3,rate:26000}).lines[0].need,'Thiếu mã phí FMS (ma_phi) trong Sheet');
assert.throws(()=>E.calculate(R9,{route:'EVI',shipper:'X'}),/chưa có mã FMS/);
// Dữ liệu thật vừa đẩy lên Sheet: PEIHAI Tân Cương FCL 1x40, O/F 900, FSC 15 → 1.547 (khớp VN26E2377)
const D=require('./peihai-evi-rows.json');
const toObj=(keys,rows)=>rows.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]])));
const RR={TEN_PHI:[],KHACH:toObj(['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper'],D.K),
 BIEU_GIA:toObj(['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang'],D.B)};
let rp=E.calculate(RR,{route:'PEIHAI',shipper:'TAN CUONG',scope:'FCL',c40:1,fsc:15});
rp.lines.find(l=>l.code==='419').price=900;
assert.equal(rp.lines.reduce((s,l)=>s+l.price*l.qty,0),1547);assert.equal(rp.customer.code,'VN25208');
assert.deepEqual(E.listScopes(RR,'EVI','JOIL'),['CONSOL/LCL']);
let rj=E.calculate(RR,{route:'EVI',shipper:'JOIL',scope:'CONSOL/LCL',cbm:4.5,rate:26280});
assert.equal(rj.customer.currency,'VND');assert.ok(rj.lines.every(l=>l.mode==='CVT'));
console.log('OK – tất cả test đạt');
