"""'Business needs a SYSTEM' reel (Gujarati) in the premium podcast layout of the Shakil Kadva reference:
black frame, fixed top headline, speaker/B-roll band in the middle, word-by-word Gujarati captions (white + neon green
#39FF14) in the lower part of the band, fast cuts with flash-light transitions, B-roll about every 2-3 s.
Usage: style46.py WD qc|stills t,..|chunk i n"""
import sys, os, functools, subprocess, json, re
import numpy as np, cv2, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
BY, BH = 400, 1120                      # video band
NSRC = len(os.listdir(os.path.join(WD, "frc")))
WHITE = (255, 255, 255); GREEN = (57, 255, 20); NYEL = (250, 236, 30)
TMAP = json.load(open(os.path.join(WD, "tmap.json")))
def TM(x):
    for s0, s1, o in TMAP:
        if x < s0: return o
        if x <= s1: return o + x - s0
    return TMAP[-1][2] + TMAP[-1][1] - TMAP[-1][0]
def SRC(t):
    for s0, s1, o in TMAP:
        if t < o + (s1 - s0): return s0 + max(0.0, t - o)
    return TMAP[-1][1]
END_SPEECH = round(TM(999.0), 2); CTA_LEN = 2.6; END = round(END_SPEECH + CTA_LEN, 2)
def clamp(x, a=0., b=1.): return max(a, min(b, x))
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3

# ---------------- band content ----------------
@functools.lru_cache(maxsize=6)
def src_frame(i): return cv2.imread(os.path.join(WD, "frc", f"{min(max(i, 1), NSRC):04d}.jpg"))[:, :, ::-1].astype(np.float32)
def grade(img):
    bl = cv2.GaussianBlur(img, (0, 0), 1.5); img = np.clip(img * 1.4 - bl * 0.4, 0, 255)
    x = img / 255.; x = x * 0.72 + (3 * x ** 2 - 2 * x ** 3) * 0.28                         # cinematic contrast
    l = x.mean(2, keepdims=True); x = l + (x - l) * 1.04
    x = x + (1 - l) * np.array([-0.014, 0.0, 0.014]) + l * np.array([0.014, 0.004, -0.012])  # teal shadows / warm skin
    return np.clip(x * 255, 0, 255)
FCX, FCY = 540, 610                     # face centre in the source frame (static avatar framing)
def speaker(t, z):
    f = src_frame(int(round(SRC(t) * 30)) + 1)
    cw, ch = W / z, BH / z
    cx = FCX; cy = 670 + (FCY - 670) * clamp((z - 1) / 0.15)
    x0 = clamp(cx - cw / 2, 0, 1080 - cw); y0 = clamp(cy - ch / 2, 40, 1300 - ch)
    M = np.float32([[z, 0, -x0 * z], [0, z, -y0 * z]])
    return grade(cv2.warpAffine(f, M, (W, BH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT))
class Clip:
    def __init__(s, p): s.cap = cv2.VideoCapture(p); s.n = int(s.cap.get(cv2.CAP_PROP_FRAME_COUNT)); s.last = -1; s.img = None
    def get(s, k):
        k = min(max(k, 0), s.n - 1)
        if k != s.last + 1 or s.img is None: s.cap.set(cv2.CAP_PROP_POS_FRAMES, k)
        if k != s.last:
            ok, im = s.cap.read()
            if ok: s.img = im[:, :, ::-1].astype(np.float32)
            s.last = k
        return s.img
CL = {}
def broll(cid, lt, dur):
    if cid not in CL: CL[cid] = Clip(os.path.join(WD, "hdc", f"v{cid}.mp4"))
    img = CL[cid].get(int(lt * 30)); z = 1.0 + 0.06 * (lt / max(dur, 0.1))
    M = cv2.getRotationMatrix2D((W / 2, BH / 2), 0, z)
    return grade(cv2.warpAffine(img, M, (W, BH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT))

# ---------------- text ----------------
GUJ = "/root/fonts/AnekGujarati-CondExtraBold.ttf"
CAP_SIZE = 104
def _tok(ln): return tuple((m.group(1), True) if m.group(1) else (m.group(2), False) for m in re.finditer(r"\*([^*]+)\*|(\S+)", ln))
@functools.lru_cache(None)
def word_imgs(tokens, size=CAP_SIZE, font=GUJ):
    """One RGBA per word (white / neon green, thin black stroke, soft dark shadow) + x offsets of a centred line."""
    f = ImageFont.truetype(font, size, layout_engine=ImageFont.Layout.RAQM)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1))); sp = d0.textlength(" ", font=f) * 0.85
    ws = [d0.textlength(w, font=f) for w, _ in tokens]; tw = sum(ws) + sp * (len(ws) - 1)
    out = []; x = -tw / 2; pad = 40
    for (w, k), wl in zip(tokens, ws):
        im = Image.new("L", (int(wl) + 2 * pad, int(size * 1.7) + 2 * pad), 0)
        ImageDraw.Draw(im).text((pad, pad), w, font=f, fill=255)
        m = np.array(im).astype(np.float32) / 255
        ol = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        sh = cv2.GaussianBlur(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))), (0, 0), 9)
        sh = np.roll(sh, (6, 2), (0, 1)) * 0.85
        col = np.array(GREEN if k else WHITE, np.float32)
        a = np.maximum.reduce([sh, ol, m])
        rgb = col[None, None] * m[..., None]
        if k:                                                      # neon glow on keywords
            g = cv2.GaussianBlur(m, (0, 0), 10) * 0.55
            a = np.maximum(a, g); rgb = rgb + col[None, None] * (g * (1 - m))[..., None] * 0.6
        rgba = np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)
        out.append((rgba, x + wl / 2)); x += wl + sp
    return out
def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.01: return
    im = rgba if abs(scale - 1) < 1e-3 else cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    h, w = im.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(cv.shape[1], x0 + w), min(cv.shape[0], y0 + h)
    if xb <= xa or yb <= ya: return
    s = im[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = s[..., 3:4] / 255 * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + s[..., :3] * a
def headline():
    img = Image.new("RGBA", (W, 170), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    f = ImageFont.truetype("/root/fonts/Poppins-ExtraBold.ttf", 66)
    a, b = "BUSINESS NEEDS A ", "SYSTEM."
    wa, wb = d.textlength(a, font=f), d.textlength(b, font=f); x = (W - wa - wb) / 2
    d.text((x, 40), a, font=f, fill=WHITE + (255,)); d.text((x + wa, 40), b, font=f, fill=NYEL + (255,))
    return np.array(img)
HEAD = headline()

# ---------------- captions (source times from the creator's own caption changes, snapped to voice) ----------------
CAPS_SRC = [(t, l) for t, l in json.load(open(os.path.join(WD, "caps_src.json")))]
_a, _sr = sf.read(os.path.join(WD, "vclean.wav"), dtype="float32")
if _a.ndim > 1: _a = _a.mean(1)
_hop = _sr // 100; _e = np.array([np.sqrt((_a[i:i + _hop] ** 2).mean()) for i in range(0, len(_a) - _hop, _hop)])
_db = 20 * np.log10(_e + 1e-9); ACT = _db > np.percentile(_db, 95) - 30
ONSETS = [i / 100 for i in range(5, len(ACT)) if ACT[i] and not ACT[i - 5:i].any()]
def snap(t):
    c = [o for o in ONSETS if abs(o - t) <= 0.2]
    return (min(c, key=lambda o: abs(o - t)) - 0.04) if c else t
def kept(x): return any(s0 <= x <= s1 for s0, s1, _ in TMAP)
def last_voice_before(t):
    i = min(int(t * 100), len(ACT)) - 1
    while i > 0 and not (ACT[i] and kept(i / 100)): i -= 1
    return i / 100
CAPS = []
for k, (s0, lines) in enumerate(CAPS_SRC):
    a = snap(s0); nxt = snap(CAPS_SRC[k + 1][0]) if k + 1 < len(CAPS_SRC) else 999.0
    b = nxt if nxt < 999 else last_voice_before(999.0) + 0.4
    # word start times: spread over the voiced frames of this caption
    fr = [x / 100 for x in range(int(a * 100), int(b * 100)) if ACT[min(x, len(ACT) - 1)] and kept(x / 100)] or [a]
    tk = _tok(lines[0]); L = [len(w) + 1 for w, _ in tk]; cum = np.cumsum([0] + L) / sum(L)
    wst = [TM(a)] + [TM(fr[min(int(c * len(fr)), len(fr) - 1)]) - 0.03 for c in cum[1:-1]]
    CAPS.append((TM(a), TM(b), tk, a, lines[0], wst))
CAP_Y = BY + BH - 150
def captions(cv, t):
    for a, b, tk, _, ln, wst in CAPS:
        if a <= t < b:
            out = clamp((b - t) / 0.05)
            for (im, xo), ws in zip(word_imgs(tk), wst):
                if t < ws: continue
                q = eout((t - ws) / 0.13)
                blit(cv, im, W / 2 + xo, CAP_Y + 18 * (1 - q), 0.86 + 0.14 * q + 0.05 * np.sin(np.pi * q), q * out)
            return

# ---------------- timeline (source seconds) ----------------
SEG = [
    (0.0, 0.875, "S", dict(z=1.0, z2=1.04)),        # તમે એક દિવસ
    (0.875, 2.542, "B", dict(id="m15774")),         # દુકાન કે ઓફિસ ના જાઓ -> owner sitting at home
    (2.542, 4.167, "S", dict(z=1.10, z2=1.14)),     # તો બિઝનેસ બંધ થઈ જાય છે? (punch-in)
    (4.167, 6.042, "S", dict(z=1.0, z2=1.04)),      # તો તમારી પાસે બિઝનેસ નથી
    (6.042, 7.0, "B", dict(id="ab3adb")),           # નોકરી છે -> man grinding at a desk
    (7.0, 9.167, "B", dict(id="m9050")),            # બધું તમારા માથામાં -> businessman thinking, ideas in his head
    (9.167, 10.292, "S", dict(z=1.12, z2=1.16)),    # સિસ્ટમમાં નહીં (punch-in)
    (10.292, 11.917, "B", dict(id="m46686")),       # ત્રણ સિસ્ટમ બનાવો -> writing a plan on a whiteboard
    (11.917, 13.333, "B", dict(id="m42625")),       # લીડ આવે તો કોણ, ક્યારે -> sales call
    (13.333, 14.25, "S", dict(z=1.0, z2=1.04)),     # ફોલો-અપ કરે
    (14.25, 15.917, "B", dict(id="m4806")),         # રોજનું કામ ચેકલિસ્ટ પર -> writing a checklist
    (15.917, 17.5, "S", dict(z=1.10, z2=1.15)),     # યાદ પર નહીં. ત્રણ: (punch-in)
    (17.5, 19.5, "B", dict(id="m21629")),           # રોજ સાંજે પાંચ મિનિટનો -> owner reading the day's report
    (19.5, 21.333, "B", dict(id="m22827")),         # રિપોર્ટ: કેટલા લીડ -> report sheet
    (21.333, 22.583, "B", dict(id="m34690")),       # કેટલું સેલ -> sales graph on a board
    (22.583, 23.958, "S", dict(z=1.06, z2=1.12)),   # કેટલું પેમેન્ટ બાકી
    (23.958, 26.458, "B", dict(id="m33429")),       # સિસ્ટમ હોય તો સ્ટાફ કામ કરે -> team working
    (26.458, 28.833, "B", dict(id="m5456")),        # તમે ગ્રોથ પર ધ્યાન આપો -> owner looking at growth chart
    (28.833, 31.542, "S", dict(z=1.0, z2=1.08)),    # આ ત્રણ સિસ્ટમનું રેડી ફોર્મેટ જોઈએ છે?
    (31.542, 32.417, "B", dict(id="m42662")),       # કમેન્ટ કરો -> typing
    (32.417, 34.0, "S", dict(z=1.12, z2=1.15)),     # SYSTEM
]
_CST = [c[3] for c in CAPS]
def _cs(x): c = min(_CST, key=lambda v: abs(v - x)); return c if abs(c - x) <= 0.3 else snap(x)
SEG = [(a if k == 0 else _cs(a), _cs(b) if k < len(SEG) - 1 else b, kd, p) for k, (a, b, kd, p) in enumerate(SEG)]
SEG = [(TM(a), TM(b), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [s[3]["id"] for s in SEG if "id" in s[3]]
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
_OWN = set(str(x)[4:10] if str(x).startswith("pin:") else "m" + str(x) for x in _LOG["by_reel"].get("business_system_reel", []))
_USED = set("m" + str(x) for x in _LOG["used_mixkit_video_ids"]) | set(x[4:10] for x in _LOG.get("used_pinterest_ids", []))
assert not ((set(_ids) & _USED) - _OWN), f"B-roll already used: {(set(_ids) & _USED) - _OWN}"
def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]
def content(i, t):
    a, b, kind, p, _, _ = SEG[i]; lt = t - a; prog = clamp(lt / max(b - a, 1e-3))
    if kind == "S": return speaker(t, p["z"] + (p.get("z2", p["z"]) - p["z"]) * ease(prog))
    return broll(p["id"], lt, b - a)

# band finishing: bottom fade into black (caption area), slight vignette
_yy, _xx = np.mgrid[0:BH, 0:W].astype(np.float32)
_FADE = (1 - 0.92 * np.clip((_yy - (BH - 420)) / 420, 0, 1) ** 1.6)[..., None]
_VIG = (1 - 0.28 * np.clip(((_xx - W / 2) / (W * 0.72)) ** 2 + ((_yy - BH / 2) / (BH * 0.8)) ** 2, 0, 1))[..., None]
def flash(band, lt, idx):
    """Flash-light transition on every cut: quick white pop + warm light leak sweeping in, slight zoom settle."""
    if lt >= 0.42: return band
    z = 1.0 + 0.07 * (1 - eout(lt / 0.3))
    if z > 1.001:
        M = cv2.getRotationMatrix2D((W / 2, BH / 2), 0, z); band = cv2.warpAffine(band, M, (W, BH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    wf = 0.85 * np.exp(-lt / 0.06)
    tint = [np.array([255, 214, 160]), np.array([255, 190, 120]), np.array([200, 225, 255])][idx % 3].astype(np.float32)
    leak = np.sin(np.pi * clamp(lt / 0.42)) * 0.55
    lx = W * (0.5 + (idx % 2 * 2 - 1) * (0.55 - 0.9 * lt / 0.42))
    lk = np.clip(1 - ((_xx - lx) ** 2 + (_yy - BH * 0.3) ** 2) / (W * 0.8) ** 2, 0, 1)[..., None] ** 1.5
    band = band + (255 - band) * wf + lk * tint * leak
    return np.clip(band, 0, 255)
def cta_band(t):
    lt = t - END_SPEECH
    f = speaker(END_SPEECH - 0.04, 1.15); bg = cv2.GaussianBlur(f, (0, 0), 22) * 0.32
    q1 = eout(lt / 0.3); q2 = eout((lt - 0.25) / 0.35); q3 = eout((lt - 0.6) / 0.35)
    im = word_imgs(_tok("*કમેન્ટ* કરો"), 120)
    for w, xo in im: blit(bg, w, W / 2 + xo, 300, 0.9 + 0.1 * q1, q1)
    pw, ph = int(660 * q2) + 1, 190; x0, y0 = W // 2 - pw // 2, 560 - ph // 2
    if q2 > 0.02:
        glow = np.zeros((BH, W), np.float32); cv2.rectangle(glow, (x0, y0), (x0 + pw, y0 + ph), 1, -1)
        glow = cv2.GaussianBlur(glow, (0, 0), 30)[..., None] * (0.6 + 0.2 * np.sin(lt * 8))
        bg = np.clip(bg + glow * np.array(GREEN, np.float32) * 0.6, 0, 255)
        cv2.rectangle(bg, (x0, y0), (x0 + pw, y0 + ph), GREEN, -1, cv2.LINE_AA)
        img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
        fa = ImageFont.truetype("/root/fonts/Anton.ttf", 150); tw = d.textlength("SYSTEM", font=fa)
        d.text(((pw - tw) / 2, -8), "SYSTEM", font=fa, fill=(0, 0, 0, 255)); blit(bg, np.array(img), W / 2, 560, 1.0, q2)
    if q3 > 0.02:
        img = Image.new("RGBA", (900, 110), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
        fp = ImageFont.truetype("/root/fonts/Poppins-Bold.ttf", 54); s = "FOLLOW for more"
        tw = d.textlength(s, font=fp); d.text(((900 - tw) / 2, 20), s, font=fp, fill=WHITE + (255,))
        blit(bg, np.array(img), W / 2, 820, 1.0, q3)
    return bg

def render(t):
    cv = np.zeros((H, W, 3), np.float32)
    if t >= END_SPEECH:
        band = cta_band(t); lt = t - END_SPEECH
        band = flash(band, lt, 7)
    else:
        i, (a, b, kind, p, _, _) = seg_at(t)
        band = content(i, t)
        if i > 0: band = flash(band, t - a, i)
    band = band * _VIG
    cv[BY:BY + BH] = band * _FADE
    blit(cv, HEAD, W / 2, BY - 100, 1.0, 1.0)
    if t < END_SPEECH: captions(cv, t)
    return cv

_rng = np.random.default_rng(46); GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 1.4) for _ in range(6)]
def frame(t):
    cv = render(t); g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "qc":
        print(f"END {END:.2f}s  segments {len(SEG)}  captions {len(CAPS)}")
        for a, b, tk, s, ln, wst in CAPS:
            segk = [x for x in SEG if x[0] <= a + 0.01 < x[1]]
            vis = f"B-roll {segk[0][3]['id']}" if segk and segk[0][2] == "B" else "speaker"
            print(f"{a:6.2f}-{b:6.2f}  src {s:5.2f}  {ln.replace('*',''):28s} | {vis}")
        for s in SEG: print(f"SEG {s[0]:6.2f}-{s[1]:6.2f} {s[1]-s[0]:4.2f}s {s[2]} {s[3].get('id','')}")
    elif MODE == "stills":
        os.makedirs(os.path.join(WD, "st46"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st46", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch46"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch46", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
