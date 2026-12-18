import { test } from 'node:test'
import assert from 'node:assert/strict'
import jsQR from 'jsqr'
import { setup } from './load.mjs'

// Rasterize the module matrix (with its 4-module quiet zone) and decode it like a phone camera would.
function decode(QR, text, scale = 6) {
  const { size, modules } = QR.encode(text)
  const n = (size + 8) * scale, data = new Uint8ClampedArray(n * n * 4).fill(255)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (modules[y][x])
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + 4) * scale + dy) * n + (x + 4) * scale + dx) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  return jsQR(data, n, n)?.data
}

test('the QR encodes public addresses that a reader can decode', () => {
  const { QR } = setup()
  for (const url of ['https://sol-libera.example/', 'https://www.sol-libera.example/carta?utm_source=qr', 'https://example.com/pastelería-ñandú'])
    assert.equal(decode(QR, url), url)
})

test('the SVG keeps a quiet zone and a readable label', () => {
  const { QR } = setup()
  const svg = QR.svg('https://sol-libera.example/', { color: '#39252E', label: 'Código QR de la carta' })
  assert.match(svg, /^<svg[^>]+viewBox="0 0 (\d+) \1"/)
  assert.match(svg, /aria-label="Código QR de la carta"|<title>Código QR de la carta<\/title>/)
  assert.match(svg, /#39252E/)
})

test('only a real https public address is accepted for printing', () => {
  const { Core } = setup()
  const bad = ['', 'not a url', 'http://sol-libera.example', 'https://localhost:4174', 'https://127.0.0.1:4174', 'https://192.168.0.10', 'https://intranet']
  for (const url of bad) assert.ok(Core.publicUrlProblem(url), url)
  assert.equal(Core.publicUrlProblem('https://sol-libera.example/'), null)
})

test('the printable QR points to the published catalog and orders go to Sol\'s verified WhatsApp', () => {
  const { SHOP, Core, QR } = setup()
  assert.equal(SHOP.publicUrl, 'https://menu-digital-psi-wheat.vercel.app/sol-libera/')
  assert.equal(Core.publicUrlProblem(SHOP.publicUrl), null)
  assert.equal(decode(QR, SHOP.publicUrl), SHOP.publicUrl)
  assert.equal(SHOP.ordering_enabled, true)
  assert.equal(SHOP.whatsapp.verified, true)
  assert.match(SHOP.whatsapp.number, /^549351\d{7}$/)
  assert.match(SHOP.whatsapp.hello, /^¡Hola, Sol!/)
})
