// Local static server for the beta. Serves only prototipo/ and only on 127.0.0.1.
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'

const root = new URL('../prototipo/', import.meta.url)
const types = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.webp': 'image/webp', '.avif': 'image/avif',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon',
}
// Whitelist built once from the folder: nothing outside prototipo/ can be requested.
const files = new Map()
async function scan(folder) {
  for (const entry of await readdir(new URL(folder, root), { withFileTypes: true })) {
    if (entry.isDirectory()) await scan(folder + entry.name + '/')
    else if (entry.isFile() && Object.hasOwn(types, extname(entry.name).toLowerCase())) files.set('/' + folder + entry.name, new URL(folder + entry.name, root))
  }
}
await scan('')
const port = Number(process.env.PORT || 4174)
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return }
  try {
    const key = decodeURIComponent(new URL(req.url, 'http://127.0.0.1/').pathname)
    const asset = files.get(key === '/' ? '/index.html' : key)
    if (!asset) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Archivo inexistente'); return }
    const bytes = await readFile(asset)
    res.writeHead(200, { 'Content-Type': types[extname(asset.pathname).toLowerCase()], 'Content-Length': bytes.byteLength })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  } catch { res.writeHead(400); res.end('No se pudo servir el archivo') }
})
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Puerto ocupado. Elegí otro con la variable PORT.' : error.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  const home = 'http://127.0.0.1:' + server.address().port + '/'
  console.log('Carta  ' + home + '\nPanel  ' + home + '#panel\nPara detener usá Ctrl+C')
})
