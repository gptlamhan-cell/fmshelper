import json
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side
from openpyxl.worksheet.datavalidation import DataValidation
R=json.load(open('test/rules-sjs.json'))
fees=[("O/F","419","OCEAN FREIGHT"),("THC","006","THC"),("DOC","411","DOCUMENTATION FEE"),("SEAL","624","SEAL FEE"),("TLX","768","TELEX RELEASE FEE"),("TRUCKING","421","TRUCKING CHARGE"),("LOLO","761","LIFT ON/OFF"),("INFRA","669","INFRASTRUCTURE FEE"),("FSC","865","FUEL SURCHARGE"),("HDL","407","HANDLING CHARGE"),("D/O","447","D/O CHARGE"),("CIC","637","CONTAINER IMBALANCE CHARGE"),("CLEANING","665","CLEANING FEE"),("CUSTOMS","629","CUSTOMS FEE"),("INSPECTION","494","INSPECTION FEE"),("CFS","282","CFS"),("EBS","281","EBS"),("LSS","532","LSS"),("B/L","748","B/L FEE")]
wb=Workbook();wb.remove(wb.active)
s=Side(style='thin',color='E8A060');RED='BF1F1F';OR='F9BF73';YL='FFF7D1'
def mk(name,keys,desc,rows,widths,blank=60,lists={}):
    w=wb.create_sheet(name);w.append(keys);w.append(desc)
    for r in rows:w.append([r.get(k,'') if isinstance(r,dict) else r[i] for i,k in enumerate(keys)])
    n=len(rows)+2+blank
    for i,x in enumerate(widths):w.column_dimensions[chr(65+i)].width=x
    for row in w.iter_rows(min_row=1,max_row=n,max_col=len(keys)):
        for c in row:c.border=Border(left=s,right=s,top=s,bottom=s);c.alignment=Alignment(wrap_text=True,vertical='top')
    for c in w[1]:c.font=Font(bold=True,color='FFFFFF');c.fill=PatternFill('solid',fgColor=RED)
    for c in w[2]:c.font=Font(italic=True,size=9,color='7A3A00');c.fill=PatternFill('solid',fgColor=OR)
    w.freeze_panes='A3'
    for col,opts in lists.items():
        d=DataValidation(type='list',formula1=f'"{opts}"',allow_blank=True);w.add_data_validation(d);d.add(f'{col}3:{col}{n}')
    for row in w.iter_rows(min_row=3,max_row=n,max_col=len(keys)):
        for c in row:c.number_format='@' if keys[c.column-1] in('ma_phi','ma_fms') else 'General'
    return w
h=wb.create_sheet("HUONG_DAN");h.column_dimensions['A'].width=110
for i,t in enumerate(["SUN-REIGN FMS RULES – luật tính giá cho extension FMS Helper","",
"1. KHACH: mỗi luồng/khách thu tiền 1 dòng. ma_luong là tên ngắn (SJS, PEIHAI...).",
"2. BIEU_GIA: mỗi phí 1 dòng. shipper để trống = áp chung cho cả luồng; điền shipper = giá riêng shipper đó (thắng dòng chung cùng mã phí).",
"3. cach_tinh: CONT (theo cont, dùng gia_20/gia_40) · SET (theo bộ) · SHIPMENT · CBM · RT · HBL · PCT (% của phí trong pct_cua, vd FSC 15 của 421) · NHAP (nhập tay mỗi lô).",
"4. tien_te_gia: USD hoặc VND. Khách VND + giá USD → extension điền USD Price + tỷ giá, bấm cvt.",
"5. vat: chỉ cho khách VN (O/F = 0, phí khác 8). Khách NN/EPE: bỏ qua VAT.",
"6. Dòng 2 mỗi sheet (bắt đầu bằng #) là giải thích, không xoá. Không đổi tên cột dòng 1.",
"7. Sửa xong: trên FMS bấm ↻ trong bảng 💰 để đồng bộ."],1):
    c=h.cell(i,1,t);c.font=Font(bold=(i==1),color=RED if i==1 else '3A1A00',size=13 if i==1 else 11)
mk("KHACH",["ma_luong","ten","tu_khoa_fms","ma_fms","loai_khach","tien_te","acc_type","ghi_chu"],
 ["# tên ngắn","tên khách","chữ gõ để tra Fee Object","mã FMS chính xác","VN / NN / EPE","VND / USD","Freight Invoice / Foreign Bill","ghi chú"],R["KHACH"],[12,32,16,12,12,10,18,30],lists={'E':'VN,NN,EPE','F':'VND,USD','G':'Freight Invoice,Foreign Bill'})
mk("BIEU_GIA",["thu_tu","ma_luong","shipper","ma_phi","ten_phi","cach_tinh","gia","gia_20","gia_40","tien_te_gia","min","pct_cua","unit","vat","ghi_chu"],
 ["# thứ tự","luồng","trống = chung","mã FMS (3 số)","tên gợi nhớ","CONT/SET/CBM/RT/HBL/PCT/NHAP/SHIPMENT","giá chung","giá 20'","giá 40'","USD/VND","tối thiểu (CBM/RT)","mã phí gốc cho PCT","Unit FMS (trống = tự)","VAT %","ghi chú"],
 R["BIEU_GIA"],[7,10,14,9,12,13,11,9,9,9,9,10,10,6,26],lists={'F':'CONT,SET,SHIPMENT,CBM,RT,HBL,PCT,NHAP','J':'USD,VND'})
mk("TEN_PHI",["ten_bao_gia","ma_fms","ten_fms"],["# tên hay gặp trong báo giá","mã FMS","tên trên FMS"],[list(f) for f in fees],[18,10,34])
wb.save("FMS RULES.xlsx")
