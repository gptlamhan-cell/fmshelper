// Smoke test giao diện: chạy panel.js trong jsdom với chrome API giả
const { JSDOM } = require('/tmp/node_modules/jsdom');
const fs = require('fs');
const D=require('./peihai-evi-rows.json');const P=require('./consol-phi.json');
const toObj=(keys,rows)=>rows.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]])));
const KK=['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl'];
const BK=['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang'];
const term={'JONES & VINING':['EXW','JVVN'],'EPLA':['FCA','EPLA'],'HANYOUNG':['FOB','HYV'],'SPEED VINA':['FOB','SPEED'],'FRAMAS':['FOB','FRAMAS'],'JOIL':['FOB','JOIL']};
const K=D.K.map(r=>{const t=term[r[8]]||['FOB',''];return [...r,t[0],t[1]]});K.forEach(r=>{if(!r[3])r[3]='VN99999'});
const B=D.B.map(r=>r.slice());B.forEach(r=>{if(['JONES & VINING','EPLA'].includes(r[2]))r[15]='CONSOL (TÍNH VÀO OPL)';if(r[4]==='RR')r[3]='999'});
const rules={TEN_PHI:[],CAI_DAT:[{ten:'FSC',gia_tri:15},{ten:'SHEET_EVI',gia_tri:'https://docs.google.com/spreadsheets/d/1pjP8MIJ7APeI1MvdGT5IPmjoKn1b4vMaNDbJ2hA5gx0/edit'},{ten:'POD_EVI',gia_tri:'CHENNAI'}],
 KHACH:toObj(KK,K),BIEU_GIA:toObj(BK,B),CONSOL_PHI:toObj(P[0],P.slice(2))};
const dom = new JSDOM('<html><body></body></html>', { runScripts: 'outside-only', url: 'https://global.fms.sunmarr.com/' });
const w = dom.window; let sent=null;
w.chrome = { storage: { local: { get: async () => ({ rules, syncedAt: new Date().toISOString() }) } },
  runtime: { sendMessage: async (m) => { sent=m; return m.cmd==='cost'?{ok:true,url:'u',net:2362.51,name:m.data.name}:{ok:true,rate:26280}; } } };
w.self = w;
for (const f of ['engine.js','consol.js','panel.js']) w.eval(fs.readFileSync('extension/'+f,'utf8'));
const posted=[]; const op=w.postMessage.bind(w); w.postMessage=(m,o)=>{posted.push(m);};
(async()=>{
  await new Promise(r=>setTimeout(r,50));
  const root=w.document.documentElement.lastChild.shadowRoot; const $=id=>root.getElementById(id);
  $('tabK').click(); $('k_route').value='EVI'; $('k_route').dispatchEvent(new w.Event('change'));
  $('k_rate').value='26280';
  // giả filler trả HBL
  const rows=[['VN26E2408-1',633,8579.12,36.49,'EPLA EVAN1811/2026'],['VN26E2408-2',40,387,2.64,'SPEED'],['VN26E2408-3',78,1654.78,10.06,'HYV-EVI261117'],['VN26E2408-4',42,148.96,1.85,'FRAMAS INVN347545'],['VN26E2408-5',115,3129.70,9.23,'JOIL'],['VN26E2408-6',8,81.53,1,'JVVN']]
   .map(([hbl,pkgs,kgs,cbm,remark])=>({sub:hbl,hbl,pkgs,kgs,cbm,remark}));
  w.dispatchEvent(new w.MessageEvent('message',{data:{src:'srfms-filler',type:'hbl',ok:true,job:'VN26E2408',rows}}));
  $('k_calc').click();
  // nhập O/F và EPLA fee
  const set=(key,v)=>{const el=root.querySelector(`[data-m="${key}"]`);el.value=v;el.dispatchEvent(new w.Event('change'));};
  set('L:OCEAN FREIGHT:40',2408); set('S:EPLA:EPLA ENTER WAREHOUSE FEE',40);
  const net=root.querySelector('.net').textContent; console.log(net);
  if(!/2,362.51/.test(net)) throw new Error('NET sai');
  $('k_sheet').click(); await new Promise(r=>setTimeout(r,20));
  console.log('sheet name:',sent.data.name,'| title:',sent.data.title,'| B lines:',sent.data.B.length,'| C:',sent.data.C.length);
  console.log('msg:',$('msg').textContent);
  if($('k_run').disabled) console.log('blockers:',root.querySelector('.need')&&root.querySelector('.need').textContent);
  $('k_run').click();
  console.log('run 1 →',posted.filter(p=>p.cmd==='run').map(p=>p.payload.customer.name+' '+p.payload.lines.length+' dòng keepOpen='+p.payload.keepOpen));
  for(let i=0;i<4;i++) w.dispatchEvent(new w.MessageEvent('message',{data:{src:'srfms-filler',type:'done',text:'ok'}}));
  console.log('ask:',$('ask').textContent.slice(0,120));
  root.querySelector('[data-a="0"]').click();
  const last=posted.filter(p=>p.cmd==='run').pop(); console.log('OPL →',JSON.stringify(last.payload.lines[0]),'keepOpen',last.payload.keepOpen);
  console.log('SMOKE OK');
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
