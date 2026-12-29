"""Sculpt the emperor cat: one continuous skinned body, a head shell that keeps
the project mascot's proportions and face, crown, cape, medal, shades and the
parts that the expression morphs drive.

The mascot .blend is only read. Face features, crown and medal reuse its
meshes. Body, limbs, ears, cape and mouth are rebuilt so they can bend.
"""
import bpy
import numpy as np

import hero_rig as R
from hero_sdf import (Radial, radial_table, surface_nets, refine_joint_seams, gradient, smin, smax, sphere,
                      ellipsoid, round_cone, unit)

EXPRESSIONS = ['panic_roll', 'smirk_scheming', 'shades_jackpot', 'berserk_redeye',
               'wronged_tears', 'throne_rain']
MORPHS = EXPRESSIONS + ['blink']
DZ = .085            # head raised so the legs read
LODS = ('high', 'med', 'low')
V = R.v
MX = np.array([-1.0, 1.0, 1.0])

# ----------------------------------------------------------------- atlas
ATLAS = 1024
MAIN_RECT = (0.0, .30, 1.0, 1.0)     # head and body charts
CAPE_OUT = (.0, .0, .50, .29)
CAPE_IN = (.505, .0, .655, .14)
MOUTH_RECT = (.505, .145, .645, .285)
TONGUE_RECT = (.650, .225, .705, .285)
SWATCHES = ['gold', 'bronze', 'jewel', 'ruby', 'carmine', 'jade', 'jadehole', 'lens', 'frame', 'eyewhite',
            'iris', 'redeye', 'lid', 'brow', 'nose', 'pink', 'tear', 'white', 'ink', 'pupil']
CELL = .066


def swatch_box(name):
    i = SWATCHES.index(name)
    col, row = i % 5, i // 5
    x0, y0 = .668 + col * CELL, .002 + row * .054
    return (x0, y0, x0 + CELL - .004, y0 + .052)


def swatch_uv(name, a, b):
    """a, b in [-1,1] -> uv inside the swatch cell."""
    x0, y0, x1, y1 = swatch_box(name)
    a = np.clip(a, -1, 1) * .86
    b = np.clip(b, -1, 1) * .86
    return np.stack([(x0 + x1) / 2 + a * (x1 - x0) / 2, (y0 + y1) / 2 + b * (y1 - y0) / 2], -1)


def rect_uv(rect, a, b):
    x0, y0, x1, y1 = rect
    m = .006
    return np.stack([x0 + m + np.clip(a, 0, 1) * (x1 - x0 - 2 * m),
                     y0 + m + np.clip(b, 0, 1) * (y1 - y0 - 2 * m)], -1)


# ----------------------------------------------------------------- parts
class Part:
    def __init__(self, name, verts, tris, paint, uv=None, bone=None, morph=None, weights=None,
                 smooth_angle=60, **meta):
        self.name, self.paint, self.bone, self.morph = name, paint, bone, morph
        self.verts = np.asarray(verts, float)
        self.tris = np.asarray(tris, np.int64)
        self.uv = uv            # (tris, 3, 2)
        self.weights = weights  # (verts, bones)
        self.smooth_angle = smooth_angle
        self.meta = meta

    def vert_uv(self, per_vertex):
        self.uv = per_vertex[self.tris]
        return self

    def morphed(self, name):
        if self.morph is None:
            return self.verts
        out = self.morph(name, self.verts)
        return self.verts if out is None else out


def vertex_normals(verts, tris):
    f = verts[tris]
    n = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
    out = np.zeros_like(verts)
    for i in range(3):
        np.add.at(out, tris[:, i], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def matcap_uv(part, name):
    n = vertex_normals(part.verts, part.tris)
    return part.vert_uv(swatch_uv(name, n[:, 0], n[:, 2] * .92 - n[:, 1] * .22))


def flat_uv(part, name):
    p = part.verts
    c, r = p.mean(0), np.maximum((p.max(0) - p.min(0)) / 2, 1e-6)
    q = (p - c) / r
    return part.vert_uv(swatch_uv(name, q[:, 0] * .5, q[:, 2] * .5))


# ----------------------------------------------------------- blender helpers
def mesh_arrays(me, with_uv):
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    n = len(me.loop_triangles)
    tri = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tri)
    uv = None
    if with_uv:
        loops = np.empty(n * 3, np.int32)
        me.loop_triangles.foreach_get('loops', loops)
        data = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', data)
        uv = data.reshape(-1, 2)[loops].reshape(n, 3, 2).astype(float)
    return co.reshape(-1, 3).astype(float), tri.reshape(-1, 3).astype(np.int64), uv


def temp_object(verts, tris, uv=None):
    me = bpy.data.meshes.new('tmp')
    me.from_pydata(verts.tolist(), [], tris.tolist())
    me.update()
    if uv is not None:
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.asarray(uv, np.float32).reshape(-1))
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def drop(ob):
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)


def decimate(verts, tris, target, uv=None):
    if len(tris) <= target:
        return verts, tris, uv
    ob = temp_object(verts, tris, uv)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = target / len(tris)
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    res = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    out = mesh_arrays(res, uv is not None)
    bpy.data.meshes.remove(res)
    drop(ob)
    return out


def load_source(path):
    """Evaluated world space triangles of every mesh and curve of the mascot."""
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    out = {}
    for o in scene.objects:
        if o.type not in ('MESH', 'CURVE'):
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        co, tri, _ = mesh_arrays(me, False)
        m = np.array(e.matrix_world)
        co = co @ m[:3, :3].T + m[:3, 3]
        if np.linalg.det(m[:3, :3]) < 0:
            tri = tri[:, ::-1]
        out[o.name] = (co, tri.copy())
        e.to_mesh_clear()
    return out


# ------------------------------------------------------------------ body sdf
def torso_sdf(p):
    d = smin(ellipsoid(p, (0, 0, .86), (.57, .50, .50)), ellipsoid(p, (0, -.01, 1.11), (.45, .40, .31)), .12)
    d = smin(d, ellipsoid(p, (0, .05, .74), (.58, .50, .28)), .1)      # hips
    d = smin(d, ellipsoid(p, (0, -.21, .80), (.50, .40, .42)), .11)    # belly
    return smin(d, round_cone(p, (0, 0, 1.18), (0, 0, 1.46), .34, .30), .07)


PAW_AXIS = unit(R.PAW - R.WRIST)
TOE_SIDE = unit(np.cross(PAW_AXIS, V(1, 0, 0)))  # roughly front <-> back
if TOE_SIDE[1] > 0:
    TOE_SIDE = -TOE_SIDE
# big round paws
TOES = [R.PAW + PAW_AXIS * .17 + TOE_SIDE * s for s in (.128, .0, -.128)]
PALM = R.PAW + V(.005, -.215, -.012)
PALM_R = (.098, .046, .082)
BEANS = [t + V(0, -.082, .012) for t in TOES]


def paw_sdf(p):
    d = ellipsoid(p, R.PAW, (.248, .235, .25))
    for c in TOES:
        d = smin(d, sphere(p, c, .10), .022)
    d = smin(d, ellipsoid(p, PALM, PALM_R), .016)
    for c in BEANS:
        d = smin(d, sphere(p, c, .04), .012)
    return d


def arm_upper_sdf(p):
    return smin(round_cone(p, R.SHOULDER, R.ELBOW, .19, .165),
                round_cone(p, R.ELBOW, R.WRIST, .165, .172), .05)


def arm_sdf(p):
    return smin(arm_upper_sdf(p), paw_sdf(p), .028)


FOOT_X = float(R.ANKLE[0])
FOOT_C = V(FOOT_X, -.07, .145)
FOOT_TOES = [V(FOOT_X + dx, -.29 + abs(dx) * .18, .10) for dx in (-.115, 0, .115)]


def foot_sdf(p):
    d = ellipsoid(p, FOOT_C, (.215, .26, .148))
    for c in FOOT_TOES:
        d = smin(d, sphere(p, c, .092), .022)
    d = smin(d, sphere(p, R.ANKLE + V(0, 0, -.035), .155), .05)
    return smax(d, .004 - p[:, 2], .028)


def leg_upper_sdf(p):
    return smin(round_cone(p, R.HIP, R.KNEE, .23, .178), round_cone(p, R.KNEE, R.ANKLE, .178, .15), .05)


def leg_sdf(p):
    return smin(leg_upper_sdf(p), foot_sdf(p), .03)


def catmull(pts, n, closed=False):
    pts = [np.asarray(q, float) for q in pts]
    k = len(pts)
    out = []
    segs = k if closed else k - 1
    for s in range(segs):
        if closed:
            p0, p1, p2, p3 = (pts[(s + j - 1) % k] for j in range(4))
        else:
            p1, p2 = pts[s], pts[s + 1]
            p0 = pts[s - 1] if s > 0 else 2 * p1 - p2
            p3 = pts[s + 2] if s + 2 < k else 2 * p2 - p1
        for i in range(n):
            t = i / n
            out.append(.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                             + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(pts[-1])
    return np.array(out)


TAIL_CURVE = catmull(R.TAIL + [R.TAIL_CURL], 5)


def tail_radius(t):
    return np.interp(t, [0, .25, .6, .84, .93, 1], [.152, .134, .128, .158, .142, .096])


def tail_sdf(p):
    d = None
    n = len(TAIL_CURVE) - 1
    for i in range(n):
        s = round_cone(p, TAIL_CURVE[i], TAIL_CURVE[i + 1], tail_radius(i / n), tail_radius((i + 1) / n))
        d = s if d is None else np.minimum(d, s)
    return d


def body_groups(p):
    q = p * MX
    return {'torso': torso_sdf(p), 'armL': arm_sdf(p), 'armR': arm_sdf(q),
            'legL': leg_sdf(p), 'legR': leg_sdf(q), 'tail': tail_sdf(p)}


def body_sdf(p):
    g = body_groups(p)
    d = smin(g['torso'], g['armL'], .048)
    d = smin(d, g['armR'], .048)
    d = smin(d, g['legL'], .062)
    d = smin(d, g['legR'], .062)
    return smin(d, g['tail'], .05)


# ------------------------------------------------------------------ head sdf
def ear_sdf(p):
    a, b = R.EAR_BASE, R.EAR_TIP
    length = np.linalg.norm(b - a)
    up = (b - a) / length
    front = unit(V(0, -1, 0) - up * (up @ V(0, -1, 0)))
    side = np.cross(up, front)
    q = p - a
    flat = np.stack([q @ side, (q @ front) * 2.0, q @ up], 1)
    outer = round_cone(flat, V(0, 0, -.12), V(0, 0, length - .10), .34, .135) / 1.35
    cup = round_cone(flat, V(0, .28, .02), V(0, .20, length - .19), .19, .07) / 1.35
    return smax(outer, -cup, .03), cup


TUFTS = [((-.80, -.24, 1.66), (-1.07, -.25, 1.575)), ((-.84, -.20, 1.84), (-1.10, -.20, 1.79)),
         ((.82, -.19, 1.70), (1.075, -.19, 1.62)), ((.86, -.16, 1.88), (1.11, -.16, 1.835))]
# the sculpted skull is flat behind and on top: fill it towards a ball
ROUND = ((0.0, .09, 1.99), (1.0, .85, .88))
CHEEKS = ((.60, -.33, 1.595), (.41, .38, .29))


class Head:
    def __init__(self, src):
        def shell(name):
            p, t = src[name]
            c = (p.max(0) + p.min(0)) / 2
            return Radial(c, radial_table(p, t, c), (0, 0, DZ))
        self.skull = shell('Orange mochi')
        self.bib = shell('Vanilla bib')
        self.cheeks = [shell('Mochi cheeks'), shell('Mochi cheeks.001')]

    def muzzle(self, p):
        return np.minimum(self.cheeks[0](p), self.cheeks[1](p))

    def face(self, p):
        """The mascot's own shells, where the painted markings live."""
        d = smin(self.skull(p), self.bib(p), .022)
        return smin(d, self.muzzle(p), .026)

    def __call__(self, p, puff=True):
        d = self.face(p)
        if puff:
            d = smin(d, ellipsoid(p, V(*ROUND[0]), ROUND[1]), .14)
            for side in (p, p * MX):
                d = smin(d, ellipsoid(side, V(*CHEEKS[0]), CHEEKS[1]), .12)
        flat = p * np.array([1, 1.55, 1])
        for a, b in TUFTS:
            a = V(*a) + V(0, 0, DZ)
            b = V(*b) + V(0, 0, DZ)
            d = smin(d, round_cone(flat, a * (1, 1.55, 1), b * (1, 1.55, 1), .14, .07) / 1.2, .06)
        d = smin(d, ear_sdf(p)[0], .075)
        return smin(d, ear_sdf(p * MX)[0], .075)

    def lean(self, p):
        """The head without the fuller cheeks and the rounder back."""
        return self(p, False)

    def unpuff(self, p):
        """Where a point of the finished head lies on the lean one, so that the
        muzzle, bib and cheek stripes keep their drawing on the fuller shape."""
        out = p.copy()
        away = np.flatnonzero((self.lean(p) > .006) & (p[:, 2] < 2.2))
        q = out[away]
        for _ in range(6):
            g = gradient(self.lean, q)
            q -= g * (self.lean(q) / np.maximum(np.einsum('ij,ij->i', g, g), .2))[:, None]
        out[away] = q
        return out

    def follow(self, points):
        """Carry points that rode on the lean head out with the fuller cheeks."""
        d = points - R.HEAD_C
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        far = R.HEAD_C + d * 1.8
        new, old = (np.linalg.norm(self.ray(far, -d, 1.7, fn=fn) - R.HEAD_C, axis=1) for fn in (self, self.lean))
        return points + d * np.maximum(new - old, 0)[:, None]

    # surface queries used by the face parts
    def front(self, x, z, lift=0.0):
        """First surface point seen from the front at (x, z)."""
        x, z = np.asarray(x, float), np.asarray(z, float)
        o = np.stack([x, np.full_like(x, -1.5), z], -1)
        return self.ray(o, V(0, 1, 0), 1.6) - V(0, lift, 0)

    def ray(self, origins, direction, length, step=.015, fn=None):
        fn = fn or self
        o = np.atleast_2d(origins)
        d = np.broadcast_to(direction, o.shape)
        n = int(length / step) + 1
        # Query the whole row of samples together. Most eyelid, whisker and
        # fang rays are short groups of just one to thirteen surface points.
        depths = np.arange(1, n) * step
        samples = o[:, None] + d[:, None] * depths[None, :, None]
        inside = fn(samples.reshape(-1, 3)).reshape(len(o), -1) < 0
        done = inside.any(1)
        hi = depths[inside.argmax(1)]
        lo = hi - step
        for _ in range(12):
            mid = (lo + hi) / 2
            inside = fn(o + d * mid[:, None]) < 0
            hi = np.where(inside, mid, hi)
            lo = np.where(inside, lo, mid)
        out = o + d * np.where(done, hi, length)[:, None]
        return out.reshape(np.shape(origins))

    def stick(self, points, heights, iterations=4):
        """Move points until they float at the given signed height over the head."""
        p = points.copy()
        for _ in range(iterations):
            g = gradient(self, p)
            g2 = np.maximum(np.einsum('ij,ij->i', g, g), .2)
            p -= g * ((self(p) - heights) / g2)[:, None]
        return p


# ---------------------------------------------------------------- generators
def grid_tris(nu, nv, offset=0, flip=False, wrap=False):
    tris = []
    cols = nu if wrap else nu - 1
    for j in range(nv - 1):
        for i in range(cols):
            a = offset + j * nu + i
            b = offset + j * nu + (i + 1) % nu
            c, d = a + nu, b + nu
            tris += [[a, c, b], [b, c, d]]
    t = np.array(tris)
    return t[:, ::-1] if flip else t


def tube(points, radius, sides, closed=False, caps=True):
    """Sweep a ring along a polyline; returns verts, tris, ring param."""
    points = np.asarray(points, float)
    n = len(points)
    radius = np.broadcast_to(radius, n)
    if closed:
        tang = np.roll(points, -1, 0) - np.roll(points, 1, 0)
    else:
        tang = np.gradient(points, axis=0)
    tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-9)
    ref = V(0, 0, 1) if abs(tang[0] @ V(0, 0, 1)) < .9 else V(1, 0, 0)
    nrm = unit(np.cross(tang[0], ref))
    rings = []
    for i in range(n):
        nrm = unit(nrm - tang[i] * (nrm @ tang[i]))
        bi = np.cross(tang[i], nrm)
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        rings.append(points[i] + radius[i] * (np.cos(a)[:, None] * nrm + np.sin(a)[:, None] * bi))
    verts = np.concatenate(rings)
    param = np.repeat(np.arange(n), sides)
    rows = n + (1 if closed else 0)
    tris = []
    for j in range(rows - 1):
        for i in range(sides):
            a = (j % n) * sides + i
            b = (j % n) * sides + (i + 1) % sides
            c = ((j + 1) % n) * sides + i
            d = ((j + 1) % n) * sides + (i + 1) % sides
            tris += [[a, b, c], [b, d, c]]
    if not closed and caps:
        for end, row in ((0, 0), (1, n - 1)):
            k = len(verts)
            verts = np.vstack([verts, points[row] + tang[row] * radius[row] * (.7 if end else -.7)])
            param = np.append(param, row)
            for i in range(sides):
                a, b = row * sides + i, row * sides + (i + 1) % sides
                tris.append([k, b, a] if not end else [k, a, b])
    tris = np.array(tris)
    # outward orientation
    f = verts[tris]
    centers = points[param[tris[:, 0]]]
    s = np.einsum('ij,ij->', np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]), f.mean(1) - centers)
    if s < 0:
        tris = tris[:, ::-1]
    return verts, tris, param


def ellipsoid_mesh(center, radii, nu, nv):
    verts = [np.array(center) + V(0, 0, radii[2])]
    for j in range(1, nv):
        th = np.pi * j / nv
        for i in range(nu):
            ph = 2 * np.pi * i / nu
            verts.append(np.array(center) + np.array(radii) * V(np.sin(th) * np.cos(ph),
                                                               np.sin(th) * np.sin(ph), np.cos(th)))
    verts.append(np.array(center) - V(0, 0, radii[2]))
    tris = []
    for i in range(nu):
        tris.append([0, 1 + i, 1 + (i + 1) % nu])
    for j in range(nv - 2):
        for i in range(nu):
            a, b = 1 + j * nu + i, 1 + j * nu + (i + 1) % nu
            tris += [[a, a + nu, b], [b, a + nu, b + nu]]
    last = len(verts) - 1
    base = 1 + (nv - 2) * nu
    for i in range(nu):
        tris.append([last, base + (i + 1) % nu, base + i])
    return np.array(verts), np.array(tris)


def orient(verts, tris, direction):
    """Flip an open patch so that it faces the given direction."""
    f = verts[tris]
    n = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]).sum(0)
    return tris if n @ direction >= 0 else tris[:, ::-1]


# --------------------------------------------------------------------- face
EYES = {'R': ('Eye white', 'Pupil.001'), 'L': ('Eye white.001', 'Pupil.003')}


class EyeFrame:
    """Use the original eye centres, gaze and size to build one convex eye
    surface. The pigment boundaries share rings in every expression and LOD.
    """
    def __init__(self, src, names):
        def center(n):
            p = src[n][0]
            return (p.max(0) + p.min(0)) / 2 + V(0, 0, DZ)
        self.c = center(names[0])
        self.n = unit((self.c - R.HEAD_C) * (1, 1, .35))
        self.u = unit(V(0, 0, 1) - self.n * self.n[2])
        self.r = np.cross(self.u, self.n)
        white = src[names[0]][0] + V(0, 0, DZ) - self.c
        self.span = np.array([(white @ axis).max() for axis in (self.r, self.u)]) * (1.07, 1.06)
        pupil = center(names[1]) - self.c
        # Counter the two outward-facing corneal normals in the front view.
        self.gaze = np.array([pupil @ self.r, pupil @ self.u]) * (.28, .22)
        self.gaze[0] -= .045 * self.n[0]

    def surface(self, head, xy, height):
        base = self.c + xy[:, :1] * self.r + xy[:, 1:2] * self.u
        face = head.ray(base + self.n * .5, -self.n, .95)
        return face + np.asarray(height).reshape(-1, 1) * self.n

    def hidden(self, shape):
        # A small buried copy keeps meaningful normals for morph-only parts.
        return self.c - self.n * .30 + .05 * (shape - shape.mean(0))


def eye_parts(head, frame, side, lod):
    seg = {'high': 32, 'med': 22, 'low': 14}[lod]
    angle = np.arange(seg) * (2 * np.pi / seg)
    ring = np.stack([np.cos(angle), np.sin(angle)], 1)
    # The dark outer ring thickens gently over the upper eyelid.
    edge = ring * frame.span
    white = edge * (1 - .064 - .029 * ring[:, 1:2])
    iris_size = frame.span * (.733, .765)
    pupil_size = iris_size * (.875, .885)

    def gaze(name):
        if name == 'panic_roll':
            return frame.gaze * .85 + (0, .068), .49
        if name == 'wronged_tears':
            return frame.gaze * .58, 1.105
        return frame.gaze, 1.

    def cap(xy, name, lift=0):
        r2 = np.sum((xy / frame.span) ** 2, axis=1)
        depth = .012 + .095 * (1 - r2) + lift
        xy = xy.copy()
        if name == 'smirk_scheming':
            xy[:, 1] -= .049 * R.sstep(.065, .285, xy[:, 1])
        elif name == 'panic_roll':
            xy *= (1.085, 1.09)
        elif name == 'wronged_tears':
            xy *= (1.036, 1.04)
        elif name == 'shades_jackpot':
            xy[:, 1] = xy[:, 1] * .46 - .02
            depth -= .043
        return frame.surface(head, xy, depth)

    def eye(name):
        center, scale = gaze(name)
        pupil = ring * pupil_size * scale
        iris = center + ring * iris_size * scale
        xy = np.concatenate([center[None], center + pupil * .5, center + pupil, iris,
                             (iris + white) * .5, white, edge])
        return cap(xy, name)

    # Per-corner UVs let adjacent bands use different swatches without
    # overlapping spheres, visible white cracks or extra materials.
    neutral = eye(None)
    tris, uv = [], []
    for k, paint in enumerate(('pupil', 'pupil', 'iris', 'eyewhite', 'eyewhite', 'ink')):
        start = 1 + k * seg
        for j in range(seg):
            a, b = start + j, start + (j + 1) % seg
            if k:
                tris.extend([[a - seg, a, b], [a - seg, b, b - seg]])
            else:
                tris.append([0, a, b])
        idx = np.asarray(tris[-(2 if k else 1) * seg:])
        if paint == 'pupil':
            coords = np.concatenate([np.zeros((1, 2)), .5 * ring, ring])[idx]
        else:
            q = (idx - 1) % seg
            radial = np.where(idx < start, .77, 1.) if paint == 'iris' else .76
            coords = ring[q] * np.asarray(radial)[..., None]
        uv.append(swatch_uv(paint, coords[..., 0], coords[..., 1]))

    def open_shape(name, verts):
        if name in ('blink', 'throne_rain'):
            return frame.hidden(verts)
        if name in ('smirk_scheming', 'panic_roll', 'wronged_tears', 'shades_jackpot'):
            return eye(name)

    parts = [Part('eye_' + side, neutral, orient(neutral, np.array(tris), frame.n), 'eyewhite',
                  uv=np.concatenate(uv), bone='head', morph=open_shape, smooth_angle=180)]

    def glint(offset, radii):
        n = seg // 2
        circle = ring[::2] * radii
        xy = np.vstack([np.zeros((1, 2)), circle])
        bump = np.full(n + 1, .013)
        bump[0] += .009

        def points(name):
            center, scale = gaze(name)
            size = 1.32 if name == 'wronged_tears' else 1.
            return cap(center + (xy * size + offset) * scale, name, bump)

        def morph(name, verts):
            if name in ('blink', 'throne_rain', 'berserk_redeye'):
                return frame.hidden(verts)
            return points(name)

        t = np.array([[0, j + 1, (j + 1) % n + 1] for j in range(n)])
        p = points(None)
        return flat_uv(Part('spark_' + side, p, orient(p, t, frame.n), 'white',
                            bone='head', morph=morph, smooth_angle=180), 'white')

    parts += [glint((-.054, .071), (.048, .056)), glint((.068, -.034), (.022, .023))]
    # The red lens shares the iris contour and sits just above the cornea.
    ab = np.vstack([np.zeros((1, 2)), ring * .55, ring])
    red = cap(frame.gaze + ab * iris_size * 1.03, None, .019)
    part = Part('redeye_' + side, frame.hidden(red), np.asarray(tris[:3 * seg]), 'redeye', bone='head',
                morph=lambda name, verts: red if name == 'berserk_redeye' else None, smooth_angle=180)
    parts.append(part.vert_uv(swatch_uv('redeye', ab[:, 0], ab[:, 1])))
    return parts


def lashes(head, frame, side, lod):
    n = {'high': 15, 'med': 11, 'low': 8}[lod]
    x = np.linspace(-1, 1, n)
    width = .026 * (1 - .76 * x ** 4)

    def closed(curve):
        xy = np.stack([np.tile(x * .223, 2), np.concatenate([curve + width, curve - width])], 1)
        return frame.surface(head, xy, .024)

    blink = closed(-.035 - .06 * (1 - x ** 2))
    happy = closed(-.055 + .12 * (1 - x ** 2))
    shapes = {'blink': blink, 'throne_rain': happy}
    part = Part('lash_' + side, frame.hidden(blink), orient(blink, grid_tris(n, 2), frame.n), 'ink',
                bone='head', morph=lambda name, verts: shapes.get(name), smooth_angle=180)
    return flat_uv(part, 'ink')


def tears(head, frame, side, seg):
    out = 1 if side == 'L' else -1
    n = 7
    k = np.linspace(0, 1, n)
    x = out * (.02 + .09 * k)
    y = -.20 - .30 * k
    base = frame.c + x[:, None] * frame.r + y[:, None] * frame.u
    path = head.ray(base + frame.n * .5, -frame.n, .9) + frame.n * .012
    sv, st, _ = tube(path, .02 + .018 * k, max(4, seg // 2))
    drop_c = path[-1] + frame.n * .022 - frame.u * .025
    dv, dt = ellipsoid_mesh((0, 0, 0), (1, 1, 1), seg, max(4, seg // 2))
    z = dv[:, 2]
    taper = 1 - .55 * np.maximum(z, 0)
    dv = drop_c + dv[:, :1] * taper[:, None] * .068 * frame.r + z[:, None] * .098 * frame.u \
        + dv[:, 1:2] * taper[:, None] * .045 * frame.n
    dt = orient_closed(dv, dt)
    shape = np.concatenate([sv, dv])
    tris = np.concatenate([st, dt + len(sv)])
    part = Part('tear_' + side, frame.hidden(shape), tris, 'tear', bone='head',
                morph=lambda name, verts, sh=shape: sh.copy() if name == 'wronged_tears' else None,
                smooth_angle=80)
    ab = shape - drop_c
    part.vert_uv(swatch_uv('tear', ab @ frame.r / .08, ab @ frame.u / .3))
    return part


def orient_closed(verts, tris):
    f = verts[tris] - verts.mean(0)
    vol = np.einsum('ij,ij->i', f[:, 0], np.cross(f[:, 1], f[:, 2])).sum()
    return tris if vol > 0 else tris[:, ::-1]


# Brow poses in the tangent frame of each eye: height, inner lift, arch and
# thickness. Rounded spindle ends stay soft at the size of a phone display.
BROW_REST = (.328, .008, .047, .048)
BROW_POSE = {
    'panic_roll': (.374, .026, .064, .048),
    'shades_jackpot': (.341, .019, .071, .046),
    'berserk_redeye': (.270, -.110, .026, .061),
    'wronged_tears': (.363, .080, .029, .046),
    'throne_rain': (.318, .010, .068, .049),
}


def brow(head, frame, side, lod):
    sides, rows = {'high': (8, 12), 'med': (6, 8), 'low': (5, 5)}[lod]
    shell, tris = ellipsoid_mesh((0, 0, 0), (1, 1, 1), sides, rows)
    depth, profile, u = shell.T
    inward = 1 if side == 'R' else -1

    def pose(height, tilt, arch, radius):
        x = u * .205
        y = height + inward * tilt * u + arch * (1 - u * u) + profile * radius
        return frame.surface(head, np.stack([x, y], 1), .014 + .037 * depth)

    def morph(name, verts):
        if name == 'smirk_scheming':
            return pose(.354, .022, .049, .047) if side == 'L' else pose(.293, -.010, .040, .047)
        if name in BROW_POSE:
            return pose(*BROW_POSE[name])

    p = pose(*BROW_REST)
    part = Part('brow_' + side, p, orient_closed(p, tris), 'brow', bone='head', morph=morph, smooth_angle=180)
    return part.vert_uv(swatch_uv('brow', u, profile))


MOUTH_C = (.085, 1.456 + DZ)
MOUTHS = {
    None: [(-.015, .11), (.27, .165), (.258, .008), (.155, -.155), (.028, -.188), (-.135, -.143), (-.232, -.004), (-.258, .112)],
    'panic_roll': [(0, .072), (.088, .046), (.118, -.048), (.088, -.14), (0, -.172), (-.088, -.14), (-.118, -.048), (-.088, .046)],
    'smirk_scheming': [(-.01, .082), (.27, .178), (.262, .052), (.17, -.092), (.03, -.135), (-.115, -.098), (-.214, .02), (-.222, .09)],
    'shades_jackpot': [(-.01, .1), (.295, .158), (.262, .015), (.15, -.122), (0, -.162), (-.15, -.122), (-.262, .015), (-.295, .158)],
    'berserk_redeye': [(0, .115), (.29, .14), (.305, -.055), (.225, -.205), (0, -.222), (-.225, -.205), (-.305, -.055), (-.29, .14)],
    'wronged_tears': [(0, .05), (.165, -.012), (.185, -.082), (.092, -.042), (0, -.014), (-.092, -.046), (-.185, -.082), (-.165, -.012)],
    'throne_rain': [(0, .105), (.325, .172), (.29, -.022), (.17, -.19), (0, -.232), (-.17, -.19), (-.29, -.022), (-.325, .172)],
}
TONGUES = {None: (.012, -.108, .138, .062), 'smirk_scheming': (.035, -.078, .105, .038), 'panic_roll': (0, -.12, .06, .036), 'shades_jackpot': (0, -.09, .12, .052),
           'berserk_redeye': (0, -.14, .17, .058), 'throne_rain': (0, -.135, .175, .072)}
FANGS = {None: (.172, .128), 'smirk_scheming': (.172, .122), 'shades_jackpot': (.18, .112),
         'berserk_redeye': (.19, .118), 'throne_rain': (.2, .132)}


def mouth_parts(head, lod):
    per, rings = {'high': (4, 4), 'med': (3, 3), 'low': (2, 2)}[lod]
    seg = per * 8
    mx, mz = MOUTH_C

    def disc(outline, center, lift):
        pts = [center[None]]
        for k in range(1, rings + 1):
            pts.append(center + (outline - center) * (k / rings))
        q = np.concatenate(pts)
        return head.front(q[:, 0] + mx, q[:, 1] + mz, lift)

    def topology(shape):
        tris = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
        for k in range(rings - 1):
            for i in range(seg):
                a, b = 1 + k * seg + i, 1 + k * seg + (i + 1) % seg
                tris += [[a, a + seg, b], [b, a + seg, b + seg]]
        return orient(shape, np.array(tris), V(0, -1, 0))

    shapes, tongues, fangs = {}, {}, {}
    fang_v, fang_t = ellipsoid_mesh((0, 0, 0), (1, 1, 1), 6 if lod != 'low' else 4, 4 if lod != 'low' else 3)
    fang_t = orient_closed(fang_v, fang_t)
    z = fang_v[:, 2]
    fang_unit = np.stack([fang_v[:, 0] * np.clip(.5 + .7 * z, .06, 1), fang_v[:, 1] * np.clip(.5 + .7 * z, .06, 1), z], 1)
    buried = head.front(np.array([mx]), np.array([mz - .03]))[0] + V(0, .09, 0)
    for key, outline in MOUTHS.items():
        o = catmull(outline, per, closed=True)
        shapes[key] = disc(o, o.mean(0), .016)
        if key in TONGUES:
            cx, cz, a, b = TONGUES[key]
            ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
            ang = np.pi / 2 - ang
            ell = np.stack([cx + a * np.cos(ang), cz + b * np.sin(ang)], 1)
            t = disc(ell, np.array([cx, cz]), .03)
            r = np.concatenate([[0]] + [np.full(seg, k / rings) for k in range(1, rings + 1)])
            t[:, 1] -= .016 * (1 - r ** 2)
            tongues[key] = t
        else:
            tongues[key] = np.tile(buried, (1 + rings * seg, 1))
        if key in FANGS:
            fx, fz = FANGS[key]
            top = head.front(np.array([mx + fx]), np.array([mz + fz - .04]), .034)[0]
            fangs[key] = top + fang_unit * (.036, .026, .058)
        else:
            fangs[key] = np.tile(buried, (len(fang_unit), 1))

    def morpher(table):
        def fn(name, verts):
            if name in table:
                return table[name].copy()
            return None
        return fn

    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ab = np.concatenate([[[0, 0]]] + [np.stack([np.cos(np.pi / 2 - ang), np.sin(np.pi / 2 - ang)], 1) * (k / rings)
                                      for k in range(1, rings + 1)])
    mouth = Part('mouth', shapes[None], topology(shapes[None]), 'mouth', morph=morpher(shapes), bone='mouth', smooth_angle=80)
    mouth.vert_uv(rect_uv(MOUTH_RECT, .5 + .5 * ab[:, 0], .5 + .5 * ab[:, 1]))
    tongue = Part('tongue', tongues[None], topology(tongues[None]), 'tongue', morph=morpher(tongues), bone='mouth', smooth_angle=80)
    tongue.vert_uv(rect_uv(TONGUE_RECT, .5 + .5 * ab[:, 0], .5 + .5 * ab[:, 1]))
    fang = Part('fang', fangs[None], fang_t, 'white', morph=morpher(fangs), bone='head')
    fang.vert_uv(swatch_uv('white', fang_unit[:, 0] * .4, fang_unit[:, 2] * .8))
    return [mouth, tongue, fang]


def small_face(src, head, lod):
    parts = []
    tri = {'high': (170, 36, 90, 90), 'med': (90, 20, 44, 40), 'low': (40, 10, 20, 20)}[lod]
    for name, target, paint in (('Nose', tri[0], 'nose'), ('Nose glint', tri[1], 'pink')):
        p, t = src[name]
        p, t, _ = decimate(p + V(0, -.004, DZ), t, target)
        p = p + (head.follow(p.mean(0)[None]) - p.mean(0))
        part = Part(name, p, t, paint, bone='head', smooth_angle=80)
        matcap_uv(part, paint) if paint == 'nose' else flat_uv(part, paint)
        parts.append(part)
    for name in ('Whisker smile', 'Whisker smile.001', 'Whiskers', 'Whiskers.001', 'Whiskers.002', 'Whiskers.003'):
        p, t = src[name]
        p, t, _ = decimate(p + V(0, -.006, DZ), t, tri[2] if 'smile' in name else tri[3])
        p = head.follow(p)
        part = Part(name, p, t, 'ink', bone='head', smooth_angle=80)
        flat_uv(part, 'ink')
        parts.append(part)
    return parts


# ------------------------------------------------------------ crown & medal
CROWN = [('Polished gold crown', (1100, 480, 220), 'gold'), ('Royal lining', (120, 60, 30), 'carmine'),
         ('Edge', (220, 120, 60), 'gold'), ('Edge.001', (220, 120, 60), 'gold')] + \
        [('Crown tip' + s, (64, 36, 20), 'gold') for s in ('', '.001', '.002', '.003', '.004')] + \
        [('Jewel' + s, (36, 24, 12), 'jewel') for s in ('', '.001', '.002', '.003', '.004')] + \
        [('Setting' + s, (36, 24, 12), 'bronze') for s in ('.001', '.003', '.005', '.007', '.009')]


def crown_parts(src, lod):
    k = LODS.index(lod)
    parts = []
    for name, targets, paint in CROWN:
        p, t = src[name]
        if name == 'Royal lining':
            # The source lining is a hollow ring. The runner's elevated rear
            # camera sees straight into it, so fit a velvet dome to its plane.
            center = p.mean(0)
            normal = np.linalg.eigh(np.cov(p.T))[1][:, 0]
            if normal[2] < 0:
                normal = -normal
            right = unit(np.cross(V(0, 1, 0), normal))
            frame = np.stack([right, np.cross(normal, right), normal])
            seg, rows = ((20, 4), (10, 4), (8, 3))[k]
            p, t = ellipsoid_mesh((0, 0, 0), (.374, .374, .104), seg, rows)
            p = p @ frame + center + normal * .044
        else:
            p, t, _ = decimate(p, t, targets[k])
        p = p + V(0, 0, R.CROWN_LIFT)
        # Keep gemstone facets, but use continuous normals on the round finials.
        smooth = 180 if name.startswith(('Crown tip', 'Royal lining')) else 38 if paint in ('jewel', 'bronze') else 58
        part = Part(name, p, t, paint, bone='crown', smooth_angle=smooth)
        matcap_uv(part, paint)
        parts.append(part)
    return parts


def chest_front(x, z):
    """y of the front of the torso at (x, z), from the distance field."""
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
    ys = np.linspace(-.85, .1, 190)
    out = np.zeros(len(x))
    for i, (a, b) in enumerate(zip(x, z)):
        p = np.stack([np.full_like(ys, a), ys, np.full_like(ys, b)], 1)
        hit = np.flatnonzero(torso_sdf(p) < 0)
        out[i] = ys[hit[0]] if len(hit) else .0
    return out


# front half of the chain in (x, z); it runs on over the shoulders behind
CHAIN_HALF = [(.02, .925), (.14, .945), (.26, 1.00), (.37, 1.085), (.45, 1.18), (.49, 1.28)]


def chain_path():
    right = [(-x, z) for x, z in reversed(CHAIN_HALF)]
    pts = right + CHAIN_HALF
    xz = np.array(pts)
    y = chest_front(xz[:, 0], xz[:, 1]) - .034
    path = [np.array([x, yy, z]) for (x, z), yy in zip(pts, y)]
    back = [V(-.52, -.04, 1.33)] + path + [V(.52, -.04, 1.33)]
    return catmull(back, 8)


def chain_parts(lod):
    """Chunky curb chain: flattened links twisted alternately."""
    seg, sides, pitch = {'high': (9, 5, .094), 'med': (7, 4, .11), 'low': (6, 3, .134)}[lod]
    path = chain_path()
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = int(arc[-1] / pitch)
    parts = []
    for k in range(count + 1):
        d = arc[-1] * k / count
        c = np.array([np.interp(d, arc, path[:, i]) for i in range(3)])
        ahead = np.array([np.interp(min(d + .03, arc[-1]), arc, path[:, i]) for i in range(3)])
        behind = np.array([np.interp(max(d - .03, 0), arc, path[:, i]) for i in range(3)])
        t = unit(ahead - behind)
        out = V(c[0] * .5, c[1] - .05, 0)
        out = unit(out - t * (out @ t))
        side = np.cross(t, out)
        twist = .62 if k % 2 else -.62
        across = side * np.cos(twist) + out * np.sin(twist)
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        ring = c + np.cos(a)[:, None] * t * .067 + np.sin(a)[:, None] * across * .050
        v, tri, _ = tube(ring, .0245, sides, closed=True)
        # Smooth wire keeps a shared ring of vertices even at three sides.
        link = Part('link', v, tri, 'gold', bone='chest', smooth_angle=180)
        link.meta['region'] = ('rigid', float(c[2]))
        matcap_uv(link, 'gold')
        parts.append(link)
    return parts


TABLET_Z = .80
TABLET_HALF = (.142, .158)


def jade_parts(lod):
    """Rounded jade tablet with a square coin hole in a gold bezel."""
    seg = {'high': 32, 'med': 20, 'low': 12}[lod]
    sides = {'high': 6, 'med': 4, 'low': 3}[lod]
    y0 = float(chest_front(0, TABLET_Z)[0]) - .06
    c = V(0, y0, TABLET_Z)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    ox = np.sign(ca) * np.abs(ca) ** .55 * TABLET_HALF[0]
    oz = np.sign(sa) * np.abs(sa) ** .55 * TABLET_HALF[1]

    def lift_to(k, depth):
        return c + np.stack([ox * k, np.full(seg, -depth), oz * k], 1)

    parts = []

    def add(name, verts, tris, paint, planar=None):
        smooth = 180 if name in ('bezel', 'bail') else 45
        part = Part(name, verts, tris, paint, bone='medal', smooth_angle=smooth)
        part.meta['region'] = ('rigid', TABLET_Z)
        if planar is None:
            matcap_uv(part, paint)
        else:
            q = verts - c
            part.vert_uv(swatch_uv(paint, q[:, 0] / planar[0], q[:, 2] / planar[1]))
        parts.append(part)

    v, t, _ = tube(lift_to(1.0, .018), .030, sides, closed=True)
    add('bezel', v, t, 'gold')
    face = np.concatenate([[c + V(0, -.062, 0)], lift_to(.55, .055), lift_to(.97, .028)])
    tris = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    for i in range(seg):
        p, q = 1 + i, 1 + (i + 1) % seg
        tris += [[p, p + seg, q], [q, p + seg, q + seg]]
    add('jade', face, orient(face, np.array(tris), V(0, -1, 0)), 'jade', TABLET_HALF)
    back = np.concatenate([[c + V(0, .02, 0)], lift_to(1.0, -.02)])
    tris = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    add('backing', back, orient(back, np.array(tris), V(0, 1, 0)), 'gold')
    half = .044
    square = np.array([c + V(x * half, -.066, z * half) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    add('hole', square, orient(square, np.array([[0, 1, 2], [0, 2, 3]]), V(0, -1, 0)), 'jadehole', (half, half))
    v, t, _ = tube(square + V(0, -.004, 0), .012, max(3, sides - 2), closed=True)
    add('hole_rim', v, t, 'gold')
    bail = c + V(0, -.012, TABLET_HALF[1] + .035)
    a = np.linspace(0, 2 * np.pi, 8 if lod != 'low' else 6, endpoint=False)
    ring = bail + np.stack([np.cos(a) * .038, 0 * a, np.sin(a) * .048], 1)
    v, t, _ = tube(ring, .018, max(3, sides - 1), closed=True)
    add('bail', v, t, 'gold')
    return parts


# --------------------------------------------------------------------- cape
CAPE_RES = {'high': (25, 21), 'med': (17, 15), 'low': (11, 10)}
PLEATS = 2.0


def cape_surface(u, t):
    base = R.cape_point(u, t)
    e = 1e-3
    du = R.cape_point(u + e, t) - R.cape_point(u - e, t)
    dt = R.cape_point(u, np.clip(t + e, 0, 1)) - R.cape_point(u, np.clip(t - e, 0, 1))
    n = np.cross(du, dt)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    n = np.where((n @ V(0, 1, .3))[..., None] < 0, -n, n)
    fold = .040 * t ** .9 * np.cos(u * np.pi * PLEATS)
    return base + n * fold[..., None], n


def cape_parts(lod):
    nu, nv = CAPE_RES[lod]
    u1 = np.linspace(-1, 1, nu)
    t1 = np.linspace(0, 1, nv)
    U, T = np.meshgrid(u1, t1)
    U, T = U.ravel(), T.ravel()
    p, n = cape_surface(U, T)
    parts = []
    for name, sign, rect, paint in (('cape_out', 1, CAPE_OUT, 'cape_out'), ('cape_in', -1, CAPE_IN, 'cape_in')):
        verts = p + n * (.012 * sign)
        tris = grid_tris(nu, nv)
        f = verts[tris]
        facing = np.einsum('ij,ij->', np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]), n[tris[:, 0]] * sign)
        if facing < 0:
            tris = tris[:, ::-1]
        part = Part(name, verts, tris, paint, smooth_angle=75)
        part.weights = R.cape_weights(U, T)
        part.vert_uv(rect_uv(rect, (U + 1) / 2, 1 - T))
        part.meta['cape'] = (U, T)
        part.meta['region'] = 'final'
        parts.append(part)
    # one thin gold piping down both sides and round the hem
    ns = {'high': 40, 'med': 26, 'low': 16}[lod]
    sides = {'high': 5, 'med': 4, 'low': 3}[lod]
    nside = max(6, nv - 4)
    su = np.concatenate([np.full(nside, -1.0), np.linspace(-1, 1, ns), np.full(nside, 1.0)])
    st = np.concatenate([np.linspace(.04, 1, nside, endpoint=False), np.ones(ns), np.linspace(1, .04, nside + 1)[1:]])
    path, _ = cape_surface(su, st)
    pv, pt, param = tube(path, .021, sides)
    part = Part('cape_trim', pv, pt, 'gold', smooth_angle=180)
    part.weights = R.cape_weights(su[param], st[param])
    part.meta['cape'] = (su[param], st[param])
    part.meta['region'] = 'final'
    matcap_uv(part, 'gold')
    parts.append(part)
    for side in (-1.0, 1.0):
        c, cn = cape_surface(np.array([side * .95]), np.array([.03]))
        dv, dt = ellipsoid_mesh((0, 0, 0), (.07, .05, .07), 10 if lod != 'low' else 6, 6 if lod != 'low' else 4)
        dv = dv + c[0] + cn[0] * .025
        dt = orient_closed(dv, dt)
        clasp = Part('clasp', dv, dt, 'gold', smooth_angle=80)
        clasp.weights = R.rigid(len(dv), 'chest')
        clasp.meta['region'] = 'final'
        matcap_uv(clasp, 'gold')
        parts.append(clasp)
    return parts


# ------------------------------------------------------------------- shades
def shades(head, frames, src_nose):
    """Level and mirrored about the nose, resting on its bridge."""
    parts = []
    nose = src_nose
    cx = float(nose[0])  # centred on the nose, so that they sit on it squarely
    half = .415
    zc = (frames['L'].c[2] + frames['R'].c[2]) / 2 - .028
    front = min(frames['L'].c[1], frames['R'].c[1]) - .225
    inner, outer = {}, {}
    ang = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    ox = np.sign(ca) * np.abs(ca) ** .72 * .285
    oy = np.sign(sa) * np.abs(sa) ** .80 * np.where(sa > 0, .205, .235)
    for side, s in (('L', 1.0), ('R', -1.0)):
        c = V(cx + s * half, front, zc)
        yaw = np.radians(9) * s
        n = V(np.sin(yaw), -np.cos(yaw), 0)
        u = V(0, 0, 1)
        r = np.cross(u, n)

        def lift_to(x, y, c=c, n=n, u=u, r=r):
            return c + x[:, None] * r + y[:, None] * u + (-.42 * x * x - .2 * y * y)[:, None] * n

        rim = lift_to(ox, oy)
        verts = [lift_to(np.zeros(1), np.zeros(1)) + n * .03]
        for k in (.55, 1.0):
            verts.append(lift_to(ox * k, oy * k) + n * (.03 * (1 - k * k)))
        verts = np.concatenate(verts)
        m = len(ang)
        tris = [[0, 1 + i, 1 + (i + 1) % m] for i in range(m)]
        for i in range(m):
            a, b = 1 + i, 1 + (i + 1) % m
            tris += [[a, a + m, b], [b, a + m, b + m]]
        tris = orient(verts, np.array(tris), n)
        lens = Part('lens_' + side, verts, tris, 'lens', bone='head', smooth_angle=80)
        x, y = (verts - c) @ r / .285, (verts - c) @ u / .22
        lens.vert_uv(swatch_uv('lens', x, y))
        parts.append(lens)
        fv, ft, _ = tube(rim, .033, 6, closed=True)
        fr = Part('rim_' + side, fv, ft, 'frame', bone='head', smooth_angle=80)
        matcap_uv(fr, 'frame')
        parts.append(fr)
        inner[side] = c + V(-s * .27, -.01, .065)
        outer[side] = lift_to(np.array([s * .275]), np.array([.08]))[0]
        temple = [outer[side], V(cx + s * .90, front + .34, zc + .10), V(cx + s * 1.04, -.22, zc + .12),
                  V(cx + s * 1.015, .06, zc + .08)]
        tv, tt, _ = tube(catmull(temple, 5), .027, 5)
        arm = Part('temple_' + side, tv, tt, 'frame', bone='head', smooth_angle=80)
        matcap_uv(arm, 'frame')
        parts.append(arm)
    mid = V(cx, front - .045, zc + .085)
    bv, bt, _ = tube(catmull([inner['R'], mid, inner['L']], 6), .03, 6)
    bridge = Part('bridge', bv, bt, 'gold', bone='head', smooth_angle=80)
    matcap_uv(bridge, 'gold')
    parts.append(bridge)
    for part in parts:
        part.meta['region'] = 'head'
    return parts


# ---------------------------------------------------------------- assembly
SHELL_TRIS = {'head': {'high': 7300, 'med': 2900, 'low': 1350}, 'body': {'high': 6500, 'med': 2600, 'low': 1200}}


def shells(head):
    """Dense head and body surfaces straight from the distance fields."""
    hv, ht = surface_nets(head, (-1.32, -1.08, .90), (1.32, 1.10, 3.22), .0165)
    bv, bt = surface_nets(body_sdf, (-1.40, -.74, -.05), (1.40, 1.18, 1.76), .0150)
    return (hv, largest_component(len(hv), ht)), (bv, largest_component(len(bv), bt))


def largest_component(n, tris):
    parent = np.arange(n)
    edges = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]]])
    while True:
        lo = np.minimum(parent[edges[:, 0]], parent[edges[:, 1]])
        before = parent.copy()
        np.minimum.at(parent, edges[:, 0], lo)
        np.minimum.at(parent, edges[:, 1], lo)
        parent = parent[parent]
        if np.array_equal(before, parent):
            break
    labels = parent[tris[:, 0]]
    ids, counts = np.unique(labels, return_counts=True)
    if len(ids) > 1:
        print('dropping stray components', sorted(counts.tolist())[:-1])
    return tris[labels == ids[counts.argmax()]]


def shell_part(name, verts, tris, target, uv=None):
    verts, tris, uv = decimate(verts, tris, target, uv)
    if name == 'body':
        verts = refine_joint_seams(body_sdf, verts, tris, R.JOINT_ZONES)
    part = Part(name, verts, tris, name, uv=uv, smooth_angle=180)
    return part


def head_part_weights(part):
    part.weights = R.limit4(R.smooth_weights(R.head_weights(part.verts), part.tris, 3))


def body_part_weights(part):
    w = R.body_weights(part.verts, body_groups(part.verts))
    # Diffusion distance scales with edge length * sqrt(iterations). A fixed
    # eight passes at low LOD would spread hip weights all the way to the feet.
    passes = round(8 * len(part.tris) / SHELL_TRIS['body']['high'])
    part.weights = R.limit4(R.smooth_weights(w, part.tris, passes))


def accessories(src, head, lod):
    frames = {s: EyeFrame(src, names) for s, names in EYES.items()}
    parts = []
    for side, frame in frames.items():
        parts += eye_parts(head, frame, side, lod)
        parts.append(lashes(head, frame, side, lod))
        parts.append(tears(head, frame, side, {'high': 10, 'med': 8, 'low': 6}[lod]))
        parts.append(brow(head, frame, side, lod))
    parts += small_face(src, head, lod)
    parts += mouth_parts(head, lod)
    parts += crown_parts(src, lod)
    parts += chain_parts(lod)
    parts += jade_parts(lod)
    parts += cape_parts(lod)
    return parts, frames


def region(part):
    if 'region' in part.meta:
        return part.meta['region']
    if part.name == 'body':
        return 'body'
    return 'head'


def finish_weights(part):
    if part.weights is not None:
        return
    if part.bone == 'mouth':
        jaw = .75 * (1 - R.sstep(MOUTH_C[1] - .16, MOUTH_C[1] + .02, part.verts[:, 2]))
        part.weights = R.rigid(len(part.verts), 'head')
        part.weights[:, R.BI['head']] -= jaw
        part.weights[:, R.BI['jaw']] += jaw
    else:
        part.weights = R.rigid(len(part.verts), part.bone)
