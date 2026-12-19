"""Venu v2 (c47) in the Naturally-Diabetes-Control reference style: chest-level captions, rounded ingredient cards with a label, full-screen cutaways, red hook pills, Venu logo outro. Based on Venu eco-friendly toilet cleaner reel (Gujarati) in the WA00043 style, based on the Samsung skit reel, in the WA00043 reference style: talking head, pauses cut,
word-by-word Gujarati captions (white + black outline, yellow keywords, lower-middle), hook, script-matched Pinterest
B-roll, TENS motion-graphic card, FREE DEMO pill, smooth dissolves, health CTA. Usage: style43.py WD qc|stills|chunk i n"""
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
END_SPEECH = round(TM(999.0), 2); CTA_LEN = 0.6; END = round(END_SPEECH + CTA_LEN, 2)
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
def _rrm(h, w, r):
    m = np.zeros((h, w), np.float32); cv2.rectangle(m, (r, 0), (w - r, h), 1, -1); cv2.rectangle(m, (0, r), (w, h - r), 1, -1)
    for cx, cy in ((r, r), (w - r - 1, r), (r, h - r - 1), (w - r - 1, h - r - 1)): cv2.circle(m, (cx, cy), r, 1, -1)
    return cv2.GaussianBlur(m, (0, 0), 1.0)[..., None]
PANEL_Y = 930
def broll(cid, lt, dur):
    """Whole clip, never cropped: vertical clips fill the screen; wide clips play as a full 16:9 panel over a soft blurred copy."""
    if cid not in CL: CL[cid] = Clip(os.path.join(WD, "hdc", f"p{cid}.mp4"))
    img = CL[cid].get(int(lt * 30)); z = 1.0 + 0.04 * clamp(lt / max(dur, 0.1))
    h, w = img.shape[:2]
    if h >= 1900:
        M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z)
        return grade(cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT))
    bg = cv2.resize(img, (int(w * H / h), H), interpolation=cv2.INTER_LINEAR); x0 = (bg.shape[1] - W) // 2
    bg = cv2.GaussianBlur(np.ascontiguousarray(bg[:, x0:x0 + W]), (0, 0), 28) * 0.42
    pw = int(1020 * z); ph = int(pw * h / w); pan = grade(cv2.resize(img, (pw, ph), interpolation=cv2.INTER_AREA))
    px, py = (W - pw) // 2, PANEL_Y - ph // 2
    sh = np.zeros((H, W), np.float32); sh[py + 18:py + ph + 18, px + 8:px + pw + 8] = 1; bg = bg * (1 - cv2.GaussianBlur(sh, (0, 0), 24)[..., None] * 0.6)
    m = _rrm(ph, pw, 34); bg[py:py + ph, px:px + pw] = bg[py:py + ph, px:px + pw] * (1 - m) + pan * m
    return bg

# ---------------- captions ----------------
FONT = "/root/fonts/BalooBhai2.ttf"
@functools.lru_cache(None)
def F(size):
    f = ImageFont.truetype(FONT, size, layout_engine=ImageFont.Layout.RAQM); f.set_variation_by_name("ExtraBold"); return f
@functools.lru_cache(None)
def line_img(tokens, size=CAP_SIZE):
    """Reference caption look: Anek Gujarati Condensed ExtraBold, white words, yellow (240,225,76) keywords,
    thick black outline, hard dark drop + deep navy glow for the slight 3D look."""
    f = ImageFont.truetype("/root/fonts/AnekGujarati-CondExtraBold.ttf", size, layout_engine=ImageFont.Layout.RAQM)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1)))
    sp = d0.textlength(" ", font=f) * 0.9; ws = [d0.textlength(w, font=f) for w, _ in tokens]
    tw = int(sum(ws) + sp * (len(ws) - 1)); pad = 60; hh = int(size * 1.75) + 2 * pad
    fill = Image.new("RGB", (tw + 2 * pad, hh), (0, 0, 0)); m = Image.new("L", fill.size, 0)
    df, dm = ImageDraw.Draw(fill), ImageDraw.Draw(m); x = pad
    for (w, k), wl in zip(tokens, ws):
        df.text((x, pad), w, font=f, fill=YEL if k else WHITE); dm.text((x, pad), w, font=f, fill=255); x += wl + sp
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
def _tok(ln): return tuple((m.group(1), True) if m.group(1) else (m.group(2), False) for m in re.finditer(r"\*([^*]+)\*|(\S+)", ln))
for k, (s0, lines) in enumerate(CAPS_SRC):
    a = snap(s0); nxt = snap(CAPS_SRC[k + 1][0]) if k + 1 < len(CAPS_SRC) else 999.0
    b = min(nxt, last_voice_before(nxt) + 0.30) if nxt < 999 else last_voice_before(999.0) + 0.4
    fr = [x / 100 for x in range(int(a * 100), int(b * 100)) if ACT[min(x, len(ACT) - 1)] and kept(x / 100)] or [a]
    L = [len(l.replace("*", "")) + 3 for l in lines]; cum = np.cumsum([0] + L) / sum(L)
    st = [a] + [fr[min(int(c * len(fr)), len(fr) - 1)] - 0.03 for c in cum[1:-1]]
    for q, ln in enumerate(lines):
        e = st[q + 1] if q + 1 < len(lines) else b
        CAPS.append((TM(st[q]), TM(e), [_tok(ln)], st[q], [ln]))
CAP_Y = 1650      # lower-middle, inside the Instagram safe area; B-roll panels/cards sit above
HIDE = {"~"}
@functools.lru_cache(None)
def _spans(tokens, size=CAP_SIZE):
    f = ImageFont.truetype("/root/fonts/AnekGujarati-CondExtraBold.ttf", size, layout_engine=ImageFont.Layout.RAQM)
    d0 = ImageDraw.Draw(Image.new("L", (1, 1))); sp = d0.textlength(" ", font=f) * 0.9; x = 60; out = []
    for w, _ in tokens: wl = d0.textlength(w, font=f); out.append((x, x + wl)); x += wl + sp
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
    (0.0, 3.99, "S", dict(z=1.0, z2=1.06)),           # hook: બાથરૂમમાંથી હજી પણ સ્ટ્રોંગ કેમિકલની સ્મેલ
    (3.99, 5.86, "S", dict(z=1.12, z2=1.15)),         # હિડન રીઝન જાણો (punch-in)
    (5.86, 7.8, "B", dict(id="m47179")),              # ટોયલેટ ક્લીનરમાં HCL -> chemicals being mixed
    (7.8, 8.93, "S", dict(z=1.0, z2=1.03)),           # HCL યુઝ થાય છે
    (8.93, 10.69, "O", dict(m="hcl")),                # એટલે હાઇડ્રોક્લોરિક એસિડ -> warning card
    (10.69, 12.25, "B", dict(id="m33576")),           # શ્વાસ લેવામાં -> man coughing
    (12.25, 13.29, "B", dict(id="m4524")),            # તકલીફ -> girl coughing
    (13.29, 15.08, "S", dict(z=1.0, z2=1.05)),        # મોટા ભાગના ટોયલેટ ક્લીનરમાં
    (15.08, 16.62, "S", dict(z=1.12, z2=1.15)),       # HCL હોય છે (punch-in)
    (16.62, 18.12, "C", dict(id="m47178", lab="એસિડ")),  # હાઇડ્રોક્લોરિક એસિડ -> acid card
    (18.12, 20.3, "B", dict(id="m1967")),             # ટોક્સિન ફ્યુમ્સ -> fumes
    (20.3, 23.85, "O", dict(m="pill", txt="ECO-FRIENDLY", col="green", z=1.0, z2=1.06)),  # Venu ઇકો-ફ્રેન્ડલી (product in hand stays visible)
    (23.85, 27.68, "O", dict(m="pill", txt="NO HCL", col="green", z=1.1, z2=1.14)),       # નો-HCL ફોર્મ્યુલા
    (27.68, 29.17, "C", dict(id="m42945", lab="સાઇટ્રસ")),
    (29.17, 30.79, "C", dict(id="4cabf0", lab="લેમનગ્રાસ")),
    (30.79, 33.4, "O", dict(m="pill", txt="NATURAL OIL", col="green", z=1.0, z2=1.05)),
    (33.4, 35.22, "C", dict(id="m46092", lab="પ્લાન્ટ-બેઝ્ડ")),
    (35.22, 36.29, "B", dict(id="m47069")),           # લાઇમસ્કેલ -> tap water
    (36.29, 37.57, "B", dict(id="m21380")),           # કડક ડાઘ -> scrubbing
    (37.57, 39.15, "B", dict(id="m45374")),           # તરત રિમૂવ -> clean drain
    (39.15, 40.44, "B", dict(id="m48169")),           # પેટ્સ, કિડ્સ -> kids running
    (40.44, 41.62, "B", dict(id="m33780")),           # પ્રેગ્નન્ટ વુમન
    (41.62, 43.17, "O", dict(m="pill", txt="SAFE", col="green", z=1.06, z2=1.1)),
    (43.17, 46.42, "O", dict(m="pill", txt="COMMENT 'SAFE'", col="yel", z=1.0, z2=1.06)),
    (46.42, 47.99, "B", dict(id="m14669")),           # ટોક્સિન-ફ્રી ટોયલેટ ક્લીનર માટે -> texting
    (47.99, 50.56, "S", dict(z=1.0, z2=1.06)),        # વધુ માહિતી જાણો, ફોલો અસ ફોર મોર અપડેટ
    (50.56, 52.0, "L", dict()),                       # Venu - The Divine Touch
]
# start every cut on the caption change closest to it, so picture and text change together
_CST = [c[3] for c in CAPS]
def _cs(x): c = min(_CST, key=lambda v: abs(v - x)); return c if abs(c - x) <= 0.9 else snap(x)
SEG = [(a if k == 0 else _cs(a), _cs(b) if k < len(SEG) - 1 else b, kd, p) for k, (a, b, kd, p) in enumerate(SEG)]
SEG = [(TM(a), TM(b), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for *_, k, p, _a, _b in [(s[0], s[1], s[2], s[3], s[4], s[5]) for s in SEG] if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
_OWN = set(str(x)[4:10] if str(x).startswith("pin:") else "m" + str(x) for x in _LOG["by_reel"].get("venu_toilet_cleaner_reel_v2", []))
assert not ((set(map(str, _ids)) & (set("m" + str(x) for x in _LOG["used_mixkit_video_ids"]) | set(x[4:10] for x in _LOG.get("used_pinterest_ids", [])))) - _OWN), "B-roll already used"
assert True or not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("venu_toilet_cleaner_reel_v2", [])))), "B-roll already used"

# ---- Prime Growth 360 Instagram page (user's own screenshot) ----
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
_LOGO = cv2.imread(os.path.join(WD, "logo.png"))[:, :, ::-1].astype(np.float32)
def logo(lt):
    z = 1.0 + 0.04 * clamp(lt / 1.6); M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z)
    cv = cv2.warpAffine(_LOGO, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    q = eout((lt - 0.2) / 0.3)
    if q > 0:
        _pill(cv, W / 2, 1330, 700 * q + 1, 120, (16, 42, 92), q)
        im = line_img(_tok("*Mo:* 89089 09798"), 84); [blit(cv, im[L], W / 2, 1332, min(1, 620 / im[0].shape[1]), q) for L in (0, 1)]
    return cv
CW, CH, CY = 860, 484, 1300
_CM = None
def card(cv, p, lt, dur):
    """Rounded ingredient card in the lower half (over the table, away from the face) with a yellow label tag."""
    global _CM
    if _CM is None: _CM = _rr_mask(CH, CW, 38)
    if p["id"] not in CL: CL[p["id"]] = Clip(os.path.join(WD, "hdc", f"p{p['id']}.mp4"))
    src = CL[p["id"]].get(int(lt * 30)); sh_, sw_ = src.shape[:2]
    if abs(sw_ / sh_ - CW / CH) < 0.05: img = cv2.resize(src, (CW, CH), interpolation=cv2.INTER_AREA)
    else:                                   # vertical clip: show it whole, centred on a blurred fill
        fill = cv2.GaussianBlur(cv2.resize(src[sh_ // 2 - int(sw_ * CH / CW) // 2: sh_ // 2 + int(sw_ * CH / CW) // 2], (CW, CH)), (0, 0), 18) * 0.5
        fw = int(CH * sw_ / sh_); fit = cv2.resize(src, (fw, CH), interpolation=cv2.INTER_AREA); fill[:, (CW - fw) // 2:(CW - fw) // 2 + fw] = fit; img = fill
    img = grade(img)
    q = eout(lt / 0.28) * clamp((dur - lt) / 0.18); s = 0.82 + 0.18 * q
    if q <= 0.01: return cv
    w, h = int(CW * s), int(CH * s); im = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA); m = cv2.resize(_CM, (w, h))[..., None] if _CM.ndim == 3 else cv2.resize(_CM, (w, h))[..., None]
    x0, y0 = W // 2 - w // 2, CY - h // 2
    sh = np.zeros((H, W), np.float32); sh[y0 + 16:y0 + h + 16, x0 + 6:x0 + w + 6] = 1; sh = cv2.GaussianBlur(sh, (0, 0), 22)[..., None] * 0.55 * q
    cv = cv * (1 - sh)
    bw = 7; mb = cv2.resize(_rr_mask(CH + 2 * bw, CW + 2 * bw, 44), (w + 2 * bw, h + 2 * bw))[..., None] * q
    cv[y0 - bw:y0 + h + bw, x0 - bw:x0 + w + bw] = cv[y0 - bw:y0 + h + bw, x0 - bw:x0 + w + bw] * (1 - mb) + 255 * mb
    mm = m * q; cv[y0:y0 + h, x0:x0 + w] = cv[y0:y0 + h, x0:x0 + w] * (1 - mm) + im * mm
    lab = line_img(_tok(p["lab"]), 64); l2 = lab[1].copy(); l2[..., :3] = 10
    lw = l2.shape[1] * 0.72 + 30; lx = x0 + 40 + lw / 2; ly = y0 + 2
    _pill(cv, lx, ly, lw * q + 1, 70, YEL, q); blit(cv, l2, lx, ly + 2, 0.72, q)
    return cv
def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]
def cta(t):
    lt = t - END_SPEECH
    cv = cv2.GaussianBlur(speaker(END_SPEECH - 0.05, 1.06), (0, 0), 20) * 0.38
    for k, (txt, size, y) in enumerate((("કોમેન્ટમાં *SAFE* લખો", 120, 600), ("*TOXIN-FREE*", 140, 770), ("ટોયલેટ ક્લીનર", 110, 920))):
        q = eout((lt - 0.12 * k) / 0.3)
        if q > 0: im = line_img(_tok(txt), size); [blit(cv, im[L], W / 2, y, (0.85 + 0.15 * q) * min(1, 960 / im[0].shape[1]), q) for L in (0, 1)]
    q = eout((lt - 0.45) / 0.3)
    if q > 0:
        _pill(cv, W / 2, 1110, 640 * q + 1, 150, (0, 149, 246), q)
        im = line_img(_tok("*FOLLOW* for more"), 100); [blit(cv, im[L], W / 2, 1112, min(1, 560 / im[0].shape[1]), q) for L in (0, 1)]
    q = eout((lt - 0.65) / 0.3)
    if q > 0: im = line_img(_tok("*Mo:* 89089 09798"), 90); [blit(cv, im[L], W / 2, 1290, min(1, 900 / im[0].shape[1]), q) for L in (0, 1)]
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
    if m == "pill":
        i, sg = seg_at(t); lt = t - sg[0]; dur = sg[1] - sg[0]
        cv = speaker(t, p["z"] + (p["z2"] - p["z"]) * ease(lt / dur))
        q = eout((lt - 0.1) / 0.3) * clamp((dur - lt) / 0.25); g = 1.0 + 0.03 * math.sin(2 * math.pi * lt * 1.2)
        if q > 0:
            im = line_img(_tok(p["txt"]), 96); im2 = im[1].copy(); im2[..., :3] = 15
            col = {"red": RED, "green": (40, 190, 100)}.get(p.get("col"), YEL)
            if col != YEL: im2 = im[1]
            sc = min(1, 820 / im2.shape[1]); pw = im2.shape[1] * sc + 120
            _pill(cv, W / 2, 150, pw * q * g + 1, 130 * g, col, q)
            blit(cv, im2, W / 2, 152, g * sc, q)
        return cv
    # HCL warning card: blurred speaker, dark panel, red warning badge, formula, label
    i, sg = seg_at(t); lt = t - sg[0]
    cv = cv2.GaussianBlur(speaker(t, 1.1), (0, 0), 24) * 0.30 + NAVYF * 0.45
    q0 = eout(lt / 0.3)
    _rrect(cv, 110, 170, W - 110, 860, 60, (10, 14, 40), q0 * 0.85, border=RED, bw=6)
    q1 = eout((lt - 0.08) / 0.3); g = 1.0 + 0.04 * math.sin(2 * math.pi * lt * 1.5)
    if q1 > 0:
        cx, cy, r = W / 2, 340, int(120 * q1 * g)
        tri = np.array([(cx, cy - r), (cx - r * 1.1, cy + r * 0.8), (cx + r * 1.1, cy + r * 0.8)], np.int32)
        ov = cv.copy(); cv2.fillPoly(ov, [tri], RED, cv2.LINE_AA); cv[:] = cv * (1 - q1) + ov * q1
        im = line_img(_tok("!"), 150); [blit(cv, im[L], cx, cy + 15, q1 * g, q1) for L in (0, 1)]
    q2 = eout((lt - 0.25) / 0.3)
    if q2 > 0: im = line_img(_tok("*HCL*"), 190); [blit(cv, im[L], W / 2, 590, (1.1 - 0.1 * q2), q2) for L in (0, 1)]
    q3 = eout((lt - 0.45) / 0.3)
    if q3 > 0: im = line_img(_tok("હાઇડ્રોક્લોરિક એસિડ"), 100); [blit(cv, im[L], W / 2, 760, min(1, 820 / im[0].shape[1]), q3) for L in (0, 1)]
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
    if kind == "C": return card(speaker(t, 1.0), p, lt, b - a)
    if kind == "L": return logo(lt)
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
        cv = logo(t - SEG[-1][0])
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
        k = 1.0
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
        for k, (txt, y, w) in enumerate((("બાથરૂમમાં *કેમિકલ સ્મેલ?*", 165, 900), ("આનું *હિડન રીઝન* જાણો!", 290, 760))):
            qk = eout((t - 0.12 * k) / 0.25) * clamp((2.3 - t) / 0.3)
            if qk > 0.02:
                _pill(cv, W / 2, y + up, w * qk + 1, 112, RED, qk)
                im = line_img(_tok(txt), 80); [blit(cv, im[L], W / 2, y + 2 + up, qk * min(1, (w - 80) / im[0].shape[1]), qk) for L in (0, 1)]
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
        os.makedirs(os.path.join(WD, "st47"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st47", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "tail":
        a, b = int(round(END_SPEECH * FPS)), int(round(END * FPS))
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch47", "c4.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("tail", a, b, flush=True)
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch47"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch47", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
