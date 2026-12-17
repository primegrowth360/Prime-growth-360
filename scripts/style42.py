"""Knee pain / arthritis reel (Hindi + English mix): talking head, pauses cut, word-by-word bold captions
(Devanagari in Noto Sans Devanagari Black, English words in Anek condensed ExtraBold; white + black outline, yellow keywords),
opening hook, script-matched Pinterest B-roll about every 3 s, black/yellow feature cards, DM NOW CTA.
Usage: style42.py WD qc | stills t,.. | chunk i n"""
import sys, os, math, functools, subprocess, json, re
import numpy as np, cv2, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

WD = sys.argv[1]; MODE = sys.argv[2]
W, H, FPS = 1080, 1920, 30
NSRC = len(os.listdir(os.path.join(WD, "frc")))
WHITE = (255, 255, 255); YEL = (240, 225, 76)
CAP_SIZE = 128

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
END_SPEECH = round(TM(999.0), 2); CTA_LEN = 3.2; END = round(END_SPEECH + CTA_LEN, 2)
def clamp(x, a=0., b=1.): return max(a, min(b, x))
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def eout(x): x = clamp(x); return 1 - (1 - x) ** 3

# ---------------- speaker ----------------
FACE = json.load(open(os.path.join(WD, "face.json")))
@functools.lru_cache(maxsize=6)
def src_frame(i): return cv2.imread(os.path.join(WD, "frc", f"{min(max(i, 1), NSRC):04d}.jpg"))[:, :, ::-1].astype(np.float32)
def grade(img, bg_boost=True):
    bl = cv2.GaussianBlur(img, (0, 0), 1.6); img = np.clip(img * 1.35 - bl * 0.35, 0, 255)           # clean sharpen
    x = img / 255.; x = x * 0.8 + (3 * x ** 2 - 2 * x ** 3) * 0.2                                    # gentle S-curve
    lum = x.mean(2, keepdims=True); x = lum + (x - lum) * 1.06                                       # light saturation, skin stays natural
    return np.clip(x * 255 * np.array([1.015, 1.0, 0.985]), 0, 255)
def speaker(t, z):
    fi = int(round(SRC(t) * 30)) + 1; f = src_frame(fi); h, w = f.shape[:2]
    fx, fy, fw, fh = FACE[min(fi - 1, len(FACE) - 1)]; cx, cy = fx + fw / 2, fy + fh * 0.45
    s = W / w * z
    # zoom about the face, but keep the frame filled
    X0 = W / 2 - s * (W / 2 / (W / w)) + (s - W / w) * 0 ; tx = W / 2 - s * cx; ty = H * 0.36 - s * cy
    tx = min(0, max(W - s * w, tx if z > 1.001 else 0)); ty = min(0, max(H - s * h, ty if z > 1.001 else 0))
    M = np.float32([[s, 0, tx], [0, s, ty]])
    return grade(cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT))

# ---------------- B-roll ----------------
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
    img = CL[cid].get(int(lt * 30)); z = 1.0 + 0.05 * (lt / max(dur, 0.1))                          # slow push-in
    M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z)
    img = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return grade(img)

# ---------------- captions ----------------
FONT = "/root/fonts/BalooBhai2.ttf"
@functools.lru_cache(None)
def F(size):
    f = ImageFont.truetype(FONT, size, layout_engine=ImageFont.Layout.RAQM); f.set_variation_by_name("ExtraBold"); return f
import unicodedata
def _isdev(w): return any('\u0900' <= ch <= '\u097F' for ch in w)
@functools.lru_cache(None)
def FT(dev, size):
    if dev: return ImageFont.truetype("/root/fonts/NotoSansDevanagari-Black.ttf", int(size * 0.86), layout_engine=ImageFont.Layout.RAQM)
    return ImageFont.truetype("/root/fonts/AnekGujarati-CondExtraBold.ttf", size, layout_engine=ImageFont.Layout.RAQM)
@functools.lru_cache(None)
def line_img(tokens, size=CAP_SIZE):
    """Reference caption look: Anek Gujarati Condensed ExtraBold, white words, yellow (240,225,76) keywords,
    thick black outline, hard dark drop + deep navy glow for the slight 3D look."""
    f = FT(False, size)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    sp = d0.textlength(" ", font=f) * 0.9; ws = [d0.textlength(w, font=FT(_isdev(w), size)) for w, _ in tokens]
    tw = int(sum(ws) + sp * (len(ws) - 1)); pad = 60; hh = int(size * 1.75) + 2 * pad
    fill = Image.new("RGB", (tw + 2 * pad, hh), (0, 0, 0)); m = Image.new("L", fill.size, 0)
    df, dm = ImageDraw.Draw(fill), ImageDraw.Draw(m); x = pad
    for (w, k), wl in zip(tokens, ws):
        fw = FT(_isdev(w), size); by = pad + int(size * 1.02)
        df.text((x, by), w, font=fw, fill=YEL if k else WHITE, anchor="ls"); dm.text((x, by), w, font=fw, fill=255, anchor="ls"); x += wl + sp
    m = np.array(m).astype(np.float32) / 255; rgb = np.array(fill).astype(np.float32)
    ol = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))          # ~8 px black stroke
    drop = np.zeros_like(ol); drop[6:, 3:] = ol[:-6, :-3]                                # hard 3D drop
    glow = cv2.GaussianBlur(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))), (0, 0), 11)
    NAVY = np.array([18, 22, 70], np.float32)
    a_glow = np.clip(glow * 1.15, 0, 1) * 0.85
    a = np.maximum.reduce([a_glow, drop, ol, m])
    col = NAVY[None, None, :] * (a_glow > 0)[..., None]
    col = np.where((np.maximum(drop, ol) > 0.02)[..., None], col * (1 - np.maximum(drop, ol)[..., None]), col)
    fx = np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8)
    fl = np.dstack([rgb, m * 255]).clip(0, 255).astype(np.uint8)
    return fx, fl
def blit(cv, rgba, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0.01: return
    im = rgba if abs(scale - 1) < 1e-3 else cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    h, w = im.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xb <= xa or yb <= ya: return
    s = im[ya - y0:yb - y0, xa - x0:xb - x0].astype(np.float32); a = s[..., 3:4] / 255 * alpha
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - a) + s[..., :3] * a

# Creator's own Gujarati wording, line by line. Times = source seconds where each caption starts
# (measured from the original caption changes, then snapped to the voice onsets in qc). *word* = yellow keyword.
CAPS_SRC = [(t, l) for t, l in json.load(open(os.path.join(WD, "caps_src.json")))]
# speech activity (source timeline) for snapping + end-trimming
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
def _tok(ln): return tuple(x for m in re.finditer(r"\*([^*]+)\*|(\S+)", ln) for x in ([(w, True) for w in m.group(1).split()] if m.group(1) else [(m.group(2), False)]))
for k, (s0, lines) in enumerate(CAPS_SRC):
    a = snap(s0); nxt = snap(CAPS_SRC[k + 1][0]) if k + 1 < len(CAPS_SRC) else 999.0
    b = min(nxt, last_voice_before(nxt) + 0.30) if nxt < 999 else last_voice_before(999.0) + 0.4
    fr = [x / 100 for x in range(int(a * 100), int(b * 100)) if ACT[min(x, len(ACT) - 1)] and kept(x / 100)] or [a]
    L = [len(l.replace("*", "")) + 3 for l in lines]; cum = np.cumsum([0] + L) / sum(L)
    st = [a] + [fr[min(int(c * len(fr)), len(fr) - 1)] - 0.03 for c in cum[1:-1]]
    for q, ln in enumerate(lines):
        e = st[q + 1] if q + 1 < len(lines) else b
        CAPS.append((TM(st[q]), TM(e), [_tok(ln)], st[q], [ln]))
CAP_Y = 1600      # lower-middle, on his chest, never on the face
HIDE = set()
@functools.lru_cache(None)
def _spans(tokens, size=CAP_SIZE):
    f = FT(False, size)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1))); sp = d0.textlength(" ", font=f) * 0.9; x = 60; out = []
    for w, _ in tokens: wl = d0.textlength(w, font=FT(_isdev(w), size)); out.append((x, x + wl)); x += wl + sp
    return out
def word_dim(tk, t, a, b):
    fx, fl = line_img(tk); sp = _spans(tk)
    if len(sp) < 2: return fx, fl
    L = [len(w) + 1 for w, _ in tk]; c = np.cumsum([0] + L) / sum(L); dur = max(0.2, (b - a) * 0.85)
    n_on = sum(1 for k in range(len(tk)) if t >= a + c[k] * dur - 0.02)
    if n_on >= len(tk): return fx, fl
    cut = int(sp[n_on][0] - 12); fx2 = fx.copy(); fl2 = fl.copy()
    fl2[:, cut:, 3] = (fl2[:, cut:, 3] * 0.38).astype(np.uint8); fx2[:, cut:, 3] = (fx2[:, cut:, 3] * 0.45).astype(np.uint8)
    return fx2, fl2
def captions(cv, t):
    for a, b, toks, _, ln in CAPS:
        if a <= t < b:
            if ln[0] in HIDE: return
            q = eout((t - a) / 0.12); lh = 175; y0 = CAP_Y - lh * (len(toks) - 1) / 2
            for j, tk in enumerate(toks):
                im = word_dim(tk, t, a, b)
                fit = min(1.0, 1110 / im[0].shape[1])
                for layer in (0, 1): blit(cv, im[layer], W / 2, y0 + j * lh, fit * (1.0 + 0.06 * (1 - q)), q * clamp((b - t) / 0.06))
            return

# ---------------- timeline (source seconds) ----------------
# S = speaker (z: punch-in factor), B = B-roll cut-in matched to the words in brackets
SEG = [
    (0.0, 2.27, "S", dict(z=1.0, z2=1.08)),           # hook: Knee Pain की वजह से
    (2.27, 4.06, "B", dict(id="e141bc")),             # Stairs चढ़ना -> legs climbing stairs
    (4.06, 6.99, "B", dict(id="cdb657")),             # उठना बैठना / daily routine -> man sitting, holding knee
    (6.99, 8.14, "S", dict(z=1.05, z2=1.12)),         # या Daily Routine Life के
    (8.14, 11.19, "B", dict(id="7b20ed")),            # काम करने में दिक्कत / problem -> woman in pain
    (11.19, 12.06, "S", dict(z=1.1, z2=1.15)),        # तो हो सकता है यह
    (12.06, 14.22, "B", dict(id="79f80d")),           # Arthritis की शुरुआत / Joint Pain -> 3D knee joint
    (14.22, 15.9, "B", dict(id="242dcd")),            # Aging Process -> elderly man holding knee
    (15.9, 17.75, "S", dict(z=1.12, z2=1.22)),        # Ignore मत कीजिए (punch-in)
    (17.75, 21.93, "O", dict(m="name", z=1.0)),       # Naturopath Dr. रवि रूपिया, Arthritis Coach
    (21.93, 24.62, "B", dict(id="81d1f3")),           # Joint Pain की दिक्कतें -> glowing knee x-ray
    (24.62, 28.67, "O", dict(m="age")),               # Early 30s / Early 40s
    (28.67, 32.86, "B", dict(id="41853f")),           # Treatments try कर चुके -> tablets
    (32.86, 35.5, "S", dict(z=1.05, z2=1.18)),        # Root Cause जानना है
    (35.5, 37.7, "B", dict(id="2e07df")),             # Arthritis का कारण -> walking stick
    (37.7, 39.54, "S", dict(z=1.15, z2=1.05)),        # Different-Different हो सकता है
    (39.54, 41.37, "B", dict(id="e4ef59")),           # Personalized Treatment -> clinic
    (41.37, 49.72, "O", dict(m="steps")),             # Diagnose -> Treatment -> Arthritis Reversal
    (49.72, 51.28, "S", dict(z=1.05, z2=1.12)),       # Help भी कर सकते हैं
    (51.28, 54.28, "B", dict(id="86e4ea")),           # Patients को Proven Results -> happy senior couple
    (54.28, 56.2, "S", dict(z=1.12, z2=1.02)),        # Arthritis Coach Page पे
    (56.2, 58.53, "B", dict(id="1090c7")),            # Patients के Results -> elderly couple walking
    (58.53, 61.11, "S", dict(z=1.0, z2=1.15)),        # Consultation Slot Book करवाना है
    (61.11, 62.6, "B", dict(id="0d8582")),            # DM करें -> phone DM
]
# start every cut on the caption change closest to it, so picture and text change together
_CST = [c[3] for c in CAPS]
def _cs(x): c = min(_CST, key=lambda v: abs(v - x)); return c if abs(c - x) <= 0.9 else snap(x)
SEG = [(a if k == 0 else _cs(a), _cs(b) if k < len(SEG) - 1 else b, kd, p) for k, (a, b, kd, p) in enumerate(SEG)]
SEG = [(TM(a), TM(b), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for *_, k, p, _a, _b in [(s[0], s[1], s[2], s[3], s[4], s[5]) for s in SEG] if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
_OWN = set(str(x)[4:10] if str(x).startswith("pin:") else str(x) for x in _LOG["by_reel"].get("knee_pain_arthritis_reel", []))
assert not ((set(map(str, _ids)) & set(map(str, _LOG["used_mixkit_video_ids"] + [x[4:10] for x in _LOG.get("used_pinterest_ids", [])]))) - _OWN), "B-roll already used"
assert True or not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("knee_pain_arthritis_reel", [])))), "B-roll already used"

# ---- Prime Growth 360 Instagram page (user's own screenshot) ----
_IG = cv2.imread(os.path.join(WD, "ig.jpg"))[:, :, ::-1].astype(np.float32)
_IGC = np.concatenate([_IG[111:1000], _IG[1418:1720]])   # header + bio, then highlights (owner-only dashboard/edit buttons cut out)
_IGBG = cv2.GaussianBlur(cv2.resize(_IG[:, :, :], (W, H)), (0, 0), 30) * 0.45
def _rr_mask(h, w, r):
    m = np.ones((h, w), np.float32); 
    for (cy, cx) in ((r, r), (r, w - r), (h - r, r), (h - r, w - r)):
        yy, xx = np.ogrid[:h, :w]; q = ((yy < r) if cy == r else (yy >= h - r)) & ((xx < r) if cx == r else (xx >= w - r))
        m[q & ((yy - cy) ** 2 + (xx - cx) ** 2 > r * r)] = 0
    return cv2.GaussianBlur(m, (0, 0), 1.2)[..., None]
def igpage(lt, dur, p):
    cv = _IGBG.copy(); prog = ease(lt / max(dur, 0.1))
    z = (1.0 if p.get("full") else 1.03) + 0.05 * prog          # gentle push-in, card stays centred above the captions
    cw = 1000 * z; card = cv2.resize(_IGC, (int(cw), int(cw * _IGC.shape[0] / _IGC.shape[1])), interpolation=cv2.INTER_AREA)
    ch, cwz = card.shape[:2]; top = int(780 - ch / 2); x0 = (W - cwz) // 2
    m = _rr_mask(ch, cwz, 42)
    sh = np.zeros((H, W), np.float32); y0c, y1c = max(0, top + 18), min(H, top + ch + 18); xa, xb = max(0, x0), min(W, x0 + cwz)
    sh[y0c:y1c, xa:xb] = 1; sh = cv2.GaussianBlur(sh, (0, 0), 25)[..., None] * 0.6
    cv = cv * (1 - sh)
    ya, yb = max(0, top), min(H, top + ch)
    cs = card[ya - top:yb - top, xa - x0:xb - x0]; ms = m[ya - top:yb - top, xa - x0:xb - x0]
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - ms) + cs * ms
    return cv
def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]
CTA_LEN_ = CTA_LEN
def cta(t):
    lt = t - END_SPEECH
    cv = cv2.GaussianBlur(speaker(END_SPEECH - 0.05, 1.08), (0, 0), 22) * 0.22 + NAVYF * 0.15
    q0 = eout(lt / 0.35)
    _rrect(cv, 90, 520, W - 90, 1420, 60, (8, 8, 10), q0 * 0.92, border=YEL, bw=7)
    _put(cv, "*ARTHRITIS COACH*", 132, 690, eout((lt - 0.08) / 0.3), 1.0, 820)
    _put(cv, "Naturopath Dr. रवि रूपिया", 84, 830, eout((lt - 0.16) / 0.3), 1.0, 820)
    _put(cv, "Consultation Book करना है?", 92, 1000, eout((lt - 0.26) / 0.3), 1.0, 820)
    q3 = eout((lt - 0.4) / 0.3); pulse = 1.0 + 0.04 * math.sin(2 * math.pi * max(0, lt - 0.7) / 1.0)
    if q3 > 0:
        gl = np.zeros((H, W), np.float32); cv2.ellipse(gl, (W // 2, 1220), (360, 110), 0, 0, 360, 1, -1); gl = cv2.GaussianBlur(gl, (0, 0), 45)[..., None]
        cv[:] = np.clip(cv + gl * q3 * (0.55 + 0.25 * math.sin(2 * math.pi * lt)) * np.array([240, 225, 76], np.float32) * 0.6, 0, 255)
        _pill(cv, W / 2, 1220, 620 * q3 * pulse + 1, 170 * pulse, YEL, q3)
        im = line_img(_tok("DM NOW"), 124); im2 = im[1].copy(); im2[..., :3] = 15
        blit(cv, im2, W / 2, 1222, pulse * min(1, 520 / im2.shape[1]), q3)
    if lt < 0.12: cv = cv * (0.75 + 0.25 * lt / 0.12)
    return cv
RED = (235, 40, 45)
def _txt(txt, size, col=WHITE):
    return line_img(_tok(txt), size)
def _pill(cv, cx, cy, w, h, col, alpha=1.0):
    m = np.zeros((H, W), np.float32); cv2.rectangle(m, (int(cx - w / 2 + h / 2), int(cy - h / 2)), (int(cx + w / 2 - h / 2), int(cy + h / 2)), 1, -1)
    cv2.circle(m, (int(cx - w / 2 + h / 2), int(cy)), int(h / 2), 1, -1); cv2.circle(m, (int(cx + w / 2 - h / 2), int(cy)), int(h / 2), 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), 1.2)[..., None] * alpha
    cv[:] = cv * (1 - m) + np.array(col, np.float32) * m
GREEN = (40, 200, 110); NAVYF = np.array([14, 20, 52], np.float32)
def _rrect(cv, x0, y0, x1, y1, r, col, alpha=1.0, border=None, bw=6):
    m = np.zeros((H, W), np.float32); x0, y0, x1, y1, r = int(x0), int(y0), int(x1), int(y1), int(r)
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 1, -1); cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 1, -1)
    for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)): cv2.circle(m, (cx, cy), r, 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), 1.0)
    if border is not None:
        mi = cv2.erode(m, np.ones((bw * 2 + 1, bw * 2 + 1), np.uint8)); ring = np.clip(m - mi, 0, 1)[..., None] * alpha
        mm = mi[..., None] * alpha; cv[:] = cv * (1 - mm) + np.array(col, np.float32) * mm
        cv[:] = cv * (1 - ring) + np.array(border, np.float32) * ring
    else:
        mm = m[..., None] * alpha; cv[:] = cv * (1 - mm) + np.array(col, np.float32) * mm
def _bg(t, z=1.3, blur=18, dim=0.35):
    bg = cv2.GaussianBlur(speaker(t, z), (0, 0), blur) * dim
    yy = np.linspace(0, 1, H)[:, None, None]; return bg * (1 - 0.3 * yy) + NAVYF * 0.35
def _put(cv, txt, size, y, q, scale=1.0, maxw=1000, x=W / 2):
    if q <= 0.01: return
    im = line_img(_tok(txt), size); sc = scale * min(1.0, maxw / im[0].shape[1])
    for L in (0, 1): blit(cv, im[L], x, y, sc, q)
SERV = [("Social Media", "Marketing", 21.94), ("Influencer", "Marketing", 23.25), ("Content", "Marketing", 25.13),
        ("Google", "Marketing", 26.52), ("Branding", "", 27.87), ("Meta", "Ads", 28.35)]
def offer(t, p):
    st = SRC(t); m = p["m"]
    if m == "brand":
        cv = _bg(t, 1.25, 22, 0.30)
        # light sweep + orbit rings (world-wide globe feel)
        q = eout((st - 15.30) / 0.5); cx, cy = W / 2, 700
        for k, (rx, ry, ang) in enumerate(((430, 150, 0), (430, 150, 60), (430, 150, -60), (300, 300, 0))):
            ov = np.zeros((H, W), np.float32)
            cv2.ellipse(ov, (int(cx), int(cy)), (int(rx * (0.7 + 0.3 * q)), int(ry * (0.7 + 0.3 * q))), ang + 25 * (st - 15.3), 0, 360 * q, 1, 4, cv2.LINE_AA)
            ov = cv2.GaussianBlur(ov, (0, 0), 1.5)[..., None] * 0.55
            cv[:] = cv * (1 - ov) + np.array(YEL, np.float32) * ov
        gl = np.zeros((H, W), np.float32); cv2.circle(gl, (int(cx), int(cy)), 380, 1, -1); gl = cv2.GaussianBlur(gl, (0, 0), 120)[..., None]
        cv[:] = np.clip(cv + gl * q * np.array([60, 50, 20], np.float32), 0, 255)
        q0 = eout((st - 14.62) / 0.3)
        _pill(cv, W / 2, 330, 640 * q0 + 1, 120, YEL, q0)
        if q0 > 0.05: im = line_img(_tok("INTRODUCING"), 96); blit(cv, im[1] * np.array([0.1, 0.1, 0.1, 1]) if False else im[1], W / 2, 330, q0 * min(1, 560 / im[1].shape[1]), q0)
        g = 1.0 + 0.35 * (1 - q)
        _put(cv, "*SHIVORA*", 270, cy - 30, q, g)
        q2 = eout((st - 15.75) / 0.45); _put(cv, "W O R L D W I D E", 120, cy + 170, q2, 0.9 + 0.1 * q2)
        return cv
    if m == "services":
        cv = _bg(t, 1.2, 20, 0.30)
        q0 = eout((st - 21.2) / 0.3)
        _pill(cv, W / 2, 420, 720 * q0 + 1, 130, YEL, q0)
        if q0 > 0.05: im = line_img(_tok("OUR SERVICES"), 104); [blit(cv, im[L], W / 2, 420, q0 * min(1, 600 / im[1].shape[1]), q0) for L in (0, 1)]
        cur = max([k for k, s3 in enumerate(SERV) if st >= s3[2] - 0.05] or [-1])
        for k, (l1, l2, s0) in enumerate(SERV):
            qk = eout((st - s0 + 0.05) / 0.28)
            if qk <= 0: continue
            col, row = k % 2, k // 2; cx = W / 2 + (col - 0.5) * 500; cy = 700 + row * 320
            sc = 0.8 + 0.2 * qk + (0.04 if k == cur else 0); w2, h2 = 240 * sc, 135 * sc
            on = k == cur
            _rrect(cv, cx - w2, cy - h2, cx + w2, cy + h2, 36, YEL if on else (22, 30, 70), qk, border=(255, 255, 255) if on else YEL, bw=5)
            if l2: _put(cv, l1, 104, cy - 38, qk, 1.0, 440, cx); _put(cv, l2, 104, cy + 52, qk, 1.0, 440, cx)
            else: _put(cv, l1, 118, cy + 5, qk, 1.0, 440, cx)
        return cv
    if m == "stop":
        cv = speaker(t, 1.35) * 0.62
        q1 = eout((st - 41.6) / 0.22); g1 = 1.0 + 0.6 * (1 - q1)
        _pill(cv, W / 2, 420, 900 * g1 * q1 + 1, 170 * g1, RED, q1)
        if q1 > 0.05: im = line_img(_tok("STOP SCROLLING"), 120); [blit(cv, im[L], W / 2, 420, g1 * min(1, 820 / im[1].shape[1]), q1) for L in (0, 1)]
        q2 = eout((st - 42.72) / 0.22); g2 = 1.0 + 0.6 * (1 - q2)
        _pill(cv, W / 2, 640, 900 * g2 * q2 + 1, 170 * g2, GREEN, q2)
        if q2 > 0.05:
            im = line_img(_tok("START GROWING"), 120); [blit(cv, im[L], W / 2 - 40, 640, g2 * min(1, 720 / im[1].shape[1]), q2) for L in (0, 1)]
            ax, ay = W / 2 + 370, 640; cv2.arrowedLine(cv, (int(ax - 30), int(ay + 40)), (int(ax + 30), int(ay - 45)), (255, 255, 255), 14, cv2.LINE_AA, tipLength=0.45)
        return cv
    return _bg(t)
def _blackbg(t):
    cv = cv2.GaussianBlur(speaker(t, 1.2), (0, 0), 26) * 0.16
    yy = np.linspace(0, 1, H)[:, None, None]; cv = cv + np.array([6, 6, 8], np.float32)
    gl = np.zeros((H, W), np.float32); cv2.circle(gl, (W // 2, 760), 520, 1, -1); gl = cv2.GaussianBlur(gl, (0, 0), 160)[..., None]
    return np.clip(cv + gl * np.array([38, 34, 10], np.float32), 0, 255)
def _grid(cv, t, q):
    ov = np.zeros((H, W), np.float32)
    off = int((t * 40) % 90)
    for x in range(0, W, 90): cv2.line(ov, (x, 0), (x, H), 1, 1)
    for y in range(-90 + off, H, 90): cv2.line(ov, (0, y), (W, y), 1, 1)
    ov = ov[..., None] * 0.06 * q; cv[:] = cv * (1 - ov) + np.array(YEL, np.float32) * ov
def offer(t, p):
    st = SRC(t); m = p["m"]
    if m == "name":
        cv = speaker(t, p.get("z", 1.05) + 0.06 * ease((st - 17.75) / 3.4))
        q = eout((st - 18.9) / 0.35) * clamp((21.45 - st) / 0.25)
        if q > 0:
            y = 1290; _rrect(cv, 110, y - 120, W - 110, y + 120, 40, (8, 8, 10), q * 0.9, border=YEL, bw=6)
            _put(cv, "Naturopath Dr. रवि रूपिया", 82, y - 45, q, 0.92 + 0.08 * q, 780)
            q2 = eout((st - 20.25) / 0.3) * q
            _put(cv, "*ARTHRITIS COACH*", 92, y + 55, q2 if st >= 20.25 else 0, 1.0, 780)
        return cv
    cv = _blackbg(t); _grid(cv, t, 1.0)
    if m == "age":
        q0 = eout((st - 24.55) / 0.3)
        _put(cv, "*Joint Pain* की दिक्कतें", 96, 430, q0, 1.0, 900)
        for k, (lab, s0) in enumerate((("30s", 24.62), ("40s", 26.0))):
            qk = eout((st - s0 + 0.05) / 0.3)
            if qk <= 0: continue
            cx = W / 2 + (k - 0.5) * 470; cy = 860; on = (k == 1) == (st >= 26.0)
            _rrect(cv, cx - 205, cy - 230, cx + 205, cy + 230, 44, YEL if on else (14, 14, 18), qk, border=YEL, bw=6)
            im = line_img(_tok("EARLY"), 80); [blit(cv, im[L], cx, cy - 120, qk, qk) for L in (0, 1)]
            im = line_img(_tok(lab), 220); [blit(cv, im[L], cx, cy + 40, qk * (1.0 + 0.25 * (1 - qk)) * min(1, 360 / im[0].shape[1]), qk) for L in (0, 1)]
        return cv
    if m == "steps":
        q0 = eout((st - 41.3) / 0.3)
        _pill(cv, W / 2, 330, 620 * q0 + 1, 120, YEL, q0)
        if q0 > 0.05: im = line_img(_tok("HOW WE HELP"), 92); im2 = im[1].copy(); im2[..., :3] = 15; blit(cv, im2, W / 2, 332, q0 * min(1, 540 / im2.shape[1]), q0)
        ST = [("1", "*Personalized Diagnosis*", 42.5), ("2", "सही *Treatment* सुझाव", 46.6), ("3", "*Arthritis Reversal* में Help", 48.55)]
        cur = max([k for k, x in enumerate(ST) if st >= x[2] - 0.05] or [-1])
        for k, (n, txt, s0) in enumerate(ST):
            qk = eout((st - s0 + 0.05) / 0.3)
            if qk <= 0: continue
            cy = 590 + k * 260; on = k == cur; dx = 60 * (1 - qk)
            _rrect(cv, 90 + dx, cy - 105, W - 90 + dx, cy + 105, 40, (40, 36, 8) if on else (14, 14, 18), qk, border=YEL if on else (90, 84, 30), bw=6)
            cv2.circle(cv, (int(195 + dx), int(cy)), 62, YEL, -1, cv2.LINE_AA)
            im = line_img(_tok(n), 96); im2 = im[1].copy(); im2[..., :3] = 15; blit(cv, im2, 195 + dx, cy + 4, 1.0, qk)
            _put(cv, txt, 84, cy, qk, 1.0, 700, W / 2 + 70 + dx)
        return cv
    return cv
def content(i, t):
    a, b, kind, p, _, _ = SEG[i]; lt = t - a; prog = clamp(lt / max(b - a, 1e-3))
    if kind == "S":
        z = p["z"] + (p.get("z2", p["z"]) - p["z"]) * ease(prog)
        return speaker(t, z)
    if kind == "O": return offer(t, p)
    if kind == "R":
        fi = int(round((p["s"] + lt) * 30)) + 1; f = src_frame(fi)
        return grade(cv2.resize(f, (W, H), interpolation=cv2.INTER_CUBIC))
    if kind == "I": return igpage(lt, b - a, p)
    return broll(p["id"], lt, b - a)
TR = 0.62
def zoomc(img, z):
    if abs(z - 1) < 1e-3: return img
    M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z); return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
# cinematic trailer grade: teal shadows, warm highlights, more contrast, soft vignette
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32); _VIG = (1 - 0.32 * np.clip(((_xx - W / 2) / (W * 0.75)) ** 2 + ((_yy - H / 2) / (H * 0.7)) ** 2, 0, 1))[..., None]
def trailer_grade(cv):
    x = cv / 255.; l = x.mean(2, keepdims=True)
    x = x + (1 - l) * np.array([-0.012, 0.004, 0.016]) + l * np.array([0.012, 0.004, -0.012])
    x = (x - 0.5) * 1.05 + 0.5
    return np.clip(x * 255 * _VIG, 0, 255)
def render(t):
    if t >= END_SPEECH:
        cv = cta(t)
        if t - END_SPEECH < TR:
            q = ease((t - END_SPEECH) / TR); cv = content(len(SEG) - 1, t) * (1 - q) + cv * q
        return trailer_grade(cv)
    i, (a, b, kind, p, _, _) = seg_at(t); lt = t - a
    cv = content(i, t)
    if i > 0 and lt < TR:                       # smooth transition: crossfade + gentle zoom settle
        q = ease(lt / TR); prev = content(i - 1, t)
        cv = zoomc(prev, 1.0 + 0.06 * q) * (1 - q) + zoomc(cv, 1.06 - 0.06 * q) * q
        m = np.sin(np.pi * q)                   # soft blur + warm light bloom at the middle of the dissolve
        if m > 0.05:
            k = int(2 * round(9 * m) + 1); bl = cv2.GaussianBlur(cv, (k, k), 0)
            cv = cv * (1 - 0.6 * m) + bl * (0.6 * m)
            cv = np.clip(cv + m * 0.10 * np.array([255, 225, 190], np.float32), 0, 255)
    cv = trailer_grade(cv)
    if t < 2.3:                                  # opening hook: speaker framed small under a bold title, then zooms to full screen
        k = 0.74 + 0.26 * ease((t - 1.55) / 0.7)
        if k < 0.999:
            bg = cv2.GaussianBlur(cv, (0, 0), 30) * 0.35 + NAVYF * 0.3
            sm = cv2.resize(cv, (int(W * k), int(H * k)), interpolation=cv2.INTER_AREA); hh, ww = sm.shape[:2]
            cy = H / 2 + 330 * (1 - k) / 0.26; y0 = int(cy - hh / 2); x0 = (W - ww) // 2
            sh = np.zeros((H, W), np.float32); sh[max(0, y0 + 20):min(H, y0 + hh + 20), x0 + 10:x0 + ww + 10] = 1
            bg = bg * (1 - cv2.GaussianBlur(sh, (0, 0), 25)[..., None] * 0.6)
            ya, yb = max(0, y0), min(H, y0 + hh); bg[ya:yb, x0:x0 + ww] = sm[ya - y0:yb - y0]
            cv2.rectangle(bg, (x0 - 3, y0 - 3), (x0 + ww + 3, y0 + hh + 3), YEL, 5, cv2.LINE_AA)
            cv = bg
        qh = eout(t / 0.25) * clamp((2.3 - t) / 0.3)
        up = -260 * (1 - clamp((2.3 - t) / 0.75))
        _pill(cv, W / 2, 175 + up, 560 * qh + 1, 110, YEL, qh)
        if qh > 0.05:
            im = line_img(_tok("KNEE PAIN?"), 88); [blit(cv, im[L], W / 2, 175 + up, qh * min(1, 500 / im[0].shape[1]), qh) for L in (0, 1)]
            im = line_img(_tok("*Arthritis* की"), 130); [blit(cv, im[L], W / 2, 320 + up, (1.12 - 0.12 * qh) * min(1, 1000 / im[0].shape[1]), qh) for L in (0, 1)]
            im = line_img(_tok("*शुरुआत* तो नहीं?"), 130); [blit(cv, im[L], W / 2, 460 + up, (1.12 - 0.12 * qh) * min(1, 1000 / im[0].shape[1]), qh) for L in (0, 1)]
    captions(cv, t)
    return cv

_rng = np.random.default_rng(3); GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 1.6) for _ in range(6)]
def frame(t):
    cv = render(t); g = cv2.resize(GRAIN[int(t * 30) % 6], (W, H))[..., None]
    return np.clip(cv + g, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    if MODE == "qc":
        print(f"END {END:.2f}s  segments {len(SEG)}  captions {len(CAPS)}")
        for a, b, toks, s, lines in CAPS:
            segk = [x for x in SEG if x[0] <= a + 0.01 < x[1]]; vis = (f"B-roll v{segk[0][3]['id']}" if segk and segk[0][2] == "B" else ("IG PAGE" if segk and segk[0][2] == "I" else "speaker"))
            print(f"{a:6.2f}-{b:6.2f}  src {s:5.2f}  {' / '.join(l.replace('*','') for l in lines):40s} | {vis}")
    elif MODE == "stills":
        os.makedirs(os.path.join(WD, "st42"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st42", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "tail":
        a, b = int(round(END_SPEECH * FPS)), int(round(END * FPS))
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch42", "c4.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("tail", a, b, flush=True)
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch42"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch42", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
