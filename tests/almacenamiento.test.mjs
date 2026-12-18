import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, memoryStorage } from './load.mjs'

test('every key lives under the sol-libera:beta1 namespace', () => {
  const { Core, SHOP } = setup()
  assert.equal(SHOP.ns, 'sol-libera:beta1')
  const backend = memoryStorage()
  const store = Core.storage(SHOP.ns, backend)
  store.save('bag', [{ id: 'corazon', qty: 1, f: {} }])
  store.save('likes', ['macarons'])
  store.save('menu', {})
  assert.deepEqual([...backend.map.keys()], ['sol-libera:beta1:bag', 'sol-libera:beta1:likes', 'sol-libera:beta1:menu'])
})

test('data left by another catalog in the same browser is ignored', () => {
  const { Core, SHOP } = setup()
  const backend = memoryStorage({ 'otra-carta:v1:bag': '[{"n":3,"qty":2}]', 'otra-carta:v1:likes': '[1,2]', 'otra-carta:v1:menu': '{"3":{"price":9999}}' })
  const store = Core.storage(SHOP.ns, backend)
  assert.deepEqual(store.read('bag', []), [])
  assert.deepEqual(store.read('likes', []), [])
  assert.deepEqual(store.read('menu', {}), {})
})

test('broken or unavailable storage falls back safely', () => {
  const { Core } = setup()
  const broken = { getItem: () => '{nope', setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('x') } }
  const store = Core.storage('sol-libera:beta1', broken)
  assert.deepEqual(store.read('bag', []), [])
  assert.equal(store.save('bag', []), false)
  store.drop('bag')
  const memory = Core.storage('sol-libera:beta1', null)
  assert.equal(memory.save('likes', ['corazon']), true)
  assert.deepEqual(memory.read('likes', []), ['corazon'])
})

test('panel edits apply over the original data and can be restored', () => {
  const { Core, products, defaults, byId } = setup()
  const photo = 'data:image/png;base64,iVBORw0KGgo='
  Core.applyEdits(products, defaults, {
    corazon: { title: '  Corazón grande ', price: 25000, desc: 'Nueva', hidden: false, img: photo, featured: false },
    macarons: { hidden: true, price: -5 },
    cupcakes: { price: 12.5, img: 'javascript:alert(1)', title: '   ' },
    frutillas: { price: null },
  })
  assert.equal(byId.corazon.title, 'Corazón grande')
  assert.equal(byId.corazon.price, 25000)
  assert.equal(byId.corazon.photos[0].s, photo)
  assert.equal(byId.corazon.featured, false)
  assert.equal(byId.macarons.hidden, true)
  const base = id => defaults.find(d => d.id === id).price
  assert.equal(byId.macarons.price, base('macarons'), 'invalid price keeps the original')
  assert.equal(byId.cupcakes.price, base('cupcakes'), 'non-integer price keeps the original')
  assert.equal(byId.frutillas.price, null, 'a price can be cleared to «a consultar»')
  assert.equal(byId.cupcakes.title, 'Cupcakes con moños')
  assert.notEqual(byId.cupcakes.photos[0].s, 'javascript:alert(1)')
  Core.applyEdits(products, defaults, {})
  assert.deepEqual(products, defaults.map(d => ({ ...d, hidden: false })))
})

test('restored cart lines keep only plain answers', () => {
  const { Core, byId } = setup()
  const bag = Core.sanitizeBag([
    { id: 'corazon', qty: 1, f: { personas: 12, tema: 'rosa', frase: ['x'], raro: { a: 1 }, malo: NaN } },
    { id: 'corazon', qty: 1, f: ['no'] },
    { id: 'no-existe', qty: 1, f: {} },
  ], byId)
  assert.equal(bag.length, 1)
  assert.deepEqual(bag[0].f, { personas: 12, tema: 'rosa' })
})
