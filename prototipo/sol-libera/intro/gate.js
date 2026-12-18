/* Brand intro, step 1 of 2: the gate. Load it in <head>, after the stylesheets and the brand config.
   It decides before the first paint whether this visit plays the intro:
   - once per browser-tab session (sessionStorage, one key per brand, so two menus on one domain don't collide);
   - never on the admin panel (#panel);
   - always with ?previewLoader=true, to review it without clearing storage.
   It waits for the intro's own assets (images, fonts) before starting the choreography, and it gives up
   instead of showing a half-loaded intro. A failsafe timer removes the overlay even if intro.js never runs.
   Config: window.INTRO or SHOP.intro, see docs/brand-intro.md (kept out of the served folder). */
;(function (w, d) {
  // A top-level const (SHOP in config.js) is global but not a property of window: read it by name.
  var c = w.INTRO || (typeof SHOP !== 'undefined' && SHOP.intro), html = d.documentElement, st = (w.__intro = {})
  if (!c || c.enabled === false) return
  try {
    var q = new URLSearchParams(location.search).get('previewLoader'), force = q === 'true' || q === '1'
    if (location.hash === '#panel' && !force) return
    if (!force && sessionStorage.getItem(c.key)) return
    sessionStorage.setItem(c.key, String(Date.now()))
  } catch (e) { return } // no storage: skip rather than replay on every visit
  html.classList.add('intro-on')

  // The browser bar matches the intro background while it plays (restored by intro.js).
  var meta = d.querySelector('meta[name=theme-color]')
  if (meta && c.bg) { st.theme = meta.content; meta.content = c.bg }
  st.off = function () {
    clearTimeout(st.failsafe)
    html.classList.remove('intro-on', 'intro-play', 'intro-leaving')
    if (meta && st.theme != null) meta.content = st.theme
  }
  st.failsafe = setTimeout(st.off, c.failsafe || 4500)
  // Until intro.js takes over, any tap dismisses the overlay.
  w.addEventListener('pointerdown', function () { if (!st.engine) st.off() }, { capture: true, once: true })

  var waits = (c.assets || []).map(function (src) {
    var i = new Image(); i.src = src
    return i.decode ? i.decode() : new Promise(function (ok, ko) { i.onload = ok; i.onerror = ko })
  })
  if (d.fonts && c.fonts) c.fonts.forEach(function (f) { waits.push(d.fonts.load(f)) })
  function play() {
    if (st.t0 != null || !html.classList.contains('intro-on')) return
    st.t0 = performance.now()
    html.classList.add('intro-play')
  }
  // The choreography starts once the page's own scripts have run (DOMContentLoaded), so their boot work
  // doesn't stall its first frames on a mid-range phone; it never waits more than bootWait for them.
  var booted = new Promise(function (ok) {
    if (d.readyState !== 'loading') ok()
    else d.addEventListener('DOMContentLoaded', ok, { once: true })
  })
  Promise.all(waits).then(function () {
    st.ready = true
    Promise.race([booted, new Promise(function (ok) { setTimeout(ok, c.bootWait || 600) })]).then(play)
  }, st.off)
  // Assets that are not there in time mean a slow connection: skip the intro and show the menu.
  setTimeout(function () { if (!st.ready) st.off() }, c.maxWait || 900)
})(window, document)
