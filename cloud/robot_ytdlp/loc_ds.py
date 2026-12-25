# -*- coding: utf-8 -*-
"""Loc kenh theo danh sach PG moi nhat (~/tiktok-tracker/danh_sach_pg.xlsx): chi giu PG 'Dang lam'.
Thay danh sach: chep file Excel moi de len danh_sach_pg.xlsx (cot Code, Ho va Ten, Sale, Tinh, Shop, Trang thai)."""
import json, os
import openpyxl

GOC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def doc_ds():
    wb = openpyxl.load_workbook(os.path.join(GOC, "danh_sach_pg.xlsx"), read_only=True)
    rows = list(wb.active.iter_rows(values_only=True))
    hd = rows[0]
    return [dict(zip(hd, r)) for r in rows[1:] if r and r[0]]


def sale_cua(d):
    """Sale cua PG. Quy uoc anh Loi 27/11/2026: shop kenh ngoai (nhom kenh IND) o tinh Quang Tri thuoc Sale Ngo Van Phu."""
    if d and str(d.get("Nhóm kênh") or "").upper() == "IND" and str(d.get("Tỉnh") or "") == "Quảng Trị":
        return "Ngô Văn Phú"
    return (d.get("Sale") if d else "") or ""


def doc_ns():
    """Danh sach nhan su kem kenh (ds_nhan_su_kenh.xlsx): {ma: (chuc_danh, ly_do)}"""
    f = os.path.join(GOC, "ds_nhan_su_kenh.xlsx")
    if not os.path.exists(f):
        return {}
    rows = list(openpyxl.load_workbook(f, read_only=True).active.iter_rows(values_only=True))
    hd = rows[0]
    out = {}
    for r in rows[1:]:
        d = dict(zip(hd, r))
        if d.get("Mã NV"):
            out[str(d["Mã NV"]).strip()] = (str(d.get("Chức danh") or ""), str(d.get("Lý do") or ""), d.get("Họ tên") or "")
    return out


def pg_nghi():
    """25/12/2026: PG anh Loi bao da off (../pg_nghi.json), khong tinh du file PG con ghi Dang lam."""
    f = os.path.join(GOC, "pg_nghi.json")
    return {k for k in json.load(open(f, encoding="utf-8")) if not k.startswith("_")} if os.path.exists(f) else set()


def dang_lam(ma, ds, ns):
    """Dang lam = (DS PG ghi Dang lam) hoac (DS nhan su ghi Dang lam, chuc danh PG); bo neu 1 trong 2 ghi nghi / thai san / OFF."""
    if ma in pg_nghi():
        return False
    d, n = ds.get(ma), ns.get(ma)
    tt = str(d.get("Trạng thái") or "").strip().lower() if d else ""
    ld = n[1].lower() if n else ""
    if (d and tt != "đang làm") or any(x in ld for x in ("thai sản", "off", "nghỉ")):
        return False
    return tt == "đang làm" or (n is not None and n[0] == "PG" and ld.startswith("đang làm"))


ANH_CHUP = os.path.join(GOC, "ds_kenh_cloud.json")   # ban chup danh sach da loc, cho may GitHub (khong co file Excel nhan su)


def kenh_dang_lam():
    """-> (kenh dang lam co cap nhat sale/shop/tinh, PG dang lam chua co kenh, kenh bi loai)"""
    if not os.path.exists(os.path.join(GOC, "danh_sach_pg.xlsx")) and os.path.exists(ANH_CHUP):
        d = json.load(open(ANH_CHUP, encoding="utf-8"))
        return d["kenh"], d["chua_kenh"], []
    ds = {str(d["Code"]).strip(): d for d in doc_ds()}
    ns = doc_ns()
    kenh = json.load(open(os.path.join(GOC, "kenh.json"), encoding="utf-8"))
    giu, loai = [], []
    # 11/12/2026: nguoi da len Sale (status "SALE ...") khong tinh, du file PG con ghi Dang lam. Tai khoan Sale khong tinh vao tracking PG.
    sale_ma = {str(k.get("ma")).strip() for k in kenh if str(k.get("status") or "").upper().startswith("SALE")}
    for k in kenh:
        ma = str(k.get("ma")).strip()
        d = ds.get(ma)
        if ma in sale_ma:
            loai.append((k["h"], k.get("ten"), k.get("status"))); continue
        if ma in pg_nghi():
            loai.append((k["h"], k.get("ten"), "anh Lợi báo off")); continue
        if str(k.get("status") or "").upper().startswith("OFF") and not (ds.get(ma) and str(ds[ma].get("Trạng thái") or "").strip().lower() == "đang làm"):
            loai.append((k["h"], k.get("ten"), k.get("status"))); continue
        if str(k.get("status") or "").lower().startswith("đang làm") or dang_lam(ma, ds, ns):
            if d:
                k = dict(k, ten=d.get("Họ và Tên") or k.get("ten"), sale=sale_cua(d), shop=d.get("Shop") or k.get("shop"), tinh=d.get("Tỉnh") or k.get("tinh"))
            giu.append(k)
        else:
            loai.append((k["h"], k.get("ten"), d.get("Trạng thái") if d else (ns.get(ma, ("", "không có trong danh sách"))[1])))
    co = {str(k.get("ma")).strip() for k in giu}
    chua = [d for c, d in ds.items() if dang_lam(c, ds, ns) and c not in co and c not in sale_ma]
    return giu, chua, loai


def chup_cho_cloud(ra):
    """Ghi ban chup chi gom cac truong da hien cong khai tren link (ten, ma, sale, shop, tinh, kenh)."""
    g, c, _ = kenh_dang_lam()
    kenh = [{x: k.get(x) for x in ("h", "ma", "ten", "sale", "shop", "tinh")} for k in g]
    chua = [{"Code": d.get("Code"), "Họ và Tên": d.get("Họ và Tên"), "Sale": sale_cua(d), "Shop": d.get("Shop"), "Tỉnh": d.get("Tỉnh")} for d in c]
    json.dump({"kenh": kenh, "chua_kenh": chua}, open(ra, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=str)
    return len(kenh), len(chua)


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 2 and sys.argv[1] == "--chup":
        print("chup cho cloud:", chup_cho_cloud(sys.argv[2])); sys.exit()
    g, c, l = kenh_dang_lam()
    print(len(g), "kenh dang lam;", len(c), "PG dang lam chua co kenh;", len(l), "kenh bi loai")
