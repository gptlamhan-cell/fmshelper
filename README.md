# SUN-REIGN FMS Helper

Chrome extension tính giá bán (AR) theo luật trong Google Sheet **FMS RULES** và tự điền từng dòng phí vào form *New fee* của SUN-REIGN FMS.

## Cấu trúc
| Thư mục | Nội dung |
|---|---|
| `extension/` | Mã extension (Chrome → `chrome://extensions` → Developer mode → Load unpacked) |
| `extension/engine.js` | Tính giá lô thường (theo cont, bộ, CBM, RT, HBL, %, nhập tay) |
| `extension/consol.js` | Lô gom hàng: (B) cost to OPL − (C) thu hộ shipper FOB = 1 dòng OCEAN FREIGHT |
| `extension/panel.js` | Bảng 💰 trên FMS: Lô thường · Chạy cả luồng · Lô gom hàng |
| `extension/filler.js` | Điền form New fee, đọc bảng HBL (chỉ thao tác giao diện, không gọi API FMS) |
| `apps-script/Code.gs` | Cầu nối Sheet → extension (doGet) và tạo sheet COST trong file của luồng (doPost) |
| `test/` | `node test/engine.test.js` · `node test/consol.test.js` |

## Sheet FMS RULES
- **KHACH**: luồng, shipper, Fee Object (mã FMS), VN/NN, tiền tệ, Acc. Type, điều kiện (FOB/FCA/EXW), từ khoá HBL, chạy cả luồng
- **BIEU_GIA**: mỗi phí 1 dòng (mã phí FMS, cách tính, giá, loại hàng)
- **TEN_PHI**: mã ↔ tên phí trên FMS
- **CAI_DAT**: FSC %, link file của luồng (`SHEET_<luồng>`), cảng đến (`POD_<luồng>`)
- **CONSOL_PHI**: phí theo lô của hàng gom (theo luồng + POL)

Thêm khách/luồng mới = thêm dòng trong Sheet → bấm ↻ Đồng bộ. Không cần sửa code.

## Nguyên tắc
Không gọi API FMS; Create Accounts làm tay; dừng ngay khi có lỗi để không ghi đè dòng đã lưu.
