# Estado de Eleva Cartas

Actualizado: 17/12/2026. Fases 0, 1 y 2 implementadas como **versión de prueba local**. No está lista para producción ni para entregar a un comercio.

## Origen y ubicación

- Base: Comanda `ca75b4ec4c29ab0710d09c437ee7b44e1251053c` (MIT), clonada en `producto/` con la rama `eleva/mvp`. El remoto se llama `upstream`. No se hizo push ni commit.
- `producto/` y `demo/` están fuera del Git de la raíz (ver `.gitignore`). `demo/` queda intacta como referencia.

## Qué cambió por fase

| Fase | Cambios |
|---|---|
| 0 | Se verificó la revisión. `npm ci` sin errores. Las 272 pruebas originales pasan. Build y humo de rutas correctos. Se corrigió una prueba del importador Python que fallaba en Windows (`tools/test_preparar_catalogo.py`). Diferencias y plan en `producto/docs/eleva/01-diferencias-y-plan.md`. |
| 1 | La carta de la demo se portó a componentes React tipados (`src/eleva/ui`) con su CSS acotado y tematizable. Reglas de dominio puras: dinero, presentaciones, opciones, consulta, retiro y mensaje. Perfiles `datos/etiopia.perfil.json` y `datos/negocio-prueba.perfil.json`. |
| 2 | Cuatro migraciones (membresías, perfil del negocio, catálogo con revisiones, operaciones). Accesos por negocio y rol de plataforma. Importador idempotente con CLI y `--dry-run`. Panel: lista, edición de precio, foto, pausa y publicación. Consola mínima `/admin`. Semilla de desarrollo y script de operadora. Se quitaron el alta pública, la cuenta de ejemplo, el juego oculto y la consola vieja de Comanda. |

## Pruebas ejecutadas (17/12/2026, en esta PC)

| Comando (desde `producto/`) | Resultado |
|---|---|
| `npm test` | 290 de 290 pasan (272 de Comanda y 18 de Eleva), unos 76 s. Repetido tras los arreglos de la revisión: 290 de 290. |
| `npm run eleva:test` | 18 de 18 (11 de dominio y 7 de integración sobre PGlite). |
| `npx tsc --noEmit -p .` | Sin errores. |
| `npx next build` | Correcto. |
| `npm test` en la raíz | 7 de 7. |
| `python tools/test_preparar_catalogo.py` en la raíz | 7 de 7. |
| `npm run eleva:semilla` dos veces sobre una base descartable | La primera crea todo. La segunda no cambia nada ni publica otra revisión (se corrigió un bug que la provocaba). |

No hay ESLint configurado en Comanda. Se usó `tsc --noUnusedLocals` sobre el código tocado.

## Casos de aceptación

«Navegador» significa comprobación manual con Chrome DevTools en sesiones aisladas (titular de Etiopía, operadora y titular del obrador), con el build de producción y una base descartable.

| Caso | Resultado observado | Cómo se comprueba | Abierto |
|---|---|---|---|
| Pavlova sin relleno | No deja agregar. Muestra «Elegí una opción de «Relleno».» | `eleva-domain.test.ts` y navegador | — |
| Pavlova con relleno y efectivo | $57.000, descuento $5.700, total $51.300. El total lo calcula el servidor, aun si el cliente manda otro precio. | `eleva-domain.test.ts`, navegador y POST manipulado a `/m/etiopia-pinamar/consulta` | — |
| Dos rellenos y uno repetido | Dos líneas; la repetida suma cantidad. | `eleva-domain.test.ts` | No probado en navegador. |
| Pavlova y Chajá | Parcial $51.300 y una unidad por cotizar. Solo Chajá: sin total numérico. | `eleva-domain.test.ts` | — |
| Carrot Cake sin precio o mixta | Nunca «Desde $0». Las pausadas no suman. | `eleva-domain.test.ts` y navegador (pausa en el obrador) | — |
| Fecha pasada, horario o plazo inválido | Errores legibles (422). Medianoche de Buenos Aires probada con otra zona. | `eleva-domain.test.ts` y POST manual | — |
| Mensaje con tildes, emojis y ampersand | El texto decodificado coincide. En demo no hay destino de WhatsApp (`whatsapp: null`). | `eleva-domain.test.ts` y navegador | — |
| Dos importaciones idénticas | 53 productos, 50 imágenes distintas, sin filas nuevas. | `eleva-db.test.ts` y semilla repetida | — |
| Precio editado por la dueña y reimportación | Conflicto informado; se conserva lo manual. | `eleva-db.test.ts` | Probado con el JSON, no con el ZIP original. |
| Dos dueños y operadora | La operadora ve ambos. El obrador recibe 404 en panel, edición, carta, borrador, consola y fotos de Etiopía. Una acción de guardado falsificada con un producto de Etiopía responde «Ese producto no existe en esta carta». La FK compuesta rechaza imágenes cruzadas. | `eleva-db.test.ts` y navegador | — |
| Precio, foto y pausa; reinicio; publicación | Pavlova a $61.500, publicada y vista en otra sesión; reinicio del servidor; restaurada a $57.000. Foto subida: WebP sin metadatos, `private, no-store` y 404 para otro comercio. La Chocotorta de Etiopía siguió en $46.800. El pedido guardado avisa «Cambió el precio de «Pavlova»» una sola vez. | `eleva-db.test.ts` y navegador | — |
| Cambios simultáneos | El segundo editor recibe conflicto. | `eleva-db.test.ts` | No probado en dos navegadores. |
| Búsqueda | «TIRAMISU», «chaja» y «  Budín  » encuentran resultados; «zzz» muestra el estado vacío. | Navegador | — |
| Diseño frente a `demo/` | Mismas medidas de encabezado, logo, hero, categorías, tarjetas y columnas (2, 2, 2, 2, 3 y 4) a 320, 360, 390, 430, 768 y 1440 px. Se corrigieron dos desvíos: el logo recortado y el botón «+». | Navegador, métricas de cajas lado a lado | No se probó con teclado abierto ni con textos largos. |
| 44 px, contraste AA y movimiento reducido | Áreas táctiles por pseudo-elemento; contraste de tinta y texto secundario ≥ 4,5 validado al importar el tema; regla `prefers-reduced-motion` incluida. | `parseTheme` en pruebas; CSS | Sin auditoría con herramienta. LCP, CLS e INP sin medir. |
| Fases 3, 4 y 5 | — | — | Fuera de esta ejecución. |

Sin automatizar: no hay pruebas de navegador (Playwright no está instalado). La cobertura con dos sesiones fue manual.

## Revisión con contexto fresco

Un revisor independiente leyó el código de accesos, acciones, imágenes, consulta e importador. No encontró fugas entre comercios. Se corrigieron sus hallazgos confirmados:

- Una reimportación sin `--assets`, o con una foto rechazada, borraba las fotos existentes. Ahora una foto ausente nunca reemplaza a la actual. Tiene prueba de regresión.
- Un id que no es UUID o una versión fuera de rango hacían fallar las acciones con un 500. Ahora responden «Ese producto no existe en esta carta».
- La foto de un guardado rechazado por conflicto quedaba huérfana. Ahora se guarda en la misma transacción. Verificado en la base: 0 huérfanas.
- La consulta respondía 500 ante un cuerpo `null` o `Origin: null`. Ahora responde 400 y 403.
- El contador de consultas sumaba muestras internas. Ahora cuenta solo cartas públicas.
- Un descuento de muestra se habría aplicado si un negocio pasaba a «en línea» sin republicar. Ahora la consulta lo ignora. Tiene prueba.
- Un pedido corrupto en el dispositivo podía romper la carta. Ahora se descartan las líneas mal formadas.
- Se quitaron restos sin uso de Comanda: la acción de correo de prueba por `ADMIN_EMAILS` y `requireBusiness`.

Quedan abiertos:

- `runMigrations` no toma un bloqueo: dos instancias arrancando a la vez sobre una base nueva podrían chocar.
- `src/lib/admin.ts` y `createAccount` siguen en el código, sin llamadores; solo los usan las pruebas originales.

## Hallazgo de la verificación

En la URL `…/producto/{id}#precio`, el clic emulado de DevTools caía sobre el formulario y no sobre «Guardar», porque el ancla desplaza la página. El mismo botón funciona con un clic real del navegador y con emulación táctil sin el ancla. Parece una limitación de la herramienta, pero conviene confirmarlo tocando «Cambiar precio» → «Guardar» en un celular real.

## Qué se puede mostrar y qué está simulado

- **Se puede mostrar:** la carta de Etiopía y la del obrador sintético desde una sesión autorizada, el armado de la consulta y la edición con publicación.
- **Simulado:** WhatsApp (solo vista previa y copiar) y correo (queda en archivos locales sin `SMTP_URL`).
- **Depende de confirmación comercial:** ver «Pendientes de Etiopía».

## Pendientes de Etiopía (sin confirmar)

- El 10 % en efectivo (cargado en modo `demo`; no se aplica a un negocio en línea sin aprobación).
- Precios de Red Velvet (2), Carrot cake (2) y Torta Chajá: quedan «a consultar».
- Presentaciones y anticipación marcadas «a confirmar» en el panel.
- Horario de retiro (9 a 20 h, todos los días) y número de WhatsApp: no verificados.
- Autorización para usar sus fotos fuera de la muestra.

## Riesgos y bloqueos

- `.env.example` no se pudo crear: las reglas de la sesión bloquean leer o editar `.env*`. Las variables están documentadas en `producto/README.md`.
- PostgreSQL externo tiene que ser 15 o posterior.
- Sin enlaces de muestra revocables, invitaciones ni activación: no hay forma de que la pastelería vea la carta sin una cuenta.

## Comandos en Windows

```powershell
cd "d:\Laureano\Desktop\2. Synous AI\Clientes\Catalogo Digital\Eleva\producto"
npm ci
npm run eleva:semilla
npm run build
npm start          # http://127.0.0.1:3000/entrar ; claves en data\eleva-cuentas-dev.txt
npm test
```

Base descartable: `$env:DATA_DIR="C:\ruta\temporal"` antes de la semilla y de `npm start`.

## Documentación

- `producto/README.md`: arranque, comandos y variables.
- `producto/docs/eleva/02-decisiones-tecnicas.md`.
- `producto/docs/eleva/03-importador.md`.
- `producto/docs/eleva/04-instructivo-cielo.md`.
- Fuentes y licencias: DM Sans y Poppins (SIL OFL, en `producto/public/fonts`) e íconos Lucide (ISC, `src/eleva/ui/LUCIDE-LICENSE.txt`). Fotos de Etiopía: solo locales, sin subir a ningún repositorio.

## Carta estática `prototipo/`: intro de marca (18/12/2026)

- Animación de entrada «Amanecer en la orilla»: el ícono se dibuja en trazos SVG (cuenco, olas, cresta), el sol sale detrás de las olas, aparecen los rayos y la palabra; después el ícono y la palabra vuelan al logo del header mientras la marea baja y la carta aparece de arriba abajo. Unos 2,2 s.
- Archivos: `prototipo/intro/` (`gate.js`, `intro.js` e `intro.css` son genéricos e idénticos a los de Sol Libera; `marca.css` es de Etiopía; y la guía para adaptarla a otro cliente quedó en `docs/brand-intro.md`, fuera de lo publicado) y `prototipo/index.html` (precarga de Poppins, config `window.INTRO`, el markup `#intro` y los dos scripts).
- Una vez por sesión del navegador (`sessionStorage`, clave `etio:v1:intro`); nunca en `#panel`; `?previewLoader=true` la repite. Un toque la saltea. Con movimiento reducido solo hay un fundido.
- Pruebas (en esta PC, Chrome headless): fotogramas a 320, 360, 390, 768, 844 × 390 y 1440 px; aterrizaje en el header con error menor a 1 px; sin repetición al recargar; nada en `#panel`; red lenta (Slow 3G + CPU ×4) y salto con toque; sin errores de consola; frame más largo 50 ms con CPU ×6. `npm test` 7/7.
- Probarla: `python -m http.server 4175 --bind 127.0.0.1 -d prototipo` y abrir `http://127.0.0.1:4175/?previewLoader=true` (`npm run dev` sirve `demo/`, no `prototipo/`).
- **Sol Libera tiene la misma intro** (`prototipo/sol-libera/intro/`, config `SHOP.intro` en `config.js`, capas del logo en `img/intro/capas.webp`): mismo motor, mismo vuelo del logo al header y misma salida con la onda que baja. Lo propio de la marca es el dibujo (batidor, lettering y flores) y los colores. Clave de sesión `sol-libera:beta1:intro`; se repite con `/sol-libera/?previewLoader=true`. Probada en Chrome headless a 320, 390 y 1440 px y con movimiento reducido: aterrizaje con error de alrededor de 1 px, sin errores de consola y sin repetición al recargar.
- Las dos cartas volvieron a los filtros de categorías anteriores (se deshizo el botón «Filtros» de mobile).
- Riesgo: falta probarla en un iPhone y un Android reales (navegadores de Instagram y WhatsApp incluidos).

## Próximo paso

Fase 3 · Consola de Cielo: alta de negocio desde la interfaz, enlace de muestra revocable y con vencimiento (`preview_links`), invitación de un solo uso para el titular (`invitations`) y prueba de navegador automatizada con dos contextos. Antes de empezar, confirmar en un celular real el guardado desde «Cambiar precio».
