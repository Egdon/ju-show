import type * as T from 'three'

// BufferGeometry.clone in r160 aliases its source userData. Do not confer
// ownership on a local copy just because it inherited an asset's tags.
type Resource = T.BufferGeometry | T.Material | T.Texture
export function shared<TItem extends Resource>(item: TItem) {
  item.userData = { ...item.userData, shared: true, owner: item.uuid }
  return item
}
export function owned(item: Resource) {
  return item.userData.shared === true && (!item.userData.owner || item.userData.owner === item.uuid)
}

// Active actors never share a mutable uniform palette. Idle leases retain the
// actual material (including its linked program) but not the old scene graph.
export class Materials {
  private readonly idle = new Map<string, T.Material[]>()
  private readonly leases = new Map<T.Material, string>()
  private readonly all = new Set<T.Material>()
  private readonly fixed = new Map<string, T.Material>()
  borrow<M extends T.Material>(key: string, make: () => M): M {
    const slot = this.idle.get(key)
    const material = (slot?.pop() as M | undefined) ?? shared(make())
    this.leases.set(material, key)
    this.all.add(material)
    return material
  }
  put(m: T.Material) {
    const key = this.leases.get(m)
    if (key === undefined) return
    this.leases.delete(m)
    const list = this.idle.get(key) ?? []
    list.push(m)
    this.idle.set(key, list)
  }
  immutable<M extends T.Material>(key: string, make: () => M) {
    const cached = this.fixed.get(key) as M | undefined
    if (cached) return cached
    const m = shared(make())
    this.all.add(m)
    this.fixed.set(key, m)
    return m
  }
  dispose() {
    for (const m of this.all) m.dispose()
    this.idle.clear()
    this.fixed.clear()
    this.leases.clear()
    this.all.clear()
  }
}

// Three r160 releases the link on disposal of the last material for a program.
// Keep one representative for a mode-local variant until the context retires.
// No fiddling with reference counts or monkeypatching GL. If the properties
// API changes, the ordinary material disposal path remains safe.
export class ProgramLibrary {
  private readonly resident = new Set<T.Material>()
  private readonly retained = new Set<object>()
  collect(gl: T.WebGLRenderer, scene: T.Scene) {
    scene.traverse((o) => {
      const materials = (o as T.Mesh).material
      if (!materials) return
      for (const m of Array.isArray(materials) ? materials : [materials]) {
        if (owned(m) || this.resident.size >= 128) continue
        const programs = gl.properties.get(m)?.programs as Map<string, object> | undefined
        if (!programs?.size) continue
        for (const entry of programs.values()) {
          if (this.retained.has(entry)) continue
          this.retained.add(entry)
          this.resident.add(shared(m))
        }
      }
    })
  }
  clear() {
    for (const m of this.resident) m.dispose()
    this.resident.clear()
    this.retained.clear()
  }
}
