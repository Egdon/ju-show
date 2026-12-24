// Build-only adapter for the supplied Draco red panda. No runtime WASM.
const fs = require('node:fs')
const [src, dst, decoder] = process.argv.slice(2)
require(decoder)().then((D) => {
  const b = fs.readFileSync(src),
    size = b.readUInt32LE(12)
  const g = JSON.parse(b.subarray(20, 20 + size)),
    bin = b.subarray(size + 28)
  let length = bin.length
  const chunks = [bin]
  const formats = {
    5121: [Uint8Array, D.DT_UINT8],
    5123: [Uint16Array, D.DT_UINT16],
    5125: [Uint32Array, D.DT_UINT32],
    5126: [Float32Array, D.DT_FLOAT32],
  }
  function save(acc, data) {
    acc.bufferView = g.bufferViews.length
    g.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.byteLength })
    chunks.push(
      Buffer.from(data.buffer, data.byteOffset, data.byteLength),
      Buffer.alloc(-data.byteLength & 3),
    )
    length += (data.byteLength + 3) & ~3
  }
  for (const m of g.meshes)
    for (const p of m.primitives) {
      const ext = p.extensions?.KHR_draco_mesh_compression
      if (!ext) continue
      const view = g.bufferViews[ext.bufferView],
        off = view.byteOffset || 0
      const arr = new Int8Array(bin.buffer, bin.byteOffset + off, view.byteLength)
      const decoder = new D.Decoder(),
        mesh = new D.Mesh()
      const result = decoder.DecodeArrayToMesh(arr, arr.byteLength, mesh)
      if (!result.ok()) throw Error(result.error_msg())
      for (const [name, id] of Object.entries(ext.attributes)) {
        const acc = g.accessors[p.attributes[name]]
        const attr = decoder.GetAttributeByUniqueId(mesh, id)
        const [Ctor, type] = formats[acc.componentType],
          count = mesh.num_points() * attr.num_components(),
          bytes = count * Ctor.BYTES_PER_ELEMENT
        const ptr = D._malloc(bytes)
        decoder.GetAttributeDataArrayForAllPoints(mesh, attr, type, bytes, ptr)
        save(acc, new Ctor(D.HEAPF32.buffer, ptr, count).slice())
        D._free(ptr)
      }
      const a = g.accessors[p.indices],
        ptr = D._malloc(a.count * 4)
      decoder.GetTrianglesUInt32Array(mesh, a.count * 4, ptr)
      save(a, new formats[a.componentType][0](new Uint32Array(D.HEAPF32.buffer, ptr, a.count)))
      D._free(ptr)
      D.destroy(mesh)
      D.destroy(decoder)
      delete p.extensions.KHR_draco_mesh_compression
    }
  delete g.extensionsRequired
  delete g.extensionsUsed
  g.buffers[0].byteLength = length
  const json = Buffer.from(JSON.stringify(g)),
    pad = Buffer.alloc(-json.length & 3, 32)
  const header = Buffer.from(b.subarray(0, 20)),
    tail = Buffer.from(b.subarray(20 + size, 28 + size))
  header.writeUInt32LE(28 + length + json.length + pad.length, 8)
  header.writeUInt32LE(json.length + pad.length, 12)
  tail.writeUInt32LE(length, 0)
  fs.writeFileSync(dst, Buffer.concat([header, json, pad, tail, ...chunks]))
})
