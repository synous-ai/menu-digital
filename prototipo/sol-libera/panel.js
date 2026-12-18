// Demo panel at #panel. Edits are stored only in this browser, under the shop namespace.
const store = Core.storage(SHOP.ns, (() => { try { return localStorage } catch { return null } })())
const defaults = structuredClone(products)
const defaultsById = Object.fromEntries(defaults.map(p => [p.id, p]))
const byId = Object.fromEntries(products.map(p => [p.id, p]))
let edits = {}
function applyChanges() {
  edits = store.read('menu', {})
  if (!edits || typeof edits !== 'object' || Array.isArray(edits)) edits = {}
  Core.applyEdits(products, defaults, edits)
}
applyChanges()
const panelView = location.hash === '#panel'
window.addEventListener('hashchange', () => { if (panelView !== (location.hash === '#panel')) location.reload() })
window.addEventListener('storage', e => { if (e.key === store.key('menu')) location.reload() })

function qrView() {
  const problem = Core.publicUrlProblem(SHOP.publicUrl)
  if (problem) {
    show(`<div class="pad qrmissing"><h2 id="title">Código QR de la carta</h2><div class="note"><b>${Core.txt(problem)}</b><br>El QR se genera a partir de la dirección pública de la carta. Cuando Sol tenga su dominio, cargalo en <code>prototipo/config.js</code> (campo <code>publicUrl</code>, con https://) y volvé a abrir esta vista.</div><p class="muted">Para evitar errores no se imprime ningún QR provisorio, local ni de prueba.</p><button type="button" class="pill subtle wide" data-do="close">Volver al panel</button></div>`, true)
    return
  }
  const card = `<div class="qrcard"><img class="logo" src="${SHOP.logo}" alt="${Core.txt(SHOP.name)}"><h2>Escaneá para ver la carta</h2>${QR.svg(SHOP.publicUrl, { color: SHOP.theme.ink, label: 'Código QR de la carta de ' + SHOP.name })}<p class="url">${Core.txt(SHOP.publicUrl)}</p></div>`
  show(`<div class="pad"><h2 id="title" class="sr">Código QR de la carta</h2>${card}<button type="button" class="pill wide" id="printqr" style="margin-top:18px">${icon('Printer')}Imprimir</button><button type="button" class="pill subtle wide" data-do="close">Volver al panel</button></div>`, true)
  $('#printqr').onclick = () => {
    let area = $('#printarea')
    if (!area) { area = document.createElement('div'); area.id = 'printarea'; document.body.append(area) }
    area.innerHTML = card
    document.body.classList.add('printing-qr')
    const done = () => { document.body.classList.remove('printing-qr'); window.removeEventListener('afterprint', done) }
    window.addEventListener('afterprint', done)
    window.print()
    setTimeout(done, 1000)
  }
}

function adminDemo() {
  const panel = document.createElement('section')
  panel.className = 'panel wrap'
  for (const child of document.body.children) if (child.tagName !== 'DIALOG' && child.id !== 'toast' && child.tagName !== 'SCRIPT') child.hidden = true
  document.body.prepend(panel)
  document.title = 'Panel · ' + SHOP.name
  panel.innerHTML = `<div class="row head"><div class="brand"><img class="logo" src="${SHOP.logo}" alt="${Core.txt(SHOP.name)}"></div><div class="row"><button type="button" class="pill subtle" id="openqr">${icon('QrCode')}Código QR</button><a href="#catalog" class="pill">Ver carta</a></div></div>
  <h1>Administrá tu carta</h1><p class="muted">${Core.txt(SHOP.name)} · ${products.length} productos</p>
  <p class="note"><b>Modo demostración.</b> Los cambios se guardan solo en este navegador de este dispositivo. No se sincronizan con otros equipos ni publican nada. Podés restaurar cada producto desde su ficha.</p>
  <label class="row find">${icon('Search')}<input type="search" id="filteredit" aria-label="Filtrar productos" placeholder="Buscá un producto para editar"></label><div id="edlist"></div>`
  $('#openqr').onclick = qrView
  const status = p => [p.category, p.hidden ? 'Pausado' : '', isFeatured(p) ? 'En portada' : '', edits[p.id] ? 'Modificado' : ''].filter(Boolean).join(' · ')
  const showEd = () => {
    const q = Core.plain($('#filteredit').value.trim())
    const matches = products.filter(p => Core.plain(p.title + ' ' + p.category + ' ' + defaultsById[p.id].title).includes(q))
    $('#edlist').innerHTML = matches.map(p => `<button class="row editline" data-product="${p.id}">${picture(p)}<div><b>${Core.txt(p.title)}</b><small>${status(p)}</small></div><strong>${p.price == null ? 'A consultar' : money(p.price)}</strong>${icon('ChevronRight')}</button>`).join('') || '<p class="muted">Sin coincidencias. Probá con otro nombre.</p>'
  }
  $('#filteredit').oninput = showEd
  showEd()
  $('#edlist').onclick = e => {
    const b = e.target.closest('button[data-product]')
    if (!b) return
    const p = byId[b.dataset.product], prev = edits[p.id] || {}
    show(`<form class="pad edform" novalidate><div><div class="row eyebrow">${Core.txt(p.category)}</div><h2 id="title">Editar producto</h2></div>
    <div class="row"><img class="edpic" src="${p.photos[0].s}" alt="Foto actual de ${Core.txt(p.title)}"><label><span class="label">Cambiar foto</span><input id="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG o WebP · hasta 1 MB</small></label></div>
    <div><div class="edgrid"><label><span class="label">Nombre</span><input id="ename" type="text" required maxlength="70" value="${Core.txt(p.title)}"></label>
    <label><span class="label">Precio en pesos</span><input id="eprice" type="number" min="1" max="20000000" step="1" inputmode="numeric" value="${p.price ?? ''}" placeholder="A consultar"></label></div><small>Sin precio, la carta muestra «Consultar precio».</small></div>
    <label><span class="label">Descripción</span><textarea id="edesc" rows="3" maxlength="600">${Core.txt(p.desc)}</textarea></label>
    <div class="edswitches"><label class="switch"><input type="checkbox" id="eactive" ${p.hidden ? '' : 'checked'}>Permitir pedidos de este producto</label>
    <label class="switch"><input type="checkbox" id="efeat" ${isFeatured(p) ? 'checked' : ''}>Mostrar en la portada</label></div>
    <small role="alert" class="err" id="err"></small><div class="row edacts"><button type="submit" class="pill">Guardar cambios</button><button type="button" class="pill subtle" id="restore">Restaurar original</button></div></form>`, true)
    let photo = prev.img
    const err = $('#err'), f = $('.edform')
    $('#photo').onchange = async ev => {
      const image = ev.target.files[0]
      if (!image) return
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 1000000) { err.textContent = 'Elegí una foto JPG, PNG o WebP de hasta 1 MB.'; ev.target.value = ''; return }
      f.querySelector('[type=submit]').disabled = true
      try {
        const url = await new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(image) })
        const probe = new Image(); probe.src = url; await probe.decode()
        photo = url; $('.edpic').src = photo; err.textContent = ''
      } catch { err.textContent = 'No se pudo leer esa imagen.' } finally { f.querySelector('[type=submit]').disabled = false }
    }
    const write = (draft, msg) => {
      const fresh = { ...edits }
      if (!draft) delete fresh[p.id]; else fresh[p.id] = draft
      if (!store.save('menu', fresh)) { err.textContent = 'El almacenamiento del navegador no está disponible o está lleno. Probá con una foto más chica.'; return }
      applyChanges(); showEd(); dlg.close(); notice(msg)
    }
    f.onsubmit = ev => {
      ev.preventDefault()
      const name = $('#ename').value.trim(), raw = $('#eprice').value.trim(), price = raw ? Number(raw) : null
      if (!name) { err.textContent = 'Ingresá un nombre.'; $('#ename').focus(); return }
      if (price !== null && !(Number.isSafeInteger(price) && price >= 1 && price <= 20000000)) { err.textContent = 'El precio tiene que ser un número entero de pesos, sin puntos ni centavos.'; $('#eprice').focus(); return }
      const featuredByDefault = SHOP.featured.some(s => s.id === p.id), featured = $('#efeat').checked
      // Store only what differs from data.js, so later fixes to the original text still reach this product
      const base = defaultsById[p.id], desc = $('#edesc').value.trim(), draft = {}
      if (name !== base.title) draft.title = name
      if (price !== base.price) draft.price = price
      if (desc !== (base.desc || '').trim()) draft.desc = desc
      if (!$('#eactive').checked) draft.hidden = true
      if (photo) draft.img = photo
      if (featured !== featuredByDefault) draft.featured = featured
      write(Object.keys(draft).length ? draft : null, 'Cambios guardados en la demo')
    }
    $('#restore').onclick = () => write(null, 'Producto restaurado')
  }
}
