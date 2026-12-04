"""Tech-creator Meta-ad style (reference WA0029): warm orange cinematic background, bottom dark gradient,
Poppins captions (white + neon #D4ED33, small lead + big keyword), HUD: REC frame, STEP pills, circle tracker,
scan brackets, price cards, checklist, progress bar, WhatsApp CTA.  Usage: style14.py WD stills t,.. | chunk i n
"""
import sys, os, math, functools, subprocess, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
NEON = (212, 237, 51); ORANGE = (196, 84, 9); WHITE = (255, 255, 255); INK = (14, 12, 10); RED = (235, 55, 45); WAG = (37, 208, 103)
FACE = json.load(open(os.path.join(WD, "faces.json")))
REM = [(0.0, 0.50), (50.35, 50.72), (100.05, 1e9)]
CTA_LEN = 4.5
SPEECH_OUT = 100.05 - 0.50 - 0.37
END = SPEECH_OUT + CTA_LEN

def to_src(t):
    for a, b in REM:
        if b > 1e8: break
        if t + 1e-6 >= a - (0 if a > 0 else 1): t += b - a
    return t

def clamp(x, a=0., b=1.): return max(a, min(b, x))
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eback(x):
    if x <= 0: return 0.0
    x = clamp(x); c1 = 1.7; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2

@functools.lru_cache(None)
def P(size, w="ExtraBold"): return ImageFont.truetype(f"/root/fonts/Poppins-{w}.ttf", int(size))

def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.003 or scale <= 0.01: return
    if abs(scale - 1) > 1e-3: rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb: return
    src = rgba[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = src[..., 3:4] / 255. * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + src[..., :3] * a

def layer(cv, im):
    a = np.array(im).astype(np.float32); al = a[..., 3:4] / 255; cv[:] = cv * (1 - al) + a[..., :3] * al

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
BOTTOM = (1 - np.clip((YY - H * 0.52) / (H * 0.40), 0, 1) ** 1.1 * 0.88)[..., None]
VIG = np.clip(1 - 0.55 * (((XX - W / 2) / W) ** 2 * 1.2 + ((YY - H * 0.40) / H) ** 2) * 2.0, 0.45, 1)[..., None]

def warm(img):   # cinematic warm grade for B-roll so everything sits in the orange world
    x = np.clip(img, 0, 255) / 255.; x = x * 0.55 + (3 * x ** 2 - 2 * x ** 3) * 0.45
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 0.95
    x = x * np.array([1.10, 0.95, 0.78]); return np.clip(x * 255 * 0.95, 0, 255)

def me_orange(ts, zoom, fyo=0.0):
    """speaker on a warm orange cinematic backdrop (soft subject isolation around face+torso)"""
    fx, fy, fw = face_at(ts)
    img = cover(me(ts), W, H, zoom, (fx, fy + 0.10 + fyo))
    # where is the face now?
    ih, iw = 1920, 1080; s = max(W / iw, H / ih) * zoom
    ox = min(0, max(W - iw * s, W / 2 - fx * iw * s)); oy = min(0, max(H - ih * s, H / 2 - (fy + 0.10 + fyo) * ih * s))
    cx, cy, r = fx * iw * s + ox, fy * ih * s + oy, fw * iw * s
    m = np.zeros((H, W), np.float32)
    cv2.ellipse(m, (int(cx), int(cy + r * 0.05)), (int(r * 0.62), int(r * 0.82)), 0, 0, 360, 1, -1)
    cv2.ellipse(m, (int(cx), int(cy + r * 2.3)), (int(r * 1.75), int(r * 1.75)), 0, 180, 360, 1, -1)
    cv2.rectangle(m, (int(cx - r * 1.75), int(cy + r * 2.3)), (int(cx + r * 1.75), H), 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), r * 0.18)[..., None]
    lum = (img.mean(2, keepdims=True) / 255.) ** 0.85
    bg = lum * np.array([255, 118, 28], np.float32) * 1.32 + (lum ** 3) * np.array([60, 40, 10], np.float32)
    bg = bg * VIG
    person = np.clip((img - 128) * 1.06 + 132, 0, 255) * np.array([1.04, 1.0, 0.95])
    return bg * (1 - m) + person * m

# ---------------- captions ----------------
@functools.lru_cache(None)
def cap_img(small, big, neon, bsize):
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    fb = P(bsize); fs = P(bsize * 0.42, "Medium")
    bbb = d0.textbbox((0, 0), big, font=fb) if big else (0, 0, 0, 0); bbs = d0.textbbox((0, 0), small, font=fs) if small else (0, 0, 0, 0)
    Wd = max(bbb[2] - bbb[0], bbs[2] - bbs[0]) + 80; Hd = (bbb[3] - bbb[1]) + (bbs[3] - bbs[1]) + 110
    im = Image.new("RGBA", (int(Wd), int(Hd)), (0, 0, 0, 0)); sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    y = 30
    if small:
        for L in (sh, im):
            ImageDraw.Draw(L).text((Wd / 2 + (3 if L is sh else 0), y + (4 if L is sh else 0)), small, font=fs, anchor="ma",
                                   fill=(0, 0, 0, 200) if L is sh else (235, 235, 235, 255))
        y += bbs[3] - bbs[1] + 14
    if big:
        col = NEON if neon else WHITE
        if neon:   # neon glow
            g = Image.new("RGBA", im.size, (0, 0, 0, 0)); ImageDraw.Draw(g).text((Wd / 2, y), big, font=fb, anchor="ma", fill=NEON + (150,))
            im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(16)))
        ImageDraw.Draw(sh).text((Wd / 2 + 4, y + 6), big, font=fb, anchor="ma", fill=(0, 0, 0, 220))
        ImageDraw.Draw(im).text((Wd / 2, y), big, font=fb, anchor="ma", fill=col + (255,))
    out = Image.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)), im)
    arr = np.array(out)
    if arr.shape[1] > 1020: arr = cv2.resize(arr, (1020, int(arr.shape[0] * 1020 / arr.shape[1])), interpolation=cv2.INTER_AREA)
    return arr

# (src start, src end, small lead line, BIG LINE, neon?)
CAPS = [
    (0.69, 2.40, "Still paying an agency in", "2027?", 1), (2.40, 4.22, "for video editing", "₹3–5 LAKH / YEAR?", 1),
    (4.52, 6.23, "thinking of spending", "₹3–5 LAKH?", 0), (6.45, 7.40, "", "STOP!", 1),
    (7.52, 9.70, "don't make", "THIS MISTAKE", 1), (9.70, 11.92, "after consulting", "1000s OF BUSINESSMEN", 0),
    (12.25, 14.10, "business isn't", "GROWING", 1), (14.10, 16.14, "owner stuck all day with", "EDITING TEAM", 0),
    (16.45, 18.90, "and small", "OPERATIONAL WORK", 1),
    (19.27, 21.30, "you don't need a", "NEW AGENCY", 0), (21.30, 23.49, "you need your own", "SECRET ECOSYSTEM", 1),
    (23.83, 25.95, "your raw video", "PRO EDITED", 1), (25.95, 27.59, "in just", "MINUTES", 1),
    (27.87, 30.14, "set up once,", "WORKS FOR LIFETIME", 1), (30.42, 32.93, "save time +", "LAKHS EVERY YEAR", 1),
    (37.85, 39.42, "build it all", "YOURSELF", 1), (39.70, 41.58, "no need to", "DEPEND ON ANYONE", 0),
    (41.93, 43.60, "the", "TOP 1%", 1), (43.60, 45.33, "don't just make", "STRATEGIES", 0),
    (45.72, 47.33, "they build a", "STRONG ECOSYSTEM", 1), (47.66, 50.35, "that gives them", "FREEDOM", 1),
    (50.88, 53.00, "build a", "LIVE SYSTEM WITH US", 1), (53.00, 55.95, "editing ecosystem live in", "3 DAYS", 1),
    (56.28, 58.50, "full ecosystem ready in", "1 MONTH", 1),
    (65.32, 67.40, "", "3 MONTHS SUPPORT", 1), (67.40, 69.56, "full system set up on", "YOUR LAPTOP", 0),
    (74.72, 76.50, "", "1 MONTH SUPPORT", 1), (76.50, 78.25, "+ learn with", "LIVE PRACTICALS", 0),
    (78.62, 81.13, "2026 went by", "RELYING ON A TEAM", 0), (81.40, 84.36, "now in 2027, build", "YOUR OWN SYSTEM", 1),
    (95.12, 97.41, "our team will", "CHECK YOUR DETAILS", 0), (97.73, 100.05, "only serious", "QUALIFIED OWNERS", 1),
]

def captions(cv, ts, y, size=126):
    for a, b, sm, big, nn in CAPS:
        if a <= ts < b:
            k = eback((ts - a) / 0.16)
            blit(cv, cap_img(sm, big, nn, size), 540, y, 1.18 - 0.18 * min(k, 1) if k < 1 else k, clamp((ts - a) / 0.06)); return

# ---------------- HUD ----------------
def rec_frame(cv, lt, tc):
    k = eout(lt / 0.3)
    if k <= 0: return
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 90 - 40 * (1 - k), 250 - 40 * (1 - k), 990 + 40 * (1 - k), 1180 + 40 * (1 - k); L = 70
    for (x, y, dx, dy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        d.line((x, y + dy * L, x, y, x + dx * L, y), fill=(255, 255, 255, int(230 * k)), width=6)
    if int(tc * 2) % 2 == 0: d.ellipse((x0 + 26, y0 + 26, x0 + 50, y0 + 50), fill=RED + (255,))
    d.text((x0 + 62, y0 + 38), "REC", font=P(34, "Bold"), fill=(255, 255, 255, 230), anchor="lm")
    fr = int((tc % 1) * 30); d.text((x1 - 26, y0 + 38), f"00:00:{int(tc) % 60:02d}:{fr:02d}", font=P(30, "Medium"), fill=(255, 255, 255, 220), anchor="rm")
    layer(cv, im)

def pill(text, fg=WHITE, bg=(20, 18, 16), icon=None, size=40):
    f = P(size, "SemiBold"); w = int(ImageDraw.Draw(Image.new("L", (1, 1))).textlength(text, font=f)) + (110 if icon else 60)
    im = Image.new("RGBA", (w + 16, int(size * 2.1) + 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im); h = int(size * 2.1)
    d.rounded_rectangle((8, 12, w + 8, h + 12), h // 2, fill=(0, 0, 0, 90))
    d.rounded_rectangle((8, 8, w + 8, h + 8), h // 2, fill=bg + (235,), outline=(255, 255, 255, 40), width=2)
    x = 38
    if icon == "dot": d.ellipse((x, h / 2 - 6, x + 30, h / 2 + 24), fill=NEON + (255,)); d.text((x + 15, h / 2 + 9), "+", font=P(26, "Bold"), fill=INK + (255,), anchor="mm"); x += 50
    if icon == "check": d.ellipse((x, h / 2 - 6, x + 30, h / 2 + 24), outline=NEON + (255,), width=4); d.line((x + 8, h / 2 + 9, x + 13, h / 2 + 15, x + 23, h / 2 + 2), fill=NEON + (255,), width=4); x += 50
    d.text((x, h / 2 + 8), text, font=f, fill=fg + (255,), anchor="lm")
    return np.array(im)

def step_pill(cv, n, label, lt):
    k = eback(lt / 0.3)
    if k <= 0: return
    im = Image.new("RGBA", (420, 110), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((10, 10, 410, 100), 45, fill=(18, 16, 14, 240), outline=NEON + (255,), width=3)
    d.text((50, 56), "STEP", font=P(28, "Bold"), fill=NEON + (255,), anchor="lm"); d.text((140, 56), f"{n:02d}", font=P(54), fill=(255, 255, 255, 255), anchor="lm")
    for j in range(3): d.rounded_rectangle((250 + j * 48, 50, 284 + j * 48, 62), 6, fill=NEON + ((255,) if j < n else (70,)))
    blit(cv, np.array(im), 540, 190, 0.7 + 0.3 * k, clamp(k)); blit(cv, pill(label, icon="dot", size=34), 540, 300, 0.7 + 0.3 * k, clamp(k))

def circle_tracker(cv, cx, cy, r, lt, label, badge=None):
    k = eout(lt / 0.5)
    if k <= 0: return
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.arc((cx - r, cy - r, cx + r, cy + r), -90, -90 + 360 * k, fill=NEON + (255,), width=6)
    layer(cv, im)
    kk = eback((lt - 0.3) / 0.3)
    if kk > 0: blit(cv, pill(label, icon="dot", size=30), cx - r * 0.3, cy + r * 0.95, kk, clamp(kk))
    if badge and lt > 0.5:
        kb = eback((lt - 0.5) / 0.3); bi = Image.new("RGBA", (220, 220), (0, 0, 0, 0)); bd = ImageDraw.Draw(bi)
        bd.ellipse((10, 10, 210, 210), fill=NEON + (255,)); bd.text((110, 80), badge[0], font=P(26, "Bold"), fill=INK + (255,), anchor="mm"); bd.text((110, 128), badge[1], font=P(54), fill=INK + (255,), anchor="mm")
        blit(cv, np.array(bi), cx + r * 0.9, cy + r * 0.85, kb * 0.8, clamp(kb))

def scan_brackets(cv, cx, cy, r, lt, label):
    k = eout(lt / 0.35)
    if k <= 0: return
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = cx - r * (1.6 - .3 * k), cy - r * (1.5 - .3 * k), cx + r * (1.6 - .3 * k), cy + r * (1.6 - .3 * k); L = 60
    for (x, y, dx, dy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        d.line((x, y + dy * L, x, y, x + dx * L, y), fill=NEON + (255,), width=7)
    sy = y0 + (y1 - y0) * ((lt * 0.8) % 1); d.line((x0 + 10, sy, x1 - 10, sy), fill=NEON + (140,), width=4)
    layer(cv, im)
    blit(cv, pill("ANALYSING", fg=INK, bg=NEON, size=24), x0 + 110, y0 - 34, k, k)
    blit(cv, pill(label, icon="check", size=30), cx, y1 + 30, k, k)

def ui_bg(lt):
    g = np.clip(1 - (YY / H) * 0.85, 0.15, 1)[..., None]
    cv = (np.array([70, 30, 6], np.float32) * g + np.array([18, 14, 12], np.float32) * (1 - g))
    stripes = (np.sin(XX / 6.0) > 0.92).astype(np.float32)[..., None] * 8; cv = cv + stripes
    rr = 220 + 40 * math.sin(lt * 1.3); glow = np.exp(-(((XX - 540) / 700) ** 2 + ((YY - 1700) / 500) ** 2))[..., None] * np.array([200, 80, 10], np.float32) * 0.5
    for j in range(6):   # floating bokeh rings
        x = (150 + j * 170 + lt * 18 * (j % 2 * 2 - 1)) % W; y = 400 + ((j * 263 + lt * 25) % 1200)
        cv2.circle(cv, (int(x), int(y)), 18 + 6 * (j % 3), (60, 40, 25), 2, cv2.LINE_AA)
    return cv + glow

def card(cv, x0, y0, x1, y1, k, title=None):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); oy = (1 - eout(k)) * 120
    d.rounded_rectangle((x0, y0 + oy + 14, x1, y1 + oy + 14), 34, fill=(0, 0, 0, 120))
    d.rounded_rectangle((x0, y0 + oy, x1, y1 + oy), 34, fill=(26, 22, 19, int(245 * clamp(k * 2))), outline=(255, 255, 255, 30), width=2)
    for j, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]): d.ellipse((x0 + 30 + j * 30, y0 + oy + 30, x0 + 48 + j * 30, y0 + oy + 48), fill=c + (255,))
    if title: d.text((x0 + 140, y0 + oy + 40), title, font=P(30, "SemiBold"), fill=(230, 230, 230, 255), anchor="lm")
    layer(cv, im); return oy

def checklist(cv, lt, title, items, y0=520, check_t=0.35):
    oy = card(cv, 110, y0, 970, y0 + 140 + 118 * len(items), eout(lt / 0.35), title)
    for j, it in enumerate(items):
        k = eback((lt - 0.35 - j * check_t) / 0.25)
        if k <= 0: continue
        y = y0 + oy + 130 + j * 118
        im = Image.new("RGBA", (800, 100), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 0, 800, 96), 22, fill=(40, 34, 28, 255))
        d.rounded_rectangle((22, 24, 70, 72), 12, fill=NEON + (255,)); d.line((32, 48, 42, 60, 60, 36), fill=INK + (255,), width=6)
        d.text((98, 48), it, font=P(40, "SemiBold"), fill=(255, 255, 255, 255), anchor="lm")
        blit(cv, np.array(im), 540, y + 48, 0.8 + 0.2 * k, clamp(k))

def price_card(cv, lt, name, old, new, sub):
    oy = card(cv, 110, 470, 970, 1240, eout(lt / 0.35), "Pricing")
    k1 = eback((lt - 0.3) / 0.3)
    if k1 > 0: blit(cv, pill(name, fg=INK, bg=NEON, size=40), 540, 600 + oy, k1, clamp(k1))
    k2 = eout((lt - 0.7) / 0.3)
    if k2 > 0:
        im = Image.new("RGBA", (800, 160), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.text((400, 80), old, font=P(110, "Bold"), fill=(150, 140, 130, 255), anchor="mm")
        bb = d.textbbox((400, 80), old, font=P(110, "Bold"), anchor="mm"); w = (bb[2] - bb[0]) * eout((lt - 1.1) / 0.3)
        d.line((bb[0] - 10, 82, bb[0] - 10 + w + 20, 82), fill=RED + (255,), width=12)
        blit(cv, np.array(im), 540, 760 + oy, 1.0, k2)
    k3 = eback((lt - 1.5) / 0.35)
    if k3 > 0:
        im = Image.new("RGBA", (900, 220), (0, 0, 0, 0)); g = Image.new("RGBA", im.size, (0, 0, 0, 0))
        ImageDraw.Draw(g).text((450, 110), new, font=P(170), fill=NEON + (170,), anchor="mm"); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(18)))
        ImageDraw.Draw(im).text((450, 110), new, font=P(170), fill=NEON + (255,), anchor="mm")
        blit(cv, np.array(im), 540, 950 + oy, 0.6 + 0.4 * k3, clamp(k3))
    k4 = eout((lt - 2.1) / 0.3)
    if k4 > 0: blit(cv, pill(sub, icon="check", size=34), 540, 1140 + oy, 1.0, k4)

def progress(cv, lt, label, y=1180):
    k = eout(lt / 0.3)
    if k <= 0: return
    p = clamp((lt - 0.2) / 1.6)
    im = Image.new("RGBA", (860, 150), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, 860, 150), 30, fill=(20, 18, 16, 225))
    d.text((40, 42), label, font=P(32, "SemiBold"), fill=(240, 240, 240, 255), anchor="lm"); d.text((820, 42), f"{int(p * 100)}%", font=P(34), fill=NEON + (255,), anchor="rm")
    d.rounded_rectangle((40, 80, 820, 116), 18, fill=(60, 54, 48, 255)); d.rounded_rectangle((40, 80, 40 + 780 * p, 116), 18, fill=NEON + (255,))
    blit(cv, np.array(im), 540, y, 1.0, k)

def wa_pill(cv, lt, y=1560, num="88662 14723"):
    k = eback(lt / 0.35)
    if k <= 0: return
    pulse = 1 + 0.035 * math.sin(lt * 7) if lt > 0.5 else 1
    im = Image.new("RGBA", (900, 170), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((10, 18, 890, 168), 75, fill=(0, 0, 0, 120)); d.rounded_rectangle((10, 10, 890, 160), 75, fill=WAG + (255,))
    d.ellipse((40, 35, 140, 135), fill=(255, 255, 255, 255)); d.line((68, 92, 82, 106, 112, 70), fill=WAG + (255,), width=10)
    d.text((520, 85), num, font=P(84), fill=(255, 255, 255, 255), anchor="mm")
    blit(cv, np.array(im), 540, y, (0.7 + 0.3 * k) * pulse, clamp(k))

# ---------------- timeline (source seconds) ----------------
# kinds: me(zoom) / broll(id,in,foc) / montage / ui
SEG = [
    (0.50, 4.40, "me", dict(z=1.25, z2=1.45, hud="rec")),
    (4.40, 6.40, "broll", dict(id=18303, inp=1.0, foc=(0.3, 0.5))),
    (6.40, 7.45, "me", dict(z=1.65, z2=1.70)),
    (7.45, 9.65, "me", dict(z=1.20, z2=1.26, hud="circle", label="Consultant · 5 Years")),
    (9.65, 12.10, "broll", dict(id=5683, inp=2.0, foc=(0.5, 0.45))),
    (12.10, 16.30, "mont", dict(shots=[(5601, 2.0, (0.55, 0.45)), (4605, 2.0, (0.5, 0.45))])),
    (16.30, 19.10, "broll", dict(id=45922, inp=3.0, foc=(0.45, 0.45))),
    (19.10, 23.65, "me", dict(z=1.22, z2=1.34, hud="scan", label="Editing ecosystem found", step=(1, "Your own system"))),
    (23.65, 27.70, "mont", dict(shots=[(50605, 2.0, (0.5, 0.5)), (5381, 2.0, (0.5, 0.5))], prog="Auto-editing raw video")),
    (27.70, 30.30, "broll", dict(id=3650, inp=3.0, foc=(0.5, 0.5))),
    (30.30, 33.10, "broll", dict(id=46980, inp=2.0, foc=(0.5, 0.5))),
    (33.10, 37.70, "ui", dict(kind="check", title="Your Business OS", items=["Sales", "Marketing", "HR", "CEO Dashboard", "Desktop App"])),
    (37.70, 41.75, "broll", dict(id=36899, inp=3.0, foc=(0.55, 0.45))),
    (41.75, 45.50, "me", dict(z=1.30, z2=1.40, hud="circle", label="Top 1% mindset")),
    (45.50, 47.50, "broll", dict(id=21247, inp=3.0, foc=(0.5, 0.45))),
    (47.50, 50.72, "broll", dict(id=36985, inp=2.0, foc=(0.55, 0.45))),
    (50.72, 55.95, "mont", dict(shots=[(1512, 2.0, (0.4, 0.5)), (21546, 2.0, (0.5, 0.5))], step=(2, "Live in 3 days"))),
    (55.95, 58.75, "broll", dict(id=38501, inp=2.0, foc=(0.5, 0.5))),
    (58.75, 65.20, "ui", dict(kind="price", name="VIP BATCH", old="₹70,000", new="₹49,000", sub="First 5 qualified owners")),
    (65.20, 69.80, "broll", dict(id=41183, inp=2.0, foc=(0.5, 0.5))),
    (69.80, 74.60, "ui", dict(kind="price", name="PRO BATCH", old="₹30,000", new="₹20,000", sub="10 qualified businesses")),
    (74.60, 78.45, "broll", dict(id=15798, inp=2.0, foc=(0.5, 0.45))),
    (78.45, 81.30, "broll", dict(id=4701, inp=2.0, foc=(0.45, 0.4))),
    (81.30, 84.55, "me", dict(z=1.55, z2=1.62, step=(3, "Build it in 2027"))),
    (84.55, 95.00, "ui", dict(kind="check", title="WhatsApp us your details", items=["Instagram & Website", "B2B or B2C?", "Annual Revenue", "1 & 5 Year Goal", "Biggest Challenge"], check_t=1.6, wa=True)),
    (95.00, 100.05, "me", dict(z=1.22, z2=1.30, hud="rec")),
]
_ids = [p["id"] for _, _, k, p in SEG if k == "broll"] + [c for _, _, k, p in SEG if k == "mont" for c, _, _ in p["shots"]]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll in this reel"
assert not (set(_ids) & set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("meta_ad_editing_ecosystem", {}).get("videos", []))), "B-roll already used"

def seg_at(ts):
    for i, s in enumerate(SEG):
        if s[0] <= ts < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]

def zoom_blur(img, amt):
    acc = img.copy()
    for j in range(1, 5): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + amt * j / 4), (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / 5

def render_src(ts, tout):
    i, (a, b, kind, p) = seg_at(ts); lt = ts - a; dur = b - a; prog = lt / dur
    fx, fy, fw = face_at(ts)
    if kind == "me":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.25: z *= 1 + 0.12 * (1 - eout(lt / 0.25))      # punch-in
        cv = me_orange(ts, z) * BOTTOM
        s = z; ox = min(0, max(W - 1080 * s, W / 2 - fx * 1080 * s)); oy = min(0, max(H - 1920 * s, H / 2 - (fy + 0.10) * 1920 * s))
        cxf = fx * 1080 * s + ox; cy = fy * 1920 * s + oy
        r = fw * 1080 * s * 0.75
        if p.get("hud") == "rec": rec_frame(cv, lt, tout)
        if p.get("hud") == "circle": circle_tracker(cv, cxf, cy, r * 1.05, lt, p["label"], badge=None)
        if p.get("hud") == "scan": scan_brackets(cv, cxf, cy, r * 0.75, lt, p["label"])
        if p.get("step"): step_pill(cv, *p["step"], lt)
        captions(cv, ts, 1420)
    elif kind in ("broll", "mont"):
        if kind == "broll": cid, inp, foc = p["id"], p["inp"], p["foc"]; slt = lt; sd = dur; k_ = 0
        else:
            n = len(p["shots"]); k_ = min(int(prog * n), n - 1); cid, inp, foc = p["shots"][k_]; sd = dur / n; slt = lt - k_ * sd
        img = broll(cid, inp + slt + 0.5 * max(0.0, 0.3 - slt))
        cv = warm(cover(img, W, H, 1.14 - 0.10 * eout(slt / sd * 1.3), foc)) * BOTTOM * VIG
        if kind == "mont" and k_ > 0 and slt < 0.16: cv = cv2.blur(cv, (int(80 * (1 - slt / 0.16)) * 2 + 1, 1))
        if p.get("prog"): progress(cv, lt, p["prog"], 560)
        if p.get("step"): step_pill(cv, *p["step"], lt)
        captions(cv, ts, 1300)
    else:
        cv = ui_bg(lt)
        if p["kind"] == "check":
            checklist(cv, lt, p["title"], p["items"], 420 if p.get("wa") else 520, p.get("check_t", 0.35))
            if p.get("wa"):
                wa_pill(cv, lt - 1.0, 1440)
                blit(cv, cap_img("send these details on", "WHATSAPP", 1, 90), 540, 1690, 1.0, clamp((lt - 1.2) / 0.3))
            else: captions(cv, ts, 1500)
        else:
            price_card(cv, lt, p["name"], p["old"], p["new"], p["sub"])
            captions(cv, ts, 1500)
    # transitions
    if i > 0 and lt < 0.18:
        kind_t = ["zoom", "whip", "flash"][i % 3]; q = lt / 0.18
        if kind_t == "zoom": cv = zoom_blur(cv, 0.14 * (1 - q))
        elif kind_t == "whip": cv = cv2.blur(cv, (int(90 * (1 - q)) * 2 + 1, 1))
        else: cv = cv + (255 - cv) * 0.35 * (1 - q)
    return cv

def cta_frame(lt):
    cv = ui_bg(lt + 3)
    k = eback(lt / 0.3)
    blit(cv, cap_img("ready to build your", "EDITING ECOSYSTEM?", 1, 96), 540, 560, 0.8 + 0.2 * min(k, 1), clamp(k))
    blit(cv, cap_img("limited seats · qualified owners only", "", 0, 96), 540, 760, 1.0, clamp((lt - 0.5) / 0.3))
    wa_pill(cv, lt - 0.8, 1000)
    kb = eback((lt - 1.4) / 0.3)
    if kb > 0: blit(cv, pill("Send your details now", fg=INK, bg=NEON, icon=None, size=44), 540, 1220, kb, clamp(kb))
    if lt < 0.18: cv = cv2.blur(cv, (int(90 * (1 - lt / 0.18)) * 2 + 1, 1))
    if lt > CTA_LEN - 0.4: cv *= clamp((CTA_LEN - lt) / 0.4 * 0.7 + 0.3)
    return cv

_rng = np.random.default_rng(3)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 3) for _ in range(6)]
def render(t):
    cv = render_src(to_src(t), t) if t < SPEECH_OUT else cta_frame(t - SPEECH_OUT)
    g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), render(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    else:
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", os.path.join(WD, "ch", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(render(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
