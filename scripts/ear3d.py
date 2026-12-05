"""Procedural 3D inner-ear + brain renderer (sphere-swept tubes, perspective camera, glow).
Used for the 'sound -> ear -> cochlea -> nerve -> brain' medical animation shots."""
import math, functools
import numpy as np, cv2

def bloom(cv, thr=170, sigma=22, k=0.6):
    hi = np.clip(cv - thr, 0, None)
    g = cv2.GaussianBlur(hi, (0, 0), sigma) + cv2.GaussianBlur(hi, (0, 0), sigma * 3) * 0.6
    return np.clip(cv + g * k, 0, 255)

@functools.lru_cache(maxsize=512)
def sprite(r):
    """shaded sphere: returns (shade HxW, alpha HxW) float32"""
    r = max(1, int(r)); n = 2 * r + 3
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); cx = cy = n / 2 - 0.5
    dx = (xx - cx) / r; dy = (yy - cy) / r; d2 = dx * dx + dy * dy
    a = np.clip((1.0 - np.sqrt(d2)) * r + 0.5, 0, 1)
    nz = np.sqrt(np.clip(1 - d2, 0, 1)); L = np.array([-0.45, -0.6, 0.66]); L /= np.linalg.norm(L)
    lam = np.clip(dx * L[0] + dy * L[1] + nz * L[2], 0, 1)
    h = np.array([-0.3, -0.4, 1.0]); h /= np.linalg.norm(h)
    spec = np.clip(dx * h[0] + dy * h[1] + nz * h[2], 0, 1) ** 28
    rim = (1 - nz) ** 2.5
    shade = 0.22 + 0.78 * lam + rim * 0.55
    return shade.astype(np.float32), a.astype(np.float32), spec.astype(np.float32)

def draw_sphere(cv, x, y, r, col, op=1.0, glow=0.0):
    sh, a, sp = sprite(int(round(r)))
    n = sh.shape[0]; x0 = int(round(x)) - n // 2; y0 = int(round(y)) - n // 2
    H, W = cv.shape[:2]
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + n), min(H, y0 + n)
    if xa >= xb or ya >= yb: return
    s = sh[ya - y0:yb - y0, xa - x0:xb - x0, None]; al = a[ya - y0:yb - y0, xa - x0:xb - x0, None] * op
    p = sp[ya - y0:yb - y0, xa - x0:xb - x0, None]
    c = np.asarray(col, np.float32) * (s + glow) + p * 255 * 0.85
    cv[ya:yb, xa:xb] = cv[ya:yb, xa:xb] * (1 - al) + c * al

# ---------------- geometry (world units) ----------------
def _tube(pts, r0, r1, col, kind, n_per=1.0):
    out = []
    pts = np.asarray(pts, np.float32); seg = np.linalg.norm(np.diff(pts, axis=0), axis=1); L = np.concatenate([[0], np.cumsum(seg)])
    m = max(2, int(L[-1] / (min(r0, r1) * 0.45 / n_per)))
    for s in np.linspace(0, 1, m):
        p = np.array([np.interp(s * L[-1], L, pts[:, k]) for k in range(3)])
        out.append((p, r0 + (r1 - r0) * s, col, kind, s))
    return out

def build():
    G = []
    # ear canal (skin, translucent) with a gentle S-bend, ending at the ear drum
    t = np.linspace(0, 1, 30)
    canal = np.stack([-6.5 + 4.6 * t, 0.35 * np.sin(t * math.pi * 1.2), 0.25 * np.sin(t * math.pi)], 1)
    G += _tube(canal, 0.62, 0.5, (235, 150, 135), "canal")
    # ear drum (disc of small spheres)
    for rr in np.linspace(0, 0.62, 9):
        for a in np.linspace(0, 2 * math.pi, max(1, int(rr * 40)), endpoint=False):
            G.append((np.array([-1.85, rr * math.cos(a), rr * math.sin(a)]), 0.075, (255, 215, 190), "drum", rr))
    # ossicles (3 tiny bones)
    G += _tube([[-1.75, 0.15, 0.0], [-1.55, 0.55, 0.05], [-1.35, 0.6, 0.0]], 0.17, 0.12, (250, 240, 220), "bone")
    G += _tube([[-1.35, 0.6, 0.0], [-1.2, 0.3, 0.0], [-1.05, 0.15, 0.0]], 0.12, 0.10, (250, 240, 220), "bone")
    # vestibule
    G.append((np.array([-0.9, 0.1, 0.0]), 0.42, (250, 150, 100), "vest", 0.0))
    # semicircular canals (3 orthogonal loops)
    for k, (u, v) in enumerate((((1, 0, 0), (0, 1, 0)), ((0, 1, 0), (0, 0, 1)), ((1, 0, 0), (0, 0, 1)))):
        c = np.array([-0.75, 1.05, 0.0]) + np.array([(-0.2, 0, 0.1), (0, 0.1, -0.35), (0.2, -0.05, 0.3)][k])
        ang = np.linspace(-0.2, 2 * math.pi - 0.9, 60)
        loop = [c + 0.75 * (math.cos(a) * np.array(u) + math.sin(a) * np.array(v)) for a in ang]
        G += _tube(loop, 0.13, 0.13, (250, 165, 110), "canal3")
    # cochlea: 2.6-turn conical spiral (snail)
    s = np.linspace(0, 1, 260); th = s * 2.6 * 2 * math.pi
    R = 1.15 * (1 - 0.8 * s); ctr = np.array([0.35, -1.05, 0.0])
    spiral = np.stack([ctr[0] + R * np.cos(th + math.pi), ctr[1] + R * np.sin(th + math.pi), ctr[2] + 1.5 * s ** 0.8], 1)
    spiral[:, 0] -= 0.0
    lead = np.array([[-0.85, -0.1, 0.0], [-0.75, -0.6, 0.0], spiral[0]])
    G += _tube(lead, 0.3, 0.27, (250, 140, 95), "coch")
    for i, it in enumerate(_tube(spiral, 0.27, 0.08, (250, 140, 95), "coch")):
        G.append((it[0], it[1], it[2], "coch", it[4]))
    # auditory nerve -> brain (long, thin)
    nerve = np.array([[0.35, -1.05, -0.2], [1.6, -0.6, -0.6], [3.2, 0.6, -1.0], [5.2, 2.6, -0.8], [6.6, 3.9, -0.2]])
    tt = np.linspace(0, 1, 120); nv = np.stack([np.interp(tt, np.linspace(0, 1, len(nerve)), nerve[:, k]) for k in range(3)], 1)
    nv = cv2.GaussianBlur(nv.reshape(-1, 1, 3), (1, 21), 0).reshape(-1, 3) if False else nv
    G += _tube(nv, 0.16, 0.10, (110, 200, 255), "nerve")
    return G
GEO = build()

def brain_points(n=9000, seed=3):
    r = np.random.default_rng(seed); P = []
    while len(P) < n:
        v = r.standard_normal(3); v /= np.linalg.norm(v); x, y, z = v
        fold = math.sin(7 * x + 2.2 * math.sin(4 * y + 1.3 * z)) * math.cos(6 * y + 2.0 * math.sin(5 * z + x)) + 0.4 * math.sin(11 * z + 3 * x)
        if abs(fold) > 0.22 and r.random() > 0.12: continue      # keep points on the gyri lines
        if abs(z) < 0.05 and y > 0.0: continue                    # fissure between hemispheres
        rad = 1 + 0.05 * fold
        px, py, pz = x * 4.6 * rad, y * 3.1 * rad, z * 3.5 * rad
        if py < -1.2: py = -1.2 - (py + 1.2) * 0.45                # flatter base
        if x < -0.35 and y < -0.15: py -= 0.5; px *= 0.95         # temporal lobe drops lower at the front
        P.append((px, py, pz))
    # cerebellum (back-bottom) + brain stem
    for k in range(1600):
        v = r.standard_normal(3); v /= np.linalg.norm(v)
        if abs(math.sin(14 * v[1] + 3 * v[0])) > 0.35: continue
        P.append((3.2 + v[0] * 1.5, -2.2 + v[1] * 0.9, v[2] * 2.2))
    for k in range(350):
        u = r.random(); a = r.random() * 6.283
        P.append((1.5 + 0.5 * u + 0.35 * math.cos(a), -2.3 - 1.8 * u, 0.35 * math.sin(a)))
    return np.array(P, np.float32)
BRAIN = brain_points()
BRAIN_C = np.array([9.6, 6.4, -0.3], np.float32)

def project(P, yaw, pitch, cam, f, cx, cy):
    cy_, sy_ = math.cos(yaw), math.sin(yaw); cp, sp = math.cos(pitch), math.sin(pitch)
    X = P[..., 0] - cam[0]; Y = P[..., 1] - cam[1]; Z = P[..., 2] - cam[2]
    x1 = cy_ * X + sy_ * Z; z1 = -sy_ * X + cy_ * Z
    y2 = cp * Y - sp * z1; z2 = sp * Y + cp * z1 + cam[3]
    sc = f / np.maximum(z2, 0.1)
    return cx + x1 * sc, cy - y2 * sc, z2, sc

def background(W, H, t, tint=(6, 14, 30)):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cv = np.zeros((H, W, 3), np.float32) + np.array(tint, np.float32)
    cv += np.exp(-(((xx - W * .5) / (W * .7)) ** 2 + ((yy - H * .55) / (H * .45)) ** 2))[..., None] * np.array([12, 40, 85], np.float32)
    r = np.random.default_rng(11)
    for j in range(90):
        px = (r.random() * W + t * 25 * (r.random() - .5)) % W; py = (r.random() * H - t * 50 * r.random()) % H
        cv2.circle(cv, (int(px), int(py)), int(1 + r.random() * 2.5), (90 + 80 * r.random(), 170, 255), -1, cv2.LINE_AA)
    return cv

def render(cv, t, yaw, pitch, cam, f, cx, cy, sig, brain_on=0.0, sound=0.0, drum_amp=0.0, show_brain=False, nerve_pulses=0.0, alpha_canal=0.55):
    """sig: 0..1 progress of the light pulse up the cochlea; nerve_pulses: pulse phase on the nerve"""
    H, W = cv.shape[:2]
    P = np.array([g[0] for g in GEO], np.float32)
    # ear-drum vibration
    drum = np.array([g[3] == "drum" for g in GEO])
    if drum_amp > 0: P[drum, 0] += drum_amp * 0.12 * math.sin(t * 60) * (1 - np.array([g[4] if g[3] == "drum" else 0 for g in GEO])[drum] / 0.62)
    x, y, z, sc = project(P, yaw, pitch, cam, f, cx, cy)
    order = np.argsort(-z)
    # sound waves: arcs travelling down the canal from the outside
    if sound > 0:
        for k in range(5):
            ph = ((t * 1.6 + k / 5) % 1)
            wx = -9.5 + 7.4 * ph
            qx, qy, qz, qs = project(np.array([[wx, 0.0, 0.0]], np.float32), yaw, pitch, cam, f, cx, cy)
            rad = int(qs[0] * (0.5 + 2.6 * (1 - ph) ** 1.5))
            a = sound * math.sin(math.pi * ph)
            if rad > 2:
                cv2.ellipse(cv, (int(qx[0]), int(qy[0])), (max(2, int(rad * 0.45)), rad), 0, -70, 70, (120 * a, 230 * a, 255 * a), max(2, int(qs[0] * 0.07)), cv2.LINE_AA)
    for i in order:
        p, r, col, kind, s = GEO[i]
        rr = r * sc[i]
        if rr < 0.6 or x[i] < -rr or x[i] > W + rr or y[i] < -rr or y[i] > H + rr: continue
        col = np.array(col, np.float32); op = 0.92; glow = 0.15
        if kind == "canal": op = alpha_canal; glow = 0.05
        if kind == "coch":
            d = sig - s
            hot = math.exp(-(d * 9) ** 2) if sig > 0 else 0
            lit = 1.0 if d > 0 else 0.0
            col = col * (0.8 + 0.2 * lit) + np.array([255, 240, 200]) * hot * 0.6
            glow = 0.05 + 0.12 * lit + 0.8 * hot
        if kind == "nerve":
            hot = 0.0
            if nerve_pulses > 0:
                for k in range(3):
                    ph = (nerve_pulses - k * 0.33)
                    if 0 <= ph <= 1.2: hot += math.exp(-((s - ph) * 14) ** 2)
            col = col + np.array([200, 240, 255]) * min(1, hot)
            glow = 0.2 + 1.4 * min(1, hot); op = 0.85
        if kind == "drum" and drum_amp > 0: glow = 0.2 + 0.4 * drum_amp
        draw_sphere(cv, x[i], y[i], rr, np.clip(col, 0, 255), op, glow)
    if show_brain:
        B = BRAIN.copy()
        # slow spin of the brain about its own vertical axis
        ca, sa = math.cos(t * 0.35), math.sin(t * 0.35)
        B = np.stack([B[:, 0] * ca + B[:, 2] * sa, B[:, 1], -B[:, 0] * sa + B[:, 2] * ca], 1) + BRAIN_C
        bx, by, bz, bs = project(B, yaw, pitch, cam, f, cx, cy)
        lay = np.zeros_like(cv)
        # auditory cortex (temporal lobe, lower-left of brain) lights first, then spreads
        dist = np.linalg.norm(BRAIN - np.array([-3.0, -1.2, 1.5]), axis=1) / 9.0
        heat = np.clip((brain_on * 1.4 - dist) * 3, 0, 1) * 0.85
        cols = np.array([60, 150, 255], np.float32)[None] * (1 - heat[:, None]) + np.array([255, 210, 90], np.float32)[None] * heat[:, None]
        depth = np.clip(1.2 - (bz - bz.min()) / (np.ptp(bz) + 1e-6), 0.35, 1.2)
        for j in range(len(B)):
            rr = max(1, int(round(bs[j] * 0.045)))
            c = cols[j] * depth[j] * (0.55 + 0.8 * heat[j])
            cv2.circle(lay, (int(bx[j]), int(by[j])), rr, tuple(float(v) for v in c), -1, cv2.LINE_AA)
        cv += lay
    return cv
