// Mô phỏng form Quick New (fees/batch_new) bằng ExtJS giả để kiểm tra luồng điền + Save
const { JSDOM } = require('/tmp/node_modules/jsdom'); const fs = require('fs');
const dom = new JSDOM('<html><body></body></html>', { runScripts: 'outside-only', url: 'https://global.fms.sunmarr.com/fees/batch_new?x=1' });
const w = dom.window; const saved = [];
const TPL = [['006','THC',6,8],['282','CFS',282,10],['281','EBS',281,5],['532','LSS',532,3],['729','RATE RESTORATION',729,10],['862','EMERGENCY FUEL',862,10],['407','HANDLING CHARGE',407,30],['411','DOCUMENTATION FEE',411,35],['768','TELEX RELEASE FEE',768,20]];
const FEES = [['282','CFS',282],['281','EBS',281],['532','LSS',532],['729','RATE RESTORATION',729],['862','EMERGENCY FUEL',862],['407','HANDLING CHARGE',407],['411','DOCUMENTATION FEE',411],['768','TELEX RELEASE FEE',768],['006','THC',6],['447','D/O CHARGE',447],['665','CLEANING FEE',665],['637','CONTAINER IMBALANCE CHARGE',637],['629','CUSTOMS FEE',629],['419','OCEAN FREIGHT',419]];
const CUST = process.env.GCF ? [['VN25343','GCF/CONG TY CO PHAN THUC PHAM G.C',25343]] : [['VN23019','SJS/SODEMA JOINT STOCK COMPANY',23019]];
let openGrid = null;
function mkField(name, kind) {
  const f = { name, rendered: true, v: '', raw: '', isVisible: () => true, getValue() { return this.v; }, getRawValue() { return this.raw; },
    setValue(v) { this.v = v; if (kind !== 'mt') this.raw = v == null ? '' : String(v); const m = /^\[sub_attributes\]\[(\d+)\](unit_price|unit|vat_tax_rate)$/.exec(name); if (m && typeof recalc === 'function') recalc(+m[1]); }, setRawValue(r) { this.raw = r; }, fireEvent() {}, suspendEvents() {}, resumeEvents() {} };
  if (kind === 'mt') {
    const data = name === 'fee_group_id' ? [{ id: 20, label: 'VN20/LYY - CONSOL LCC' }] : name.endsWith('fee_type_id') ? FEES.map(([no, n, id]) => ({ no, id, label: no + '/' + n })) : CUST.map(([c, n, id]) => ({ code: c, id, label: process.env.GCF ? n : c + '/' + n }));
    f.openGrid = () => { openGrid = { field: f, data }; };
  }
  return f;
}
const fields = [mkField('fee_group_id','mt'), mkField('fee_object_id','mt'), mkField('original_usd_exchange_rate')];
const addRow = (i) => { for (const [n, k] of [['fee_object_id','mt'],['fee_type_id','mt'],['unit_price'],['currency_type'],['unit'],['fee_amount'],['vat_tax_rate'],['vat_tax_amount'],['wt_tax_rate'],['wt_tax_amount'],['original_usd_unit_price'],['original_usd_unit'],['original_usd_fee_amount'],['original_usd_exchange_rate'],['credit_debit_type'],['account_type'],['unit_desc']])
  fields.push(mkField('[sub_attributes][' + i + ']' + n, k)); };
for (let i = 0; i < 5; i++) addRow(i);
const F = (n) => fields.find((f) => f.name === n);
// FMS thật: dòng có giá VND → tự tính VAT Amount ngay khi gõ
const recalc = (i) => { const up = Number(F('[sub_attributes][' + i + ']unit_price').v) || 0, q = Number(F('[sub_attributes][' + i + ']unit').v) || 0, r = Number(F('[sub_attributes][' + i + ']vat_tax_rate').v) || 0;
  F('[sub_attributes][' + i + ']fee_amount').v = up && q ? up * q : '';   // Quick New KHÔNG làm tròn
  const va = F('[sub_attributes][' + i + ']vat_tax_amount'); va.v = up && q && r ? up * q * r / 100 : ''; };
// FMS thật: nút cvt chung → quy đổi mọi dòng có USD Price theo tỷ giá chung, tính luôn VAT
const cvtAll = () => { const rate = Number(F('original_usd_exchange_rate').v); for (let i = 0; i < 14; i++) { const f = F('[sub_attributes][' + i + ']original_usd_unit_price'); if (f && f.v) { F('[sub_attributes][' + i + ']unit_price').v = f.v * rate; F('[sub_attributes][' + i + ']unit').v = F('[sub_attributes][' + i + ']original_usd_unit').v; recalc(i); } } };
F('original_usd_exchange_rate').fireEvent = function (ev) { if (ev !== 'blur') return; for (let i = 0; i < 5; i++) { const up = F('[sub_attributes][' + i + ']original_usd_unit_price').v; if (up) { F('[sub_attributes][' + i + ']unit_price').v = Math.round(up * this.v); F('[sub_attributes][' + i + ']unit').v = F('[sub_attributes][' + i + ']original_usd_unit').v; } } };
fields.filter(f=>/credit_debit_type$/.test(f.name)).forEach(f=>f.v=0); // mặc định AP như FMS
const btn = (text, fn) => ({ text, disabled: false, isVisible: () => true, el: { dom: { click: fn } } });
const buttons = [btn('Save', () => (console.log('SAVE click', new Error().stack.split('\n')[2].trim()), setTimeout(() => {
  let rounds = (globalThis.R = (globalThis.R || 0) + 1); for (let i = 0; i < 14; i++) { const ft = F('[sub_attributes][' + i + ']fee_type_id'); if (ft && (ft.raw || F('[sub_attributes][' + i + ']original_usd_unit_price').v)) {
    saved.push([ft.raw, F('[sub_attributes][' + i + ']fee_object_id').raw, F('[sub_attributes][' + i + ']fee_amount').v, F('[sub_attributes][' + i + ']unit').v, F('[sub_attributes][' + i + ']credit_debit_type').v, F('[sub_attributes][' + i + ']unit_desc').v, F('[sub_attributes][' + i + ']vat_tax_amount').v]); } }
  // FMS thật: hiện hộp "已保存 [ N ] 个费用" (form vẫn giữ nguyên số liệu)
  msgBox.visible = true; msgBox.n = saved.length - (globalThis.lastN || 0); globalThis.lastN = saved.length;
}, 300))), btn('Close', () => { fields.forEach((f) => (f.rendered = false)); }),
  btn('cvt', () => cvtAll()),
  btn('Quick New', () => setTimeout(() => fields.forEach((f) => { f.rendered = true; if (f.name.startsWith('[sub')) { f.v = /credit_debit_type$/.test(f.name) ? 0 : ''; f.raw = ''; } }), 200))];
const msgBox = { visible: false, n: 0, isVisible() { return this.visible; }, msg: { getValue: () => 'Alert\n已保存 [ ' + msgBox.n + ' ] 个费用' },
  query: () => [{ text: 'OK', isVisible: () => true, el: { dom: { click: () => { msgBox.visible = false; } } } }], close() { this.visible = false; } };
const feesGrid = { isVisible: () => true, getColumns: () => [{ text: 'Fee Name' }], getStore: () => ({ getCount: () => saved.length, isLoading: () => false, findBy: () => -1 }) };
function grid() {
  if (!openGrid) return [feesGrid];
  const { field, data } = openGrid;
  const recs = data.map((d) => ({ data: d }));
  return [{ isVisible: () => true, getStore: () => ({ isLoading: () => false, getCount: () => recs.length, findBy: (fn) => recs.findIndex(fn), getAt: (i) => recs[i], each: (fn) => recs.forEach(fn) }),
    ensureVisible() {}, getView: () => ({ getNode: () => ({ querySelector: () => ({}) }) }),
    getColumns: () => [], fireEvent: (ev, v, td, c, rec) => { field.v = rec.data.id; field.raw = rec.data.label; openGrid = null;
      // FMS thật: chọn template → form thành 14 dòng, 9 dòng đầu đổ sẵn phí + USD Price + VAT 8 + AR + Unit
      if (field.name === 'fee_group_id') { for (let i = 5; i < 14; i++) addRow(i); TPL.forEach(([no, n, id, usd], i) => {
        const S = (k, v, r) => { const f = F('[sub_attributes][' + i + ']' + k); f.v = v; f.raw = r ?? String(v); };
        S('fee_type_id', id, no + '/' + n); S('original_usd_unit_price', usd); S('original_usd_unit', 1); S('vat_tax_rate', 8); S('credit_debit_type', 1); S('unit', 1); S('unit_desc', 'CBM'); }); }
      // FMS thật: chọn Fee Object chung → điền xuống các dòng ĐÃ có phí
      if (field.name === 'fee_object_id') for (let i = 0; i < 5; i++) if (F('[sub_attributes][' + i + ']fee_type_id').raw) { const t = F('[sub_attributes][' + i + ']fee_object_id'); t.v = field.v; t.raw = field.raw; }
    } }];
}
w.Ext = { isReady: true, ComponentQuery: { query: (s) => s === 'field' ? fields : s === 'button' ? buttons : s === 'gridpanel' ? grid() : s === 'messagebox' ? [msgBox].filter((m) => m.visible) : s.startsWith('[name=') ? fields.filter(f => f.name === s.slice(6, -1)) : [] } };
// trong mô phỏng chỉ có 1 cửa sổ: cho cửa sổ Fees trùng với cửa sổ hiện tại
w.eval(fs.readFileSync('extension/filler.js', 'utf8').replace('/\\/fees\\/index_of_order/', '/batch_new/'));
const msgs = []; w.addEventListener('message', (e) => { if (e.data.src === 'srfms-filler') msgs.push(e.data); });
const lines = [
  { code: '419', price: 1100, qty: 1, unit: "40'HQ", vat: 0, mode: 'CVT' },
  { code: '006', price: 220, qty: 1, unit: "40'HQ", vat: 8, mode: 'CVT' },
  { code: '447', price: 40, qty: 1, unit: 'SET', vat: 8, mode: 'CVT' },
  { code: '665', price: 35, qty: 1, unit: 'CONT', vat: 8, mode: 'CVT' },
  { code: '637', price: 120, qty: 1, unit: 'CONT', vat: 8, mode: 'CVT' },
  { code: '629', price: 1000000, qty: 1, unit: 'SET', vat: 8, mode: 'VND' },
  { code: '282', price: 11.35, qty: 2.645, unit: 'CBM', vat: 8, mode: 'CVT' },  // giá & CBM lẻ
  ...Array.from({ length: 9 }, (_, k) => ({ code: '629', price: 100000 * (k + 1), qty: 1, unit: 'SET', vat: 8, mode: 'VND' }))]; // tổng 16 dòng → 2 đợt
w.postMessage({ src: 'srfms-panel', cmd: 'run', payload: { quick: true, template: 'VN20/LYY', customer: process.env.GCF ? { code: 'VN25343', keyword: 'GC FOOD', currency: 'VND', accType: 'Freight Invoice', name: 'GC FOOD' } : { code: 'VN23019', keyword: 'SODEMA', currency: 'VND', accType: 'Freight Invoice', name: 'SODEMA' }, rate: 25990, lines } }, '*');
const t0 = Date.now();
(function wait() {
  const end = msgs.find((m) => m.type === 'done' || m.type === 'error');
  if (!end && Date.now() - t0 < 60000) return setTimeout(wait, 100);
  console.log(end && end.text);
  saved.forEach((r) => console.log(JSON.stringify(r)));
  const tot = saved.reduce((s, r) => s + r[2], 0);
  console.log('Số lần Save:', globalThis.R);
  console.log('Tổng VND chưa VAT:', tot, tot === 45656566 ? '✓ khớp' : '✗ cần 45656566');
  if (saved.length !== 16 || tot !== 45656566 || saved.some(r => r[4] !== 1)) process.exit(1);
})();
