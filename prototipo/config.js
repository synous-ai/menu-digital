// Business configuration for this catalog. Everything that changes from one
// pastry shop to another lives here: identity, theme, channels, days, money,
// categories and their inquiry fields, featured products and copy.
// Answers that start with a color read "en rosa y oro"; anything else is a theme ("con temática de abejitas").
const COLOR = /^(rosa|rosado|rosada|blanco|blanca|negro|negra|rojo|roja|azul|celeste|verde|amarillo|violeta|lila|dorado|dorada|oro|plateado|plata|naranja|fucsia|pastel|beige|nude|turquesa|gris|marr[oó]n|bord[oó]|crema|tonos|colores)\b/i
const SHOP = {
  // Storage namespace: cart, favorites and panel edits never mix with other catalogs.
  ns: 'sol-libera:beta1',
  name: 'Sol Libera',
  // Who the customer greets in the message.
  greet: 'Sol',
  descriptor: 'Pastelería',
  city: 'Córdoba capital',
  tagline: 'Pastelería clásica y personalizada en Córdoba capital.',
  logo: 'img/marca/logo.webp',
  logoRatio: 505 / 336,
  locale: 'es-AR',
  currency: 'ARS',
  timezone: 'America/Argentina/Cordoba',
  // Days only: opening hours are not confirmed yet and are not pickup slots.
  days: 'Lunes a sábados',
  // Public URL of the catalog, used by the printable QR. Swap it for Sol's own domain when there is one.
  publicUrl: 'https://menu-digital-psi-wheat.vercel.app/sol-libera/',
  instagram: { url: 'https://www.instagram.com/sol.libera/', handle: '@sol.libera' },
  whatsapp: {
    // E.164 digits without "+", taken from Sol's own WhatsApp short link.
    number: '5493512163434',
    verified: true,
    // Generic "write to us" text; the cart builds its own detailed message.
    hello: '¡Hola, Sol! Quiero más info para hacerte un pedido de pastelería ❤️',
  },
  // Opens WhatsApp with the order message. With false the cart only offers "Copiar mensaje".
  ordering_enabled: true,
  express: true,
  theme: {
    ink: '#39252E',        // main text
    brand: '#8C445A',      // bordó: primary buttons, selection, prices, details
    brandDeep: '#74364A',  // pressed / hover
    mint: '#88C8B0',
    rose: '#F6A7AC',
    peach: '#F7C894',
    paper: '#FFFAF6',      // reading background
    cover: '#FCE7E6',      // hero background
    pale: '#F9E3E5',
    soft: '#F7EFEC',
    mute: '#765C66',
    line: '#EBDCDD',
    ticker: '#C9E8DB',
    footer: '#EAF5F0',
  },
  ticker: [
    ['CalendarDays', 'Pedidos de lunes a sábados · Córdoba capital'],
    ['Zap', '¿Lo necesitás pronto? Consultá por un pedido express'],
    ['Cake', 'Tortas personalizadas para tu festejo'],
    ['MessageCircle', 'Pedidos por WhatsApp o mensaje directo'],
  ],
  // Hero slides, in order. Paused products are skipped automatically.
  featured: [
    { id: 'corazon', eyebrow: 'Para tu cumple', icon: 'Cake' },
    { id: 'bandeja-surtida', eyebrow: 'Para compartir', icon: 'CakeSlice' },
    { id: 'box-sorpresa', eyebrow: 'Para regalar', icon: 'Gift' },
  ],
  categories: [
    { name: 'Tortas', icon: 'Cake', fields: ['personas', 'tema', 'frase'], refPhoto: true },
    { name: 'Infantiles', icon: 'PartyPopper', fields: ['nombre', 'edad', 'personas', 'tema'], refPhoto: true },
    { name: 'Tartas y postres', icon: 'ChartPie', fields: ['personas'] },
    { name: 'Para regalar', icon: 'Gift', fields: ['ocasion', 'dedicatoria'] },
    // Sweet bites are sold by the box: the quantity stepper sets how many boxes.
    { name: 'Bocados dulces', icon: 'Cookie', fields: ['colores'], refPhoto: true },
  ],
  // Inquiry fields. All optional: the customer completes only what they know.
  fields: {
    personas: { brief: v => v + (v === 1 ? ' persona' : ' personas'), label: '¿Cuántas personas?', type: 'number', min: 1, max: 300, placeholder: 'Ej.: 12', say: v => `Somos ${v} ${v === 1 ? 'persona' : 'personas'}.` },
    tema: { brief: v => v, label: 'Temática o colores', type: 'text', max: 80, placeholder: 'Ej.: rosa y oro', say: v => `Me gustaría ${/^(en|con|de|del|tipo|estilo|temática)\s/i.test(v) ? '' : COLOR.test(v) ? 'en ' : 'con temática de '}${v}` },
    frase: { brief: v => 'Frase «' + v + '»', label: 'Frase para la torta', type: 'text', max: 60, placeholder: 'Ej.: Feliz cumple, Cami', say: v => `con la frase «${v}»` },
    nombre: { brief: v => 'Nombre: ' + v, label: 'Nombre en la torta', type: 'text', max: 30, placeholder: 'Ej.: Isabella', say: v => `El nombre para la decoración es ${v}.` },
    edad: { brief: v => 'Número ' + v, label: 'Número o edad', type: 'number', min: 0, max: 120, placeholder: 'Ej.: 5', say: v => `Lleva el número ${v}.` },
    ocasion: {
      label: 'Ocasión', type: 'choice',
      options: [['cumple', 'Cumpleaños', 'un cumpleaños'], ['aniversario', 'Aniversario', 'un aniversario'], ['agradecer', 'Agradecimiento', 'agradecer'], ['nacimiento', 'Nacimiento', 'un nacimiento'], ['graduacion', 'Graduación', 'una graduación'], ['gusto', 'Para darme un gusto', 'darme un gusto']],
      brief: (v, text) => text,
      say: (v, phrase) => `Es para ${phrase}.`,
    },
    dedicatoria: { brief: v => 'Dedicatoria «' + v + '»', label: 'Dedicatoria', type: 'text', max: 120, placeholder: 'Ej.: Gracias por todo, ma', say: v => `Con la dedicatoria «${v}».` },
    colores: { brief: v => v, label: 'Colores o sabores', type: 'text', max: 80, placeholder: 'Ej.: rosa y oro', say: v => `Colores o sabores: ${v}.` },
  },
  // How each product is named inside the WhatsApp message. Falls back to «title».
  phrases: {
    corazon: 'una torta Corazón vintage',
    'frutos-rojos': 'una tarta de frutos rojos',
    'box-sorpresa': 'un box sorpresa',
    'cumple-abeja': 'una torta de abejita',
    'rectangular-floral': 'una torta rectangular con flores',
    macarons: 'una caja de 12 macarons',
    'torta-cerezas': 'una torta de cerecitas',
    'bandeja-surtida': 'una bandeja de postres',
    'mini-cumple': 'una mini torta en caja',
    cupcakes: 'una caja de 6 cupcakes con moños',
    'rosa-dorado': 'una torta Cumple en rosa y dorado',
    arcoiris: 'una torta Arcoíris de dos pisos',
    'tartas-fruta': 'una tarta con frutas y flores',
    'mini-carita': 'una tortita con carita',
    'rectangular-lazos': 'una torta rectangular con lazos',
    'paletas-corazon': 'una caja de 6 paletas de corazones',
    'dos-pisos': 'una torta de dos pisos con flores',
    frutillas: 'una torta con frutillas',
  },
  // Notes shown in a product's detail, below its description, keyed by product id.
  // The box disclaimer («Las fotos son de una edición anterior») already lives in its description, so none is needed today.
  notes: {},
  // Brand intro played by intro/gate.js and intro/intro.js: once per browser session, never on #panel.
  // Replay it with ?previewLoader=true. Set enabled: false to turn it off. Options: docs/brand-intro.md.
  intro: {
    key: 'sol-libera:beta1:intro',
    bg: '#FFFAF6',
    build: 1500,
    assets: ['img/intro/capas.webp'],
    exit: { type: 'tide', duration: 660 },
    reveal: '.hero, .titles, #cats .cat, #grid .item',
  },
}

// Apply the theme before the first paint (skipped when tests load this file in Node).
;(() => {
  if (typeof document === 'undefined') return
  const css = document.documentElement.style
  for (const [key, value] of Object.entries(SHOP.theme)) css.setProperty('--' + key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value)
})()
