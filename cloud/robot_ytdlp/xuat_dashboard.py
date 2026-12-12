# -*- coding: utf-8 -*-
"""Gom so robot (moi nhat) + so doc ngay 05/11 (de giu du thang 10) thanh 2 file cho trang theo doi tren Claude:
  dashboard/tiktok_channels.json, dashboard/tiktok_videos.json
  python3 xuat_dashboard.py
"""
import datetime as dt, glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
CU = os.path.join(HERE, "..", "data", "lan_2026-11_202611051000.json")     # Chrome doc 05/11, co thang 10
RA = os.path.join(HERE, "dashboard"); os.makedirs(RA, exist_ok=True)
OPPO = re.compile(r"#\w*(oppo|findx|coloros|reno|khampha)\w*", re.I)
VN = dt.timezone(dt.timedelta(hours=7))


def main():
    from loc_ds import kenh_dang_lam, sale_cua
    kenh, chua_kenh, _ = kenh_dang_lam()
    f = sorted(glob.glob(os.path.join(HERE, "data", "20*.json")))[-1]
    moi = json.load(open(f, encoding="utf-8"))
    luc = dt.datetime.fromisoformat(moi["capNhat"]).replace(tzinfo=VN)
    cu = {r["h"]: r for r in json.load(open(CU, encoding="utf-8"))["ket_qua"]}
    # 09/12: kenh hom nay robot doc loi -> lay lan doc thanh cong gan nhat trong 7 ngay (thay vi so 05/11)
    dang_lam_h = {k["h"] for k in kenh}
    bu = {}
    # 12/12: khong gioi han 7 ngay nua - kenh chet han (doi ten/xoa) van giu lan doc tot cuoi cung
    for fc in sorted(glob.glob(os.path.join(HERE, "data", "20*.json")))[:-1][::-1]:
        try: dcu = json.load(open(fc, encoding="utf-8"))
        except Exception: continue
        for h, r in dcu["kenh"].items():
            # 11/12: chi bu cho kenh dang lam (kenh doi ten thi ten cu khong con trong danh sach, khong bu nua)
            if h in dang_lam_h and h not in bu and not r.get("loi") and (h not in moi["kenh"] or moi["kenh"][h].get("loi")):
                bu[h] = (os.path.basename(fc)[:10], r)
    # 12/12: file luu lan doc tot cuoi cua moi kenh (cloud chi giu 7 file ngay, nen can file nay)
    ftc = os.path.join(HERE, "data", "doc_tot_cuoi.json")
    try: tot = json.load(open(ftc, encoding="utf-8"))
    except Exception: tot = {}
    for h, (ngay, r) in tot.items():
        if h in dang_lam_h and h not in bu and (h not in moi["kenh"] or moi["kenh"][h].get("loi")):
            bu[h] = (ngay, r)
    for h, r in moi["kenh"].items():
        if not r.get("loi") and not r.get("bu_ngay"):
            tot[h] = (os.path.basename(f)[:10], r)
    for h, (ngay, r) in bu.items():
        if h not in tot or tot[h][0] < ngay: tot[h] = (ngay, r)
    json.dump(tot, open(ftc, "w", encoding="utf-8"), ensure_ascii=False)
    for h, (ngay_bu, r) in bu.items():
        moi["kenh"][h] = dict(r, bu_ngay=ngay_bu, loi_hom_nay=(moi["kenh"].get(h) or {}).get("loi", "chua doc"))
    ff = sorted(glob.glob(os.path.join(HERE, "data", "follow_*.json")))
    fol = json.load(open(ff[-1], encoding="utf-8")) if ff else {}

    vid = {}
    for h, r in cu.items():                                       # so cu (05/11)
        for v in r.get("video") or []:
            d = dt.datetime.fromtimestamp(v["t"], VN).date().isoformat()
            vid[v["id"]] = {"id": v["id"], "h": h, "date": d, "views": v.get("v") or 0, "likes": v.get("l") or 0,
                            "comments": v.get("c") or 0, "shares": v.get("s") or 0, "saves": None,
                            "kind": "Ảnh" if v.get("img") else "Video", "cap": v.get("desc") or ""}
    # kenh bu (so cu) xu ly truoc, kenh doc hom nay xu ly sau de so moi luon de len
    for h, r in sorted(moi["kenh"].items(), key=lambda kv: 0 if kv[1].get("bu_ngay") else 1):   # so robot moi de len
        for v in r.get("video", []):
            o = vid.get(v["id"], {})
            vid[v["id"]] = {"id": v["id"], "h": h, "date": v["ngay"] or o.get("date", ""), "views": v["view"],
                            "likes": v["tim"], "comments": v["bl"], "shares": v["share"], "saves": v["luu"],
                            "kind": o.get("kind", "Video"), "cap": v["caption"]}

    info = {k["h"]: k for k in kenh}
    videos = []
    for v in vid.values():
        if not v["date"] or v["date"] < "2026-10-01": continue
        k = info.get(v["h"], {})
        videos.append({"id": v["id"], "handle": "@" + v["h"], "name": k.get("ten") or "@" + v["h"],
                       "sale": k.get("sale") or "Chưa gán Sale", "shop": k.get("shop") or "", "tinh": k.get("tinh") or "",
                       "date": v["date"], "month": v["date"][5:7] + "/" + v["date"][:4], "kind": v["kind"],
                       "views": v["views"], "likes": v["likes"], "comments": v["comments"], "shares": v["shares"],
                       "saves": v["saves"], "tags": " ".join(re.findall(r"#\w+", v["cap"]))[:200],
                       "oppo_tag": bool(OPPO.search(v["cap"])),
                       "link": f"https://www.tiktok.com/@{v['h']}/video/{v['id']}"})
    videos.sort(key=lambda x: (x["date"], x["id"]), reverse=True)

    channels = []
    for k in kenh:
        h = k["h"]; r = moi["kenh"].get(h); c = cu.get(h, {})
        doc_duoc = bool(r) and not r.get("loi")
        found = doc_duoc or c.get("trang_thai") in ("du", "chua_co_video")
        mine = [v for v in videos if v["handle"] == "@" + h]
        note = ""
        if r and r.get("bu_ngay"): note = "Hôm nay robot chưa đọc được kênh, số video là của lần đọc ngày " + r["bu_ngay"][8:10] + "/" + r["bu_ngay"][5:7]
        elif r and r.get("loi") and c.get("trang_thai") == "chua_co_video": note = "Kênh chưa có video (05/11), robot không đọc được kênh trống"
        elif r and r.get("loi") and found: note = "Lần này robot không đọc được, số video là của ngày 05/11. Cần kiểm tra kênh"
        elif r and r.get("loi"): note = "Robot chưa đọc được kênh (TikTok chặn hoặc sai tên kênh), cần kiểm tra"
        elif not r: note = "Lần này robot chưa đọc, số là của ngày 05/11"
        channels.append({"handle": "@" + h, "ma": str(k.get("ma") or ""), "name": k.get("ten") or "", "sale": k.get("sale") or "Chưa gán Sale",
                         "shop": k.get("shop") or "", "tinh": k.get("tinh") or "", "found": found,
                         "followers": (fol.get(h) or {}).get("f", c.get("f")), "last_post": max((v["date"] for v in mine), default=None),
                         "note": note, "captured_at": luc.isoformat(timespec="minutes")})
    for d in chua_kenh:
        channels.append({"handle": None, "ma": str(d.get("Code") or ""), "name": d.get("Họ và Tên") or "", "sale": sale_cua(d) or "Chưa gán Sale",
                         "shop": d.get("Shop") or "", "tinh": d.get("Tỉnh") or "", "found": False, "no_channel": True,
                         "followers": None, "last_post": None, "note": "Đang làm, chưa khai báo kênh TikTok",
                         "captured_at": luc.isoformat(timespec="minutes")})
    videos = [v for v in videos if v["handle"] in {c["handle"] for c in channels}]
    for ten, data in (("tiktok_channels.json", channels), ("tiktok_videos.json", videos)):
        json.dump(data, open(os.path.join(RA, ten), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"{len(channels)} kenh, {len(videos)} video tu 01/10 -> {RA}")


if __name__ == "__main__":
    main()
