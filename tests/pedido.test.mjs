import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './load.mjs'

const TODAY = '2027-01-20'
// Inquiry mode: the same catalog without prices, as a shop starts before loading them.
const inquiry = () => { const ctx = setup(); for (const p of ctx.products) p.price = null; return ctx }
const msg = (ctx, bag, pick = {}) => ctx.Core.message({ bag, byId: ctx.byId, defaultsById: ctx.defaultsById, pick: { date: '2027-02-08', time: '', express: false, note: '', ...pick }, shop: ctx.SHOP, today: TODAY })

test('single inquiry reproduces the reference message word for word', () => {
  const ctx = inquiry()
  const { values } = ctx.Core.cleanFields(ctx.SHOP, 'Tortas', { personas: '12', tema: 'rosa y blanco', frase: 'Feliz cumple, Cami' })
  assert.equal(msg(ctx, [{ id: 'corazon', qty: 1, f: values }]),
    '¡Hola, Sol! Quería consultar por una torta Corazón vintage para el 8 de febrero. Somos 12 personas. Me gustaría en rosa y blanco, con la frase «Feliz cumple, Cami». ¿Tenés disponibilidad para esa fecha? ¿Me pasarías el presupuesto?')
})

test('with sample prices the message carries each price and the estimated total', () => {
  const ctx = setup()
  const { values } = ctx.Core.cleanFields(ctx.SHOP, 'Tortas', { personas: '12', tema: 'rosa y blanco', frase: 'Feliz cumple, Cami' })
  assert.equal(msg(ctx, [{ id: 'corazon', qty: 1, f: values }]),
    '¡Hola, Sol! Quería consultar por una torta Corazón vintage para el 8 de febrero. Somos 12 personas. Me gustaría en rosa y blanco, con la frase «Feliz cumple, Cami». Total estimado: $48.000. ¿Tenés disponibilidad para esa fecha? ¿Me confirmás el total?')
  const two = msg(ctx, [{ id: 'corazon', qty: 1, f: {} }, { id: 'macarons', qty: 2, f: {} }])
  assert.match(two, /• Una torta Corazón vintage: \$48\.000\./)
  assert.match(two, /• 2 × Macarons \(Caja x 12\): \$30\.000\./)
  assert.match(two, /Total estimado: \$78\.000\./)
})

test('an inquiry-only cart never shows $0 or a total', () => {
  const ctx = inquiry()
  const bag = [{ id: 'corazon', qty: 2, f: {} }, { id: 'macarons', qty: 1, f: { colores: 'pastel' } }]
  const totals = ctx.Core.compute(bag, ctx.byId)
  assert.deepEqual({ sum: totals.sum, ask: totals.ask, lines: totals.lines }, { sum: 0, ask: 3, lines: 2 })
  const text = msg(ctx, bag)
  assert.doesNotMatch(text, /\$\s?0\b|Total|Parcial/)
  assert.match(text, /• 2 × Corazón vintage \(18 cm · 12 porciones\)\./)
  assert.match(text, /• Una caja de 12 macarons\. Colores o sabores: pastel\./)
  assert.match(text, /¿Me pasarías el presupuesto\?$/)
})

test('a mixed cart shows the partial amount and how many products need a quote (test price only)', () => {
  const ctx = inquiry()
  ctx.byId.corazon.price = 25000 // price set only inside this test
  const bag = [{ id: 'corazon', qty: 1, f: {} }, { id: 'box-sorpresa', qty: 1, f: { ocasion: 'cumple' } }]
  const text = msg(ctx, bag)
  assert.match(text, /• Una torta Corazón vintage: \$25\.000\./)
  assert.match(text, /Parcial con precio: \$25\.000\. Falta cotizar 1 producto\./)
  assert.doesNotMatch(text, /Total estimado/)
  ctx.byId['box-sorpresa'].price = 18000
  const full = msg(ctx, bag)
  assert.match(full, /Total estimado: \$43\.000\./)
  assert.match(full, /¿Me confirmás el total\?$/)
})

test('no automatic discount is applied anywhere', () => {
  const ctx = setup()
  ctx.byId.corazon.price = 10000
  const bag = [{ id: 'corazon', qty: 3, f: {} }]
  assert.equal(ctx.Core.compute(bag, ctx.byId).sum, 30000)
  assert.doesNotMatch(msg(ctx, bag), /descuento|efectivo|10\s?%/i)
})

test('two identical cakes with different phrases stay as separate lines; equal answers merge', () => {
  const ctx = inquiry()
  const bag = []
  assert.deepEqual(ctx.Core.addLine(bag, { id: 'corazon', qty: 1, f: { frase: 'Feliz cumple, Cami' } }), { ok: true, merged: false })
  assert.deepEqual(ctx.Core.addLine(bag, { id: 'corazon', qty: 1, f: { frase: 'Feliz cumple, Juli' } }), { ok: true, merged: false })
  assert.deepEqual(ctx.Core.addLine(bag, { id: 'corazon', qty: 2, f: { frase: 'Feliz cumple, Cami' } }), { ok: true, merged: true })
  assert.deepEqual(bag.map(l => [l.f.frase, l.qty]), [['Feliz cumple, Cami', 3], ['Feliz cumple, Juli', 1]])
  const text = msg(ctx, bag)
  assert.match(text, /• 3 × Corazón vintage \(18 cm · 12 porciones\)\. Con la frase «Feliz cumple, Cami»\./)
  assert.match(text, /• Una torta Corazón vintage\. Con la frase «Feliz cumple, Juli»\./)
})

test('quantities are capped at 99 per line', () => {
  const ctx = setup()
  const bag = [{ id: 'corazon', qty: 98, f: {} }]
  assert.equal(ctx.Core.addLine(bag, { id: 'corazon', qty: 2, f: {} }).ok, false)
  assert.equal(bag[0].qty, 98)
  assert.equal(ctx.Core.sanitizeBag([{ id: 'corazon', qty: 100, f: {} }, { id: 'nope', qty: 1, f: {} }, { id: 'macarons', qty: 1, f: {} }], ctx.byId).length, 1)
})

test('inquiry fields are validated per category without inventing minimums', () => {
  const { Core, SHOP } = setup()
  assert.deepEqual(Core.cleanFields(SHOP, 'Bocados dulces', { colores: '  rosa   y menta ', unidades: '12' }).values, { colores: 'rosa y menta' })
  assert.deepEqual(Core.cleanFields(SHOP, 'Tortas', { personas: ' 12 ' }).values, { personas: 12 })
  assert.equal(Core.cleanFields(SHOP, 'Tortas', { personas: '1' }).values.personas, 1)
  assert.equal(Core.cleanFields(SHOP, 'Tortas', { personas: '0' }).field, 'personas')
  assert.equal(Core.cleanFields(SHOP, 'Tortas', { personas: '2.5' }).field, 'personas')
  assert.equal(Core.cleanFields(SHOP, 'Para regalar', { ocasion: 'halloween' }).field, 'ocasion')
  assert.deepEqual(Core.cleanFields(SHOP, 'Tortas', { frase: '', otro: 'x' }).values, {})
})

test('gift details become sentences of the message', () => {
  const ctx = inquiry()
  const text = msg(ctx, [{ id: 'box-sorpresa', qty: 1, f: { ocasion: 'cumple', dedicatoria: 'Feliz día, ma' } }])
  assert.equal(text, '¡Hola, Sol! Quería consultar por un box sorpresa para el 8 de febrero. Es para un cumpleaños. Con la dedicatoria «Feliz día, ma». ¿Tenés disponibilidad para esa fecha? ¿Me pasarías el presupuesto?')
})

test('date checks: missing, past, past time today, valid', () => {
  const { Core } = setup()
  const now = [TODAY, '15:30']
  assert.equal(Core.checkPick({ date: '' }, now).field, 'date')
  assert.match(Core.checkPick({ date: '2027-01-19' }, now).text, /ya pasó/)
  assert.equal(Core.checkPick({ date: TODAY, time: '15:00' }, now).field, 'time')
  assert.equal(Core.checkPick({ date: TODAY, time: '16:00' }, now), null)
  assert.equal(Core.checkPick({ date: '2027-01-21', time: '09:00' }, now), null)
})

test('today is asked as express, without promising it', () => {
  const ctx = setup()
  const text = msg(ctx, [{ id: 'macarons', qty: 1, f: {} }], { date: TODAY })
  assert.match(text, /para hoy\. Es para hoy: ¿se puede como pedido express\?/)
  const soon = msg(ctx, [{ id: 'macarons', qty: 1, f: {} }], { express: true, time: '18:00', note: 'Sin TACC si se puede' })
  assert.match(soon, /para el 8 de febrero a las 18:00\. Lo necesito pronto: ¿se puede como pedido express\? Aclaración: Sin TACC si se puede\./)
})

test('dates in another year say the year; the shop clock uses Córdoba time', () => {
  const { Core, SHOP } = setup()
  assert.equal(Core.dateText('2028-03-01', TODAY, SHOP), 'el 1 de marzo de 2028')
  assert.deepEqual(Core.nowIn(SHOP.timezone, new Date('2027-01-21T02:30:00Z')), ['2027-01-20', '23:30'])
})

test('paused products leave the message and the totals', () => {
  const ctx = setup()
  ctx.byId.corazon.hidden = true
  const bag = [{ id: 'corazon', qty: 1, f: {} }, { id: 'macarons', qty: 1, f: {} }]
  assert.deepEqual(ctx.Core.compute(bag, ctx.byId), { sum: 15000, n: 1, ask: 0, paused: 1, lines: 1 })
  assert.doesNotMatch(msg(ctx, bag), /Corazón/)
})

test('a renamed product is quoted by its new name', () => {
  const ctx = setup()
  ctx.byId.corazon.title = 'Corazón grande'
  assert.match(msg(ctx, [{ id: 'corazon', qty: 1, f: {} }]), /consultar por «Corazón grande» para/)
})

test('a phrase without a theme joins the previous sentence instead of standing alone', () => {
  const ctx = setup()
  const { values } = ctx.Core.cleanFields(ctx.SHOP, 'Tortas', { personas: '12', frase: 'Feliz cumple' })
  const text = msg(ctx, [{ id: 'corazon', qty: 1, f: values }])
  assert.match(text, /Somos 12 personas, con la frase «Feliz cumple»\./)
  assert.doesNotMatch(text, /\. Con la frase/)
  assert.equal(ctx.Core.sentences(['con la frase «Hola»']), 'Con la frase «Hola».')
  assert.equal(ctx.Core.sentences(['¿Se puede?', 'con la frase «Hola»']), '¿Se puede? Con la frase «Hola».')
})

test('the theme reads as colors or as a theme, never "en abejitas"', () => {
  const { SHOP } = setup(), say = SHOP.fields.tema.say
  assert.equal(say('rosa y blanco'), 'Me gustaría en rosa y blanco')
  assert.equal(say('tonos pastel'), 'Me gustaría en tonos pastel')
  assert.equal(say('abejitas'), 'Me gustaría con temática de abejitas')
  assert.equal(say('Frozen'), 'Me gustaría con temática de Frozen')
  assert.equal(say('con flores secas'), 'Me gustaría con flores secas')
})

test('a full cart message lists every product with its details, date, time, express and note', () => {
  const ctx = setup(), f = (cat, raw) => ctx.Core.cleanFields(ctx.SHOP, cat, raw).values
  const text = msg(ctx, [
    { id: 'cumple-abeja', qty: 1, f: f('Infantiles', { nombre: 'Isa', edad: '5', personas: '20', tema: 'abejitas' }) },
    { id: 'macarons', qty: 2, f: f('Bocados dulces', { colores: 'pastel' }) },
    { id: 'box-sorpresa', qty: 2, f: f('Para regalar', { ocasion: 'cumple', dedicatoria: 'Feliz día' }) },
  ], { time: '10:30', express: true, note: 'Sin frutos secos' })
  for (const part of ['para el 8 de febrero a las 10:30', 'El nombre para la decoración es Isa.', 'Lleva el número 5.', 'Somos 20 personas.', 'con temática de abejitas',
    '2 × Macarons (Caja x 12): $30.000.', 'Colores o sabores: pastel.', '2 × Box sorpresa (Mini torta y bocados): $64.000.', 'Total estimado: $', '¿Me confirmás el total?', 'Es para un cumpleaños.', '«Feliz día»', '¿se puede como pedido express?', 'Aclaración: Sin frutos secos.'])
    assert.ok(text.includes(part), 'missing: ' + part)
  assert.equal(encodeURIComponent(text).length > 0 && decodeURIComponent(encodeURIComponent(text)), text)
})
