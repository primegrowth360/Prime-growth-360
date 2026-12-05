"""Newborn hearing-screening reel: 9:16 talking head + reference text style (neon/white Poppins ExtraBold,
app-style icons above head) + HD baby B-roll + 3D ear/cochlea/brain medical animation.
Usage: style18.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import ear3d as E

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
NEON = (226, 255, 58); WHITE = (255, 255, 255)
END = 52.20

def clamp(x, a=0., b=1.): return max(a, min(b, x))
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eback(x):
    if x <= 0: return 0.0
    x = clamp(x); c1 = 2.0; c3 = c1 + 1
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
def speaker(t, z):
    f = spk_src(int(round(t * 30)) + 1); h, w = f.shape[:2]
    s = W / w * z; px, py = 0.47 * w, 0.40 * h            # zoom anchored between face and chest
    M = np.float32([[s, 0, W * 0.47 - px * s], [0, s * (H / h) / (W / w), H * 0.40 - py * s * (H / h) / (W / w)]])
    img = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    bl = cv2.GaussianBlur(img, (0, 0), 2.2); img = np.clip(img * 1.55 - bl * 0.55, 0, 255)
    x = img / 255.; x = x * 0.7 + (3 * x ** 2 - 2 * x ** 3) * 0.3
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.05
    return np.clip(x * 255 * np.array([1.02, 1.0, 0.98]), 0, 255)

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
def cine(img, warm=1.0):
    x = np.clip(img, 0, 255) / 255.; x = x * 0.55 + (3 * x ** 2 - 2 * x ** 3) * 0.45
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.08
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.015, 0.0, 0.03]) + hl * np.array([0.04, 0.02, -0.02]) * warm
    return np.clip(x * 255, 0, 255)

# ---------- reference text style: neon line + white line, Poppins ExtraBold, soft drop shadow ----------
@functools.lru_cache(None)
def POP(s): return ImageFont.truetype("/root/fonts/Poppins-ExtraBold.ttf", int(s))
@functools.lru_cache(None)
def line_img(txt, col, size):
    f = POP(size); d0 = ImageDraw.Draw(Image.new("L", (1, 1))); bb = d0.textbbox((0, 0), txt, font=f)
    w, h = bb[2] - bb[0] + 80, bb[3] - bb[1] + 80
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((40 - bb[0] + 4, 40 - bb[1] + 9), txt, font=f, fill=(0, 0, 0, 200))
    ImageDraw.Draw(im).text((40 - bb[0], 40 - bb[1]), txt, font=f, fill=col + (255,))
    sh = sh.filter(ImageFilter.GaussianBlur(9))
    a = np.array(Image.alpha_composite(sh, im))
    if a.shape[1] > 1040: a = cv2.resize(a, (1040, int(a.shape[0] * 1040 / a.shape[1])), interpolation=cv2.INTER_AREA)
    return a

def fit(txt, base=150):
    f = POP(base); w = ImageDraw.Draw(Image.new("L", (1, 1))).textlength(txt, font=f)
    return int(base * min(1.0, 960 / max(w, 1)))

TITLES = [  # (t0, t1, neon line, white line, y_top)   y per shot so text never sits on a face
    (0.15, 3.60, "DO YOU", "KNOW?", 1090),
    (3.60, 6.20, "VACCINES", "ALL DONE", 95),
    (6.20, 10.18, "ONE MORE", "IMPORTANT TEST", 1090),
    (10.18, 13.83, "BABY IS BORN", "SO MUCH JOY", 1420),
    (13.83, 17.28, "HEARING", "SCREENING", 1420),
    (17.28, 21.20, "ONLY A FEW", "MINUTES", 1420),
    (21.20, 23.94, "WHOLE", "FUTURE", 110),
    (23.94, 27.65, "IS YOUR BABY", "HEARING?", 1430),
    (30.25, 32.90, "HEARS", "EVERYTHING?", 1400),
    (32.90, 36.57, "FIRST", "CHECKUP", 95),
    (36.57, 40.46, "EAR TO BRAIN", "SIGNAL", 95),
    (40.46, 43.06, "HEARING TEST", "BEST WAY", 1090),
    (43.06, 46.49, "NEWBORN?", "GET TESTED", 1450),
    (46.49, 49.13, "SAVE THE", "REPORT FILE", 1090),
    (49.13, 52.20, "FUTURE", "PLANNING", 1430),
]
def titles(cv, t):
    for a, b, l1, l2, y in TITLES:
        if a <= t < b:
            i1 = line_img(l1, NEON, fit(l1, 150)); i2 = line_img(l2, WHITE, fit(l2, 150))
            out = clamp((b - t) / 0.12)
            k1 = eback((t - a) / 0.28); k2 = eback((t - a - 0.12) / 0.28)
            h1 = i1.shape[0] - 80; y1 = y + h1 / 2 + 40
            blit(cv, i1, 540, y1, 0.6 + 0.4 * k1, clamp((t - a) / 0.07) * out)
            blit(cv, i2, 540, y1 + h1 * 0.5 + (i2.shape[0] - 80) * 0.5 + 6 + 40 * (1 - min(1, k2)), 0.8 + 0.2 * k2, clamp((t - a - 0.12) / 0.07) * out)
            return

# ---------- app-style icons above the head (reference) ----------
@functools.lru_cache(None)
def EMO():
    return ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf", 109)
@functools.lru_cache(None)
def icon_img(emo, bg, badge=None, size=190):
    S = 4 * size // 4 + 60
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((34, 42, 30 + size, 38 + size), 46, fill=(0, 0, 0, 150))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(10)))
    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0)); m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), 44, fill=255)
    g = np.zeros((size, size, 4), np.uint8); top = np.array(bg, np.float32); bot = top * 0.82
    for yy in range(size): g[yy, :, :3] = (top + (bot - top) * yy / size).astype(np.uint8)
    g[..., 3] = np.array(m); tile = Image.fromarray(g)
    e = Image.new("RGBA", (136, 128), (0, 0, 0, 0)); ImageDraw.Draw(e).text((4, 0), emo, font=EMO(), embedded_color=True)
    e = e.crop(e.getbbox()) if e.getbbox() else e; sc = size * 0.6 / max(e.size); e = e.resize((max(1, int(e.size[0] * sc)), max(1, int(e.size[1] * sc))), Image.LANCZOS)
    tile.alpha_composite(e, ((size - e.size[0]) // 2, (size - e.size[1]) // 2))
    hl = Image.new("RGBA", (size, size), (0, 0, 0, 0)); ImageDraw.Draw(hl).rounded_rectangle((0, 0, size - 1, size - 1), 44, outline=(255, 255, 255, 90), width=3)
    tile = Image.alpha_composite(tile, hl)
    im.alpha_composite(tile, (30, 30))
    if badge:
        bc, bt = badge; d = ImageDraw.Draw(im); r = 34; cx, cy = 30 + size - 6, 36
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=bc + (255,), outline=(255, 255, 255, 255), width=4)
        d.text((cx, cy + 2), bt, font=POP(40), fill=(255, 255, 255, 255), anchor="mm")
    return np.array(im)

ICONS = [  # (t0, t1, [(emoji, bg, badge)])
    (0.25, 3.60, [("👶", (250, 214, 225), None), ("💉", (245, 245, 250), None), ("👂", (240, 160, 110), None)]),
    (6.40, 10.18, [("💉", (245, 245, 250), ((40, 190, 90), "✓")), ("👂", (240, 160, 110), ((235, 60, 60), "?"))]),
    (40.60, 43.06, [("👶", (250, 214, 225), None), ("👂", (240, 160, 110), None), ("✅", (230, 250, 235), None)]),
    (46.60, 49.13, [("📁", (255, 224, 140), None), ("📄", (245, 245, 250), None), ("💾", (150, 190, 255), None)]),
]
def icons(cv, t):
    for a, b, items in ICONS:
        if a <= t < b:
            n = len(items); gap = 270 if n == 3 else 300; x0 = 540 - gap * (n - 1) / 2
            out = clamp((b - t) / 0.15)
            for j, (e, bg, bd) in enumerate(items):
                k = eback((t - a - j * 0.12) / 0.35)
                if k <= 0: continue
                img = icon_img(e, bg, bd); fl = 8 * math.sin((t - a) * 2.4 + j)
                blit(cv, img, x0 + j * gap, 315 + fl + 60 * (1 - min(1, k)), 0.4 + 0.6 * k, clamp((t - a - j * 0.12) / 0.08) * out)
            return

# ---------- HUD helpers ----------
def rgba_layer(cv, im):
    a = np.array(im).astype(np.float32); al = a[..., 3:4] / 255; cv[:] = cv * (1 - al) + a[..., :3] * al

def ear_hud(cv, lt, ex, ey, label="HEARING SCAN", col=(120, 255, 235)):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); k = eout(lt / 0.35)
    # incoming sound arcs (from the right) converging on the ear
    for j in range(4):
        ph = (lt * 0.9 + j / 4) % 1; r = int(420 * (1 - ph) + 70); a = int(200 * math.sin(math.pi * ph) * k)
        d.arc((ex - r, ey - r, ex + r, ey + r), -50, 50, fill=col + (a,), width=7)
    # reticle
    R = int(150 + 40 * (1 - k)); L = 44
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        x, y = ex + sx * R, ey + sy * R
        d.line((x, y - sy * L, x, y, x - sx * L, y), fill=col + (int(240 * k),), width=6)
    pr = 0.5 + 0.5 * math.sin(lt * 6); d.ellipse((ex - 26 - 10 * pr, ey - 26 - 10 * pr, ex + 26 + 10 * pr, ey + 26 + 10 * pr), outline=col + (int(200 * k),), width=4)
    # label chip
    d.rounded_rectangle((ex - R, ey - R - 74, ex - R + 360, ey - R - 18), 26, fill=(0, 30, 40, int(170 * k)))
    if int(lt * 3) % 2 == 0: d.ellipse((ex - R + 18, ey - R - 56, ex - R + 38, ey - R - 36), fill=col + (255,))
    d.text((ex - R + 50, ey - R - 46), label, font=POP(30), fill=col + (int(255 * k),), anchor="lm")
    # live waveform strip
    pts = [(ex + R + 30 + i * 4, ey + 220 + 40 * math.sin(i * 0.35 + lt * 12) * math.exp(-((i - 30) / 18) ** 2) * k) for i in range(60)]
    if ex + R + 270 < W: d.line(pts, fill=col + (int(220 * k),), width=4)
    rgba_layer(cv, im)

def timer_ring(cv, lt, cx, cy, dur):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); k = eback(lt / 0.4); R = int(150 * min(1, k))
    if R < 5: return
    d.ellipse((cx - R - 18, cy - R - 18, cx + R + 18, cy + R + 18), fill=(10, 20, 30, 170))
    d.arc((cx - R, cy - R, cx + R, cy + R), 0, 360, fill=(255, 255, 255, 60), width=16)
    d.arc((cx - R, cy - R, cx + R, cy + R), -90, -90 + 360 * clamp(lt / (dur - 0.3)), fill=NEON + (255,), width=16)
    rgba_layer(cv, im)
    blit(cv, icon_img("⏱", (255, 255, 255), None, 150)[30:-30, 30:-30] if False else _emoji("⏱", 140), cx, cy, min(1, k))

@functools.lru_cache(None)
def _emoji(e, size):
    im = Image.new("RGBA", (136, 128), (0, 0, 0, 0)); ImageDraw.Draw(im).text((4, 0), e, font=EMO(), embedded_color=True)
    im = im.crop(im.getbbox()); sc = size / max(im.size)
    return np.array(im.resize((int(im.size[0] * sc), int(im.size[1] * sc)), Image.LANCZOS))

def check_badge(cv, lt, cx, cy, size=170):
    k = eback(lt / 0.35)
    if k <= 0: return
    im = Image.new("RGBA", (size + 40, size + 40), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((20, 20, 20 + size, 20 + size), fill=(40, 200, 100, 255), outline=(255, 255, 255, 255), width=8)
    d.line((20 + size * .27, 20 + size * .52, 20 + size * .44, 20 + size * .68, 20 + size * .74, 20 + size * .34), fill=(255, 255, 255, 255), width=int(size * .11), joint="curve")
    g = im.filter(ImageFilter.GaussianBlur(14)); out = Image.alpha_composite(g, im)
    blit(cv, np.array(out), cx, cy, 0.3 + 0.7 * k, clamp(k))

# ---------- scenes ----------
def push(img, prog, z0=1.0, z1=1.08, cx=0.5, cy=0.5):
    z = z0 + (z1 - z0) * ease(prog)
    return cv2.warpAffine(img, cv2.getRotationMatrix2D((W * cx, H * cy), 0, z), (W, H), borderMode=cv2.BORDER_REFLECT)

def plain(p, lt, prog):
    img = broll(p["id"], lt * p.get("spd", 1.0))
    return cine(push(img, prog, 1.0, p.get("z1", 1.08), p.get("pcx", .5), p.get("pcy", .5)), p.get("warm", 1.0))

def holo_vaccine(p, lt, prog):
    cv = np.zeros((H, W, 3), np.float32) + np.array([4, 10, 22], np.float32)
    cv += np.exp(-(((XX - 540) / 700) ** 2 + ((YY - 1060) / 700) ** 2))[..., None] * np.array([10, 60, 120], np.float32)
    for gx in range(0, W, 60): cv[:, gx:gx + 1] += 9
    for gy in range(0, H, 60): cv[gy:gy + 1] += 9
    img = broll(p["id"], lt); h, w = img.shape[:2]
    cw = int(h * 0.75); x0 = int(w * 0.5 - cw / 2); src = img[:, x0:x0 + cw]
    src = cv2.resize(src, (900, 1200), interpolation=cv2.INTER_CUBIC); bl = cv2.GaussianBlur(src, (0, 0), 1.6); src = np.clip(src * 1.5 - bl * .5, 0, 255)
    th = math.radians(-24 + 32 * ease(prog)); F = 2400; sw, shh = 900, 1200; pts = []
    for (u, v) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x = u * sw / 2 * math.cos(th); z = u * sw / 2 * math.sin(th); y = v * shh / 2
        sc = F / (F + z); pts.append((540 + x * sc, 1080 + y * sc))
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [sw, 0], [sw, shh], [0, shh]]), np.float32(pts))
    warped = cv2.warpPerspective(src, M, (W, H)); a = cv2.warpPerspective(np.ones((shh, sw), np.float32), M, (W, H))[..., None]
    cv = cv + cv2.GaussianBlur(a, (0, 0), 30)[..., None] * np.array([40, 160, 255], np.float32) * 0.9
    cv = cv * (1 - a) + warped * a
    edge = cv2.morphologyEx(a[..., 0].copy(), cv2.MORPH_GRADIENT, np.ones((5, 5), np.uint8))[..., None]
    cv = cv + edge * np.array([120, 220, 255], np.float32)
    refl = cv2.flip(cv[620:1680], 0)[:300] * np.linspace(.25, 0, 300)[:, None, None]
    cv[1680:1920] = np.maximum(cv[1680:1920], refl[:240])
    sy = int(480 + 1200 * ((lt * 0.7) % 1)); cv[max(0, sy - 3):sy + 3] += np.array([60, 180, 255], np.float32) * a[max(0, sy - 3):sy + 3] * .6
    cv = E.bloom(np.clip(cv, 0, 255), 180, 20, 0.5)
    check_badge(cv, lt - 0.9, 860, 560)
    return cv

def split_scene(p, lt, prog):
    cv = np.zeros((H, W, 3), np.float32)
    top = broll(p["top"], lt); bot = broll(p["bot"], lt)
    def fitp(img, z):
        h, w = img.shape[:2]; s = max(W / w, 960 / h) * z
        return cv2.warpAffine(img, np.float32([[s, 0, W / 2 - w * s / 2], [0, s, 480 - h * s / 2]]), (W, 960), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    A = cine(fitp(top, 1.0 + 0.06 * prog)); B = cine(fitp(bot, 1.08 - 0.06 * prog))
    ka = eout(lt / 0.35); kb = eout((lt - 0.12) / 0.35)
    sx = int(W * (1 - ka))
    if sx < W: cv[:960, :W - sx] = A[:, sx:]
    sx = int(W * (1 - kb)); cv[960:, sx:] = B[:, :W - sx] if sx < W else cv[960:, sx:]
    cv[952:968] = 255
    # labels on the seam
    for txt, col, x, d in (("CRIES", (255, 255, 255), 250, 0.25), ("LAUGHS", NEON, 830, 0.55), ("OR", NEON, 540, 0.4)):
        k = eback((lt - d) / 0.3)
        if k > 0:
            im = line_img(txt, col, 120 if txt != "OR" else 90)
            if txt != "OR":
                pill = Image.new("RGBA", (im.shape[1], im.shape[0]), (0, 0, 0, 0)); ImageDraw.Draw(pill).rounded_rectangle((20, 30, im.shape[1] - 20, im.shape[0] - 24), 40, fill=(0, 0, 0, 170))
                im = np.array(Image.alpha_composite(pill, Image.fromarray(im)))
            blit(cv, im, x, 960, 0.5 + 0.5 * k, clamp(k))
    return cv

def ear_closeup(p, lt, prog):
    """49967: real baby ear close-up -> sound waves + x-ray glimpse of the glowing cochlea, then push into the ear"""
    img = broll(p["id"], lt); ex, ey = 510 - 90 * ease(lt / 2.7), 510 - 60 * ease(lt / 2.7)
    z = 1.0 + 0.05 * prog + 0.9 * ease((prog - 0.82) / 0.18)
    fr = cine(cv2.warpAffine(img, cv2.getRotationMatrix2D((ex, ey), 0, z), (W, H), borderMode=cv2.BORDER_REFLECT))
    # x-ray glimpse: the 3D inner ear rendered small, glowing through the skin just inside the ear
    lay = np.zeros((H, W, 3), np.float32)
    E.render(lay, lt, -0.4 + 0.3 * prog, 0.3, (-0.6, -0.4, 0, 7.0), 520 * z, ex + 170 * z, ey + 60 * z, clamp((lt - 0.6) / 1.6), sound=0, alpha_canal=0.0)
    m = np.clip(lay.max(2, keepdims=True) / 60, 0, 1) * 0.75 * clamp((lt - 0.3) / 0.6)
    fr = fr * (1 - m * 0.55) + lay * m + cv2.GaussianBlur(lay, (0, 0), 18) * 0.6 * m
    ear_hud(fr, lt, int(ex), int(ey), "SOUND SIGNAL")
    return E.bloom(fr, 200, 18, 0.4)

def anatomy(p, lt, prog):
    cv = E.background(W, H, lt + p["t0"])
    if p["shot"] == 1:      # inner ear close-up, orbiting camera, sound enters, cochlea lights base -> apex
        yaw = -0.8 + 1.1 * ease(prog); pitch = 0.42 - 0.1 * prog
        E.render(cv, lt, yaw, pitch, (-0.9 + 0.5 * prog, -0.4, 0, 7.6 - 1.2 * ease(prog)), 1500, 540, 1080,
                 clamp((lt - 1.0) / 1.9), sound=1.0, drum_amp=1.0 if lt > 0.5 else 0.0, nerve_pulses=clamp((lt - 2.6) / 1.0) * 1.0)
        labels = [("EAR CANAL", np.array([-4.5, 0.6, 0.0]), 0.4), ("EAR DRUM", np.array([-1.85, -0.7, 0.0]), 0.8), ("COCHLEA", np.array([0.4, -2.3, 0.6]), 1.4)]
        cam = (-0.9 + 0.5 * prog, -0.4, 0, 7.6 - 1.2 * ease(prog)); f = 1500; yaw_ = yaw; pitch_ = pitch; cyc = 1080
    else:                   # pull back: nerve impulses race to the brain, auditory area lights up
        q = ease(prog * 1.2)
        cam = (3.4 + 3.6 * q, 1.6 + 2.6 * q, 0, 15 + 11 * q); yaw_ = 0.2 - 0.15 * q; pitch_ = 0.2; f = 1350; cyc = 1120
        E.render(cv, lt, yaw_, pitch_, cam, f, 540, cyc, 1.0, brain_on=clamp((lt - 1.4) / 1.8), show_brain=True,
                 nerve_pulses=(lt * 0.75) % 1.4)
        labels = [("NERVE", np.array([3.4, 0.6, -1.0]), 0.6), ("BRAIN", np.array([9.6, 10.0, -0.3]), 1.6)]
    cv = E.bloom(cv, 165, 22, 0.55)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for txt, P, t0 in labels:
        k = eout((lt - t0) / 0.35)
        if k <= 0: continue
        x, y, _, _ = E.project(P[None].astype(np.float32), yaw_, pitch_, cam, f, 540, cyc); x, y = float(x[0]), float(y[0])
        tx = x + (140 if x < 700 else -140); ty = y - 120
        d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(255, 255, 255, int(255 * k)))
        d.line((x, y, x + (tx - x) * k, y + (ty - y) * k), fill=(255, 255, 255, int(220 * k)), width=4)
        if k > 0.6:
            tw = POP(38).getlength(txt); x0 = tx if tx > x else tx - tw - 40; x0 = min(max(x0, 24), W - tw - 64)
            d.rounded_rectangle((x0, ty - 32, x0 + tw + 40, ty + 32), 30, fill=(0, 0, 0, 160), outline=NEON + (230,), width=3)
            d.text((x0 + 20, ty + 2), txt, font=POP(38), fill=(255, 255, 255, 255), anchor="lm")
    rgba_layer(cv, im)
    if p["shot"] == 2: check_badge(cv, lt - 3.0, 860, 1560, 150)
    return cv

# ---------- timeline ----------
SEG = [
    (0.00, 3.60, "S", dict(z=1.00, z2=1.06)),
    (3.60, 6.20, "V", dict(id=20834)),
    (6.20, 10.18, "S", dict(z=1.04, z2=1.12)),
    (10.18, 13.83, "P", dict(id=49970, z1=1.10, pcy=.35)),
    (13.83, 17.28, "EH", dict(id=4222)),
    (17.28, 21.20, "TM", dict(id=4226)),
    (21.20, 23.94, "P", dict(id=48264, z1=1.12)),
    (23.94, 27.65, "P", dict(id=49974, z1=1.10, pcy=.4)),
    (27.65, 30.25, "SP", dict(top=22081, bot=49957)),
    (30.25, 32.90, "EC", dict(id=49967)),
    (32.90, 36.57, "A", dict(shot=1, t0=0)),
    (36.57, 40.46, "A", dict(shot=2, t0=3.7)),
    (40.46, 43.06, "S", dict(z=1.06, z2=1.00)),
    (43.06, 46.49, "P", dict(id=49940, z1=1.10, pcy=.4)),
    (46.49, 49.13, "S", dict(z=1.00, z2=1.07)),
    (49.13, 52.20, "P", dict(id=4549, z1=1.10, pcy=.35)),
]
_ids = [v for _, _, k, p in SEG for kk, v in p.items() if kk in ("id", "top", "bot")]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & set(_LOG["used_mixkit_video_ids"])), "B-roll already used"

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]

def render(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a; dur = b - a; prog = lt / dur
    if kind == "S":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.2 and i > 0: z *= 1 + 0.06 * (1 - eout(lt / 0.2))
        cv = speaker(t, z) * VIG
    elif kind == "V": cv = holo_vaccine(p, lt, prog)
    elif kind == "EH":
        cv = cine(push(broll(p["id"], lt), prog, 1.0, 1.08, 0.26, 0.34)) * VIG
        ex, ey = 280 + 20 * ease(lt / 3.4), 670 - 20 * ease(lt / 3.4)
        z = 1.0 + 0.08 * ease(prog); ex = W * .26 + (ex - W * .26) * z; ey = H * .34 + (ey - H * .34) * z
        ear_hud(cv, lt, int(ex), int(ey), "HEARING SCAN")
    elif kind == "TM":
        cv = plain(dict(p, z1=1.08, pcx=.4, pcy=.25), lt, prog) * VIG; timer_ring(cv, lt - 0.3, 820, 960, dur - 0.3)
    elif kind == "SP": cv = split_scene(p, lt, prog)
    elif kind == "EC": cv = ear_closeup(p, lt, prog) * VIG
    elif kind == "A": cv = anatomy(p, lt, prog) * VIG
    else: cv = plain(p, lt, prog) * VIG
    titles(cv, t); icons(cv, t)
    if t > END - 0.35: cv = cv * clamp((END - t) / 0.35)
    return cv

def zoom_blur(img, amt):
    acc = img.copy()
    for j in range(1, 5): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H * 0.45), 0, 1 + amt * j / 4), (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / 5
def _quad(img, pts):
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [W, H], [0, H]]), np.float32(pts))
    return cv2.warpPerspective(img, M, (W, H)), cv2.warpPerspective(np.ones((H, W), np.float32), M, (W, H))[..., None]
def _face(phi, d):
    F = 2.2 * W; pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x = d * math.sin(phi) + u * W / 2 * math.cos(phi); z = d - d * math.cos(phi) + u * W / 2 * math.sin(phi); y = v * H / 2
        sc = F / (F + z); pts.append((W / 2 + x * sc, H / 2 + y * sc))
    return pts
TRANS = 0.28
STY = {1: "cube", 2: "zoom", 3: "tilt", 4: "cube", 5: "zoom", 6: "tilt", 7: "cube", 8: "flash", 9: "cube", 10: "flash", 11: "zoom",
       12: "tilt", 13: "cube", 14: "zoom", 15: "tilt"}
def transition(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a
    if i == 0 or lt >= TRANS: return None
    q = ease(lt / TRANS); style = STY.get(i, "zoom")
    B = render(t)
    if style == "zoom": return zoom_blur(B, 0.16 * (1 - q)) + (255 - B) * 0.3 * (1 - q)
    if style == "flash": return B + (255 - B) * (1 - q) ** 2 * 0.9
    A = render(a - 1 / 30.)
    bg = np.zeros((H, W, 3), np.float32) + 8
    if style == "cube":
        sgn = 1 if i % 2 else -1; th = q * math.pi / 2 * sgn; d = W / 2
        fa, aa = _quad(A, _face(-th, d)); fb, ab = _quad(B, _face(sgn * math.pi / 2 - th, d))
        out = bg * (1 - aa) + fa * aa * (0.45 + 0.55 * math.cos(th)); return out * (1 - ab) + fb * ab * (0.45 + 0.55 * abs(math.sin(th)))
    F = 2.2 * W; ang = (1 - q) * math.radians(55); pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        y = v * H / 2 * math.cos(ang); z = -v * H / 2 * math.sin(ang) + 300 * (1 - q); x = u * W / 2
        sc = F / (F + z); pts.append((W / 2 + x * sc, H / 2 + y * sc))
    fb, ab = _quad(B, pts)
    return A * (1 - q) * 0.6 * (1 - ab) + fb * ab

_rng = np.random.default_rng(4)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 3.0) for _ in range(6)]
def frame(t):
    cv = transition(t)
    if cv is None: cv = render(t)
    g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "stills":
        os.makedirs(os.path.join(WD, "st"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch18"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", os.path.join(WD, "ch18", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
