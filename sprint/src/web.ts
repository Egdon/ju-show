import { mount } from './host'
import { all } from './core/all'
import { DisplayRefresh } from './core/quality'
import { embeddedAssets } from './world/embedded'
const instance = mount({
  canvas: document.getElementById('play')!,
  target: 'web',
  assets: embeddedAssets(),
  packs: all,
  refresh: new DisplayRefresh(),
})
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) instance.dispose()
})
