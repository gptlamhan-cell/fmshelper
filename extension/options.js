const $ = (id) => document.getElementById(id);
chrome.storage.local.get(['url', 'token', 'syncedAt', 'rules']).then((s) => {
  $('url').value = s.url || ''; $('token').value = s.token || '';
  if (s.syncedAt) $('st').textContent = 'Đồng bộ lần cuối: ' + new Date(s.syncedAt).toLocaleString('vi-VN') +
    '\nSố luồng: ' + (s.rules?.KHACH?.length || 0) + ' · Số dòng giá: ' + (s.rules?.BIEU_GIA?.length || 0);
});
$('save').onclick = async () => {
  await chrome.storage.local.set({ url: $('url').value.trim(), token: $('token').value.trim() });
  $('st').textContent = 'Đang đồng bộ...';
  const r = await chrome.runtime.sendMessage({ cmd: 'sync' });
  $('st').textContent = r.ok ? `✅ Xong: ${r.routes} luồng, ${r.fees} dòng giá` : '❌ ' + r.error;
};
