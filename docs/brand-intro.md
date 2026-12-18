# Brand intro

A short brand animation that plays while the menu loads, then hands the logo over to the header and
reveals the first screen. It plays once per browser session and never blocks the menu.

## Files

| File | Role | Per brand? |
| --- | --- | --- |
| `gate.js` | Runs in `<head>`. Decides whether this visit plays, waits for the intro's assets and fonts, starts the choreography, removes the overlay if anything goes wrong. | No, shared |
| `intro.js` | Runs after `app.js`. Waits for the build time, flies the logo to the header (FLIP), plays the exit, reveals the menu and removes the overlay. | No, shared |
| `intro.css` | Overlay base: full-screen layer, scroll lock, safe areas. | No, shared |
| `marca.css` | The brand's art and choreography (CSS keyframes). | Yes |
| Markup in `index.html` | `#intro` at the start of `<body>`: `.intro-bg` plus `.intro-stage` with the brand art. | Yes |

The three shared files are identical in every project. Copy them as they are; never edit them for a brand. This guide lives in `docs/`, outside the served folder, on purpose.

## Wiring

```html
<head>
  ...
  <link rel="stylesheet" href="main.css">
  <link rel="stylesheet" href="intro/intro.css"><link rel="stylesheet" href="intro/marca.css">
  <script>window.INTRO = { key: 'brand:v1:intro', ... }</script>   <!-- or SHOP.intro in config.js -->
  <script src="intro/gate.js"></script>
</head>
<body>
  <div id="intro" class="intro" aria-hidden="true">
    <div class="intro-bg"></div>
    <div class="intro-stage">...brand art...</div>
  </div>
  ...
  <script src="app.js"></script>
  <script src="intro/intro.js"></script>
</body>
```

## Config

| Option | Default | Meaning |
| --- | --- | --- |
| `key` | required | `sessionStorage` key. One per brand, so two menus on one domain don't share it. |
| `enabled` | `true` | `false` turns the intro off. |
| `bg` | none | Intro background, also used for the browser bar (`theme-color`) while it plays. |
| `build` | `1500` | ms from the start of the choreography to the hand-over. Match it to `marca.css`. |
| `assets` | `[]` | Images the art needs. The intro starts only once they are decoded. Preload them in `<head>`. |
| `fonts` | `[]` | Fonts the art needs, as `document.fonts.load()` strings, e.g. `'700 1em Pop'`. |
| `exit` | `{ type: 'fade', duration: 700 }` | `fade`: the background fades. `tide`: the background slides down; add an `svg.tide-edge` inside `.intro-bg` for a wavy edge. |
| `reveal` | none | Selector of the menu elements that settle in during the exit (only those on screen animate). |
| `maxWait` | `900` | ms to wait for assets and fonts. Past it the connection is slow: skip the intro. |
| `bootWait` | `600` | ms the choreography waits for the page's own scripts (DOMContentLoaded) once assets are ready. |
| `failsafe` | `4500` | ms after which the overlay is removed no matter what. |

## Hand-over attributes

Put these on elements of the art. During the exit each one flies to its counterpart in the header.

- `data-to="selector"`: the element it lands on.
- `data-to-text`: land on the target's own text, so a word lands letter for letter on the header's word.
- `data-to-box="x y w h W H"`: the element shows the region (x, y, w, h) of an image of size W x H
  that the target draws (for example an icon cut out of a full logo).
- `data-hide="selector"`: what stays hidden until the flight lands (default: the target).

## Behavior

- Plays on the first visit of each browser-tab session. A reload, a category, a product, the cart,
  coming back from WhatsApp: nothing replays it.
- Never plays on the admin panel (`#panel`).
- `?previewLoader=true` replays it on demand, for reviews.
- A tap, a key or a scroll skips straight to the hand-over.
- `prefers-reduced-motion`: no movement. The full logo shows briefly, then fades.
- Total time about 2.2 s: build 1.4 to 1.5 s, exit 0.55 to 0.75 s.

## A new brand

1. Draw the logo as layers you can animate: SVG strokes for line art (`stroke-dasharray` drawing),
   or a sprite atlas of raster pieces positioned in % of the logo.
2. Write `marca.css`: the art's size, then its keyframes under `.intro-play`, so nothing moves before
   the gate says play. Give every animation `both` fill, and keep the resting state as the final logo,
   so the logo shows complete when animations are off.
3. Mark the logo pieces with `data-to` so they land on the header's logo.
4. Set the config, then review it with `?previewLoader=true` at 320, 390 and 1440 px, with reduced motion on,
   and on a real phone.
