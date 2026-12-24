import * as T from 'three'

type PackedArray = Float32Array | Uint16Array | Uint8Array | Uint32Array
type Template = {
  attributes: Record<string, [number, PackedArray]>
  meta: Record<string, unknown>
  name: string
}
export type Templates = Map<string, Template>
// All arrays use the original float and index bit patterns. Local runs and
// 16-bit backwards references keep the bundle small with no codec dependency.
export function decodeTemplates(raw: ArrayBuffer): Templates {
  const bytes = new Uint8Array(raw),
    view = new DataView(raw)
  const size = view.getUint32(4, true)
  if (view.getUint32(0, true) !== 0x324d544a || size > 4000000 || size < 4)
    throw Error('Invalid scene header')
  const expanded = new Uint8Array(size)
  let o = 0
  for (let i = 8; i < bytes.length;) {
    const token = bytes[i++]
    if (token < 128) {
      const end = i + token + 1
      if (end > bytes.length) throw Error('Incomplete scene')
      expanded.set(bytes.subarray(i, end), o)
      o += end - i
      i = end
    } else {
      const offset = view.getUint16(i, true),
        end = o + token - 124
      i += 2
      if (!offset || offset > o || end > size) throw Error('Invalid scene run')
      for (; o < end; o++) expanded[o] = expanded[o - offset]
    }
  }
  if (o !== size) throw Error('Bad scene length')
  const header = new DataView(expanded.buffer).getUint32(0, true)
  if (header > Math.min(150000, size - 4)) throw Error('Invalid template index')
  const base = (header + 7) & ~3
  let text = ''
  for (let i = 4; i < header + 4; i++) text += String.fromCharCode(expanded[i])
  const types = [Float32Array, Uint16Array, Uint32Array, Uint8Array] as const
  return new Map(
    JSON.parse(text, (_, data) => {
      if (!data || !Array.isArray(data.$)) return data
      const [type, start, n] = data.$
      return new types[type](expanded.buffer, base + start, n)
    }),
  )
}
export function fromTemplate(data: Template, id: string) {
  const geo = new T.BufferGeometry()
  geo.name = data.name
  for (const name in data.attributes) {
    const [size, buffer] = data.attributes[name],
      attr = new T.BufferAttribute(buffer, size)
    if (name === 'index') geo.setIndex(attr)
    else geo.setAttribute(name, attr)
  }
  geo.userData = { ...data.meta, template: id }
  return geo
}
