# SUN-REIGN FMS Helper

Chrome extension tính giá bán (AR) theo luật trong Google Sheet **FMS RULES** và tự điền từng dòng phí vào form *New fee* của FMS.

- `extension/` – mã extension (Load unpacked)
- `apps-script/Code.gs` – cầu nối Sheet → extension (dán vào Apps Script của Sheet)
- `test/` – test bộ tính giá: `node test/engine.test.js`

Nguyên tắc: không gọi API FMS, chỉ điền form đang mở; Create Accounts làm tay.
