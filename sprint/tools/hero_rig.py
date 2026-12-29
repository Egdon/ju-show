"""Skeleton, cape surface and skin weights of the emperor cat.

All coordinates are Blender space: Z up, the cat faces -Y, +X is its left.
The glTF exporter turns this into +Y up, facing +Z.
"""
import numpy as np


def v(x, y, z):
    return np.array([x, y, z], float)


def mirror(p):
    return p * np.array([-1.0, 1.0, 1.0])


# left side rest joints (A-pose)
CLAV = v(.14, .00, 1.18)
SHOULDER = v(.40, .00, 1.16)
ELBOW = v(.68, .02, .93)
WRIST = v(.87, -.02, .74)
PAW = v(.97, -.05, .645)
HAND_END = v(1.05, -.07, .56)
HIP = v(.25, .02, .74)
KNEE = v(.31, -.035, .48)
ANKLE = v(.33, .035, .21)
TOE = v(.33, -.26, .08)
TAIL = [v(0, .40, .58), v(-.36, .52, .33), v(-.80, .57, .38), v(-1.07, .60, .72), v(-1.04, .55, 1.12)]
TAIL_CURL = v(-.87, .50, 1.24)
HEAD_C = v(0, 0, 1.92)
EAR_BASE = v(.585, .035, 2.50)
EAR_TIP = v(.80, .06, 2.95)
MEDAL_PIVOT = v(0, -.56, .93)
CROWN_LIFT = .19
CROWN_PIVOT = v(-.105, .026, 2.558 + CROWN_LIFT)


# Round and chubby on purpose: the head keeps the mascot's full size over a short
# body. The legs are raised only as much as the waddle run needs.
LEG_STRETCH = .04
TORSO_STRETCH = 0.0
HEAD_SCALE = 1.0
NECK = v(0, 0, 1.42)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lift(z):
    z = np.asarray(z, float)
    return LEG_STRETCH * sstep(.22, .74, z) + TORSO_STRETCH * sstep(.80, 1.30, z)


ARM_LIFT = float(lift(SHOULDER[2]))
TAIL_LIFT = float(lift(HIP[2]))
NECK_TOP = NECK + v(0, 0, float(lift(NECK[2])))


def place_body(p):
    q = np.array(p, float)
    q[..., 2] += lift(q[..., 2])
    return q


def unplace_body(q):
    p = np.array(q, float)
    for _ in range(14):
        p[..., 2] -= place_body(p)[..., 2] - q[..., 2]
    return p


def place_head(p):
    return NECK_TOP + HEAD_SCALE * (np.array(p, float) - NECK)


def unplace_head(q):
    return NECK + (np.array(q, float) - NECK_TOP) / HEAD_SCALE


def place(p, weights, region):
    """Sculpt space -> final rest space for one part.

    region: 'head', 'body' (arms and tail keep their shape), 'final' (authored
    in final space) or ('rigid', z) to move a small piece as a whole."""
    if region == 'head':
        return place_head(p)
    if region == 'final':
        return np.array(p, float)
    q = np.array(p, float)
    if region == 'body':
        arm = sum(weights[:, BI[n + s]] for n in ('upper_arm_', 'forearm_', 'hand_') for s in 'LR')
        tail = sum(weights[:, BI['tail_%d' % i]] for i in (1, 2, 3, 4))
        q[:, 2] += (1 - arm - tail) * lift(q[:, 2]) + arm * ARM_LIFT + tail * TAIL_LIFT
        return q
    q[..., 2] += lift(region[1])
    return q


CAPE_LENGTH = 1.23          # collar to the point of the hem
CAPE_POINT = .30            # the corners stop this much short of the point
CAPE_REST_ANGLE = np.radians(21)
CAPE_TOP = 1.29 + LEG_STRETCH + TORSO_STRETCH


def cape_point(u, t):
    """Carrier surface of the cape, authored in final space. u in [-1,1]
    across, t in [0,1] down. Narrow at the shoulders, only moderately wider
    below, and ending in a soft point: from the game camera the hem is a V that
    leaves the legs free at both sides, never a level band."""
    u = np.asarray(u, float)
    t = np.asarray(t, float)
    s = t * (1 - CAPE_POINT * np.abs(u) ** 1.35)
    half = np.interp(t, [0, .12, .3, .5, .75, 1.0], [.22, .25, .34, .44, .49, .48])
    x = half * u
    y = .46 + s * CAPE_LENGTH * np.sin(CAPE_REST_ANGLE) + .05 * np.sin(np.pi * s) - (.08 + .04 * t) * u * u
    z = CAPE_TOP - s * CAPE_LENGTH * np.cos(CAPE_REST_ANGLE) - .045 * u * u
    return np.stack([x, y, z], -1)


CAPE_COLS = {'L': .66, 'C': 0.0, 'R': -.66}
CAPE_ROWS = [0.0, .25, .50, .75, 1.0]
CAPE_N = len(CAPE_ROWS) - 1


def skeleton():
    bones = [('root', None, v(0, 0, 0), v(0, 0, .2)),
             ('hips', 'root', v(0, .02, .74), v(0, .02, .90)),
             ('spine', 'hips', v(0, .02, .90), v(0, .0, 1.06)),
             ('chest', 'spine', v(0, .0, 1.06), v(0, 0, 1.28)),
             ('neck', 'chest', v(0, 0, 1.28), v(0, 0, 1.42)),
             ('head', 'neck', v(0, 0, 1.42), v(0, 0, 2.30)),
             ('jaw', 'head', v(.06, -.42, 1.66), v(.08, -.82, 1.48)),
             ('ear_L', 'head', EAR_BASE, EAR_TIP),
             ('ear_R', 'head', mirror(EAR_BASE), mirror(EAR_TIP)),
             ('crown', 'head', CROWN_PIVOT, CROWN_PIVOT + v(0, 0, .45))]
    for s, f in (('L', lambda p: p), ('R', mirror)):
        bones += [('shoulder_' + s, 'chest', f(CLAV), f(SHOULDER)),
                  ('upper_arm_' + s, 'shoulder_' + s, f(SHOULDER), f(ELBOW)),
                  ('forearm_' + s, 'upper_arm_' + s, f(ELBOW), f(WRIST)),
                  ('hand_' + s, 'forearm_' + s, f(WRIST), f(HAND_END)),
                  ('thigh_' + s, 'hips', f(HIP), f(KNEE)),
                  ('shin_' + s, 'thigh_' + s, f(KNEE), f(ANKLE)),
                  ('foot_' + s, 'shin_' + s, f(ANKLE), f(TOE))]
    parent = 'hips'
    for i in range(4):
        bones.append(('tail_%d' % (i + 1), parent, TAIL[i], TAIL[i + 1]))
        parent = 'tail_%d' % (i + 1)
    for col, u in CAPE_COLS.items():
        parent = 'chest'
        for i in range(CAPE_N):
            name = 'cape_%s_%d' % (col, i + 1)
            bones.append((name, parent, cape_point(u, CAPE_ROWS[i]), cape_point(u, CAPE_ROWS[i + 1])))
            parent = name
    bones.append(('medal', 'chest', MEDAL_PIVOT, MEDAL_PIVOT + v(0, -.03, -.2)))
    return [(n, p) + placed_bone(n, h, t) for n, p, h, t in bones]


def placed_bone(name, head, tail):
    kind = name.split('_')[0]
    if name in ('head', 'jaw', 'ear_L', 'ear_R', 'crown'):
        return place_head(head), place_head(tail)
    if name == 'neck':
        return place_body(head), place_head(tail)
    if kind in ('upper', 'forearm', 'hand'):
        return head + v(0, 0, ARM_LIFT), tail + v(0, 0, ARM_LIFT)
    if kind == 'tail':
        return head + v(0, 0, TAIL_LIFT), tail + v(0, 0, TAIL_LIFT)
    if kind == 'cape':
        return head, tail
    if name == 'medal':
        up = v(0, 0, float(lift(MEDAL_PIVOT[2])))
        return head + up, tail + up
    return place_body(head), place_body(tail)


BONE_NAMES = [b[0] for b in skeleton()]
BI = {n: i for i, n in enumerate(BONE_NAMES)}


def empty(n):
    return np.zeros((n, len(BONE_NAMES)))


def rigid(n, bone):
    w = empty(n)
    w[:, BI[bone]] = 1
    return w


def chain_weights(p, pts, bones, blend):
    """Blend consecutive bones along a polyline, +-blend around each joint."""
    pts = [np.asarray(q, float) for q in pts]
    best = np.full(len(p), 1e9)
    s = np.zeros(len(p))
    start = 0.0
    marks = [0.0]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        ab = b - a
        ln = np.linalg.norm(ab)
        lo = -2.0 if i == 0 else 0.0
        hi = 3.0 if i == len(pts) - 2 else 1.0
        t = np.clip((p - a) @ ab / (ln * ln), lo, hi)
        d = np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
        m = d < best
        best = np.where(m, d, best)
        s = np.where(m, start + t * ln, s)
        start += ln
        marks.append(start)
    w = np.zeros((len(p), len(bones)))
    rest = np.ones(len(p))
    for i in range(len(bones) - 1):
        f = sstep(marks[i + 1] - blend, marks[i + 1] + blend, s)
        w[:, i] = rest * (1 - f)
        rest = rest * f
    w[:, -1] = rest
    return w


def cape_weights(u, t):
    n = len(u)
    w = empty(n)
    cols = [('R', -.66), ('C', 0.0), ('L', .66)]
    cw = np.zeros((n, 3))
    cu = np.clip(u, -.66, .66)
    f = np.clip((cu + .66) / .66, 0, 2)
    i = np.minimum(f.astype(int), 1)
    fr = f - i
    cw[np.arange(n), i] = 1 - fr
    cw[np.arange(n), i + 1] = fr
    chest = 1 - sstep(.0, .14, t)
    # one smooth hand over per joint, so that no vertex needs a third segment
    steps = [sstep(row - .11, row + .11, t) for row in CAPE_ROWS[1:-1]]
    seg = np.zeros((n, CAPE_N))
    rest = np.ones(n)
    for k, f in enumerate(steps):
        seg[:, k] = rest * (1 - f)
        rest = rest * f
    seg[:, -1] = rest
    seg *= (1 - chest)[:, None]
    for c, (name, _) in enumerate(cols):
        for k in range(CAPE_N):
            w[:, BI['cape_%s_%d' % (name, k + 1)]] = cw[:, c] * seg[:, k]
    w[:, BI['chest']] += chest
    return w


def body_weights(p, parts):
    """parts: dict name -> sdf value per vertex for torso/limbs/tail."""
    names = list(parts)
    d = np.stack([parts[n] for n in names], 1)
    d0 = d.min(1, keepdims=True)
    # Wider 0.115 transition band distributes neck-shoulder and hip folds smoothly
    m = np.clip(1 - (d - d0) / .115, 0, 1) ** 2
    m /= m.sum(1, keepdims=True)
    w = empty(len(p))
    for k, name in enumerate(names):
        mk = m[:, k]
        if name == 'torso':
            z = p[:, 2]
            a = sstep(.76, .95, z)
            b = sstep(.94, 1.13, z)
            c = sstep(1.22, 1.42, z)
            w[:, BI['hips']] += mk * (1 - a)
            w[:, BI['spine']] += mk * a * (1 - b)
            w[:, BI['chest']] += mk * b * (1 - c)
            w[:, BI['neck']] += mk * b * c
        elif name.startswith('arm'):
            s = name[-1]
            f = (lambda q: q) if s == 'L' else mirror
            bones = ['shoulder_' + s, 'upper_arm_' + s, 'forearm_' + s, 'hand_' + s]
            cw = chain_weights(p, [f(CLAV), f(SHOULDER), f(ELBOW), f(WRIST), f(HAND_END)], bones, .095)
            for j, bn in enumerate(bones):
                w[:, BI[bn]] += mk * cw[:, j]
        elif name.startswith('leg'):
            s = name[-1]
            f = (lambda q: q) if s == 'L' else mirror
            bones = ['hips', 'thigh_' + s, 'shin_' + s, 'foot_' + s]
            cw = chain_weights(p, [f(HIP) + v(0, 0, .12), f(HIP), f(KNEE), f(ANKLE), f(TOE)], bones, .085)
            for j, bn in enumerate(bones):
                w[:, BI[bn]] += mk * cw[:, j]
        elif name == 'tail':
            bones = ['hips', 'tail_1', 'tail_2', 'tail_3', 'tail_4']
            cw = chain_weights(p, [TAIL[0] - (TAIL[1] - TAIL[0]) * .3] + TAIL, bones, .13)
            for j, bn in enumerate(bones):
                w[:, BI[bn]] += mk * cw[:, j]
    return w


def head_weights(p):
    w = empty(len(p))
    rest = np.ones(len(p))
    for s, f in (('L', lambda q: q), ('R', mirror)):
        a, b = f(EAR_BASE), f(EAR_TIP)
        up = (b - a) / np.linalg.norm(b - a)
        h = (p - a) @ up
        side = np.linalg.norm((p - a) - h[:, None] * up, axis=1)
        e = sstep(-.04, .16, h) * (1 - sstep(.30, .42, side))
        w[:, BI['ear_' + s]] = e
        rest -= e
    jaw = .55 * (1 - sstep(1.36, 1.56, p[:, 2])) * sstep(.35, .65, -p[:, 1]) * (1 - sstep(.25, .47, np.abs(p[:, 0] - .08)))
    w[:, BI['jaw']] = jaw
    w[:, BI['head']] = np.maximum(rest - jaw, 0)
    return w


def smooth_weights(w, tris, iterations=6, lam=.55):
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=len(w)).astype(float)[:, None]
    for _ in range(iterations):
        acc = np.zeros_like(w)
        np.add.at(acc, e[:, 0], w[e[:, 1]])
        w = w * (1 - lam) + acc / np.maximum(deg, 1) * lam
    return w


def limit4(w):
    order = np.argsort(-w, axis=1)[:, :4]
    out = np.zeros_like(w)
    rows = np.arange(len(w))[:, None]
    out[rows, order] = w[rows, order]
    out[out < .03] = 0
    out /= out.sum(1, keepdims=True)
    # coarse steps are invisible and compress far better
    out = np.round(out * 32) / 32
    big = out.argmax(1)
    out[np.arange(len(out)), big] += 1 - out.sum(1)
    return out


# Radii include the limb thickness: even the elbow skin is .165 from its axis.
JOINT_ZONES = [(NECK, .33)] + [
    (center, radius)
    for point, radius in ((SHOULDER, .34), (ELBOW, .27), (HIP, .36))
    for center in (point, mirror(point))
]


def check_rig_limits(weights):
    """Validate 41-bone interface, <= 4 influences per vertex, and exact normalization."""
    assert len(BONE_NAMES) == 41, f'Expected 41 bones, got {len(BONE_NAMES)}'
    assert weights.shape[1] == 41
    nz = (weights > 0).sum(axis=1)
    assert int(nz.max()) <= 4, f'Vertex has {int(nz.max())} influences (>4)'
    err = float(np.abs(weights.sum(axis=1) - 1.0).max())
    assert err < 1e-5, f'Weight normalization error {err}'
    return {'bones': 41, 'maxInfluences': int(nz.max()), 'maxSumErr': err}
