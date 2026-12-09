# -*- coding: utf-8 -*-
"""De xuat xay dung kenh TikTok cho tung PG, theo team Sale -> dashboard/de_xuat.json (nut "De xuat xay kenh" tren trang GitHub).
Moi sang chay sau noi_dung.py. Tinh theo nguoi (gop cac kenh cung ma NV), xep 5 nhom:
  doi    Thay doi kenh: lap kenh moi chuyen OPPO (duoi 50% video co chu la OPPO va duoi 2.000 follow) hoac don ve kenh OPPO dang co
  giu    Giu kenh: con lan video ca nhan (50-69% OPPO), hoac nhieu video ca nhan nhung da tu 2.000 follow (giu vi moc 1 HO can 2.000 follow)
  duytri Duy tri: tu 70% OPPO, chua du 8 video OPPO / 30 ngay hoac chua toi 1.000 follow
  tot    Dang lam tot: tu 70% OPPO, tu 8 video OPPO / 30 ngay va tu 1.000 follow
  chua   Chua co kenh / kenh chua du video de danh gia / robot chua doc duoc
Tien do: lan dau chay luu moc (data/moc_de_xuat.json); moi sang so voi moc va voi nhip 8 video OPPO / thang (moc 1 HO).
Sua tay nhom cho 1 PG: de_xuat_sua.json {"<ma NV>": {"nhom": "giu", "ghi_chu": "..."}}.
Follow: lay file data/follow_*.json moi nhat (doc tu trang TikTok), khong co thi dung so 05/11.
  python3 de_xuat.py
"""
import calendar, collections, datetime as dt, glob, json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "data")
MUC_TIEU = 8          # video OPPO / thang, moc 1 HO
F_GIU = 2000          # tu 2.000 follow: khong lap kenh moi (mat moc 1)
F_TOT = 1000
TEN = {"doi": "Thay đổi kênh", "giu": "Giữ kênh, dọn nội dung", "duytri": "Duy trì, đẩy mạnh", "tot": "Đang làm tốt", "chua": "Chưa có kênh / chưa đánh giá"}

Y_TUONG = {
    "doi": ["Video mở kênh: mình là ai, tư vấn OPPO ở cửa hàng nào, khách cần hỏi gì cứ bình luận",
            "Chuỗi \"Khách hỏi, PG trả lời\": mỗi video 1 câu khách hay hỏi tại cửa hàng",
            "Cầm máy OPPO đang trưng bày, chụp thử 1 tấm ngay tại cửa hàng rồi cho xem ảnh"],
    "giu": ["Ẩn video cá nhân, trend không liên quan OPPO (chuyển sang \"Chỉ mình tôi\"), không cần xoá",
            "Lịch cố định 2 video OPPO mỗi tuần, ví dụ thứ 3 và thứ 6",
            "Dùng nhạc, kiểu quay đang trend nhưng nhân vật chính là máy OPPO tại cửa hàng"],
    "duytri": ["Mời khách vừa mua máy follow kênh lúc bàn giao; quay video bàn giao máy (xin phép khách)",
               "Mẹo dùng Color OS dưới 30 giây, mỗi video 1 mẹo",
               "Kết mỗi video bằng 1 câu hỏi để khách bình luận"],
    "tot": ["Giữ nhịp từ 8 video OPPO mỗi tháng, không để tháng nào thiếu",
            "So sánh 2 mẫu OPPO cùng tầm giá để khách dễ chọn (không chê hãng khác)",
            "Chọn 1 video tốt nhất tháng để cả team học cách mở đầu"],
    "chua": ["Lập kênh chỉ đăng OPPO; tên kênh gợi ý: Tên + OPPO + cửa hàng",
             "3 video đầu: giới thiệu bản thân, giới thiệu cửa hàng, 1 mẹo dùng điện thoại OPPO",
             "Gửi link kênh cho Trainer để robot đưa vào theo dõi"],
}
MUA = ["Quy định chung: mọi video OPPO ghi chữ OPPO + tên máy trong caption và gắn ít nhất 1 hashtag #OPPO",
       "Tháng 12, Noel: gợi ý quà tặng điện thoại, phụ kiện OPPO theo tầm giá (giá và quà theo chương trình tháng: cần xác minh trước khi đăng)",
       "Cuối năm: tổng kết 2026, mẫu OPPO khách hỏi nhiều nhất tại cửa hàng mình",
       "Tết 2027: chụp ảnh gia đình, ảnh Tết bằng camera OPPO; gợi ý quà Tết tặng bố mẹ",
       ]


def so(x): return f"{int(x):,}".replace(",", ".")


def main():
    from loc_ds import kenh_dang_lam, sale_cua
    from noi_dung import loai
    kenh, chua_kenh, _ = kenh_dang_lam()
    moi = json.load(open(sorted(glob.glob(os.path.join(D, "20*.json")))[-1], encoding="utf-8"))
    den = dt.date.fromisoformat(moi["capNhat"][:10])
    tu = (den.replace(day=1) - dt.timedelta(days=1)).replace(day=1)
    t30 = den - dt.timedelta(days=29)
    thang = den.strftime("%Y-%m")
    so_ngay = calendar.monthrange(den.year, den.month)[1]
    can = math.ceil(MUC_TIEU * den.day / so_ngay)

    ff = sorted(glob.glob(os.path.join(D, "follow_*.json")))
    fol = json.load(open(ff[-1], encoding="utf-8")) if ff else {}
    fol_ngay = os.path.basename(ff[-1])[7:17] if ff else "2026-11-05"
    cu = {}
    p = os.path.join(HERE, "dashboard", "tiktok_channels.json")
    if os.path.exists(p):
        cu = {c["handle"][1:]: c.get("followers") for c in json.load(open(p, encoding="utf-8")) if c.get("handle")}
    sua_p = os.path.join(HERE, "de_xuat_sua.json")
    sua = json.load(open(sua_p, encoding="utf-8")) if os.path.exists(sua_p) else {}

    nguoi = collections.OrderedDict()
    for k in kenh:
        ma = str(k.get("ma") or k["h"])
        n = nguoi.setdefault(ma, {"ma": ma, "name": k.get("ten") or "@" + k["h"], "sale": k.get("sale") or "Chưa gán Sale",
                                  "shop": k.get("shop") or "", "kenh": []})
        r = moi["kenh"].get(k["h"], {})
        vs = [v for v in r.get("video", []) if tu.isoformat() <= v["ngay"] <= den.isoformat()]
        c = collections.Counter(loai(v["caption"]) for v in vs)
        cap = len(vs) - c["trong"]
        f = (fol.get(k["h"]) or {}).get("f"); f_ngay = fol_ngay
        if f is None: f, f_ngay = cu.get(k["h"]), ("2026-11-05" if cu.get(k["h"]) is not None else None)
        n["kenh"].append({"handle": "@" + k["h"], "f": f, "f_ngay": f_ngay, "n": len(vs), "cap": cap, "o": c["oppo"], "trong": c["trong"],
                          "canhan": c["canhan"] + c["cuahang"] + c["doithu"],
                          "share": round(c["oppo"] / cap, 3) if cap else None,
                          "o30": sum(1 for v in vs if v["ngay"] >= t30.isoformat() and loai(v["caption"]) == "oppo"),
                          "o_thang": sum(1 for v in vs if v["ngay"].startswith(thang) and loai(v["caption"]) == "oppo"),
                          "n_thang": sum(1 for v in vs if v["ngay"].startswith(thang)),
                          "cap_thang": sum(1 for v in vs if v["ngay"].startswith(thang) and loai(v["caption"]) != "trong"),
                          "loi": bool(r.get("loi")) or not r})
    for d in chua_kenh:
        ma = str(d.get("Code") or "")
        nguoi[ma] = {"ma": ma, "name": d.get("Họ và Tên") or "", "sale": sale_cua(d) or "Chưa gán Sale", "shop": d.get("Shop") or "", "kenh": []}

    mp = os.path.join(D, "moc_de_xuat.json")
    moc = json.load(open(mp, encoding="utf-8")) if os.path.exists(mp) else None

    out = []
    for n in nguoi.values():
        ks = n["kenh"]
        main_k = max(ks, key=lambda k: (k["o"], k["f"] or 0)) if ks else None
        hd, ly_do = [], ""
        if not ks:
            g, ly_do = "chua", "Chưa khai báo kênh TikTok"
        elif all(k["loi"] and not k["n"] for k in ks):
            g, ly_do = "chua", "Robot chưa đọc được kênh: kiểm tra lại tên kênh, kênh có để riêng tư không"
        elif main_k["cap"] < 4:
            g, ly_do = "chua", f"Mới {main_k['cap']} video có chữ từ {tu:%d/%m}, chưa đủ để đánh giá"
        else:
            s, f = main_k["share"] or 0, main_k["f"] or 0
            le = [k for k in ks if k is not main_k and k["n"] and (k["share"] or 0) < 0.5]
            if s >= 0.7 and le:
                g = "doi"
                ly_do = f"Có kênh OPPO {main_k['handle']} nhưng vẫn đăng ở kênh cá nhân " + ", ".join(k["handle"] for k in le)
                hd = [f"Dồn hết video bán hàng về {main_k['handle']}, dừng đăng ở " + ", ".join(k["handle"] for k in le)]
            elif s < 0.5 and f >= F_GIU:
                g = "giu"
                ly_do = f"Chỉ {main_k['o']}/{main_k['cap']} video có chữ là OPPO, nhưng đã có {so(f)} follow"
                hd = [f"Giữ kênh vì đã đủ {so(F_GIU)} follow của mốc 1 HO; lập kênh mới sẽ về 0 follow",
                      "Ẩn video cá nhân, từ nay chỉ đăng OPPO; đủ 8 video OPPO / tháng là đạt mốc 1"]
            elif s < 0.5:
                g = "doi"
                ly_do = f"Kênh cá nhân hoá cao: {main_k['canhan']}/{main_k['cap']} video có chữ không phải OPPO, {so(f)} follow"
                hd = ["Giữ kênh cá nhân, lập kênh mới chỉ đăng OPPO", "Mời người đang theo dõi kênh cũ sang kênh mới",
                      "Gửi link kênh mới cho Trainer để robot theo dõi"]
            elif s < 0.7:
                g = "giu"
                ly_do = f"{main_k['o']}/{main_k['cap']} video có chữ là OPPO ({round(s * 100)}%), còn lẫn video cá nhân"
                hd = ["Ẩn video cá nhân, trend không liên quan OPPO", "Mỗi tuần ít nhất 2 video OPPO"]
            elif main_k["o30"] >= MUC_TIEU and f >= F_TOT:
                g = "tot"
                ly_do = f"{round(s * 100)}% video là OPPO, {main_k['o30']} video OPPO trong 30 ngày, {so(f)} follow"
                hd = ["Giữ nhịp, làm video mẫu cho team"] + ([f"Còn {so(F_GIU - f)} follow nữa là đủ {so(F_GIU)} của mốc 1 HO"] if f < F_GIU else [])
            else:
                g = "duytri"
                thieu = []
                if main_k["o30"] < MUC_TIEU: thieu.append(f"mới {main_k['o30']}/8 video OPPO trong 30 ngày")
                if f < F_TOT: thieu.append(f"{so(f)} follow")
                ly_do = f"Nội dung đúng OPPO ({round(s * 100)}%), nhưng " + ", ".join(thieu)
                hd = (["Tăng lên ít nhất 2 video OPPO mỗi tuần"] if main_k["o30"] < MUC_TIEU else []) + \
                     (["Mời khách tại cửa hàng follow kênh"] if f < F_TOT else [])
        if n["ma"] in sua:
            g = sua[n["ma"]].get("nhom", g)
            if sua[n["ma"]].get("ghi_chu"): hd = [sua[n["ma"]]["ghi_chu"]] + hd
        y = list(Y_TUONG[g])
        if main_k and main_k["trong"] >= 5:
            y.insert(0, f"Thêm chữ và hashtag #OPPO cho video: đang có {main_k['trong']} video không có chữ, robot và HO không tính là video OPPO")
        if g == "doi": ngan = "Dồn về kênh OPPO đang có" if (hd and hd[0].startswith("Dồn")) else "Lập kênh mới đồng bộ OPPO"
        elif g == "giu": ngan = "Giữ kênh, chuyển hẳn sang OPPO" if main_k and (main_k["share"] or 0) < 0.5 else "Giữ kênh, dọn nội dung"
        elif g == "duytri": ngan = "Giữ kênh, tăng video và follow"
        elif g == "tot": ngan = "Giữ kênh, đang làm tốt"
        else: ngan = "Lập kênh, gửi link" if not ks else "Kiểm tra kênh / đăng thêm video"
        n.update(short=ngan, group=g, label=TEN[g], reason=ly_do, actions=hd, ideas=y[:4], main=main_k["handle"] if main_k else None)

        # tien do so voi moc
        m = (moc or {}).get("pg", {}).get(n["ma"]) if moc else None
        hs_moc = set(m["handles"]) if m else {k["handle"] for k in ks}
        moi_k = [k for k in ks if k["handle"] not in hs_moc]
        theo = moi_k[0] if (moi_k and (m or {}).get("group") == "doi") else main_k
        o_t = theo["o_thang"] if theo else 0
        share_t = round(theo["o_thang"] / theo["cap_thang"], 3) if theo and theo["cap_thang"] else None
        g0 = (m or {}).get("group", g)
        if not theo:
            st, txt = "chua", "Chưa có kênh"
        elif o_t >= MUC_TIEU:
            st, txt = "dat", f"Đạt {o_t}/8 video OPPO tháng này"
        elif g0 == "doi" and not moi_k and not (len(ks) > 1 and g == "doi" and "Dồn" in (hd[0] if hd else "")):
            st, txt = "chua", "Chưa khai báo kênh mới"
        elif o_t >= can:
            st, txt = "dung", f"Đúng nhịp: {o_t}/8 video OPPO, cần {can} tới hôm nay"
        else:
            st, txt = "cham", f"Chậm nhịp: {o_t}/8 video OPPO, cần {can} tới hôm nay"
        n["progress"] = {"status": st, "text": txt, "o_thang": o_t, "can": can, "share_thang": share_t,
                         "handle": theo["handle"] if theo else None, "kenh_moi": [k["handle"] for k in moi_k] if m else [],
                         "f_now": theo["f"] if theo else None, "f_moc": (m or {}).get("f"), "share_moc": (m or {}).get("share"),
                         "group_moc": g0, "label_moc": TEN[g0]}
        out.append(n)

    if moc is None:
        moc = {"ngay": den.isoformat(), "pg": {n["ma"]: {"group": n["group"], "handles": [k["handle"] for k in n["kenh"]],
                                                       "f": next((k["f"] for k in n["kenh"] if k["handle"] == n["main"]), None),
                                                       "share": next((k["share"] for k in n["kenh"] if k["handle"] == n["main"]), None)}
                                             for n in out}}
        json.dump(moc, open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        for n in out:
            n["progress"]["f_moc"] = moc["pg"][n["ma"]]["f"]; n["progress"]["share_moc"] = moc["pg"][n["ma"]]["share"]

    res = {"den": den.isoformat(), "tu": tu.isoformat(), "thang": den.strftime("%m/%Y"), "ngay_trong_thang": den.day, "so_ngay": so_ngay,
           "can": can, "moc_ngay": moc["ngay"], "follow_ngay": fol_ngay, "mua": MUA, "ten": TEN, "pg": out}
    json.dump(res, open(os.path.join(HERE, "dashboard", "de_xuat.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"de xuat {len(out)} PG:", dict(collections.Counter(n["group"] for n in out)))


if __name__ == "__main__":
    main()
