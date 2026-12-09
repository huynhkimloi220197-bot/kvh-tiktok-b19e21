# -*- coding: utf-8 -*-
"""Phan loai noi dung tung kenh tu caption video (robot doc moi sang) -> dashboard/noi_dung.json cho trang GitHub.
Tinh tren video tu ngay 1 thang truoc den ngay doc. Ty le OPPO tren video co chu: >=70% giu kenh, 40-69% giu va don noi dung,
duoi 40% la lon xon (tu 1.000 follower thi giu va chuyen han sang OPPO, duoi 1.000 thi xay kenh moi). Nguong anh Loi duyet 28/11/2026.
  python3 noi_dung.py
"""
import collections, datetime as dt, glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
OPPO = re.compile(r"oppo|\breno|find\s?x|find\s?n\d|colou?r\s?os|\ba\d{1,2}(\s?(pro|x|s|k))?\b|enco", re.I)
DOITHU = re.compile(r"samsung|galaxy|iphone|apple|ip\s?1\d|xiaomi|redmi|poco|vivo|realme|honor|tecno|infinix|nokia|ipad|macbook|airpods|huawei|benco|masstel|zte", re.I)
CUAHANG = re.compile(r"tgdđ|tgdd|thegioididong|thế giới di động|điện máy xanh|dienmayxanh|dmx|khuyến mãi|khuyen mai|trả góp|tra gop|giảm giá|giam gia|ưu đãi|flash ?sale|laptop|tủ lạnh|máy lạnh|tivi|máy giặt|đồng hồ", re.I)
GIU, DON, MOC_FOLLOW, IT_NHAT = 0.7, 0.4, 1000, 4


def loai(c):
    if not c.strip(): return "trong"
    if OPPO.search(c): return "oppo"
    if DOITHU.search(c): return "doithu"
    if CUAHANG.search(c): return "cuahang"
    return "canhan"


def main():
    from loc_ds import kenh_dang_lam
    kenh = kenh_dang_lam()[0]
    f = sorted(glob.glob(os.path.join(HERE, "data", "20*.json")))[-1]
    moi = json.load(open(f, encoding="utf-8"))
    den = moi["capNhat"][:10]
    d = dt.date.fromisoformat(den)
    tu = (d.replace(day=1) - dt.timedelta(days=1)).replace(day=1).isoformat()
    fol = {}
    p = os.path.join(HERE, "dashboard", "tiktok_channels.json")
    if os.path.exists(p):
        fol = {c["handle"]: c.get("followers") for c in json.load(open(p, encoding="utf-8")) if c.get("handle")}
    rows = []
    for k in kenh:
        r = moi["kenh"].get(k["h"], {})
        vs = [v for v in r.get("video", []) if tu <= v["ngay"] <= den]
        c = collections.Counter(loai(v["caption"]) for v in vs)
        n = len(vs); cap = n - c["trong"]
        rows.append({"handle": "@" + k["h"], "ma": str(k.get("ma") or ""), "name": k.get("ten") or "@" + k["h"], "sale": k.get("sale") or "Chưa gán Sale",
                     "followers": fol.get("@" + k["h"]), "videos": n, "captioned": cap, "oppo": c["oppo"], "canhan": c["canhan"], "trong": c["trong"],
                     "cuahang": c["cuahang"], "doithu": c["doithu"], "oppo_share": round(c["oppo"] / cap, 4) if cap else None, "read_error": bool(r.get("loi")) or not r})
    for x in rows:
        s, fl = x["oppo_share"], x["followers"] or 0
        if x["read_error"] and not x["videos"]:
            x["group"], x["decision"], x["proposal"] = "chua", "Chưa đánh giá: robot chưa đọc được kênh", "Kiểm tra lại tên kênh với PG"
        elif x["captioned"] < IT_NHAT:
            x["group"], x["decision"], x["proposal"] = "chua", "Chưa đánh giá: dưới 4 video có chữ", "Đăng thêm video OPPO có chữ và hashtag để đánh giá"
        elif s >= GIU:
            x["group"], x["decision"], x["proposal"] = "giu", "Giữ kênh", "Giữ kênh, đăng đều ít nhất 2 video OPPO mỗi tuần"
        elif s >= DON:
            x["group"], x["decision"], x["proposal"] = "don", "Giữ, dọn nội dung", "Bớt video cá nhân và trend, mỗi tuần ít nhất 2 video OPPO"
        else:
            x["group"] = "lon"
            khac = [y for y in rows if y is not x and y["ma"] and y["ma"] == x["ma"] and (y["oppo_share"] or 0) >= GIU]
            if khac:
                x["decision"], x["proposal"] = "Lộn xộn, dồn sang kênh OPPO", f"Dừng kênh này, dồn sang kênh OPPO {khac[0]['handle']} của bạn"
            elif fl >= MOC_FOLLOW:
                x["decision"] = "Lộn xộn, giữ và chuyển hẳn sang OPPO"
                x["proposal"] = ("Giữ vì đã đủ 2.000 follower, chuyển hẳn sang OPPO: đủ 8 video OPPO mỗi tháng là đạt Mốc 1" if fl >= 2000
                                 else "Giữ vì đã có " + f"{fl:,}".replace(",", ".") + " follower, chuyển hẳn sang OPPO")
            else:
                x["decision"], x["proposal"] = "Lộn xộn, xây kênh mới", "Xây kênh mới chỉ đăng OPPO"
    out = {"tu": tu, "den": den, "doc_luc": moi["capNhat"], "kenh": rows}
    json.dump(out, open(os.path.join(HERE, "dashboard", "noi_dung.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"noi dung {len(rows)} kenh tu {tu} den {den}:", dict(collections.Counter(x["group"] for x in rows)))


if __name__ == "__main__":
    main()
