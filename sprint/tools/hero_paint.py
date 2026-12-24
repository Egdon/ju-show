"""One 1024 atlas: hand painted fur, tabby stripes, satin cape, glossy swatches
and Cycles ambient occlusion."""
import math
import struct
import zlib

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import hero_model as M
import hero_rig as R
from hero_model import ATLAS, DZ, V


def rgb(*c):
    return np.array(c, float) / 255.0


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, f):
    f = np.asarray(f)[..., None]
    return a * (1 - f) + b * f


def value_noise(p, scale, seed=0):
    q = p * scale
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        n = (i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 2147483647 + seed * 1013
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xffff) / 65535.0

    x0 = h(0, 0, 0) * (1 - f[:, 0]) + h(1, 0, 0) * f[:, 0]
    x1 = h(0, 1, 0) * (1 - f[:, 0]) + h(1, 1, 0) * f[:, 0]
    x2 = h(0, 0, 1) * (1 - f[:, 0]) + h(1, 0, 1) * f[:, 0]
    x3 = h(0, 1, 1) * (1 - f[:, 0]) + h(1, 1, 1) * f[:, 0]
    y0 = x0 * (1 - f[:, 1]) + x1 * f[:, 1]
    y1 = x2 * (1 - f[:, 1]) + x3 * f[:, 1]
    return y0 * (1 - f[:, 2]) + y1 * f[:, 2]


# ------------------------------------------------------------------ unwrap
def unwrap(parts, weight):
    """Smart project the continuous shells and pack them into MAIN_RECT."""
    obs = []
    for part in parts:
        ob = M.temp_object(part.verts, part.tris, np.zeros((len(part.tris), 3, 2)))
        obs.append(ob)
    for ob in bpy.context.scene.objects:
        ob.select_set(False)
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(78), island_margin=.0, area_weight=.0,
                             correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    islands = []
    uvs = []
    for k, part in enumerate(parts):
        _, _, uv = M.mesh_arrays(obs[k].data, True)
        uvs.append(uv)
        islands += [(k, idx) for idx in uv_islands(part.tris, uv)]
    for ob in obs:
        M.drop(ob)
    pack(parts, uvs, islands, weight)
    for part, uv in zip(parts, uvs):
        part.uv = uv


def uv_islands(tris, uv):
    key = np.concatenate([tris.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 1e5)], 1)
    _, ids = np.unique(key, axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    parent = np.arange(ids.max() + 1)
    edges = np.concatenate([ids[:, [0, 1]], ids[:, [1, 2]]])
    while True:
        before = parent.copy()
        lo = np.minimum(parent[edges[:, 0]], parent[edges[:, 1]])
        np.minimum.at(parent, edges[:, 0], lo)
        np.minimum.at(parent, edges[:, 1], lo)
        parent = parent[parent]
        if np.array_equal(before, parent):
            break
    label = parent[ids[:, 0]]
    return [np.flatnonzero(label == v) for v in np.unique(label)]


def pack(parts, uvs, islands, weight, gap=5):
    """Occupancy grid bin packer: equal texel density, rotate to fit."""
    boxes = []
    for k, idx in islands:
        part = parts[k]
        p = part.verts[part.tris[idx]]
        area3 = .5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum()
        t = uvs[k][idx]
        a = t[:, 1] - t[:, 0]
        b = t[:, 2] - t[:, 0]
        area2 = .5 * np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()
        scale = math.sqrt(area3 / max(area2, 1e-12)) * weight[k]
        pts = t.reshape(-1, 2) * scale
        # turn each island to its tightest box, then lay it wide
        best = None
        for ang in np.linspace(0, np.pi / 2, 19):
            c, s = np.cos(ang), np.sin(ang)
            q = pts @ np.array([[c, s], [-s, c]])
            ext = q.max(0) - q.min(0)
            if best is None or ext.prod() < best[0]:
                best = (ext.prod(), q, ext)
        _, q, ext = best
        if ext[1] > ext[0]:
            q = q[:, ::-1] * (1, -1)
        q = q - q.min(0)
        boxes.append((k, idx, q))
    x0, y0, x1, y1 = M.MAIN_RECT
    width = int((x1 - x0) * ATLAS)
    height = int((y1 - y0) * ATLAS)

    def attempt(density):
        occ = np.zeros((height, width), bool)
        placed = []
        order = sorted(range(len(boxes)), key=lambda i: -np.prod(boxes[i][2].max(0)))
        for i in order:
            k, idx, q = boxes[i]
            px = q * density
            w, h = np.ceil(px.max(0)).astype(int) + 1
            mask = raster_mask(px.reshape(-1, 3, 2), w + gap, h + gap, gap)
            mh, mw = mask.shape
            if mw > width or mh > height:
                return None
            spot = find_spot(occ, mask)
            if spot is None:
                return None
            yy, xx = spot
            occ[yy:yy + mh, xx:xx + mw] |= mask
            placed.append((k, idx, px + (xx + gap / 2, yy + gap / 2)))
        return placed

    lo, hi, best = 40.0, 420.0, None
    for _ in range(9):
        mid = (lo + hi) / 2
        res = attempt(mid)
        if res is None:
            hi = mid
        else:
            lo, best = mid, res
    assert best is not None
    print('atlas charts %d, texel density %.0f px/unit' % (len(boxes), lo))
    for k, idx, px in best:
        uvs[k][idx] = (px / ATLAS + (x0, y0)).reshape(-1, 3, 2)


def raster_mask(tris, w, h, gap):
    mask = np.zeros((h, w), bool)
    for t in tris + gap / 2:
        lo = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0)
        hi = np.minimum(np.ceil(t.max(0)).astype(int) + 1, (w, h))
        mask[lo[1]:hi[1], lo[0]:hi[0]] |= inside_tri(t, lo, hi, 1.0)[0]
    out = mask.copy()
    for _ in range(max(1, gap // 2)):
        grown = out.copy()
        grown[1:] |= out[:-1]
        grown[:-1] |= out[1:]
        grown[:, 1:] |= out[:, :-1]
        grown[:, :-1] |= out[:, 1:]
        out = grown
    return out


def find_spot(occ, mask, step=4):
    H, W = occ.shape
    mh, mw = mask.shape
    # cheap coarse test by FFT free convolution
    fh, fw = H + mh, W + mw
    overlap = np.fft.irfft2(np.fft.rfft2(occ.astype(np.float32), (fh, fw))
                            * np.fft.rfft2(mask[::-1, ::-1].astype(np.float32), (fh, fw)), (fh, fw))
    valid = overlap[mh - 1:H, mw - 1:W]
    free = np.argwhere(valid < .5)
    if len(free) == 0:
        return None
    best = np.lexsort((free[:, 1], free[:, 0]))[0]
    return free[best]


def inside_tri(t, lo, hi, slack):
    """Pixel centres of the box inside triangle t (grown by slack pixels)."""
    xs = np.arange(lo[0], hi[0]) + .5
    ys = np.arange(lo[1], hi[1]) + .5
    X, Y = np.meshgrid(xs, ys)
    a, b, c = t
    det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(det) < 1e-10:
        return np.zeros(X.shape, bool), None
    l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / det
    l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / det
    l2 = 1 - l0 - l1
    la = np.linalg.norm(b - c)
    lb = np.linalg.norm(c - a)
    lc = np.linalg.norm(a - b)
    area = abs(det)
    e0 = slack * la / area
    e1 = slack * lb / area
    e2 = slack * lc / area
    inside = (l0 >= -e0) & (l1 >= -e1) & (l2 >= -e2)
    return inside, np.stack([l0, l1, l2], -1)


def rasterize(parts):
    """Texel -> surface position, normal, part index for the unwrapped shells."""
    owner = -np.ones((ATLAS, ATLAS), np.int16)
    exact = np.zeros((ATLAS, ATLAS), bool)
    pos = np.zeros((ATLAS, ATLAS, 3))
    nor = np.zeros((ATLAS, ATLAS, 3))
    for k, part in enumerate(parts):
        vn = M.vertex_normals(part.verts, part.tris)
        for f, tri in enumerate(part.tris):
            t = part.uv[f] * ATLAS
            lo = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0)
            hi = np.minimum(np.ceil(t.max(0)).astype(int) + 1, ATLAS)
            inside, bary = inside_tri(t, lo, hi, .9)
            if bary is None or not inside.any():
                continue
            strict = (bary >= -1e-6).all(-1)
            ys, xs = slice(lo[1], hi[1]), slice(lo[0], hi[0])
            take = inside & (strict | ~exact[ys, xs]) & ((owner[ys, xs] < 0) | strict)
            if not take.any():
                continue
            b = np.clip(bary[take], 0, 1)
            b /= b.sum(1, keepdims=True)
            owner[ys, xs][take] = k
            exact[ys, xs][take] = strict[take]
            pos[ys, xs][take] = b @ part.verts[tri]
            nor[ys, xs][take] = b @ vn[tri]
    nor /= np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-9)
    return owner, pos, nor


# ------------------------------------------------------------------ colours
ORANGE = rgb(250, 136, 34)
ORANGE_HI = rgb(255, 166, 62)
ORANGE_LO = rgb(233, 108, 24)
RUST = rgb(181, 58, 17)
RUST_DEEP = rgb(150, 40, 12)
CREAM = rgb(255, 237, 205)
CREAM_LO = rgb(242, 210, 172)
PINK = rgb(255, 119, 140)


class Distance:
    def __init__(self, src, names, offset):
        verts, tris = [], []
        n = 0
        for name in names:
            p, t = src[name]
            verts.append(p + offset)
            tris.append(t + n)
            n += len(p)
        self.tree = BVHTree.FromPolygons([Vector(v) for v in np.concatenate(verts)],
                                         np.concatenate(tris).tolist())

    def __call__(self, p, reach=.12):
        out = np.full(len(p), reach)
        find = self.tree.find_nearest
        for i, q in enumerate(p.tolist()):
            hit = find(q, reach)
            if hit[0] is not None:
                inside = (Vector(q) - hit[0]).dot(hit[1]) < 0
                out[i] = -hit[3] if inside else hit[3]
        return out


def paint_head(src, head, p, n):
    z = p[:, 2]
    old = head.unpuff(p)  # muzzle, bib and cheek stripes keep their drawing
    wob = value_noise(p, 17, 3) - .5
    fine = value_noise(p, 41, 7) - .5
    col = mix(ORANGE_LO, ORANGE, sstep(1.15, 1.9, z))
    col = mix(col, ORANGE_HI, sstep(2.15, 2.8, z) * .85)
    col = col * (1 + .075 * (value_noise(p, 5.5, 11) - .5))[:, None]

    # ------------ clean, mirrored tabby bands with soft fur edges
    d = (p - R.HEAD_C) / np.array([1.0, .80, .86])
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    el = np.degrees(np.arcsin(np.clip(d[:, 2], -1, 1)))
    lateral = np.abs(np.degrees(np.arcsin(np.clip(d[:, 0], -1, 1))))
    az = np.abs(np.degrees(np.arctan2(d[:, 0], d[:, 1])))  # 0 behind, 180 front

    def band(x, soft=1.7):
        return sstep(soft, -soft, x + fine * 2.4)

    back = sstep(-.45, -.1, d[:, 1])
    # centre line: a point at the nape, then even all the way over the crown
    half = 6.0 * sstep(-30, 10, el) * (1 - .2 * sstep(70, 90, el))
    stripe = band(lateral - half) * sstep(.6, 1.6, half) * back
    # three curved bands a side: broad at the side of the head, sweeping up and
    # in to a point short of the centre line
    for e_side, arch, width, tip, end in ((37, 15, 5.6, 15, 128), (9, 18, 7.0, 10, 150), (-20, 16, 5.4, 16, 136)):
        line = e_side + arch * np.sin(np.pi * np.clip((az - 2) / 118, 0, 1)) - 9 * sstep(104, 158, az)
        half = width * sstep(tip - 3, tip + 38, az) ** .8 * sstep(end + 14, end - 18, az)
        stripe = np.maximum(stripe, band(np.abs(el - line) - half) * sstep(.5, 1.8, half))
    # the two outer forehead strokes carry a little way over the top
    half = 5.0 * sstep(50, 74, el)
    stripe = np.maximum(stripe, band(np.abs(lateral - 16.5) - half) * sstep(.6, 1.6, half) * sstep(-.5, -.2, d[:, 1]))
    # forehead: three tapered strokes, mirrored about the middle of the face
    front = sstep(.05, -.25, p[:, 1])
    for dx, tip, width in ((0.0, 2.25, .058), (-.255, 2.37, .047), (.255, 2.37, .047)):
        line = .04 + dx * (1 - .14 * sstep(2.3, 2.75, z))
        half = width * sstep(tip, tip + .30, z)
        m = sstep(.014, -.012, np.abs(p[:, 0] - line) - half + fine * .016) * sstep(tip, tip + .03, z)
        stripe = np.maximum(stripe, m * front * (np.abs(p[:, 0] - line) < .12))
    col = mix(col, RUST, stripe * .94)
    col = mix(col, RUST_DEEP, sstep(.7, 1.0, stripe) * sstep(45, 80, el) * .45)

    # ------------ cheek stripes from the source curves
    offset = V(0, 0, DZ)
    cheek = Distance(src, ['Stripes', 'Stripes.001', 'Stripes.002', 'Stripes.003'], offset)
    sel = (np.abs(old[:, 0]) > .55) & (np.abs(old[:, 2] - 1.85) < .3) & (old[:, 1] < 0)
    dist = np.full(len(p), .12)
    dist[sel] = cheek(old[sel])
    col = mix(col, RUST, sstep(.022, -.004, dist + .01 * wob))

    # ------------ cream muzzle, lower face and throat
    bib = head.bib(old)
    muzzle = head.muzzle(old)
    edge = .020 * wob + .016 * fine
    cream = np.maximum(sstep(.034, .012, bib + edge), sstep(.030, .012, muzzle + edge * .5))
    cream *= sstep(.22, -.08, p[:, 1])
    chin = sstep(1.42, 1.24, z + .1 * wob) * sstep(.05, -.25, p[:, 1])
    cream = np.maximum(cream, chin)
    cream_col = mix(CREAM_LO, CREAM, sstep(1.2, 1.66, z))
    col = mix(col, cream_col, cream)
    # soft crease around the two muzzle puffs
    puff = sstep(.0, .022, muzzle) * sstep(.05, .022, muzzle) * sstep(.0, -.2, p[:, 1])
    col = mix(col, rgb(232, 188, 150), puff * .45 * sstep(1.55, 1.68, z))

    # ------------ blush with two little stripes
    for centre, rx, rz in ((V(-.585, -.70, 1.61 + DZ), .155, .095), (V(.715, -.62, 1.74 + DZ), .15, .095)):
        q = p - centre
        near = (np.linalg.norm(q, axis=1) < .25)
        r = np.sqrt((q[:, 0] / rx) ** 2 + (q[:, 2] / rz) ** 2)
        m = sstep(1.15, .45, r) * near
        col = mix(col, rgb(255, 116, 128), m * .9)
        for dx in (-.040, .034):
            a = (q[:, 0] - dx) - (q[:, 2]) * .28
            s = sstep(.016, .007, np.abs(a)) * sstep(.050, .034, np.abs(q[:, 2])) * near
            col = mix(col, rgb(226, 45, 70), s * .9)

    # ------------ ears
    for q in (p, p * np.array([-1.0, 1, 1])):
        a, b = R.EAR_BASE, R.EAR_TIP
        up = (b - a) / np.linalg.norm(b - a)
        h = (q - a) @ up
        near = (h > -.06) & (np.linalg.norm(q - (a + b) / 2, axis=1) < .55)
        h = h * (.575 / np.linalg.norm(b - a))  # the blunter ear keeps its bands
        _, cup = M.ear_sdf(q)
        front_face = sstep(.15, -.35, n[:, 1])
        inner = sstep(.042, .012, cup) * front_face * near
        col = mix(col, mix(rgb(255, 132, 150), rgb(226, 78, 112), sstep(.30, .02, h)), inner)
        col = mix(col, RUST, sstep(.36, .46, h + .07 * wob) * near * (1 - inner) * .95)
    return col, cream


def paint_body(p, n):
    z = p[:, 2]
    x = p[:, 0]
    wob = value_noise(p, 15, 23) - .5
    fine = value_noise(p, 43, 29) - .5
    col = mix(ORANGE_LO, ORANGE, sstep(.35, 1.05, z))
    col = col * (1 + .075 * (value_noise(p, 6, 31) - .5))[:, None]
    groups = M.body_groups(p)
    q = p * np.array([np.where(x >= 0, 1.0, -1.0), np.ones_like(x), np.ones_like(x)]).T  # fold to left side
    arm = np.minimum(groups['armL'], groups['armR'])
    leg = np.minimum(groups['legL'], groups['legR'])
    on_arm = sstep(.035, -.005, arm - np.minimum(groups['torso'], leg))
    on_leg = sstep(.035, -.005, leg - np.minimum(groups['torso'], arm))
    on_tail = sstep(.03, -.01, groups['tail'] - groups['torso'])
    on_torso = 1 - np.maximum(np.maximum(on_arm, on_leg), on_tail)

    # back chevrons
    back = sstep(.1, .45, n[:, 1]) * on_torso
    stripe = np.zeros(len(p))
    for z0, half, width in ((.68, .34, .042), (.88, .45, .05), (1.08, .47, .05), (1.27, .37, .042)):
        line = z0 + .12 * np.abs(x) / .45 + .035 * wob
        w = width * np.clip(1 - (np.abs(x) / half) ** 2, 0, 1)
        stripe = np.maximum(stripe, sstep(.010, -.008, np.abs(z - line) - w) * sstep(0, .008, w))
    spine = sstep(.012, -.008, np.abs(x + .02 * wob) - .052 * sstep(.55, .8, z))
    stripe = np.maximum(stripe, spine)
    col = mix(col, RUST, stripe * back * .92)

    # belly
    r = np.sqrt((x / .42) ** 2 + ((z - .85) / .46) ** 2) + .09 * wob + .06 * fine
    belly = sstep(1.05, .9, r) * sstep(-.05, -.4, n[:, 1]) * on_torso
    col = mix(col, mix(CREAM_LO, CREAM, sstep(.55, 1.0, z)), belly)

    # arm rings on the outer side
    d = R.ELBOW - R.SHOULDER
    d /= np.linalg.norm(d)
    d2 = R.WRIST - R.ELBOW
    d2 /= np.linalg.norm(d2)
    s1 = (q - R.SHOULDER) @ d
    s2 = (q - R.ELBOW) @ d2
    out = sstep(-.45, .25, n[:, 0] * np.sign(x) * .7 + n[:, 2] * .5 + n[:, 1] * .5)
    # tapered bands: full width on the outer side, running to a point inward
    def tapered(dist, width, taper):
        half = width * taper
        return sstep(.009, -.007, dist + .008 * fine - half) * sstep(0, .009, half)

    ring = np.maximum(tapered(np.abs(s1 - .22 + .012 * wob), .032, out),
                      tapered(np.abs(s2 - .085 + .012 * wob), .029, out))
    col = mix(col, RUST, ring * on_arm * .92)
    # leg rings on the back and sides
    out = sstep(-.55, .35, n[:, 1] + n[:, 0] * np.sign(x) * .5)
    ring = np.maximum(tapered(np.abs(z - .372 + .012 * wob), .027, out),
                      tapered(np.abs(z - .49 + .012 * wob), .025, out))
    col = mix(col, RUST, ring * on_leg * .92)

    # tail rings and cream tip
    curve = M.TAIL_CURVE
    ts = np.zeros(len(p))
    best = np.full(len(p), 1e9)
    for i in range(len(curve) - 1):
        a, b = curve[i], curve[i + 1]
        ab = b - a
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        dist = np.linalg.norm(p - a - t[:, None] * ab, axis=1)
        m = dist < best
        best = np.where(m, dist, best)
        ts = np.where(m, (i + t) / (len(curve) - 1), ts)
    rings = np.zeros(len(p))
    for centre in (.40, .57, .74):
        rings = np.maximum(rings, sstep(.052, .034, np.abs(ts - centre + .02 * wob)))
    col = mix(col, RUST, rings * on_tail)
    tip = sstep(.835, .865, ts + .05 * wob + .03 * fine) * on_tail
    col = mix(col, CREAM, tip)

    # paws
    h = (q - R.WRIST) @ M.PAW_AXIS
    near_paw = np.linalg.norm(q - R.PAW, axis=1) < .42
    paw = sstep(-.03, -.005, h + .05 * wob + .03 * fine) * near_paw
    col = mix(col, mix(CREAM_LO, CREAM, sstep(.5, .75, z)), paw)
    pad = sstep(.022, .006, M.ellipsoid(q, M.PALM, M.PALM_R) - .002)
    beans = np.zeros(len(p))
    for c in M.BEANS:
        beans = np.maximum(beans, sstep(.018, .004, np.linalg.norm(q - c, axis=1) - .040))
    col = mix(col, mix(rgb(238, 82, 118), PINK, sstep(-.4, .5, n[:, 2])), np.maximum(pad, beans) * near_paw)

    # feet: cream socks, toe creases and sole pads
    foot = sstep(.285, .255, z + .06 * wob + .03 * fine) * on_leg
    foot = np.maximum(foot, sstep(.22, .20, z) * sstep(.1, .35, leg * -1 + .2))
    col = mix(col, mix(CREAM_LO, CREAM, sstep(.02, .16, z)), foot)
    crease = np.zeros(len(p))
    for dx in (-.058, .058):
        a = np.abs(q[:, 0] - (M.FOOT_X + dx))
        crease = np.maximum(crease, sstep(.012, .003, a) * sstep(-.21, -.27, q[:, 1]) * sstep(.20, .15, z))
    paws_front = np.zeros(len(p))
    for c0, c1 in ((M.TOES[0], M.TOES[1]), (M.TOES[1], M.TOES[2])):
        mid = (c0 + c1) / 2
        dv = c1 - c0
        dv /= np.linalg.norm(dv)
        paws_front = np.maximum(paws_front, sstep(.011, .003, np.abs((q - mid) @ dv))
                                * sstep(.125, .08, np.linalg.norm(q - mid, axis=1)))
    col = mix(col, rgb(214, 160, 126), np.maximum(crease * foot, paws_front * paw) * .8)
    sole = sstep(-.75, -.95, n[:, 2]) * sstep(.03, .012, z)
    r = np.sqrt(((q[:, 0] - M.FOOT_X) / .125) ** 2 + ((q[:, 1] + .085) / .145) ** 2)
    col = mix(col, PINK, sole * sstep(1.1, .8, r))
    cream = np.maximum(np.maximum(belly, paw), np.maximum(foot, tip))
    return col, cream


# -------------------------------------------------------------- fur strokes
def sample_surface(part, count, rng):
    p = part.verts[part.tris]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    area = np.linalg.norm(n, axis=1) / 2
    idx = rng.choice(len(p), count, p=area / area.sum())
    r1 = np.sqrt(rng.random(count))
    r2 = rng.random(count)
    pts = p[idx, 0] * (1 - r1)[:, None] + p[idx, 1] * (r1 * (1 - r2))[:, None] + p[idx, 2] * (r1 * r2)[:, None]
    vn = M.vertex_normals(part.verts, part.tris)[part.tris[idx]]
    nn = vn[:, 0] * (1 - r1)[:, None] + vn[:, 1] * (r1 * (1 - r2))[:, None] + vn[:, 2] * (r1 * r2)[:, None]
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    return pts, nn


def fur_flow(name, pts):
    down = np.tile([0.0, .25, -1.0], (len(pts), 1))
    if name == 'head':
        nose = V(.075, -.92, 1.775)
        radial = pts - nose
        radial /= np.maximum(np.linalg.norm(radial, axis=1, keepdims=True), 1e-6)
        f = sstep(.15, -.45, pts[:, 1])[:, None]
        top = sstep(2.35, 2.75, pts[:, 2])[:, None]
        flow = down * (1 - f) + radial * f
        return flow * (1 - top) + np.array([0.0, 1.0, -.35]) * top
    flow = down.copy()
    for s in (1.0, -1.0):
        q = pts * np.array([s, 1, 1])
        near = M.arm_sdf(q) < .05
        axis = R.PAW - R.SHOULDER
        flow[near] = axis * np.array([s, 1, 1])
    near = M.tail_sdf(pts) < .03
    if near.any():
        curve = M.TAIL_CURVE
        d = np.linalg.norm(pts[near][:, None, :] - curve[None], axis=2).argmin(1)
        d = np.clip(d, 0, len(curve) - 2)
        flow[near] = curve[d + 1] - curve[d]
    return flow


def fur(col, cream, pos, owner, parts, rng):
    """Seamless brush strokes splatted in object space."""
    covered = owner >= 0
    pts = pos[covered]
    base = col[covered]
    light = cream[covered]
    cell = .085
    key3 = np.floor((pts + 4) / cell).astype(np.int64)
    key = key3[:, 0] * 1000000 + key3[:, 1] * 1000 + key3[:, 2]
    order = np.argsort(key, kind='stable')
    sorted_key = key[order]
    spts = pts[order]
    out = base[order].copy()
    slight = light[order]
    snor = None
    for k, part in enumerate(parts):
        count = 5200 if part.name == 'head' else 3600
        c, nn = sample_surface(part, count, rng)
        flow = fur_flow(part.name, c) + rng.normal(0, .2, (count, 3))
        flow -= nn * np.einsum('ij,ij->i', flow, nn)[:, None]
        flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)
        length = rng.uniform(.07, .15, count)
        width = rng.uniform(.0065, .0125, count)
        tone = np.where(rng.random(count) < .56, rng.uniform(.45, 1.0, count), -rng.uniform(.35, .8, count))
        base_key = np.floor((c + 4) / cell).astype(np.int64)
        offs = np.array([(i, j, l) for i in (-1, 0, 1) for j in (-1, 0, 1) for l in (-1, 0, 1)])
        all_keys = (base_key[:, None, :] + offs[None]) @ np.array([1000000, 1000, 1])
        starts = np.searchsorted(sorted_key, all_keys, 'left')
        ends = np.searchsorted(sorted_key, all_keys, 'right')
        for s in range(count):
            spans = [np.arange(a, b) for a, b in zip(starts[s], ends[s]) if b > a]
            if not spans:
                continue
            ids = np.concatenate(spans)
            q = spts[ids] - c[s]
            a = q @ flow[s] / (length[s] / 2)
            side = np.cross(nn[s], flow[s])
            b = q @ side
            h = q @ nn[s]
            keep = (np.abs(a) < 1) & (np.abs(h) < .035)
            if not keep.any():
                continue
            ids, a, b = ids[keep], a[keep], b[keep]
            w = width[s] * (1 - .8 * ((a + 1) / 2) ** 1.6)
            alpha = np.clip(1 - np.abs(b) / w, 0, 1) * np.clip((1 - np.abs(a)) * 3, 0, 1)
            hit = alpha > 0
            if not hit.any():
                continue
            ids, alpha = ids[hit], alpha[hit]
            colr = out[ids]
            cl = slight[ids][:, None]
            if tone[s] > 0:
                target = colr + (1 - colr) * (.24 + .3 * cl)
                target[:, 2] = np.minimum(target[:, 2], colr[:, 2] + .16 + .2 * cl[:, 0])
                amount = tone[s] * .95
            else:
                target = colr * (np.array([.86, .73, .66]) * (1 - cl) + np.array([.93, .87, .80]) * cl)
                amount = -tone[s] * .85
            out[ids] = colr + (target - colr) * (alpha * amount)[:, None]
    res = np.empty_like(out)
    res[order] = out
    col[covered] = res


# --------------------------------------------------------- swatches & rects
def disc_coords(w, h):
    a = (np.arange(w) + .5) / w * 2 - 1
    b = (np.arange(h) + .5) / h * 2 - 1
    A, B = np.meshgrid(a, b)
    return A / .86, B / .86


def glossy(a, b, base, hi, lo, spot=(-.35, .45), size=.36):
    c = mix(lo, base, sstep(-.9, .15, b))
    c = mix(c, hi, sstep(.25, 1.0, b) * .65)
    c = mix(c, lo, sstep(.75, 1.15, np.sqrt(a * a + b * b)) * .5)
    c = mix(c, base * .5 + hi * .5, sstep(.14, .02, np.abs(b + .48 - .12 * a * a)) * .55)
    r = np.sqrt((a - spot[0]) ** 2 + (b - spot[1]) ** 2)
    return mix(c, np.minimum(hi * .35 + .65, 1.0), sstep(size, size * .25, r))


def swatch(name, w, h):
    a, b = disc_coords(w, h)
    r = np.sqrt(a * a + b * b)
    flat = lambda c: np.ones((h, w, 3)) * c
    if name == 'gold':
        return glossy(a, b, rgb(255, 188, 28), rgb(255, 240, 140), rgb(190, 101, 6))
    if name == 'bronze':
        return glossy(a, b, rgb(222, 122, 14), rgb(255, 196, 80), rgb(140, 62, 4))
    if name == 'jewel':
        c = glossy(a, b, rgb(20, 214, 195), rgb(170, 255, 240), rgb(0, 112, 122), size=.3)
        return mix(c, rgb(220, 255, 250), sstep(.09, .02, np.abs(a + b * .7 + .1)) * .5)
    if name == 'ruby':
        return glossy(a, b, rgb(219, 20, 50), rgb(255, 120, 128), rgb(128, 0, 30), size=.25)
    if name == 'carmine':
        return glossy(a, b, rgb(172, 4, 42), rgb(230, 80, 96), rgb(104, 0, 26), size=.22)
    if name == 'jade':
        c = mix(flat(rgb(52, 224, 170)), rgb(2, 138, 112), sstep(-.5, .95, b))
        c = mix(c, rgb(150, 255, 214), sstep(.1, -.9, b) * .55)
        veins = np.sin(b * 8 + a * 3 + 1.6 * np.sin(a * 2 - b * 3))
        c = mix(c, rgb(120, 250, 205), sstep(.82, 1.0, veins) * .5)
        c = mix(c, rgb(6, 120, 98), sstep(.10, .02, np.abs(np.maximum(np.abs(a), np.abs(b)) - .62)) * .65)
        return mix(c, rgb(235, 255, 246), sstep(.24, .08, np.sqrt((a + .46) ** 2 * .6 + (b - .52) ** 2 * 2.2)))
    if name == 'jadehole':
        return mix(flat(rgb(6, 74, 62)), rgb(14, 126, 100), sstep(.6, -.8, b))
    if name == 'lens':
        c = mix(flat(rgb(12, 10, 28)), rgb(36, 42, 92), sstep(.1, -.9, b))
        streak = sstep(.11, .05, np.abs(a + b * .8 + .38)) * sstep(1.0, .6, r)
        c = mix(c, rgb(235, 244, 255), streak * .92)
        streak = sstep(.055, .02, np.abs(a + b * .8 + .10)) * sstep(.95, .55, r)
        return mix(c, rgb(190, 215, 255), streak * .8)
    if name == 'frame':
        return glossy(a, b, rgb(34, 17, 36), rgb(128, 84, 120), rgb(16, 6, 18), size=.2)
    if name == 'eyewhite':
        c = mix(flat(rgb(255, 253, 248)), rgb(196, 196, 224), sstep(.25, 1.05, b))
        return mix(c, rgb(232, 226, 236), sstep(.8, 1.15, r) * .6)
    if name == 'iris':
        c = mix(flat(rgb(232, 138, 26)), rgb(122, 48, 8), sstep(-.55, .65, b))
        c = mix(c, rgb(255, 196, 74), sstep(.62, .15, np.sqrt((a / 1.2) ** 2 + (b + .62) ** 2)))
        return mix(c, rgb(66, 18, 10), sstep(.78, .99, r))
    if name == 'pupil':
        c = mix(flat(rgb(26, 6, 22)), rgb(122, 46, 16), sstep(.55, .1, np.sqrt((a / 1.1) ** 2 + (b + .68) ** 2)))
        return mix(c, rgb(12, 2, 12), sstep(-.1, .7, b) * .8)
    if name == 'redeye':
        c = mix(flat(rgb(255, 52, 16)), rgb(255, 160, 30), sstep(.5, .12, np.sqrt(a * a * 1.6 + (b + .35) ** 2)))
        c = mix(c, rgb(150, 0, 8), sstep(.62, .98, r))
        slit = sstep(.02, -.03, np.sqrt((a / .16) ** 2 + (b / .72) ** 2) - 1)
        c = mix(c, rgb(46, 0, 6), slit)
        return mix(c, rgb(255, 246, 232), sstep(.20, .12, np.sqrt((a + .36) ** 2 + (b - .42) ** 2)))
    if name == 'lid':
        return mix(flat(rgb(232, 112, 26)), rgb(255, 156, 52), sstep(-.6, .8, b))
    if name == 'brow':
        return glossy(a, b, rgb(70, 20, 30), rgb(146, 76, 82), rgb(36, 6, 18), size=.2)
    if name == 'nose':
        return glossy(a, b, rgb(84, 24, 40), rgb(188, 100, 118), rgb(44, 8, 24), size=.26)
    if name == 'pink':
        return flat(rgb(255, 168, 170))
    if name == 'tear':
        c = mix(flat(rgb(36, 140, 255)), rgb(170, 236, 255), sstep(.55, -.75, b))
        return mix(c, rgb(255, 255, 255), sstep(.26, .1, np.sqrt((a + .34) ** 2 + (b + .28) ** 2)))
    if name == 'white':
        return flat(rgb(255, 254, 250))
    if name == 'ink':
        return flat(rgb(50, 12, 30))
    raise KeyError(name)


def rect_pixels(rect):
    x0, y0, x1, y1 = (int(round(v * ATLAS)) for v in rect)
    return slice(y0, y1), slice(x0, x1), x1 - x0, y1 - y0


def grid_ab(w, h, margin=.006):
    m = margin * ATLAS
    a = np.clip((np.arange(w) + .5 - m) / (w - 2 * m), 0, 1)
    b = np.clip((np.arange(h) + .5 - m) / (h - 2 * m), 0, 1)
    return np.meshgrid(a, b)


def paint_rects(img, rng):
    for name in M.SWATCHES:
        ys, xs, w, h = rect_pixels(M.swatch_box(name))
        img[ys, xs] = swatch(name, w, h)

    # satin cape, outer side: a = across, b = 1 - t
    ys, xs, w, h = rect_pixels(M.CAPE_OUT)
    a, b = grid_ab(w, h)
    u, t = a * 2 - 1, 1 - b
    fold = np.cos(u * np.pi * M.PLEATS)
    c = mix(np.ones((h, w, 3)) * rgb(214, 20, 48), rgb(150, 4, 34), sstep(.1, -.9, fold) * sstep(0, .5, t))
    c = mix(c, rgb(250, 62, 76), sstep(.35, 1.0, fold) * sstep(.05, .5, t))
    sheen = np.exp(-((np.sin(u * np.pi * M.PLEATS + .7) - 1) ** 2) * 9) * sstep(.1, .55, t) * sstep(1.0, .6, t)
    c = mix(c, rgb(255, 150, 142), sheen * .55)
    c = mix(c, rgb(126, 0, 30), sstep(.20, .0, t))
    pts = np.stack([u.ravel() * 9, t.ravel() * 9, np.zeros(u.size)], 1)
    weave = (value_noise(pts, 5, 41).reshape(h, w) - .5)
    c = c * (1 + .06 * weave)[..., None]
    # embroidered gold: one fine rule inside the piping
    gold = rgb(255, 196, 40)
    gold_hi = rgb(255, 236, 130)
    edge = np.minimum((1 - np.abs(u)) * .42, 1 - t)
    rule = sstep(.016, .007, np.abs(edge - .062))
    c = mix(c, mix(np.ones((h, w, 3)) * gold, gold_hi, sstep(.2, 1.0, fold)), rule)
    img[ys, xs] = c

    ys, xs, w, h = rect_pixels(M.CAPE_IN)
    a, b = grid_ab(w, h)
    u, t = a * 2 - 1, 1 - b
    fold = np.cos(u * np.pi * M.PLEATS)
    c = mix(np.ones((h, w, 3)) * rgb(138, 6, 40), rgb(178, 18, 56), sstep(-.6, .9, -fold))
    img[ys, xs] = c

    ys, xs, w, h = rect_pixels(M.MOUTH_RECT)
    a, b = grid_ab(w, h)
    x, y = a * 2 - 1, b * 2 - 1
    r = np.sqrt(x * x + y * y)
    c = mix(np.ones((h, w, 3)) * rgb(128, 22, 44), rgb(66, 6, 24), sstep(-.6, .7, y))
    c = mix(c, rgb(46, 6, 22), sstep(.80, .90, r))
    img[ys, xs] = c

    ys, xs, w, h = rect_pixels(M.TONGUE_RECT)
    a, b = grid_ab(w, h)
    x, y = a * 2 - 1, b * 2 - 1
    r = np.sqrt(x * x + y * y)
    c = mix(np.ones((h, w, 3)) * rgb(236, 72, 108), rgb(255, 132, 152), sstep(-.7, .6, -y))
    c = mix(c, rgb(214, 50, 88), sstep(.10, .02, np.abs(x)) * sstep(-.1, .5, y) * .8)
    c = mix(c, rgb(255, 190, 196), sstep(.3, .1, np.sqrt((x + .35) ** 2 + (y + .15) ** 2)) * .8)
    img[ys, xs] = c


def dilate(img, filled, steps):
    for _ in range(steps):
        acc = np.zeros_like(img)
        num = np.zeros(filled.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            f = np.roll(filled, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * f[..., None]
            num += f
        new = (~filled) & (num > 0)
        img[new] = acc[new] / num[new][:, None]
        filled = filled | new


# ----------------------------------------------------------------------- AO
def bake_ao(targets, occluders, samples, distance):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    enable_gpu(scene)
    scene.cycles.samples = samples
    image = bpy.data.images.new('ao', ATLAS, ATLAS, alpha=False, float_buffer=True)
    image.pixels.foreach_set(np.ones(ATLAS * ATLAS * 4, np.float32))
    mat = bpy.data.materials.new('ao')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = distance
    ao.samples = 16
    em = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nt.links.new(ao.outputs['AO'], em.inputs['Strength'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    nt.nodes.active = tex
    obs, extra = [], []
    for part in targets:
        ob = M.temp_object(part.verts, part.tris, part.uv)
        ob.data.materials.append(mat)
        ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
        obs.append(ob)
    for part in occluders:
        extra.append(M.temp_object(part.verts, part.tris))
    for ob in scene.objects:
        ob.select_set(False)
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.bake(type='EMIT', margin=8, use_clear=False)
    data = np.empty(ATLAS * ATLAS * 4, np.float32)
    image.pixels.foreach_get(data)
    for ob in obs + extra:
        M.drop(ob)
    bpy.data.materials.remove(mat)
    bpy.data.images.remove(image)
    return data.reshape(ATLAS, ATLAS, 4)[..., 0].astype(float)


def enable_gpu(scene):
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                prefs.compute_device_type = kind
            except TypeError:
                continue
            prefs.get_devices()
            found = [d for d in prefs.devices if d.type == kind]
            if found:
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = 'GPU'
                return kind
    except Exception as error:  # pragma: no cover - CPU is fine
        print('GPU unavailable:', error)
    scene.cycles.device = 'CPU'
    return 'CPU'


def apply_ao(img, ao, strength):
    shade = (1 - np.clip(ao, 0, 1))[..., None] * strength
    return img * (1 - shade * np.array([.50, .80, .86]))


def write_png(path, rgb8):
    """Plain lossless 8 bit RGB PNG, rows given from top to bottom."""
    h, w, _ = rgb8.shape
    rows = rgb8.reshape(h, w * 3).astype(np.int16)
    out = np.empty((h, w * 3 + 1), np.uint8)
    out[:, 0] = 2  # 'up' filter
    out[:, 1:] = (rows - np.vstack([np.zeros((1, w * 3), np.int16), rows[:-1]])) & 255

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(out.tobytes(), 9)) + chunk(b'IEND', b''))


def atlas(src, head, shells, parts, path, quality):
    """Paint the atlas and save it twice: JPEG at path (the size to ship) and
    the lossless PNG beside it. shells = [head_part, body_part]."""
    rng = np.random.default_rng(7)
    owner, pos, nor = rasterize(shells)
    img = np.ones((ATLAS, ATLAS, 3)) * ORANGE
    cream = np.zeros((ATLAS, ATLAS))
    for k, part in enumerate(shells):
        m = owner == k
        if part.name == 'head':
            col, cr = paint_head(src, head, pos[m], nor[m])
        else:
            col, cr = paint_body(pos[m], nor[m])
        img[m], cream[m] = col, cr
    fur(img, cream, pos, owner, shells, rng)

    base = {p.name: p for p in parts}
    # the crown and the chain ground themselves; the swinging tablet and the
    # cape must not leave a shadow behind
    occl_main = [p for p in parts if p.paint in ('gold', 'bronze', 'ruby')
                 and p.bone != 'medal' and not p.name.startswith(('cape', 'clasp'))]
    ao = bake_ao(shells, occl_main, 96, .30)
    shaded = apply_ao(img, np.power(ao, 1.0), .60)
    img = np.where((owner >= 0)[..., None], shaded, img)
    dilate(img, owner >= 0, 6)

    paint_rects(img, rng)
    cape = [base['cape_out'], base['cape_in']]
    # only the head shades the cape: a shadow of the tail would stay behind
    ao = bake_ao(cape, shells[:1], 64, .22)
    for rect in (M.CAPE_OUT, M.CAPE_IN):
        ys, xs, _, _ = rect_pixels(rect)
        img[ys, xs] = apply_ao(img[ys, xs], ao[ys, xs], .45)

    img = np.clip(img, 0, 1)
    # Blender counts rows from the bottom, files from the top
    write_png(path.with_suffix('.png'), np.round(img[::-1] * 255).astype(np.uint8))
    out = bpy.data.images.new('hero_atlas', ATLAS, ATLAS, alpha=False)
    rgba = np.ones((ATLAS, ATLAS, 4), np.float32)
    rgba[..., :3] = img
    out.pixels.foreach_set(rgba.ravel())
    out.filepath_raw = str(path)
    out.file_format = 'JPEG'
    out.save(filepath=str(path), quality=quality)
    bpy.data.images.remove(out)
    return path
