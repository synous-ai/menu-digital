/* Brand intro, step 2 of 2: the engine. Load it after app.js, so the header and the grid already exist.
   The brand's art plays its choreography in CSS (intro/marca.css). When it has had time to resolve, the
   engine hands the logo over to the header: every [data-to] element flies to its counterpart while the
   backdrop leaves (fade or tide) and the first screen of the menu settles in. Then the overlay is removed.
   Hand-over attributes on an element of the art:
     data-to="selector"      element it lands on;
     data-to-text            land on the target's own text (a flying word matches the header's lettering);
     data-to-box="x y w h W H"  the element shows the region (x, y, w, h) of an image of size W x H drawn by the target;
     data-hide="selector"    what stays hidden until it lands (default: the target).
   Config: window.INTRO or SHOP.intro, started by intro/gate.js. */
;(() => {
  const d = document, html = d.documentElement, root = d.getElementById('intro')
  const c = window.INTRO || (typeof SHOP !== 'undefined' && SHOP.intro) || {}, st = window.__intro || {}
  if (!root) return
  if (!html.classList.contains('intro-on')) { root.remove(); return }
  st.engine = true

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const ease = { out: 'cubic-bezier(0.23, 1, 0.32, 1)', inOut: 'cubic-bezier(0.77, 0, 0.175, 1)', drawer: 'cubic-bezier(0.32, 0.72, 0, 1)' }
  const exit = Object.assign({ type: 'fade', duration: 700 }, c.exit)
  const wait = ms => new Promise(r => setTimeout(r, ms))
  const restore = []
  let phase = 'build', skip

  // A tap, a key or a scroll attempt skips to the hand-over: the intro never stands between a customer and the menu.
  const skipped = new Promise(r => (skip = r))
  const eat = e => { e.stopPropagation(); e.preventDefault() }
  const onSkip = e => {
    // The overlay stops catching taps as soon as it leaves, so the click that ends this tap would land on
    // whatever is under the finger (iOS hit-tests it at touch end): swallow that one click.
    if (e && e.type === 'pointerdown' && phase === 'build') {
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, true), 700)
    }
    skip()
  }
  // Leaving the tab (WhatsApp, Instagram) mid-intro: come back to the menu, not to a frozen animation.
  const onHide = () => { if (d.hidden) finish() }
  root.addEventListener('pointerdown', onSkip)
  addEventListener('keydown', onSkip)
  addEventListener('wheel', onSkip, { passive: true })
  d.addEventListener('visibilitychange', onHide)
  addEventListener('pagehide', finish)

  // A flying word takes the letter-spacing of the word it lands on, so it arrives letter for letter.
  try {
    root.querySelectorAll('[data-to-text]').forEach(el => {
      const t = d.querySelector(el.dataset.to)
      if (!t) return
      const cs = getComputedStyle(t), ls = parseFloat(cs.letterSpacing), fs = parseFloat(cs.fontSize)
      if (fs && !Number.isNaN(ls)) el.style.letterSpacing = ls / fs + 'em'
    })
  } catch (e) {}

  const playing = new Promise(r => {
    if (html.classList.contains('intro-play')) return r(true)
    const mo = new MutationObserver(() => {
      if (html.classList.contains('intro-play')) { mo.disconnect(); r(true) }
      else if (!html.classList.contains('intro-on')) { mo.disconnect(); r(false) }
    })
    mo.observe(html, { attributes: true, attributeFilter: ['class'] })
  })

  ;(async () => {
    if (!(await Promise.race([playing, skipped.then(() => false)]))) return finish()
    const build = reduce ? Math.min(c.build || 1500, 900) : c.build || 1500
    await Promise.race([wait(build - (performance.now() - st.t0)), skipped])
    if (d.fonts) await Promise.race([d.fonts.ready, wait(250)])
    leave()
  })().catch(finish)

  function textRect(el) {
    const texts = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim())
    if (!texts.length) return null
    const r = d.createRange(), last = texts[texts.length - 1]
    r.setStart(texts[0], 0); r.setEnd(last, last.length)
    return r.getBoundingClientRect()
  }

  // FLIP: where must this element go, and at what scale, to sit exactly on its counterpart?
  function plan(el) {
    const target = d.querySelector(el.dataset.to)
    if (!target) return null
    let R = 'toText' in el.dataset ? textRect(target) : target.getBoundingClientRect()
    if (!R || !R.width || !R.height) return null // a target not laid out yet (image still loading, hidden)
    if (el.dataset.toBox) {
      const [x, y, w, h, W, H] = el.dataset.toBox.trim().split(/\s+/).map(Number)
      R = { left: R.left + x / W * R.width, top: R.top + y / H * R.height, width: w / W * R.width, height: h / H * R.height }
    }
    const box = el.getBoundingClientRect(), F = 'toText' in el.dataset ? textRect(el) : box
    if (!F || !F.width) return null
    const s = R.width / F.width
    const tx = R.left - box.left - (F.left - box.left) * s
    const ty = R.top + R.height / 2 - box.top - (F.top + F.height / 2 - box.top) * s
    el.style.transformOrigin = '0 0'
    return { el, to: `translate(${tx}px, ${ty}px) scale(${s})`, hide: [...d.querySelectorAll(el.dataset.hide || el.dataset.to)] }
  }

  // The backdrop leaves: a plain fade, or the tide drawing back down the screen (its wavy edge drifting sideways).
  function backdrop(dur) {
    const bg = root.querySelector('.intro-bg')
    if (reduce) return root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' }).finished
    if (exit.type === 'tide') {
      const edge = root.querySelector('.tide-edge')
      if (edge) edge.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-25%)' }], { duration: dur, easing: ease.inOut, fill: 'forwards' })
      return bg.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(calc(100% + 96px))' }], { duration: dur, easing: ease.inOut, fill: 'forwards' }).finished
    }
    return bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(dur * 0.8), delay: 60, easing: ease.out, fill: 'forwards' }).finished
  }

  // The first screen of the menu settles in: top to bottom, behind the tide or in a short stagger.
  function reveal(dur) {
    if (reduce || !c.reveal) return
    const vh = innerHeight, vw = innerWidth
    const els = [...d.querySelectorAll(c.reveal)]
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width && r.bottom > 0 && r.top < vh && r.left < vw && r.right > 0)
      .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)
      .slice(0, 16)
    els.forEach(({ el, r }, i) => {
      const delay = exit.type === 'tide' ? 40 + Math.max(0, r.top) / vh * dur * 0.7 + (i % 4) * 25 : 80 + i * 40
      el.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 560, delay, easing: ease.out, fill: 'backwards' })
    })
  }

  function leave() {
    if (phase !== 'build') return
    if (!html.classList.contains('intro-on')) return finish() // the gate's failsafe already gave up
    phase = 'leave'
    const dur = exit.duration
    // A hand-over that never settles (a frozen tab, a lost promise) still ends with the menu on screen.
    clearTimeout(st.failsafe)
    st.failsafe = setTimeout(finish, dur + 1200)
    // Every layer jumps to its final pose (older Safari ignores getAnimations' subtree option, so filter the document's).
    try { d.getAnimations().filter(a => a.effect && a.effect.target && root.contains(a.effect.target)).forEach(a => a.finish()) } catch {}
    html.classList.add('intro-leaving') // releases the scroll lock and lets taps through
    const meta = d.querySelector('meta[name=theme-color]')
    if (meta && st.theme != null) meta.content = st.theme
    try {
      const flights = reduce ? [] : [...root.querySelectorAll('[data-to]')].map(plan).filter(Boolean)
      const hidden = new Set(flights.flatMap(f => f.hide))
      hidden.forEach(t => { restore.push([t, t.style.opacity]); t.style.opacity = '0' })
      const runs = flights.map(f => f.el.animate([{ transform: 'none' }, { transform: f.to }], { duration: dur, easing: ease.drawer, fill: 'forwards' }).finished)
      runs.push(backdrop(dur))
      // Art that can't fly (its target is missing or not laid out) fades instead of hanging over the menu.
      if (!reduce) {
        const flown = new Set(flights.map(f => f.el))
        const strays = flights.length ? [...root.querySelectorAll('[data-to]')].filter(el => !flown.has(el)) : [root.querySelector('.intro-stage')]
        strays.forEach(el => el && runs.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: ease.out, fill: 'forwards' }).finished))
      }
      reveal(dur)
      // Landing: the real logo fades in under its copy as the copy fades out.
      const handed = !flights.length ? null : wait(dur - 60).then(() => {
        hidden.forEach(t => { t.style.opacity = ''; t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }) })
        return Promise.all(flights.map(f => f.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' }).finished))
      })
      Promise.all(handed ? [...runs, handed] : runs).then(finish, finish)
    } catch (e) { finish() }
  }

  function finish() {
    if (phase === 'done') return
    phase = 'done'
    clearTimeout(st.failsafe)
    root.removeEventListener('pointerdown', onSkip)
    removeEventListener('keydown', onSkip)
    removeEventListener('wheel', onSkip)
    d.removeEventListener('visibilitychange', onHide)
    removeEventListener('pagehide', finish)
    restore.forEach(([el, v]) => (el.style.opacity = v))
    root.remove()
    html.classList.remove('intro-on', 'intro-play', 'intro-leaving')
    const meta = d.querySelector('meta[name=theme-color]')
    if (meta && st.theme != null) meta.content = st.theme
  }
})()
