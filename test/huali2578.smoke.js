// Smoke test tab Lô gom (HUALI): chọn kiểu lô LCL, tick trucking tuỳ chọn, bỏ tick dòng thu shipper, tạo sheet
const { JSDOM } = require('/tmp/node_modules/jsdom'); const fs = require('fs');
const H = require('./huali-rows.json');
const toObj = (keys, rows) => rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
const KK = ['ma_luong','ten','tu_khoa_fms','ma_fms','loai_khach','tien_te','acc_type','ghi_chu','shipper','dieu_kien','nhan_dien_hbl','chay_ca_luong'];
const BK = ['thu_tu','ma_luong','shipper','ma_phi','ten_phi','cach_tinh','gia','gia_20','gia_40','tien_te_gia','min','pct_cua','unit','vat','ghi_chu','loai_hang','bac_thang'];
const PK = ['thu_tu','ma_luong','pol','ten_phi','cach_tinh','gia','gia_20','gia_40','min_20','min_40','cbm_moi_rt','min','max','unit','ghi_chu','loai','kem_fsc'];
const rules = { TEN_PHI: [{ ten_bao_gia: 'CFS', ma_fms: '282' }, { ten_bao_gia: 'DOC', ma_fms: '411' }],
  CAI_DAT: [{ ten: 'FSC', gia_tri: 15 }, { ten: 'SHEET_HUALI', gia_tri: 'https://docs.google.com/spreadsheets/d/1SC0Hl7o7TCP64Je9-IN1nveKkssG97uqsrMgCUuflKU/edit' }, { ten: 'POD_HUALI', gia_tri: 'JAKARTA' }],
  KHACH: toObj(KK, [['HUALI','ORIENTAL POWER LOGISTICS (OPLTXG)','ORIENTAL','VN25208','NN','USD','Foreign Bill','','AMARA','FCA','AMARA'], ...H.K]),
  BIEU_GIA: toObj(BK, H.B), CONSOL_PHI: toObj(PK, H.P) };
const dom = new JSDOM('<html><body></body></html>', { runScripts: 'outside-only', url: 'https://global.fms.sunmarr.com/' });
const w = dom.window; let sent = null;
w.chrome = { storage: { local: { get: async () => ({ rules, syncedAt: new Date().toISOString() }), set: async () => {} } },
  runtime: { sendMessage: async (m) => { sent = m; return m.cmd === 'cost' ? { ok: true, url: 'u', net: null, name: m.data.name } : { ok: true, rate: 26000 }; } } };
w.self = w;
for (const f of ['engine.js', 'consol.js', 'panel.js']) w.eval(fs.readFileSync('extension/' + f, 'utf8'));
const posted = []; w.postMessage = (m) => posted.push(m);
(async () => {
  await new Promise((r) => setTimeout(r, 50));
  const root = w.document.documentElement.lastChild.shadowRoot; const $ = (id) => root.getElementById(id);
  const ch = (el, v) => { if (v !== undefined) el.value = v; el.dispatchEvent(new w.Event('change')); };
  $('tabK').click(); ch($('k_route'), 'HUALI'); ch($('k_pol'), 'HCM'); ch($('k_mode'), 'CFS-CY');
  $('k_c20').value = '0'; $('k_c40').value = '1'; $('k_fsc').value = '10'; $('k_rate').value = '26160';
  w.dispatchEvent(new w.MessageEvent('message', { data: { src: 'srfms-filler', type: 'hbl', ok: true, job: 'VN26E2578', info: { mbl: 'SITGHPJT606816', carrier: 'SITC', vessel: 'SITC HAKATA', voyage: '2512S', etd: '2026-12-12', cntrNo: 'SITU1234567', pol: 'HAIPHONG', pod: 'JAKARTA', c20: 0, c40: 1 },
    rows: [{ sub: 'VN26E2578-1', hbl: 'VN26E2578-1', pkgs: 687, kgs: 7920.28, cbm: 55.29, remark: '宝尊' }, { sub: 'x', hbl: 'VN26E2567-4', pkgs: 51, kgs: 461.42, cbm: 4.9, remark: '百年和' }] } }));
  $('k_calc').click();
  ch(root.querySelector('[data-m="L:OCEAN FREIGHT:40"]'), '1250');
  console.log(root.querySelector('.net').textContent);
  w.chrome.runtime.sendMessage = async (m) => { console.log('info sheet:', JSON.stringify(m.data.info)); return { ok: true, url: 'u', net: 2160.95, name: m.data.name }; };
  $('k_sheet').click(); await new Promise((r) => setTimeout(r, 20));
  ch($('k_split'), 'single'); console.log('đổi gom:', root.querySelector('.net').textContent, '| nút ②', $('k_run').disabled ? 'xám' : 'sáng');
  ch($('k_split'), 'auto');
  $('k_run').click(); await new Promise((r) => setTimeout(r, 20));
  console.log('ask:', root.textContent.match(/Nhập 11 dòng[^?]*\?/)[0]);
  [...root.querySelectorAll('[data-a]')][0].click(); await new Promise((r) => setTimeout(r, 20));
  const run = posted.filter((p) => p.cmd === 'run').pop();
  console.log('gửi FMS:', run.payload.lines.length, 'dòng', run.payload.customer.code, run.payload.lines.map((l) => l.code).join(','));
  console.log('SMOKE HUALI OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
