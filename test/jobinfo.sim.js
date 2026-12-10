// giả lập ExtJS: ô MBL (readOnly) + ô tìm kiếm MBL, ETD date, bảng container
const fs=require('fs');process.chdir(__dirname+'/..');const {JSDOM}=require('/tmp/node_modules/jsdom');
const dom=new JSDOM('<html><body></body></html>',{runScripts:'outside-only'});const w=dom.window;
const F=(label,v,ro)=>({fieldLabel:label,readOnly:!!ro,getRawValue:()=>v,isVisible:()=>true});
const fields=[F('MBL Code','SITG',false),F('MBL Code','SITGHPJT606816',true),F('Carrier','SJL/CONG TY TNHH SITC JIAXIANG LOGISTICS VIỆT NAM',true),F('Booking No','HPHSKG26120067',true),
 F('Vessel','SITC LIANYUNGANG',true),F('Voyage','2634S',true),F('Feeder','',true),F('Shipping Date','09/12/2026',true),F('ETA','18/12/2026',true),
 F('POL','1028/HAIPHONG',true),F('Port Name of Loading','HAIPHONG',true),F('POD','1217/JAKARTA',true),F('Port Name of Destination','JAKARTA, INDONESIA',true)];
const store={each:(fn)=>[{n:'SITU1234567',t:"40'HQ"}].forEach(r=>fn({get:(k)=>r[k]}))};
const cgrid={getColumns:()=>[{text:'Container No',dataIndex:'n'},{text:'Type',dataIndex:'t'}],getStore:()=>store,isVisible:()=>true};
const hstore={each:(fn)=>[{s:'VN26E2578-1',h:'VN26E2578-1',q:687,g:7920.28,v:55.29,r:'宝尊'}].forEach(r=>fn({get:(k)=>r[k]}))};
const hgrid={getColumns:()=>[{text:'Sub Order',dataIndex:'s'},{text:'HBL Code',dataIndex:'h'},{text:'Quantity',dataIndex:'q'},{text:'G.W',dataIndex:'g'},{text:'Volume',dataIndex:'v'},{text:'HBL Remark',dataIndex:'r'}],getStore:()=>hstore,isVisible:()=>true};
w.Ext={ComponentQuery:{query:(q)=>q==='field'?fields:q==='gridpanel'?[hgrid,cgrid]:[]},Date:{format:(d)=>String(d)}};
let out;w.postMessage=(m)=>{out=m};
w.eval(fs.readFileSync('extension/filler.js','utf8'));
w.dispatchEvent(new w.MessageEvent('message',{data:{src:'srfms-panel',cmd:'readHbl'}}));
setTimeout(()=>console.log(JSON.stringify(out.info||out)),30);
