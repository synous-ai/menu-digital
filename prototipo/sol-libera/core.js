// Pure catalog rules shared by the carta, the panel and the tests. No DOM access here.
const Core = (() => {
  const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const txt = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s

  function money(n, shop) {
    if (n == null) return 'Consultar precio'
    const whole = Number.isInteger(n)
    return '$' + new Intl.NumberFormat(shop.locale, { maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }).format(n)
  }

  // Every key lives under the shop namespace, e.g. "sol-libera:beta1:bag".
  function storage(ns, backend) {
    const memory = new Map()
    const api = backend || { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) }
    const key = name => ns + ':' + name
    return {
      key,
      read(name, fallback) { try { const v = JSON.parse(api.getItem(key(name))); return v ?? fallback } catch { return fallback } },
      save(name, value) { try { api.setItem(key(name), JSON.stringify(value)); return true } catch { return false } },
      drop(name) { try { api.removeItem(key(name)) } catch {} },
    }
  }

  // Panel edits are stored per product id and applied over the original data.
  const PHOTO = /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/
  function applyEdits(products, defaults, edits) {
    for (const p of products) {
      const base = defaults.find(d => d.id === p.id), e = edits[p.id] || {}
      // Reset in place (other modules hold references to p) so restored products lose every old override
      for (const k of Object.keys(p)) delete p[k]
      Object.assign(p, structuredClone(base))
      p.hidden = e.hidden === true
      if (typeof e.title === 'string' && e.title.trim()) p.title = e.title.trim().slice(0, 70)
      if (typeof e.desc === 'string') p.desc = e.desc.slice(0, 600)
      if (e.price === null || (Number.isSafeInteger(e.price) && e.price > 0)) p.price = e.price
      if (PHOTO.test(e.img || '')) p.photos = [{ s: e.img, l: e.img, y: 50 }, ...base.photos.slice(1)]
      if (typeof e.featured === 'boolean') p.featured = e.featured
    }
    return products
  }

  // Optional presentations: products sharing a "group" show as one card.
  const groupOf = (p, products) => p.group ? products.filter(v => v.group === p.group) : [p]
  const isLead = (p, products) => !p.group || products.find(v => v.group === p.group) === p
  const activeOf = (p, products) => groupOf(p, products).filter(v => !v.hidden)
  function minPrice(p, products) {
    const prices = activeOf(p, products).map(v => v.price).filter(v => v != null)
    return prices.length ? Math.min(...prices) : null
  }

  const catOf = (shop, name) => shop.categories.find(c => c.name === name) || { name, fields: [] }

  // Validate and normalize the inquiry answers of one product. Empty answers are dropped.
  function cleanFields(shop, category, raw) {
    const values = {}
    for (const name of catOf(shop, category).fields) {
      const def = shop.fields[name], v = String(raw[name] ?? '').trim().replace(/\s+/g, ' ')
      if (!def || !v) continue
      if (def.type === 'number') {
        const n = Number(v)
        if (!Number.isInteger(n) || n < def.min || n > def.max) return { error: `Revisá «${def.label}»: ingresá un número entero entre ${def.min} y ${def.max}.`, field: name }
        values[name] = n
      } else if (def.type === 'choice') {
        if (!def.options.some(([key]) => key === v)) return { error: `Elegí una opción válida de «${def.label}».`, field: name }
        values[name] = v
      } else values[name] = v.slice(0, def.max)
    }
    return { values }
  }

  // Two lines are the same request only if product and every answer match.
  const lineKey = l => l.id + '|' + JSON.stringify(Object.keys(l.f || {}).sort().map(k => [k, l.f[k]]))
  const MAX_QTY = 99
  function addLine(bag, line) {
    const prev = bag.find(l => lineKey(l) === lineKey(line))
    if (prev) {
      if (prev.qty + line.qty > MAX_QTY) return { ok: false }
      prev.qty += line.qty
      return { ok: true, merged: true }
    }
    bag.push(line)
    return { ok: true, merged: false }
  }
  // Drop malformed or unknown lines restored from storage; keep only plain string or number answers.
  const sanitizeBag = (bag, byId) => (Array.isArray(bag) ? bag : [])
    .filter(l => l && byId[l.id] && Number.isInteger(l.qty) && l.qty > 0 && l.qty <= MAX_QTY && l.f && typeof l.f === 'object' && !Array.isArray(l.f))
    .map(l => ({ ...l, f: Object.fromEntries(Object.entries(l.f).filter(([, v]) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))) }))

  function compute(bag, byId) {
    let sum = 0, n = 0, ask = 0, paused = 0
    for (const l of bag) {
      const p = byId[l.id]
      if (!p || p.hidden) { paused++; continue }
      n += l.qty
      if (p.price == null) ask += l.qty
      else sum += l.qty * p.price
    }
    return { sum, n, ask, paused, lines: bag.length - paused }
  }

  // [YYYY-MM-DD, HH:MM] in the shop's time zone.
  function nowIn(timezone, date = new Date()) {
    const d = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date).reduce((m, v) => ({ ...m, [v.type]: v.value }), {})
    return [d.year + '-' + d.month + '-' + d.day, d.hour + ':' + d.minute]
  }

  function checkPick(pick, [today, now]) {
    if (!pick.date) return { field: 'date', text: 'Elegí la fecha para la que lo necesitás.' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pick.date) || pick.date < today) return { field: 'date', text: 'Esa fecha ya pasó. Elegí una fecha a partir de hoy.' }
    if (pick.time && !/^\d{2}:\d{2}$/.test(pick.time)) return { field: 'time', text: 'Elegí un horario de la lista.' }
    if (pick.date === today && pick.time && pick.time <= now) return { field: 'time', text: 'Ese horario ya pasó. Elegí otro o dejalo sin horario.' }
    return null
  }

  function dateText(iso, today, shop) {
    if (iso === today) return 'hoy'
    const [y, m, d] = iso.split('-').map(Number), dt = new Date(Date.UTC(y, m - 1, d))
    const day = dt.toLocaleDateString(shop.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
    return 'el ' + day + (y !== Number(today.slice(0, 4)) ? ' de ' + y : '')
  }

  // Product name inside the message: the curated phrase while the title is unchanged.
  function phraseFor(p, defaultsById, shop) {
    const original = defaultsById[p.id]
    return original && original.title === p.title && shop.phrases[p.id] ? shop.phrases[p.id] : '«' + p.title + '»'
  }

  // Join answer fragments into sentences: lowercase fragments continue the previous one,
  // even when it already ended with a period ("Somos 12 personas, con la frase «…».").
  function sentences(frags) {
    const out = []
    for (const f of frags) {
      const last = out.length - 1
      if (/^[a-záéíóúñ]/.test(f) && last >= 0 && !/[?!]$/.test(out[last])) out[last] = out[last].replace(/\.$/, '') + ', ' + f
      else {
        if (out.length && !/[.?!]$/.test(out[out.length - 1])) out[out.length - 1] += '.'
        out.push(cap(f))
      }
    }
    if (out.length && !/[.?!]$/.test(out[out.length - 1])) out[out.length - 1] += '.'
    return out.join(' ')
  }

  function answers(line, p, shop) {
    return catOf(shop, p.category).fields.filter(k => line.f[k] != null && line.f[k] !== '').map(k => {
      const def = shop.fields[k], v = line.f[k]
      if (def.type === 'choice') {
        const opt = def.options.find(([key]) => key === v)
        return opt ? def.say(v, opt[2]) : ''
      }
      return def.say(v)
    }).filter(Boolean)
  }

  function message({ bag, byId, defaultsById, pick, shop, today }) {
    const lines = bag.filter(l => byId[l.id] && !byId[l.id].hidden)
    const { sum, ask } = compute(lines, byId)
    const when = dateText(pick.date, today, shop) + (pick.time ? ' a las ' + pick.time : '')
    const express = pick.date === today || pick.express
    const extra = [
      express ? (pick.date === today ? 'Es para hoy: ¿se puede como pedido express?' : 'Lo necesito pronto: ¿se puede como pedido express?') : '',
      pick.note ? 'Aclaración: ' + pick.note.trim() + (/[.?!]$/.test(pick.note.trim()) ? '' : '.') : '',
      sum ? (ask ? `Parcial con precio: ${money(sum, shop)}. Falta cotizar ${ask} ${ask === 1 ? 'producto' : 'productos'}.` : `Total estimado: ${money(sum, shop)}.`) : '',
    ].filter(Boolean)
    const close = sum && !ask ? '¿Tenés disponibilidad para esa fecha? ¿Me confirmás el total?' : '¿Tenés disponibilidad para esa fecha? ¿Me pasarías el presupuesto?'
    // Several units name the size so Sol knows which one ("2 × Macarons (Caja x 12)")
    const head = (l, p) => l.qty > 1 ? l.qty + ' × ' + p.title + (p.format ? ' (' + p.format + ')' : '') : phraseFor(p, defaultsById, shop)
    const hello = `¡Hola, ${shop.greet}!`
    if (lines.length === 1) {
      const l = lines[0], p = byId[l.id]
      return [hello, `Quería consultar por ${head(l, p)} para ${when}.`, sentences(answers(l, p, shop)), ...extra, close].filter(Boolean).join(' ')
    }
    const items = lines.map(l => {
      const p = byId[l.id], price = p.price != null ? ': ' + money(p.price * l.qty, shop) : ''
      return '• ' + cap(head(l, p)) + price + '.' + (answers(l, p, shop).length ? ' ' + sentences(answers(l, p, shop)) : '')
    })
    return [`${hello} Quería consultar por estos productos para ${when}:`, '', ...items, '', ...extra, ...(extra.length ? [''] : []), close].join('\n')
  }

  // The printable QR only accepts a real public address.
  function publicUrlProblem(url) {
    if (!url) return 'Falta configurar la URL pública de la carta.'
    let u
    try { u = new URL(url) } catch { return 'La URL pública no es válida.' }
    if (u.protocol !== 'https:') return 'La URL pública tiene que empezar con https://.'
    const h = u.hostname.toLowerCase()
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.startsWith('[') || /^(127|10|0)\./.test(h) || /^(192\.168|169\.254)\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || !h.includes('.'))
      return 'La URL pública no puede ser una dirección local.'
    return null
  }

  return { plain, txt, cap, money, storage, applyEdits, groupOf, isLead, activeOf, minPrice, catOf, cleanFields, lineKey, addLine, sanitizeBag, compute, nowIn, checkPick, dateText, phraseFor, sentences, message, publicUrlProblem, MAX_QTY }
})()
