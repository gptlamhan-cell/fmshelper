const { JSDOM } = require('/tmp/node_modules/jsdom'); const fs=require('fs');
const rules={TEN_PHI:[{ma_fms:'649',ten_fms:'AFR FEE'}],CAI_DAT:[{ten:'FSC',gia_tri:15}],CONSOL_PHI:[],KHACH:[
{ma_luong:'EG JAPAN FCL',shipper:'SALEM',ten:'SALEM',tu_khoa_fms:'SALEM',ma_fms:'VN24163',loai_khach:'NN',tien_te:'USD',acc_type:'Foreign Bill',chay_ca_luong:'CÓ'},
{ma_luong:'EG JAPAN FCL',shipper:'EVER GROWTH',ten:'EVER',tu_khoa_fms:'EVER',ma_fms:'VN24301',loai_khach:'VN',tien_te:'VND',acc_type:'Freight Invoice',chay_ca_luong:'CÓ'}],
BIEU_GIA:[{ma_luong:'EG JAPAN FCL',shipper:'SALEM',ma_phi:'419',cach_tinh:'NHAP',unit:'CONT',tien_te_gia:'USD',vat:0},
{ma_luong:'EG JAPAN FCL',shipper:'EVER GROWTH',ma_phi:'006',cach_tinh:'CONT',gia_20:4200000,gia_40:6500000,tien_te_gia:'VND',vat:8},
{ma_luong:'EG JAPAN FCL',shipper:'EVER GROWTH',ma_phi:'649',cach_tinh:'SET',gia:900000,unit:'SET',tien_te_gia:'VND',vat:8}]};
const dom=new JSDOM('<html><body></body></html>',{runScripts:'outside-only',url:'https://global.fms.sunmarr.com/'});const w=dom.window;
w.chrome={storage:{local:{get:async()=>({rules,syncedAt:new Date().toISOString()})}},runtime:{sendMessage:async()=>({ok:true})}};w.self=w;
for(const f of ['engine.js','consol.js','panel.js'])w.eval(fs.readFileSync('extension/'+f,'utf8'));
const posted=[];w.postMessage=(m)=>posted.push(m);
(async()=>{await new Promise(r=>setTimeout(r,50));
const root=w.document.documentElement.lastChild.shadowRoot;const $=id=>root.getElementById(id);
$('route').value='EG JAPAN FCL';$('route').dispatchEvent(new w.Event('change'));
console.log('multi visible:',$('multi').style.display,'| ticks:',[...root.querySelectorAll('[data-mk]')].map(x=>x.dataset.mk+'='+x.checked).join(' '));
$('c20').value=1;$('c40').value=2;$('mcalc').click();
console.log('mrun disabled (O/F trống):',$('mrun').disabled);
root.querySelectorAll('[data-g="0"][data-k="price"]').forEach((el,i)=>{el.value=i?1800:1200;el.dispatchEvent(new w.Event('change'));});
console.log('mrun disabled sau khi nhập O/F:',$('mrun').disabled);
$('mrun').click();
w.dispatchEvent(new w.MessageEvent('message',{data:{src:'srfms-filler',type:'done',text:'ok'}}));
w.dispatchEvent(new w.MessageEvent('message',{data:{src:'srfms-filler',type:'done',text:'ok'}}));
posted.filter(p=>p.cmd==='run').forEach(p=>console.log('RUN',p.payload.customer.code,p.payload.lines.map(l=>l.code+' '+l.unit+' '+l.price).join(', '),'keepOpen='+p.payload.keepOpen));
console.log('msg:',$('msg').textContent);})().catch(e=>{console.error(e);process.exit(1)});
