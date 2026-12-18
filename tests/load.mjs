// Loads the same browser scripts the carta serves (config, data, core, qr) into an isolated VM context.
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'

export const root = new URL('../prototipo/', import.meta.url)
export const read = path => readFileSync(new URL(path, root), 'utf8')

// Wrapped in a function so the scripts' top-level constants stay local to each load.
export function load() {
  const source = ['config.js', 'data.js', 'core.js', 'qr.js'].map(read).join('\n;\n')
  return runInThisContext('(() => {\n' + source + '\n;return { SHOP, products, Core, QR }\n})()', { filename: 'prototipo-scripts.js' })
}

// Fresh copies so each test can mutate products and bags freely.
export function setup() {
  const { SHOP, products, Core, QR } = load()
  const defaults = structuredClone(products)
  const byId = Object.fromEntries(products.map(p => [p.id, p]))
  const defaultsById = Object.fromEntries(defaults.map(p => [p.id, p]))
  return { SHOP, products, defaults, byId, defaultsById, Core, QR }
}

// Minimal localStorage stand-in.
export function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  }
}
