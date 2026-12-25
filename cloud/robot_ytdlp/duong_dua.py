# -*- coding: utf-8 -*-
"""Duong dua TikTok KV Hue (thi dua kenh TikTok tu 01/2027, anh Loi chot luat 25/12/2026).

Tinh diem Top Tuan / Top Thang tu so robot da doc, ghi dashboard/duong_dua.json cho tab "Duong dua" tren link.
  python3 duong_dua.py                 # thang dang thi (THANG ben duoi)
  python3 duong_dua.py --thu 12/2026   # xem thu bang so thang khac -> dashboard/duong_dua_thu.json (khong chot)

Luat (anh Loi duyet 25/12/2026):
- Video tinh: dang trong ky, co 1 trong 4 hashtag KV, noi dung OPPO. Video reup (gan hashtag cua hang trong REUP_TAGS) tinh nua diem.
- Diem = 10/video (reup 5) + view/100 + tuong tac/10 (tim + binh luan + chia se) + follower tang/10.
- Toi thieu 5 video/tuan, 20 video/thang moi duoc xet giai. Khong gioi han so video moi ngay.
- Tuan: 1-7, 8-14, 15-21, 22-cuoi thang. Chot so sang hom sau ngay cuoi tuan (lan doc dau tien sau ngay cuoi tuan).
- Top Tuan: Top 1 200k, 2 ban dong Top 2 moi ban 100k. Top Thang: Nhat 700k, Nhi 450k, Ba 250k. Giai tuan va thang tinh rieng.
- Video gian lan (buff view...): anh Loi bao, them id vao LOAI_VIDEO -> bo video do, khong loai nguoi.
"""
import argparse, calendar, datetime as dt, glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, "..", "web", "data") if os.path.isdir(os.path.join(HERE, "..", "web", "data")) else os.path.join(HERE, "..", "..", "data")
CFG = os.path.join(HERE, "duong_dua_cau_hinh.json")

THANG = "01/2027"
TAG_KV = ["#oppomientrung", "#oppohue", "#oppoquangtri", "#oppoquangbinh"]
DIEM = {"video": 10, "reup": 5, "view": 100, "tt": 10, "follow": 10}   # 10 diem/video, 1 diem moi 100 view / 10 tuong tac / 10 follower
TOI_THIEU = {"tuan": 5, "thang": 20}
GIAI = {"tuan": [("Top 1", 200000), ("Đồng Top 2", 100000), ("Đồng Top 2", 100000)],
        "thang": [("Giải Nhất", 700000), ("Giải Nhì", 450000), ("Giải Ba", 250000)]}


def cau_hinh():
    c = {"reup_tags": ["#vor17"], "loai_video": {}}
    if os.path.exists(CFG):
        c.update(json.load(open(CFG, encoding="utf-8")))
    return c


def tu_khoa(tags):
    return [t for t in re.split(r"[^#\w]+", (tags or "").lower()) if t]


def cac_tuan(thang):
    m, y = map(int, thang.split("/"))
    cuoi = calendar.monthrange(y, m)[1]
    return [(dt.date(y, m, a), dt.date(y, m, b)) for a, b in ((1, 7), (8, 14), (15, 21), (22, cuoi))]


def lich_su_follow():
    """{handle: {ngay: follower}} tu data/follow_<ngay>.json (may Mac); may GitHub dung ban da dua len link."""
    out = {}
    for f in sorted(glob.glob(os.path.join(HERE, "data", "follow_20*.json"))):
        ngay = os.path.basename(f)[7:17]
        try:
            for h, r in json.load(open(f, encoding="utf-8")).items():
                if isinstance(r, dict) and r.get("f") is not None:
                    out.setdefault(h, {})[ngay] = r["f"]
        except Exception:
            pass
    cu = os.path.join(WEB, "follow_hist.json")
    if os.path.exists(cu):
        for h, d in json.load(open(cu, encoding="utf-8")).items():
            for ngay, f in d.items():
                out.setdefault(h, {}).setdefault(ngay, f)
    return out


def follow_luc(hist, h, ngay):
    """So follower gan nhat truoc hoac dung ngay (chuoi YYYY-MM-DD); None neu chua co."""
    d = hist.get(h.lstrip("@")) or {}
    truoc = [k for k in d if k <= ngay]
    return d[max(truoc)] if truoc else None


def tinh_ky(tu, den, kenh, videos, hist, cfg, toi_thieu, hom_nay):
    reup = set(t.lower() for t in cfg["reup_tags"])
    loai = set(cfg["loai_video"])
    pg = {}
    for c in kenh:
        k = c.get("ma") or c.get("name")
        p = pg.setdefault(k, {"ten": c.get("name") or c.get("handle"), "sale": c.get("sale") or "Chưa gán Sale", "ma": c.get("ma") or "",
                              "kenh": [], "video": 0, "reup": 0, "view": 0, "tt": 0, "follow": 0, "follow_co": False, "doc_duoc": False})
        if c.get("handle"):
            p["kenh"].append(c["handle"])
        if str(c.get("found")) == "True":
            p["doc_duoc"] = True
    ma_cua = {c["handle"]: (c.get("ma") or c.get("name")) for c in kenh if c.get("handle")}
    a, b = tu.isoformat(), den.isoformat()
    for v in videos:
        if not (a <= v["date"] <= b) or v["handle"] not in ma_cua or v["id"] in loai:
            continue
        t = tu_khoa(v.get("tags"))
        if not any(x in t for x in TAG_KV):
            continue
        p = pg[ma_cua[v["handle"]]]
        p["video"] += 1
        if any(x in reup for x in t):
            p["reup"] += 1
        p["view"] += v.get("views") or 0
        p["tt"] += (v.get("likes") or 0) + (v.get("comments") or 0) + (v.get("shares") or 0)
    # follower tang: tu cuoi ngay truoc ky toi cuoi ky (hoac hom nay neu ky chua het)
    moc0 = (tu - dt.timedelta(days=1)).isoformat()
    moc1 = min(den, hom_nay).isoformat()
    for p in pg.values():
        for h in p["kenh"]:
            f0, f1 = follow_luc(hist, h, moc0), follow_luc(hist, h, moc1)
            if f0 is not None and f1 is not None:
                p["follow"] += max(0, f1 - f0); p["follow_co"] = True
    rows = []
    for p in pg.values():
        dv = (p["video"] - p["reup"]) * DIEM["video"] + p["reup"] * DIEM["reup"]
        diem = dv + p["view"] / DIEM["view"] + p["tt"] / DIEM["tt"] + p["follow"] / DIEM["follow"]
        rows.append({**{k: p[k] for k in ("ten", "sale", "ma", "kenh", "video", "reup", "view", "tt", "follow", "follow_co", "doc_duoc")},
                     "diem_video": dv, "diem_view": round(p["view"] / DIEM["view"], 1), "diem_tt": round(p["tt"] / DIEM["tt"], 1),
                     "diem_follow": round(p["follow"] / DIEM["follow"], 1), "diem": round(diem, 1), "du_dk": p["video"] >= toi_thieu})
    rows.sort(key=lambda r: (-r["du_dk"], -r["diem"], -r["video"], r["ten"]))
    return rows


def trao_giai(rows, giai):
    du = [r for r in rows if r["du_dk"] and r["diem"] > 0]
    for i, r in enumerate(rows):
        r["hang"] = i + 1 if r["du_dk"] else None
        r["giai"], r["tien"] = None, 0
    for (ten, tien), r in zip(giai, du):
        r["giai"], r["tien"] = ten, tien
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--thu", help="xem thu bang so thang khac, vi du 12/2026 (khong chot)")
    a = ap.parse_args()
    thang = a.thu or THANG
    cfg = cau_hinh()
    D = os.path.join(HERE, "dashboard")
    kenh = json.load(open(os.path.join(D, "tiktok_channels.json"), encoding="utf-8"))
    videos = json.load(open(os.path.join(D, "tiktok_videos.json"), encoding="utf-8"))
    hist = lich_su_follow()
    json.dump(hist, open(os.path.join(D, "follow_hist.json"), "w", encoding="utf-8"), ensure_ascii=False)
    at = (kenh[0].get("captured_at") or "") if kenh else ""
    doc_luc = dt.datetime.fromisoformat(at[:16]) if at else dt.datetime.now()
    hom_nay = doc_luc.date()
    ra = os.path.join(D, "duong_dua_thu.json" if a.thu else "duong_dua.json")
    cu, cu_thang = {}, None
    if not a.thu and os.path.exists(os.path.join(WEB, "duong_dua.json")):
        try:
            truoc = json.load(open(os.path.join(WEB, "duong_dua.json"), encoding="utf-8"))
            cu = {w["tu"]: w for w in truoc.get("tuan", []) if w.get("trang_thai") == "chot"}
            if truoc.get("thang") == thang and (truoc.get("thang_kq") or {}).get("trang_thai") == "chot":
                cu_thang = truoc["thang_kq"]                      # thang da chot: giu nguyen
        except Exception:
            cu, cu_thang = {}, None
    tuan = []
    for i, (tu, den) in enumerate(cac_tuan(thang), 1):
        if tu.isoformat() in cu and cu[tu.isoformat()].get("thang") == thang:
            tuan.append(cu[tu.isoformat()]); continue           # tuan da chot: giu nguyen so luc chot
        tt = "chua_toi" if hom_nay < tu else ("dang_chay" if hom_nay <= den else "chot")
        if a.thu and tt == "chot":
            tt = "xem_thu"
        rows = trao_giai(tinh_ky(tu, den, kenh, videos, hist, cfg, TOI_THIEU["tuan"], hom_nay), GIAI["tuan"]) if tt != "chua_toi" else []
        tuan.append({"so": i, "thang": thang, "tu": tu.isoformat(), "den": den.isoformat(), "trang_thai": tt,
                     "chot_luc": at if tt == "chot" else None, "rows": rows})
    m, y = map(int, thang.split("/"))
    tu, den = dt.date(y, m, 1), dt.date(y, m, calendar.monthrange(y, m)[1])
    tt = "chua_toi" if hom_nay < tu else ("dang_chay" if hom_nay <= den else ("xem_thu" if a.thu else "chot"))
    thang_rows = trao_giai(tinh_ky(tu, den, kenh, videos, hist, cfg, TOI_THIEU["thang"], hom_nay), GIAI["thang"]) if tt != "chua_toi" else []
    thang_kq = cu_thang or {"tu": tu.isoformat(), "den": den.isoformat(), "trang_thai": tt, "chot_luc": at if tt == "chot" else None, "rows": thang_rows}
    an = bool(cfg.get("an_tien"))   # chua duoc sep duyet: link chi hien ten giai, khong hien so tien
    for k, ky in [("tuan", w) for w in tuan] + [("thang", thang_kq)]:
        gt = iter(GIAI[k])
        for r in ky["rows"]:
            if r.get("giai"):
                r["tien"] = 0 if an else next(gt, ("", 0))[1]   # gan lai tien (ca tuan da chot luc dang an tien)
    out = {"thang": thang, "xem_thu": bool(a.thu), "doc_luc": at, "diem": DIEM, "toi_thieu": TOI_THIEU, "an_tien": an,
           "giai": {k: [[t, 0 if an else n] for t, n in v] for k, v in GIAI.items()}, "reup_tags": cfg["reup_tags"],
           "tuan": tuan, "thang_kq": thang_kq}
    json.dump(out, open(ra, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(f"duong dua {thang}{' (xem thu)' if a.thu else ''}: " + ", ".join(f"T{w['so']} {w['trang_thai']}" for w in tuan)
          + f"; thang {thang_kq['trang_thai']}, {sum(1 for r in thang_kq['rows'] if r['du_dk'])} PG du dieu kien -> {ra}")


if __name__ == "__main__":
    main()
