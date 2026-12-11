# -*- coding: utf-8 -*-
"""Tu kiem tra so truoc khi dua len link (them 11/12/2026 sau 2 lan link tut view vi loi xuat so).
So sanh dashboard/tiktok_videos.json (so sap dua len) voi so robot doc hom nay va so dang tren link:
  1. Video robot doc duoc hom nay (kenh dang lam) ma khong co trong so sap dua len  -> LOI, khong dua len.
  2. Video dang tren link bi mat: kenh doc duoc hom nay ma khong con video do -> PG xoa/an (binh thuong, chi bao);
     video cu hon 100 video gan nhat -> robot khong doc toi (bao); con lai -> LOI.
  3. Tong view tung thang giam so voi link: bao ro giam vi dau.
  python3 kiem_tra.py <file videos.json dang tren link>
Thoat 1 neu co LOI. In 1 dong JSON tom tat o cuoi.
"""
import collections, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
moi = json.load(open(os.path.join(HERE, "dashboard", "tiktok_videos.json"), encoding="utf-8"))
kenh = {c["handle"] for c in json.load(open(os.path.join(HERE, "dashboard", "tiktok_channels.json"), encoding="utf-8")) if c.get("handle")}
raw = json.load(open(sorted(glob.glob(os.path.join(HERE, "data", "20??-??-??.json")))[-1], encoding="utf-8"))["kenh"]
try:
    cu = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    cu = []
ids_moi = {v["id"] for v in moi}
ids_raw = {v["id"] for h, r in raw.items() if "@" + h in kenh and not r.get("loi") for v in r.get("video", [])}
loi, bao = [], []

# 1. doc duoc ma khong dua len
for h, r in raw.items():
    if "@" + h not in kenh or r.get("loi") or r.get("bu_ngay"):
        continue
    for v in r.get("video", []):
        if v.get("ngay", "") >= "2026-10-01" and v["id"] not in ids_moi:
            loi.append(f"@{h}: video {v['id']} ({v['ngay']}, {v['view']} view) robot doc duoc nhung khong co tren so sap dua len")

# 2. video dang tren link bi mat
for v in cu:
    if v["id"] in ids_moi or v["id"] in ids_raw:   # con tren TikTok: neu thieu thi da bao LOI o buoc 1
        continue
    h = v["handle"].lstrip("@"); r = raw.get(h)
    if v["handle"] not in kenh:
        bao.append(f"{v['handle']} ({v.get('name')}): kenh khong con trong danh sach, bo {v['views']} view")
    elif r and not r.get("loi"):
        ngay = sorted(x["ngay"] for x in r.get("video", []) if x.get("ngay"))
        if len(r.get("video", [])) >= 100 and ngay and v["date"] < ngay[0]:
            bao.append(f"{v['handle']}: video {v['date']} cu hon 100 video gan nhat, robot khong doc toi ({v['views']} view)")
        else:
            bao.append(f"{v['handle']} ({v.get('name')}): video {v['date']} ({v['views']} view) khong con tren TikTok (PG xoa hoac an)")
    else:
        loi.append(f"{v['handle']} ({v.get('name')}): video {v['date']} ({v['views']} view) bi mat du kenh dang lam (hom nay doc loi, so bu khong co)")

# 3. tong view tung thang
tong = lambda ds: collections.Counter({m: sum(x["views"] for x in ds if x["month"] == m) for m in {x["month"] for x in ds}})
tm, tc = tong(moi), tong(cu)
for m in sorted(tc):
    if tc[m] and tm[m] < tc[m] * 0.97:
        bao.append(f"Thang {m}: view giam tu {tc[m]:,} xuong {tm[m]:,}".replace(",", "."))

for x in loi: print("LOI:", x)
for x in bao: print("BAO:", x)
print(json.dumps({"loi": len(loi), "bao": len(bao), "view_thang": {m: tm[m] for m in sorted(tm)}}, ensure_ascii=False))
sys.exit(1 if loi else 0)
