"""Small signed distance toolkit and a surface nets mesher (numpy only).

Used by hero_model.py to sculpt one continuous skin for the emperor cat.
"""
import numpy as np


def norm(v, axis=-1):
    return np.linalg.norm(v, axis=axis)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sphere(p, c, r):
    return norm(p - np.asarray(c)) - r


def ellipsoid(p, c, r):
    q = p - np.asarray(c)
    r = np.asarray(r)
    k0 = norm(q / r)
    k1 = norm(q / (r * r))
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def round_cone(p, a, b, r1, r2):
    a = np.asarray(a, float)
    b = np.asarray(b, float)
    ba = b - a
    l2 = ba @ ba
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    x = pa * l2 - ba * y[:, None]
    x2 = np.einsum('ij,ij->i', x, x)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    m2 = np.sign(y) * a2 * y2 < k
    d = np.where(m2, np.sqrt(x2 + y2) * il2 - r1, d)
    m1 = np.sign(z) * a2 * z2 > k
    return np.where(m1, np.sqrt(x2 + z2) * il2 - r2, d)


class Radial:
    """Star shaped source shell stored as radius(direction), offset in space."""

    def __init__(self, center, table, offset=(0, 0, 0)):
        self.c = np.asarray(center, float) + np.asarray(offset, float)
        self.t = table  # (nlat, nlon) radius

    def __call__(self, p):
        q = p - self.c
        r = np.maximum(norm(q), 1e-9)
        nlat, nlon = self.t.shape
        lat = np.arccos(np.clip(q[:, 2] / r, -1, 1)) / np.pi * (nlat - 1)
        lon = (np.arctan2(q[:, 1], q[:, 0]) / (2 * np.pi)) % 1.0 * nlon
        i = np.minimum(lat.astype(int), nlat - 2)
        fi = lat - i
        j = lon.astype(int) % nlon
        fj = lon - np.floor(lon)
        j1 = (j + 1) % nlon
        t = self.t
        v = ((t[i, j] * (1 - fj) + t[i, j1] * fj) * (1 - fi)
             + (t[i + 1, j] * (1 - fj) + t[i + 1, j1] * fj) * fi)
        return r - v


def radial_table(verts, tris, center, nlat=121, nlon=240):
    """Ray cast a closed source mesh from its centre (mathutils BVH)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([Vector(v) for v in verts], [list(map(int, t)) for t in tris])
    c = Vector(center)
    table = np.zeros((nlat, nlon))
    for i in range(nlat):
        th = np.pi * i / (nlat - 1)
        for j in range(nlon):
            ph = 2 * np.pi * j / nlon
            d = Vector((np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)))
            # furthest hit keeps the outer shell of overlapping parts
            origin, last = c, 0.0
            for _ in range(6):
                hit = tree.ray_cast(origin, d, 10.0)
                if hit[0] is None:
                    break
                last = (hit[0] - c).length
                origin = hit[0] + d * 1e-4
            table[i, j] = last
    return table


def surface_nets(fn, lo, hi, h, project=2):
    lo = np.asarray(lo, float)
    axes = [np.arange(lo[a], hi[a] + h, h) for a in range(3)]
    nx, ny, nz = [len(a) for a in axes]
    V = np.empty((nx, ny, nz), np.float32)
    Y, Z = np.meshgrid(axes[1], axes[2], indexing='ij')
    for i, x in enumerate(axes[0]):
        P = np.stack([np.full(Y.shape, x), Y, Z], -1).reshape(-1, 3)
        V[i] = fn(P).reshape(ny, nz)
    inside = V < 0
    assert not (inside[0].any() or inside[-1].any() or inside[:, 0].any() or inside[:, -1].any()
                or inside[:, :, 0].any() or inside[:, :, -1].any()), 'surface touches the grid border'
    corners = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    cnt = np.zeros((nx - 1, ny - 1, nz - 1), np.int8)
    for a, b, c in corners:
        cnt += inside[a:nx - 1 + a, b:ny - 1 + b, c:nz - 1 + c]
    active = (cnt > 0) & (cnt < 8)
    idx = np.argwhere(active)
    acc = np.zeros((len(idx), 3))
    num = np.zeros(len(idx))
    for a in corners:
        for ax in range(3):
            if a[ax]:
                continue
            b = list(a)
            b[ax] = 1
            va = V[idx[:, 0] + a[0], idx[:, 1] + a[1], idx[:, 2] + a[2]]
            vb = V[idx[:, 0] + b[0], idx[:, 1] + b[1], idx[:, 2] + b[2]]
            m = (va < 0) != (vb < 0)
            t = va[m] / (va[m] - vb[m])
            pa = np.array(a, float)
            acc[m] += pa + (np.array(b, float) - pa) * t[:, None]
            num[m] += 1
    verts = lo + (idx + acc / num[:, None]) * h
    vid = -np.ones(active.shape, np.int64)
    vid[tuple(idx.T)] = np.arange(len(idx))
    quads = []
    for axis in range(3):
        o = [a for a in range(3) if a != axis]
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[axis] = slice(0, -1)
        s1[axis] = slice(1, None)
        for a in o:
            s0[a] = slice(1, -1)
            s1[a] = slice(1, -1)
        e = np.argwhere(inside[tuple(s0)] != inside[tuple(s1)])
        e[:, o[0]] += 1
        e[:, o[1]] += 1
        u = np.zeros(3, int)
        v = np.zeros(3, int)
        u[o[0]] = 1
        v[o[1]] = 1
        q = np.stack([vid[tuple(c.T)] for c in (e - u - v, e - v, e, e - u)], 1)
        forward = inside[tuple(e.T)] != (axis == 1)
        q[~forward] = q[~forward][:, ::-1]
        quads.append(q)
    q = np.concatenate(quads)
    assert (q >= 0).all()
    d02 = norm(verts[q[:, 0]] - verts[q[:, 2]])
    d13 = norm(verts[q[:, 1]] - verts[q[:, 3]])
    s = (d02 <= d13)[:, None]
    t1 = np.where(s, q[:, [0, 1, 2]], q[:, [0, 1, 3]])
    t2 = np.where(s, q[:, [0, 2, 3]], q[:, [1, 2, 3]])
    tris = np.concatenate([t1, t2])
    for _ in range(project):
        g = gradient(fn, verts)
        d = fn(verts)
        step = g * (d / np.maximum(np.einsum('ij,ij->i', g, g), 1e-6))[:, None]
        ln = norm(step)
        step *= np.minimum(1.0, 0.6 * h / np.maximum(ln, 1e-9))[:, None]
        verts = verts - step
    return verts, tris


def refine_joint_seams(fn, verts, tris, zones, passes=2):
    """Relax the actual LOD edges along the skin, restoring volume after collapse.

    Work on shared vertices before UV splitting. The falloff keeps the boundary
    continuous and the shortest incident edge limits motion at a tight crease.
    """
    verts = verts.copy()
    distance = np.minimum.reduce([norm(verts - c) / r for c, r in zones])
    idx = np.flatnonzero(distance < 1)
    t = np.clip((1 - distance[idx]) / .38, 0, 1)
    falloff = (t * t * (3 - 2 * t))[:, None]
    edges = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    src, dst = edges.T
    deg = np.bincount(src, minlength=len(verts))[idx, None]
    shortest = np.full(len(verts), np.inf)
    np.minimum.at(shortest, src, norm(verts[dst] - verts[src]))
    limit = .18 * shortest[idx]
    for _ in range(passes):
        avg = np.zeros_like(verts)
        np.add.at(avg, src, verts[dst])
        sub = .76 * verts[idx] + .24 * avg[idx] / deg
        g = gradient(fn, sub)
        sub -= g * (fn(sub) / np.maximum(np.einsum('ij,ij->i', g, g), 1e-6))[:, None]
        delta = sub - verts[idx]
        verts[idx] += delta * falloff * np.minimum(1, limit / np.maximum(norm(delta), 1e-9))[:, None]
    return verts


def gradient(fn, p, e=2e-3):
    g = np.empty_like(p)
    for a in range(3):
        d = np.zeros(3)
        d[a] = e
        g[:, a] = (fn(p + d) - fn(p - d)) / (2 * e)
    return g
