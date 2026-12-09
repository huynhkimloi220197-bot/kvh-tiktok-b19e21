# -*- coding: utf-8 -*-
"""Robot doc so TikTok PGs KV Hue bang yt-dlp (khong mo Chrome, khong dang nhap).
Danh sach kenh: ../kenh.json. Ket qua: ~/output/KV_HUE_TikTok_ytdlp_<ngay>.xlsx + data/<ngay>.json

  python3 robot.py                      # doc het cac kenh, moi kenh toi da 100 video gan nhat (du ca thang)
  python3 robot.py --kenh lan.oppo6 thyphm.95 --so 10   # chi doc vai kenh de thu
"""
import argparse, datetime as dt, json, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
KENH = os.path.join(HERE, "..", "kenh.json")
DATA = os.path.join(HERE, "data"); os.makedirs(DATA, exist_ok=True)
RA = os.path.expanduser("~/output"); os.makedirs(RA, exist_ok=True)
NGHI = 4            # giay nghi giua 2 kenh, de TikTok khong chan
LOI_LIEN = 5        # loi lien tiep bao nhieu kenh thi dung (co the dang bi chan)


def doc_kenh(h, so):
    lenh = [sys.executable, "-m", "yt_dlp", "--flat-playlist", "-J", "--playlist-end", str(so),
            "--sleep-requests", "1", "--quiet", "--no-warnings", f"https://www.tiktok.com/@{h}"]
    r = subprocess.run(lenh, capture_output=True, text=True, timeout=180)
    if r.returncode != 0:
        raise RuntimeError((r.stderr.strip().splitlines() or ["loi khong ro"])[-1][:200])
    ds = []
    for e in json.loads(r.stdout).get("entries") or []:
        ts = e.get("timestamp")
        cap = e.get("description") or e.get("title") or ""
        ds.append({"id": e.get("id"), "ngay": dt.datetime.fromtimestamp(ts).strftime("%Y-%m-%d") if ts else "",
                   "view": e.get("view_count") or 0, "tim": e.get("like_count") or 0,
                   "bl": e.get("comment_count") or 0, "share": e.get("repost_count") or 0,
                   "luu": e.get("save_count") or 0, "tag": " ".join(re.findall(r"#\w+", cap)),
                   "caption": cap[:300], "link": f"https://www.tiktok.com/@{h}/video/{e.get('id')}"})
    return ds


def xuat_excel(kenh, kq, ngay):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    thang = ngay[:7]
    wb = Workbook()
    ws = wb.active; ws.title = "Theo PG"
    cot = ["PG", "Shop", "Sale", "Tỉnh", f"Video tháng {thang[5:]}", "View", "Tim", "Bình luận", "Chia sẻ",
           "Lưu", "Tương tác %", "Video cao nhất (view)", "Tình trạng", "Ghi chú (kênh)"]
    ws.append(cot)
    for k in kenh:
        r = kq.get(k["h"], {})
        v = [x for x in r.get("video", []) if x["ngay"].startswith(thang)]
        V = sum(x["view"] for x in v); T = sum(x["tim"] for x in v); B = sum(x["bl"] for x in v)
        S = sum(x["share"] for x in v); L = sum(x["luu"] for x in v)
        ws.append([k.get("ten") or "", k.get("shop") or "", k.get("sale") or "", k.get("tinh") or "", len(v), V, T, B, S, L,
                   round((T + B + S) / V * 100, 1) if V else 0, max([x["view"] for x in v], default=0),
                   r.get("loi") and "Lỗi: " + r["loi"] or ("Đã đọc" if r else "Chưa đọc"), "@" + k["h"]])
    ws2 = wb.create_sheet("Từng video")
    ws2.append(["PG", "Ngày đăng", "View", "Tim", "Bình luận", "Chia sẻ", "Lưu", "Hashtag", "Link", "Ghi chú (kênh)"])
    ten = {k["h"]: k.get("ten") or "" for k in kenh}
    for h, r in kq.items():
        for x in r.get("video", []):
            ws2.append([ten.get(h, ""), x["ngay"], x["view"], x["tim"], x["bl"], x["share"], x["luu"], x["tag"], x["link"], "@" + h])
    for w in (ws, ws2):
        for c in w[1]:
            c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="0B6B4A")
            c.alignment = Alignment(wrap_text=True, vertical="center")
        w.freeze_panes = "A2"
        for col in w.columns:
            w.column_dimensions[col[0].column_letter].width = min(45, max(10, max(len(str(c.value or "")) for c in col) + 2))
    f = os.path.join(RA, f"KV_HUE_TikTok_ytdlp_{ngay.replace('-', '')}.xlsx")
    wb.save(f)
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kenh", nargs="*", help="chi doc cac kenh nay (khong co @)")
    ap.add_argument("--so", type=int, default=100, help="so video gan nhat moi kenh")
    a = ap.parse_args()
    from loc_ds import kenh_dang_lam
    kenh = kenh_dang_lam()[0]          # chi PG dang lam theo danh_sach_pg.xlsx
    if a.kenh:
        kenh = [k for k in kenh if k["h"] in a.kenh] or [{"h": h} for h in a.kenh]
    ngay = dt.date.today().isoformat()
    # kenh lan doc truoc da loi (doi ten, rieng tu...) khong tinh vao "loi lien tiep", tranh dung oan ca luot
    import glob
    cu = sorted(f for f in glob.glob(os.path.join(DATA, "20*.json")) if not f.endswith(ngay + ".json"))
    loi_cu = set()
    if cu:
        try: loi_cu = {h for h, r in json.load(open(cu[-1], encoding="utf-8"))["kenh"].items() if r.get("loi")}
        except Exception: pass
    kq, lien, nghi_chan = {}, 0, 0
    print(f"Doc {len(kenh)} kenh, moi kenh {a.so} video gan nhat...")
    for i, k in enumerate(kenh, 1):
        t = time.time()
        try:
            v = doc_kenh(k["h"], a.so); kq[k["h"]] = {"video": v}; lien = 0
            print(f"  [{i}/{len(kenh)}] @{k['h']}: {len(v)} video ({time.time() - t:.0f}s)")
        except Exception as e:
            kq[k["h"]] = {"video": [], "loi": str(e)}
            if k["h"] not in loi_cu: lien += 1
            print(f"  [{i}/{len(kenh)}] @{k['h']}: LOI {e}")
            if lien >= LOI_LIEN:
                nghi_chan += 1
                if nghi_chan > 2:
                    print(f"Loi {LOI_LIEN} kenh lien tiep lan thu {nghi_chan}, co the TikTok dang chan. Dung lai, van xuat phan da doc."); break
                print(f"Loi {LOI_LIEN} kenh lien tiep, nghi 2 phut roi doc tiep..."); time.sleep(120); lien = 0
        if i < len(kenh): time.sleep(NGHI)
    # 09/12: doc lai 1 lan cac kenh loi (hay loi le te do TikTok chan tam thoi), nghi lau hon giua cac kenh
    loi = [k for k in kenh if kq.get(k["h"], {}).get("loi")]
    if loi:
        print(f"Doc lai {len(loi)} kenh loi sau 60 giay...")
        time.sleep(60)
        for k in loi:
            try:
                v = doc_kenh(k["h"], a.so); kq[k["h"]] = {"video": v}
                print(f"  [doc lai] @{k['h']}: {len(v)} video")
            except Exception as e:
                print(f"  [doc lai] @{k['h']}: van LOI {e}")
            time.sleep(NGHI * 2)
    json.dump({"capNhat": dt.datetime.now().isoformat(timespec="minutes"), "kenh": kq},
              open(os.path.join(DATA, f"{ngay}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    f = xuat_excel(kenh, kq, ngay)
    print(f"XONG -> {f}")


if __name__ == "__main__":
    main()
