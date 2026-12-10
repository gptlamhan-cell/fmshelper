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
  $('tabK').click(); ch($('k_route'), 'HUALI'); ch($('k_pol'), 'HCM');
  console.log('Kiểu lô:', [...$('k_mode').options].map((o) => o.value).join(' / '));
  ch($('k_mode'), 'LCL'); $('k_rate').value = '26000';
  w.dispatchEvent(new w.MessageEvent('message', { data: { src: 'srfms-filler', type: 'hbl', ok: true, job: 'VN26E2999',
    rows: [{ sub: 'VN26E2999-1', hbl: 'VN26E2999-1', pkgs: 5, kgs: 4200, cbm: 3.5, remark: '子永 PO123' }] } }));
  $('k_calc').click();
  console.log(root.querySelector('.net').textContent);
  // tick + nhập giá TRUCKING 1 = 80 → FSC 15% tự thêm
  ch(root.querySelector('[data-m="L:TRUCKING 1"]'), '80');
  console.log('sau trucking:', root.querySelector('.net').textContent);
  // bỏ tick dòng TLX của ZING YONG (dòng thứ 8, index 7)
  const fo = root.querySelector('[data-fo="ZING YONG|7"]'); fo.checked = false; ch(fo);
  console.log('sau bỏ TLX shipper:', root.querySelector('.net').textContent);
  $('k_sheet').click(); await new Promise((r) => setTimeout(r, 20));
  console.log('sheet:', sent.data.name, '|', sent.data.title, '| B:', sent.data.B.map((b) => b.label).join(', '));
  console.log('SMOKE HUALI OK');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
