import { mount } from './host'
import { all } from './core/all'
declare const CONTENT: Record<string, string>
const instance = mount({
  canvas: document.getElementById('play')!,
  target: 'web',
  assets: CONTENT,
  packs: all,
})
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) instance.dispose()
})
