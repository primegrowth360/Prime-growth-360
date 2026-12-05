"""Winter dry-skin care reel (cinematic storytelling): full-screen B-roll always + fixed circular speaker PiP.
Based on business-growth tips reel (Gujarati): reference = PiP doctor circle over full-screen B-roll, Noto Gujarati Black
word-by-word captions (white + lime keyword), flash / zoom / light-leak transitions.
Usage: style19.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
LIME = (255, 214, 40); WHITE = (255, 255, 255)   # yellow keyword
TMAP = json.load(open(os.path.join(WD, "tmap.json")))     # pauses removed: [src0, src1, out0]
def TM(x):          # source time -> output time
    for s0, s1, o in TMAP:
        if x < s0: return o
        if x <= s1: return o + x - s0
    return TMAP[-1][2] + TMAP[-1][1] - TMAP[-1][0]
def SRC(t):        # output time -> source time
    for s0, s1, o in TMAP:
        if t < o + (s1 - s0): return s0 + max(0.0, t - o)
    return TMAP[-1][1]
END = round(TM(99.0), 2)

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
    f = spk_src(int(round(SRC(t) * 30)) + 1); h, w = f.shape[:2]
    sx, sy = W / w * z, H / h * z
    M = np.float32([[sx, 0, W * ax - ax * w * sx], [0, sy, H * ay - ay * h * sy]])
    return grade_spk(cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT))
FACE = json.load(open(os.path.join(WD, "face.json")))
def pip_src(t, size):
    i = int(round(SRC(t) * 30)) + 1; f = spk_src(i); h, w = f.shape[:2]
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

def pip(cv, t, lt, kind="circle", pos="tr", size=360):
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
def cine(img, warm=1.0, bw=0.0):
    x = np.clip(img, 0, 255) / 255.; x = np.clip((x - 0.035) / 0.965, 0, 1); x = x * 0.4 + (3 * x ** 2 - 2 * x ** 3) * 0.6
    if bw > 0: l0 = (x * np.array([0.3, 0.59, 0.11])).sum(2, keepdims=True); x = x * (1 - bw) + l0 * bw
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * (1.1 if bw == 0 else 1.0)
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.015, 0.0, 0.03]) + hl * np.array([0.05, 0.025, -0.025]) * warm
    return np.clip(x * 255, 0, 255)

def bscene(p, lt, prog):
    sl = p.get("slow", 1.0)
    tc = lt * sl + 0.22 * (1 - math.exp(-lt * 9))     # speed ramp: fast start, settles to real time (or slow motion)
    img = broll(p["id"], tc)
    CUT = 1.6; sub = int(lt / CUT); lc = lt - sub * CUT          # punch-in every 1.6 s inside the shot
    if sl < 1: sub = 0; lc = lt                                  # slow-motion shots: one smooth camera push, no punch
    z = (1.0 if sub % 2 == 0 else 1.15) * (1.08 - 0.08 * eout(lc / 0.3)) + 0.07 * ease(prog)
    sh = 0.0 if lc > 0.25 else (1 - lc / 0.25)
    dx = 10 * sh * math.sin(lt * 70); dy = 8 * sh * math.cos(lt * 55)   # landing shake
    M = cv2.getRotationMatrix2D((W * p.get("pcx", .5), H * p.get("pcy", .45)), 0, z); M[0, 2] += dx; M[1, 2] += dy
    return cine(cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT), p.get("warm", 1.0), p.get("bw", 0.0))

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

CAPS_SRC = [  # (t0, t1, [chunks]) ; *word* = yellow keyword
    (0.00, 3.81, ["શિયાળાની *ઋતુમાં*", "*મોઇશ્ચરાઇઝર* લગાવો છો,"]),
    (3.81, 6.83, ["તો પણ સ્કિન", "*ડ્રાય* અને *રફ*", "લાગે છે?"]),
    (6.83, 9.60, ["કારણ કે *શિયાળામાં*", "*ઠંડીને* કારણે"]),
    (9.60, 12.48, ["હવામાં *ભેજનું*", "પ્રમાણ *ઓછું* હોય છે"]),
    (12.48, 15.66, ["અને *ગરમી*", "વધુ પડતી હોય તો પણ"]),
    (15.66, 19.04, ["સ્કિનમાં *નેચરલ*", "*ભેજ* રહેતો નથી."]),
    (19.04, 22.51, ["તમે માત્ર ને માત્ર", "*મોઇશ્ચરાઇઝર* લગાવો છો"]),
    (22.51, 26.11, ["પરંતુ સ્કિનની *અંદર*", "*ભેજ* જળવાઈ રહે"]),
    (26.11, 29.66, ["તેનું પણ *ખાસ*", "ધ્યાન રાખવું *જરૂરી* છે."]),
    (29.66, 32.93, ["માટે જ *ફેસ વોશ*", "કર્યા પછી"]),
    (32.93, 36.25, ["તમારી સ્કિન *ભીની*", "હોય ત્યારે", "સ્કિન પર"]),
    (36.25, 39.25, ["*હાઇડ્રેટિંગ*", "*સીરમ* લગાવો"]),
    (39.25, 42.35, ["અને ત્યાર બાદ", "*મોઇશ્ચરાઇઝરનો*", "ઉપયોગ કરો"]),
    (42.35, 46.29, ["તો સ્કિનમાં *નમી*", "જળવાઈ રહે છે", "અને સ્કિન *ડ્રાય* થતી"]),
    (46.29, 50.20, ["*અટકે* છે.", "આ *ટિપ્સ* આપના"]),
    (50.20, 52.81, ["*ડ્રાય* સ્કિન અને", "*રફ* સ્કિનવાળા"]),
    (52.81, 55.90, ["*ફ્રેન્ડ્સ* સાથે", "જરૂરથી *શેર* કરજો."]),
]
CAPS_SRC = [(TM(a), TM(b), c) for a, b, c in CAPS_SRC]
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
    if t >= TM(3.81): return
    for j, (txt, col, y) in enumerate((("શિયાળામાં સ્કિન", WHITE, 1120), ("ડ્રાય થાય છે?", LIME, 1285))):
        q = eback((t - 0.15 - j * 0.18) / 0.35)
        if q <= 0: continue
        im = word_img(txt, col, 150, 0.8); fit = min(1.0, 1000 / im.shape[1])
        blit(cv, im, 540, y, fit * (0.6 + 0.4 * q), clamp((t - 0.15 - j * 0.18) / 0.08) * clamp((TM(3.81) - t) / 0.1))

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

ICONS = (TM(42.45), TM(46.25), [("🧼", (210, 235, 255), "ફેસ વોશ"), ("💧", (200, 230, 255), "સીરમ"), ("🧴", (255, 236, 200), "મોઇશ્ચરાઇઝર")])
def icons(cv, t):
    a, b, items = ICONS
    if not (a <= t < b): return
    gap = 295; x0 = 540 - gap * (len(items) - 1) / 2
    for j, (e, bg, lab) in enumerate(items):
        k = eback((t - a - j * 0.16) / 0.35)
        if k <= 0: continue
        fl = 7 * math.sin((t - a) * 2.6 + j)
        blit(cv, icon_img(e, bg, lab), x0 + j * gap, 760 + fl + 50 * (1 - min(1, k)), 1.2 * (0.45 + 0.55 * k), clamp((t - a - j * 0.16) / 0.08) * clamp((b - t) / 0.12))

# ---------- timeline ----------
SEG = [   # alternate: full-screen speaker -> B-roll + circle PiP -> speaker ...
    (0.00, 3.81, "S", dict(z=1.00, z2=1.07)),
    (3.81, 6.83, "B", dict(id=52039, bw=0.9)),
    (6.83, 9.60, "S", dict(z=1.04, z2=1.0)),
    (9.60, 12.48, "B", dict(id=4283, slow=0.8)),
    (12.48, 15.66, "S", dict(z=1.0, z2=1.06)),
    (15.66, 19.04, "B", dict(id=42916, bw=0.9)),
    (19.04, 22.51, "S", dict(z=1.06, z2=1.0)),
    (22.51, 26.11, "B", dict(id=52165, slow=0.6)),
    (26.11, 29.66, "S", dict(z=1.0, z2=1.07)),
    (29.66, 32.93, "B", dict(id=42914)),
    (32.93, 36.25, "S", dict(z=1.05, z2=1.0)),
    (36.25, 39.25, "B", dict(id=51172, slow=0.7)),
    (39.25, 42.35, "S", dict(z=1.0, z2=1.06)),
    (42.35, 46.29, "B", dict(id=52152, slow=0.7)),
    (46.29, 50.20, "S", dict(z=1.05, z2=1.0)),
    (50.20, 52.81, "B", dict(id=51170)),
    (52.81, 55.90, "S", dict(z=1.0, z2=1.08)),
]
SEG = [(TM(a), TM(b), k, p) for a, b, k, p in SEG]
_ids = [p["id"] for _, _, k, p in SEG if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("winter_dry_skin_care_gujarati_reel", [])))), "B-roll already used"  # re-edit of the same reel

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
    if t >= 2.9:                                     # flash light every 3 s, on the movie-style hit
        lf = (t + 0.0) % 3.0
        if lf < 0.24:
            q = lf / 0.24; cv = cv2.warpAffine(cv, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + 0.05 * (1 - q)), (W, H), borderMode=cv2.BORDER_REFLECT)
            cv = cv + (255 - cv) * (1 - q) ** 2 * 0.6
    g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch22"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", os.path.join(WD, "ch22", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
