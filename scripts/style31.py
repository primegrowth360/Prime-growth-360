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
END_SPEECH = round(TM(99.0), 2); CTA_LEN = 3.2; END = round(END_SPEECH + CTA_LEN, 2)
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
    (0.84, ["મોટો મોટો", "*પ્રશ્ન* હોય", "એ છે *એડિટિંગનો*"]),
    (3.565, ["હું છું", "*અમિત મકવાણા*"]),
    (5.365, ["મારી કંપનીનું", "નામ છે", "*વતન આઈસ પોપ્સ*"]),
    (8.015, ["અમે *મેન્યુફેક્ચરિંગનું*", "કામ કરીએ છીએ"]),
    (10.545, ["અને મને *રીલ્સ*", "ઉતારી તો", "દેતો હતો"]),
    (13.14, ["પણ *રીલ્સ એડિટ*", "કરતાં", "*નહોતી આવડતી*"]),
    (15.435, ["અને *એડિટ*", "કોઈ માણસો", "પાસે કરાવીએ", "તો મને એ", "*ગમતી નહોતી*", "એડિટિંગ કરેલી"]),
    (20.045, ["પછી મને", "એક *ફ્રેન્ડ* થ્રુ"]),
    (21.935, ["*પ્રાઈમ ગ્રોથ 360*", "નો *કોન્ટેક્ટ* થયો"]),
    (24.895, ["એ લોકોએ મને", "*સોફ્ટવેર*", "ઇન્સ્ટોલ કરાવ્યું"]),
    (27.645, ["જે તે કરીને", "ત્યારે મારે"]),
    (29.485, ["*એડિટિંગ* બાબતે"]),
    (30.845, ["જે જૂનું", "*એડિટિંગ* કરતા", "હતા લોકો", "તેના કરતાં", "*દસ ગણું*", "સારું"]),
    (35.235, ["અને *વેરી બેસ્ટ*", "*એડિટિંગ*", "થઈ જાય છે"]),
    (38.005, ["અને એડિટિંગની", "*પરેશાની*", "મારા માટે", "*ઝીરો* થઈ ગઈ"]),
    (43.805, ["તો તમે પણ", "*એડિટિંગ* બાબતે", "અટવાતા હો"]),
    (45.835, ["અને એડિટિંગ પાછળ", "*લાખો રૂપિયાનો*", "ખર્ચો કરતા હો"]),
    (49.695, ["તો એકવાર", "*પ્રાઈમ ગ્રોથ 360*", "નો *કોન્ટેક્ટ* કરો"]),
    (53.105, ["કારણ કે મને", "એનાથી", "*ખૂબ ફાયદો*", "થયો છે"]),
    (56.315, ["તમે એકવાર", "*જરૂર ટ્રાય*", "કરજો"]),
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
    a = snap(s0); nxt = snap(CAPS_SRC[k + 1][0]) if k + 1 < len(CAPS_SRC) else 99.0
    b = min(nxt, last_voice_before(nxt) + 0.30) if nxt < 99 else last_voice_before(58.7) + 0.4
    fr = [x / 100 for x in range(int(a * 100), int(b * 100)) if ACT[min(x, len(ACT) - 1)] and kept(x / 100)] or [a]
    L = [len(l.replace("*", "")) + 3 for l in lines]; cum = np.cumsum([0] + L) / sum(L)
    st = [a] + [fr[min(int(c * len(fr)), len(fr) - 1)] - 0.03 for c in cum[1:-1]]
    for q, ln in enumerate(lines):
        e = st[q + 1] if q + 1 < len(lines) else b
        CAPS.append((TM(st[q]), TM(e), [_tok(ln)], st[q], [ln]))
CAP_Y = 1270      # centre of the caption block (covers the band where the old captions were)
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
    (0.00, 3.565, "S", dict(z=1.0, z2=1.08)),
    (3.565, 5.365, "S", dict(z=1.1)),
    (5.365, 8.015, "B", dict(id="732c1a")),  # વતન આઈસ પોપ્સ (Pinterest: popsicle line)
    (8.015, 10.545, "B", dict(id="841726")),  # મેન્યુફેક્ચરિંગ (Pinterest: filling popsicle moulds)
    (10.545, 11.69, "S", dict(z=1.0, z2=1.04)),
    (11.69, 13.14, "B", dict(id="378bf1")),  # રીલ્સ ઉતારી (Pinterest: filming with phone)
    (13.14, 15.435, "B", dict(id=25585)),    # રીલ્સ એડિટ નહોતી આવડતી
    (15.435, 17.4, "S", dict(z=1.08)),
    (17.4, 20.045, "B", dict(id=25575)),     # ગમતી નહોતી
    (20.045, 21.935, "B", dict(id=4537)),    # ફ્રેન્ડ
    (21.935, 24.895, "S", dict(z=1.05, z2=1.13)),
    (24.895, 27.645, "B", dict(id="69373b")),  # સોફ્ટવેર (Pinterest: editing app)
    (27.645, 30.845, "S", dict(z=1.0)),
    (30.845, 32.85, "B", dict(id=41273)),    # જૂનું એડિટિંગ
    (32.85, 35.235, "S", dict(z=1.1, z2=1.15)),
    (35.235, 38.005, "B", dict(id=44054)),   # વેરી બેસ્ટ એડિટિંગ
    (38.005, 43.805, "B", dict(id=41205)),   # પરેશાની ઝીરો
    (43.805, 49.695, "S", dict(z=1.0, z2=1.08)),
    (49.695, 51.64, "S", dict(z=1.12)),
    (51.64, 53.105, "B", dict(id=30009)),   # કોન્ટેક્ટ કરો
    (53.105, 58.70, "S", dict(z=1.04, z2=1.12)),
]
SEG = [(TM(snap(a)), TM(snap(b)), k, p, a, b) for a, b, k, p in SEG]; SEG[0] = (0.0,) + SEG[0][1:]; SEG[-1] = SEG[-1][:1] + (END,) + SEG[-1][2:]
_ids = [p["id"] for *_, k, p, _a, _b in [(s[0], s[1], s[2], s[3], s[4], s[5]) for s in SEG] if "id" in p]
_LOG = json.load(open("/home/user/Prime-growth-360/.claude/skills/unique-broll/broll_used.json"))
assert len(_ids) == len(set(_ids)), "duplicate B-roll"
assert not (set(_ids) & (set(_LOG["used_mixkit_video_ids"]) - set(_LOG["by_reel"].get("vatan_ice_pops_testimonial_reel", [])))), "B-roll already used"

def seg_at(t):
    for i, s in enumerate(SEG):
        if s[0] <= t < s[1]: return i, s
    return len(SEG) - 1, SEG[-1]
CTA_LINES = [(["*CONNECT* ON"], 112, 610), (["84603 72867"], 150, 830), (["88662 14723"], 150, 1020),
             (["*ONLY SERIOUS*"], 104, 1290), (["BUSINESS OWNERS"], 104, 1420)]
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
def render(t):
    if t >= END_SPEECH: return cta(t)
    i, (a, b, kind, p, _, _) = seg_at(t); lt = t - a; prog = lt / max(b - a, 1e-3)
    if kind == "S":
        z = p["z"] + (p.get("z2", p["z"]) - p["z"]) * ease(prog)
        cv = speaker(t, z)
    else:
        cv = broll(p["id"], lt, b - a)
    # subtle cinematic cut: 5-frame soft dip + tiny settle-zoom at the start of each segment
    if i > 0 and lt < 0.10:
        q = lt / 0.10; cv = cv * (0.82 + 0.18 * ease(q))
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
        os.makedirs(os.path.join(WD, "st31"), exist_ok=True)
        for x in sys.argv[3].split(","):
            t = float(x); cv2.imwrite(os.path.join(WD, "st31", f"{t:06.2f}.jpg"), frame(t)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])
    elif MODE == "tail":
        a, b = int(round(END_SPEECH * FPS)), int(round(END * FPS))
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch31", "c4.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("tail", a, b, flush=True)
    elif MODE == "chunk":
        i, n = int(sys.argv[3]), int(sys.argv[4]); total = int(round(END * FPS)); a, b = total * i // n, total * (i + 1) // n
        os.makedirs(os.path.join(WD, "ch31"), exist_ok=True)
        pp = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", os.path.join(WD, "ch31", f"c{i}.mp4")], stdin=subprocess.PIPE)
        for f in range(a, b): pp.stdin.write(frame(f / FPS).tobytes())
        pp.stdin.close(); pp.wait(); print("done", i, flush=True)
