"""Build the skinned emperor cat from the two project .blend files.

    ~/.local/opt/blender-4.5.18-linux-x64/blender -b --factory-startup \
        --python sprint/tools/hero_bake.py

Reads concept/design/mascot.blend (geometry) and CatPilot.blend (CC0 motion)
from temporary copies and writes the two files the game ships
    sprint/assets/models/hero_emperor_cat.glb
        gltfpack + EXT_meshopt_compression, no image, float UVs in plain 0..1
    sprint/assets/textures/tex_hero_emperor_albedo.jpg
        the atlas, glTF convention (load it with flipY = false, sRGB)
plus, in research/redesign/real-assets/3d-models/cats-v31/
    hero_emperor_cat.raw.glb   uncompressed, atlas embedded (for Blender)
    hero_atlas.png             the same atlas, lossless
    hero_emperor_cat.glb, hero_atlas.jpg
        byte copies of the two shipped files, refreshed by a default run only
Helpers: hero_sdf.py, hero_model.py, hero_rig.py, hero_paint.py, hero_anim.py.
Options after "--": --raw PATH --out PATH --atlas PATH.jpg --lossless PATH.png --jpeg N
"""
import argparse
import hashlib
import json
import shutil
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import bpy
import numpy as np

import hero_anim as A
import hero_model as M
import hero_paint as P
import hero_rig as R

home = HERE.parent
SOURCE = home.parent / 'concept/design/mascot.blend'
MOTION = home.parent / 'research/redesign/real-assets/3d-models/cats-v31/CatPilot.blend'
OUTPUT = MOTION.parent
# The game reads these two, see heroModel and heroAtlas in src/world/hero.ts.
MODEL = home / 'assets/models/hero_emperor_cat.glb'
ATLAS = home / 'assets/textures/tex_hero_emperor_albedo.jpg'
MIRROR = {MODEL: OUTPUT / 'hero_emperor_cat.glb', ATLAS: OUTPUT / 'hero_atlas.jpg'}


def options():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', default=str(OUTPUT / 'hero_emperor_cat.raw.glb'))
    ap.add_argument('--out', default=str(MODEL))
    ap.add_argument('--atlas', default=str(ATLAS))
    ap.add_argument('--lossless', default=str(OUTPUT / 'hero_atlas.png'))
    ap.add_argument('--jpeg', type=int, default=86)
    ap.add_argument('--poses', help='write the solved bone positions of every key to this JSON file')
    return ap.parse_args(argv)


T0 = time.time()


def log(*a):
    print('[hero %6.1fs]' % (time.time() - T0), *a, flush=True)


def build_armature():
    data = bpy.data.armatures.new('HeroRig')
    ob = bpy.data.objects.new('HeroRig', data)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bones = {}
    for name, parent, head, tail in R.skeleton():
        b = data.edit_bones.new(name)
        b.head = head.tolist()
        b.tail = tail.tolist()
        b.roll = 0.0
        if parent:
            b.parent = bones[parent]
        b.use_connect = False
        bones[name] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def sharp_edges(part):
    """Edge keys (vertex index pairs) that stay crisp in this part."""
    if part.smooth_angle >= 180:
        return set()
    f = part.verts[part.tris]
    n = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    faces = {}
    for i, t in enumerate(part.tris.tolist()):
        for k in range(3):
            a, b = t[k], t[(k + 1) % 3]
            faces.setdefault((min(a, b), max(a, b)), []).append(i)
    limit = np.cos(np.radians(part.smooth_angle))
    return {e for e, fs in faces.items() if len(fs) == 2 and n[fs[0]] @ n[fs[1]] < limit}


def make_mesh(name, parts, material, rig, morphs=True, drop=None):
    verts, tris, uvs, weights, sharp = [], [], [], [], set()
    shapes = {m: [] for m in (M.MORPHS if morphs else ())}
    offset = 0
    for part in parts:
        M.finish_weights(part)
        where = M.region(part)
        verts.append(R.place(part.verts, part.weights, where))
        tris.append(part.tris + offset)
        uvs.append(part.uv)
        weights.append(part.weights)
        sharp |= {(a + offset, b + offset) for a, b in sharp_edges(part)}
        for m in shapes:
            shapes[m].append(R.place(part.morphed(m), part.weights, where))
        offset += len(part.verts)
    verts = np.concatenate(verts)
    tris = np.concatenate(tris)
    uvs = np.concatenate(uvs)
    weights = R.limit4(np.concatenate(weights))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], tris.tolist())
    me.update()
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', uvs.reshape(-1).astype(np.float32))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if sharp:
        ev = np.empty(len(me.edges) * 2, np.int32)
        me.edges.foreach_get('vertices', ev)
        flags = [(min(a, b), max(a, b)) in sharp for a, b in ev.reshape(-1, 2).tolist()]
        attr = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
        attr.data.foreach_set('value', flags)
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for j, bone in enumerate(R.BONE_NAMES):
        used = np.flatnonzero(weights[:, j] > 0)
        if not len(used):
            continue
        group = ob.vertex_groups.new(name=bone)
        for i in used.tolist():
            group.add([i], float(weights[i, j]), 'REPLACE')
    assert np.all(np.abs(weights.sum(1) - 1) < 1e-5), 'unweighted vertex in ' + name
    targets = {m: np.concatenate(shapes[m]) for m in shapes}
    if drop is not None:
        targets['drop'] = verts + drop
    if targets:
        ob.shape_key_add(name='Basis', from_mix=False)
        for m, coords in targets.items():
            key = ob.shape_key_add(name=m, from_mix=False)
            key.data.foreach_set('co', coords.astype(np.float32).ravel())
            key.value = 0
    ob.parent = rig
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = rig
    return ob, len(tris), len(verts)


def make_material(atlas_path):
    image = bpy.data.images.load(str(atlas_path))
    image.name = 'hero_atlas'
    mat = bpy.data.materials.new('hero')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .62
    bsdf.inputs['Metallic'].default_value = 0.0
    mat.use_backface_culling = True
    return mat


# frame: eyelid weight, one blink late in the idle loop (30 fps, 72 frames)
BLINK = {0: 0, 51: 0, 52: .5, 53: 1, 55: 1, 56: .55, 57: .12, 58: 0, 72: 0}


def key_blink(meshes):
    """A weight track in the idle clip. A runtime that drives the eyelids itself
    simply writes over it."""
    for ob in meshes:
        keys = ob.data.shape_keys
        ad = keys.animation_data_create()
        action = bpy.data.actions.new('blink_' + ob.name)
        ad.action = action
        lid = keys.key_blocks['blink']
        for frame, value in BLINK.items():
            lid.value = value
            lid.keyframe_insert('value', frame=frame)
        lid.value = 0
        slot = ad.action_slot
        ad.action = None
        track = ad.nla_tracks.new()
        track.name = 'idle'
        strip = track.strips.new('idle', 0, action)
        strip.action_slot = slot


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_yup=True, use_selection=False,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
        export_image_format='AUTO', export_skins=True, export_all_influences=False, export_def_bones=False,
        export_morph=True, export_morph_normal=False, export_morph_animation=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
        # Never let the exporter "optimise": it silently drops a channel that holds
        # one value for a whole clip, even when that value is not the rest pose
        # (shoulder slide and arm stretch in cheer). gltfpack prunes what is safe.
        export_optimize_animation_size=False, export_anim_slide_to_zero=True, export_extras=False,
        export_apply=False, export_cameras=False, export_lights=False, export_vertex_color='NONE')


def glb_json(path):
    b = Path(path).read_bytes()
    size = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + size])


def finish_glb(path, atlas_path, extras):
    """Post process the gltfpack output for the game runtime.

    - gltfpack hangs each skinned mesh on an unnamed child of hero_*. Move it
      (with its dequantisation transform) onto the named node, so that
      getObjectByName('hero_high') returns the SkinnedMesh.
    - Mini-game runtimes cannot decode an image inside a GLB. Take the atlas
      out into its own file. UVs are floats in 0..1, so no transform remains."""
    b = Path(path).read_bytes()
    size = struct.unpack_from('<I', b, 12)[0]
    info = json.loads(b[20:20 + size])
    data = bytearray(b[20 + size + 8:])
    nodes = info['nodes']
    moved = {}
    for i, node in enumerate(nodes):
        if not node.get('name', '').startswith('hero_') or len(node.get('children', [])) != 1:
            continue
        index = node['children'][0]
        child = nodes[index]
        if 'mesh' not in child or set(node) != {'name', 'children'}:
            continue
        node.pop('children')
        node.update(child)
        nodes[index] = {}
        moved[index] = i
        info['meshes'][node['mesh']]['name'] = node['name']
    for clip in info.get('animations', []):
        for channel in clip['channels']:
            target = channel['target']
            target['node'] = moved.get(target['node'], target['node'])

    [image] = info.pop('images')
    info.pop('textures')
    info.pop('samplers', None)
    view_index = image['bufferView']
    view = info['bufferViews'][view_index]
    assert view['buffer'] == 0
    start, length = view.get('byteOffset', 0), view['byteLength']
    Path(atlas_path).parent.mkdir(parents=True, exist_ok=True)
    Path(atlas_path).write_bytes(bytes(data[start:start + length]))

    def places():
        for v in info['bufferViews']:
            if v['buffer'] == 0:
                yield v
            packed = v.get('extensions', {}).get('EXT_meshopt_compression')
            if packed and packed['buffer'] == 0:
                yield packed

    later = [p.get('byteOffset', 0) for p in places() if p.get('byteOffset', 0) > start]
    cut = (min(later) if later else len(data)) - start
    for p in places():
        if p.get('byteOffset', 0) > start:
            p['byteOffset'] -= cut
    del data[start:start + cut]
    info['bufferViews'].pop(view_index)
    for accessor in info['accessors']:
        assert accessor.get('bufferView') != view_index
        if accessor.get('bufferView', -1) > view_index:
            accessor['bufferView'] -= 1
    info['buffers'][0]['byteLength'] = len(data)

    [material] = info['materials']
    texture = material['pbrMetallicRoughness'].pop('baseColorTexture')
    assert 'extensions' not in texture and 'KHR_texture_transform' not in info['extensionsUsed']
    material['extras'] = extras

    text = json.dumps(info, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    data += b'\0' * (-len(data) % 4)
    Path(path).write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(text) + len(data), len(text), b'JSON')
                           + text + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data))


def main():
    opt = options()
    digest = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    with tempfile.TemporaryDirectory(prefix='hero-') as tmp:
        tmp = Path(tmp)
        shutil.copyfile(SOURCE, tmp / 'mascot.blend')
        shutil.copyfile(MOTION, tmp / 'CatPilot.blend')
        motion = A.sample_source(tmp / 'CatPilot.blend')
        log('motion sampled')
        src = M.load_source(tmp / 'mascot.blend')
        log('mascot loaded')
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.render.fps = 30
        head = M.Head(src)
        log('head distance field ready')
        (hv, ht), (bv, bt) = M.shells(head)
        log('dense shells', len(ht), len(bt))
        shells = [M.shell_part('head', hv, ht, M.SHELL_TRIS['head']['high']),
                  M.shell_part('body', bv, bt, M.SHELL_TRIS['body']['high'])]
        P.unwrap(shells, [1.12, 1.0])
        lods, frames = {}, None
        for lod in M.LODS:
            if lod == 'high':
                base = shells
            else:
                base = [M.shell_part(p.name, p.verts, p.tris, M.SHELL_TRIS[p.name][lod], p.uv) for p in shells]
            M.head_part_weights(base[0])
            M.body_part_weights(base[1])
            extra, f = M.accessories(src, head, lod)
            frames = frames or f
            lods[lod] = base + extra
            log('parts', lod, sum(len(p.tris) for p in lods[lod]))
        atlas = P.atlas(src, head, shells, lods['high'], tmp / 'hero_atlas.jpg', opt.jpeg)
        lossless = Path(opt.lossless)
        lossless.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(atlas.with_suffix('.png'), lossless)
        log('atlas painted', atlas.stat().st_size, lossless.stat().st_size)

        rig = build_armature()
        material = make_material(atlas)
        stats = {}
        for lod in M.LODS:
            _, t, v = make_mesh('hero_' + lod, lods[lod], material, rig)
            stats['hero_' + lod] = {'triangles': t, 'vertices': v}
        nose = src['Nose'][0]
        shade_parts = M.shades(head, frames, (nose.max(0) + nose.min(0)) / 2)
        # 'drop' lifts the glasses off the face so the game can slide them on
        _, t, v = make_mesh('hero_shades', shade_parts, material, rig, morphs=False, drop=R.v(0, -.22, .5))
        stats['hero_shades'] = {'triangles': t, 'vertices': v}
        log('meshes', stats)
        report = A.build(rig, motion, head)
        key_blink([scene.objects['hero_' + lod] for lod in M.LODS])
        log('clips keyed')
        poses = report.pop('poses')
        if opt.poses:
            Path(opt.poses).write_text(json.dumps(poses, separators=(',', ':')))
        Path(opt.raw).parent.mkdir(parents=True, exist_ok=True)
        export(opt.raw)
        log('raw glb', Path(opt.raw).stat().st_size)
        pack = home / 'node_modules/.bin/gltfpack'
        Path(opt.out).parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([str(pack), '-i', opt.raw, '-o', opt.out, '-cc', '-ce', 'ext', '-kn', '-km',
                        '-af', '30', '-vp', '14', '-vtf', '-vn', '8', '-at', '14', '-ar', '11'], check=True)
        # the name of the texture in the game, so that a trial bake writes the same bytes
        finish_glb(opt.out, opt.atlas, {'atlas': ATLAS.stem, 'runSpeed': report['groundSpeed']})
    if (Path(opt.out).resolve(), Path(opt.atlas).resolve()) == (MODEL, ATLAS):
        for shipped, copy in MIRROR.items():
            shutil.copyfile(shipped, copy)
    info = glb_json(opt.out)
    assert hashlib.sha256(SOURCE.read_bytes()).hexdigest() == digest, 'source mascot changed'
    report.update(meshes=stats, bones=len(R.BONE_NAMES), rawBytes=Path(opt.raw).stat().st_size,
                  bytes=Path(opt.out).stat().st_size, atlasBytes=Path(opt.atlas).stat().st_size,
                  losslessBytes=Path(opt.lossless).stat().st_size,
                  extensions=info.get('extensionsUsed'), clips=[c['name'] for c in info.get('animations', [])],
                  images=len(info.get('images', [])), sourceSHA256=digest)
    log('report ' + json.dumps(report))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)
