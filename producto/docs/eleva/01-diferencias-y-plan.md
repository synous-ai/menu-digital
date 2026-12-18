# Eleva · Diferencias entre la demo y la base Comanda, y plan de las fases 0 a 2

Fecha: 17/12/2026 · Rama `eleva/mvp` sobre Comanda `ca75b4ec4c29ab0710d09c437ee7b44e1251053c` (MIT, Sebastian Sotomontes).

## Fase 0 · Resultado de la base sin tocar

| Control | Resultado observado |
|---|---|
| `npm ci` | 197 paquetes. Scripts de instalación solo en esbuild y fsevents. Avisos de paquetes deprecados de exceljs, sin forzar actualizaciones. |
| `npm test` | 272/272 en verde (unos 100 s en Windows). |
| `next build` | Exit 0. 45 rutas. |
| Arranque con base descartable | Crea el negocio «El Antojo» (`/m/demo`) y la cuenta `demo@comanda.test`. Con base local y sin `ADMIN_EMAILS` esa cuenta **es administradora**. |
| `/registro` | Abierto al público por defecto (`ALLOW_SIGNUP`). Cualquiera crea un comercio. |
| Rutas | `/`, `/m/demo`, `/entrar` 200. `/panel` y `/admin` redirigen a `/entrar` sin sesión. |

## Diferencias entre la demo y Comanda

| Tema | Demo (`demo/`) | Comanda | Decisión para Eleva |
|---|---|---|---|
| Dueño y negocio | Sin cuentas | `businesses.owner_id` único y con borrado en cascada desde `users` | Membresías `owner`/`editor`, rol de plataforma aparte, `owner_id` opcional y sin cascada |
| Precio | Pesos enteros, `null` = consultar | `price_cents not null >= 0` | `price_mode fixed/quote` con CHECK: fixed exige > 0, quote exige NULL |
| Presentaciones | Pares agrupados por posición del arreglo (`siblings`) | Un producto con opciones | Un registro por presentación + `group_key` visual por negocio |
| Opciones | `[nombre, [elecciones]]` con texto | Grupos con ids, mín/máx y adicional en centavos | Se reusa `options.ts` de Comanda |
| Destacados, textos, dirección, promo | Fijos en HTML/JS | Banners y perfil | Configuración por negocio (`businesses.profile` JSON validado) |
| Tema | CSS con variables | Tailwind fijo | Variables de tema por negocio inyectadas en la carta; CSS portado de la demo |
| Publicación | localStorage | Cambios en vivo | Borrador en tablas + revisión publicada inmutable (`catalog_revisions`) |
| Pedido | Texto para copiar | Pedido guardado + WhatsApp | Solo consulta: el servidor recalcula y arma el texto; en demo solo vista previa y copia |
| Descuento efectivo | 10 % fijo | Cupones | `discount_bps` por negocio, con bandera de demo/aprobado |
| Imágenes | Archivos estáticos | `bytea` en `images`, ruta pública sin control | Se mantiene `bytea`; `/img/[id]` valida estado del negocio o membresía |
| Funciones ajenas | — | Juegos ocultos (SecretTap), planes, pagos, cupones, domicilios, seguimiento público | Se quitan las rutas, acciones y la UI. Se conservan módulos puros y sus pruebas originales |

## Plan

1. Dominio puro y probado sin navegador: precios en centavos, consulta, mensaje, retiro, contrato de catálogo e importación.
2. Migraciones versionadas (`schema_migrations`) sobre el esquema de Comanda, transaccionales, probadas con base vacía y con datos de Comanda existentes.
3. Capa de datos con `business_id` en cada consulta, control de versión optimista y publicación por revisión.
4. Importador `npm run eleva:importar -- --business --input --dry-run`, idempotente por `(business_id, external_source, external_id)`.
5. Carta `/m/[slug]` con los componentes de la demo, panel `/panel/[slug]` con «Cambiar precio», «Pausar» y «Ver carta», y `/admin` solo para operadores.
6. Pruebas de integración con PGlite en memoria y verificación en navegador con dos sesiones.
