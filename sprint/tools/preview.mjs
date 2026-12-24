import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const root = new URL('../dist/index.html', import.meta.url)
const port = Number(process.argv[2] || 8188)
if (!Number.isInteger(port) || port > 65535 || port < 0) throw Error('Invalid port')
const server = createServer(async (req, res) => {
  if (req.method !== 'GET' || !['/', '/index.html'].includes(req.url.split('?')[0])) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const data = await readFile(root)
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('npm run build')
  }
})
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/'))
