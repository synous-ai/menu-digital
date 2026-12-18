# Cómo sumar otra pastelería

## Ficha que prepara Cielo

| Campo | Qué anotar |
|---|---|
| Identidad | Nombre comercial, ciudad, Instagram, logo, portada, paleta y estilo de imágenes. |
| Canal | WhatsApp internacional a validar por la titular. En la muestra se usa la simulación. |
| Local o emprendimiento | Definir si se publica la dirección. Si trabaja desde su casa, usar zona aproximada o retiro a coordinar salvo autorización. |
| Catálogo | Archivo propio, fecha, categorías, fotos autorizadas, nombres, precios, presentaciones y opciones. |
| Condiciones | Horarios, días sin atención, retiros, anticipación, seña, descuento y excepciones. Lo desconocido queda a confirmar. |
| Entrega | Correo de la titular, revisión del surtido y autorización de publicación. |
| Seguimiento | Último contacto, siguiente acción y responsable. Información interna de Eleva. |

## Preparar los datos

Con una exportación del mismo formato que Etiopía, en la raíz de Eleva, usá un directorio de salida nuevo.

```sh
python tools/preparar_catalogo.py catalogo.zip prospectos/mi-pasteleria --slug mi-pasteleria
```

El archivo ZIP debe contener un único items.json con business e items. El preparador espera id, title, description, price, collection, collections, image e images con rutas relativas. Genera catalogo.json, revision.json e img/ dentro del destino. Acepta pesos en formato argentino como $ 57.000,00. Si recibe un importe dudoso lo señala para revisar. Las fotos de otros clientes no se reutilizan.

El script procesa archivos locales sin conexión a WhatsApp. Su salida es un borrador de datos. El sistema de administración que los convierte en cartas aún tiene que desarrollarse. Para otro formato o una carga manual, normalizá primero los datos con el mismo contrato. Usá datos/negocio-prueba.json como ejemplo estructural y reemplazá todas las referencias ficticias.

## Prompt para preparar un prospecto nuevo

> Leé CLAUDE.md, ESTADO.md y docs/Alta_de_negocio.md. Prepará una muestra independiente para [nombre], con identidad [estilo] y el material de [carpeta]. Reservá [slug] como identificador. Primero validá qué está implementado. Si todavía no hay consola, prepará el borrador local y conectalo al mismo adaptador configurable del producto en desarrollo. Usá la estructura de navegación de Etiopía con la nueva marca y los datos propios del prospecto. Conservá intacta la muestra original. Si faltan precios, indicá consulta. Si faltan condiciones, señalalas para revisión. Verificá que ninguna foto, promoción, dirección, favorito, carrito ni número de contacto pase entre negocios. Dejá el envío simulado y entregá el recorrido para verlo en local junto con las preguntas que necesita resolver Cielo.

## Cuando el negocio acepta

Conservá el mismo identificador y contenido. Verificá su autorización de uso, contacto y reglas comerciales. Invitá al titular a través del sistema una vez que esté integrado y autorizado. Confirmá que puede entrar, recuperar la cuenta, cambiar precio y foto, pausar y volver a publicar. La URL pública permanente y el QR se generan luego de la aprobación. El acceso de asistencia se otorga por tiempo limitado y queda registrado.
