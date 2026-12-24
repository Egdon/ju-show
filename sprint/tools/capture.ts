import { AssetBank } from '../src/world/assets'
import { embeddedAssets } from '../src/world/embedded'
export const bank = new AssetBank(embeddedAssets(), undefined)
export const canvas = document.querySelector('#output') as HTMLCanvasElement
export const c = canvas.getContext('2d', { alpha: false })!
export const output = document.querySelector('output')!
export function button(name: string, action: () => Promise<void>) {
  const el = document.createElement('button')
  el.innerText = name
  el.onclick = async () => {
    const btns = document.querySelectorAll('button')
    btns.forEach((b) => (b.disabled = true))
    try {
      await action()
      output.innerText += ' · 完成'
    } catch (e) {
      output.innerText = String(e) + ' ' + (e as Error).stack
      console.error(e)
    }
    btns.forEach((b) => (b.disabled = false))
  }
  document.querySelector('nav')!.appendChild(el)
}
export const send = async (name: string, data: BodyInit) => {
  const r = await fetch('/' + name, { method: 'POST', body: data })
  if (!r.ok) throw Error('save ' + name)
}
export function jpeg(surface: HTMLCanvasElement = canvas, q = 0.93) {
  const str = atob(surface.toDataURL('image/jpeg', q).split(',')[1])
  const bytes = new Uint8Array(str.length)
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i)
  return bytes.buffer
}
