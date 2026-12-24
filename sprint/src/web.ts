import { mount } from './host'
import { all } from './core/all'
import {embeddedAssets} from './world/embedded'
const instance = mount({
  canvas: document.getElementById('play')!,
  target: 'web',
  assets: embeddedAssets(),
  packs: all,
})
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) instance.dispose()
})
