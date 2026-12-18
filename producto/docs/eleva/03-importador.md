# Importador de catálogos

Carga o actualiza la carta de un negocio a partir de un JSON normalizado (el que genera `tools/preparar_catalogo.py`), un perfil opcional y una carpeta de fotos.

```powershell
cd producto
npm run eleva:importar -- --business etiopia-pinamar --input ..\datos\etiopia.normalizado.json --perfil ..\datos\etiopia.perfil.json --assets ..\demo --dry-run
```

| Opción | Uso |
|---|---|
| `--business` | Slug del negocio. Tiene que coincidir con el `slug` del archivo. |
| `--input` | JSON normalizado, versión 1. Hasta 5 MB. |
| `--perfil` | Opcional. Textos, horarios de retiro, descuento, categorías con ícono, destacados y orden. |
| `--assets` | Carpeta de la que se leen las fotos. Sin ella, se importa sin fotos. |
| `--source` | Origen de los ids externos (por defecto `kit`). |
| `--dry-run` | Ejecuta todo y revierte. El informe muestra exactamente lo que haría. |

## Qué garantiza

- Valida el archivo completo antes de tocar la base: versión, moneda ARS, `es-AR`, zona horaria, precios (fijo mayor que 0 o a consultar sin importe), opciones y destacados.
- Las rutas de las fotos tienen que ser relativas y quedar dentro de `--assets`. Se rechazan rutas absolutas, `..`, `\`, esquemas y enlaces que salgan de la carpeta. Nunca se siguen enlaces ni instrucciones del archivo.
- Repetirla no duplica nada: la clave es `(negocio, origen, id externo)`. Si no hay cambios, no abre una versión nueva del borrador.
- Nunca borra productos. Lo que falta en el archivo se informa como «ya no figura».
- Si la dueña editó un campo en el panel (precio, nombre, descripción, foto o disponibilidad), se conserva y se informa como conflicto.
- Un posible renombre (mismo título y presentación) se informa para revisarlo a mano.
- Queda un registro en `import_runs` con el hash SHA-256 del archivo y el informe.

## Contrato del perfil

Ver `datos/etiopia.perfil.json` y `datos/negocio-prueba.perfil.json`. Los íconos tienen que existir en `src/eleva/ui/icon-paths.ts`. Los enlaces de mapas tienen que ser https.
