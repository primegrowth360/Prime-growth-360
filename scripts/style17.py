"""Doctor weight-loss reel: 9:16 reframe of landscape raw + AI-style anatomical B-roll
(see-through torso with 3D glowing organs, CG organ close-ups, 3D medical animations).
Usage: style16.py WD stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import organs as O

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "fr")))
YEL = (240, 255, 40); WHITE = (255, 255, 255); RED = (255, 50, 40)
END = 35.50
FACE_X = 0.5236

def clamp(x, a=0., b=1.): return max(a, min(b, x))
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eback(x):
    if x <= 0: return 0.0
    x = clamp(x); c1 = 1.7; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2

def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.003 or scale <= 0.01: return
    if abs(scale - 1) > 1e-3: rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb: return
    src = rgba[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = src[..., 3:4] / 255. * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + src[..., :3] * a

# ---------- sources ----------
@functools.lru_cache(maxsize=16)
def doc_src(i):
    return cv2.imread(os.path.join(WD, "fr", f"{min(max(i, 1), NSRC):04d}.jpg"))[:, :, ::-1].astype(np.float32)
def doctor(t, z):
    f = doc_src(int(round(t * 30)) + 1); h, w = f.shape[:2]
    ch = h / z; cw = ch * 9 / 16; cx = FACE_X * w; cy = h * (0.5 - (1 - 1 / z) * 0.5) + (0.257 * h - h * 0.5) * (1 - 1 / z) * 1.6
    cy = min(max(cy, ch / 2), h - ch / 2) if z > 1 else h / 2
    x0 = cx - cw / 2; y0 = cy - ch / 2
    M = np.float32([[W / cw, 0, -x0 * W / cw], [0, H / ch, -y0 * H / ch]])
    img = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    bl = cv2.GaussianBlur(img, (0, 0), 2.0); img = np.clip(img * 1.6 - bl * 0.6, 0, 255)   # sharpen upscale
    x = img / 255.; x = x * 0.75 + (3 * x ** 2 - 2 * x ** 3) * 0.25
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.06
    return np.clip(x * 255 * np.array([1.03, 1.0, 0.96]), 0, 255)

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
    if cid not in CL:
        hp = os.path.join(WD, "hdc", f"v{cid}.mp4")
        CL[cid] = Clip(hp if os.path.exists(hp) else os.path.join(WD, "brv", f"v{cid}.mp4"))
    return CL[cid].get(tc)
def crop916(img, cx, zoom=1.0, cy=0.5):
    h, w = img.shape[:2]; s = max(W / w, H / h) * zoom
    ox = W / 2 - cx * w * s; oy = H / 2 - cy * h * s
    ox = min(0, max(W - w * s, ox)); oy = min(0, max(H - h * s, oy))
    return cv2.warpAffine(img, np.float32([[s, 0, ox], [0, s, oy]]), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = np.clip(1 - 0.55 * (((XX - W / 2) / W) ** 2 * 1.3 + ((YY - H * 0.45) / H) ** 2) * 2.0, 0.45, 1)[..., None]
TOPD = (1 - np.clip((H * 0.30 - YY) / (H * 0.30), 0, 1) * 0.55)[..., None]

def cine(img, warm=1.0):
    x = np.clip(img, 0, 255) / 255.; x = x * 0.45 + (3 * x ** 2 - 2 * x ** 3) * 0.55
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.1
    sh = np.clip(1 - lum * 1.8, 0, 1); hl = np.clip(lum * 1.6 - 0.6, 0, 1)
    x = x + sh * np.array([-0.02, 0.0, 0.035]) + hl * np.array([0.05, 0.025, -0.03]) * warm
    return np.clip(x * 255, 0, 255)

# ---------- titles (reference: bold yellow word + white serif italic word) ----------
@functools.lru_cache(None)
def MON(s):
    f = ImageFont.truetype("/root/fonts/Montserrat.ttf", int(s)); f.set_variation_by_axes([900]); return f
@functools.lru_cache(None)
def SER(s): return ImageFont.truetype("/root/fonts/PlayfairItalic.ttf", int(s))
@functools.lru_cache(None)
def title_img(top, bot, col=YEL, tsize=165, bsize=128):
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    ft, fb = MON(tsize), SER(bsize)
    bt = d0.textbbox((0, 0), top, font=ft) if top else (0, 0, 0, 0); bb = d0.textbbox((0, 0), bot, font=fb) if bot else (0, 0, 0, 0)
    Wd = int(max(bt[2] - bt[0], bb[2] - bb[0]) + 120); Hd = int((bt[3] - bt[1]) + (bb[3] - bb[1]) + 140)
    im = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); g = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); sh = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))
    y = 40; Hd += 30; im = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); g = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); sh = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))
    dark = tuple(int(c * .32) for c in col)
    if top:
        ImageDraw.Draw(g).text((Wd / 2, y), top, font=ft, anchor="mt", fill=col + (190,))
        ImageDraw.Draw(sh).text((Wd / 2 + 10, y + 22), top, font=ft, anchor="mt", fill=(0, 0, 0, 235))
        dI = ImageDraw.Draw(im)
        for k in range(14, 0, -1):   # 3D extrusion depth
            f = k / 14; c = tuple(int(dark[j] * (1 - f * .5)) for j in range(3))
            dI.text((Wd / 2 + k * 0.9, y + k * 1.3), top, font=ft, anchor="mt", fill=c + (255,))
        dI.text((Wd / 2, y), top, font=ft, anchor="mt", fill=col + (255,), stroke_width=2, stroke_fill=tuple(min(255, int(c * 1.0 + 40)) for c in col) + (255,))
        # top-light sheen
        sheen = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); ImageDraw.Draw(sheen).text((Wd / 2, y), top, font=ft, anchor="mt", fill=(255, 255, 255, 255))
        grad = np.zeros((Hd, Wd), np.uint8); hh = bt[3] - bt[1]; yy0 = int(y + hh * 0.05)
        grad[yy0:int(y + hh * 0.45)] = np.linspace(110, 0, max(1, int(y + hh * 0.45) - yy0))[:, None].astype(np.uint8)
        sa = np.array(sheen); sa[..., 3] = (sa[..., 3].astype(np.float32) * grad / 255).astype(np.uint8); im = Image.alpha_composite(im, Image.fromarray(sa))
        y += (bt[3] - bt[1]) + 34
    if bot:
        ImageDraw.Draw(sh).text((Wd / 2 + 6, y + 12), bot, font=fb, anchor="mt", fill=(0, 0, 0, 235))
        dI = ImageDraw.Draw(im)
        for k in range(6, 0, -1): dI.text((Wd / 2 + k * .8, y + k * 1.1), bot, font=fb, anchor="mt", fill=(40, 40, 46, 255))
        dI.text((Wd / 2, y), bot, font=fb, anchor="mt", fill=WHITE + (255,))
    out = Image.alpha_composite(Image.alpha_composite(g.filter(ImageFilter.GaussianBlur(22)), sh.filter(ImageFilter.GaussianBlur(7))), im)
    arr = np.array(out)
    if arr.shape[1] > 1040: arr = cv2.resize(arr, (1040, int(arr.shape[0] * 1040 / arr.shape[1])), interpolation=cv2.INTER_AREA)
    return arr

TITLES = [  # (t0, t1, top, bottom, colour, y_top)  y chosen per shot so text never covers a face
    (0.20, 2.20, "5 COMPONENTS", "in your body", YEL, 1400), (2.20, 4.60, "WEIGHT", "maintain", YEL, 150),
    (4.60, 6.60, "5 COMPONENTS", "body scan", YEL, 1460), (6.60, 8.30, "BALANCE", "is the key", YEL, 1400),
    (8.30, 10.22, "FITNESS", "needs balance", YEL, 120), (10.22, 12.20, "WEIGHT", "increasing", YEL, 170),
    (12.20, 14.12, "FAT", "build-up", YEL, 170), (14.12, 15.50, "LOSE", "weight?", YEL, 1400),
    (15.50, 17.31, "WEIGHT LOSS", "journey", YEL, 170), (17.31, 19.95, "THIS VIDEO", "is for you", YEL, 1420),
    (19.95, 21.60, "EXTREME", "diet", RED, 170), (21.60, 23.30, "EXTREME", "exercise", RED, 120),
    (23.30, 24.90, "RESULT?", "", YEL, 1450), (24.90, 26.73, "IMBALANCE", "inside the body", RED, 170),
    (26.73, 29.89, "5 COMPONENTS", "imbalanced", RED, 1480), (29.89, 32.20, "WRONG", "weight loss", RED, 1380),
]
def titles(cv, t):
    for a, b, top, bot, col, y in TITLES:
        if a <= t < b:
            k = eback((t - a) / 0.25); img = title_img(top, bot, col)
            al = clamp((t - a) / 0.08) * clamp((b - t) / 0.08)
            blit(cv, img, 540, y + img.shape[0] / 2 + 30 * (1 - min(k, 1)), (0.75 + 0.25 * k) * (1 + 0.02 * (t - a)), al); return

# ---------- HUD ----------
def scan_hud(cv, lt, label="SCANNING BODY", col=(120, 255, 230)):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); k = eout(lt / 0.3)
    x0, y0, x1, y1 = 70, 760 - 40 * (1 - k), 1010, 1840 + 40 * (1 - k); L = 70
    for (x, y, dx, dy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        d.line((x, y + dy * L, x, y, x + dx * L, y), fill=col + (int(220 * k),), width=6)
    if int(lt * 3) % 2 == 0: d.ellipse((x0 + 20, y0 + 22, x0 + 40, y0 + 42), fill=col + (255,))
    d.text((x0 + 54, y0 + 32), label, font=MON(30), fill=col + (230,), anchor="lm")
    d.text((x1 - 20, y0 + 32), f"{min(100, int(lt * 55))}%", font=MON(30), fill=col + (230,), anchor="rm")
    a = np.array(im).astype(np.float32); al = a[..., 3:4] / 255; cv[:] = cv * (1 - al) + a[..., :3] * al

def warn_badge(cv, lt, y=1700, text="WARNING"):
    k = eback((lt - 0.2) / 0.3)
    if k <= 0: return
    im = Image.new("RGBA", (560, 150), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((8, 8, 552, 142), 70, fill=(200, 20, 20, 235), outline=(255, 200, 200, 255), width=4)
    d.polygon([(70, 110), (110, 38), (150, 110)], fill=(255, 255, 255, 255)); d.text((110, 92), "!", font=MON(52), fill=(200, 20, 20, 255), anchor="mm")
    d.text((345, 76), text, font=MON(58), fill=(255, 255, 255, 255), anchor="mm")
    blink = 0.75 + 0.25 * math.sin(lt * 10)
    blit(cv, np.array(im), 540, y, (0.7 + 0.3 * k), clamp(k) * blink)

# ---------- scenes ----------
def lerp_kf(kf, t):
    ts = [k[0] for k in kf]
    if t <= ts[0]: return kf[0][1:]
    if t >= ts[-1]: return kf[-1][1:]
    for (a, *pa), (b, *pb) in zip(kf, kf[1:]):
        if a <= t <= b:
            q = ease((t - a) / (b - a)); return tuple(x + (y - x) * q for x, y in zip(pa, pb))

def parallax(fr, m, prog, dirx=1.0):
    """2.5D camera: person (mask) pushes in faster than the background -> real depth"""
    if m is None: return fr
    sm = cv2.resize(fr, (270, 480)); mm = (cv2.resize(m, (270, 480)) > 0.25).astype(np.uint8)
    mm = cv2.dilate(mm, np.ones((9, 9), np.uint8))
    bg = cv2.inpaint(np.clip(sm, 0, 255).astype(np.uint8), mm * 255, 5, cv2.INPAINT_TELEA).astype(np.float32)
    bg = cv2.GaussianBlur(cv2.resize(bg, (W, H)), (0, 0), 1.5)
    bg = bg * (1 - m[..., None]) + fr * m[..., None] * 0 + bg * m[..., None] * 1   # filled plate
    bg = np.where(m[..., None] > 0.25, bg, fr)
    zb = 1.0 + 0.025 * prog; zf = 1.0 + 0.11 * ease(prog); dx = 22 * dirx * ease(prog)
    Mb = cv2.getRotationMatrix2D((W / 2, H * 0.5), 0, zb); Mb[0, 2] -= dx * 0.4
    Mf = cv2.getRotationMatrix2D((W / 2, H * 0.55), 0, zf); Mf[0, 2] += dx
    B = cv2.warpAffine(bg, Mb, (W, H), borderMode=cv2.BORDER_REFLECT)
    F = cv2.warpAffine(fr, Mf, (W, H), borderMode=cv2.BORDER_REFLECT); A = cv2.warpAffine(m, Mf, (W, H))[..., None]
    return B * (1 - A) + F * A

def torso_scene(p, lt, prog):
    tc = p["inp"] + lt
    img = broll(p["id"], tc); fr = crop916(img, p["cx"], 1.0)
    cx, top, wd = lerp_kf(p["kf"], tc)
    bw = wd * W; box = (cx * W - bw / 2, top * H, cx * W + bw / 2, top * H + bw * p.get("ar", 1.3))
    bm = O.body_mask(fr.astype(np.uint8), (W, H)) if p.get("mask", True) else None
    fr = cine(fr)
    O.composite_xray(fr, box, lt, organs=p.get("organs", ("lung", "heart", "liver", "stomach", "intestine")), body_alpha=bm,
                     reveal=clamp((lt - 0.15) / 0.9) if p.get("scan") else 1.0, pulse_red=p.get("red", 0.0), fatty=p.get("fat", 0), res=900,
                     vis=clamp(lt / 0.25))
    fr = O.bloom(fr, 190, 20, 0.45)
    if bm is not None: return parallax(fr, bm, prog, p.get("dir", 1.0))
    z = 1.0 + 0.06 * ease(prog)
    return cv2.warpAffine(fr, cv2.getRotationMatrix2D((W / 2, H * 0.55), 0, z), (W, H), borderMode=cv2.BORDER_REFLECT)

def organ_closeup(kind, lt, prog):
    """full-frame CG organ close-up on dark anatomical background (fatty liver / stressed stomach)"""
    cv = np.zeros((H, W, 3), np.float32) + np.array([14, 6, 6], np.float32)
    glow = np.exp(-(((XX - 540) / 650) ** 2 + ((YY - 1000) / 800) ** 2))[..., None] * np.array([70, 20, 12], np.float32); cv += glow
    z = 1.0 + 0.18 * ease(prog)
    if kind == "liver":
        bw = 1400 * z; bh = bw * 1.3; x0 = 560 - .39 * bw; y0 = 1080 - .555 * bh
        bg = cv.copy(); O.composite_xray(bg, (x0, y0, x0 + bw, y0 + bh), lt, window=False, res=900)
        cv = cv * 0.4 + cv2.GaussianBlur(bg, (0, 0), 14) * 0.6
        O.composite_xray(cv, (x0, y0, x0 + bw, y0 + bh), lt, organs=("liver",), window=False, res=1100, fatty=min(0.6, 0.15 + prog * 0.6))
    else:
        bw = 2300 * z; bh = bw * 1.3; x0 = 540 - .69 * bw; y0 = 1080 - .57 * bh
        bg = cv.copy(); O.composite_xray(bg, (x0, y0, x0 + bw, y0 + bh), lt, window=False, res=900)
        cv = cv * 0.4 + cv2.GaussianBlur(bg, (0, 0), 14) * 0.6
        O.composite_xray(cv, (x0, y0, x0 + bw, y0 + bh), lt, organs=("stomach",), window=False, res=1100, pulse_red=0.8)
    # floating particles
    r = np.random.default_rng(9)
    for j in range(40):
        px = (r.random() * W + lt * 20 * (r.random() - .5)) % W; py = (r.random() * H - lt * 40 * r.random()) % H
        cv2.circle(cv, (int(px), int(py)), int(1 + r.random() * 3), (255, 190, 120), -1, cv2.LINE_AA)
    return O.bloom(cv, 170, 24, 0.55)

def holo_panel(p, lt, prog):
    """3D hologram panel: 3D anatomy clip on a perspective-tilted glowing screen over a tech background"""
    cv = np.zeros((H, W, 3), np.float32) + np.array([4, 10, 22], np.float32)
    cv += np.exp(-(((XX - 540) / 700) ** 2 + ((YY - 1050) / 700) ** 2))[..., None] * np.array([10, 60, 120], np.float32)
    for gx in range(0, W, 60): cv[:, gx:gx + 1] += 10
    for gy in range(0, H, 60): cv[gy:gy + 1] += 10
    img = broll(p["id"], p["inp"] + lt); h, w = img.shape[:2]
    pw, ph = 600, 800; x0 = int(w * p.get("cx", .42) - pw / 2); y0 = (h - ph) // 2 if h >= ph else 0
    src = img[max(0, y0):max(0, y0) + min(ph, h), max(0, x0):max(0, x0) + pw]
    src = cv2.resize(src, (900, 1200), interpolation=cv2.INTER_CUBIC); bl = cv2.GaussianBlur(src, (0, 0), 1.6); src = np.clip(src * 1.5 - bl * .5, 0, 255)
    th = math.radians(-22 + 30 * ease(prog)); F = 2400; sw, shh = 900, 1200
    pts = []
    for (u, v) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x = u * sw / 2 * math.cos(th); z = u * sw / 2 * math.sin(th); y = v * shh / 2
        sc = F / (F + z); pts.append((540 + x * sc, 1060 + y * sc))
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [sw, 0], [sw, shh], [0, shh]]), np.float32(pts))
    warped = cv2.warpPerspective(src, M, (W, H)); a = cv2.warpPerspective(np.ones((shh, sw), np.float32), M, (W, H))[..., None]
    glow = cv2.GaussianBlur(a, (0, 0), 30)[..., None] * np.array([40, 160, 255], np.float32) * 0.9
    cv = cv + glow; cv = cv * (1 - a) + warped * a
    edge = cv2.morphologyEx(a[..., 0].copy(), cv2.MORPH_GRADIENT, np.ones((5, 5), np.uint8))[..., None]
    cv = cv + edge * np.array([120, 220, 255], np.float32)
    # reflection
    refl = cv2.flip(cv[600:1660], 0)[:300] * np.linspace(.25, 0, 300)[:, None, None]
    cv[1660:1920] = np.maximum(cv[1660:1920], refl[:260])
    sy = int(1060 - 600 + 1200 * ((lt * 0.7) % 1)); cv[max(0, sy - 3):sy + 3] += np.array([60, 180, 255], np.float32) * a[max(0, sy - 3):sy + 3] * .6
    r = np.random.default_rng(2)
    for j in range(60):
        px = (r.random() * W + lt * 30 * (r.random() - .5)) % W; py = (r.random() * H - lt * 60 * r.random()) % H
        cv2.circle(cv, (int(px), int(py)), int(1 + r.random() * 3), (120, 210, 255), -1, cv2.LINE_AA)
    return O.bloom(np.clip(cv, 0, 255), 180, 20, 0.5)

def plain(p, lt, prog):
    img = broll(p["id"], p["inp"] + lt * p.get("spd", 1.0))
    if p.get("pmask"):
        fr = cine(crop916(img, p.get("cx", 0.5), p.get("z", 1.0), p.get("cy", 0.5)), p.get("warm", 1.0))
        fr = parallax(fr, O.body_mask(fr.astype(np.uint8), (W, H)), prog, p.get("dir", 1.0))
    else:
        fr = cine(crop916(img, p.get("cx", 0.5), p.get("z", 1.05) + 0.08 * eout(prog), p.get("cy", 0.5)), p.get("warm", 1.0))
    if p.get("redtint"): fr = fr * (1 - p["redtint"]) + fr.mean(2, keepdims=True) * np.array([1.6, .35, .3]) * p["redtint"]
    return np.clip(fr, 0, 255)

# ---------- timeline ----------
SEG = [
    (0.00, 2.20, "D", dict(z=1.00, z2=1.08)),
    (2.20, 4.60, "H", dict(id=17107, inp=1.0, cx=0.42)),
    (4.60, 6.60, "T", dict(id=52099, inp=0.5, cx=0.5, scan=True, kf=[(0.5, .52, .47, .70), (1.5, .50, .46, .70), (2.5, .51, .42, .70)])),
    (6.60, 8.30, "D", dict(z=1.30, z2=1.36)),
    (8.30, 10.22, "T", dict(id=52082, inp=0.5, cx=0.5, organs=("lung", "heart"), dir=-1, kf=[(0.5, .48, .62, .74), (1.4, .50, .57, .74), (2.3, .44, .58, .62)])),
    (10.22, 12.20, "P", dict(id=372, inp=3.5, cx=0.5, z=1.0)),
    (12.20, 14.12, "L", dict(kind="liver")),
    (14.12, 15.50, "D", dict(z=1.12, z2=1.18)),
    (15.50, 17.31, "P", dict(id=722, inp=0.5, cx=0.5, z=1.0, pmask=True)),
    (17.31, 19.95, "D", dict(z=1.40, z2=1.50)),
    (19.95, 21.60, "L", dict(kind="stomach")),
    (21.60, 23.30, "T", dict(id=52087, inp=0.5, cx=0.5, organs=("lung", "heart"), red=0.7, kf=[(0.5, .45, .57, .80), (1.35, .46, .57, .80), (2.2, .45, .60, .75)])),
    (23.30, 24.90, "D", dict(z=1.05, z2=1.10)),
    (24.90, 26.73, "P", dict(id=48186, inp=1.6, cx=0.5, z=1.0, redtint=0.0)),
    (26.73, 29.89, "T", dict(id=25596, inp=1.2, cx=0.5, organs=("liver", "stomach", "intestine"), red=0.6, dir=-1,
                              kf=[(1.2, .48, .29, .70), (1.9, .52, .29, .68), (2.6, .52, .25, .66), (4.3, .52, .25, .66)], warnbadge=True)),
    (29.89, 32.20, "P", dict(id=723, inp=0.5, cx=0.5, z=1.0, redtint=0.25, warn=True, pmask=True)),
    (32.20, 35.50, "D", dict(z=1.15, z2=1.30)),
]
_ids = [p["id"] for _, _, k, p in SEG if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("doctor_weight_loss_5_components_reel", {}).get("videos", []) + [52099, 52082, 722, 52087, 723, 17107]))), "B-roll already used"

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
    if kind == "D":
        z = p["z"] + (p["z2"] - p["z"]) * ease(prog)
        if lt < 0.2 and i > 0: z *= 1 + 0.08 * (1 - eout(lt / 0.2))
        cv = doctor(t, z) * VIG * TOPD
    elif kind == "T":
        cv = torso_scene(p, lt, prog) * VIG * TOPD
        if p.get("scan"): scan_hud(cv, lt)
        if p.get("warnbadge"): warn_badge(cv, lt, 1835, "IMBALANCE")
    elif kind == "L":
        cv = organ_closeup(p["kind"], lt, prog) * VIG
    elif kind == "H":
        cv = holo_panel(p, lt, prog)
    else:
        cv = plain(p, lt, prog) * VIG * TOPD
        if p.get("warn"): warn_badge(cv, lt, 1800, "WRONG WAY")

    titles(cv, t)
    if t > END - 0.3: cv = cv * clamp((END - t) / 0.3)
    return cv

def _quad(img, pts):
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [W, H], [0, H]]), np.float32(pts))
    return cv2.warpPerspective(img, M, (W, H)), cv2.warpPerspective(np.ones((H, W), np.float32), M, (W, H))[..., None]
def _face(phi, d, sgn=1):
    F = 2.2 * W; pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x = d * math.sin(phi) + u * W / 2 * math.cos(phi); z = d - d * math.cos(phi) + u * W / 2 * math.sin(phi); y = v * H / 2
        sc = F / (F + z); pts.append((W / 2 + x * sc, H / 2 + y * sc))
    return pts
TRANS = 0.30
def transition(t):
    i, (a, b, kind, p) = seg_at(t); lt = t - a
    if i == 0 or lt >= TRANS: return None
    q = ease(lt / TRANS); style = ["cube", "tilt", "cube", "zoom"][i % 4]
    B = render(t)
    if style == "zoom": return zoom_blur(B, 0.16 * (1 - q)) + (255 - B) * 0.35 * (1 - q)
    A = render(a - 1 / 30.)
    bg = np.zeros((H, W, 3), np.float32) + 8
    if style == "cube":
        sgn = 1 if i % 8 < 4 else -1; th = q * math.pi / 2 * sgn; d = W / 2
        fa, aa = _quad(A, _face(-th, d)); fb, ab = _quad(B, _face(sgn * math.pi / 2 - th, d))
        sha = 0.45 + 0.55 * math.cos(th); shb = 0.45 + 0.55 * abs(math.sin(th))
        out = bg * (1 - aa) + fa * aa * sha; out = out * (1 - ab) + fb * ab * shb
        return out
    # tilt: incoming swings in around the X axis with perspective, outgoing falls back
    F = 2.2 * W; ang = (1 - q) * math.radians(55)
    pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        y = v * H / 2 * math.cos(ang); z = -v * H / 2 * math.sin(ang) + 300 * (1 - q); x = u * W / 2
        sc = F / (F + z); pts.append((W / 2 + x * sc, H / 2 + y * sc))
    fb, ab = _quad(B, pts)
    return A * (1 - q) * 0.6 * (1 - ab) + fb * ab

_rng = np.random.default_rng(4)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 3.2) for _ in range(6)]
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
        os.makedirs(os.path.join(WD, "ch17"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", os.path.join(WD, "ch17", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
