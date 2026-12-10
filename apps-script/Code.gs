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

// Chạy 1 lần sau khi dán code mới: cấp quyền mở file của các luồng (KHÔNG đổi TOKEN)
function capQuyen() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = ss.getSheetByName('CAI_DAT').getDataRange().getValues();
  rows.forEach(function (r) {
    if (/^SHEET_/.test(String(r[0]))) {
      const id = String(r[1]).match(/[-\w]{25,}/);
      if (id) Logger.log(r[0] + ' → ' + SpreadsheetApp.openById(id[0]).getName());
    }
  });
}

function taoMaBiMat() {
  const t = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('TOKEN', t);
  Logger.log('TOKEN của bạn: ' + t);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// TẠO SHEET "COST <POL> <job>" TRONG FILE CỦA LUỒNG (lô gom hàng)
// Extension gửi POST: { token, action:'cost', sheetUrl, name, overwrite, title, info, hbls, B, C }
// ============================================================
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || d.token !== token) return json_({ ok: false, error: 'Sai mã bí mật (token)' });
    if (d.action === 'cost') return json_(buildCost_(d));
    return json_({ ok: false, error: 'Lệnh lạ' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

let SEMI_ = false;
function F_(f) {
  if (!SEMI_) return f;
  return f.replace(/,/g, ';').replace(/(\d)\.(\d)/g, '$1,$2');
}

function buildCost_(d) {
  const m = String(d.sheetUrl || '').match(/[-\w]{25,}/);
  if (!m) return { ok: false, error: 'Link file của luồng không hợp lệ (CAI_DAT)' };
  const ss = SpreadsheetApp.openById(m[0]);
  let sh = ss.getSheetByName(d.name);
  if (sh && !d.overwrite) return { ok: false, exists: true, error: 'Sheet "' + d.name + '" đã có' };
  if (sh) ss.deleteSheet(sh);
  sh = ss.insertSheet(d.name, ss.getSheets().length); // luôn tạo ở CUỐI file
  // File dùng định dạng Việt Nam/Âu (dấu phẩy thập phân) → công thức phải dùng ; thay vì ,
  const probe = sh.getRange('Z1');
  probe.setFormula('=ROUND(1.5,0)'); SpreadsheetApp.flush();
  SEMI_ = probe.getValue() !== 2;
  probe.clear();

  const RED = '#bf1f1f', ORANGE = '#f9bf73', LY = '#fff7d1', DY = '#ffd94d';
  const money = '#,##0.00';
  let r = 1;
  // Tiêu đề
  sh.getRange(r, 1, 1, 7).merge().setValue(d.title).setBackground(RED).setFontColor('#ffffff').setFontWeight('bold').setFontSize(13);
  r = 3;
  (d.info || []).forEach(function (row) {
    sh.getRange(r, 1).setValue(row[0]).setBackground(LY).setFontWeight('bold');
    sh.getRange(r, 2).setValue(row[1]);
    if (row[2]) { sh.getRange(r, 4).setValue(row[2]).setBackground(LY).setFontWeight('bold'); sh.getRange(r, 5).setValue(row[3]); }
    r++;
  });
  r++;
  const section = function (text) {
    sh.getRange(r, 1, 1, 7).merge().setValue(text).setFontColor(RED).setFontWeight('bold').setFontSize(12); r++;
  };
  const header = function (cols) {
    sh.getRange(r, 1, 1, cols.length).setValues([cols]).setBackground(ORANGE).setFontWeight('bold'); r++;
  };

  // A. HBL LIST
  section('A. HBL LIST');
  header(['NO.', 'HBL', 'SHIPPER', 'TERM', 'PKGS', 'KGS', 'CBM']);
  const hStart = r;
  (d.hbls || []).forEach(function (h, i) {
    sh.getRange(r, 1, 1, 7).setValues([[i + 1, h.hbl, h.shipper, h.term, Number(h.pkgs) || 0, Number(h.kgs) || 0, Number(h.cbm) || 0]]); r++;
  });
  const hEnd = r - 1, hTot = r;
  sh.getRange(r, 1).setValue('TOTAL');
  sh.getRange(r, 5).setFormula(F_('=SUM(E' + hStart + ':E' + hEnd + ')'));
  sh.getRange(r, 6).setFormula(F_('=SUM(F' + hStart + ':F' + hEnd + ')'));
  sh.getRange(r, 7).setFormula(F_('=SUM(G' + hStart + ':G' + hEnd + ')'));
  sh.getRange(r, 1, 1, 7).setBackground(LY).setFontWeight('bold');
  sh.getRange(hStart, 6, r - hStart + 1, 1).setNumberFormat(money);
  sh.getRange(hStart, 7, r - hStart + 1, 1).setNumberFormat('#,##0.000');
  border_(sh, hStart - 1, 1, r - hStart + 2, 7);
  r += 2;

  // B. COST TO OPL
  section('B. COST TO OPL (USD)');
  header(['CHARGE', 'UNIT PRICE', 'QTY', 'UNIT', 'AMOUNT', 'BASIS / NOTE']);
  const bStart = r, rowOf = {};
  const sub = function (f) {
    return f.replace(/\{CBM\}/g, 'G' + hTot).replace(/\{KGS\}/g, 'F' + hTot).replace(/\{HBL\}/g, 'COUNTA(B' + hStart + ':B' + hEnd + ')');
  };
  (d.B || []).forEach(function (l) {
    rowOf[l.key] = r;
    sh.getRange(r, 1).setValue(l.label).setBackground(LY);
    if (l.pctOfKeys && l.pctOfKeys.length) {
      const refs = l.pctOfKeys.map(function (k) { return 'E' + rowOf[k]; }).join('+');
      sh.getRange(r, 2).setFormula(F_('=ROUND(' + (l.pct / 100) + '*(' + refs + '),2)'));
    } else sh.getRange(r, 2).setValue(Number(l.price) || 0);
    if (l.unit === 'HBL') sh.getRange(r, 3).setFormula(F_('=' + sub('{HBL}')));
    else if (l.qtyF) sh.getRange(r, 3).setFormula(F_('=' + sub(l.qtyF)));
    else sh.getRange(r, 3).setValue(Number(l.qty) || 0);
    sh.getRange(r, 4).setValue(l.unit);
    let amt = 'ROUND(B' + r + '*C' + r + ',2)';
    if (l.lo != null && l.lo !== '') amt = 'MAX(' + l.lo + ',' + amt + ')';
    if (l.hi != null && l.hi !== '') amt = 'MIN(' + l.hi + ',' + amt + ')';
    sh.getRange(r, 5).setFormula(F_('=' + amt));
    sh.getRange(r, 6).setValue(l.note || '');
    r++;
  });
  const bEnd = r - 1, bSub = r;
  sh.getRange(r, 1).setValue('SUBTOTAL (B)');
  sh.getRange(r, 5).setFormula(F_('=SUM(E' + bStart + ':E' + bEnd + ')'));
  sh.getRange(r, 1, 1, 6).setBackground(LY).setFontWeight('bold');
  sh.getRange(bStart, 2, r - bStart + 1, 1).setNumberFormat(money);
  sh.getRange(bStart, 3, r - bStart + 1, 1).setNumberFormat('#,##0.###');
  sh.getRange(bStart, 5, r - bStart + 1, 1).setNumberFormat(money);
  border_(sh, bStart - 1, 1, r - bStart + 2, 6);
  r += 2;

  // C. COLLECT ON BEHALF OF OPL
  let cTot = null;
  if ((d.C || []).length) {
    section('C. COLLECT ON BEHALF OF OPL (FOB shippers – deducted from B)');
    header(['SHIPPER', 'CBM', 'USD / CBM', 'CBM CHARGES', 'PER-SET CHARGES', 'BASIS / NOTE', 'TOTAL']);
    const cStart = r;
    d.C.forEach(function (c) {
      sh.getRange(r, 1).setValue(c.name).setBackground(LY);
      sh.getRange(r, 2).setFormula(F_('=ROUND(' + c.idx.map(function (i) { return 'G' + (hStart + i); }).join('+') + ',2)'));
      sh.getRange(r, 3).setValue(Number(c.perCbm) || 0);
      sh.getRange(r, 4).setFormula(F_('=ROUND(B' + r + '*C' + r + ',2)'));
      sh.getRange(r, 5).setValue(Number(c.perSet) || 0);
      sh.getRange(r, 6).setValue(c.note || '');
      sh.getRange(r, 7).setFormula(F_('=D' + r + '+E' + r));
      r++;
    });
    cTot = r;
    sh.getRange(r, 1).setValue('TOTAL (C)');
    sh.getRange(r, 7).setFormula(F_('=SUM(G' + cStart + ':G' + (r - 1) + ')'));
    sh.getRange(r, 1, 1, 7).setBackground(LY).setFontWeight('bold');
    sh.getRange(cStart, 2, r - cStart + 1, 1).setNumberFormat('#,##0.000');
    sh.getRange(cStart, 3, r - cStart + 1, 5).setNumberFormat(money);
    border_(sh, cStart - 1, 1, r - cStart + 2, 7);
    r += 2;
  }

  // Dòng tổng cuối
  sh.getRange(r, 1, 1, 6).merge().setValue('TOTAL USD TO COLLECT OPL = (B) − (C)');
  sh.getRange(r, 7).setFormula(F_(cTot ? '=E' + bSub + '-G' + cTot : '=E' + bSub)).setNumberFormat(money);
  sh.getRange(r, 1, 1, 7).setBackground(DY).setFontColor(RED).setFontWeight('bold').setFontSize(12);
  border_(sh, r, 1, 1, 7);

  sh.setHiddenGridlines(true);
  sh.setColumnWidth(1, 300); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 230);
  sh.setColumnWidths(4, 3, 110); sh.setColumnWidth(6, 330); sh.setColumnWidth(7, 110);
  sh.getRange(1, 1, r, 7).setVerticalAlignment('middle').setWrap(true);
  SpreadsheetApp.flush();
  return { ok: true, url: ss.getUrl() + '#gid=' + sh.getSheetId(), net: sh.getRange(r, 7).getValue(), name: d.name };
}

function border_(sh, row, col, nr, nc) {
  sh.getRange(row, col, nr, nc).setBorder(true, true, true, true, true, true, '#e8a060', SpreadsheetApp.BorderStyle.SOLID);
}
