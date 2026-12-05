// Chạy nền: đọc luật từ Google Sheet (qua Apps Script) và lấy tỷ giá Vietcombank.
// KHÔNG gọi bất kỳ URL nào của FMS.
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    try {
      if (msg.cmd === 'sync') reply(await syncRules());
      else if (msg.cmd === 'rate') reply(await vcbRate());
      else if (msg.cmd === 'cost') reply(await postCost(msg.data));
      else reply({ ok: false, error: 'Lệnh lạ' });
    } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
  })();
  return true;
});

async function syncRules() {
  const { url, token } = await chrome.storage.local.get(['url', 'token']);
  if (!url || !token) return { ok: false, error: 'Chưa cài URL / mã bí mật (bấm icon extension)' };
  const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token), { redirect: 'follow' });
  const data = await res.json();
  if (!data.ok) return { ok: false, error: data.error || 'Lỗi đọc Sheet' };
  await chrome.storage.local.set({ rules: data, syncedAt: new Date().toISOString() });
  const routes = new Set((data.KHACH || []).map((k) => String(k.ma_luong || '').trim().toUpperCase()).filter(Boolean));
  return { ok: true, routes: routes.size, customers: (data.KHACH || []).length, fees: (data.BIEU_GIA || []).length };
}

async function vcbRate() {
  const res = await fetch('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx');
  const xml = await res.text();
  const m = xml.match(/CurrencyCode="USD"[^>]*Sell="([\d,.]+)"/);
  const t = xml.match(/<DateTime>([^<]+)<\/DateTime>/);
  if (!m) return { ok: false, error: 'Không đọc được tỷ giá VCB, hãy nhập tay' };
  return { ok: true, rate: Number(m[1].replace(/,/g, '')), time: t ? t[1] : '' };
}

// Gửi dữ liệu lô gom sang Apps Script để tạo sheet COST trong file của luồng
async function postCost(data) {
  const { url, token } = await chrome.storage.local.get(['url', 'token']);
  if (!url || !token) return { ok: false, error: 'Chưa cài URL / mã bí mật' };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...data, token, action: 'cost' }), redirect: 'follow' });
  const t = await res.text();
  try { return JSON.parse(t); } catch (_) { return { ok: false, error: 'Apps Script trả về lỗi – đã triển khai bản mới chưa? ' + t.slice(0, 120) }; }
}
