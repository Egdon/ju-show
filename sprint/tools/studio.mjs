import { build } from 'esbuild'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { browserAssets, embedAssets } from './catalog.mjs'
const tool = process.argv[2] || 'showcase'
if (!['showcase', 'reel', 'gallery', 'compare', 'hero-shots'].includes(tool)) throw Error(tool)
const out = await mkdtemp(join(tmpdir(), 'ju-' + tool + '-'))
async function compile() {
  const bundle = await build({
    entryPoints: ['tools/' + tool + '.ts'],
    bundle: true,
    charset: 'utf8',
    target: 'es2019',
    minify: true,
    write: false,
    format: 'iife',
  })
  const js = bundle.outputFiles[0].text
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>闪开！朕来通关 · 画面验收</title><style>body{background:#201333;color:ivory;text-align:center;font:17px sans-serif}button{margin:7px;padding:11px 19px;background:#ffda37;color:#26052c;border:0;border-radius:18px;font:bold 18px sans-serif}canvas{max-width:92vw;max-height:77vh;margin:auto;display:block}output{display:block;white-space:pre-wrap;margin:.6em}</style><nav></nav><output>准备中</output><canvas id="output"></canvas>' +
    embedAssets(await browserAssets(false)) +
    '<script>' +
    js.replace(/<\/script/gi, '<\\/script') +
    '</script></html>'
  )
}
const server = createServer(async (req, res) => {
  const origin = 'http://127.0.0.1:' + server.address().port
  if (req.headers.host !== new URL(origin).host) {
    res.writeHead(404)
    return res.end()
  }
  if (req.method === 'GET' && tool === 'reel' && /^\/audio\/[a-z0-9_]{1,52}\.mp3$/.test(req.url)) {
    const id = req.url.slice(7)
    try {
      const data = await readFile(join('assets', id.startsWith('bgm_') ? 'bgm' : 'sfx', id))
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' })
      return res.end(data)
    } catch {
      res.writeHead(404)
      return res.end()
    }
  }
  if (req.method === 'GET' && ['/', '/play'].includes(req.url.split('?')[0])) {
    res.writeHead(200, {
      'Content-Type': 'text/html;charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'self' data:; frame-ancestors 'none'",
    })
    try {
      return res.end(req.url.split('?')[0] === '/' ? await compile() : await readFile('dist/index.html'))
    } catch (e) {
      return res.end(String(e))
    }
  }
  if (
    req.method !== 'POST' ||
    req.headers.origin !== origin ||
    !/^\/(?:[a-z0-9-]{1,48}\.jpg|[a-z0-9-]{1,48}\.json|mix-[a-z0-9-]{1,24}\.f32)$/.test(req.url)
  ) {
    res.writeHead(404)
    return res.end()
  }
  const chunks = []
  let size = 0
  req.on('data', (buf) => {
    size += buf.length
    if (size > (req.url.endsWith('.f32') ? 48000000 : 2800000)) req.destroy()
    else chunks.push(buf)
  })
  req.on('end', async () => {
    try {
      const body = Buffer.concat(chunks)
      if (req.url.endsWith('.jpg')) {
        if (body[0] !== 255 || body[1] !== 216) throw Error('Invalid image')
      } else if (req.url.endsWith('.f32')) {
        if (!body.length || body.length % 8) throw Error('Stereo PCM expected')
      } else JSON.parse(body.toString())
      await writeFile(join(out, req.url.slice(1)), body)
      res.end('ok')
    } catch (err) {
      res.writeHead(400)
      res.end(String(err))
    }
  })
})
server.listen(0, '127.0.0.1', () => console.log(out + '\nhttp://127.0.0.1:' + server.address().port + '/'))
