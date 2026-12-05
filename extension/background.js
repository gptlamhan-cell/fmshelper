// Chạy nền: đọc luật từ Google Sheet (qua Apps Script) và lấy tỷ giá Vietcombank.
// KHÔNG gọi bất kỳ URL nào của FMS.
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    try {
      if (msg.cmd === 'sync') reply(await syncRules());
      else if (msg.cmd === 'rate') reply(await vcbRate());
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
  return { ok: true, routes: (data.KHACH || []).length, fees: (data.BIEU_GIA || []).length };
}

async function vcbRate() {
  const res = await fetch('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx');
  const xml = await res.text();
  const m = xml.match(/CurrencyCode="USD"[^>]*Sell="([\d,.]+)"/);
  const t = xml.match(/<DateTime>([^<]+)<\/DateTime>/);
  if (!m) return { ok: false, error: 'Không đọc được tỷ giá VCB, hãy nhập tay' };
  return { ok: true, rate: Number(m[1].replace(/,/g, '')), time: t ? t[1] : '' };
}
