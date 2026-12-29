"""Resample hero_emperor_cat.raw.glb animations to smooth 60 Hz and repack.

Runs without Blender using scipy (CubicSpline / RotationSpline / Slerp) and the
repo's local gltfpack binary. Preserves the upgraded 4:4:4 hero albedo atlas
while packing true 60 Hz animation keyframes into hero_emperor_cat.glb.
"""
import argparse
import json
import shutil
import struct
import tempfile
from pathlib import Path

from hero_pack import glb_json, pack_hero, write_glb

HERE = Path(__file__).resolve().parent
HOME = HERE.parent
CATS = HOME.parent / 'research/redesign/real-assets/3d-models/cats-v31'
RAW = CATS / 'hero_emperor_cat.raw.glb'
OUT = HOME / 'assets/models/hero_emperor_cat.glb'
MIRROR = CATS / 'hero_emperor_cat.glb'

LOOP_CLIPS = {'idle', 'run'}
LIMB_SLIDE = ('shoulder_', 'upper_arm_', 'forearm_')
ACTION_CLIPS = {'fire', 'evolve', 'hit', 'lean_left', 'lean_right'}
STANCE_BONES = {'thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'foot_L', 'foot_R', 'hips'}


def resample_raw(raw_path: Path, dst_path: Path, fps: int = 60):
    import numpy as np
    from scipy.interpolate import CubicSpline
    from scipy.spatial.transform import Rotation, RotationSpline, Slerp
    b = raw_path.read_bytes()
    sz = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + sz])
    bin_data = bytearray(b[20 + sz + 8:])

    def read_acc(idx):
        acc = j['accessors'][idx]
        bv = j['bufferViews'][acc['bufferView']]
        off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        cnt = acc['count']
        ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[acc['type']]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[acc['componentType']]
        arr = np.frombuffer(bin_data, dtype=dt, count=cnt * ncomp, offset=off).copy()
        return arr.reshape((cnt, ncomp)) if ncomp > 1 else arr

    def append_acc(arr, atype):
        arr = np.ascontiguousarray(arr, dtype=np.float32)
        while len(bin_data) % 4:
            bin_data.append(0)
        off = len(bin_data)
        raw = arr.tobytes()
        bin_data.extend(raw)
        bv_idx = len(j['bufferViews'])
        j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)})
        acc_idx = len(j['accessors'])
        acc = {'bufferView': bv_idx, 'componentType': 5126, 'count': len(arr), 'type': atype}
        if atype == 'SCALAR':
            acc['min'] = [float(arr.min())]
            acc['max'] = [float(arr.max())]
        j['accessors'].append(acc)
        return acc_idx

    nodes = j['nodes']
    run = next(c for c in j['animations'] if c['name'] == 'run')
    legacy = max(j['accessors'][s['input']]['count'] for s in run['samplers']) == 17
    for clip in j['animations']:
        cname = clip['name']
        is_loop = cname in LOOP_CLIPS
        ts0 = read_acc(clip['samplers'][0]['input'])
        dur = float(ts0[-1])
        n_out = max(2, int(round(dur * fps)) + 1)
        t_out = np.linspace(0.0, dur, n_out, dtype=np.float32)
        t_idx = append_acc(t_out, 'SCALAR')

        for ch in clip['channels']:
            nname = nodes[ch['target']['node']].get('name', '')
            path = ch['target']['path']
            samp = clip['samplers'][ch['sampler']]
            ts = read_acc(samp['input']).astype(np.float64)
            vs = read_acc(samp['output']).astype(np.float64)
            if len(ts) < 2:
                continue

            if path == 'rotation':
                for k in range(1, len(vs)):
                    if np.dot(vs[k - 1], vs[k]) < 0:
                        vs[k] = -vs[k]
                vs /= np.maximum(np.linalg.norm(vs, axis=1, keepdims=True), 1e-12)
                rots = Rotation.from_quat(vs)
                # Keep exact piecewise SLERP on planted run stance bones to preserve
                # calibrated ground-contact timing; use C2 RotationSpline everywhere else.
                if cname == 'run' and nname in STANCE_BONES:
                    q_out = Slerp(ts, rots)(np.clip(t_out, ts[0], ts[-1])).as_quat()
                else:
                    q_out = RotationSpline(ts, rots)(np.clip(t_out, ts[0], ts[-1])).as_quat()
                for k in range(1, len(q_out)):
                    if np.dot(q_out[k - 1], q_out[k]) < 0:
                        q_out[k] = -q_out[k]
                if is_loop:
                    q_out[-1] = q_out[0]
                out_idx = append_acc(q_out, 'VEC4')
            elif path == 'translation':
                if legacy and nname.startswith(LIMB_SLIDE) and cname in ACTION_CLIPS:
                    rest = np.array(nodes[ch['target']['node']].get('translation', [0, 0, 0]), np.float64)
                    vs = rest + (vs - rest) * 0.35
                bc = 'clamped'
                if is_loop and np.allclose(vs[0], vs[-1], atol=1e-4):
                    vs[-1] = vs[0]
                    bc = 'periodic'
                v_out = CubicSpline(ts, vs, axis=0, bc_type=bc)(np.clip(t_out, ts[0], ts[-1]))
                if is_loop:
                    v_out[-1] = v_out[0]
                out_idx = append_acc(v_out, 'VEC3')
            elif path == 'scale':
                v_out = CubicSpline(ts, vs, axis=0, bc_type='clamped')(np.clip(t_out, ts[0], ts[-1]))
                out_idx = append_acc(v_out, 'VEC3')
            else:
                n_morph = len(vs) // len(ts)
                vs2 = vs.reshape(len(ts), n_morph)
                v_out = np.clip(
                    np.vstack([np.interp(t_out, ts, vs2[:, m]) for m in range(n_morph)]).T, 0, 1
                ).reshape(-1)
                out_idx = append_acc(v_out, 'SCALAR')

            samp['input'] = t_idx
            samp['output'] = out_idx

    j['buffers'][0]['byteLength'] = len(bin_data)
    write_glb(dst_path, j, bin_data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', default=str(RAW))
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--fps', type=int, default=60)
    ap.add_argument('--no-mirror', action='store_true')
    opt = ap.parse_args()

    out = Path(opt.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    raw = Path(opt.raw)
    info = glb_json(raw)
    run = next(c for c in info['animations'] if c['name'] == 'run')
    keys = max(info['accessors'][s['input']]['count'] for s in run['samplers'])
    with tempfile.TemporaryDirectory(prefix='hero-repack-') as td:
        # Native 60 Hz bakes already contain the sculpted scapular motion.
        if keys - 1 != round(opt.fps * 16 / 30):
            converted = Path(td) / 'resampled.glb'
            resample_raw(raw, converted, opt.fps)
            raw = converted
        pack_hero(raw, out, opt.fps, 5.1)
    if not opt.no_mirror and out.resolve() == OUT.resolve():
        shutil.copyfile(out, MIRROR)
    print(f'Repacked {out} ({out.stat().st_size} B) at {opt.fps} Hz')


if __name__ == '__main__':
    main()
