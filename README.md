# Sol Libera · Carta digital (beta)

Carta digital de **Sol Libera | Pastelería** (Córdoba capital). Sitio estático en JavaScript sin dependencias de ejecución ni paso de build: lo que está en `prototipo/` es exactamente lo que se publica.

Es una beta para mostrar: no tiene backend, no envía pedidos y los precios figuran como «Consultar precio».

## Uso local

Requiere Node 20.9 o superior.

```bash
npm install        # solo instala jsqr, que usan los tests del QR
npm run dev        # http://127.0.0.1:4174/
npm test           # 30 tests: datos, pedido y mensaje, almacenamiento, QR
npm run lint       # sintaxis, archivos referenciados, íconos, restos y configuración segura
```

- **Carta:** `http://127.0.0.1:4174/`
- **Panel (demo):** `http://127.0.0.1:4174/#panel`
- Otro puerto: `PORT=4180 npm run dev`. El servidor escucha solo en `127.0.0.1`.

## Publicación

Vercel publica la carpeta `prototipo/` tal cual (ver `vercel.json`: sin instalación ni build, con `noindex`). Cada push a la rama `sol-libera` genera una vista previa. Esta rama no se debe fusionar con `main`.

## Dónde se configura

Todo lo que cambia de un negocio a otro está en **`prototipo/config.js`**:

| Qué | Campo |
| --- | --- |
| Nombre, ciudad, días de pedido, textos del ticker | `name`, `city`, `days`, `ticker` |
| Colores de la marca | `theme` |
| Categorías y preguntas de cada una (personas, frase, dedicatoria…) | `categories`, `fields` |
| Productos destacados del inicio | `featured` |
| Instagram | `instagram` |
| WhatsApp y envío directo | `whatsapp.number`, `whatsapp.verified`, `ordering_enabled` |
| Dirección pública para el QR imprimible | `publicUrl` |
| Pedido express | `express` |

Mientras `ordering_enabled` sea `false` (o falte el número verificado), la carta arma el mensaje y ofrece **Copiar mensaje**, sin abrir WhatsApp. El QR del panel solo se genera con una dirección `https://` real; con `publicUrl` vacío muestra un aviso.

## Panel

`#panel` permite cambiar foto, nombre, descripción y precio (o dejarlo «a consultar»), pausar o reactivar productos, mostrarlos en el inicio y restaurar el original. **Los cambios se guardan solo en el navegador donde se hacen** (`localStorage`, bajo `sol-libera:beta1:`): no se sincronizan entre dispositivos ni modifican lo publicado.

## Reemplazar fotos o productos

Los productos están en `prototipo/data.js` y las fotos en `prototipo/img/productos/`. Para regenerarlos desde la carpeta de insumos (fotos originales y `sol-libera.json`):

```bash
pip install Pillow
python tools/preparar_sol.py "<ruta>/insumos"
```

El script recorta, comprime a WebP (640 y 1200 px), rehace logo y favicon y **sobrescribe `data.js`**. Después corré `npm test` y `npm run lint`.

## Datos que Sol tiene que validar antes de publicar de verdad

- Nombres y descripciones de los 18 productos.
- Autorización para usar cada foto (las del box sorpresa son de una edición anterior).
- Precios: hoy ninguno está cargado.
- Número de WhatsApp para recibir pedidos.
- Días y horarios de atención, anticipación mínima y condiciones del pedido express.
- Retiro, envío y formas de pago (la carta no promete ninguno).
- Dominio definitivo para el QR impreso.
