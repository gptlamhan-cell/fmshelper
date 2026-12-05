const assert=require('assert');const E=require('../extension/engine.js');const R=require('./rules-sjs.json');
// Lô thật VN26I0807: 1x40HQ, tỷ giá 25.990, O/F 1.100 → VND Income 40.374.850
let r=E.calculate(R,{route:'sjs',contType:'40',contQty:1,sets:1,rate:25990});
const of=r.lines.find(l=>l.code==='419');assert.equal(of.need,'Nhập giá tay');of.price=1100;of.need='';
r=E.calculate(R,{route:'SJS',contType:'40',contQty:1,sets:1,rate:25990});r.lines[0].price=1100;
let tot=r.lines.reduce((s,l)=>s+(l.mode==='CVT'?Math.round(l.price*25990):l.price)*l.qty,0);
assert.equal(tot,40374850);assert.equal(r.lines.find(l=>l.code==='419').vat,0);assert.equal(r.lines.find(l=>l.code==='006').unit,"40'HQ");
assert.equal(r.lines.find(l=>l.code==='629').mode,'VND');
// 20': THC chưa có giá → phải báo thiếu
let r2=E.calculate(R,{route:'SJS',contType:'20',contQty:2,sets:3,rate:25990});
assert.ok(r2.lines.find(l=>l.code==='006').need);assert.equal(r2.lines.find(l=>l.code==='629').qty,3);
// PCT (FSC) và shipper riêng
const R3={KHACH:[{ma_luong:'PEIHAI',ten:'OPLTXG',loai_khach:'NN',tien_te:'USD'}],TEN_PHI:[],BIEU_GIA:[
{ma_luong:'PEIHAI',shipper:'TAN CUONG',ma_phi:'421',cach_tinh:'CONT',gia_20:170,gia_40:180,tien_te_gia:'USD'},
{ma_luong:'PEIHAI',shipper:'TAN CUONG',ma_phi:'865',cach_tinh:'PCT',gia:15,pct_cua:'421',tien_te_gia:'USD'},
{ma_luong:'PEIHAI',shipper:'',ma_phi:'411',cach_tinh:'SET',gia:40,tien_te_gia:'USD'}]};
let r3=E.calculate(R3,{route:'PEIHAI',shipper:'tan cuong',contType:'40',contQty:1});
assert.equal(r3.lines.find(l=>l.code==='865').price,27);assert.equal(r3.totals.USD,247);assert.equal(r3.lines[0].vat,null);
console.log('OK – tất cả test đạt');
