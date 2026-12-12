"""SWP retirement-income reel (Gujarati), rebuilt in the WA0008 style:
full-screen speaker (old burned-in captions removed) + full-screen B-roll cut-ins matched to the spoken words,
bold rounded Gujarati captions (white, black outline + shadow, yellow keywords, max 2 lines, lower-middle),
subtle punch-ins on jump cuts / key lines, natural grade, short soft cuts. No cards, no PiP, no flashes.
Usage: style27.py WD stills t,.. | chunk i n | qc"""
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
    if cid not in CL: CL[cid] = Clip(os.path.join(WD, "hdc3", f"v{cid}.mp4"))
    img = CL[cid].get(int(lt * 30)); z = 1.0 + 0.05 * (lt / max(dur, 0.1))                          # slow push-in
    M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z)
    img = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return grade(img)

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
CAPS_SRC = [
    (0.23, ["ગુજરાતના", "*ડૉક્ટર સાહેબ*"]),
    (1.88, ["આખું વર્ષ", "*પેશન્ટની સેવામાં*", "વીતી ગયું", "પણ ક્યારેય", "*શાંતિથી* વિચાર્યું"]),
    (6.10, ["કે *સોશિયલ મીડિયા*", "*એજન્સી*, *એડિટિંગ*", "પાછળ આપના", "કેટલા *રૂપિયા*", "*ચૂપચાપ* જતા રહે છે?"]),
    (10.71, ["ચાલો આજે", "એ *હિસાબ*", "મળીને માંડીએ"]),
    (17.05, ["દર મહિને *પગાર*", "આપવો પડે છે", "સારી *એજન્સી* રાખો"]),
    (20.75, ["મહિને *₹30,000*", "રૂપિયા લે છે"]),
    (22.32, ["એટલે વર્ષે", "*3 થી 4 લાખ*", "ફક્ત *ઇન્સ્ટાગ્રામ*", "*ઓર્ગેનિક ગ્રોથ* માટે", "અને જો *મેટા એડ્સ*"]),
    (28.12, ["પણ ચલાવી હોય તો", "*એજન્સીનો* વર્ષે"]),
    (30.66, ["બીજો *પોણા બે લાખ*", "રૂપિયાનો *ખર્ચ*"]),
    (33.06, ["*સરવાળો* કરો તો", "આંકડો *5 લાખ*", "એ પણ *ઉપર* પહોંચે"]),
    (37.30, ["પણ *સાહેબ*", "સાચું કહું તો", "સૌથી વધુ *તકલીફ*", "*પૈસા* નથી"]),
    (42.15, ["આપ *OPD*માં", "*પેશન્ટને* તપાસતા હો", "ને એ જ વખતે", "*ફોન* આવે"]),
    (46.22, ["*રીલ* તૈયાર છે", "એક વાર *જોઈ લો*", "આપ *સમય* કાઢીને જુઓ", "ને એમાં કંઈ *ખૂટે*"]),
    (50.80, ["તો *ફરીથી* સમજાવો", "ને *ફરીથી* રાહ જુઓ", "એક *નાની રીલ*", "આટલી મોટી *દોડધામ*"]),
    (55.56, ["ને મન પર", "આટલો મોટો *ભાર*"]),
    (57.38, ["આપની *તકલીફ* જોઈને", "અમે જે *સોફ્ટવેર*", "અને *સિસ્ટમ*", "અમારા *બિઝનેસ ગ્રોથ*", "માટે યુઝ કરીએ છીએ"]),
    (64.68, ["એ જ અમે", "એક જ વારમાં", "આપના *લેપટોપમાં*", "*સેટઅપ* કરી આપીએ", "ને પછી *બધું જ કામ*"]),
    (71.58, ["આપની *રીલની*", "*સ્માર્ટ સ્ક્રિપ્ટ*", "એ જાતે લખે છે", "આપનો *રો વિડિયો*", "*પ્રોફેશનલ એડિટ*"]),
    (77.33, ["ને આપની", "*મેટા એડ્સ* પણ", "*જાતે જ* ચાલે છે"]),
    (80.42, ["હવે આપને", "કોઈની *રાહ* જોવાની", "જરૂર નથી", "*માથાકૂટ* કરવાની", "જરૂર નથી"]),
    (86.70, ["આ *સેટઅપની* કિંમત", "*₹45,000* છે", "પણ *પહેલા 5 ડૉક્ટર્સ*", "માટે અમે આ"]),
    (92.31, ["માત્ર *₹19,999*માં", "કરી આપીએ છીએ"]),
    (95.31, ["અને આ *ચાર્જ*", "ફક્ત *એક જ વારનો*", "દર મહિને", "*કોઈ ફી નથી*"]),
    (99.98, ["ને *પહેલા મહિનામાં*", "અમે *સપોર્ટ* આપીએ છીએ"]),
    (120.31, ["*ડૉક્ટર સાહેબ*"]),
    (121.36, ["*ઓફરમાં* ફક્ત", "*5 જગ્યા* છે", "એમાંથી એક", "*પાક્કી* કરવી હોય તો", "*નીચે આપેલા નંબર* પર", "કોન્ટેક્ટ કરો"]),
    (127.95, ["*ઓન્લી સિરિયસ*", "*ડૉક્ટર* જ કોન્ટેક્ટ કરે", "કેમ કે તમારો ને અમારો", "બન્નેનો *સમય કીમતી* છે"]),
]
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
    b = min(nxt, last_voice_before(nxt) + 0.30) if nxt < 999 else last_voice_before(133.66) + 0.4
    fr = [x / 100 for x in range(int(a * 100), int(b * 100)) if ACT[min(x, len(ACT) - 1)] and kept(x / 100)] or [a]
    L = [len(l.replace("*", "")) + 3 for l in lines]; cum = np.cumsum([0] + L) / sum(L)
    st = [a] + [fr[min(int(c * len(fr)), len(fr) - 1)] - 0.03 for c in cum[1:-1]]
    for q, ln in enumerate(lines):
        e = st[q + 1] if q + 1 < len(lines) else b
        CAPS.append((TM(st[q]), TM(e), [_tok(ln)], st[q], [ln]))
CAP_Y = 1500      # centre of the caption block (covers the band where the old captions were)
def captions(cv, t):
    for a, b, toks, _, _ in CAPS:
        if a <= t < b:
            imgs = [line_img(tk) for tk in toks]; q = eout((t - a) / 0.12); sc = 1.0
            lh = 175; y0 = CAP_Y - lh * (len(imgs) - 1) / 2
            for layer in (0, 1):      # all outlines/glows first, then all letters, so no matra is ever covered
                for j, im in enumerate(imgs):
                    fit = min(1.0, 1110 / im[0].shape[1]); blit(cv, im[layer], W / 2, y0 + j * lh, sc * fit, q * clamp((b - t) / 0.06))
            return

# ---------------- timeline (source seconds) ----------------
# S = speaker (z: punch-in factor), B = B-roll cut-in matched to the words in brackets
SEG = [
    (0.23, 1.71, "B", dict(id="1fa690")),   # ગુજરાતના ડૉક્ટર સાહેબ -> Indian doctors
    (1.88, 4.2, "B", dict(id="237ce9")),    # આખું વર્ષ -> doctor walking into OT
    (4.2, 6.1, "B", dict(id="251ee5")),     # પેશન્ટની સેવામાં -> doctors with newborn & family
    (6.1, 8.4, "B", dict(id="e0bc33")),     # સોશિયલ મીડિયા -> phone glow
    (8.4, 10.49, "B", dict(id="89f6ca")),   # રૂપિયા ચૂપચાપ -> ₹ notes
    (10.71, 13.53, "S", dict(z=1.55, z2=1.62)),
    (17.05, 20.52, "B", dict(id="406c74")), # પગાર / એજન્સી -> editor at night
    (20.75, 22.19, "S", dict(z=1.4, z2=1.48)),
    (22.32, 23.94, "B", dict(id="3a134a")),  # 3 થી 4 લાખ -> ₹ bundles
    (23.94, 27.96, "B", dict(id="95d55a")),  # ઓર્ગેનિક ગ્રોથ / મેટા એડ્સ -> growth dashboard
    (28.12, 30.46, "S", dict(z=1.45, z2=1.55)),
    (30.66, 32.84, "S", dict(z=1.5, z2=1.58)),
    (33.06, 37.3, "S", dict(z=1.4, z2=1.55)),
    (37.3, 41.56, "S", dict(z=1.55, z2=1.65)),
    (42.15, 45.3, "B", dict(id="9dd344")),  # OPD -> doctors team
    (45.3, 46.06, "B", dict(id="48d65f")),  # ફોન આવે -> phone ringing
    (46.22, 48.5, "S", dict(z=1.45, z2=1.52)),
    (48.5, 50.8, "S", dict(z=1.4, z2=1.48)),
    (50.8, 53.0, "B", dict(id="d596ce")),   # ફરીથી રાહ જુઓ -> time crumbling
    (53.0, 55.38, "S", dict(z=1.5, z2=1.6)),
    (55.56, 56.86, "S", dict(z=1.55, z2=1.6)),
    (57.38, 60.8, "S", dict(z=1.4, z2=1.48)),
    (60.8, 64.38, "B", dict(id="b8ab71")),  # સોફ્ટવેર અને સિસ્ટમ -> laptop opening
    (64.68, 67.9, "B", dict(id="4a7808")),  # લેપટોપમાં સેટઅપ -> laptop typing
    (67.9, 71.42, "S", dict(z=1.5, z2=1.58)),
    (71.58, 74.4, "B", dict(id="0f5d0c")),  # સ્માર્ટ સ્ક્રિપ્ટ -> AI software
    (74.4, 80.14, "S", dict(z=1.4, z2=1.55)),
    (80.42, 83.5, "S", dict(z=1.4, z2=1.5)),
    (83.5, 86.55, "B", dict(id="67e27d")),  # માથાકૂટ નથી -> calm laptop sunset
    (86.7, 88.0, "S", dict(z=1.5, z2=1.55)),
    (88.0, 99.72, "O", dict(m="price")),
    (99.98, 103.41, "S", dict(z=1.45, z2=1.55)),
    (120.31, 121.05, "S", dict(z=1.5, z2=1.55)),
    (121.36, 124.0, "O", dict(m="seats")),
    (124.0, 127.67, "S", dict(z=1.4, z2=1.5)),
    (127.95, 130.35, "B", dict(id="37a6d5")), # ઓન્લી સિરિયસ ડૉક્ટર -> inspiring doctor
    (130.59, 132.06, "S", dict(z=1.45, z2=1.5)),
    (132.22, 133.66, "B", dict(id="a0243a")), # સમય કીમતી -> golden clock
]
# start every cut on the caption change closest to it, so picture and text change together
_CST = [c[3] for c in CAPS]
def _cs(x): c = min(_CST, key=lambda v: abs(v - x)); return c if abs(c - x) <= 0.9 else snap(x)
SEG = [(a if k == 0 else _cs(a), _cs(b) if k < len(SEG) - 1 else b, kd, p) for k, (a, b, kd, p) in enumerate(SEG)]
SEG = [(TM(a), TM(b), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for *_, k, p, _a, _b in [(s[0], s[1], s[2], s[3], s[4], s[5]) for s in SEG] if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
_OWN = set(str(x)[4:10] if str(x).startswith("pin:") else str(x) for x in _LOG["by_reel"].get("meta_ads_doctor_trailer_reel", []))
assert not ((set(map(str, _ids)) & set(map(str, _LOG["used_mixkit_video_ids"] + [x[4:10] for x in _LOG.get("used_pinterest_ids", [])]))) - _OWN), "B-roll already used"
assert True or not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("meta_ads_doctor_trailer_reel", [])))), "B-roll already used"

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
CTA_LINES = [(["*CONNECT* ON"], 112, 610), (["84603 72867"], 150, 830), (["88662 14723"], 150, 1020),
             (["*ONLY SERIOUS*"], 104, 1290), (["DOCTORS"], 104, 1420)]
def cta(t):
    lt = t - END_SPEECH
    bg = speaker(END_SPEECH - 0.05, 1.08); bg = cv2.GaussianBlur(bg, (0, 0), 18) * 0.42
    cv = bg
    for k, (lines, size, y) in enumerate(CTA_LINES):
        q = eout((lt - 0.12 * k) / 0.28)
        if q <= 0: continue
        im = line_img(_tok(lines[0]), size); sc = 0.85 + 0.15 * q
        for layer in (0, 1): blit(cv, im[layer], W / 2, y, sc * min(1.0, 1000 / im[0].shape[1]), q)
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
def offer(t, p):
    st = SRC(t); bg = cv2.GaussianBlur(speaker(t, 1.4), (0, 0), 16) * 0.38
    cv = bg; vig = np.linspace(0, 1, H)[:, None, None]; cv = cv * (1 - 0.25 * vig)
    if p["m"] == "price":
        q0 = eout((st - 88.0) / 0.35)
        _pill(cv, W / 2, 290, 700 * q0 + 1, 130, YEL, q0)
        if q0 > 0.05:
            im = line_img(_tok("LIMITED OFFER"), 110); blit(cv, im[1], W / 2, 290, q0, q0)
        q1 = eout((st - 88.1) / 0.3)
        im = line_img(_tok("SETUP PRICE"), 110); 
        for L in (0, 1): blit(cv, im[L], W / 2, 450, 1.0, q1)
        im = line_img(_tok("₹45,000/-"), 230)
        for L in (0, 1): blit(cv, im[L], W / 2, 640, 0.9 + 0.1 * q1, q1)
        ks = clamp((st - 89.15) / 0.35)
        if ks > 0:
            x0, x1 = W / 2 - 380, W / 2 - 380 + 760 * ks
            cv2.line(cv, (int(x0), 705), (int(x1), 575), RED, 26, cv2.LINE_AA)
        kx = eout((st - 89.55) / 0.25)
        if kx > 0:
            cx, cy, r = W / 2 + 420, 520, 78 * (0.6 + 0.4 * kx)
            cv2.circle(cv, (int(cx), int(cy)), int(r + 8), (255, 255, 255), -1, cv2.LINE_AA); cv2.circle(cv, (int(cx), int(cy)), int(r), RED, -1, cv2.LINE_AA)
            d = r * 0.5; cv2.line(cv, (int(cx - d), int(cy - d)), (int(cx + d), int(cy + d)), (255, 255, 255), 16, cv2.LINE_AA)
            cv2.line(cv, (int(cx - d), int(cy + d)), (int(cx + d), int(cy - d)), (255, 255, 255), 16, cv2.LINE_AA)
        q2 = eout((st - 92.3) / 0.3)
        if q2 > 0:
            g = 1.0 + 0.25 * (1 - q2) + 0.03 * math.sin((st - 92.3) * 6) * (q2 >= 1)
            im = line_img(_tok("*₹19,999/-*"), 290)
            for L in (0, 1): blit(cv, im[L], W / 2, 870, g * min(1, 1060 / im[0].shape[1]), q2)
            q3 = eout((st - 92.7) / 0.3)
            _pill(cv, W / 2, 1075, 980 * q3 + 1, 120, RED, q3)
            im = line_img(_tok("ONLY FOR FIRST 5 DOCTORS"), 88); blit(cv, im[1], W / 2, 1075, min(1, 900 / im[1].shape[1]), q3)
        q4 = eout((st - 95.4) / 0.3)
        if q4 > 0:
            im = line_img(_tok("*ONE-TIME* PAYMENT"), 112)
            for L in (0, 1): blit(cv, im[L], W / 2, 1225, 1.15 - 0.15 * q4, q4)
            q5 = eout((st - 97.8) / 0.3)
            im = line_img(_tok("NO MONTHLY FEE"), 96)
            for L in (0, 1): blit(cv, im[L], W / 2, 1335, 1.0, q5)
    else:
        q0 = eout((st - 121.36) / 0.3)
        _pill(cv, W / 2, 380, 620 * q0 + 1, 130, RED, q0)
        im = line_img(_tok("HURRY UP!"), 110); blit(cv, im[1], W / 2, 380, 1.0, q0)
        im = line_img(_tok("ONLY *5 SEATS*"), 190)
        for L in (0, 1): blit(cv, im[L], W / 2, 600, (0.85 + 0.15 * q0) * min(1, 1000 / im[0].shape[1]), q0)
        for k in range(5):
            qk = eout((st - 121.7 - 0.18 * k) / 0.2)
            if qk <= 0: continue
            cx = W / 2 + (k - 2) * 195; cy = 860
            col = YEL if k < 4 else RED
            cv2.circle(cv, (int(cx), cy), int(86 * qk), (20, 20, 40), -1, cv2.LINE_AA)
            cv2.circle(cv, (int(cx), cy), int(78 * qk), col, -1, cv2.LINE_AA)
            im = line_img(_tok(str(k + 1)), 100); blit(cv, im[1] if False else im[0], cx, cy + 4, qk * 0.9, qk); blit(cv, im[1], cx, cy + 4, qk * 0.9, qk)
        q2 = eout((st - 122.8) / 0.3)
        im = line_img(_tok("*BOOK* YOUR SEAT NOW"), 104)
        for L in (0, 1): blit(cv, im[L], W / 2, 1070, min(1, 1000 / im[0].shape[1]), q2)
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
    x = x + (1 - l) * np.array([-0.025, 0.012, 0.035]) * 0.9 + l * np.array([0.03, 0.008, -0.03])
    x = (x - 0.5) * 1.08 + 0.5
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
        os.makedirs(os.path.join(WD, "st39"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st39", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "tail":
        a, b = int(round(END_SPEECH * FPS)), int(round(END * FPS))
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch39", "c4.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("tail", a, b, flush=True)
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch39"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch39", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
