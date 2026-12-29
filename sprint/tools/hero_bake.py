"""Build the skinned emperor cat from the two project .blend files.

    blender -b --factory-startup --python-use-system-env --python-exit-code 1 \
        --python sprint/tools/hero_bake.py

Pillow must be importable from Blender's Python for the 4:4:4 atlas.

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
Helpers: hero_sdf.py, hero_model.py, hero_rig.py, hero_paint.py, hero_anim.py, hero_pack.py.
Options after "--": --raw PATH --out PATH --atlas PATH.jpg --lossless PATH.png --jpeg N --blend PATH.blend
"""
import argparse
import json
import shutil
import sys
import tempfile
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import bpy
import numpy as np
from mathutils import Matrix, Vector

import hero_anim as A
import hero_model as M
import hero_paint as P
import hero_rig as R
from hero_pack import glb_json, pack_hero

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
    ap.add_argument('--blend', help='editable rig with packed lossless texture, all LODs and NLA clips')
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
    R.check_rig_limits(weights)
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
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nt.nodes.active = tex
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .62
    bsdf.inputs['Metallic'].default_value = 0.0
    mat.use_backface_culling = True
    return mat


# frame: eyelid weight, one blink late in the idle loop (60 fps, 144 frames)
BLINK = {0: 0, 102: 0, 104: .5, 106: 1, 110: 1, 112: .55, 114: .12, 116: 0, 144: 0}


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


def studio_lights(scene):
    """An optional portrait set, created after both glTF exports."""
    studio = bpy.data.collections.new('Studio')
    scene.collection.children.link(studio)
    focus = Vector((0, 0, 1.65))

    def aim(data, position):
        ob = bpy.data.objects.new(data.name, data)
        studio.objects.link(ob)
        ob.location = position
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = (focus - ob.location).to_track_quat('-Z', 'Y')
        return ob

    camera = bpy.data.cameras.new('Portrait')
    camera.type = 'ORTHO'
    camera.ortho_scale = 4.24
    scene.camera = aim(camera, (1.25, -9.5, 3.10))
    scene.render.resolution_x = scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.world = bpy.data.worlds.new('Soft sky')
    scene.world.color = (.44, .51, .66)
    for name, position, energy, size, color in (
        ('Key', (-3.1, -4.4, 6.1), 540, 4.2, (1, .85, .68)),
        ('Fill', (3.6, -3, 4.8), 340, 4.5, (.86, .94, 1)),
        ('Rim', (1.2, 2.4, 5.6), 660, 3, (1, .76, .46)),
    ):
        lamp = bpy.data.lights.new(name, 'AREA')
        lamp.energy, lamp.size, lamp.color = energy, size, color
        lamp.shape = 'DISK'
        aim(lamp, position)
    floor = bpy.data.meshes.new('Ground')
    floor.from_pydata([(-80, -80, 0), (80, -80, 0), (80, 80, 0), (-80, 80, 0)], [], [(0, 1, 2, 3)])
    material = bpy.data.materials.new('Powder blue')
    material.diffuse_color = (.52, .68, .88, 1)
    if material.node_tree:
        material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = material.diffuse_color
    floor.materials.append(material)
    studio.objects.link(bpy.data.objects.new('Ground', floor))
    studio.hide_viewport = True


def save_studio(path, rig, lossless):
    """Open on a single textured hero with the idle track ready to play."""
    scene = bpy.context.scene
    image = bpy.data.images['hero_atlas']
    image.filepath = str(lossless.resolve())
    image.reload()
    image.pack()
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != 'idle'
    # Exporting the last NLA strip can leave turn_cheer's half-turn on
    # channels that are constant in idle. Start the editable file at bind.
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    for name in ('hero_med', 'hero_low', 'hero_shades'):
        mesh = scene.objects[name]
        mesh.hide_set(True)
        mesh.hide_render = True
    hero = scene.objects['hero_high']
    hero.data.shape_keys.key_blocks['smirk_scheming'].value = 1
    bpy.context.view_layer.objects.active = hero
    rig.data.display_type = 'STICK'
    scene.frame_start = 0
    scene.frame_end = max(BLINK) - 1
    studio_lights(scene)
    scene.frame_set(0)
    for area in bpy.data.screens['Layout'].areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.shading.type = 'SOLID'
            space.shading.color_type = 'TEXTURE'
            space.overlay.show_overlays = False
            space.region_3d.view_location = (0, 0, 1.65)
            space.region_3d.view_rotation = scene.camera.rotation_quaternion
            space.region_3d.view_distance = 6.2
    path = Path(path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    log('editable scene', path, path.stat().st_size)


def main():
    opt = options()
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
        scene.render.fps = A.FPS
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
        report = A.build(rig, motion, head, poses=bool(opt.poses))
        key_blink([scene.objects['hero_' + lod] for lod in M.LODS])
        log('clips keyed')
        if opt.poses:
            Path(opt.poses).write_text(json.dumps(report.pop('poses'), separators=(',', ':')))
        Path(opt.raw).parent.mkdir(parents=True, exist_ok=True)
        export(opt.raw)
        log('raw glb', Path(opt.raw).stat().st_size)
        Path(opt.out).parent.mkdir(parents=True, exist_ok=True)
        pack_hero(opt.raw, opt.out, A.FPS, report['groundSpeed'], opt.atlas)
        if opt.blend:
            save_studio(opt.blend, rig, lossless)
    if (Path(opt.out).resolve(), Path(opt.atlas).resolve()) == (MODEL, ATLAS):
        for shipped, copy in MIRROR.items():
            shutil.copyfile(shipped, copy)
    info = glb_json(opt.out)
    assert len(R.BONE_NAMES) == 41, 'unexpected bone count'
    assert len(info.get('images', [])) == 0, 'embedded image must be stripped'
    assert len(info.get('animations', [])) == 10, 'unexpected clip count'
    report.update(meshes=stats, bones=len(R.BONE_NAMES), rawBytes=Path(opt.raw).stat().st_size,
                  bytes=Path(opt.out).stat().st_size, atlasBytes=Path(opt.atlas).stat().st_size,
                  losslessBytes=Path(opt.lossless).stat().st_size,
                  extensions=info.get('extensionsUsed'), clips=[c['name'] for c in info.get('animations', [])],
                  images=len(info.get('images', [])))
    log('report ' + json.dumps(report))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)
