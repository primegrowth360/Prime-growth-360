"""Automatic Pinterest B-roll: search -> skip already-used clips -> download 720p MP4 -> preview sheet.
Usage: python3 scripts/pin_broll.py OUT_DIR "keyword one" "keyword two" ... [--n 6]
Clip ids are 'pin:<hash>'. Log them in broll_used.json (used_pinterest_ids) after a reel is rendered."""
import sys, os, re, json, subprocess, urllib.request
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "..", ".claude", "skills", "unique-broll", "broll_used.json")
args = sys.argv[1:]; n = 6
if "--n" in args: k = args.index("--n"); n = int(args[k + 1]); del args[k:k + 2]
out, queries = args[0], args[1:]; os.makedirs(out, exist_ok=True)
used = set(json.load(open(LOG)).get("used_pinterest_ids", []))
res = {}
for q in queries:
    r = subprocess.run(["node", os.path.join(HERE, "pinsearch.js"), q], capture_output=True, text=True, timeout=200).stdout
    hs = []
    for u in re.findall(r"https://v1\.pinimg\.com/videos/\S+?\.m3u8", r):
        h = u.rsplit("/", 1)[1][:-5]
        if h not in hs and f"pin:{h}" not in used: hs.append((h, u))
    got = []
    for h, u in hs:
        if len(got) >= n: break
        mp4 = re.sub(r"/hls/", "/720p/", u)[:-5] + ".mp4"; dst = os.path.join(out, f"pin_{h}.mp4")
        try:
            urllib.request.urlretrieve(mp4, dst)
            c = cv2.VideoCapture(dst); w, hh, fr = c.get(3), c.get(4), c.get(7)
            if hh >= 1000 and fr / max(c.get(5), 1) >= 4: got.append((h, int(w), int(hh), round(fr / max(c.get(5), 1), 1)))
            else: os.remove(dst)
        except Exception: pass
    res[q] = got; print(q, "->", len(got), "clips", flush=True)
# preview sheet: one row per keyword, 4 frames per clip side by side
rows = []
for q, got in res.items():
    for h, w, hh, d in got:
        c = cv2.VideoCapture(os.path.join(out, f"pin_{h}.mp4")); N = c.get(7); ims = []
        for p in (0.15, 0.5, 0.85):
            c.set(1, int(N * p)); ok, im = c.read(); im = cv2.resize(im, (135, 240)) if ok else np.zeros((240, 135, 3), np.uint8); ims.append(im)
        t = np.hstack(ims); cv2.putText(t, f"{q[:14]}|{h[:6]} {d}s", (3, 15), 0, .4, (0, 255, 255), 1); rows.append(t)
if rows:
    rows += [np.zeros_like(rows[0])] * (-len(rows) % 4)
    cv2.imwrite(os.path.join(out, "sheet.jpg"), np.vstack([np.hstack(rows[i:i + 4]) for i in range(0, len(rows), 4)]))
json.dump(res, open(os.path.join(out, "found.json"), "w"), indent=1)
