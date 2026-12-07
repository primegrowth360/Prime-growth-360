"""Goga Seat Cover & Bike Accessories: helmet-stock promo reel (Gujarati). Built on the Ek Duje Ke Liye reel design.
Reference = tech-tutorial reel: top pink haze + section label, floating white UI cards (magenta accents, checks, progress bars),
word-by-word subtitles with magenta keyword pill; big Anton hooks in Neon #DFFF00 + White with heavy 3D black shadow.
Alternates full-screen speaker (shifted down, cards above the head) and full-screen B-roll + circle PiP.
Usage: style23.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json, re
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
NEON = (223, 255, 0); WHITE = (255, 255, 255); MAG = (150, 38, 112); DARK = (28, 22, 34); GREY = (120, 112, 128)

TMAP = json.load(open(os.path.join(WD, "tmap.json")))     # pauses removed: [src0, src1, out0]
def TM(x):
    for s0, s1, o in TMAP:
        if x < s0: return o
        if x <= s1: return o + x - s0
    return TMAP[-1][2] + TMAP[-1][1] - TMAP[-1][0]
def SRC(t):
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

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

# ---------- speaker: shifted down, top filled with soft white-pink haze (reference look) ----------
FACE = json.load(open(os.path.join(WD, "face.json")))
PRES = json.load(open(os.path.join(WD, "pres.json")))    # 1 = speaker visible in the raw frame
_fa = np.array(FACE); FCX = float(np.median(_fa[:, 0] + _fa[:, 2] / 2)); FCY = float(np.median(_fa[:, 1] + _fa[:, 3] * 0.5))
SHIFT = 200
@functools.lru_cache(maxsize=8)
def spk_src(i):
    return cv2.imread(os.path.join(WD, "fr", f"{min(max(i, 1), NSRC):04d}.jpg"))[:, :, ::-1].astype(np.float32)
def grade_spk(img):
    bl = cv2.GaussianBlur(img, (0, 0), 2.0); img = np.clip(img * 1.45 - bl * 0.45, 0, 255)
    x = img / 255.; x = x * 0.75 + (3 * x ** 2 - 2 * x ** 3) * 0.25
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.08
    return np.clip(x * 255 * np.array([1.03, 1.0, 0.98]), 0, 255)
HAZE_A = np.clip(1 - (YY - 40) / (SHIFT + 260), 0, 1)[..., None] ** 1.6 * 0.93
HAZE_C = np.dstack([np.full((H, W), 252.), 244 - 10 * (XX / W), np.full((H, W), 250.)]).astype(np.float32)
def speaker(t, z):
    f = spk_src(int(round(SRC(t) * 30)) + 1); h, w = f.shape[:2]
    s = W / w * z; X0 = FCX * W / w; Y0 = FCY * W / w + SHIFT
    M = np.float32([[s, 0, X0 - s * FCX], [0, s, Y0 - s * FCY]])
    img = grade_spk(cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT))
    top = cv2.GaussianBlur(img[:SHIFT + 300], (0, 0), 18); img[:SHIFT + 300] = img[:SHIFT + 300] * (1 - HAZE_A[:SHIFT + 300] * 0.5) + top * HAZE_A[:SHIFT + 300] * 0.5
    return img * (1 - HAZE_A) + HAZE_C * HAZE_A

def pip_src(t, size):
    i = int(round(SRC(t) * 30)) + 1; f = spk_src(i); h, w = f.shape[:2]
    fx, fy, fw, fh = FACE[min(max(i - 1, 0), len(FACE) - 1)]
    s = min(w - 2, h - 2, fh * 1.55); cx = min(max(fx + fw / 2, s / 2), w - s / 2); cy = min(max(fy + fh * 0.5, s / 2), h - s / 2)
    crop = f[int(cy - s / 2):int(cy - s / 2) + int(s), int(cx - s / 2):int(cx - s / 2) + int(s)]
    return grade_spk(cv2.resize(crop, (size, size), interpolation=cv2.INTER_LANCZOS4))
@functools.lru_cache(None)
def pip_masks(size):
    m = Image.new("L", (size, size), 0); ImageDraw.Draw(m).ellipse((0, 0, size - 1, size - 1), fill=255)
    inner = np.array(m).astype(np.float32) / 255
    b = 9; m2 = Image.new("L", (size + 2 * b, size + 2 * b), 0); ImageDraw.Draw(m2).ellipse((0, 0, size + 2 * b - 1, size + 2 * b - 1), fill=255)
    outer = np.array(m2).astype(np.float32) / 255; sh = np.array(m2.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    return inner, outer, sh
def pip(cv, t, lt, size=330):
    pv = PRES[min(max(int(round(SRC(t) * 30)), 0), len(PRES) - 1)]
    k = eback(lt / 0.35) * clamp((pv - 0.25) / 0.5)      # hide the circle while he is off camera
    if k <= 0.02: return
    sz = max(20, int(size * min(1.15, k))); face = pip_src(t, sz); inner, outer, sh = pip_masks(sz)
    b = 9; S = sz + 2 * b; cx = W - 55 - size / 2; cy = 70 + size / 2; x0, y0 = int(cx - S / 2), int(cy - S / 2)
    def comp(img, a, ox, oy):
        h, w = a.shape; xa, ya = max(0, ox), max(0, oy); xb, yb = min(W, ox + w), min(H, oy + h)
        aa = a[ya - oy:yb - oy, xa - ox:xb - ox, None]; src = img if np.ndim(img) == 1 else img[ya - oy:yb - oy, xa - ox:xb - ox]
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
VIG = np.clip(1 - 0.5 * (((XX - W / 2) / W) ** 2 * 1.3 + ((YY - H * 0.45) / H) ** 2) * 2.0, 0.5, 1)[..., None]
BOTD = (1 - np.clip((YY - H * 0.55) / (H * 0.45), 0, 1) * 0.45)[..., None]
def cine(img, warm=1.0, bw=0.0):
    x = np.clip(img, 0, 255) / 255.; x = np.clip((x - 0.03) / 0.97, 0, 1); x = x * 0.45 + (3 * x ** 2 - 2 * x ** 3) * 0.55
    if bw > 0: l0 = (x * np.array([0.3, 0.59, 0.11])).sum(2, keepdims=True); x = x * (1 - bw) + l0 * bw
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * (1.12 if bw == 0 else 1.0)
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.015, 0.0, 0.03]) + hl * np.array([0.05, 0.025, -0.025]) * warm
    return np.clip(x * 255, 0, 255)
def bscene(p, lt, prog):
    sl = p.get("slow", 1.0); tc = lt * sl + 0.25 * (1 - math.exp(-lt * 9))     # speed ramp
    img = broll(p["id"], tc)
    CUT = 1.2; sub = int(lt / CUT); lc = lt - sub * CUT                          # fast punch cuts inside the shot
    z = (1.0 if sub % 2 == 0 else 1.18) * (1.10 - 0.10 * eout(lc / 0.25)) + 0.06 * ease(prog)
    sh = 0.0 if lc > 0.22 else (1 - lc / 0.22); dx = 12 * sh * math.sin(lt * 70); dy = 9 * sh * math.cos(lt * 55)
    M = cv2.getRotationMatrix2D((W * .5, H * .45), 0, z); M[0, 2] += dx; M[1, 2] += dy
    return cine(cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT), p.get("warm", 1.0), p.get("bw", 0.0))

# ---------- fonts ----------
FD = "/root/fonts/"
@functools.lru_cache(None)
def F(name, s): return ImageFont.truetype(FD + name, int(s), layout_engine=ImageFont.Layout.RAQM)
@functools.lru_cache(None)
def EMO(): return ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf", 109)

# ---------- big hook typography: Anton, UPPERCASE, Neon + White, heavy black 3D extrusion ----------
@functools.lru_cache(None)
def hook_img(txt, col, size):
    f = F("Anton.ttf", size); bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), txt, font=f)
    pad = 40; ww, hh = bb[2] - bb[0] + 2 * pad, bb[3] - bb[1] + 2 * pad
    m = Image.new("L", (ww, hh), 0); ImageDraw.Draw(m).text((pad - bb[0], pad - bb[1]), txt, font=f, fill=255)
    m = np.array(m).astype(np.float32) / 255
    ol = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    ext = np.zeros_like(m)
    for k in range(1, 13):                      # 3D extrusion down-right
        sh = np.zeros_like(m); sh[k:, k // 2:] = ol[:-k, :ww - k // 2]; ext = np.maximum(ext, sh)
    drop = np.zeros_like(m); drop[18:, 8:] = ol[:-18, :-8]; drop = cv2.GaussianBlur(drop, (0, 0), 10) * 0.7
    a = np.maximum.reduce([drop, ext, ol, m])
    rgb = np.zeros(m.shape + (3,), np.float32)
    rgb += (np.array([18, 18, 18], np.float32) * (ext > 0.01)[..., None])
    rgb = rgb * (1 - m[..., None]) + np.array(col, np.float32) * m[..., None]
    if col == NEON:   # slight top-light gradient on the neon face
        g = np.linspace(1.08, 0.9, hh)[:, None, None]; rgb = np.where(m[..., None] > 0, np.clip(rgb * g, 0, 255), rgb)
    return np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)
def hook2(cv, t, a, b, l1, l2, yc, size=200, big=False):
    if not (a <= t < b): return
    for j, (txt, col) in enumerate(((l1, NEON), (l2, WHITE))):
        st = a + 0.05 + j * 0.12; q = eback((t - st) / 0.3)
        if q <= 0: continue
        im = hook_img(txt, col, size); fit = min(1.0, 1010 / im.shape[1])
        y = yc + (j - 0.5) * size * 1.02
        if big:     # dramatic zoom: slams in from 2.4x with a shake, then slow push
            zq = eout((t - st) / 0.28); sc = fit * (2.4 - 1.4 * zq + 0.05 * clamp((t - st - 0.3) / 2))
            shk = (1 - clamp((t - st - 0.28) / 0.25)) * (zq >= 1)
            blit(cv, im, 540 + 14 * shk * math.sin(t * 90), y + 10 * shk * math.cos(t * 70), sc, clamp((t - st) / 0.05) * clamp((b - t) / 0.1))
        else:
            blit(cv, im, 540, y + 30 * (1 - min(1, q)), fit * (0.7 + 0.3 * q), clamp((t - st) / 0.06) * clamp((b - t) / 0.1))

# ---------- section label (top-left, magenta tracked caps + rule) ----------
@functools.lru_cache(None)
def label_img(txt):
    f = F("Poppins-SemiBold.ttf", 30); im = Image.new("RGBA", (900, 70), (0, 0, 0, 0)); d = ImageDraw.Draw(im); x = 0
    for ch in txt: d.text((x, 6), ch, font=f, fill=MAG + (255,)); x += d.textlength(ch, font=f) + 5
    d.line((0, 56, max(x + 60, 520), 56), fill=MAG + (200,), width=3)
    return np.array(im)
def label(cv, t, a, txt):
    q = eout((t - a) / 0.35); im = label_img(txt)
    blit(cv, im, 60 + im.shape[1] / 2 - 40 * (1 - q), 80, 1.0, q)

# ---------- floating white UI cards ----------
def rr(d, box, r, **kw): d.rounded_rectangle(box, r, **kw)
def check(d, cx, cy, r=22, col=(46, 170, 90)):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col + (255,))
    d.line((cx - r * .45, cy, cx - r * .1, cy + r * .38, cx + r * .5, cy - r * .35), fill=(255, 255, 255, 255), width=6, joint="curve")
def emoji(im, e, x, y, size):
    t = Image.new("RGBA", (136, 128), (0, 0, 0, 0)); ImageDraw.Draw(t).text((4, 0), e, font=EMO(), embedded_color=True)
    t = t.crop(t.getbbox()); sc = size / max(t.size); t = t.resize((int(t.size[0] * sc), int(t.size[1] * sc)), Image.LANCZOS)
    im.alpha_composite(t, (int(x), int(y)))
def card_base(w, h):
    S = Image.new("RGBA", (w + 80, h + 90), (0, 0, 0, 0))
    sh = Image.new("RGBA", S.size, (0, 0, 0, 0)); rr(ImageDraw.Draw(sh), (40, 52, 40 + w, 52 + h), 34, fill=(40, 10, 40, 80))
    S.alpha_composite(sh.filter(ImageFilter.GaussianBlur(18)))
    c = Image.new("RGBA", S.size, (0, 0, 0, 0)); rr(ImageDraw.Draw(c), (40, 36, 40 + w, 36 + h), 34, fill=(255, 255, 255, 236), outline=(235, 222, 236, 255), width=2)
    S.alpha_composite(c); return S, 40, 36
def header(d, x, y, txt):
    f = F("Poppins-SemiBold.ttf", 27)
    for ch in txt: d.text((x, y), ch, font=f, fill=MAG + (255,)); x += d.textlength(ch, font=f) + 4

def rows_card(hdr, rows, p, w=900):
    h = 110 + 108 * len(rows); S, ox, oy = card_base(w, h); d = ImageDraw.Draw(S)
    header(d, ox + 44, oy + 34, hdr)
    for j, (e, a, b) in enumerate(rows):
        if p < 0.08 + j * 0.3: break
        y = oy + 92 + j * 108; rr(d, (ox + 36, y, ox + w - 36, y + 92), 22, fill=(248, 242, 248, 255))
        emoji(S, e, ox + 58, y + 16, 60); d = ImageDraw.Draw(S)
        d.text((ox + 140, y + 6), a, font=F("Poppins-Bold.ttf", 42), fill=DARK + (255,))
        d.text((ox + 140, y + 54), b, font=F("Poppins-Medium.ttf", 27), fill=GREY + (255,))
        if p > 0.2 + j * 0.3: check(d, ox + w - 90, y + 46)
    return np.array(S)
def card_shop(p):
    w, h = 900, 330; S, ox, oy = card_base(w, h); d = ImageDraw.Draw(S)
    header(d, ox + 44, oy + 34, "NEW STOCK  ·  NOW IN STORE")
    emoji(S, "🪖", ox + w - 150, oy + 70, 100); d = ImageDraw.Draw(S)
    d.text((ox + 44, oy + 76), "Goga Seat Cover", font=F("Poppins-Bold.ttf", 60), fill=DARK + (255,))
    d.text((ox + 44, oy + 152), "& Bike Accessories", font=F("Poppins-SemiBold.ttf", 40), fill=MAG + (255,))
    x = ox + 44
    for j, (c, col) in enumerate([("New Helmet Stock", MAG), ("Bike Accessories", (60, 60, 70))]):
        if p < 0.2 + j * 0.2: break
        f = F("Poppins-SemiBold.ttf", 31); tw = d.textlength(c, font=f)
        rr(d, (x, oy + 228, x + tw + 44, oy + 288), 30, fill=col + (255,)); d.text((x + 22, oy + 236), c, font=f, fill=(255, 255, 255, 255)); x += tw + 60
    return np.array(S)
def card_helmet(p): return rows_card("STEP 1  ·  HELMET", [("🪖", "Black Visor Helmet", "Rust proof · new stock"), ("📱", "Mobile Stand", "Heavy quality")], p)
def card_gear(p): return rows_card("STEP 2  ·  RIDER GEAR", [("😷", "Helmet Mask", "For every rider"), ("🧤", "Riding Gloves", "Must-have for riders")], p)
def card_brands(p):
    w, h = 900, 420; S, ox, oy = card_base(w, h); d = ImageDraw.Draw(S)
    header(d, ox + 44, oy + 34, "STEP 3  ·  TOP HELMET BRANDS")
    br = ["Studds", "Steelbird", "Vega", "SMK", "Axor"]
    for j, n in enumerate(br):
        if p < 0.06 + j * 0.13: break
        cx = ox + 36 + (j % 2) * 420; y = oy + 90 + (j // 2) * 104
        if j == 4: cx = ox + 36 + 210
        rr(d, (cx, y, cx + 400, y + 88), 22, fill=(248, 242, 248, 255))
        d.text((cx + 28, y + 16), n, font=F("Poppins-Bold.ttf", 44), fill=DARK + (255,))
        check(d, cx + 350, y + 44)
    return np.array(S)
def card_visit(p):
    w, h = 900, 330; S, ox, oy = card_base(w, h); d = ImageDraw.Draw(S)
    header(d, ox + 44, oy + 34, "VISIT TODAY")
    emoji(S, "📍", ox + 44, oy + 84, 70); d = ImageDraw.Draw(S)
    d.text((ox + 130, oy + 76), "Goga Seat Cover", font=F("Poppins-Bold.ttf", 58), fill=DARK + (255,))
    d.text((ox + 130, oy + 150), "& Bike Accessories", font=F("Poppins-SemiBold.ttf", 40), fill=MAG + (255,))
    if p > 0.25:
        f = F("Poppins-Bold.ttf", 34); c = "Aaje j mulakat lo"; tw = d.textlength(c, font=f)
        rr(d, (ox + 44, oy + 228, ox + 44 + tw + 110, oy + 292), 32, fill=(46, 160, 90, 255)); d.text((ox + 70, oy + 236), c, font=f, fill=(255, 255, 255, 255))
        check(d, ox + 44 + tw + 70, oy + 260, 20, (255, 255, 255)); d.line((ox + 58 + tw + 50, oy + 260, ox + 58 + tw + 57, oy + 268, ox + 58 + tw + 70, oy + 251), fill=(46, 160, 90, 255), width=5)
    return np.array(S)
def show_card(cv, t, a, b, fn, cy):
    if not (a <= t < b): return
    lt = t - a; q = eback(lt / 0.35); p = lt / (b - a)
    im = fn(min(1.0, p * 1.25)); al = clamp(lt / 0.08) * clamp((b - t) / 0.15)
    sc = 0.9 + 0.1 * min(1, q); yy = cy + 60 * (1 - min(1, q))
    bh, bw = int(im.shape[0] * sc), int(im.shape[1] * sc); x0, y0 = int(540 - bw / 2), int(yy - bh / 2)
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + bw), min(H, y0 + bh)
    if xb > xa and yb > ya:      # frosted blur behind the card
        a = cv2.resize(im[..., 3], (bw, bh))[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32)[..., None] / 255 * al
        cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + cv2.GaussianBlur(cv[ya:yb, xa:xb], (0, 0), 22) * a
    blit(cv, im, 540, yy, sc, al)

# ---------- subtitles: Gujarati word-by-word, white bold + magenta keyword pill ----------
GUJ = "NotoSansGujarati-Black.ttf"
@functools.lru_cache(None)
def sub_word(w, key, size=92, squeeze=0.86):
    f = F(GUJ, size); bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), w, font=f)
    pad = 26; ww, hh = bb[2] - bb[0] + 2 * pad, int(size * 1.7) + 2 * pad
    m = Image.new("L", (ww, hh), 0); ImageDraw.Draw(m).text((pad - bb[0], pad + int(size * 0.22)), w, font=f, fill=255)
    m = np.array(m); m = cv2.resize(m, (max(1, int(ww * squeeze)), hh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    h2, w2 = m.shape; ys, xs = np.where(m > 0.1); y0, y1 = ys.min(), ys.max()
    rgb = np.zeros((h2, w2, 3), np.float32); a = np.zeros((h2, w2), np.float32)
    if key:
        pill = Image.new("L", (w2, h2), 0); ImageDraw.Draw(pill).rounded_rectangle((6, y0 - 16, w2 - 6, y1 + 18), 20, fill=255)
        pa = np.array(pill).astype(np.float32) / 255; rgb += np.array(MAG, np.float32) * pa[..., None]; a = np.maximum(a, pa)
    else:
        sh = np.zeros_like(m); sh[6:, 3:] = m[:-6, :-3]; sh = cv2.GaussianBlur(sh, (0, 0), 6) * 0.85
        ol = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) * 0.55
        a = np.maximum(sh, ol)
    rgb = rgb * (1 - m[..., None]) + 255 * m[..., None]; a = np.maximum(a, m)
    return np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)

CAPS_SRC = [   # source times; *...* = magenta keyword
    (0.00, 3.83, ["આપણે ત્યાં *ગોગા સીટ કવર*", "અને *બાઈક એસેસરીઝમાં*", "*હેલ્મેટનો* નવો માલ"]),
    (3.83, 5.60, ["*સ્ટોક* આવી ગયો છે"]),
    (9.68, 12.77, ["નવા જાતના *હેલ્મેટ*", "પ્લસ *રસ્ટ પ્રૂફ*"]),
    (12.77, 16.65, ["જે અમારે ત્યાં", "તમને *મળી* જશે,", "*બ્લેક વાઇઝર* હેલ્મેટ"]),
    (16.65, 19.35, ["હાઈ *ક્વોલિટીમાં*", "*મોબાઈલ સ્ટેન્ડ*"]),
    (19.35, 22.10, ["*રાઈડરો* માટે", "*હેલ્મેટ માસ્ક*"]),
    (22.10, 26.02, ["*ગ્લવ્ઝ*,", "રાઈડરોને *પહેરવા* માટે", "જરૂરી *ગ્લવ્ઝ*"]),
    (26.02, 28.68, ["એ પણ આપણે ત્યાં", "*મળી* રહે છે"]),
    (28.68, 32.49, ["અમારે ત્યાં *દરેક વસ્તુ*", "મળી રહે છે,", "*હેલ્મેટ* દરેક જાતના"]),
    (32.49, 36.48, ["મળી રહે છે *જેમ કે*", "*સ્ટડ્સ* *સ્ટીલબર્ડ*", "*વેગા* *એસએમકે* *એક્સોર*"]),
    (36.48, 40.09, ["તો તમારે કોઈ પણ", "*હેલ્મેટની* એસેસરીઝ", "કે *બાઈકની* એસેસરીઝ"]),
    (40.09, 42.56, ["તો *આજે જ* મુલાકાત લો", "*ગોગા સીટ કવર*"]),
]
CAPS_SRC = [(TM(a), TM(b), c) for a, b, c in CAPS_SRC]
CAPS = []
for a, b, chunks in CAPS_SRC:
    lens = [len(c.replace("*", "")) for c in chunks]; acc = a
    for c, L in zip(chunks, lens):
        d = (b - a) * L / sum(lens)
        toks = [(m.group(1), True) if m.group(1) else (m.group(2), False) for m in re.finditer(r"\*([^*]+)\*|(\S+)", c)]
        wl = [len(x) for x, _ in toks]; tw = acc; words = []
        for (x, k), l in zip(toks, wl): words.append((x, k, tw)); tw += d * 0.85 * l / sum(wl)
        CAPS.append((acc, acc + d, words)); acc += d
def captions(cv, t, y_base):
    for a, b, words in CAPS:
        if a <= t < b:
            imgs = [sub_word(w, k) for w, k, _ in words]; gap = 6
            tot = sum(i.shape[1] for i in imgs) + gap * (len(imgs) - 1)
            if tot > 1000:
                sc = 1000 / tot; imgs = [cv2.resize(i, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA) for i in imgs]; tot = sum(i.shape[1] for i in imgs) + gap * (len(imgs) - 1)
            x = W / 2 - tot / 2
            for (w, k, tw), im in zip(words, imgs):
                q = eback((t - tw) / 0.2)
                if q > 0: blit(cv, im, x + im.shape[1] / 2, y_base - 16 * (1 - min(1, q)), 0.6 + 0.4 * q, clamp((t - tw) / 0.05) * clamp((b - t + 0.02) / 0.05))
                x += im.shape[1] + gap
            return

# ---------- timeline (source times) ----------
SEG = [
    (0.00, 3.83, "S", dict(z=1.00, z2=1.06, label="NEW STOCK", card=card_shop, hook=("NEW HELMET", "STOCK"))),
    (3.83, 7.04, "B", dict(id=40883, slow=0.8, nopip=True, hook=("NEW", "ARRIVALS"))),
    (7.04, 9.68, "S", dict(z=1.05, z2=1.0, label="BRAND NEW", hook=("BRAND NEW", "HELMETS"), big=True)),
    (9.68, 12.77, "R", dict(z=1.0, z2=1.08, label="REAL PRODUCT  ·  RUST PROOF", hook=("RUST", "PROOF"))),
    (12.77, 16.65, "S", dict(z=1.0, z2=1.06, label="STEP 1/3  ·  HELMET", card=card_helmet)),
    (16.65, 19.35, "R", dict(z=1.04, z2=1.0, label="REAL PRODUCT  ·  MOBILE STAND", hook=("MOBILE", "STAND"))),
    (19.35, 22.10, "S", dict(z=1.06, z2=1.0, label="STEP 2/3  ·  RIDER GEAR", card=card_gear)),
    (22.10, 26.02, "B", dict(id=1, hook=("RIDER", "GLOVES"))),
    (26.02, 28.68, "S", dict(z=1.0, z2=1.06, label="ALL IN ONE", hook=("EVERYTHING", "AVAILABLE"), big=True)),
    (28.68, 32.49, "B", dict(id=39912, hook=("ALL TYPES", "OF HELMETS"))),
    (32.49, 36.48, "S", dict(z=1.05, z2=1.0, label="STEP 3/3  ·  TOP BRANDS", card=card_brands)),
    (36.48, 40.09, "B", dict(id=43114, hook=("BIKE", "ACCESSORIES"))),
    (40.09, 42.56, "S", dict(z=1.0, z2=1.06, label="VISIT TODAY", card=card_visit, hook=("AAJE J", "MULAKAT LO"))),
]
SEG = [(TM(a), TM(b), k, p) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for _, _, k, p in SEG if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(map(int, _LOG["used_mixkit_video_ids"])) - set(_LOG["by_reel"].get("goga_helmet_bike_accessories_reel", [])))), "B-roll already used"

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]

def render(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a; prog = lt / (b - a)
    if kind == "R":            # his own product close-ups, full screen, hook centred
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.25: z *= 1 + 0.08 * (1 - eout(lt / 0.25))
        cv = speaker(t, z); label(cv, t, a, p["label"])
        hook2(cv, t, a, b, *p["hook"], yc=1180, size=200)
        captions(cv, t, 1700)
    elif kind == "S":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.25 and i > 0: z *= 1 + 0.08 * (1 - eout(lt / 0.25))          # punch-in on return to speaker
        if int(lt / 1.4) % 2 == 1: z *= 1.07                                     # jump-cut zoom
        cv = speaker(t, z)
        label(cv, t, a, p["label"])
        if "card" in p: show_card(cv, t, a, b, p["card"], 300)
        if "hook" in p:
            fi = min(max(int(round(SRC(t) * 30)), 0), len(FACE) - 1); fx, fy, fw, fh = FACE[fi]
            s_ = W / 478 * z; fb = FCY * W / 478 + SHIFT + s_ * (fy + fh - FCY)
            hook2(cv, t, a, b, *p["hook"], yc=clamp(fb + 230, 1270, 1450), size=(185 if p.get("big") else 165), big=p.get("big", False))
        captions(cv, t, 1765)
    else:
        cv = bscene(p, lt, prog) * VIG * BOTD
        if not p.get("nopip"): pip(cv, t, lt)
        if "hook" in p: hook2(cv, t, a, b, *p["hook"], yc=1080, size=205)
        captions(cv, t, 1560)
    return cv

def zoom_blur(img, amt):
    acc = img.copy()
    for j in range(1, 6): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + amt * j / 5), (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / 6
def whip(img, amt):
    k = max(1, int(amt)); ker = np.zeros((1, k), np.float32); ker[0] = 1 / k
    return cv2.filter2D(img, -1, ker, borderType=cv2.BORDER_REFLECT)
def light_leak(cv, q, seed):
    r = np.random.default_rng(seed); cx = W * (-0.3 + 1.6 * q); cy = H * (0.2 + 0.6 * r.random())
    g = np.exp(-(((XX - cx) / (W * 0.55)) ** 2 + ((YY - cy) / (H * 0.45)) ** 2))[..., None]
    col = np.array([255, 150, 60], np.float32) if seed % 2 else np.array([255, 90, 160], np.float32)
    return cv + (255 - cv) * g * math.sin(math.pi * q) * 0.85 * (col / 255)
TRANS = 0.22; STY = ["flash", "whip", "zoom", "leak"]
def transition(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a
    if i == 0 or lt >= TRANS: return None
    q = ease(lt / TRANS); style = STY[i % 4]; B = render(t)
    if style == "flash": return B + (255 - B) * (1 - q) ** 2 * 0.85
    if style == "zoom": return zoom_blur(B, 0.22 * (1 - q)) + (255 - B) * 0.25 * (1 - q)
    if style == "whip": return np.roll(whip(B, 140 * (1 - q) + 1), int(W * 0.5 * (1 - q)), axis=1)
    return light_leak(zoom_blur(B, 0.08 * (1 - q)), lt / TRANS * 0.6 + 0.2, i)

_rng = np.random.default_rng(4)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 2.2) for _ in range(6)]
def frame(t):
    cv = transition(t)
    if cv is None: cv = render(t)
    if t >= 2.9:                                     # flash light every 3 s, on the beat hit
        lf = t % 3.0
        if lf < 0.2:
            q = lf / 0.2; cv = cv2.warpAffine(cv, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + 0.05 * (1 - q)), (W, H), borderMode=cv2.BORDER_REFLECT)
            cv = cv + (255 - cv) * (1 - q) ** 2 * 0.55
    g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch24"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", os.path.join(WD, "ch24", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
