"""Neon-green business-education style (reference: Aryan Bubber reel) for the dupatta/sangeet clip.
Big Anton neon keyword on top, Montserrat-900 word-highlight captions, circle icons, white dotted infographic cards,
India-only cinematic B-roll at least every 3 s.  Usage: style15.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
NEON = (175, 251, 40); WHITE = (255, 255, 255); BLACK = (10, 10, 10)
FACE = json.load(open(os.path.join(WD, "faces.json")))
END = 35.05

def clamp(x, a=0., b=1.): return max(a, min(b, x))
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eback(x):
    if x <= 0: return 0.0
    x = clamp(x); c1 = 1.9; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2

@functools.lru_cache(None)
def ANT(s): return ImageFont.truetype("/root/fonts/Anton.ttf", int(s))
@functools.lru_cache(None)
def MON(s):
    f = ImageFont.truetype("/root/fonts/Montserrat.ttf", int(s)); f.set_variation_by_axes([900]); return f

def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.003 or scale <= 0.01: return
    if abs(scale - 1) > 1e-3: rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb: return
    src = rgba[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = src[..., 3:4] / 255. * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + src[..., :3] * a

# ---------------- sources ----------------
@functools.lru_cache(maxsize=40)
def me(ts):
    i = min(max(int(round(ts * 30)) + 1, 1), NSRC)
    return cv2.imread(os.path.join(WD, "fr", f"{i:04d}.jpg"))[:, :, ::-1].astype(np.float32)
def face_at(ts):
    i = min(max(int(ts * 30), 0), NSRC - 1); return FACE["x"][i], FACE["y"][i], FACE["w"][i]
class Clip:
    def __init__(self, p):
        self.cap = cv2.VideoCapture(p); self.fps = self.cap.get(cv2.CAP_PROP_FPS) or 25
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
    if cid not in CL: CL[cid] = Clip(os.path.join(WD, "brv", f"v{cid}.mp4"))
    return CL[cid].get(tc)
def cover(im, w, h, zoom=1.0, focus=(0.5, 0.5)):
    ih, iw = im.shape[:2]; s = max(w / iw, h / ih) * zoom
    ox = w / 2 - focus[0] * iw * s; oy = h / 2 - focus[1] * ih * s
    ox = min(0, max(w - iw * s, ox)); oy = min(0, max(h - ih * s, oy))
    return cv2.warpAffine(im, np.float32([[s, 0, ox], [0, s, oy]]), (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = np.clip(1 - 0.5 * (((XX - W / 2) / W) ** 2 * 1.3 + ((YY - H * 0.45) / H) ** 2) * 2.0, 0.5, 1)[..., None]
BOT = (1 - np.clip((YY - H * 0.60) / (H * 0.40), 0, 1) ** 1.3 * 0.55)[..., None]
TOP = (1 - np.clip((H * 0.16 - YY) / (H * 0.16), 0, 1) * 0.45)[..., None]

def film(img):   # cinematic grade: S-curve, warm highlights, teal shadows, rich saturation
    x = np.clip(img, 0, 255) / 255.; x = x * 0.45 + (3 * x ** 2 - 2 * x ** 3) * 0.55
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.15
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.03, 0.01, 0.04]) + hl * np.array([0.05, 0.02, -0.03])
    return np.clip(x * 255, 0, 255)
def me_grade(img):
    x = np.clip(img, 0, 255) / 255.; x = x * 0.7 + (3 * x ** 2 - 2 * x ** 3) * 0.3
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.08
    return np.clip(x * 255 * np.array([1.02, 1.0, 0.97]), 0, 255)

# ---------------- text ----------------
@functools.lru_cache(None)
def stroke_text(text, font_kind, size, fill, stroke=10, shadow=10, strike=False):
    f = ANT(size) if font_kind == "A" else MON(size)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1))); bb = d0.textbbox((0, 0), text, font=f, stroke_width=stroke)
    w, h = bb[2] - bb[0] + 60, bb[3] - bb[1] + 60
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    org = (30 - bb[0], 30 - bb[1])
    ImageDraw.Draw(sh).text((org[0] + shadow * .5, org[1] + shadow), text, font=f, fill=(0, 0, 0, 200), stroke_width=stroke, stroke_fill=(0, 0, 0, 200))
    ImageDraw.Draw(im).text(org, text, font=f, fill=fill + (255,), stroke_width=stroke, stroke_fill=BLACK + (255,))
    out = Image.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5)), im)
    return np.array(out)

def strike_line(cv, cx, cy, w, k, th=16):
    if k <= 0: return
    x0 = int(cx - w / 2); x1 = int(x0 + w * eout(k))
    cv2.line(cv, (x0, int(cy)), (x1, int(cy)), (0, 0, 0), th + 10, cv2.LINE_AA)
    cv2.line(cv, (x0, int(cy)), (x1, int(cy)), (255, 255, 255), th, cv2.LINE_AA)

# top keywords (t0, t1, text, strike)
KW = [(0.15, 1.50, "SANGEET NIGHT", 0), (2.90, 4.30, "DUPATTA", 0), (4.30, 5.75, "PHISAL", 0),
      (5.75, 7.10, "DANCE", 0), (7.10, 8.30, "MAZA", 1), (8.30, 9.60, "DRAPING", 0),
      (11.40, 12.83, "FABRIC", 0), (12.83, 14.20, "HEAVY WORK", 0), (14.20, 15.50, "BHAARI DUPATTA", 0),
      (15.50, 16.90, "SHOULDER", 0), (16.90, 18.00, "TUCKING", 0), (18.00, 19.30, "BELT FIX", 0),
      (20.76, 22.10, "LIGHT WEIGHT", 0), (22.10, 23.50, "CHIFFON", 0), (23.50, 24.65, "AASAANI SE", 0),
      (24.65, 26.00, "PINNING", 0), (26.00, 26.85, "FABRIC", 0), (26.85, 28.20, "DANCE", 0), (28.20, 29.60, "SET RAHE", 0),
      (30.60, 32.00, "DANCE PARTNER", 0), (32.00, 35.10, "SHARE", 0)]

def topkw(cv, t):
    for a, b, txt, st in KW:
        if a <= t < b:
            k = eback((t - a) / 0.22); img = stroke_text(txt, "A", 190, NEON, 12, 12)
            if img.shape[1] > 1000: img = cv2.resize(img, (1000, int(img.shape[0] * 1000 / img.shape[1])), interpolation=cv2.INTER_AREA)
            s = (0.55 + 0.45 * k) * (1 + 0.012 * math.sin(t * 9))
            blit(cv, img, 540, 250, s, clamp((t - a) / 0.07))
            if st: strike_line(cv, 540, 262, img.shape[1] * 0.86 * s, (t - a - 0.35) / 0.25)
            return

# caption lines (src start, end, roman hinglish)
LINES = [(0.26, 5.75, "Sangeet night mein dupatta baar baar haathon se phisal raha tha"),
         (5.75, 8.20, "aur dance ka poora maza kirkira ho gaya"),
         (8.20, 12.83, "yahi wajah hai lehenge ke dupatte ki draping aur fabric ka chunaav bahut matter karta hai"),
         (12.83, 15.18, "agar heavy work wala bhaari dupatta hoga"),
         (15.18, 17.63, "toh shoulder se sahi tucking"),
         (17.63, 20.76, "ya belt ke saath use fix karein"),
         (20.76, 24.65, "ya phir light weight wala chiffon dupatta lo jo aasaani se"),
         (24.65, 26.85, "pinning bhi ho sakta hai aur fabric"),
         (26.85, 30.60, "dance karte samay sahi bhi rahe"),
         (30.60, 35.00, "apne aur apne dance partner ke saath ye reel share zaroor karo")]
HLW = {"sangeet", "night", "dupatta", "phisal", "dance", "maza", "kirkira", "draping", "fabric", "matter", "heavy", "work", "bhaari",
       "shoulder", "tucking", "belt", "fix", "light", "weight", "chiffon", "aasaani", "pinning", "sahi", "partner", "share", "zaroor", "lehenge", "dupatte"}
WORDS = []   # (t0, t1, word, chunk_id)
cid = 0
for a, b, s in LINES:
    ws = s.split(); L = sum(len(w) + 2 for w in ws); t = a
    chunk = []
    for w in ws:
        d = (b - a) * (len(w) + 2) / L; WORDS.append([t, t + d, w, None]); t += d
    # chunk into groups of <=3 words
    seg = WORDS[-len(ws):]; i = 0
    while i < len(seg):
        n = 3 if len(seg) - i != 4 else 2
        for x in seg[i:i + n]: x[3] = cid
        cid += 1; i += n
CHUNKS = {}
for w in WORDS: CHUNKS.setdefault(w[3], []).append(w)

@functools.lru_cache(maxsize=256)
def cap_img(cid, active):
    ws = CHUNKS[cid]; f = MON(90); sw = 10
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    toks = [w[2].upper() for w in ws]; widths = [d0.textlength(t, font=f) for t in toks]; sp = 24
    # wrap: max 2 lines, width <= 960
    lines = [[0]]; cur = widths[0]
    for i in range(1, len(toks)):
        if cur + sp + widths[i] > 990: lines.append([i]); cur = widths[i]
        else: lines[-1].append(i); cur += sp + widths[i]
    lh = 108; Wd = 1040; Hd = lh * len(lines) + 60
    im = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); sh = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))
    for li, ln in enumerate(lines):
        tw = sum(widths[i] for i in ln) + sp * (len(ln) - 1); x = (Wd - tw) / 2; y = 20 + li * lh
        for i in ln:
            hl = toks[i].lower().strip(",.") in HLW
            col = NEON if (hl or i == active) else WHITE
            if i > active: col = tuple(int(c * 0.92) for c in col)
            ImageDraw.Draw(sh).text((x + 4, y + 8), toks[i], font=f, fill=(0, 0, 0, 210), stroke_width=sw, stroke_fill=(0, 0, 0, 210))
            ImageDraw.Draw(im).text((x, y), toks[i], font=f, fill=col + (255,), stroke_width=sw, stroke_fill=BLACK + (255,))
            x += widths[i] + sp
    return np.array(Image.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4)), im))

def captions(cv, t, y):
    for i, w in enumerate(WORDS):
        if w[0] <= t < w[1] or (t >= w[1] and (i + 1 == len(WORDS) or t < WORDS[i + 1][0]) and t < w[1] + 0.3):
            c = w[3]; ws = CHUNKS[c]; act = ws.index(w); c0 = ws[0][0]
            k = eback((t - c0) / 0.18)
            blit(cv, cap_img(c, act), 540, y, 0.8 + 0.2 * k if k < 1 else 1.0, clamp((t - c0) / 0.05)); return

# ---------------- icons ----------------
@functools.lru_cache(None)
def icon(kind, xbadge=False):
    S = 220; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((14, 18, S - 6, S - 2), fill=(0, 0, 0, 110))
    d.ellipse((8, 8, S - 12, S - 12), fill=NEON + (255,)); d.ellipse((24, 24, S - 28, S - 28), fill=(255, 255, 255, 255))
    c = (S - 20) / 2 + 4; K = BLACK + (255,); lw = 9
    if kind == "music":
        d.line((c - 22, c + 30, c - 22, c - 34, c + 30, c - 46, c + 30, c + 18), fill=K, width=lw)
        d.ellipse((c - 48, c + 16, c - 16, c + 44), fill=K); d.ellipse((c + 4, c + 4, c + 36, c + 32), fill=K)
    elif kind == "dupatta":   # flowing cloth
        for j in range(3):
            pts = [(c - 50 + x, c - 30 + j * 26 + 12 * math.sin(x / 14)) for x in range(0, 101, 5)]
            d.line(pts, fill=K, width=lw)
    elif kind == "dance":   # stick figure dancing
        d.ellipse((c - 12, c - 58, c + 12, c - 34), fill=K); d.line((c, c - 34, c + 4, c + 8), fill=K, width=lw)
        d.line((c - 40, c - 40, c, c - 18, c + 42, c - 30), fill=K, width=lw); d.line((c + 4, c + 8, c - 26, c + 50), fill=K, width=lw); d.line((c + 4, c + 8, c + 34, c + 44), fill=K, width=lw)
    elif kind == "weight":
        d.polygon([(c - 46, c + 44), (c + 46, c + 44), (c + 30, c - 22), (c - 30, c - 22)], fill=K); d.ellipse((c - 18, c - 50, c + 18, c - 14), outline=K, width=lw)
        d.text((c, c + 14), "KG", font=ANT(40), fill=NEON + (255,), anchor="mm")
    elif kind == "shoulder":
        d.ellipse((c - 18, c - 56, c + 18, c - 20), fill=K); d.arc((c - 56, c - 14, c + 56, c + 98), 180, 360, fill=K, width=lw + 3)
        d.line((c - 30, c - 12, c + 44, c + 40), fill=NEON + (255,), width=12)
    elif kind == "belt":
        d.rounded_rectangle((c - 60, c - 14, c + 60, c + 14), 6, fill=K); d.rectangle((c - 22, c - 26, c + 22, c + 26), outline=K, width=lw)
        d.rectangle((c - 8, c - 12, c + 8, c + 12), fill=(255, 255, 255, 255))
    elif kind == "feather":
        d.chord((c - 30, c - 56, c + 30, c + 46), 0, 360, fill=None, outline=K, width=lw); d.line((c - 34, c + 58, c + 20, c - 40), fill=K, width=lw)
    elif kind == "pin":
        d.line((c - 46, c + 46, c + 20, c - 20), fill=K, width=lw); d.ellipse((c + 6, c - 50, c + 50, c - 6), fill=K)
        d.ellipse((c + 18, c - 38, c + 38, c - 18), fill=NEON + (255,))
    elif kind == "fabric":
        for j in range(4): d.line((c - 50, c - 40 + j * 26, c + 50, c - 40 + j * 26), fill=K, width=6)
        for j in range(4): d.line((c - 40 + j * 26, c - 50, c - 40 + j * 26, c + 50), fill=K, width=6)
    elif kind == "share":
        P = [(c - 40, c), (c + 34, c - 40), (c + 34, c + 40)]
        d.line((P[0], P[1]), fill=K, width=lw); d.line((P[0], P[2]), fill=K, width=lw)
        for p in P: d.ellipse((p[0] - 18, p[1] - 18, p[0] + 18, p[1] + 18), fill=K)
    elif kind == "check":
        d.line((c - 40, c, c - 10, c + 32, c + 44, c - 30), fill=K, width=16)
    if xbadge:
        d.ellipse((S - 74, 0, S - 4, 70), fill=BLACK + (255,)); d.line((S - 56, 18, S - 22, 52), fill=NEON + (255,), width=8); d.line((S - 22, 18, S - 56, 52), fill=NEON + (255,), width=8)
    return np.array(im)

ICONS = [(0.15, 1.5, "music", 0), (2.9, 4.3, "dupatta", 0), (4.3, 5.75, "dupatta", 1), (7.1, 8.3, "dance", 1), (8.3, 9.6, "dupatta", 0),
         (11.4, 12.83, "fabric", 0), (12.83, 15.5, "weight", 0), (15.5, 18.0, "shoulder", 0), (18.0, 19.3, "belt", 0),
         (20.76, 23.5, "feather", 0), (24.65, 26.0, "pin", 0), (26.85, 29.6, "dance", 0), (32.0, 35.1, "share", 0)]
def icons(cv, t, x, y):
    for a, b, k, xb in ICONS:
        if a <= t < b:
            kk = eback((t - a - 0.08) / 0.25)
            if kk > 0: blit(cv, icon(k, bool(xb)), x, y + 6 * math.sin(t * 4), 0.75 * kk, clamp(kk))
            return

# ---------------- white infographic cards ----------------
DOTS = np.full((H, W, 3), 250, np.float32)
for yy in range(20, H, 40):
    for xx in range(20, W, 40): cv2.circle(DOTS, (xx, yy), 2, (205, 205, 205), -1, cv2.LINE_AA)

@functools.lru_cache(None)
def dark_text(text, size, col=BLACK, stroke=0):
    return stroke_text(text, "A", size, col, stroke, 0)

def pill_row(text, kind, done):
    w, h = 820, 150; im = Image.new("RGBA", (w + 20, h + 20), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((10, 18, w + 10, h + 14), 34, fill=(0, 0, 0, 60))
    d.rounded_rectangle((6, 6, w + 4, h), 34, fill=(255, 255, 255, 255), outline=BLACK + (255,), width=6)
    d.rounded_rectangle((14, h - 16, w - 4, h - 6), 6, fill=NEON + (255,))
    ic = Image.fromarray(icon(kind)).resize((120, 120)); im.alpha_composite(ic, (18, 14))
    d.text((160, h / 2 + 2), text, font=ANT(70), fill=BLACK + (255,), anchor="lm")
    if done:
        d.ellipse((w - 110, h / 2 - 42, w - 26, h / 2 + 42), fill=NEON + (255,), outline=BLACK + (255,), width=5)
        d.line((w - 90, h / 2, w - 72, h / 2 + 20, w - 44, h / 2 - 18), fill=BLACK + (255,), width=10)
    return np.array(im)

def card(t, kind):
    cv = DOTS.copy()
    if kind == "flow":   # LEHENGA DUPATTA -> 1 DRAPING / 2 FABRIC
        k = eback(t / 0.25); blit(cv, dark_text("LEHENGA", 170), 540, 380, 0.6 + 0.4 * k, clamp(k))
        k2 = eback((t - 0.15) / 0.25); blit(cv, stroke_text("DUPATTA", "A", 170, NEON, 10, 8), 540, 560, 0.6 + 0.4 * k2, clamp(k2))
        kl = eout((t - 0.4) / 0.35)
        if kl > 0:
            cv2.line(cv, (540, 660), (540, int(660 + 90 * kl)), (10, 10, 10), 10, cv2.LINE_AA)
            cv2.line(cv, (290, 750), (int(540 - 250 * kl), 750), (10, 10, 10), 10, cv2.LINE_AA); cv2.line(cv, (540, 750), (int(540 + 250 * kl), 750), (10, 10, 10), 10, cv2.LINE_AA)
        for j, (txt, ic) in enumerate((("DRAPING", "dupatta"), ("FABRIC", "fabric"))):
            kb = eback((t - 0.7 - j * 0.35) / 0.3)
            if kb <= 0: continue
            x = 290 + j * 500
            if kl >= 1: cv2.line(cv, (x, 750), (x, 830), (10, 10, 10), 10, cv2.LINE_AA)
            bx = Image.new("RGBA", (400, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(bx)
            d.rounded_rectangle((14, 24, 390, 410), 40, fill=(0, 0, 0, 70)); d.rounded_rectangle((6, 6, 384, 396), 40, fill=(255, 255, 255, 255), outline=BLACK + (255,), width=8)
            bx.alpha_composite(Image.fromarray(icon(ic)).resize((200, 200)), (95, 40))
            d.text((195, 320), txt, font=ANT(84), fill=BLACK + (255,), anchor="mm")
            d.ellipse((0, 0, 76, 76), fill=BLACK + (255,)); d.text((38, 38), str(j + 1), font=ANT(48), fill=NEON + (255,), anchor="mm")
            blit(cv, np.array(bx), x, 1040, 0.6 + 0.4 * kb, clamp(kb))
        km = eback((t - 1.4) / 0.3)
        if km > 0: blit(cv, stroke_text("BAHUT MATTER KARTA HAI", "A", 96, NEON, 9, 6), 540, 1400, 0.6 + 0.4 * km, clamp(km))
    elif kind == "check":
        k = eback(t / 0.25); blit(cv, dark_text("HEAVY DUPATTA?", 150), 540, 400, 0.6 + 0.4 * k, clamp(k))
        for j, (txt, ic) in enumerate((("SHOULDER TUCKING", "shoulder"), ("BELT SE FIX", "belt"))):
            kb = eback((t - 0.3 - j * 0.35) / 0.28)
            if kb > 0: blit(cv, pill_row(txt, ic, t > 0.75 + j * 0.35), 540 + (1 - min(kb, 1)) * 300, 680 + j * 200, 1.0, clamp(kb))
        kb = eback((t - 1.0) / 0.3)
        if kb > 0: blit(cv, stroke_text("SLIP NAHI HOGA", "A", 120, NEON, 10, 6), 540, 1200, 0.6 + 0.4 * kb, clamp(kb))
    elif kind == "zero":
        k = eback(t / 0.25); blit(cv, stroke_text("ZERO", "A", 220, NEON, 12, 10), 540, 420, 0.6 + 0.4 * k, clamp(k))
        kr = eout((t - 0.15) / 0.5)
        if kr > 0:
            cv2.ellipse(cv, (540, 900), (190, 270), 0, -90, -90 + 360 * kr, (10, 10, 10), 74, cv2.LINE_AA)
            cv2.ellipse(cv, (540, 900), (190, 270), 0, -90, -90 + 360 * kr, NEON, 48, cv2.LINE_AA)
        kt = eback((t - 0.5) / 0.3)
        if kt > 0: blit(cv, dark_text("DUPATTA SLIPS", 120), 540, 1330, 0.6 + 0.4 * kt, clamp(kt))
    return cv

def share_pill(cv, lt):
    k = eback((lt - 0.4) / 0.3)
    if k <= 0: return
    im = Image.new("RGBA", (560, 200), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((14, 20, 540, 190), 85, fill=(0, 0, 0, 120)); d.rounded_rectangle((8, 8, 530, 176), 85, fill=(255, 255, 255, 255), outline=NEON + (255,), width=12)
    d.text((270, 92), "SHARE", font=ANT(110), fill=BLACK + (255,), anchor="mm")
    cx, cy = 450 + 30 * (1 - eout((lt - 0.7) / 0.4)), 120 + 30 * (1 - eout((lt - 0.7) / 0.4))
    d.polygon([(cx, cy), (cx, cy + 60), (cx + 15, cy + 46), (cx + 27, cy + 70), (cx + 37, cy + 65), (cx + 25, cy + 42), (cx + 44, cy + 42)], fill=BLACK + (255,), outline=(255, 255, 255, 255))
    press = 1 - 0.06 * math.exp(-((lt - 1.15) / 0.08) ** 2)
    blit(cv, np.array(im), 540, 600, (0.6 + 0.4 * k) * press, clamp(k))

# ---------------- timeline ----------------
SEG = [
    (0.00, 1.50, "S", dict(z=1.22, z2=1.30)),
    (1.50, 2.90, "B", dict(id=4271, inp=6.0, foc=(0.72, 0.25))),
    (2.90, 4.30, "B", dict(id=4586, inp=2.0, foc=(0.55, 0.5))),
    (4.30, 5.75, "S", dict(z=1.00, z2=1.05)),
    (5.75, 7.10, "B", dict(id=4545, inp=3.0, foc=(0.3, 0.45))),
    (7.10, 8.30, "S", dict(z=1.32, z2=1.38)),
    (8.30, 9.60, "B", dict(id=50774, inp=1.5, foc=(0.5, 0.5))),
    (9.60, 11.40, "C", dict(kind="flow")),
    (11.40, 12.83, "B", dict(id=4562, inp=1.0, foc=(0.3, 0.95))),
    (12.83, 14.20, "S", dict(z=1.05, z2=1.12)),
    (14.20, 15.50, "B", dict(id=50776, inp=2.0, foc=(0.5, 0.5))),
    (15.50, 16.90, "B", dict(id=50778, inp=2.0, foc=(0.5, 0.5))),
    (16.90, 18.00, "S", dict(z=1.30, z2=1.36)),
    (18.00, 19.30, "B", dict(id=50792, inp=3.0, foc=(0.5, 0.55))),
    (19.30, 20.76, "C", dict(kind="check")),
    (20.76, 22.10, "S", dict(z=1.00, z2=1.06)),
    (22.10, 23.50, "B", dict(id=50793, inp=3.0, foc=(0.5, 0.45))),
    (23.50, 24.65, "S", dict(z=1.28, z2=1.33)),
    (24.65, 26.00, "B", dict(id=50788, inp=2.0, foc=(0.55, 0.45))),
    (26.00, 26.85, "S", dict(z=1.12, z2=1.16)),
    (26.85, 28.20, "B", dict(id=4579, inp=4.0, foc=(0.55, 0.5))),
    (28.20, 29.60, "S", dict(z=1.34, z2=1.40)),
    (29.60, 30.60, "C", dict(kind="zero")),
    (30.60, 32.00, "B", dict(id=50784, inp=3.0, foc=(0.5, 0.4))),
    (32.00, 35.10, "S", dict(z=1.04, z2=1.16)),
]
_ids = [p["id"] for _, _, k, p in SEG if k == "B"]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll in this reel"
assert not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("lehenga_dupatta_sangeet_reel", {}).get("videos", [])))), "B-roll already used"
_bs = [a for a, _, k, _ in SEG if k == "B"]
assert max(b2 - b1 for b1, b2 in zip(_bs, _bs[1:])) <= 4.2

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]

def zoom_blur(img, amt):
    acc = img.copy()
    for j in range(1, 5): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + amt * j / 4), (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / 5

def render(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a; dur = b - a; prog = lt / dur
    if kind == "S":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.2 and i > 0: z *= 1 + 0.10 * (1 - eout(lt / 0.2))
        fx, fy, fw = face_at(t)
        cv = me_grade(cover(me(t), W, H, z, (fx, fy + 0.04))) * VIG * BOT * TOP
        s = z; ox = min(0, max(W - 1080 * s, W / 2 - fx * 1080 * s)); oy = min(0, max(H - 1920 * s, H / 2 - (fy + 0.04) * 1920 * s))
        cx, cy, r = fx * 1080 * s + ox, fy * 1920 * s + oy, fw * 1080 * s
        icons(cv, t, min(W - 130, cx + r * 0.95), cy - r * 0.55)
        topkw(cv, t); captions(cv, t, max(1360, cy + r * 1.25 + 60))
        if t >= 32.0: share_pill(cv, t - 32.0)
    elif kind == "B":
        img = broll(p["id"], p["inp"] + lt * 0.85 + 0.6 * max(0.0, 0.25 - lt))
        cv = film(cover(img, W, H, 1.06 + 0.10 * eout(prog), p["foc"])) * VIG * BOT * TOP
        # cinematic letterbox slide-in
        bh = int(70 * eout(lt / 0.3)); cv[:bh] *= 0.0; cv[H - bh:] *= 0.0
        icons(cv, t, 860, 560); topkw(cv, t); captions(cv, t, 1380)
    else:
        cv = card(lt, p["kind"])
        captions(cv, t, 1640)
    if i > 0 and lt < 0.16:
        tk = ["whip", "zoom", "flash", "whip", "zoom"][i % 5]; q = lt / 0.16
        if tk == "zoom": cv = zoom_blur(cv, 0.16 * (1 - q))
        elif tk == "whip": cv = cv2.blur(cv, (int(110 * (1 - q)) * 2 + 1, 1))
        else: cv = cv + (255 - cv) * 0.55 * (1 - q)
    if t > END - 0.35: cv = cv * clamp((END - t) / 0.35)
    return cv

_rng = np.random.default_rng(5)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 3.5) for _ in range(6)]
def frame(t):
    cv = render(t); g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", os.path.join(WD, "ch", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
