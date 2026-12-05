/**
 * CẦU NỐI GOOGLE SHEET "FMS RULES" → EXTENSION
 * Dán file này vào: Google Sheet FMS RULES > Tiện ích mở rộng > Apps Script.
 * Bước 1: chạy hàm taoMaBiMat() 1 lần → lấy mã bí mật (TOKEN) trong Nhật ký.
 * Bước 2: Triển khai > Tùy chọn triển khai mới > Ứng dụng web
 *         (Thực thi với tư cách: Tôi; Người có quyền truy cập: Bất kỳ ai).
 * Extension gửi kèm TOKEN; sai TOKEN thì không đọc được giá.
 */
// Đọc MỌI tab (trừ HUONG_DAN) → thêm tab mới không cần triển khai lại
const SKIP = ['HUONG_DAN'];

function doGet(e) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || !e || !e.parameter || e.parameter.token !== token) {
    return json_({ ok: false, error: 'Sai mã bí mật (token)' });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const out = { ok: true, updated: new Date().toISOString() };
  ss.getSheets().forEach(function (sh) {
    const name = sh.getName();
    if (SKIP.indexOf(name) >= 0) return;
    const values = sh.getDataRange().getValues();
    const head = values[0].map(function (h) { return String(h).trim(); });
    out[name] = values.slice(1)
      .filter(function (r) { return r.join('') !== '' && String(r[0]).charAt(0) !== '#'; })
      .map(function (r) {
        const o = {};
        head.forEach(function (h, i) { if (h) o[h] = r[i]; });
        return o;
      });
  });
  return json_(out);
}

function taoMaBiMat() {
  const t = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('TOKEN', t);
  Logger.log('TOKEN của bạn: ' + t);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
