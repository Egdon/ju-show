"""Clips of the emperor cat.

The run is a springy waddle for a short, round cat: quick little steps, two big
bounces a cycle with a squash on landing and a sway over the planted paw. The
arm swing, elbow bend and the swing path of the ankle come from the CC0 CatPilot
'Run' action. The stance phase is an exact ground contact and both legs are
solved with two bone IK, so the paws cannot slide or sink.

Every clip is a function of pose parameters; solve() turns parameters into
bone rotations. Rotations are expressed in rest world axes: the pose delta of a
bone is its parent's delta times its own local one.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import hero_model as M
import hero_rig as R
from hero_sdf import gradient

FPS = 60
V = R.v
SKEL = R.skeleton()
HEADS = {n: h for n, _, h, _ in SKEL}
TAILS = {n: t for n, _, _, t in SKEL}
PARENT = {n: p for n, p, _, _ in SKEL}
RUN_FRAMES = 32  # 32 / 60 = 0.5333s exact cycle match
TRACK = .44  # half distance between the paws while running
STANCE = 6 / 32  # short contact, long float: exact 3/16 ratio at 60 Hz
# sole contact point under the toes, relative to the ankle
BALL = V(0, -.32, -(R.ANKLE[2] - .004))
CONTACT_FRONT, CONTACT_BACK = -.25, .26
BALL_Z = .0064  # contact point: a hair above the road, so that no paw dips in
RUN_SPEED = (CONTACT_BACK - CONTACT_FRONT) / (STANCE * RUN_FRAMES / FPS)


def unit(v):
    return v / np.linalg.norm(v)


def rot(axis, deg):
    a = unit(np.asarray(axis, float))
    t = math.radians(deg)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * k + (1 - math.cos(t)) * k @ k


def rx(d):
    return rot((1, 0, 0), d)


def ry(d):
    return rot((0, 1, 0), d)


def rz(d):
    return rot((0, 0, 1), d)


def pyr(pitch=0, yaw=0, roll=0):
    """pitch leans forward, yaw turns to the cat's left, roll tips to its left."""
    return rz(yaw) @ rx(pitch) @ ry(roll)


# ------------------------------------------------------------- source motion
def sample_source(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    arm = bpy.data.objects['Armature']
    scene = bpy.context.scene
    ad = arm.animation_data or arm.animation_data_create()
    for t in ad.nla_tracks:
        t.mute = True
    action = bpy.data.actions['Run']
    ad.action = action
    ad.action_slot = action.slots[0]
    out = {k: [] for k in ('hip', 'chest', 'foot_y', 'foot_z', 'arm', 'elbow')}
    start, end = (int(v) for v in action.frame_range)
    for f in range(start, end):
        scene.frame_set(f)
        bpy.context.view_layer.update()

        def head(n):
            return np.array(arm.matrix_world @ arm.pose.bones[n].matrix.translation)

        def delta(n):
            pb = arm.pose.bones[n]
            m = pb.matrix.to_3x3().normalized() @ pb.bone.matrix_local.to_3x3().normalized().inverted()
            return m.to_euler('XYZ')

        hip = head('Hip')
        out['hip'].append(hip[2])
        out['chest'].append(math.degrees(delta('Chest').x))
        foot = head('Foot.L') - hip
        out['foot_y'].append(foot[1])
        out['foot_z'].append(foot[2])
        upper = head('Forearm.L') - head('Humerous.L')
        fore = head('Hand.L') - head('Forearm.L')
        out['arm'].append(math.degrees(math.atan2(-upper[1], -upper[2])))
        out['elbow'].append(math.degrees(math.acos(np.clip(unit(upper) @ unit(fore), -1, 1))))
    return {k: np.array(v) for k, v in out.items()}


def periodic(a, f):
    n = len(a)
    i = int(math.floor(f)) % n
    t = f - math.floor(f)
    # Catmull-Rom keeps the curve smooth at the target sample rate.
    p0, p1, p2, p3 = a[(i - 1) % n], a[i], a[(i + 1) % n], a[(i + 2) % n]
    return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)


def keys(table, t):
    """Smooth interpolation through (time, value) keys."""
    ts = [k[0] for k in table]
    vs = [np.asarray(k[1], float) for k in table]
    if t <= ts[0]:
        return vs[0]
    if t >= ts[-1]:
        return vs[-1]
    i = max(j for j in range(len(ts)) if ts[j] <= t)
    u = (t - ts[i]) / (ts[i + 1] - ts[i])
    u = u * u * (3 - 2 * u)
    return vs[i] * (1 - u) + vs[i + 1] * u


# ---------------------------------------------------------------- parameters
def neutral():
    p = dict(root_yaw=0., root_z=0., hips=V(0, 0, 0), hips_rot=V(0, 0, 0), spine_rot=V(0, 0, 0),
             chest_rot=V(0, 0, 0), chest_t=V(0, 0, 0), head_rot=V(0, 0, 0), head_t=V(0, 0, 0), jaw=0.,
             ik=1., tail_lift=np.zeros(4), tail_yaw=np.zeros(4), tail_aim=0.,
             tail_dir=np.array([unit(TAILS['tail_%d' % i] - HEADS['tail_%d' % i]) for i in range(1, 5)]),
             cape_L=np.zeros(R.CAPE_N), cape_C=np.zeros(R.CAPE_N), cape_R=np.zeros(R.CAPE_N), flare=0., cape_yaw=0.,
             cape_stretch=0., cape_sway=np.zeros(R.CAPE_N), ear_L=V(0, 0, 0), ear_R=V(0, 0, 0), crown_t=V(0, 0, 0),
             crown_rot=V(0, 0, 0), medal=V(0, 0, 0))
    for s, x in (('L', 1), ('R', -1)):
        p['ankle_' + s] = R.ANKLE * (x, 1, 1)
        p['foot_' + s] = 0.
        p['toe_' + s] = 0.
        # arm: angle out from hanging, forward swing, elbow bend, wrist, shrug
        p['abd_' + s] = 50.6
        p['fwd_' + s] = 0.
        p['bend_' + s] = 0.
        p['wrist_' + s] = 0.
        p['shrug_' + s] = 0.
        p['reach_' + s] = V(0, 0, 0)
        # cartoon reach: the shoulder hides under the head, so it may slide
        p['off_' + s] = V(0, 0, 0)
        p['stretch_' + s] = 0.
    return p


def along(values):
    """Control values from collar to hem, resampled to the cape joints."""
    return np.interp(np.linspace(0, 1, R.CAPE_N), np.linspace(0, 1, len(values)), values)


def blend(a, b, f):
    return {k: a[k] * (1 - f) + b[k] * f for k in a}


def sole_points():
    """Surface samples of the lower foot, relative to the ankle."""
    n = 700
    i = np.arange(n) + .5
    z = 1 - 2 * i / n
    ph = i * 2.39996
    d = np.stack([np.sqrt(1 - z * z) * np.cos(ph), np.sqrt(1 - z * z) * np.sin(ph), z], 1)
    lo, hi = np.zeros(n), np.full(n, .5)
    for _ in range(16):
        mid = (lo + hi) / 2
        inside = M.foot_sdf(M.FOOT_C + d * mid[:, None]) < 0
        lo = np.where(inside, mid, lo)
        hi = np.where(inside, hi, mid)
    p = M.FOOT_C + d * lo[:, None] - R.ANKLE
    return p[p[:, 2] < .02]


SOLE = sole_points()


def ik_leg(hip, target, pole, s):
    h0, k0, a0 = HEADS['thigh_' + s], HEADS['shin_' + s], HEADS['foot_' + s]
    l1, l2 = np.linalg.norm(k0 - h0), np.linalg.norm(a0 - k0)
    d = target - hip
    dist = np.clip(np.linalg.norm(d), abs(l1 - l2) + .02, l1 + l2 - .002)
    u = unit(d)
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(l1 * l1 - a * a, 0))
    n = unit(pole - u * (pole @ u))
    knee = hip + u * a + n * h
    ankle = hip + u * dist

    def frame(direction, pole):
        x = unit(direction)
        y = unit(pole - x * (pole @ x))
        return np.stack([x, y, np.cross(x, y)], 1)

    rest_pole = V(0, -1, 0)
    thigh = frame(knee - hip, n) @ frame(k0 - h0, rest_pole).T
    shin = frame(ankle - knee, n) @ frame(a0 - k0, rest_pole).T
    return thigh, shin


def solve(p):
    """parameters -> (local delta rotation, local translation) per bone."""
    L = {n: np.eye(3) for n in HEADS}
    T = {n: np.zeros(3) for n in HEADS}
    D, P = {}, {}

    def fk(name):
        parent = PARENT[name]
        if parent is None:
            D[name] = L[name]
            P[name] = HEADS[name] + T[name]
        else:
            D[name] = D[parent] @ L[name]
            P[name] = P[parent] + D[parent] @ (HEADS[name] - HEADS[parent] + T[name])

    def aim(name, world):
        L[name] = D[PARENT[name]].T @ world
        fk(name)

    # legs are solved in the root frame, the root turn is applied at the end
    L['root'] = np.eye(3)
    fk('root')
    T['hips'] = p['hips']
    L['hips'] = pyr(*p['hips_rot'])
    fk('hips')
    L['spine'] = pyr(*p['spine_rot'])
    fk('spine')
    L['chest'] = pyr(*p['chest_rot'])
    T['chest'] = p['chest_t']
    fk('chest')
    fk('neck')
    T['head'] = p['head_t']
    stable = pyr(*p['head_rot'])
    aim('head', stable)
    L['jaw'] = rx(p['jaw'])
    fk('jaw')
    for s, x in (('L', 1), ('R', -1)):
        L['ear_' + s] = rx(-p['ear_' + s][0]) @ ry(x * p['ear_' + s][1])
        fk('ear_' + s)
    T['crown'] = p['crown_t']
    L['crown'] = pyr(*p['crown_rot'])
    fk('crown')

    for s, x in (('L', 1), ('R', -1)):
        # Carry arm reach primarily via scapular rotation instead of large shoulder
        # translation, avoiding neck-shoulder skinning tears while keeping silhouettes.
        off = p['off_' + s]
        # Forward is -Y. For the left clavicle (+X), forward reach therefore
        # needs negative yaw. Lift is shared between the clavicle and the wrist.
        scap_yaw = float(np.clip(off[1] * 48.0, -18.0, 18.0))
        scap_roll = float(np.clip(off[2] * 40.0 + p['shrug_' + s], -22.0, 18.0))
        L['shoulder_' + s] = rz(x * scap_yaw) @ ry(-x * scap_roll)
        T['shoulder_' + s] = np.clip(off * 0.35, -0.14, 0.14) * (x, 1, 1)
        fk('shoulder_' + s)
        rel = rz(p['reach_' + s][2]) @ rx(-p['fwd_' + s]) @ ry(x * (50.6 - p['abd_' + s]))
        aim('upper_arm_' + s, D['chest'] @ rel)
        fore = unit(TAILS['forearm_' + s] - HEADS['forearm_' + s])
        axis = unit(np.cross(fore, V(0, -1, 0)))
        L['forearm_' + s] = rot(axis, p['bend_' + s])
        T['forearm_' + s] = unit(TAILS['upper_arm_' + s] - HEADS['upper_arm_' + s]) * p['stretch_' + s]
        fk('forearm_' + s)
        L['hand_' + s] = rot(axis, p['wrist_' + s])
        fk('hand_' + s)

        fk_thigh = 'thigh_' + s
        hip = P['hips'] + D['hips'] @ (HEADS[fk_thigh] - HEADS['hips'])
        foot_world = rz(x * p['toe_' + s]) @ rx(p['foot_' + s])
        target = p['ankle_' + s].copy()
        # the paw never goes through the floor, whatever the pose blend says
        low = ((SOLE * (x, 1, 1)) @ foot_world.T)[:, 2].min()
        floor = .0055 - low - p['root_z']
        target[2] = max(target[2], floor)
        thigh, shin = ik_leg(hip, target, D['hips'] @ V(0, -1, 0), s)
        if p['ik'] > .5:
            aim(fk_thigh, thigh)
            aim('shin_' + s, shin)
            aim('foot_' + s, foot_world)
        else:
            fk(fk_thigh)
            fk('shin_' + s)
            fk('foot_' + s)

    parent = 'hips'
    for i in range(4):
        name = 'tail_%d' % (i + 1)
        d = unit(TAILS[name] - HEADS[name])
        axis = np.cross(d, V(0, 0, 1))
        if np.linalg.norm(axis) < .35:
            axis = V(1, 0, 0) if axis @ V(1, 0, 0) >= 0 else V(-1, 0, 0)
        L[name] = rz(p['tail_yaw'][i]) @ rot(axis, p['tail_lift'][i])
        fk(name)
        if p['tail_aim'] > 0:  # steer the segment toward a world direction
            now = D[name] @ d
            want = unit(now * (1 - p['tail_aim']) + D['hips'] @ unit(p['tail_dir'][i]) * p['tail_aim'])
            turn = np.cross(now, want)
            if np.linalg.norm(turn) > 1e-6:
                angle = math.degrees(math.atan2(np.linalg.norm(turn), now @ want))
                aim(name, rot(turn, angle) @ D[name])
        parent = name

    yaw = math.degrees(math.atan2(D['chest'][1, 0], D['chest'][0, 0]))
    spine = D['chest'] @ V(0, 0, 1)
    bend = max(0.0, math.degrees(math.atan2(-spine[1], spine[2])))  # forward lean of the torso
    for col, sign in (('L', 1), ('C', 0), ('R', -1)):
        for i in range(R.CAPE_N):
            name = 'cape_%s_%d' % (col, i + 1)
            share = (i + 1) / R.CAPE_N
            world = rz(yaw * .35 + p['cape_yaw'] * share - sign * p['flare'] * share) \
                @ rz(-1.15 * p['cape_sway'][i]) @ ry(-.55 * p['cape_sway'][i]) @ rx(p['cape_' + col][i] + bend)
            if i:  # cartoon stretch: the streaming cape grows a little
                T[name] = unit(TAILS[name] - HEADS[name]) * p['cape_stretch']
            aim(name, world)
    L['medal'] = pyr(*p['medal'])
    fk('medal')

    L['root'] = rz(p['root_yaw'])
    T['root'] = V(0, 0, p['root_z'])
    return L, T


# --------------------------------------------------------------------- clips
# out to the side first and then curled up: the raised tail crosses neither the
# skull nor the cloth hanging behind
TAIL_UP = np.array([(-1.0, .16, -.19), (-1.0, .18, .29), (-.78, .22, .68), (-.45, .27, .9)])


def raised_tail(p, weight=1.0, sway=0.0, lag=0.0):
    p['tail_aim'] = weight
    d = TAIL_UP.copy()
    for i in range(4):
        d[i, 0] += (.06, .10, .16, .22)[i] * (math.sin(sway - lag * i) - .75)
    p['tail_dir'] = d
    p['tail_lift'] = np.zeros(4)
    p['tail_yaw'] = np.zeros(4)


def hang(p, out=35.0, bend=16.0):
    for s in 'LR':
        p['abd_' + s] = out
        p['bend_' + s] = bend


def idle(t):
    """t in [0,1): breathing, a clear weight shift, paw shake, tail, ears."""
    w = 2 * math.pi * t
    p = neutral()
    hang(p, 43, 18)

    def pulse(at, width):
        d = ((t - at + .5) % 1) - .5
        return math.exp(-(d / width) ** 2)

    breath = math.sin(2 * w)
    shift = math.sin(w)
    lean = math.tanh(1.8 * shift) / math.tanh(1.8)  # linger on each side
    p['hips'] = V(.115 * lean, 0, -.040 - .032 * math.cos(2 * w))
    p['hips_rot'] = V(1.5, 5.0 * lean, -9.0 * lean)
    p['spine_rot'] = V(1.0 + 2.2 * breath, -2.0 * lean, 4.5 * lean)
    p['chest_rot'] = V(-2.6 * breath, 3.0 * math.sin(w - .5), 3.6 * lean)
    p['chest_t'] = V(0, 0, .026 * breath)
    p['head_rot'] = V(1.0 - 4.5 * math.sin(2 * w - .7), 14 * math.sin(w - .9), 10.0 * math.sin(w - .6))
    p['head_t'] = V(0, 0, .020 * math.sin(2 * w - .6))
    p['jaw'] = 1.5 + 1.5 * breath
    for s, x in (('L', 1), ('R', -1)):
        p['abd_' + s] += 6.0 * math.sin(2 * w - .4) - x * 7.0 * lean
        p['fwd_' + s] = 4 + 9 * math.sin(w - .8 * x)
        p['bend_' + s] += 11 * math.sin(2 * w - 1.0)
        p['shrug_' + s] = 5.0 * breath
    # one quick double pump of the right paw, the royal "come on then"
    cheeky = pulse(.56, .085)
    jab = math.sin(2 * math.pi * (t - .56) / .085) * cheeky
    p['fwd_R'] += 40 * cheeky + 9 * jab
    p['bend_R'] += 30 * cheeky - 14 * jab
    p['abd_R'] += 30 * cheeky
    p['off_R'] = V(.16, -.10, .02) * cheeky
    p['wrist_R'] += 18 * jab
    # a slow swish behind and beside the body, never toward the head, with a
    # sharp flick of the tip twice a loop
    flick = sum(math.sin(2 * math.pi * (t - at) / .075) * pulse(at, .055) for at in (.20, .80))
    for i in range(4):
        rest = unit(TAILS['tail_%d' % (i + 1)] - HEADS['tail_%d' % (i + 1)])
        a = 2 * w - .85 * i
        p['tail_dir'][i] = rest + V((-.13, -.24, -.38, -.52)[i] * (1 + math.sin(a)),
                                    (-.04, -.02, .08, .16)[i] * (1 + math.cos(a)),
                                    (-.05, .05, .13, .20)[i] * math.sin(a + 1.0)) \
            + V(.10, .05, .12) * (0, .15, 1.1, 2.4)[i] * flick
    p['tail_aim'] = 1.
    for k, col in enumerate('LCR'):
        for i in range(R.CAPE_N):
            p['cape_' + col][i] = (1.6 + .9 * i) * math.sin(2 * w - .7 * i - .5 * k)

    def twitch(at):
        return pulse(at, .024) - .5 * pulse(at + .048, .027)

    p['ear_L'] = V(2 * breath - 10 * twitch(.30), 52 * twitch(.30), 0)
    p['ear_R'] = V(2 * breath - 10 * twitch(.68), 52 * twitch(.68) + 40 * twitch(.755), 0)
    p['crown_t'] = V(0, 0, .010 * math.sin(2 * w - 1.4))
    p['crown_rot'] = V(0, 0, 2.2 * math.sin(w - 1.3))
    p['medal'] = V(3 * math.sin(2 * w - 1.1), 0, 5 * math.sin(w - 1.2))
    return p


def cape_rest_angle(col, i):
    """Angle of a cape segment from hanging straight down, at rest."""
    name = 'cape_%s_%d' % (col, i + 1)
    d = TAILS[name] - HEADS[name]
    return math.degrees(math.atan2(d[1], -d[2]))


TOE_OFF = 26.0
# Route the tail under the cloth before curling upwards outside its hem.
# Lifting at the root instead would send it through the cape on the right stride.
RUN_TAIL = ((-1., .055, -.27), (-.99, .09, .27), (-.76, .04, .73), (-.33, .04, .95))
# cape from collar to hem: angle away from the torso, size of the travelling
# wave and of the side to side swing, in degrees
CAPE_LIE = (23, 32, 42, 50)
CAPE_WAVE = (3, 8, 13, 17)
CAPE_SWING = (6, 13, 20, 27)


def run(t, src):
    """t in [0,1): one stride. Left paw touches down at 0, right at .5."""
    t = t % 1.0
    p = neutral()
    w = 2 * math.pi * t
    n = len(src['hip'])
    mid = STANCE / 2  # the middle of the left contact

    def bounce(delay=0.0):
        """-1 in the squat in the middle of a contact, +1 at the top of the hop"""
        return -math.cos(4 * math.pi * (t - mid - delay))

    def side(delay=0.0):
        """+1 over the left paw, -1 over the right one"""
        return math.cos(w - 2 * math.pi * (mid + delay))

    bob, soft, late = bounce(), bounce(.06), bounce(.11)

    p['hips'] = V(.095 * side(), .14, -.095 + .095 * bob)  # bottom out, where the camera sees it
    p['hips_rot'] = V(18 - 2 * soft, -11 * math.cos(w), 10 * side())
    p['spine_rot'] = V(5 - 4 * soft, 8 * math.cos(w), -3.5 * side(.05))
    p['chest_rot'] = V(4 - 4 * late, 10 * math.cos(w - .25), -2.0 * side(.08))
    p['chest_t'] = V(0, 0, .030 * soft)  # squash and stretch of the round trunk
    p['head_rot'] = V(7.0 - 7.0 * late, 4.0 * math.cos(w - .9), -10.0 * side(.13))
    p['head_t'] = V(.03 * side(.13), -.10, .075 * late - .015)  # the big head lands a beat later
    p['jaw'] = 6 + 3 * late

    # legs: exact contact during stance, retargeted source path in swing
    scale = 1.0
    for s, x, off in (('L', 1, 0.0), ('R', -1, .5)):
        u = (t - off) % 1.0
        if u < STANCE:
            k = u / STANCE
            ball_y = CONTACT_FRONT + (CONTACT_BACK - CONTACT_FRONT) * k
            pitch = TOE_OFF * R.sstep(.6, 1.0, k)  # flat footed, like a toddler
            ball = V(x * TRACK, ball_y, BALL_Z)
            ankle = ball - rz(x * 8.0) @ rx(pitch) @ BALL
        else:
            k = (u - STANCE) / (1 - STANCE)
            start = V(x * TRACK, CONTACT_BACK, BALL_Z) - rz(x * 8.0) @ rx(TOE_OFF) @ BALL
            end = V(x * TRACK, CONTACT_FRONT, BALL_Z) - rz(x * 8.0) @ BALL
            f0, f1 = 6.0, 48.0  # source toe off and touch down frames
            f = f0 + (f1 - f0) * k
            dy = periodic(src['foot_y'], f) - (periodic(src['foot_y'], f0) * (1 - k) + periodic(src['foot_y'], f1) * k)
            dz = periodic(src['foot_z'], f) - (periodic(src['foot_z'], f0) * (1 - k) + periodic(src['foot_z'], f1) * k)
            # start and end with the ground velocity so the paw never jerks
            v = (CONTACT_BACK - CONTACT_FRONT) / STANCE * (1 - STANCE)
            k2, k3 = k * k, k * k * k
            h = (2 * k3 - 3 * k2 + 1, k3 - 2 * k2 + k, -2 * k3 + 3 * k2, k3 - k2)
            y = h[0] * start[1] + h[1] * v * .18 + h[2] * end[1] + h[3] * v * .22
            z = start[2] * (1 - k) + end[2] * k
            # the pink sole flicks up behind, then a quick high step through
            y += dy * scale * .35 + .14 * math.sin(math.pi * min(k / .62, 1))
            z += dz * scale * .35 + .28 * math.sin(math.pi * k) ** 1.2 + .14 * math.sin(math.pi * min(k * 2, 1))
            spread = math.sin(math.pi * k)
            ankle = V(start[0] * (1 - k) + end[0] * k + x * .09 * spread, y, z)
            pitch = float(keys([(0, TOE_OFF), (.24, 84), (.48, 46), (.74, -14), (.9, -8), (1, 0)], k))
        p['ankle_' + s] = ankle
        p['foot_' + s] = pitch
        p['toe_' + s] = 8.0

    # the chubby arms pump against the legs, held out clear of the belly
    a = src['arm']
    for s, off in (('L', 0.0), ('R', .5)):
        f = 48 + (t - off - .07) * n
        swing = (periodic(a, f) - (a.max() + a.min()) / 2) / ((a.max() - a.min()) / 2)  # +1 forward
        wave = -math.cos(2 * math.pi * (t - off - .02))
        swing = .25 * swing + .75 * wave
        elbow = periodic(src['elbow'], f)
        p['fwd_' + s] = -4 + 40 * swing
        p['bend_' + s] = float(np.clip(46 + 12 * swing + .18 * (elbow - 68), 30, 66))
        p['abd_' + s] = 61 - 5 * abs(swing) + 8 * late
        p['wrist_' + s] = 14 * math.sin(2 * math.pi * (t - off) - 1.1)
        p['shrug_' + s] = 6 * late + 3
        p['off_' + s] = V(.08, -.07 * swing, .01)
        p['stretch_' + s] = .025

    # follow through: each tail and cape joint lags the previous one
    for i in range(4):
        lag = .085 * i
        sway = math.sin(w - .5 - 2 * math.pi * lag)
        wag = bounce(.10 + lag)
        base = V(*RUN_TAIL[i])
        p['tail_dir'][i] = base + V((.06, .08, .15, .24)[i] * sway, 0, (.03, .06, .12, .17)[i] * wag)
    p['tail_aim'] = 1.

    # The cape streams off the back with a wave running down it (two beats a
    # cycle, one per footfall) and swings from side to side, showing one leg and
    # then the other.
    swing = along(CAPE_SWING)
    for col, shift in (('L', .035), ('C', 0.0), ('R', -.035)):
        for i, (base, amp) in enumerate(zip(along(CAPE_LIE), along(CAPE_WAVE))):
            wave = math.sin(4 * math.pi * (t - shift) - 1.75 * i - .4)
            p['cape_' + col][i] = base + amp * wave - cape_rest_angle(col, i)
    for i in range(R.CAPE_N):
        phase = .95 - .045 * (R.CAPE_N - 1 - i)
        p['cape_sway'][i] = swing[i] * math.tanh(1.6 * math.cos(w - 2 * math.pi * phase)) / math.tanh(1.6)
    p['flare'] = 3
    p['cape_stretch'] = .012

    p['ear_L'] = V(12 - 11 * late, 4 * math.sin(4 * math.pi * (t - .4)), 0)
    p['ear_R'] = p['ear_L'].copy()
    p['crown_t'] = V(0, 0, .05 * max(0.0, bounce(.16)) ** 1.5)
    p['crown_rot'] = V(-6 * late, 0, 5 * math.sin(w - 1.4))
    p['medal'] = V(-20 - 14 * bounce(.13), 0, 14 * math.sin(w - 1.0))
    return p


def lean(side, t):
    """Additive friendly: frame 0 is the bind pose, the last frame the lean."""
    s = 1 if side == 'left' else -1
    k = float(keys([(0, 0.0), (1, 1.0)], t))
    p = neutral()
    p['ik'] = 0.
    p['hips'] = V(0, 0, 0)
    p['hips_rot'] = V(0, 3 * s, 0) * k
    p['spine_rot'] = V(0, 3 * s, 10 * s) * k
    p['chest_rot'] = V(0, 5 * s, 10 * s) * k
    p['head_rot'] = V(0, 13 * s, 9 * s) * k
    for name, x in (('L', 1), ('R', -1)):
        outside = x != s
        p['abd_' + name] += (20 if outside else -12) * k
        p['fwd_' + name] = (-8 if outside else 12) * k
        p['bend_' + name] = (8 if outside else 18) * k
    p['tail_yaw'] = np.array([8., 10, 12, 14]) * s * k
    p['cape_yaw'] = 16 * s * k
    p['ear_L'] = V(0, 9 * s, 0) * k
    p['ear_R'] = V(0, -9 * s, 0) * k
    p['crown_rot'] = V(0, 0, -6 * s) * k
    p['medal'] = V(0, 0, -12 * s) * k
    return p


def keyed(base, edits):
    """A copy of base with named parameters replaced or added."""
    p = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in base.items()}
    for k, v in edits.items():
        if k in ('cape_L', 'cape_C', 'cape_R', 'cape_sway'):
            p[k] = along(v)
        else:
            p[k] = np.asarray(v, float) if isinstance(p[k], np.ndarray) else float(v)
    return p


def timeline(frames, table):
    """table: [(frame_at_30fps, params)] -> params at every FPS frame with eased blends."""
    scale = FPS / 30.0
    total = int(round(frames * scale))
    scaled = [(f * scale, v) for f, v in table]
    out = []
    for f in range(total + 1):
        i = max(j for j in range(len(scaled)) if scaled[j][0] <= f)
        if i == len(scaled) - 1:
            out.append(scaled[i][1])
            continue
        (f0, a), (f1, b) = scaled[i], scaled[i + 1]
        u = (f - f0) / (f1 - f0)
        out.append(blend(a, b, u * u * (3 - 2 * u)))
    return out


def fire():
    """One frame wind in, a hard recoil, a clear rebound past rest and a slow
    settle. The punch lives in the upper body, which is what the game layers."""
    base = idle(0)
    peak = keyed(base, dict(hips=(0, .17, -.15), hips_rot=(-7, 0, 0), spine_rot=(-11, 0, 0), chest_rot=(-17, 0, 0),
                            head_rot=(-20, 0, 0), head_t=(0, .07, .012), jaw=24, fwd_L=69, fwd_R=69, bend_L=0,
                            bend_R=0, abd_L=52, abd_R=52, wrist_L=-45, wrist_R=-45, off_L=(.22, -.22, -.06),
                            off_R=(.22, -.22, -.06), stretch_L=.14, stretch_R=.14, shrug_L=7, shrug_R=7,
                            ear_L=(52, 14, 0), ear_R=(52, 14, 0), crown_t=(0, 0, .085), crown_rot=(-19, 0, 0),
                            cape_L=(32, 46, 62), cape_C=(32, 46, 62), cape_R=(32, 46, 62), flare=12,
                            medal=(-10, 0, 0)))
    hold = keyed(peak, dict(hips=(0, .19, -.16), chest_rot=(-15, 0, 0), head_rot=(-17, 0, 0), fwd_L=64, fwd_R=64,
                            crown_t=(0, 0, .10), crown_rot=(-14, 0, 0)))
    over = keyed(base, dict(hips=(0, -.09, -.02), hips_rot=(6, 0, 0), spine_rot=(12, 0, 0), chest_rot=(17, 0, 0),
                            head_rot=(17, 0, 0), head_t=(0, -.04, -.02), jaw=2, fwd_L=-14, fwd_R=-14, bend_L=74,
                            bend_R=74, abd_L=66, abd_R=66, shrug_L=-4, shrug_R=-4, crown_t=(0, 0, -.03),
                            crown_rot=(13, 0, 0), ear_L=(-18, -8, 0), ear_R=(-18, -8, 0), cape_L=(0, 1, 2),
                            cape_C=(0, 1, 2), cape_R=(0, 1, 2), medal=(8, 0, 0)))
    back = keyed(base, dict(hips=(0, .045, -.07), chest_rot=(-9, 0, 0), spine_rot=(-4, 0, 0), head_rot=(-8, 0, 0),
                            jaw=8, fwd_L=24, fwd_R=24, bend_L=14, bend_R=14, crown_t=(0, 0, .045),
                            crown_rot=(-6, 0, 0), ear_L=(12, 4, 0), ear_R=(12, 4, 0), cape_L=(10, 16, 22),
                            cape_C=(10, 16, 22), cape_R=(10, 16, 22)))
    settle = keyed(base, dict(hips=(0, -.012, -.04), chest_rot=(3.5, 0, 0), head_rot=(3.5, 0, 0), fwd_L=1, fwd_R=1,
                              bend_L=26, bend_R=26, crown_t=(0, 0, -.008), crown_rot=(2, 0, 0),
                              ear_L=(-4, 0, 0), ear_R=(-4, 0, 0)))
    for pose in (peak, hold, over):
        # planted paws: the in between of a one frame recoil would graze the road
        for s, x in (('L', 1), ('R', -1)):
            pose['ankle_' + s] = R.ANKLE * (x, 1, 1) + V(0, 0, .004)
    raised_tail(peak, 1.0)
    raised_tail(hold, 1.0, .4)
    raised_tail(over, .55)
    raised_tail(back, .35)
    raised_tail(settle, .15)
    return timeline(16, [(0, base), (1, peak), (3, hold), (6, over), (10, back), (13, settle), (16, base)])


def hit():
    # Lateral yaw/roll used to stack through hips→spine→chest→head and read as a
    # near-fall. Keep the squash/recoil punch, but cut the side lean so the
    # round captain stays planted and cute.
    base = idle(0)
    jolt = keyed(base, dict(hips=(.03, .16, -.02), hips_rot=(-7, 2.5, -3.5), spine_rot=(-6, 0, -2.5),
                            chest_rot=(-7, 1.5, -3), head_rot=(-8, -1.5, 3.5), head_t=(0, .05, .02), jaw=18,
                            reach_L=(0, 0, -8), reach_R=(0, 0, 9), abd_L=70, abd_R=74, fwd_L=32, fwd_R=26,
                            bend_L=14, bend_R=16, shrug_L=0, shrug_R=1, off_L=(.36, -.14, -.06),
                            off_R=(.34, -.13, -.06), ankle_L=(.40, -.2, .42), foot_L=-22, ankle_R=(-.35, .2, .21),
                            ear_L=(36, 24, 0), ear_R=(36, 24, 0), crown_t=(.03, 0, .06),
                            crown_rot=(-10, 0, -10), cape_L=(10, 20, 32), cape_C=(8, 16, 28),
                            cape_R=(10, 20, 32), flare=12, medal=(-7, 0, 12)))
    squash = keyed(base, dict(hips=(.015, .09, -.18), hips_rot=(6, 1.5, 0), spine_rot=(9, 0, 0),
                              chest_rot=(12, 0, 0), head_rot=(8, -1, -3), head_t=(0, -.03, -.04), jaw=3,
                              abd_L=66, abd_R=66, fwd_L=18, fwd_R=18, bend_L=34, bend_R=34,
                              off_L=(.22, -.1, 0), off_R=(.22, -.1, 0), ankle_R=(-.35, .2, .21),
                              cape_L=(-3, -6, -8), cape_C=(-3, -6, -8), cape_R=(-3, -6, -8),
                              ear_L=(20, 28, 0), ear_R=(20, 28, 0), crown_t=(0, 0, -.025), crown_rot=(10, 0, 6),
                              medal=(-6, 0, -10)))
    over = keyed(base, dict(hips=(-.02, -.03, .035), chest_rot=(-8, 0, -1.5), spine_rot=(-4, 0, 0),
                            head_rot=(-5, 1.5, 2.5), jaw=8, abd_L=54, abd_R=54, fwd_L=-6, fwd_R=-6, off_L=(.05, 0, 0),
                            off_R=(.05, 0, 0), crown_t=(0, 0, .055), crown_rot=(-6, 0, -4), ear_L=(-12, -7, 0),
                            ear_R=(-12, -7, 0), medal=(-8, 0, 5)))
    back = keyed(base, dict(hips=(.015, .02, -.06), chest_rot=(4, 0, 1), head_rot=(5, -1, -2),
                            crown_t=(0, 0, -.008), ear_L=(6, 2, 0), ear_R=(6, 2, 0)))
    settle = keyed(base, dict(hips=(-.004, -.006, -.025), chest_rot=(-1.8, 0, 0), head_rot=(-1.8, .6, 1),
                              ear_L=(-2, 0, 0), ear_R=(-2, 0, 0)))
    raised_tail(jolt)
    raised_tail(squash, .6, 1.4, .5)
    raised_tail(over, .35)
    raised_tail(back, .2)
    return timeline(22, [(0, base), (2, jolt), (6, squash), (11, over), (15, back), (19, settle), (22, base)])


def tucked(p, lift, spread=0.0):
    """pull both paws up while airborne, keeping them under the body"""
    for s, x in (('L', 1), ('R', -1)):
        p['ankle_' + s] = R.ANKLE * (x, 1, 1) + V(x * spread, -.04, lift)


UP_OFF = (.40, -.20, .04)


def evolve():
    base = idle(0)
    crouch = keyed(base, dict(hips=(0, .02, -.20), hips_rot=(10, 0, 0), spine_rot=(8, 0, 0), chest_rot=(8, 0, 0),
                              head_rot=(13, 0, 0), head_t=(0, 0, -.03), abd_L=48, abd_R=48, fwd_L=-28,
                              fwd_R=-28, bend_L=44, bend_R=44, ear_L=(30, 16, 0), ear_R=(30, 16, 0),
                              tail_lift=(-6, -8, -8, -8), crown_t=(0, 0, -.02), medal=(-6, 0, 0)))
    crouch['ankle_L'] = R.ANKLE + V(.03, 0, 0)
    crouch['ankle_R'] = R.ANKLE * (-1, 1, 1) + V(-.03, 0, 0)
    rise = keyed(base, dict(root_z=.30, root_yaw=70, hips=(0, 0, .03), hips_rot=(-4, 0, 0), chest_rot=(-8, 0, 0),
                            head_rot=(-12, 0, 0), jaw=14, abd_L=62, abd_R=62, fwd_L=100, fwd_R=100, bend_L=28,
                            bend_R=28, shrug_L=6, shrug_R=6, off_L=UP_OFF, off_R=UP_OFF, stretch_L=.13, stretch_R=.13,
                            reach_L=(0, 0, -12), reach_R=(0, 0, 12), ear_L=(12, -4, 0), ear_R=(12, -4, 0),
                            tail_lift=(-10, -14, -14, -14), cape_L=(28, 42, 56), cape_C=(20, 32, 44),
                            cape_R=(28, 42, 56), flare=20, crown_t=(0, 0, .06), medal=(-14, 0, 0)))
    tucked(rise, .10, .02)
    apex = keyed(rise, dict(root_z=.62, root_yaw=220, chest_rot=(-10, 0, 0), crown_t=(0, 0, .26),
                            crown_rot=(0, 140, 0), cape_L=(62, 82, 96), cape_C=(54, 74, 88), cape_R=(62, 82, 96),
                            flare=30, medal=(-30, 0, 0)))
    tucked(apex, .20, .05)
    land = keyed(base, dict(root_yaw=360, hips=(0, 0, -.19), hips_rot=(8, 0, 0), spine_rot=(5, 0, 0),
                            head_rot=(9, 0, 0), head_t=(0, 0, -.04), abd_L=78, abd_R=78, fwd_L=50, fwd_R=50,
                            bend_L=20, bend_R=20, off_L=(.14, -.08, .03), off_R=(.14, -.08, .03), ear_L=(30, 20, 0), ear_R=(30, 20, 0), crown_t=(0, 0, .09),
                            crown_rot=(0, 340, 0), cape_L=(44, 66, 88), cape_C=(40, 60, 80),
                            cape_R=(44, 66, 88), flare=22, tail_lift=(30, 14, 4, 0), medal=(-12, 0, 0)))
    show = keyed(base, dict(root_yaw=360, hips=(0, 0, .0), chest_rot=(-7, 0, 0), head_rot=(-8, 0, 9), jaw=18,
                            abd_L=74, fwd_L=96, bend_L=28, off_L=UP_OFF, shrug_L=6, stretch_L=.13, reach_L=(0, 0, -12),
                            abd_R=56, fwd_R=4, bend_R=66, off_R=(.05, -.02, 0),
                            crown_t=(0, 0, 0), crown_rot=(0, 360, 0), ear_L=(-6, -8, 0), ear_R=(-6, -8, 0),
                            tail_lift=(30, 18, 10, 4), cape_L=(10, 16, 24), cape_C=(8, 12, 18),
                            cape_R=(10, 16, 24)))
    end = keyed(base, dict(root_yaw=360, crown_rot=(0, 360, 0)))
    raised_tail(rise, 1.0, -1.0)
    raised_tail(apex, 1.0, 0.0)
    raised_tail(land, .7, 1.2, .6)
    raised_tail(show, 1.0, -.8, .6)
    return timeline(36, [(0, base), (8, crouch), (13, rise), (18, apex), (23, land), (28, show), (31, show),
                         (36, end)])


def cheer(t):
    """two hops per loop with raised paws"""
    p = idle(0)
    w = 2 * math.pi * t
    h = (2 * t) % 1.0
    air = math.sin(math.pi * np.clip((h - .18) / .68, 0, 1))
    dip = float(keys([(0, -.11), (.1, -.14), (.24, .02), (.55, .0), (.86, -.01), (1, -.11)], h))
    p['root_z'] = .24 * air ** .9
    p['hips'] = V(.035 * math.sin(w), 0, dip)
    p['hips_rot'] = V(2, 4 * math.sin(w), -5 * math.sin(w))
    p['spine_rot'] = V(-2, 0, 3 * math.sin(w))
    p['chest_rot'] = V(-6 - 3 * air, -4 * math.sin(w), 5 * math.sin(w))
    p['head_rot'] = V(-7 - 4 * air - 40 * min(dip, 0), 5 * math.sin(w - .5), 10 * math.sin(w - .4))
    p['head_t'] = V(0, 0, .6 * min(dip + .03, 0))
    p['jaw'] = 12 + 8 * air
    pump = math.sin(4 * math.pi * (t - .08))
    for s, x in (('L', 1), ('R', -1)):
        up = x * math.sin(w)
        # fists high and just outside the cheeks, the arms kept short
        p['abd_' + s] = 80 + 5 * pump + 4 * up
        p['fwd_' + s] = 108 - 6 * pump
        p['bend_' + s] = 30 + 12 * math.sin(4 * math.pi * (t - .22))
        p['wrist_' + s] = 14 * math.sin(4 * math.pi * (t - .3))
        p['shrug_' + s] = 6 + 3 * pump
        p['off_' + s] = V(*UP_OFF)
        p['reach_' + s] = V(0, 0, -x * 14)
        p['stretch_' + s] = .09
        p['ankle_' + s] = R.ANKLE * (x, 1, 1) + V(x * .035, 0, 0)
        p['ankle_' + s] = p['ankle_' + s] + V(x * .03 * air, -.02 * air, .09 * air * (1 + .5 * max(up, 0)))
        p['foot_' + s] = 22 * air
    raised_tail(p, 1.0, 2 * w, .8)
    for col, side in (('L', 1), ('C', 0), ('R', -1)):
        for i, (base, amp) in enumerate(zip(along((14, 24, 34)), along((8, 13, 18)))):
            p['cape_' + col][i] = base + amp * math.sin(4 * math.pi * (t - .2 - .07 * i)) + side * 2 * math.sin(w)
    p['flare'] = 12
    p['ear_L'] = V(-6 + 14 * math.sin(4 * math.pi * (t - .3)), -5, 0)
    p['ear_R'] = p['ear_L'].copy()
    p['crown_t'] = V(0, 0, .06 * max(0, math.sin(4 * math.pi * (t - .3))))
    p['crown_rot'] = V(0, 0, 7 * math.sin(w - 1.0))
    p['medal'] = V(-18 * air, 0, 14 * math.sin(w - 1))
    return p


def turn_cheer():
    """starts back turned, hops round and ends facing +Z so that cheer follows on"""
    base = keyed(idle(0), dict(root_yaw=180))
    crouch = keyed(base, dict(hips=(0, 0, -.17), hips_rot=(8, 0, 0), spine_rot=(6, 0, 0),
                              head_rot=(11, -14, 0), head_t=(0, 0, -.03), abd_L=48, abd_R=48, fwd_L=-24,
                              fwd_R=-24, bend_L=40, bend_R=40, ear_L=(22, 12, 0), ear_R=(22, 12, 0)))
    air = keyed(base, dict(root_z=.46, root_yaw=284, hips=(0, 0, .02), chest_rot=(-7, 9, 0),
                           head_rot=(-9, 18, 8), jaw=14, abd_L=80, abd_R=80, fwd_L=74, fwd_R=74, bend_L=14,
                           bend_R=14, shrug_L=4, shrug_R=4, off_L=(.36, -.10, .03), off_R=(.36, -.10, .03), tail_lift=(-8, -12, -12, -10),
                           cape_L=(36, 54, 70), cape_C=(32, 48, 64), cape_R=(36, 54, 70), flare=24,
                           crown_t=(0, 0, .15), medal=(-24, 0, 0)))
    tucked(air, .17, .04)
    land = keyed(cheer(0), dict(root_yaw=360, root_z=0, hips=(0, 0, -.17), head_rot=(10, 0, 0),
                                cape_L=(36, 56, 76), cape_C=(32, 50, 68), cape_R=(36, 56, 76),
                                crown_t=(0, 0, -.01), abd_L=78, abd_R=78, fwd_L=56, fwd_R=56,
                                off_L=(.32, -.10, .03), off_R=(.32, -.10, .03)))
    raised_tail(air, 1.0, -1.0)
    raised_tail(land, .8, 0.0)
    frames = timeline(24, [(0, base), (7, crouch), (14, air), (20, land), (24, keyed(cheer(0), dict(root_yaw=360)))])
    cheer_n = FPS
    frames += [keyed(cheer((f / cheer_n) % 1.0), dict(root_yaw=360)) for f in range(1, cheer_n + 1)]
    return frames


def run_start(src):
    """idle -> crouch -> push off -> run frame 0"""
    first = idle(0)
    last = run(0, src)
    crouch = keyed(first, dict(hips=(0, .03, -.16), hips_rot=(12, 0, 0), spine_rot=(9, 0, 0), chest_rot=(6, 0, 0),
                               head_rot=(9, 0, 0), head_t=(0, 0, -.025), abd_L=52, abd_R=52, fwd_L=-40,
                               fwd_R=30, bend_L=44, bend_R=50, ear_L=(16, 6, 0), ear_R=(16, 6, 0),
                               tail_lift=(2, -6, -8, -8), cape_L=(10, 14, 18), cape_C=(10, 14, 18),
                               cape_R=(10, 14, 18), crown_t=(0, 0, -.015)))
    push = blend(crouch, last, .62)
    push['hips'] = V(0, -.04, -.02)
    push['hips_rot'] = V(17, -8, 0)
    push['ankle_R'] = V(-.29, .25, .24)
    push['foot_R'] = 34.
    push['ankle_L'] = V(.29, -.23, .34)
    push['foot_L'] = -18.
    return timeline(12, [(0, first), (4, crouch), (8, push), (12, last)])


def clips(src):
    idle_n = int(round(2.4 * FPS))
    lean_n = int(round(0.2 * FPS))
    cheer_n = FPS
    return {
        'idle': ([idle((f / idle_n) % 1.0) for f in range(idle_n + 1)], True),
        'run': ([run(f / RUN_FRAMES, src) for f in range(RUN_FRAMES + 1)], True),
        'run_start': (run_start(src), False),
        'lean_left': ([lean('left', f / lean_n) for f in range(lean_n + 1)], False),
        'lean_right': ([lean('right', f / lean_n) for f in range(lean_n + 1)], False),
        'fire': (fire(), False),
        'hit': (hit(), False),
        'evolve': (evolve(), False),
        'cheer': ([cheer((f / cheer_n) % 1.0) for f in range(cheer_n + 1)], True),
        'turn_cheer': (turn_cheer(), False),
    }


# ------------------------------------------------------------------ numerics
def quat(m):
    return Matrix(m.tolist()).to_quaternion()


def bake_clip(frames):
    """-> quaternions[frame][bone], translations[frame][bone], hemisphere fixed."""
    Q, Tr = [], []
    for p in frames:
        L, T = solve(p)
        q = {n: quat(L[n]) for n in HEADS}
        if Q:
            for n in HEADS:
                if q[n].dot(Q[-1][n]) < 0:
                    q[n].negate()
        Q.append(q)
        Tr.append(T)
    return Q, Tr


class Skin:
    """CPU skinning of the finished sculpt for pose fitting and bake metrics."""

    def __init__(self, ob):
        me = ob.data
        self.v = np.array([v.co for v in me.vertices], float)
        names = [g.name for g in ob.vertex_groups]
        self.w = R.empty(len(self.v))
        for i, vert in enumerate(me.vertices):
            for g in vert.groups:
                self.w[i, R.BI[names[g.group]]] = g.weight

    def pose(self, q, t, subset=None):
        v = self.v if subset is None else self.v[subset]
        w = self.w if subset is None else self.w[subset]
        D, P = fk_quat(q, t)
        out = np.zeros_like(v)
        for j, name in enumerate(R.BONE_NAMES):
            m = w[:, j] > 0
            if m.any():
                out[m] += w[m, j:j + 1] * ((v[m] - HEADS[name]) @ D[name].T + P[name])
        return out, D, P


def fk_quat(q, t):
    D, P = {}, {}
    for name in R.BONE_NAMES:
        parent = PARENT[name]
        L = np.array(q[name].to_matrix())
        if parent is None:
            D[name] = L
            P[name] = HEADS[name] + t[name]
        else:
            D[name] = D[parent] @ L
            P[name] = P[parent] + D[parent] @ (HEADS[name] - HEADS[parent] + t[name])
    return D, P


def fit_raised_arms(Q, T, skin, head, loop):
    """Keep the short arms clear of the full cheeks, using the actual weighted
    surface. Swing about the shoulder, allowing a little reach along the arm
    when the contact normal points straight down its axis. All work is offline.
    """
    for s in 'LR':
        upper, fore, hand = ('upper_arm_' + s, 'forearm_' + s, 'hand_' + s)
        arm = np.flatnonzero(skin.w[:, R.BI[fore]] + skin.w[:, R.BI[hand]] > .5)
        along_arm = unit(TAILS[upper] - HEADS[upper])
        reach = .24  # metres of extension cost the same as one radian of swing
        n = len(Q) - int(loop)
        adjustments = np.zeros((n, 4))
        for i in range(n):
            q, t = dict(Q[i]), dict(T[i])
            for _ in range(5):
                surface, D, P = skin.pose(q, t, arm)
                local = R.unplace_head((surface - P['head']) @ D['head'] + HEADS['head'])
                distances = head(local)
                j = distances.argmin()
                gap = .026 - distances[j]
                if gap <= .0001:
                    break
                normal = D['head'] @ gradient(head, local[j:j + 1])[0]
                swing = D[PARENT[upper]].T @ np.cross(surface[j] - P[upper], normal)
                extension = normal @ (D[upper] @ along_arm)
                # Project onto the separating plane in shoulder-local coordinates.
                jac = np.append(swing, reach * extension)
                step = jac * (gap / max(jac @ jac, 1e-6))
                adjustments[i] += step
                angle = np.linalg.norm(adjustments[i, :3])
                if angle > 0:
                    q[upper] = Quaternion(adjustments[i, :3].tolist(), angle) @ Q[i][upper]
                t[fore] = T[i][fore] + along_arm * (reach * adjustments[i, 3])
        # Filter neighbouring corrections, not the original keyed performance.
        pad = np.pad(adjustments, ((1, 1), (0, 0)), mode='wrap' if loop else 'edge')
        smooth = .25 * (pad[:-2] + 2 * pad[1:-1] + pad[2:])
        for i, change in enumerate(smooth):
            angle = np.linalg.norm(change[:3])
            if angle > 0:
                Q[i][upper] = Quaternion(change[:3].tolist(), angle) @ Q[i][upper]
            T[i][fore] = T[i][fore] + along_arm * (reach * change[3])


def between(Q, T, f):
    """What the runtime does between keys: slerp and lerp."""
    i = min(int(f), len(Q) - 2)
    u = f - i
    q = {n: Q[i][n].slerp(Q[i + 1][n], u) for n in HEADS}
    t = {n: T[i][n] * (1 - u) + T[i + 1][n] * u for n in HEADS}
    return q, t


def checks(baked, skin, head):
    report = {'groundSpeed': round(RUN_SPEED, 4), 'runSeconds': RUN_FRAMES / FPS}
    weight = lambda *names: sum(skin.w[:, R.BI[n]] for n in names)
    feet = {s: np.flatnonzero(weight('foot_' + s) > .6) for s in 'LR'}

    Q, T = baked['run']
    per_frame = []
    slide, sink, lift = [], [], []
    sub = 4
    dt = 1 / (FPS * sub)
    trace = {'L': [], 'R': []}
    for k in range(RUN_FRAMES * sub + 1):
        q, t = between(Q, T, k / sub)
        low = []
        for s, x in (('L', 1), ('R', -1)):
            v, D, P = skin.pose(q, t, feet[s])
            z = v[:, 2].min()
            low.append(z)
            ball = R.ANKLE * (x, 1, 1) * (1, 1, 1) + BALL
            pivot = P['foot_' + s] + D['foot_' + s] @ (ball - HEADS['foot_' + s])
            trace[s].append((pivot, z))
        if k % sub == 0:
            per_frame.append([round(float(v), 4) for v in low])
    for s, off in (('L', 0.0), ('R', .5)):
        for k in range(RUN_FRAMES * sub):
            u0 = (k / (RUN_FRAMES * sub) - off) % 1.0
            u1 = u0 + 1 / (RUN_FRAMES * sub)
            if u0 < STANCE - 1e-9 and u1 <= STANCE + 1e-9:
                a, b = trace[s][k][0], trace[s][k + 1][0]
                slide.append(math.hypot((b[1] - a[1]) - RUN_SPEED * dt, b[0] - a[0]))
                sink.append(trace[s][k][1])
                lift.append(abs(a[2] - BALL_Z))
    va = skin.pose(Q[0], T[0])[0]
    vb = skin.pose(Q[-1], T[-1])[0]
    stance_total = sum(slide)
    report.update(
        footMinZPerFrame=per_frame,
        footMinZ=float(np.min(per_frame)),
        loopErrorMax=float(np.abs(va - vb).max()),
        slideMaxPerQuarterFrame=float(max(slide)),
        slideMeanPerQuarterFrame=float(np.mean(slide)),
        slideSpeedRMSPercent=float(100 * np.sqrt(np.mean(np.square(np.array(slide) / dt))) / RUN_SPEED),
        contactHeightErrorMax=float(max(lift)),
        stanceSoleMinZ=float(min(sink)), stanceSoleMaxZ=float(max(sink)),
        slideAccumulated=float(stance_total))

    # Penetration into head and belly at every key and half way between keys.
    # Positive numbers are clearance, negative ones would be an intersection.
    paws = np.flatnonzero(weight('hand_L', 'hand_R') > .6)
    forearms = np.flatnonzero(weight('forearm_L', 'forearm_R', 'hand_L', 'hand_R') > .5)
    capes = np.flatnonzero(weight(*[n for n in R.BONE_NAMES if n.startswith('cape_') and n[-1] != '1']) > .9)
    legs = np.flatnonzero(weight('shin_L', 'shin_R', 'foot_L', 'foot_R') > .8)
    tail = np.flatnonzero(weight('tail_2', 'tail_3', 'tail_4') > .5)
    cloth = np.flatnonzero(weight(*[n for n in R.BONE_NAMES if n.startswith('cape_')]) > .9)

    def local(v, D, P, bone):
        # back to the sculpt space in which the distance fields live
        rest = (v - P[bone]) @ D[bone] + HEADS[bone]
        return R.unplace_head(rest) if bone == 'head' else R.unplace_body(rest)

    pen = {}
    for name, (Q, T) in baked.items():
        worst = {'pawHead': 9.0, 'armHead': 9.0, 'pawBelly': 9.0, 'capeHead': 9.0, 'capeBody': 9.0, 'legHead': 9.0,
                 'tailHead': 9.0, 'tailCape': 9.0, 'minZ': 9.0}
        for k in range(2 * len(Q) - 1):
            q, t = between(Q, T, k / 2)
            v, D, P = skin.pose(q, t)
            worst['pawHead'] = min(worst['pawHead'], head(local(v[paws], D, P, 'head')).min())
            worst['armHead'] = min(worst['armHead'], head(local(v[forearms], D, P, 'head')).min())
            worst['pawBelly'] = min(worst['pawBelly'], M.torso_sdf(local(v[paws], D, P, 'chest')).min())
            worst['capeHead'] = min(worst['capeHead'], head(local(v[capes], D, P, 'head')).min())
            worst['legHead'] = min(worst['legHead'], head(local(v[legs], D, P, 'head')).min())
            worst['tailHead'] = min(worst['tailHead'], head(local(v[tail], D, P, 'head')).min())
            worst['capeBody'] = min(worst['capeBody'], M.torso_sdf(local(v[cloth], D, P, 'chest')).min())
            # closest surface points of tail and cape; near zero means they cross
            gap = np.linalg.norm(v[tail][::2, None, :] - v[cloth][None, :, :], axis=2).min()
            worst['tailCape'] = min(worst['tailCape'], gap)
            worst['minZ'] = min(worst['minZ'], v[:, 2].min())
        pen[name] = {k: round(float(v), 3) for k, v in worst.items()}
    report['clearance'] = pen
    # Guard 60 Hz crown angular continuity (on non-spin clips) and shoulder slide cap
    crown_max = {}
    shoulder_max = 0.0
    for cname, (Qc, Tc) in baked.items():
        steps = [
            math.degrees(2 * math.acos(min(1.0, abs(Qc[i]['crown'].dot(Qc[i + 1]['crown'])))))
            for i in range(len(Qc) - 1)
        ]
        crown_max[cname] = round(max(steps) if steps else 0.0, 2)
        for t in Tc:
            for bn in ('shoulder_L', 'shoulder_R'):
                shoulder_max = max(shoulder_max, float(np.linalg.norm(t[bn])))
    report['crownMaxStepDeg'] = crown_max
    report['shoulderMaxSlide'] = round(shoulder_max, 4)
    return report


# ---------------------------------------------------------------------- keys
def build(rig, src, head, poses=False):
    scene = bpy.context.scene
    ad = rig.animation_data_create()
    rest = {b.name: np.array(b.matrix_local.to_3x3()) for b in rig.data.bones}
    restq = {n: quat(m) for n, m in rest.items()}
    baked = {}
    info = {}
    skin = Skin(scene.objects['hero_high'])
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for clip, (frames, loop) in clips(src).items():
        Q, T = bake_clip(frames)
        if clip in ('hit', 'evolve', 'cheer', 'turn_cheer'):
            fit_raised_arms(Q, T, skin, head, loop)
        if loop:
            Q[-1], T[-1] = Q[0], T[0]
        baked[clip] = (Q, T)
        info[clip] = {'seconds': round((len(Q) - 1) / FPS, 3), 'loop': loop}
        action = bpy.data.actions.new(clip)
        ad.action = action
        for name in R.BONE_NAMES:
            pb = rig.pose.bones[name]
            inv = restq[name].inverted()
            prev = None
            # Anchor static channels at frame zero so soloing a clip in the
            # editor starts it independently. game_channels removes rest keys.
            turning = any(2 * math.acos(min(1, abs(Q[f][name].w))) > math.radians(.6) for f in range(len(Q)))
            moving = any(np.abs(t[name]).max() > .003 for t in T)
            for f in range(len(Q)):
                q = inv @ Q[f][name] @ restq[name]
                if prev is not None and q.dot(prev) < 0:
                    q.negate()
                prev = q
                if turning or f == 0:
                    pb.rotation_quaternion = q if turning else Quaternion()
                    pb.keyframe_insert('rotation_quaternion', frame=f)
                if moving or f == 0:
                    pb.location = Vector((rest[name].T @ T[f][name]).tolist()) if moving else Vector()
                    pb.keyframe_insert('location', frame=f)
            pb.rotation_quaternion = Quaternion()
            pb.location = Vector()
        slot = ad.action_slot
        ad.action = None
        track = ad.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 0, action)
        if slot is not None:
            strip.action_slot = slot
        track.mute = False
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix()
    report = checks(baked, skin, head)
    report['clipInfo'] = info
    if not poses:
        return report
    # where the solver put every bone, in glTF axes: the exported file must agree
    report['poses'] = {}
    for clip, (Q, T) in baked.items():
        keys = []
        for q, t in zip(Q, T):
            P = fk_quat(q, t)[1]
            keys.append({n: [round(float(c), 4) for c in (P[n][0], P[n][2], -P[n][1])] for n in R.BONE_NAMES})
        report['poses'][clip] = keys
    return report
