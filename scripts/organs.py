"""Procedural 3D-shaded glowing organs (front view) rendered into a torso box.
Coordinates: u across shoulders (0=viewer-left), v shoulder line (0) -> hips (1)."""
import functools, math
import numpy as np, cv2

rng = np.random.default_rng(42)

def _noise(h, w, scales=((8, .5), (24, .3), (64, .2)), seed=0):
    r = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32)
    for s, a in scales:
        n = r.standard_normal((max(2, h // s), max(2, w // s))).astype(np.float32)
        acc += cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC) * a
    return acc / (np.abs(acc).max() + 1e-6)

def _poly(pts, W, H):
    return np.array([[int(u * W), int(v * H)] for u, v in pts], np.int32)

def _smooth_poly(pts, n=200):
    """closed Catmull-Rom through control points"""
    P = np.array(pts, np.float32); out = []
    for i in range(len(P)):
        p0, p1, p2, p3 = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for t in np.linspace(0, 1, n // len(P), endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return out

# organ outlines (u,v) in torso box
LUNG_R = _smooth_poly([(.30, .02), (.40, .05), (.46, .14), (.47, .30), (.46, .44), (.36, .47), (.22, .46), (.15, .40), (.16, .22), (.22, .08)])
LUNG_L = _smooth_poly([(.70, .02), (.60, .05), (.54, .14), (.55, .24), (.62, .30), (.60, .40), (.66, .46), (.78, .46), (.85, .40), (.84, .22), (.78, .08)])
HEART = _smooth_poly([(.49, .25), (.57, .23), (.65, .27), (.68, .35), (.64, .42), (.57, .48), (.52, .46), (.47, .40), (.45, .32)])
LIVER = _smooth_poly([(.14, .47), (.30, .45), (.48, .46), (.62, .48), (.66, .52), (.55, .57), (.42, .63), (.28, .66), (.17, .62), (.12, .55)])
STOMACH = _smooth_poly([(.60, .49), (.70, .46), (.80, .49), (.84, .56), (.80, .63), (.70, .66), (.60, .66), (.54, .63), (.58, .60), (.67, .59), (.73, .56), (.68, .52)])
COLON = [(.30, .93), (.24, .86), (.23, .76), (.27, .70), (.40, .68), (.55, .69), (.70, .69), (.77, .72), (.78, .82), (.75, .92), (.65, .97), (.58, 1.0)]

ORG = {  # base albedo (RGB), glow colour
    "lung": ((205, 90, 95), (255, 120, 80)),
    "heart": ((185, 40, 45), (255, 70, 40)),
    "liver": ((150, 58, 38), (255, 130, 40)),
    "stomach": ((215, 120, 110), (255, 150, 90)),
    "intestine": ((205, 120, 105), (255, 140, 70)),
}

def _shade(mask, albedo, seed, bump=0.35, spec=0.5, gloss=24, tex=0.25):
    m = (mask > 0).astype(np.uint8)
    if m.sum() == 0: return np.zeros(mask.shape + (3,), np.float32)
    d = cv2.distanceTransform(m, cv2.DIST_L2, 5); dm = d.max() + 1e-6
    hgt = np.sqrt(np.clip(1 - (1 - np.clip(d / dm, 0, 1)) ** 2, 0, 1))
    H, W = mask.shape; nz = _noise(H, W, seed=seed); hgt = hgt + nz * bump * 0.08 + _noise(H, W, ((3, 1),), seed + 7) * 0.012
    hgt = cv2.GaussianBlur(hgt, (0, 0), 1.2)
    gy, gx = np.gradient(hgt * dm * 0.9)
    n = np.dstack([-gx, -gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-0.45, -0.55, 0.70]); L /= np.linalg.norm(L)
    diff = np.clip((n * L).sum(2), 0, 1)
    Hv = L + np.array([0, 0, 1]); Hv /= np.linalg.norm(Hv); sp = np.clip((n * Hv).sum(2), 0, 1) ** gloss
    rim = (1 - n[..., 2]) ** 2
    t = 1 + tex * nz
    col = np.array(albedo, np.float32)[None, None] * (0.28 + 0.85 * diff)[..., None] * t[..., None]
    col += 255 * spec * sp[..., None] + np.array([255, 150, 90]) * 0.35 * rim[..., None]
    occl = np.clip(d / (dm * 0.25), 0, 1)[..., None]; col *= 0.55 + 0.45 * occl
    return np.clip(col, 0, 255)

def _vessels(img, mask, start, ang, length, depth, width, col, seed):
    r = np.random.default_rng(seed)
    def br(p, a, l, dpt, w):
        if dpt == 0 or l < 3: return
        q = (p[0] + l * math.cos(a), p[1] + l * math.sin(a))
        cv2.line(img, (int(p[0]), int(p[1])), (int(q[0]), int(q[1])), col, max(1, int(w)), cv2.LINE_AA)
        for s in (-1, 1): br(q, a + s * r.uniform(.25, .6), l * r.uniform(.62, .78), dpt - 1, w * .7)
    br(start, ang, length, depth, width)

@functools.lru_cache(maxsize=8)
def render_set(W, H, organs=("lung", "heart", "liver", "stomach", "intestine"), fatty=0):
    """returns (rgb float32 HxWx3, alpha HxW, glow-source HxWx3, labels dict name->(x,y))"""
    rgb = np.zeros((H, W, 3), np.float32); A = np.zeros((H, W), np.float32); G = np.zeros((H, W, 3), np.float32); LBL = {}
    def put(mask, name, seed, extra=None, **kw):
        nonlocal rgb, A, G
        alb, glow = ORG[name]
        sh = _shade(mask, alb, seed, **kw)
        if extra is not None: extra(sh, mask)
        a = cv2.GaussianBlur((mask > 0).astype(np.float32), (0, 0), 1.5)
        rgb = rgb * (1 - a[..., None]) + sh * a[..., None]; A = np.maximum(A, a)
        G += np.array(glow, np.float32)[None, None] * a[..., None] * 0.6
        ys, xs = np.nonzero(mask); LBL[name] = (float(xs.mean()), float(ys.mean()))
    if "intestine" in organs:   # small intestine coils + colon frame
        m = np.zeros((H, W), np.uint8)
        rows = 5; pts = []
        for k in range(rows):   # serpentine small intestine: wiggly rows joined at alternating ends
            v = .735 + k * .045; xs = np.linspace(.33, .67, 60)
            if k % 2: xs = xs[::-1]
            for j, u in enumerate(xs): pts.append((int(u * W), int((v + .016 * math.sin(j * .9 + k)) * H)))
        tw = int(W * .03)
        cv2.polylines(m, [np.array(pts, np.int32)], False, 255, tw, cv2.LINE_AA)
        cv2.polylines(m, [_poly(COLON, W, H)], False, 255, int(W * .085), cv2.LINE_AA)
        put(m, "intestine", 11, bump=.6, gloss=30)
    if "liver" in organs:
        m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [_poly(LIVER, W, H)], 255)
        def fat(sh, mk):
            if not fatty: return
            r = np.random.default_rng(5); ys, xs = np.nonzero(mk)
            for _ in range(int(420 * fatty)):
                j = r.integers(len(xs)); rr = r.uniform(.004, .012) * W; c = (int(xs[j]), int(ys[j]))
                cv2.circle(sh, c, int(rr), (235, 195, 70), -1, cv2.LINE_AA)
                cv2.circle(sh, (int(c[0] - rr * .3), int(c[1] - rr * .3)), max(1, int(rr * .35)), (255, 245, 190), -1, cv2.LINE_AA)
        put(m, "liver", 21, extra=fat, bump=.5, gloss=40, spec=.6)
    if "stomach" in organs:
        m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [_poly(STOMACH, W, H)], 255)
        put(m, "stomach", 31, bump=.4, gloss=30)
    if "lung" in organs:
        for nm, P, sd, st, ang in (("lung", LUNG_R, 41, (.40, .12), 2.2), ("lung", LUNG_L, 43, (.60, .12), .95)):
            m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [_poly(P, W, H)], 255)
            def ves(sh, mk, st=st, ang=ang, sd=sd):
                v = np.zeros_like(sh); _vessels(v, mk, (st[0] * W, st[1] * H), ang, H * .12, 6, W * .012, (120, 25, 35), sd)
                sh[:] = np.where(v.sum(2, keepdims=True) > 0, sh * .45 + v * .55, sh) * (mk[..., None] > 0)
            put(m, nm, sd, extra=ves, bump=.7, gloss=12, spec=.25, tex=.35)
        # trachea
        m = np.zeros((H, W), np.uint8); cv2.line(m, (int(.5 * W), 0), (int(.5 * W), int(.12 * H)), 255, int(W * .045))
        cv2.line(m, (int(.5 * W), int(.12 * H)), (int(.42 * W), int(.17 * H)), 255, int(W * .03)); cv2.line(m, (int(.5 * W), int(.12 * H)), (int(.58 * W), int(.17 * H)), 255, int(W * .03))
        alb = ORG["lung"]; put(m, "lung", 47, bump=.2)
        LBL["lung"] = (W * .3, H * .25)
    if "heart" in organs:
        m = np.zeros((H, W), np.uint8)
        arch = [(int(W * (.53 + .07 * math.sin(a))), int(H * (.22 - .07 * math.cos(a) * .9))) for a in np.linspace(-0.3, 2.6, 30)]
        cv2.polylines(m, [np.array(arch, np.int32)], False, 255, int(W * .045), cv2.LINE_AA)
        cv2.fillPoly(m, [_poly(HEART, W, H)], 255)
        put(m, "heart", 51, bump=.4, gloss=35, spec=.55)
    return rgb, A, G, LBL

def ribcage(W, H, col=(255, 235, 220)):
    """faint glassy ribs + sternum, returns float alpha-weighted rgb and alpha"""
    m = np.zeros((H, W), np.uint8)
    for k in range(7):
        y = H * (.06 + k * .065)
        for s in (-1, 1):
            pts = [(W * (.5 + s * (.04 + .40 * math.sin(math.pi * x / 2))), y + H * (.10 * x * x + .02 * x)) for x in np.linspace(0, 1, 30)]
            cv2.polylines(m, [np.array(pts, np.int32)], False, 255, max(2, int(W * .022)), cv2.LINE_AA)
    cv2.line(m, (W // 2, int(H * .04)), (W // 2, int(H * .45)), 255, int(W * .035), cv2.LINE_AA)
    a = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 2) * 0.28
    return np.array(col, np.float32)[None, None] * np.ones((H, W, 1), np.float32), a

def composite_xray(cv, box, t, organs=("lung", "heart", "liver", "stomach", "intestine"), fatty=0.0, body_alpha=None,
                   reveal=1.0, pulse_red=0.0, labels=None, vis=1.0, res=512, window=True):
    """cv: float32 HxWx3 frame. box=(x0,y0,x1,y1) torso box in px. body_alpha optional HxW mask to clip to body."""
    x0, y0, x1, y1 = [int(round(v)) for v in box]; bw, bh = x1 - x0, y1 - y0
    if bw < 8 or bh < 8 or vis <= 0: return {}
    RW = res; RH = int(RW * bh / bw); RH = max(64, min(RH, int(res * 1.8)))
    rgb, A, G, LBL = render_set(RW, RH, tuple(organs), round(fatty * 4) / 4)
    rgb = cv2.resize(rgb, (bw, bh)); A = cv2.resize(A, (bw, bh)); G = cv2.resize(G, (bw, bh))
    rc, ra = ribcage(bw, bh)
    # region crop in frame
    Hh, Ww = cv.shape[:2]; xa, ya, xb, yb = max(0, x0), max(0, y0), min(Ww, x1), min(Hh, y1)
    if xa >= xb or ya >= yb: return {}
    sl = (slice(ya - y0, yb - y0), slice(xa - x0, xb - x0))
    rgb, A, G, rc, ra = rgb[sl], A[sl], G[sl], rc[sl], ra[sl]
    # torso x-ray window: soft rounded rect, revealed from top with a scan line
    yy, xx = np.mgrid[ya:yb, xa:xb].astype(np.float32)
    u = (xx - x0) / bw; v = (yy - y0) / bh
    win = np.clip(1 - ((np.abs(u - .5) / .50) ** 3 + (np.abs(v - .52) / .58) ** 3), 0, 1) ** .8 * np.clip(v / .08, 0, 1)
    scan = np.clip((reveal * 1.15 - v) / 0.06, 0, 1)
    if not window: win = np.ones_like(win)
    win = win * scan * vis
    if body_alpha is not None: win = win * body_alpha[ya:yb, xa:xb]
    reg = cv[ya:yb, xa:xb]
    tissue = reg * 0.30 + np.array([70, 18, 12], np.float32) * 0.70        # see-through skin: deep red translucent
    reg2 = reg * (1 - win[..., None] * .85) + tissue * win[..., None] * .85
    reg2 = reg2 * (1 - ra[..., None] * win[..., None]) + rc * ra[..., None] * win[..., None]
    beat = 1 + 0.08 * max(0, math.sin(t * 7.5)) ** 8
    a = (A * win)[..., None]
    org = rgb * beat
    if pulse_red > 0:
        pr = pulse_red * (0.55 + 0.45 * math.sin(t * 9) ** 2)
        org = org * (1 - pr * .4) + np.array([255, 40, 30], np.float32) * pr * .4
    reg2 = reg2 * (1 - a * .96) + org * a * .96
    glow = cv2.GaussianBlur(G * win[..., None], (0, 0), max(4, bw * .03)) * (0.55 + 0.15 * math.sin(t * 3))
    if pulse_red > 0: glow = glow * (1 - pulse_red * .5) + cv2.GaussianBlur(A * win, (0, 0), max(4, bw * .04))[..., None] * np.array([255, 30, 20], np.float32) * pulse_red * .9
    reg2 = reg2 + glow * 0.85
    # scan line
    if reveal < 1.0:
        sv = int((y0 + reveal * 1.15 * bh)) - ya
        if 0 <= sv < reg2.shape[0]:
            line = np.exp(-((np.arange(reg2.shape[0]) - sv) / 6.0) ** 2)[:, None, None] * win.max()
            reg2 = reg2 + line * np.array([120, 255, 230], np.float32) * 0.8 * (np.abs(u - .5) < .5)[..., None]
    cv[ya:yb, xa:xb] = np.clip(reg2, 0, 255)
    return {k: (x0 + p[0] * bw / RW, y0 + p[1] * bh / RH) for k, p in LBL.items()}

def bloom(cv, thr=200, sigma=18, k=0.35):
    b = np.clip(cv - thr, 0, 255); return np.clip(cv + cv2.GaussianBlur(b, (0, 0), sigma) * k, 0, 255)

import onnxruntime as _ort, os as _os
_SEG = None
def body_mask(frame_rgb, out_wh):
    """u2net human segmentation -> float mask resized to out_wh"""
    global _SEG
    if _SEG is None:
        so = _ort.SessionOptions(); so.intra_op_num_threads = 2
        _SEG = _ort.InferenceSession(_os.path.expanduser("~/models/u2net_human_seg.onnx"), so)
    x = cv2.resize(frame_rgb, (320, 320)).astype(np.float32) / 255.
    x = ((x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    m = _SEG.run(None, {_SEG.get_inputs()[0].name: x})[0][0, 0]
    m = (m - m.min()) / (m.max() - m.min() + 1e-6)
    m = cv2.resize(m, out_wh); m = cv2.GaussianBlur(np.clip((m - .3) / .4, 0, 1), (0, 0), 3)
    return m
