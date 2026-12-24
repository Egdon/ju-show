import type { Catalog } from './assets'

// A self-contained page also needs a small executable script. Keep the
// base64 payloads out of its source and bytecode. Each inert element holds
// a single URL. No file fetch, second JSON copy or decoding of closed modes.
export function embeddedAssets(): Catalog {
  const data: Catalog = Object.create(null)
  for (const node of document.querySelectorAll<HTMLScriptElement>('script[data-asset]')) {
    const id = node.dataset.asset!
    if (!id || id in data) throw Error('Invalid bundled resource')
    data[id] = node.text
    node.remove()
  }
  return data
}
