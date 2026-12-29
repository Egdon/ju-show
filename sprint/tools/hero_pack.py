"""Shared meshopt packaging for Blender bakes and standalone repacks."""
import json
import struct
import subprocess
import tempfile
from pathlib import Path

CLI = Path(__file__).resolve().parent.parent / 'node_modules/gltfpack/cli.js'
UPPER = ('spine', 'chest', 'neck', 'head', 'jaw', 'ear_', 'crown', 'shoulder_',
         'upper_arm_', 'forearm_', 'hand_', 'medal')
REST = {'translation': (0, 0, 0), 'rotation': (0, 0, 0, 1), 'scale': (1, 1, 1)}


def game_channels(info, data):
    """Keep the full authoring rig in the raw file. The game's additive layers
    use only these bones (see prepareHero); the base clips still drive the legs.
    """
    def moves(node, path, sampler, additive):
        # All Blender animation outputs are dense local-space floats. Compare
        # additive tracks with frame zero, base tracks with the node's bind pose:
        # a constant non-rest reach on a running arm must survive compression.
        acc = info['accessors'][sampler['output']]
        view = info['bufferViews'][acc['bufferView']]
        row = struct.Struct('<4f' if path == 'rotation' else '<3f')
        start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        stride = view.get('byteStride', row.size)
        ref = row.unpack_from(data, start) if additive else node.get(path, REST[path])
        for i in range(acc['count']):
            values = row.unpack_from(data, start + i * stride)
            if any(abs(x - y) > 1.e-5 for x, y in zip(values, ref)):
                return True
        return False

    for clip in info['animations']:
        name = clip['name']
        if name in ('lean_left', 'lean_right'):
            allowed = UPPER + ('tail_', 'cape_')
        elif name in ('fire', 'hit', 'evolve'):
            allowed = UPPER + (('root',) if name == 'evolve' else ())
        else:
            allowed = None
        old = clip['samplers']
        channels, samplers = [], []
        for channel in clip['channels']:
            target = channel['target']
            node = info['nodes'][target['node']]
            if allowed and not node.get('name', '').startswith(allowed):
                continue
            sampler = old[channel['sampler']]
            # In the player the face and blink are driven by express().
            if target['path'] == 'weights' or not moves(node, target['path'], sampler, bool(allowed)):
                continue
            samplers.append(sampler)
            channel['sampler'] = len(samplers) - 1
            channels.append(channel)
        clip.update(channels=channels, samplers=samplers)


def write_glb(path, info, data):
    text = json.dumps(info, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    data += b'\0' * (-len(data) % 4)
    Path(path).write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(text) + len(data), len(text), b'JSON')
                           + text + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data))


def pack_hero(raw, out, fps, speed, atlas_path=None):
    raw = Path(raw).read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    info = json.loads(raw[20:20 + size])
    data = raw[28 + size:]
    game_channels(info, data)
    with tempfile.TemporaryDirectory(prefix='hero-pack-') as directory:
        source = Path(directory) / 'game.glb'
        write_glb(source, info, data)
        # The npm bin shim is a shell script on Linux and a .cmd on Windows.
        subprocess.run(['node', str(CLI), '-i', str(source), '-o', str(out), '-cc', '-ce', 'ext', '-kn', '-km',
                        '-af', str(fps), '-vp', '14', '-vtf', '-vn', '8', '-at', '14', '-ar', '11'], check=True)
    finish_glb(out, atlas_path, {'atlas': 'tex_hero_emperor_albedo', 'runSpeed': speed})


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
    if atlas_path is not None:
        Path(atlas_path).parent.mkdir(parents=True, exist_ok=True)
        Path(atlas_path).write_bytes(data[start:start + length])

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

    write_glb(path, info, data)
