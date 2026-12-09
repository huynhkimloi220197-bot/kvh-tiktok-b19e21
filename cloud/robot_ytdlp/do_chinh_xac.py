# -*- coding: utf-8 -*-
"""Do do tin cay cua lan robot doc gan nhat:
 1. Ti le kenh doc duoc / tong kenh.
 2. Doi chieu thang 10 voi lan doc Chrome ngay 05/11: robot tim lai duoc bao nhieu % video, view lech bao nhieu.
In ra 1 dong JSON.
"""
import datetime as dt, glob, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
VN = dt.timezone(dt.timedelta(hours=7))
moi = json.load(open(sorted(glob.glob(os.path.join(HERE, "data", "20*.json")))[-1], encoding="utf-8"))
cu = json.load(open(os.path.join(HERE, "..", "data", "lan_2026-11_202611051000.json"), encoding="utf-8"))["ket_qua"]
import sys; sys.path.insert(0, HERE); from loc_ds import kenh_dang_lam
DL = {k["h"] for k in kenh_dang_lam()[0]}
tong = len(DL)
moi["kenh"] = {h: r for h, r in moi["kenh"].items() if h in DL}

doc = [h for h, r in moi["kenh"].items() if not r.get("loi")]
rb = {v["id"]: v for r in moi["kenh"].values() for v in r.get("video", [])}
t10 = [v for r in cu if r["h"] in doc for v in (r.get("video") or [])
       if dt.datetime.fromtimestamp(v["t"], VN).strftime("%Y-%m") == "2026-10"]
co = [v for v in t10 if v["id"] in rb]
v_cu = sum(v.get("v") or 0 for v in co); v_moi = sum(rb[v["id"]]["view"] for v in co)
print(json.dumps({
    "kenh_doc_duoc": len(doc), "tong_kenh": tong, "ti_le_kenh": round(len(doc) / tong * 100, 1),
    "loi": [h for h, r in moi["kenh"].items() if r.get("loi")],
    "video_t10_ngay_0511": len(t10), "robot_tim_lai": len(co),
    "ti_le_video_t10": round(len(co) / len(t10) * 100, 1) if t10 else None,
    "view_0511": v_cu, "view_nay": v_moi,
    "view_tang_them_%": round((v_moi - v_cu) / v_cu * 100, 1) if v_cu else None,
    "video_view_giam": sum(1 for v in co if rb[v["id"]]["view"] < (v.get("v") or 0)),
}, ensure_ascii=False))
