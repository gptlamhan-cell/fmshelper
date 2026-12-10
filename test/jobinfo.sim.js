// giả lập FMS: ô job + nút Containers (bấm mới tải bảng cont, đọc xong tự đóng)
const fs = require('fs'); process.chdir(__dirname + '/..'); const { JSDOM } = require('/tmp/node_modules/jsdom');
const dom = new JSDOM('<html><body></body></html>', { runScripts: 'outside-only' }); const w = dom.window;
const F = (label, v, ro) => ({ fieldLabel: label, readOnly: !!ro, getRawValue: () => v, isVisible: () => true });
const fields = [F('MBL Code', 'SITG', false), F('MBL Code', 'SITGHPJT606816', true), F('Carrier', 'SJL/CONG TY TNHH SITC', true),
  F('Vessel', 'SITC LIANYUNGANG', true), F('Voyage', '2634S', true), F('Shipping Date', '09/12/2026', true), F('ETA', '18/12/2026', true),
  F('POL', '1028/HAIPHONG', true), F('POD', '1217/JAKARTA', true)];
const mk = (cols, rows) => ({ getColumns: () => cols.map(([text, dataIndex]) => ({ text, dataIndex })), isVisible: () => true,
  getStore: () => ({ each: (fn) => rows.forEach((r) => fn({ get: (k) => r[k] })), getCount: () => rows.length, isLoading: () => false }) });
const hgrid = mk([['Sub Order', 's'], ['HBL Code', 'h'], ['Quantity', 'q'], ['G.W', 'g'], ['Volume', 'v'], ['HBL Remark', 'r']],
  [{ s: 'VN26E2578-1', h: 'VN26E2578-1', q: 687, g: 7920.28, v: 55.29, r: '宝尊' }]);
let opened = false, closed = false;
const cgrid = mk([['Truck Type', 'tt'], ['Cntr Type', 't'], ['Count', 'c'], ['Cntr No#', 'n'], ['Seal No#', 'sl']], [{ tt: 'Single', t: '40HQ', c: 1, n: 'CAAU9393398', sl: 'SITB239553' }]);
cgrid.up = () => ({ close: () => { closed = true; opened = false; } });
const btn = { text: 'Containers', isVisible: () => true, el: { dom: { click: () => setTimeout(() => (opened = true), 400) } } };
w.Ext = { ComponentQuery: { query: (q) => q === 'field' ? fields : q === 'gridpanel' ? (opened ? [hgrid, cgrid] : [hgrid]) : q === 'button' ? [btn] : [] }, Date: { format: String } };
let out; w.postMessage = (m) => { out = m; };
w.eval(fs.readFileSync('extension/filler.js', 'utf8'));
w.dispatchEvent(new w.MessageEvent('message', { data: { src: 'srfms-panel', cmd: 'readHbl' } }));
setTimeout(() => { console.log(JSON.stringify(out.info), '| đã đóng hộp:', closed); if (!out.info || out.info.cntrNo !== 'CAAU9393398' || out.info.c40 !== 1 || !closed) process.exit(1); console.log('JOBINFO OK'); }, 1500);
