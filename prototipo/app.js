const $ = s => document.querySelector(s)
const icon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[k] || ''}</svg>`
document.querySelectorAll('i[data-icon]').forEach(i => i.outerHTML = icon(i.dataset.icon))
const txt = Core.txt, plain = Core.plain
const money = n => Core.money(n, SHOP)
const catOf = name => Core.catOf(SHOP, name)
const nowLocal = () => Core.nowIn(SHOP.timezone)
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const PAGE = 12
let favorites = new Set(store.read('likes', []).filter(id => byId[id]))
let bag = Core.sanitizeBag(store.read('bag', []), byId)
let slide = 0, cat = 'Todo', favOnly = false, qty = 1, timer, order = 'popular', shown = PAGE, matched = [], lastCount = 0
const dlg = $('#modal'), grid = $('#grid'), results = $('#results')
const pick = { date: '', time: '', express: false, note: '' }
const nav = [['Todo', 'LayoutGrid'], ...SHOP.categories.map(c => [c.name, c.icon])]
const priced = () => products.filter(p => !p.hidden && p.price != null).length >= 2
const SORTS = () => [['popular', 'Destacados'], ...(priced() ? [['low', 'Menor precio'], ['high', 'Mayor precio']] : []), ['alpha', 'Alfabético']]
// WhatsApp sending only when explicitly enabled with a verified number.
const ordering = () => SHOP.ordering_enabled === true && SHOP.whatsapp.verified === true && /^\d{8,15}$/.test(SHOP.whatsapp.number || '')
const waLink = text => 'https://wa.me/' + SHOP.whatsapp.number + (text ? '?text=' + encodeURIComponent(text) : '')

// Featured products: configured slides (unless unchecked in the panel) plus the ones checked in the panel.
const isFeatured = p => typeof p.featured === 'boolean' ? p.featured : SHOP.featured.some(s => s.id === p.id)
function heroSlides() {
  const list = SHOP.featured.filter(s => byId[s.id] && isFeatured(byId[s.id]))
    .concat(products.filter(p => p.featured === true && !SHOP.featured.some(s => s.id === p.id)).map(p => ({ id: p.id, eyebrow: p.category, icon: catOf(p.category).icon })))
    .filter(s => !byId[s.id].hidden)
  const first = products.find(p => !p.hidden)
  return list.length ? list : first ? [{ id: first.id, eyebrow: first.category, icon: catOf(first.category).icon }] : []
}
const slides = heroSlides()

const srcset = (ph, sizes) => ph.s !== ph.l ? ` srcset="${ph.s} 640w, ${ph.l} 1200w" sizes="${sizes}"` : ''
const picture = (p, sizes = '(max-width:760px) 50vw, (max-width:1020px) 33vw, 300px') => { const ph = p.photos[0]; return `<img src="${ph.s}"${srcset(ph, sizes)} alt="${txt(p.alt || p.title)}" loading="lazy" decoding="async" style="object-position:50% ${ph.y ?? 50}%">` }

function renderSlide(dir = 0) {
  if (!slides.length) { $('.hero').hidden = true; return }
  const s = slides[slide], p = byId[s.id], ph = p.photos[0]
  $('#heroart').innerHTML = `<img fetchpriority="high" src="${ph.l}"${srcset(ph, '(max-width:760px) 55vw, 700px')} alt="${txt(p.alt || p.title)}" style="object-position:50% ${ph.y ?? 50}%">`
  $('#heroart').dataset.do = 'item'; $('#heroart').dataset.id = p.id
  $('#heroText').innerHTML = `<div class="eyebrow row">${icon(s.icon)}${txt(s.eyebrow)}</div><h1>${txt(p.title)}</h1><div class="row heroactions"><button class="pill" data-do="item" data-id="${p.id}">Ver opciones</button><b>${money(p.price)}</b></div>`
  $('#dots').innerHTML = slides.map((x, i) => `<button data-do="slide" data-id="${i}" aria-label="Ver ${txt(byId[x.id].title)}" aria-current="${i === slide}"><span></span></button>`).join('')
  $('#dots').hidden = $('.heronav').hidden = slides.length < 2
  if (dir && !calm()) for (const el of [$('#heroart img'), $('#heroText')]) el.animate([{ opacity: 0, transform: `translateX(${dir * 26}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.23,1,.32,1)' })
}
const goSlide = (i, dir) => { slide = (i + slides.length) % slides.length; renderSlide(dir) }

function filterbar() {
  $('#cats').innerHTML = nav.map(([name, ic]) => `<button class="cat" aria-pressed="${cat === name}" data-do="filter" data-val="${txt(name)}">${icon(ic)}${txt(name)}</button>`).join('')
  catState()
}
// Show/hide the category arrows and edge fades depending on scroll position
function catState() {
  const c = $('#cats'), w = $('#catwrap'), max = c.scrollWidth - c.clientWidth
  w.classList.toggle('can-l', c.scrollLeft > 2); w.classList.toggle('can-r', c.scrollLeft < max - 2)
}

function card(p) {
  const group = Core.groupOf(p, products), active = Core.activeOf(p, products), min = Core.minPrice(p, products), liked = favorites.has(p.id)
  return `<article class="item" data-card="${p.id}"><div class="pict">${picture(p)}<button class="round ${liked ? 'liked' : ''}" data-do="like" data-id="${p.id}" aria-pressed="${liked}" aria-label="Favorito · ${txt(p.title)}">${icon('Heart')}</button>${!active.length ? '<span class="tag">Pausado</span>' : p.order ? `<span class="tag">${icon('Clock3')}Por encargo</span>` : ''}${p.photos.length > 1 ? `<span class="tag gal" aria-label="${p.photos.length} fotos">${icon('Images')}${p.photos.length}</span>` : ''}</div><div class="cardinfo"><h3><button data-do="item" data-id="${p.id}">${txt(p.title)}</button></h3><small>${group.length > 1 ? 'Ver opciones' : txt(p.format || p.category)}</small><div class="cost">${group.length > 1 && min != null ? 'Desde ' : ''}${active.length ? money(min) : 'Sin disponibilidad'}</div><button class="add" aria-label="Elegir ${txt(p.title)}" data-do="item" data-id="${p.id}">${icon('Plus')}</button></div></article>`
}
function moreBar() {
  const t = matched.length; $('#more').hidden = t <= shown; $('#moreinfo').textContent = 'Mostrando ' + Math.min(shown, t) + ' de ' + t + ' productos'
}
// keep=true preserves the "load more" count (e.g. when toggling a like)
// Mobile filters: the "Filtros" button folds categories and sorting into a panel
const filtersMQ = matchMedia('(max-width:760px)')
function setFilters(open) {
  const p = $('#filterpanel'); p.classList.toggle('open', open); $('#filterbtn').setAttribute('aria-expanded', String(open))
  p.inert = filtersMQ.matches && !open
}
function syncFilters() {
  const n = (cat !== 'Todo') + (order !== 'popular'), c = $('#fcount')
  c.textContent = n; c.hidden = !n
  $('#filterbtn').setAttribute('aria-label', n ? `Filtros: ${n} ${n === 1 ? 'activo' : 'activos'}` : 'Filtros')
  $('#sortchips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === order)))
}
function showGrid(keep) {
  if (!keep) shown = PAGE
  syncFilters()
  const q = plain($('#q').value.trim())
  const match = products.filter(p => Core.isLead(p, products) && (!favOnly || favorites.has(p.id)) && (cat === 'Todo' || cat === p.category) && Core.groupOf(p, products).some(v => plain([v.title, v.category, v.desc, v.format, v.order ? 'por encargo' : ''].join(' ')).includes(q)))
  if (order === 'alpha') match.sort((a, b) => a.title.localeCompare(b.title, 'es'))
  else if (order !== 'popular') match.sort((a, b) => { const x = Core.minPrice(a, products), y = Core.minPrice(b, products); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (x - y) * (order === 'high' ? -1 : 1) })
  results.textContent = match.length === 1 ? '1 producto' : match.length + ' productos'
  $('#heading').textContent = favOnly ? 'Mis favoritos' : q ? 'Resultados' : 'Nuestro catálogo'
  $('#favdot').hidden = !favorites.size
  $('[data-do=favorites]').classList.toggle('liked', favOnly)
  matched = match
  grid.innerHTML = match.slice(0, shown).map(card).join('') || `<div class="empty">${icon(favOnly ? 'Heart' : 'Search')}<h3>${favOnly && !favorites.size ? 'Todavía no guardaste favoritos' : 'No encontramos productos'}</h3><p>${favOnly && !favorites.size ? 'Tocá el corazón en los productos que te gustan.' : 'Probá con otra categoría o buscá por color u ocasión.'}</p><button class="pill" data-do="reset">Ver todo</button></div>`
  moreBar()
}
function clearFilter() { cat = 'Todo'; favOnly = false; $('#q').value = ''; $('#finder').hidden = true; filterbar(); $('#cats').scrollLeft = 0 }
const go = () => $('#catalog').scrollIntoView({ block: 'start' })

// Dialog: animated close, and the phone's Back button closes the open sheet.
const closeBtn = '<button type="button" class="round hide" aria-label="Cerrar" data-do="close">' + icon('X') + '</button>'
const nativeClose = dlg.close.bind(dlg); let closeTok = 0, sheetEntry = false, backPending = false, escAt = -1e9
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
function closeAnimated() {
  if (!dlg.open || dlg.classList.contains('closing')) return
  if (calm()) { nativeClose(); return }
  const tok = ++closeTok, done = () => { if (tok !== closeTok || !dlg.classList.contains('closing')) return; dlg.classList.remove('closing'); nativeClose() }
  dlg.classList.add('closing')
  dlg.addEventListener('animationend', e => { if (e.target === dlg && !e.pseudoElement) done() }, { once: true })
  setTimeout(done, 420)
}
// One history.back() per entry: a second tap before popstate would leave the page
dlg.close = () => { if (!sheetEntry) closeAnimated(); else if (!backPending) { backPending = true; history.back() } }
window.addEventListener('popstate', () => { backPending = false; if (sheetEntry) { sheetEntry = false; closeAnimated() } })
dlg.addEventListener('cancel', e => { e.preventDefault(); if (ddOpen) ddToggle(ddOpen, false, true); else if (performance.now() - escAt > 150) dlg.close() })
function show(html, sm = false) {
  closeTok++; dlg.classList.remove('closing'); ddOpen = null
  dlg.className = sm ? 'sheet' : ''
  dlg.innerHTML = closeBtn + html
  if (!dlg.open) dlg.showModal()
  // Also covers reopening during the closing animation, when the dialog is still open but its entry was already popped
  if (!sheetEntry) { history.pushState({ sheet: true }, ''); sheetEntry = true }
  dlg.focus({ preventScroll: true })
  dlg.scrollTop = 0
}

// Custom dropdown (button + listbox popover), used by sort, time, presentations and choice fields
let ddOpen = null
function ddHTML(id, label, items, val, { ic = '', ph = 'Elegí una opción' } = {}) {
  const cur = items.find(i => i.v === val)
  return `<div class="dd" data-dd="${id}" data-label="${txt(label)}"><button type="button" class="ddbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="${txt(label)}${cur ? ': ' + txt(cur.t) : ''}">${ic ? icon(ic) : ''}<span class="ddv${cur ? '' : ' ph'}">${txt(cur ? cur.t : ph)}</span>${icon('ChevronDown')}</button><ul class="pop ddlist" role="listbox" tabindex="-1" aria-label="${txt(label)}">${items.map((i, k) => `<li role="option" id="${id}-o${k}" data-v="${txt(i.v)}" aria-selected="${i.v === val}"${i.off ? ' aria-disabled="true"' : ''}>${txt(i.t)}${icon('Check')}</li>`).join('')}</ul></div>`
}
function ddSet(d, v) {
  let t = ''; d.querySelectorAll('[role=option]').forEach(o => { const on = o.dataset.v === v; o.setAttribute('aria-selected', String(on)); if (on) t = o.firstChild.textContent })
  const b = d.querySelector('.ddbtn'), s = b.querySelector('.ddv'); s.textContent = t; s.classList.remove('ph'); b.setAttribute('aria-label', d.dataset.label + ': ' + t)
}
function ddAct(d, li) {
  const l = d.querySelector('.ddlist'); l.querySelectorAll('.act').forEach(o => o.classList.remove('act'))
  if (!li) return
  li.classList.add('act'); l.setAttribute('aria-activedescendant', li.id)
  if (li.offsetTop < l.scrollTop) l.scrollTop = li.offsetTop; else if (li.offsetTop + li.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = li.offsetTop + li.offsetHeight - l.clientHeight
}
function ddToggle(d, open, refocus) {
  if (open && ddOpen && ddOpen !== d) ddToggle(ddOpen, false)
  const b = d.querySelector('.ddbtn'), l = d.querySelector('.ddlist')
  d.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); ddOpen = open ? d : null
  if (open) {
    // Open upwards when the list does not fit below the button inside its sheet (or the viewport) but fits better above
    d.classList.remove('up'); l.style.maxHeight = ''
    const box = d.closest('dialog')?.getBoundingClientRect() || { top: 0, bottom: innerHeight }, r = b.getBoundingClientRect(), need = l.offsetHeight + 12
    const below = box.bottom - r.bottom, above = r.top - box.top, up = below < need && above > below
    d.classList.toggle('up', up)
    if ((up ? above : below) < need) l.style.maxHeight = Math.max(160, (up ? above : below) - 12) + 'px'
  }
  if (open) { ddAct(d, l.querySelector('[aria-selected=true]:not([aria-disabled])') || l.querySelector('[role=option]:not([aria-disabled])')); l.focus({ preventScroll: true }) }
  else if (refocus) b.focus({ preventScroll: true })
}
function ddPick(d, li) {
  const v = li.dataset.v; ddSet(d, v); ddToggle(d, false, true)
  const id = d.dataset.dd
  if (id === 'sort') { order = v; showGrid() }
  else if (id === 'time') { pick.time = v; hideErr('cerr') }
  else if (id === 'variant') product(v, { line: editing, keepVals: formValues() })
  else if (id.startsWith('fld-')) { d.nextElementSibling.value = v; hideErr('oerr') }
}
const hideErr = id => { const c = $('#' + id); if (c) c.hidden = true }
document.addEventListener('keydown', e => {
  const d = e.target.closest?.('.dd'); if (!d) return
  const k = e.key, open = d.classList.contains('open'), opts = [...d.querySelectorAll('[role=option]:not([aria-disabled])')], cur = d.querySelector('.act'), i = opts.indexOf(cur)
  if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(k) && e.target.closest('.ddbtn')) { e.preventDefault(); ddToggle(d, true) } return }
  if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); escAt = performance.now(); ddToggle(d, false, true) }
  else if (k === 'ArrowDown') { e.preventDefault(); ddAct(d, opts[Math.min(opts.length - 1, i + 1)]) }
  else if (k === 'ArrowUp') { e.preventDefault(); ddAct(d, opts[Math.max(0, i - 1)]) }
  else if (k === 'Home') { e.preventDefault(); ddAct(d, opts[0]) }
  else if (k === 'End') { e.preventDefault(); ddAct(d, opts[opts.length - 1]) }
  else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (cur) ddPick(d, cur) }
  else if (k === 'Tab') ddToggle(d, false)
})

function step(q, i = '') {
  return `<div class="step ${i !== '' ? 'mini' : ''}"><button type="button" aria-label="Quitar una unidad" data-do="less" data-line="${i}" ${q <= 1 ? 'disabled' : ''}>${icon('Minus')}</button><b aria-live="polite">${q}</b><button type="button" data-do="more" aria-label="Sumar una unidad" data-line="${i}" ${q >= Core.MAX_QTY ? 'disabled' : ''}>${icon('Plus')}</button></div>`
}

// Product detail: gallery, inquiry fields for its category and quantity.
let editing = null
function gallery(p) {
  const ph = p.photos, many = ph.length > 1
  const imgs = ph.map((f, i) => `<img src="${f.l}"${srcset(f, '(max-width:570px) 100vw, 400px')} alt="${txt(p.alt || p.title)}${many ? ` · foto ${i + 1} de ${ph.length}` : ''}" style="object-position:50% ${f.y ?? 50}%"${i ? ' loading="lazy"' : ''} decoding="async">`).join('')
  return `<div class="gallery" id="gallery">${imgs}</div>${many ? `<button type="button" class="round gnav l" data-do="gprev" aria-label="Foto anterior">${icon('ChevronLeft')}</button><button type="button" class="round gnav r" data-do="gnext" aria-label="Foto siguiente">${icon('ChevronRight')}</button><div class="row gdots">${ph.map((_, i) => `<button type="button" data-do="gphoto" data-id="${i}" aria-label="Ver foto ${i + 1} de ${ph.length}" aria-current="${i === 0}"><span></span></button>`).join('')}</div>` : ''}`
}
function fieldsHTML(c, vals) {
  const list = c.fields.filter(k => SHOP.fields[k])
  const isNum = k => SHOP.fields[k]?.type === 'number'
  // On wider sheets, consecutive short fields share a row so the form fits without scrolling
  const short = k => SHOP.fields[k].type !== 'text' || SHOP.fields[k].max <= 80, duo = new Set()
  for (let i = 0; i < list.length - 1; i++) if (short(list[i]) && short(list[i + 1])) { duo.add(i); duo.add(++i) }
  return list.length ? `<div class="fields">${list.map((k, i) => {
    const d = SHOP.fields[k], v = vals[k] ?? '', half = isNum(k) && (isNum(list[i - 1]) || isNum(list[i + 1]))
    const cls = (half ? ' half' : '') + (duo.has(i) ? ' duo' : '')
    if (d.type === 'choice') return `<div class="field${cls}"><span class="label">${txt(d.label)}</span>${ddHTML('fld-' + k, d.label, [{ v: '', t: 'Sin especificar' }, ...d.options.map(([key, t]) => ({ v: key, t }))], v === '' ? null : String(v))}<input type="hidden" name="${k}" value="${txt(v)}"></div>`
    return `<label class="field${cls}"><span class="label">${txt(d.label)}</span><input name="${k}" type="text"${d.type === 'number' ? ' inputmode="numeric" pattern="[0-9]*" maxlength="4"' : ` maxlength="${d.max}"`} placeholder="${txt(d.placeholder || '')}" value="${txt(v)}" autocomplete="off" enterkeyhint="next"></label>`
  }).join('')}</div>` : ''
}
const formValues = () => { const f = $('#detail'); return f ? Object.fromEntries(new FormData(f)) : {} }
function product(id, { line = null, keepVals = null } = {}) {
  const p = byId[id]; if (!p) return
  const group = Core.groupOf(p, products), c = catOf(p.category)
  editing = line
  const vals = keepVals || (line != null ? bag[line].f : {})
  if (!keepVals) qty = line != null ? bag[line].qty : 1
  const note = SHOP.notes?.[p.id]
  show(`<div class="detail"><div class="poster">${gallery(p)}</div><form class="details" id="detail" novalidate><div class="row eyebrow">${txt(p.category)}${p.format && group.length < 2 ? ' · ' + txt(p.format) : ''}</div><h2 id="title">${txt(p.title)}</h2>
  <div class="bigprice">${money(p.price)}</div>${p.order ? `<span class="tag">${icon('Clock3')}Solo por encargo</span>` : ''}
  ${p.desc ? `<p class="desc">${txt(p.desc)}</p>` : ''}${note ? `<p class="prodnote">${txt(note)}</p>` : ''}
  ${group.length > 1 ? `<div class="field"><span class="label">Presentación</span>${ddHTML('variant', 'Presentación', group.map(v => ({ v: v.id, t: (v.variant || v.title) + ' · ' + (v.hidden ? 'Pausado' : money(v.price)), off: v.hidden })), p.id)}</div>` : ''}
  ${c.fields.length ? '<small>Completá lo que sepas. Todo es opcional.</small>' : ''}${fieldsHTML(c, vals)}
  ${c.refPhoto ? `<p class="refhint">${icon('Camera')}<span>¿Tenés una foto de referencia? Podés mandarla después por el chat.</span></p>` : ''}
  <p class="cerr" id="oerr" role="alert" hidden></p>
  ${p.hidden ? '<div class="note">Este producto está pausado por el momento.</div>' : ''}<div class="row"><div id="qty">${step(qty)}</div><button class="pill buy" type="submit" ${p.hidden ? 'disabled' : ''}>${p.hidden ? 'Pausado' : line != null ? 'Guardar cambios' : p.price != null ? 'Agregar al pedido' : 'Agregar a la consulta'}</button></div></form></div>`)
  const g = $('#gallery')
  if (g && p.photos.length > 1) g.addEventListener('scroll', () => {
    const i = Math.round(g.scrollLeft / g.clientWidth)
    document.querySelectorAll('.gdots button').forEach((b, k) => b.setAttribute('aria-current', String(k === i)))
  }, { passive: true })
  $('#detail').oninput = () => hideErr('oerr')
  $('#detail').onsubmit = e => {
    e.preventDefault()
    if (p.hidden) return
    const { values, error, field } = Core.cleanFields(SHOP, p.category, Object.fromEntries(new FormData(e.target)))
    const err = $('#oerr')
    if (error) { err.textContent = error; err.hidden = false; (e.target.elements[field] && e.target.elements[field].type !== 'hidden' ? e.target.elements[field] : e.target.querySelector(`[data-dd=fld-${field}] .ddbtn`))?.focus(); return }
    const fresh = { id: p.id, qty, f: values }
    if (editing != null) {
      const old = bag.splice(editing, 1)[0], same = bag.find(l => Core.lineKey(l) === Core.lineKey(fresh))
      if (same && same.qty + fresh.qty > Core.MAX_QTY) { bag.splice(editing, 0, old); err.textContent = 'Ya tenés el máximo de 99 unidades con esas opciones.'; err.hidden = false; return }
      if (same) same.qty += fresh.qty; else bag.splice(editing, 0, fresh)
      editing = null; updateCart(); cart(); notice('Pedido actualizado'); return
    }
    if (!Core.addLine(bag, fresh).ok) { err.textContent = 'Ya tenés el máximo de 99 unidades con esas opciones.'; err.hidden = false; return }
    updateCart(); dlg.close(); notice(p.title + ' · agregado al pedido')
  }
}

function notice(t) { const el = $('#toast'); el.innerHTML = icon('CircleCheck') + '<span>' + txt(t) + '</span>'; el.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => el.classList.remove('show'), 2200) }
function updateCart() {
  store.save('bag', bag)
  const { n, sum, ask } = Core.compute(bag, byId)
  const badge = $('#count'); badge.textContent = n; badge.hidden = n === 0
  if (n !== lastCount && n && !calm()) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump') }
  lastCount = n; $('#floatcart').hidden = n === 0
  $('#floatcart').innerHTML = `<span class="bagwrap">${icon('ShoppingBag')}<strong class="badge">${n}</strong></span>Ver pedido <b>${ask ? 'A cotizar' : money(sum)}</b>`
}
function totals() {
  const { sum, ask, lines } = Core.compute(bag, byId)
  if (!lines) return ''
  if (!sum) return `<div class="note">Sol te pasa el presupuesto ${lines === 1 ? 'de este producto' : 'de estos productos'} cuando confirme la disponibilidad.</div>`
  return `<div class="row total"><b>${ask ? 'Parcial con precio' : 'Total estimado'}</b><b>${money(sum)}</b></div>${ask ? `<div class="note">${ask} ${ask === 1 ? 'producto requiere' : 'productos requieren'} cotización. Sol te confirma el total.</div>` : ''}`
}
function brief(l, p) {
  return catOf(p.category).fields.filter(k => l.f[k] != null && l.f[k] !== '').map(k => {
    const d = SHOP.fields[k]
    if (d.type === 'choice') { const o = d.options.find(([key]) => key === l.f[k]); return o ? d.brief(l.f[k], o[1]) : '' }
    return d.brief ? d.brief(l.f[k]) : String(l.f[k])
  }).filter(Boolean).join(' · ')
}
function lineHTML(l, i) {
  const p = byId[l.id], off = p.hidden
  return `<div class="cartline${off ? ' off' : ''}">${picture(p, '80px')}<div class="lineinfo"><div class="row"><b>${txt(p.title)}</b><div class="lineacts">${off ? '' : `<button class="bare edit" type="button" aria-label="Editar ${txt(p.title)}" data-do="editline" data-id="${i}">${icon('Pencil')}</button>`}<button class="bare trash" type="button" aria-label="Quitar ${txt(p.title)} del pedido" data-do="remove" data-id="${i}">${icon('Trash2')}</button></div></div>${off ? '<span class="offtag">Pausado · no se incluye en la consulta</span>' : ''}<small>${txt(brief(l, p) || 'Sin detalles adicionales')}</small><div class="row">${off ? '<span></span>' : step(l.qty, i)}<b class="linecost">${p.price != null ? money(p.price * l.qty) : 'A cotizar'}</b></div></div></div>`
}
function expressHTML() {
  const [today] = nowLocal(), isToday = pick.date === today
  return `<label class="express"><input type="checkbox" id="express" ${pick.express || isToday ? 'checked' : ''} ${isToday ? 'disabled' : ''}><span><b>¿Lo necesitás pronto?</b><small>${isToday ? 'Para hoy se consulta como pedido express. Sol te confirma si llega a tiempo.' : 'Pedido express sujeto a confirmación.'}</small></span></label>`
}
function cart() {
  editing = null
  if (!bag.length) { show(`<div class="pad empty">${icon('ShoppingBag')}<h2 style="padding:0;margin-top:14px" id="title">Tu pedido está vacío</h2><p>Elegí algo rico para empezar.</p><button class="pill" data-do="reset">Explorar catálogo</button></div>`, true); return }
  const pos = dlg.open ? dlg.scrollTop : 0, active = Core.compute(bag, byId).lines
  show(`<form class="pad" id="formcart" novalidate><h2 id="title">Mi pedido</h2>
  ${bag.map(lineHTML).join('')}
  <h3 id="datelabel">¿Para cuándo lo necesitás?</h3>
  <div class="dates" id="dates" role="radiogroup" aria-labelledby="datelabel">${dateChips()}</div><div class="calwrap" id="calwrap" role="group" aria-label="Elegir otra fecha" hidden></div>
  <div class="label timelabel">Hora deseada (opcional)</div><div id="timebox" class="timeline">${timeDD()}</div>
  ${SHOP.express ? `<div id="expressbox">${expressHTML()}</div>` : ''}
  <p class="cerr" id="cerr" role="alert" hidden></p>
  <label><span class="label">Aclaraciones (opcional)</span><input id="note" type="text" maxlength="180" placeholder="Algún detalle para Sol" value="${txt(pick.note)}" enterkeyhint="done"></label>
  <div class="totals" id="totals">${totals()}</div><button type="submit" class="pill wide" ${active ? '' : 'disabled'}>${ordering() ? icon('WhatsApp') + 'Enviar consulta por WhatsApp' : icon('Eye') + 'Ver mensaje para Sol'}</button><div class="row cartacts"><button type="button" class="pill subtle" data-do="close">Seguir eligiendo</button><button type="button" class="textbtn" data-do="empty">Vaciar pedido</button></div>
  <p class="muted">Sol confirma fecha, precios y disponibilidad.</p></form>`, true)
  dlg.scrollTop = pos
  $('#note').oninput = e => { pick.note = e.target.value }
  $('#dates').onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    const r = [...$('#dates').querySelectorAll('[role=radio]:not(:disabled)')], i = r.indexOf(document.activeElement); if (i < 0) return
    e.preventDefault(); const k = e.key, j = k === 'Home' ? 0 : k === 'End' ? r.length - 1 : Math.max(0, Math.min(r.length - 1, i + (k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1)))
    r[j].focus(); r[j].click()
  }
  $('#dates').scrollLeft = 0; $('#dates [aria-checked=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  $('#formcart').onchange = e => { if (e.target.id === 'express') pick.express = e.target.checked }
  $('#formcart').onsubmit = e => {
    e.preventDefault()
    if (!Core.compute(bag, byId).lines) return
    const problem = Core.checkPick(pick, nowLocal())
    if (problem) { const c = $('#cerr'); c.textContent = problem.text; c.hidden = false; (problem.field === 'time' ? $('[data-dd=time] .ddbtn') : $('#dates [tabindex="0"]'))?.focus(); return }
    if (ordering()) {
      // Opened synchronously inside the submit gesture so mobile browsers allow it; fall back to same-tab navigation if blocked
      const url = waLink(message()), w = window.open(url, '_blank')
      if (w) w.opener = null; else location.href = url
    }
    preview()
  }
}
function refreshPickers() {
  $('#timebox').innerHTML = timeDD(); hideErr('cerr')
  const box = $('#expressbox'); if (box) box.innerHTML = expressHTML()
}
// Optional desired time. Generic half hours: they are not pickup or delivery slots.
const slots = (() => { const a = []; for (let m = 480; m <= 1260; m += 30) a.push(String(m / 60 | 0).padStart(2, '0') + ':' + (m % 60 ? '30' : '00')); return a })()
function timeDD() {
  const [today, t] = nowLocal()
  if (pick.date === today && pick.time && pick.time <= t) pick.time = ''
  return ddHTML('time', 'Hora deseada', [{ v: '', t: 'Sin horario preferido' }, ...slots.map(s => ({ v: s, t: s + ' hs', off: pick.date === today && s <= t }))], pick.time || null, { ic: 'Clock3', ph: 'Sin horario preferido' })
}
function dateList() {
  const [today] = nowLocal(), [y, m, d] = today.split('-').map(Number)
  return Array.from({ length: 14 }, (_, i) => {
    const dt = new Date(Date.UTC(y, m - 1, d + i)), wd = dt.toLocaleDateString('es-AR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '')
    return { v: dt.toISOString().slice(0, 10), top: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : wd[0].toUpperCase() + wd.slice(1), day: dt.getUTCDate(), long: dt.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + (i === 0 ? ', hoy (consulta express)' : '') }
  })
}
function dateChips() {
  const l = dateList(), { min, max } = calRange()
  if (pick.date && (pick.date < min || pick.date > max)) pick.date = ''
  const extra = pick.date && !l.some(o => o.v === pick.date) ? pick.date : ''
  const first = extra || (l.find(o => o.v === pick.date) || l[0]).v
  let html = l.map(o => `<button type="button" role="radio" class="day" data-do="date" data-date="${o.v}" aria-checked="${o.v === pick.date}" tabindex="${o.v === first ? 0 : -1}" aria-label="${txt(o.long)}"><span>${o.top}</span><b>${o.day}</b></button>`).join('')
  if (extra) {
    const dt = new Date(extra + 'T00:00:00Z'), f = o => dt.toLocaleDateString('es-AR', { ...o, timeZone: 'UTC' }).replace('.', ''), wd = f({ weekday: 'short' })
    html += `<button type="button" role="radio" class="day custom" data-do="date" data-date="${extra}" aria-checked="true" tabindex="0" aria-label="${txt(f({ weekday: 'long', day: 'numeric', month: 'long' }))}"><span>${wd[0].toUpperCase() + wd.slice(1)}</span><b>${dt.getUTCDate()}<small> ${f({ month: 'short' })}</small></b></button>`
  }
  return html + `<button type="button" class="day other" data-do="cal" aria-expanded="false" aria-controls="calwrap">${icon('CalendarDays')}<span>Otra fecha</span></button>`
}
// Inline month calendar for dates beyond the 14 quick chips
const CAL_MAX = 180; let calYM = [0, 0]
const isoUTC = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
const addDays = (v, n) => { const [y, m, d] = v.split('-').map(Number); return isoUTC(y, m - 1, d + n) }
function calRange() { const [today] = nowLocal(); return { today, min: today, max: addDays(today, CAL_MAX) } }
function calHTML() {
  const { today, min, max } = calRange(), [y, m] = calYM, start = new Date(Date.UTC(y, m, 1)), lead = (start.getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const mon = start.toLocaleDateString('es-AR', { month: 'long', timeZone: 'UTC' }), title = mon[0].toUpperCase() + mon.slice(1) + ' ' + y, prevOk = isoUTC(y, m, 0) >= min, nextOk = isoUTC(y, m + 1, 1) <= max
  let cells = '<span></span>'.repeat(lead)
  for (let d = 1; d <= dim; d++) {
    const v = isoUTC(y, m, d), off = v < min || v > max, long = new Date(Date.UTC(y, m, d)).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    cells += `<button type="button" class="calday" data-do="calpick" data-date="${v}" aria-label="${long}" aria-pressed="${v === pick.date}"${v === today ? ' data-today' : ''}${off ? ' disabled' : ''}>${d}</button>`
  }
  return `<div class="calhead"><button type="button" class="round" data-do="calprev" aria-label="Mes anterior"${prevOk ? '' : ' disabled'}>${icon('ChevronLeft')}</button><b aria-live="polite">${title}</b><button type="button" class="round" data-do="calnext" aria-label="Mes siguiente"${nextOk ? '' : ' disabled'}>${icon('ChevronRight')}</button></div><div class="calgrid">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span class="calwd" aria-hidden="true">${d}</span>`).join('')}${cells}</div>`
}
function calFocus(v) { ($(`#calwrap [data-date="${v}"]:not(:disabled)`) || $('#calwrap .calday:not(:disabled)'))?.focus({ preventScroll: true }) }
function openCal(kb) {
  const w = $('#calwrap'), { min } = calRange(), base = pick.date || min, [y, m] = base.split('-').map(Number); calYM = [y, m - 1]
  w.innerHTML = calHTML(); w.hidden = false; $('#dates .other').setAttribute('aria-expanded', 'true')
  requestAnimationFrame(() => w.classList.add('open')); w.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); if (kb) calFocus(base)
}
function closeCal(refocus) {
  const w = $('#calwrap'); if (!w || w.hidden) return
  w.classList.remove('open'); $('#dates .other')?.setAttribute('aria-expanded', 'false')
  const done = () => { if (!w.classList.contains('open')) w.hidden = true }; calm() ? done() : setTimeout(done, 200)
  if (refocus) $('#dates .other')?.focus()
}
document.addEventListener('keydown', e => {
  const w = e.target.closest?.('#calwrap'); if (!w) return
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); escAt = performance.now(); closeCal(true); return }
  const b = e.target.closest('.calday'), delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!b || !delta) return
  e.preventDefault(); const v = addDays(b.dataset.date, delta), { min, max } = calRange(); if (v < min || v > max) return
  const [y, m] = v.split('-').map(Number); if (y !== calYM[0] || m - 1 !== calYM[1]) { calYM = [y, m - 1]; w.innerHTML = calHTML() }
  calFocus(v)
})
const message = () => Core.message({ bag, byId, defaultsById, pick, shop: SHOP, today: nowLocal()[0] })
function preview() {
  const on = ordering(), msg = message()
  show(`<div class="pad"><h2 id="title">${on ? 'Te llevamos a WhatsApp con tu consulta' : 'Tu consulta está lista'}</h2><p class="muted">${on ? 'Este es el mensaje para Sol. Si WhatsApp no se abrió, tocá el botón.' : 'Copiá el mensaje y envialo a Sol por WhatsApp o por mensaje directo en Instagram.'}</p><div class="summary" id="msg">${txt(msg)}</div>${on ? `<a class="pill wide" target="_blank" rel="noopener noreferrer" href="${waLink(msg)}">${icon('WhatsApp')}Abrir WhatsApp</a><button class="pill subtle wide" id="copy" data-do="copy">${icon('Copy')}Copiar mensaje</button>` : `<button class="pill wide" id="copy" data-do="copy">${icon('Copy')}Copiar mensaje</button>`}<button class="pill subtle wide" data-do="cart">Editar pedido</button><p class="note">${on ? 'Sol confirma disponibilidad y presupuesto.' : 'El envío directo por WhatsApp todavía no está activo en esta vista previa. Sol confirma disponibilidad y presupuesto.'}</p></div>`, true)
}
function storeview() {
  const rows = [
    ['MapPin', SHOP.city, 'Pastelería clásica y personalizada'],
    ['CalendarDays', 'Pedidos de ' + SHOP.days.toLowerCase(), 'Días de atención'],
    ordering() ? ['WhatsApp', 'Pedidos por WhatsApp', 'Armá tu pedido acá y le llega a Sol con todos los detalles'] : ['MessageCircle', 'Por WhatsApp o mensaje directo', 'Armá tu pedido acá y copiá el mensaje para Sol'],
    ...(SHOP.express ? [['Zap', '¿Lo necesitás pronto?', 'Pedido express sujeto a confirmación']] : []),
    ['Gift', 'Tortas, box sorpresa y bocados', 'Contanos la ocasión y Sol te pasa el presupuesto'],
  ]
  show(`<div class="pad"><img class="storelogo" alt="${txt(SHOP.name)}" src="${SHOP.logo}" width="505" height="336"><div class="storeinfo"><h2 id="title">Cómo pedir</h2>${rows.map(([ic, b, s]) => `<div class="row">${icon(ic)}<div><b>${txt(b)}</b><small>${txt(s)}</small></div></div>`).join('')}</div><button type="button" class="pill wide" data-do="reset">Ver la carta</button><div class="row storeacts">${ordering() ? `<a class="pill subtle" target="_blank" rel="noopener noreferrer" href="${waLink(SHOP.whatsapp.hello)}">${icon('WhatsApp')}WhatsApp</a>` : ''}<a class="pill subtle" target="_blank" rel="noopener noreferrer" href="${SHOP.instagram.url}">${icon('Instagram')}${ordering() ? 'Instagram' : txt(SHOP.instagram.handle)}</a></div></div>`, true)
}
function copyMessage() {
  const content = message(), done = ok => { $('#copy').innerHTML = (ok ? icon('Check') + 'Mensaje copiado' : 'Seleccionado · copiá el texto'); if (ok) notice('Mensaje copiado') }
  const fallback = () => { const range = document.createRange(); range.selectNodeContents($('#msg')); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); let ok = false; try { ok = document.execCommand('copy') } catch {} done(ok) }
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(content).then(() => done(true), fallback); else fallback()
}
let emptyArmed = 0
document.addEventListener('click', e => {
  const o = e.target.closest('.dd [role=option]')
  if (o) { if (!o.hasAttribute('aria-disabled')) ddPick(o.closest('.dd'), o); return }
  const db = e.target.closest('.ddbtn')
  if (db) { const d = db.closest('.dd'); ddToggle(d, !d.classList.contains('open')); return }
  if (ddOpen && !e.target.closest('.dd')) ddToggle(ddOpen, false)
  const el = e.target.closest('[data-do]')
  if (!el) { const c = e.target.closest('.item[data-card]'); if (c) product(c.dataset.card); return }
  const id = el.dataset.id, op = el.dataset.do
  switch (op) {
    case 'home': case 'reset': case 'favorites': case 'search': {
      if (dlg.open) dlg.close()
      const was = favOnly
      clearFilter(); favOnly = op === 'favorites' && !was
      if (op === 'search') $('#finder').hidden = false
      showGrid()
      if (op === 'home') window.scrollTo(0, 0); else go()
      if (op === 'search') $('#q').focus({ preventScroll: true })
      break
    }
    case 'catprev': case 'catnext': { const c = $('#cats'); c.scrollBy({ left: (op === 'catnext' ? 1 : -1) * c.clientWidth * .7, behavior: calm() ? 'auto' : 'smooth' }); break }
    case 'moreitems': { const from = shown; shown += PAGE; grid.insertAdjacentHTML('beforeend', matched.slice(from, shown).map(card).join('')); moreBar(); grid.children[from]?.querySelector('h3 button')?.focus({ preventScroll: true }); break }
    case 'date': {
      pick.date = el.dataset.date
      $('#dates').querySelectorAll('[role=radio]').forEach(b => { const on = b === el; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1 })
      refreshPickers(); closeCal(); el.scrollIntoView({ inline: 'nearest', block: 'nearest' }); break
    }
    case 'cal': $('#calwrap').hidden ? openCal(e.detail === 0) : closeCal(); break
    case 'calprev': case 'calnext': { const d = new Date(Date.UTC(calYM[0], calYM[1] + (op === 'calnext' ? 1 : -1), 1)); calYM = [d.getUTCFullYear(), d.getUTCMonth()]; $('#calwrap').innerHTML = calHTML(); ($('#calwrap [data-do=' + op + ']:not(:disabled)') || $('#calwrap .calday:not(:disabled)'))?.focus({ preventScroll: true }); break }
    case 'calpick': {
      pick.date = el.dataset.date
      $('#dates').innerHTML = dateChips(); closeCal(); refreshPickers()
      const s = $('#dates [aria-checked=true]'); s?.scrollIntoView({ inline: 'center', block: 'nearest' }); if (e.detail === 0) s?.focus({ preventScroll: true }); break
    }
    case 'filters': setFilters($('#filterbtn').getAttribute('aria-expanded') !== 'true'); break
    case 'sortby': order = el.dataset.val; ddSet($('[data-dd=sort]'), order); showGrid(); break
    case 'filter': cat = el.dataset.val; $('#cats').querySelectorAll('button').forEach(t => t.setAttribute('aria-pressed', String(t === el))); el.scrollIntoView({ inline: 'nearest', block: 'nearest' }); showGrid(); break
    case 'clear': $('#q').value = ''; $('#finder').hidden = true; showGrid(); break
    case 'like': {
      const on = !favorites.has(id); on ? favorites.add(id) : favorites.delete(id); store.save('likes', [...favorites])
      if (favOnly) showGrid(true); else { el.classList.toggle('liked', on); el.classList.toggle('just', on); el.setAttribute('aria-pressed', String(on)); $('#favdot').hidden = !favorites.size }
      notice((on ? 'Agregaste «' : 'Quitaste «') + byId[id].title + (on ? '» a favoritos' : '» de favoritos')); break
    }
    case 'prev': case 'next': case 'slide': { const to = op === 'slide' ? Number(id) : slide + (op === 'next' ? 1 : -1); goSlide(to, to >= slide ? 1 : -1); break }
    case 'gprev': case 'gnext': case 'gphoto': {
      const g = $('#gallery'), i = Math.round(g.scrollLeft / g.clientWidth), n = g.children.length
      const to = op === 'gphoto' ? Number(id) : (i + (op === 'gnext' ? 1 : -1) + n) % n
      g.scrollTo({ left: to * g.clientWidth, behavior: calm() ? 'auto' : 'smooth' }); break
    }
    case 'store': storeview(); break
    case 'item': product(id); break
    case 'cart': cart(); break
    case 'close': dlg.close(); break
    case 'remove': bag.splice(Number(id), 1); updateCart(); cart(); break
    case 'editline': product(bag[Number(id)].id, { line: Number(id) }); break
    case 'empty': {
      if (Date.now() - emptyArmed < 4000) { bag.length = 0; emptyArmed = 0; updateCart(); cart(); notice('Vaciaste tu pedido'); break }
      emptyArmed = Date.now(); el.textContent = 'Tocá de nuevo para vaciar'; el.classList.add('warn')
      setTimeout(() => { if (el.isConnected) { el.textContent = 'Vaciar pedido'; el.classList.remove('warn') } }, 4000); break
    }
    case 'more': case 'less': {
      const i = el.dataset.line, delta = op === 'more' ? 1 : -1
      if (i === '') { qty = Math.max(1, Math.min(Core.MAX_QTY, qty + delta)); $('#qty').innerHTML = step(qty) }
      else { bag[i].qty = Math.max(1, Math.min(Core.MAX_QTY, bag[i].qty + delta)); updateCart(); cart() }
      break
    }
    case 'copy': copyMessage(); break
  }
})
dlg.addEventListener('click', e => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close() } })
$('#q').oninput = () => showGrid()

function chrome() {
  const items = SHOP.ticker
  $('#ticker').innerHTML = items.map(([ic, t], i) => `<span class="${i ? '' : 'on'}">${icon(ic)}${txt(t)}</span>`).join('')
  $('#location').innerHTML = `<button class="storecard" data-do="store" aria-label="Cómo pedir: ${txt(SHOP.city)}, pedidos de ${txt(SHOP.days.toLowerCase())}. Ver más"><span class="pin">${icon('MapPin')}</span><span class="info"><small>Cómo pedir</small><b>${txt(SHOP.city)}</b><em>Pedidos de ${txt(SHOP.days.toLowerCase())}</em></span><span class="go">${icon('ChevronRight')}</span></button>`
  $('#footer').innerHTML = `<div class="fgrid"><div class="fbrand"><img class="logo" src="${SHOP.logo}" alt="${txt(SHOP.name)}" width="505" height="336" loading="lazy"></div>
  <div class="fcol"><h3>Pedidos</h3><div class="frow">${icon('CalendarDays')}${txt(SHOP.days)}</div><div class="frow">${icon('MapPin')}${txt(SHOP.city)}</div>${SHOP.express ? `<div class="frow">${icon('Zap')}Express sujeto a confirmación</div>` : ''}</div>
  <div class="fcol"><h3>Seguinos</h3><a class="frow" target="_blank" rel="noopener noreferrer" href="${SHOP.instagram.url}">${icon('Instagram')}${txt(SHOP.instagram.handle)}</a>${ordering() ? `<a class="frow" target="_blank" rel="noopener noreferrer" href="${waLink(SHOP.whatsapp.hello)}">${icon('WhatsApp')}Escribinos por WhatsApp</a>` : ''}</div></div>
  <div class="fbottom">© ${new Date().getFullYear()} ${txt(SHOP.name)} · ${txt(SHOP.descriptor)} · ${txt(SHOP.city)}</div>`
}
function boot() {
  chrome()
  $('#sort').innerHTML = ddHTML('sort', 'Ordenar productos', SORTS().map(([v, t]) => ({ v, t })), order, { ic: 'ArrowUpDown' })
  $('#sortchips').innerHTML = SORTS().map(([v, t]) => `<button type="button" class="cat" data-do="sortby" data-val="${v}" aria-pressed="${order === v}">${txt(t)}</button>`).join('')
  setFilters(false); filtersMQ.addEventListener('change', () => setFilters($('#filterpanel').classList.contains('open')))
  const cats = $('#cats'); cats.addEventListener('scroll', catState, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(catState).observe(cats); else addEventListener('resize', catState)
  // swipeable hero (touch/pen only; vertical scrolling stays native thanks to touch-action:pan-y)
  const hero = $('.hero'); let sx = 0, sy = 0, sid = null, swiped = 0
  hero.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !e.isPrimary) return; sx = e.clientX; sy = e.clientY; sid = e.pointerId })
  hero.addEventListener('pointerup', e => {
    if (e.pointerId !== sid) return; sid = null; const dx = e.clientX - sx, dy = e.clientY - sy
    if (slides.length > 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped = Date.now(); goSlide(slide + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1) }
  })
  hero.addEventListener('pointercancel', () => { sid = null })
  hero.addEventListener('click', e => { if (Date.now() - swiped < 350) { e.stopPropagation(); e.preventDefault() } }, true)
  // announcement ticker
  const items = [...document.querySelectorAll('#ticker span')], tk = $('#ticker'); let cur = 0, paused = false
  items.forEach((s, i) => s.setAttribute('aria-hidden', String(i !== 0)))
  const advance = () => {
    if (paused || calm() || document.hidden || items.length < 2) return
    const a = items[cur]; cur = (cur + 1) % items.length; const b = items[cur]
    a.classList.remove('on'); a.classList.add('out'); b.classList.add('on'); a.setAttribute('aria-hidden', 'true'); b.setAttribute('aria-hidden', 'false')
    setTimeout(() => { a.classList.add('reset'); a.classList.remove('out'); void a.offsetWidth; a.classList.remove('reset') }, 520)
  }
  setInterval(advance, 3500)
  const hold = v => () => { paused = v }; tk.parentElement.addEventListener('mouseenter', hold(true)); tk.parentElement.addEventListener('mouseleave', hold(false))
  renderSlide(); filterbar(); showGrid(); updateCart()
}
if (panelView) adminDemo(); else boot()
