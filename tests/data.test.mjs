import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { setup, read, root } from './load.mjs'

const IDS = ['corazon', 'frutos-rojos', 'box-sorpresa', 'cumple-abeja', 'rectangular-floral', 'macarons', 'torta-cerezas', 'bandeja-surtida', 'mini-cumple', 'cupcakes', 'rosa-dorado', 'arcoiris', 'tartas-fruta', 'mini-carita', 'rectangular-lazos', 'paletas-corazon', 'dos-pisos', 'frutillas']
const CATEGORIES = ['Tortas', 'Infantiles', 'Tartas y postres', 'Para regalar', 'Bocados dulces']

test('the catalog has the 18 products with their stable ids', () => {
  const { products } = setup()
  assert.deepEqual(products.map(p => p.id), IDS)
})

test('every product carries a sample price in whole pesos and a short size', () => {
  const { products } = setup()
  for (const p of products) {
    assert.ok(Number.isSafeInteger(p.price) && p.price > 0 && p.price < 1000000, p.id + ' price')
    assert.ok(typeof p.format === 'string' && p.format.length > 0 && p.format.length <= 24, p.id + ' format')
  }
})

test('internal research fields are not shipped to the browser', () => {
  const { products } = setup()
  const allowed = ['id', 'title', 'category', 'format', 'price', 'desc', 'alt', 'order', 'photos']
  for (const p of products) assert.deepEqual(Object.keys(p).filter(k => !allowed.includes(k)), [], p.id)
  const raw = read('data.js')
  for (const word of ['internal_note', 'source', 'references', 'evidence', 'approval']) assert.ok(!raw.includes('"' + word + '"') && !raw.includes(word + ':'), word)
})

test('the five categories come from config and each has products', () => {
  const { SHOP, products } = setup()
  assert.deepEqual(SHOP.categories.map(c => c.name), CATEGORIES)
  for (const c of CATEGORIES) assert.ok(products.some(p => p.category === c), c)
  for (const p of products) assert.ok(CATEGORIES.includes(p.category), p.id)
})

test('the three featured products exist with their eyebrows', () => {
  const { SHOP, byId } = setup()
  assert.deepEqual(SHOP.featured.map(f => [f.id, f.eyebrow]), [['corazon', 'Para tu cumple'], ['bandeja-surtida', 'Para compartir'], ['box-sorpresa', 'Para regalar']])
  for (const f of SHOP.featured) assert.ok(byId[f.id], f.id)
})

test('every photo referenced by the data exists in the served folder', () => {
  const { products } = setup()
  let files = 0
  for (const p of products) {
    assert.ok(p.photos.length >= 1, p.id)
    for (const ph of p.photos) for (const f of new Set([ph.s, ph.l])) { assert.ok(existsSync(new URL(f, root)), f); files++ }
  }
  assert.ok(files >= 18)
  for (const f of ['img/marca/logo.webp', 'img/marca/logo.png', 'img/marca/icono-32.png', 'img/marca/icono-180.png']) assert.ok(existsSync(new URL(f, root)), f)
})

test('every inquiry field used by a category is defined', () => {
  const { SHOP } = setup()
  for (const c of SHOP.categories) for (const k of c.fields) assert.ok(SHOP.fields[k], c.name + ' → ' + k)
  for (const p of setup().products) assert.ok(SHOP.phrases[p.id], 'phrase for ' + p.id)
})
