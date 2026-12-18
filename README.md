# Eleva · Web de Etiopía y proyecto para Claude Code

## Abrí la web

Hacé doble clic en demo/index.html en tu computadora. Para probar el editor, agregá `#panel` al final de esa dirección. Si tu navegador limita el almacenamiento al abrir archivos locales, iniciá la demo con Node como se indica abajo.

## Catálogos publicados

| Dirección | Catálogo | Carpeta |
|---|---|---|
| https://menu-digital-psi-wheat.vercel.app/ y /etiopia | Etiopía | prototipo/ |
| https://menu-digital-psi-wheat.vercel.app/sol-libera/ | Sol Libera (beta) | prototipo/sol-libera/ |

Sol Libera se desarrolla en la rama `sol-libera` (código, tests y herramientas). Para publicar un cambio, copiá su `prototipo/` a `prototipo/sol-libera/` en esta rama. Las rutas están en `vercel.json`.

## Abrí el proyecto

1. Descomprimí el ZIP completo. En VS Code elegí **Archivo → Abrir carpeta → Eleva**, la que contiene CLAUDE.md.
2. Con Node.js 20.9 o posterior, ejecutá `npm run dev` en la terminal de esa carpeta. No hace falta instalar paquetes para esta demostración.
3. Abrí [la carta](http://127.0.0.1:4173/) y [el panel](http://127.0.0.1:4173/#panel). Para parar el servidor, usá Ctrl+C. Con `npm test` se verifican el catálogo y los cálculos. Para el importador usá `python tools/test_preparar_catalogo.py` con Python 3.10 o posterior. En Windows podés usar py en lugar de python.
4. Iniciá Claude Code en esa misma carpeta y pegá el texto del siguiente bloque.

## Primer mensaje para Claude

> Leé CLAUDE.md, ESTADO.md y Prompt_Eleva_Claude.md completos. Revisá la web que ya está en demo/ y conservá su diseño y recorrido móvil. Implementá las fases 0 a 2 en producto/. Quiero ver dos negocios independientes, cada uno con login y edición persistente de su propia carta, y una cuenta de Cielo que administre ambos. Usá la Pavlova para probar todo el recorrido y la Chocotorta para verificar el aislamiento. Mantené WhatsApp y correo simulados. Ejecutá las pruebas, actualizá ESTADO.md y dejame los comandos para levantarlo en Windows. Avanzá con código y verificaciones.

## Qué recibiste

| Ruta | Contenido |
|---|---|
| demo/ | Referencia original de la web, el panel local, fotos optimizadas, fuentes e iconos. |
| datos/ | Catálogo de Etiopía ya depurado y segundo comercio ficticio para pruebas. |
| Prompt_Eleva_Claude.md | Especificación técnica, etapas, reglas y pruebas de aceptación. |
| CLAUDE.md y ESTADO.md | Contexto y avance para retomar el desarrollo entre sesiones. |
| docs/ | Investigación, decisiones de producto, guion de presentación y alta del siguiente prospecto. |
| tools/ | Servidor estático local, preparador de ZIP y pruebas. |

**Separá la demostración del producto real.** El panel de esta web guarda cambios en el navegador donde se hicieron. El carrito genera texto para copiar. El proyecto de servidor y sus cuentas se construyen siguiendo las instrucciones. Comanda se obtiene durante esa implementación. El ZIP incluye el código de la demo y el material de trabajo de Eleva.

Para enviarle una muestra a un cliente, usá la versión de demostración o una grabación. El paquete de desarrollo incluye información de trabajo interna. Conservá las licencias de demo/type/ y mantené el material de cada marca en un ámbito privado hasta tener su autorización de publicación.
