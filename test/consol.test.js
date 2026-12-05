const assert=require('assert');const C=require('../extension/consol.js');
const D=require('./peihai-evi-rows.json');const P=require('./consol-phi.json');
const toObj=(keys,rows)=>rows.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]])));
const KK=['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl'];
const BK=['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang'];
const term={'TAN CUONG':['FCA','TAN CUONG'],'JONES & VINING':['EXW','JVVN;JONES'],'EPLA':['FCA','EPLA;LONG ONWARD'],'HANYOUNG':['FOB','HYV;HAN YOUNG'],'SPEED VINA':['FOB','SPEED'],'FRAMAS':['FOB','FRAMAS'],'JOIL':['FOB','JOIL']};
const K=D.K.map(r=>{const t=term[r[8]]||['FOB',''];return [...r,t[0],t[1]]});
K.forEach(r=>{if(!r[3])r[3]='VN99999'}); // giả mã FMS để test
const B=D.B.map(r=>r.slice());B.forEach(r=>{if(['JONES & VINING','EPLA'].includes(r[2]))r[15]='CONSOL (TÍNH VÀO OPL)'});
const rules={TEN_PHI:[],CAI_DAT:[{ten:'FSC',gia_tri:15}],KHACH:toObj(KK,K),BIEU_GIA:toObj(BK,B),CONSOL_PHI:toObj(P[0],P.slice(2))};
// HBL đọc từ FMS (VN26E2408)
const raw=[['VN26E2408-1',633,8579.12,36.49,'EPLA EVAN1811/2026'],['VN26E2408-2',40,387,2.64,'SPEED'],['VN26E2408-3',78,1654.78,10.06,'HYV-EVI261117'],
 ['VN26E2408-4',42,148.96,1.85,'FRAMAS INVN347545'],['VN26E2408-5',115,3129.70,9.23,'JOIL'],['VN26E2408-6',8,81.53,1,'JVVN']];
const hbls=raw.map(([hbl,pkgs,kgs,cbm,remark])=>({hbl,pkgs,kgs,cbm,remark,shipper:C.matchShipper(rules,'EVI',remark)}));
assert.deepEqual(hbls.map(h=>h.shipper),['EPLA','SPEED VINA','HANYOUNG','FRAMAS','JOIL','JONES & VINING']);
const res=C.calcConsol(rules,{route:'EVI',pol:'HCM',c40:1,fsc:15,rate:26280,hbls,manual:{"L:OCEAN FREIGHT:40":2408,'S:EPLA:EPLA ENTER WAREHOUSE FEE':40}});
console.log(res.B.map(l=>l.label+' '+l.amount).join('\n'));console.log('C',res.C.map(c=>c.shipper+' '+c.total).join(', '));
assert.equal(res.totalB,3355.49);assert.equal(res.totalC,992.98);assert.equal(res.net,2362.51);
assert.equal(res.oplRun.lines[0].price,2362.51);assert.equal(res.oplRun.lines[0].unit,"40'HQ");assert.ok(res.oplRun.lines[0].ar);
assert.equal(res.fobRuns.length,4);
console.log('need:',res.need);
console.log('OK consol – khớp VN26E2408: B 3355.49, C 992.98, NET 2362.51');
