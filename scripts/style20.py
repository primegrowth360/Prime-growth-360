"""Business-growth tips reel (Gujarati): reference = PiP doctor circle over full-screen B-roll, Noto Gujarati Black
word-by-word captions (white + lime keyword), flash / zoom / light-leak transitions.
Usage: style19.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
LIME = (231, 237, 140); WHITE = (255, 255, 255)
END = 69.40

def clamp(x, a=0., b=1.): return max(a, min(b, x))
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eback(x):
    if x <= 0: return 0.0
    x = clamp(x); c1 = 1.9; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2

def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.003 or scale <= 0.01: return
    if abs(scale - 1) > 1e-3: rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb: return
    src = rgba[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = src[..., 3:4] / 255. * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + src[..., :3] * a

# ---------- speaker ----------
@functools.lru_cache(maxsize=8)
def spk_src(i):
    return cv2.imread(os.path.join(WD, "fr", f"{min(max(i, 1), NSRC):04d}.jpg"))[:, :, ::-1].astype(np.float32)
def grade_spk(img):
    bl = cv2.GaussianBlur(img, (0, 0), 2.0); img = np.clip(img * 1.5 - bl * 0.5, 0, 255)
    x = img / 255.; x = x * 0.7 + (3 * x ** 2 - 2 * x ** 3) * 0.3
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.06
    return np.clip(x * 255 * np.array([1.03, 1.0, 0.97]), 0, 255)
def speaker(t, z, ax=0.48, ay=0.45):
    f = spk_src(int(round(t * 30)) + 1); h, w = f.shape[:2]
    sx, sy = W / w * z, H / h * z
    M = np.float32([[sx, 0, W * ax - ax * w * sx], [0, sy, H * ay - ay * h * sy]])
    return grade_spk(cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT))
FACE = json.load(open(os.path.join(WD, "face.json")))
def pip_src(t, size):
    i = int(round(t * 30)) + 1; f = spk_src(i); h, w = f.shape[:2]
    fx, fy, fw, fh = FACE[min(max(i - 1, 0), len(FACE) - 1)]
    s = min(w - 2, fh * 1.78); cx = min(max(fx + fw / 2, s / 2), w - s / 2); cy = min(max(fy + fh * 0.46, s / 2), h - s / 2)
    crop = f[int(cy - s / 2):int(cy - s / 2) + int(s), int(cx - s / 2):int(cx - s / 2) + int(s)]
    return grade_spk(cv2.resize(crop, (size, size), interpolation=cv2.INTER_LANCZOS4))

@functools.lru_cache(None)
def pip_masks(kind, size):
    m = Image.new("L", (size, size), 0); d = ImageDraw.Draw(m)
    if kind == "circle": d.ellipse((0, 0, size - 1, size - 1), fill=255)
    else: d.rounded_rectangle((0, 0, size - 1, int(size * 1.0) - 1), 36, fill=255)
    inner = np.array(m.resize((size, size))).astype(np.float32) / 255
    b = 9; m2 = Image.new("L", (size + 2 * b, size + 2 * b), 0); d2 = ImageDraw.Draw(m2)
    if kind == "circle": d2.ellipse((0, 0, size + 2 * b - 1, size + 2 * b - 1), fill=255)
    else: d2.rounded_rectangle((0, 0, size + 2 * b - 1, size + 2 * b - 1), 42, fill=255)
    outer = np.array(m2).astype(np.float32) / 255
    sh = np.array(m2.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    return inner, outer, sh

def pip(cv, t, lt, kind="circle", pos="tr", size=370):
    k = eback(lt / 0.35)
    if k <= 0.02: return
    sz = max(20, int(size * min(1.15, k)))
    face = pip_src(t, sz); inner, outer, sh = pip_masks(kind, sz)
    b = 9; S = sz + 2 * b
    cx = W - 60 - size / 2 if pos == "tr" else 60 + size / 2; cy = 70 + size / 2
    x0, y0 = int(cx - S / 2), int(cy - S / 2)
    def comp(img, a, ox, oy):
        h, w = a.shape; xa, ya = max(0, ox), max(0, oy); xb, yb = min(W, ox + w), min(H, oy + h)
        aa = a[ya - oy:yb - oy, xa - ox:xb - ox, None]
        src = img if np.ndim(img) == 1 else img[ya - oy:yb - oy, xa - ox:xb - ox]
        cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - aa) + src * aa
    comp(np.array([0, 0, 0], np.float32), sh * 0.55, x0 + 4, y0 + 12)
    comp(np.array([255, 255, 255], np.float32), outer, x0, y0)
    comp(face, inner, x0 + b, y0 + b)

# ---------- B-roll ----------
class Clip:
    def __init__(self, p):
        self.cap = cv2.VideoCapture(p); self.fps = self.cap.get(cv2.CAP_PROP_FPS) or 30
        self.n = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT)); self.cur = -1; self.fr = None
    def get(self, tc):
        idx = min(max(int(tc * self.fps), 0), self.n - 2)
        if self.fr is None or idx < self.cur or idx > self.cur + 40:
            self.cap.set(cv2.CAP_PROP_POS_FRAMES, idx); self.cur = idx - 1
        while self.cur < idx:
            ok, f = self.cap.read()
            if not ok: break
            self.cur += 1; self.fr = f
        return self.fr[:, :, ::-1].astype(np.float32)
CL = {}
def broll(cid, tc):
    if cid not in CL: CL[cid] = Clip(os.path.join(WD, "hdc", f"v{cid}.mp4"))
    return CL[cid].get(tc)

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = np.clip(1 - 0.5 * (((XX - W / 2) / W) ** 2 * 1.3 + ((YY - H * 0.45) / H) ** 2) * 2.0, 0.5, 1)[..., None]
BOTD = (1 - np.clip((YY - H * 0.62) / (H * 0.38), 0, 1) * 0.42)[..., None]   # darker lower third for caption legibility
def cine(img, warm=1.0):
    x = np.clip(img, 0, 255) / 255.; x = x * 0.5 + (3 * x ** 2 - 2 * x ** 3) * 0.5
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.1
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.015, 0.0, 0.03]) + hl * np.array([0.05, 0.025, -0.025]) * warm
    return np.clip(x * 255, 0, 255)

def bscene(p, lt, prog):
    tc = lt + 0.22 * (1 - math.exp(-lt * 9))          # speed ramp: fast start, settles to real time
    img = broll(p["id"], tc)
    CUT = 1.3; sub = int(lt / CUT); lc = lt - sub * CUT          # fast jump cuts every 1.3 s inside the shot
    z = (1.0 if sub % 2 == 0 else 1.24) * (1.10 - 0.10 * eout(lc / 0.3)) + 0.05 * ease(prog)
    sh = 0.0 if lc > 0.25 else (1 - lc / 0.25)
    dx = 10 * sh * math.sin(lt * 70); dy = 8 * sh * math.cos(lt * 55)   # landing shake
    M = cv2.getRotationMatrix2D((W * p.get("pcx", .5), H * p.get("pcy", .45)), 0, z); M[0, 2] += dx; M[1, 2] += dy
    return cine(cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT), p.get("warm", 1.0))

# ---------- Gujarati captions: Noto Sans Gujarati Black, squeeze .76, white + lime keyword ----------
GUJ = "/root/fonts/NotoSansGujarati-Black.ttf"
@functools.lru_cache(None)
def GF(s): return ImageFont.truetype(GUJ, int(s), layout_engine=ImageFont.Layout.RAQM)
@functools.lru_cache(None)
def word_img(w, col, size, squeeze=0.76):
    f = GF(size); bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), w, font=f)
    pad = 30; ww, hh = bb[2] - bb[0] + 2 * pad, int(size * 1.75) + 2 * pad
    m = Image.new("L", (ww, hh), 0); ImageDraw.Draw(m).text((pad - bb[0], pad + int(size * 0.25)), w, font=f, fill=255)
    m = np.array(m); m = cv2.resize(m, (max(1, int(ww * squeeze)), hh), interpolation=cv2.INTER_AREA)
    m = cv2.dilate(m, np.ones((2, 2), np.uint8))
    ol = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) if col == WHITE else cv2.dilate(m, np.ones((3, 3), np.uint8))
    shd = np.zeros_like(m, np.float32); shd[7:] = ol[:-7]; shd = cv2.GaussianBlur(shd, (0, 0), 8) * 0.6
    a = np.maximum(np.maximum(shd, ol.astype(np.float32)), m.astype(np.float32))
    rgb = np.zeros(m.shape + (3,), np.float32); fm = (m.astype(np.float32) / 255)[..., None]
    rgb = rgb * (1 - fm) + np.array(col, np.float32) * fm
    return np.dstack([rgb, a]).clip(0, 255).astype(np.uint8)

CAPS_SRC = [  # (t0, t1, [chunks]) ; chunk words, *word* = lime keyword
    (0.00, 3.76, ["મિત્રો, જો", "તમારે *ધંધાને*", "ખૂબ આગળ *વધારવો* હોય ને"]),
    (3.76, 6.54, ["તો ત્રણ *ટિપ્સ* આપીશ,", "જો *અપ્લાય* કરી લીધી"]),
    (6.54, 10.12, ["તો *ચોક્કસ*", "સો ને અગિયાર *ટકા*", "તમારો *બિઝનેસ*", "આગળ *વધવાનો* છે"]),
    (10.12, 13.68, ["તમારી *દુકાન*,", "ફેક્ટરી કે *ઓફિસમાં*", "તમે *જાઓ*"]),
    (13.68, 16.47, ["ત્યારે એકદમ *બ્રાન્ડેડ*", "અને નવા *કપડાં* પહેરીને"]),
    (16.47, 19.61, ["જવાનું *શરૂ* કરો.", "તમારા *શૂઝ*"]),
    (19.61, 22.70, ["એકદમ *બ્રાન્ડેડ* અને", "*ક્વોલિટીવાળા* શૂઝ", "હોવા *જોઈએ*"]),
    (22.70, 26.26, ["સાથે *પોલિશ* કરેલા", "પણ હોવા *જોઈએ*.", "તમારી *બ્રીફકેસ*"]),
    (26.26, 29.15, ["એકદમ *બ્રાન્ડેડ*", "હોવી જોઈએ", "અને *પરફ્યુમ*"]),
    (29.15, 31.91, ["આ ચાર *વસ્તુ*", "તમે જો *મિત્રો*", "*અપ્લાય* કરી લીધી ને"]),
    (31.91, 35.08, ["એક *મહિના* પછી", "તમારા *બિઝનેસનું*", "ગયા"]),
    (35.08, 39.07, ["મહિનાનું *સેલ્સ*", "અને આ *મહિનાના*", "સેલ્સમાં *ફરક*", "*જોઈ* લેજો"]),
    (39.07, 41.67, ["*રીઝન* સિમ્પલ", "છે *મિત્રો*"]),
    (41.67, 44.95, ["કે જ્યારે તમે", "*નવા* કપડાં, નવા શૂઝ", "અને નવી *બ્રીફકેસ*"]),
    (44.95, 48.19, ["અને *પરફ્યુમ* સાથે", "જ્યારે તમે *બિઝનેસ*", "કરવા માટે *જાઓ* છો ને"]),
    (48.19, 51.67, ["ત્યારે મા *સરસ્વતી*", "અને મા *લક્ષ્મીજી*", "તમારા પર *કૃપા* કરશે"]),
    (51.67, 54.84, ["અને એમની *કૃપાથી*", "તમારો *બિઝનેસ*", "*આગળ* વધે છે"]),
    (54.84, 57.95, ["*કસ્ટમર* સાથેનો", "તમારો *વ્યવહાર*", "*બદલાઈ* જાય છે"]),
    (57.95, 61.91, ["તમારા *પહેરેલા*", "નવા *કપડાંથી*", "બોલવામાં તમારો", "*કોન્ફિડન્સ* વધી જશે"]),
    (61.91, 65.07, ["અને આ બધાં *કારણોથી*", "તમારો *બિઝનેસ*", "*વધતો* જશે"]),
    (65.07, 69.40, ["તો તમે પણ જો", "આવું ના *કરતા* હો ને", "તો *આજથી* અપ્લાય", "કરી *લેજો*.", "*થેન્ક યુ*"]),
]
CAPS = []   # (t0, t1, [(word, is_key, t_word)])
for a, b, chunks in CAPS_SRC:
    lens = [len(c.replace("*", "")) for c in chunks]; T = b - a; acc = a
    for c, L in zip(chunks, lens):
        d = T * L / sum(lens); words = []
        ws = c.split(" "); wl = [len(w.replace("*", "")) for w in ws]; tw = acc
        merged = []
        for w in ws: merged.append(w)
        # join a two-word keyword marked "*થેન્ક યુ*"
        out = []; i = 0
        while i < len(merged):
            w = merged[i]
            if w.startswith("*") and not w.rstrip(".,?").endswith("*") and i + 1 < len(merged):
                w = w + " " + merged[i + 1]; i += 1
            out.append(w); i += 1
        wl = [len(w.replace("*", "")) for w in out]
        for w, l in zip(out, wl):
            key = w.startswith("*"); clean = w.replace("*", "")
            words.append((clean, key, tw)); tw += d * 0.85 * l / sum(wl)
        CAPS.append((acc, acc + d, words)); acc += d

def captions(cv, t, y_base=1500):
    for a, b, words in CAPS:
        if a <= t < b:
            size = 178
            imgs = [word_img(w, LIME if k else WHITE, size) for w, k, _ in words]
            gap = 14; tot = sum(i.shape[1] for i in imgs) + gap * (len(imgs) - 1)
            if tot > 1000:
                sc = 1000 / tot; imgs = [cv2.resize(i, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA) for i in imgs]; gap = int(gap * sc)
                tot = sum(i.shape[1] for i in imgs) + gap * (len(imgs) - 1)
            x = W / 2 - tot / 2
            for (w, k, tw), im in zip(words, imgs):
                q = eback((t - tw) / 0.22)
                if q > 0:
                    s = (0.55 + 0.45 * q) * (1.0 + (0.08 if k else 0) * math.exp(-max(0, t - tw - 0.2) * 6))
                    blit(cv, im, x + im.shape[1] / 2, y_base - 20 * (1 - min(1, q)), s, clamp((t - tw) / 0.06) * clamp((b - t + 0.02) / 0.06))
                x += im.shape[1] + gap
            return

# ---------- hook title + icons (tech-reel reference: icons floating above head) ----------
def hook(cv, t):
    if t >= 3.76: return
    for j, (txt, col, y) in enumerate((("ધંધો આગળ", WHITE, 190), ("વધારવો છે?", LIME, 400))):
        q = eback((t - 0.15 - j * 0.18) / 0.35)
        if q <= 0: continue
        im = word_img(txt, col, 215, 0.8)
        blit(cv, im, 540, y, (0.6 + 0.4 * q), clamp((t - 0.15 - j * 0.18) / 0.08) * clamp((3.76 - t) / 0.1))

@functools.lru_cache(None)
def EMO(): return ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf", 109)
@functools.lru_cache(None)
def icon_img(emo, bg, label, size=200):
    S = size + 60; Hh = S + 70
    im = Image.new("RGBA", (S + 40, Hh), (0, 0, 0, 0))
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((54, 42, 50 + size, 38 + size), 40, fill=(0, 0, 0, 150))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(10)))
    g = np.zeros((size, size, 4), np.uint8); top = np.array(bg, np.float32); bot = top * 0.82
    for yy in range(size): g[yy, :, :3] = (top + (bot - top) * yy / size).astype(np.uint8)
    m = Image.new("L", (size, size), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), 40, fill=255); g[..., 3] = np.array(m)
    tile = Image.fromarray(g)
    e = Image.new("RGBA", (136, 128), (0, 0, 0, 0)); ImageDraw.Draw(e).text((4, 0), emo, font=EMO(), embedded_color=True)
    e = e.crop(e.getbbox()); sc = size * 0.6 / max(e.size); e = e.resize((int(e.size[0] * sc), int(e.size[1] * sc)), Image.LANCZOS)
    tile.alpha_composite(e, ((size - e.size[0]) // 2, (size - e.size[1]) // 2))
    ImageDraw.Draw(tile).rounded_rectangle((0, 0, size - 1, size - 1), 40, outline=(255, 255, 255, 110), width=3)
    im.alpha_composite(tile, (50, 30))
    lab = word_img(label, WHITE, 64, 0.8); lab = Image.fromarray(lab)
    im.alpha_composite(lab, (max(0, (im.size[0] - lab.size[0]) // 2), min(Hh - lab.size[1], 30 + size - 18)) if lab.size[0] <= im.size[0] else (0, 30 + size - 18))
    return np.array(im)

ICONS = (29.25, 31.91, [("👔", (210, 225, 255), "કપડાં"), ("👞", (245, 225, 200), "શૂઝ"), ("💼", (255, 236, 170), "બ્રીફકેસ"), ("🌸", (250, 214, 232), "પરફ્યુમ")])
def icons(cv, t):
    a, b, items = ICONS
    if not (a <= t < b): return
    gap = 252; x0 = 540 - gap * 1.5
    for j, (e, bg, lab) in enumerate(items):
        k = eback((t - a - j * 0.16) / 0.35)
        if k <= 0: continue
        fl = 7 * math.sin((t - a) * 2.6 + j)
        blit(cv, icon_img(e, bg, lab), x0 + j * gap, 310 + fl + 50 * (1 - min(1, k)), 0.45 + 0.55 * k, clamp((t - a - j * 0.16) / 0.08) * clamp((b - t) / 0.12))

# ---------- timeline ----------
SEG = [
    (0.00, 3.76, "S", dict(z=1.00, z2=1.07)),
    (3.76, 6.54, "B", dict(id=231, pip="circle", pos="tl")),
    (6.54, 10.12, "B", dict(id=42648, pip="rect", pos="tr")),
    (10.12, 13.68, "B", dict(id=315, pip="circle", pos="tr")),
    (13.68, 16.47, "B", dict(id=40603, pip="rect", pos="tr", pcy=.35)),
    (16.47, 19.61, "B", dict(id=5185, pip="circle", pos="tl")),
    (19.61, 22.70, "B", dict(id=35386, pip="circle", pos="tr")),
    (22.70, 26.26, "B", dict(id=21371, pip="rect", pos="tr")),
    (26.26, 29.15, "B", dict(id=21980, pip="circle", pos="tl")),
    (29.15, 31.91, "S", dict(z=1.04, z2=1.0)),
    (31.91, 35.08, "B", dict(id=28888, pip="circle", pos="tr")),
    (35.08, 39.07, "B", dict(id=47014, pip="rect", pos="tl")),
    (39.07, 41.67, "S", dict(z=1.10, z2=1.18)),
    (41.67, 44.95, "B", dict(id=1816, pip="circle", pos="tr")),
    (44.95, 48.19, "B", dict(id=4832, pip="rect", pos="tr")),
    (48.19, 51.67, "B", dict(id=50772, pip="circle", pos="tr")),
    (51.67, 54.84, "B", dict(id=50775, pip="circle", pos="tl")),
    (54.84, 57.95, "B", dict(id=30013, pip="rect", pos="tl")),
    (57.95, 61.91, "B", dict(id=1817, pip="circle", pos="tl")),
    (61.91, 65.07, "B", dict(id=30010, pip="circle", pos="tr")),
    (65.07, 69.40, "S", dict(z=1.0, z2=1.08)),
]
_ids = [p["id"] for _, _, k, p in SEG if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("business_growth_4_tips_gujarati_reel", [])))), "B-roll already used"  # re-edit of the same reel

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]

def light_leak(cv, q, seed):
    r = np.random.default_rng(seed); cx = W * (-0.3 + 1.6 * q); cy = H * (0.2 + 0.6 * r.random())
    g = np.exp(-(((XX - cx) / (W * 0.55)) ** 2 + ((YY - cy) / (H * 0.45)) ** 2))[..., None]
    col = np.array([255, 150, 60], np.float32) if seed % 2 else np.array([255, 90, 120], np.float32)
    a = math.sin(math.pi * q) * 0.85
    return cv + (255 - cv) * g * a * (col / 255)

def render(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a; dur = b - a; prog = lt / dur
    if kind == "S":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.25 and i > 0: z *= 1 + 0.10 * (1 - eout(lt / 0.25))     # punch-in on return to speaker
        sub = int(lt / 1.4)
        if sub % 2 == 1: z *= 1.14                                          # talking-head jump cut
        cv = speaker(t, z) * VIG * BOTD
    else:
        cv = bscene(p, lt, prog) * VIG * BOTD
        pip(cv, t, lt, p.get("pip", "circle"), p.get("pos", "tr"))
    hook(cv, t); icons(cv, t); captions(cv, t)
    if t > END - 0.3: cv = cv * clamp((END - t) / 0.3)
    return cv

def zoom_blur(img, amt):
    acc = img.copy()
    for j in range(1, 6): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + amt * j / 5), (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / 6
def whip(img, amt):
    k = max(1, int(amt)); ker = np.zeros((1, k), np.float32); ker[0] = 1 / k
    return cv2.filter2D(img, -1, ker, borderType=cv2.BORDER_REFLECT)
TRANS = 0.26
STY = ["flash", "zoom", "whip", "leak"]
def transition(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a
    if i == 0 or lt >= TRANS: return None
    q = ease(lt / TRANS); style = STY[i % 4]
    B = render(t)
    if style == "flash": return B + (255 - B) * (1 - q) ** 2 * 0.825
    if style == "zoom": return zoom_blur(B, 0.2 * (1 - q)) + (255 - B) * 0.25 * (1 - q)
    if style == "whip":
        A = render(a - 1 / 30.); s = int(W * 0.5 * (1 - q))
        out = np.roll(whip(B, 120 * (1 - q) + 1), s, axis=1); return out
    return light_leak(zoom_blur(B, 0.08 * (1 - q)), lt / TRANS * 0.6 + 0.2, i)

_rng = np.random.default_rng(4)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 2.6) for _ in range(6)]
def frame(t):
    cv = transition(t)
    if cv is None: cv = render(t)
    if t >= 3.9:                                     # flash light every 4 s, on the music downbeat
        lf = (t + 0.0) % 4.0
        if lf < 0.24:
            q = lf / 0.24; cv = cv2.warpAffine(cv, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + 0.05 * (1 - q)), (W, H), borderMode=cv2.BORDER_REFLECT)
            cv = cv + (255 - cv) * (1 - q) ** 2 * 0.82
    g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch20"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", os.path.join(WD, "ch20", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
