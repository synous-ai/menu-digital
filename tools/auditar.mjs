// Static checks for the served carta: script syntax, files referenced by the page,
// icons, leftovers from the catalog this project was adapted from, and beta safety flags.
// Usage: npm run lint
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { Script } from 'node:vm'
import { load } from '../tests/load.mjs'

const root = new URL('../prototipo/', import.meta.url)
const problems = []
const fail = msg => problems.push(msg)

function walk(dir, base = '') {
  return readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(dir + e.name + '/', base + e.name + '/') : [base + e.name])
}
const files = walk('./')
const text = f => readFileSync(new URL(f, root), 'utf8')

// 1. Every served script parses.
for (const f of files.filter(f => f.endsWith('.js'))) {
  try { new Script(text(f), { filename: f }) } catch (e) { fail(`${f}: ${e.message}`) }
}

// 2. Only expected file types are served (no prompts, kits, notes, data dumps or secrets).
const allowed = /\.(html|css|js|webp|png|woff|txt)$/
for (const f of files) if (!allowed.test(f)) fail(`unexpected served file: ${f}`)
for (const f of files) if (/prompt|insumo|kit|\.env/i.test(f)) fail(`file must not be served: ${f}`)

// 3. Files referenced by index.html and by the data exist.
const html = text('index.html')
for (const [, ref] of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) if (!existsSync(new URL(ref, root))) fail(`index.html references a missing file: ${ref}`)
const { SHOP, products } = load()
for (const p of products) for (const ph of p.photos) for (const f of [ph.s, ph.l]) if (!existsSync(new URL(f, root))) fail(`${p.id}: missing photo ${f}`)
if (!existsSync(new URL(SHOP.logo, root))) fail(`missing logo ${SHOP.logo}`)

// 4. Icons: every icon name used exists, and the set carries no unused glyphs.
const strokes = new Function(text('icons.js') + ';return strokes')()
const code = ['app.js', 'panel.js', 'config.js', 'index.html'].map(text).join('\n')
const used = Object.keys(strokes).filter(k => new RegExp(`['"\`]${k}['"\`]`).test(code))
for (const k of Object.keys(strokes)) if (!used.includes(k)) fail(`unused icon: ${k}`)
for (const [, k] of code.matchAll(/icon\('([A-Za-z0-9]+)'\)/g)) if (!strokes[k]) fail(`unknown icon: ${k}`)
for (const c of SHOP.categories) if (!strokes[c.icon]) fail(`unknown category icon: ${c.icon}`)
for (const [k] of SHOP.ticker) if (!strokes[k]) fail(`unknown ticker icon: ${k}`)

// 5. Leftovers from the previous business (written with character classes so this file does not match itself).
const leftovers = [/e[t]iop/i, /p[i]namar/i, /a[r]gos 1780/i, /225[4]551534/, /e[t]io:v1/, /wa\.[l]ink/i, /p[e]dix/i, /descuent[o]/i, /\b1[0] ?%/, /retiro en el loca[l]/i, /gta[g]\(|google-analytic[s]|f[b]q\(/i]
for (const f of files.filter(f => /\.(html|css|js|txt)$/.test(f) && !f.startsWith('type/')))
  for (const re of leftovers) if (re.test(text(f))) fail(`${f}: leftover matching ${re}`)
for (const f of ['../package.json', '../README.md']) if (existsSync(new URL(f, root)))
  for (const re of leftovers) if (re.test(text(f))) fail(`${f.slice(3)}: leftover matching ${re}`)
// Deploy config: Vercel serves prototipo/ as is, with no install or build step.
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', root), 'utf8'))
if (vercel.outputDirectory !== 'prototipo' || vercel.buildCommand !== '' || vercel.installCommand !== '') fail('vercel.json must serve prototipo/ without install or build')
for (const re of leftovers) if (re.test(JSON.stringify(vercel))) fail('vercel.json: leftover matching ' + re)

// 6. Prices and sizes: whole pesos (or null = a consultar); every product shows a size.
for (const p of products) {
  if (p.price != null && !(Number.isSafeInteger(p.price) && p.price > 0)) fail(`${p.id}: price must be whole pesos or null`)
  if (!p.format) fail(`${p.id}: missing size (format)`)
}

// 7. Beta safety: the QR only uses a public https address; WhatsApp only opens with a verified number.
if (SHOP.publicUrl !== '' && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(SHOP.publicUrl)) fail('config.js: publicUrl must be empty or a public https address ending in /')
if (typeof SHOP.ordering_enabled !== 'boolean') fail('config.js: ordering_enabled must be true or false')
if (SHOP.ordering_enabled && !(SHOP.whatsapp.verified === true && /^549\d{10}$/.test(SHOP.whatsapp.number || ''))) fail('config.js: ordering needs a verified Argentine mobile number (549 + 10 digits)')

const size = files.reduce((n, f) => n + statSync(new URL(f, root)).size, 0)
if (problems.length) {
  console.error(`✗ ${problems.length} problem(s):\n- ` + problems.join('\n- '))
  process.exit(1)
}
console.log(`✓ ${files.length} served files (${(size / 1048576).toFixed(1)} MB), ${products.length} products, ${used.length} icons: no problems found.`)
