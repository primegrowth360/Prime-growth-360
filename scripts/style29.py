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
CAP_SIZE = 135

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
END = round(TM(99.0), 2)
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
    (0.30, ["*મિત્રો* જો તમારે"]),
    (1.90, ["*ધંધાને* ખૂબ", "આગળ *વધારવો* હોય ને"]),
    (3.85, ["તો *ત્રણ ટીપ્સ* આપીશ"]),
    (5.23, ["જો *અપ્લાય* કરી લીધી"]),
    (7.18, ["તો ચોક્કસ *100 ટકા*"]),
    (8.50, ["તમારો *બિઝનેસ*", "આગળ વધવાનો છે"]),
    (10.22, ["તમારી *દુકાન*"]),
    (11.18, ["*ફેક્ટરી*"]),
    (11.66, ["કે *ઓફિસમાં* તમે જાઓ"]),
    (13.79, ["ત્યારે એકદમ *બ્રાન્ડેડ*"]),
    (15.67, ["અને *નવા કપડાં*", "પહેરીને જવાનું"]),
    (18.00, ["તમારા *શૂઝ*"]),
    (19.23, ["એકદમ *બ્રાન્ડેડ* અને"]),
    (21.05, ["*ક્વોલિટીવાળા* શૂઝ", "હોવા જોઈએ"]),
    (22.85, ["સાથે *પોલિશ* કરેલા", "પણ હોવા જોઈએ"]),
    (25.20, ["તમારી *બ્રીફકેસ*"]),
    (26.37, ["એકદમ *બ્રાન્ડેડ*", "હોવી જોઈએ"]),
    (28.21, ["અને *પરફ્યુમ*"]),
    (29.23, ["આ *ચાર વસ્તુ* તમે જો", "મિત્રો *અપ્લાય* કરી લીધી ને"]),
    (32.22, ["અને *એક મહિના* પછી"]),
    (33.27, ["તમારા બિઝનેસનું", "ગયા મહિનાનું *સેલ્સ*"]),
    (35.20, ["અને આ મહિનાના", "*સેલ્સમાં*"]),
    (37.58, ["*ફરક* જોઈ લેજો"]),
    (39.99, ["*રીઝન* સિમ્પલ છે", "મિત્રો"]),
    (41.76, ["કે જ્યારે તમે *નવા કપડાં*"]),
    (42.90, ["*નવા શૂઝ* અને", "*નવી બ્રીફકેસ*"]),
    (44.76, ["અને *પરફ્યુમ* સાથે"]),
    (45.91, ["જ્યારે તમે બિઝનેસ", "કરવા માટે જાઓ છો ને"]),
    (48.30, ["ત્યારે *મા સરસ્વતી*"]),
    (49.28, ["અને *મા લક્ષ્મીજી*"]),
    (50.60, ["તમારા પર *કૃપા* કરશે"]),
    (52.07, ["અને એની *કૃપાથી*"]),
    (53.20, ["તમારો *બિઝનેસ*", "આગળ વધે છે"]),
    (54.92, ["*કસ્ટમર* સાથેનો"]),
    (55.79, ["તમારો *વ્યવહાર*", "બદલાઈ જાય છે"]),
    (57.39, ["તમારા પહેરેલા", "*નવા કપડાંથી*"]),
    (59.19, ["*બોલવામાં* ફરક", "પડી જાય"]),
    (60.37, ["તમારો *કોન્ફિડન્સ*", "વધી જશે"]),
    (62.07, ["અને આ બધા જ", "કારણોથી"]),
    (63.95, ["તમારો *બિઝનેસ* વધી જશે"]),
    (65.16, ["તો તમે પણ જો", "*આવું* ના કરતા હો ને"]),
    (67.07, ["*આજથી જ* અપ્લાય", "કરી લેજો"]),
    (68.25, ["*થેન્ક યુ*"]),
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
for k, (s, lines) in enumerate(CAPS_SRC):
    a = snap(s); nxt = snap(CAPS_SRC[k + 1][0]) if k + 1 < len(CAPS_SRC) else 99.0
    b = min(nxt, last_voice_before(nxt) + 0.35) if nxt < 99 else last_voice_before(69.4) + 0.4
    toks = [tuple((m.group(1), True) if m.group(1) else (m.group(2), False) for m in re.finditer(r"\*([^*]+)\*|(\S+)", ln)) for ln in lines]
    CAPS.append((TM(a), TM(b), toks, s, lines))
CAP_Y = 1480      # centre of the caption block (covers the band where the old captions were)
def captions(cv, t):
    for a, b, toks, _, _ in CAPS:
        if a <= t < b:
            imgs = [line_img(tk) for tk in toks]; q = eout((t - a) / 0.12); sc = 0.92 + 0.08 * q
            lh = 175; y0 = CAP_Y - lh * (len(imgs) - 1) / 2
            for layer in (0, 1):      # all outlines/glows first, then all letters, so no matra is ever covered
                for j, im in enumerate(imgs):
                    fit = min(1.0, 1110 / im[0].shape[1]); blit(cv, im[layer], W / 2, y0 + j * lh, sc * fit, q * clamp((b - t) / 0.06))
            return

# ---------------- timeline (source seconds) ----------------
# S = speaker (z: punch-in factor), B = B-roll cut-in matched to the words in brackets
SEG = [
    (0.00, 1.90, "S", dict(z=1.06)),                   # મિત્રો જો તમારે
    (1.90, 3.85, "B", dict(id=42643)),                 # [ધંધાને ખૂબ આગળ વધારવો] business growth presentation
    (3.85, 7.18, "S", dict(z=1.06, z2=1.14)),          # ત્રણ ટીપ્સ… અપ્લાય
    (7.18, 10.22, "B", dict(id=308)),                  # [100 ટકા બિઝનેસ આગળ] growth analytics on laptop
    (10.22, 11.18, "B", dict(id=4147)),                # [દુકાન] market shops
    (11.18, 11.66, "B", dict(id=15596)),               # [ફેક્ટરી] factory building
    (11.66, 13.79, "B", dict(id=4804)),                # [ઓફિસમાં] office
    (13.79, 15.67, "S", dict(z=1.12)),                 # એકદમ બ્રાન્ડેડ
    (15.67, 18.00, "B", dict(id=35382)),               # [નવા કપડાં] clothes rack
    (18.00, 21.05, "B", dict(id=35875)),               # [શૂઝ એકદમ બ્રાન્ડેડ] formal shoes in store
    (21.05, 22.85, "S", dict(z=1.08)),                 # ક્વોલિટીવાળા શૂઝ
    (22.85, 25.20, "B", dict(id=35369)),               # [પોલિશ કરેલા] polished shoes
    (25.20, 28.21, "B", dict(id=46277)),               # [બ્રીફકેસ] businessman with briefcase
    (28.21, 29.23, "B", dict(id=21694)),               # [પરફ્યુમ] perfume spray
    (29.23, 32.22, "S", dict(z=1.06, z2=1.14)),        # ચાર વસ્તુ… અપ્લાય
    (32.22, 35.20, "B", dict(id=17412)),               # [એક મહિના પછી] marking calendar
    (35.20, 37.58, "B", dict(id=4835)),                # [સેલ્સમાં] sales reports
    (37.58, 41.76, "S", dict(z=1.08, z2=1.12)),        # ફરક જોઈ લેજો / રીઝન સિમ્પલ
    (41.76, 44.76, "B", dict(id=23249)),               # [નવા કપડાં, શૂઝ, બ્રીફકેસ] clothing store
    (44.76, 45.91, "B", dict(id=25334)),               # [પરફ્યુમ સાથે] perfume shop
    (45.91, 48.30, "S", dict(z=1.06)),                 # બિઝનેસ કરવા જાઓ
    (48.30, 52.07, "B", dict(id=41731)),               # [મા સરસ્વતી, મા લક્ષ્મીજી, કૃપા] lamps
    (52.07, 54.92, "S", dict(z=1.06, z2=1.1)),         # એની કૃપાથી બિઝનેસ
    (54.92, 57.39, "B", dict(id=51216)),               # [કસ્ટમર… વ્યવહાર] saleswoman with customer
    (57.39, 60.37, "S", dict(z=1.08)),                 # નવા કપડાંથી બોલવામાં ફરક
    (60.37, 62.07, "B", dict(id=4805)),                # [કોન્ફિડન્સ] confident businessman
    (62.07, 63.95, "S", dict(z=1.1)),                  # આ બધા જ કારણોથી
    (63.95, 65.16, "B", dict(id=4630)),                # [બિઝનેસ વધી જશે] businessman celebrating in office
    (65.16, 69.44, "S", dict(z=1.06, z2=1.12)),        # તો તમે પણ… આજથી જ અપ્લાય… થેન્ક યુ
]
SEG = [(TM(snap(a)), TM(snap(b)), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for *_, k, p, _a, _b in [(s[0], s[1], s[2], s[3], s[4], s[5]) for s in SEG] if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(map(int, _LOG["used_mixkit_video_ids"])) - set(_LOG["by_reel"].get("business_branded_look_reel", [])))), "B-roll already used"

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]
def render(t):
    i, (a, b, kind, p, _, _) = seg_at(t); lt = t - a; prog = lt / max(b - a, 1e-3)
    if kind == "S":
        z = p["z"] + (p.get("z2", p["z"]) - p["z"]) * ease(prog)
        cv = speaker(t, z)
    else:
        cv = broll(p["id"], lt, b - a)
    # subtle cinematic cut: 5-frame soft dip + tiny settle-zoom at the start of each segment
    if i > 0 and lt < 0.17:
        q = lt / 0.17; cv = cv * (0.82 + 0.18 * ease(q))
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
            segk = [x for x in SEG if x[0] <= a + 0.01 < x[1]]; vis = (f"B-roll v{segk[0][3]['id']}" if segk and segk[0][2] == "B" else "speaker")
            print(f"{a:6.2f}-{b:6.2f}  src {s:5.2f}  {' / '.join(l.replace('*','') for l in lines):40s} | {vis}")
    elif MODE == "stills":
        os.makedirs(os.path.join(WD, "st29"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st29", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch29"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch29", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
