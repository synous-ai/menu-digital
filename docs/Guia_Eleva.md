# Eleva · De una demostración a una carta autoadministrable

Guía para Cielo y Laureano · Primer caso, Etiopía Pinamar · 17 de diciembre de 2026

**Decisión de producto.** Mantengan una aplicación compartida para todas las pastelerías. Cada negocio tiene sus datos, su dirección web, su identidad visual y sus permisos. El trabajo de preparar una muestra se convierte en la configuración inicial del cliente cuando contrata. El éxito se mide cuando Cielo puede preparar la segunda marca sin que Laureano toque código.

## 1. Qué mostrar hoy

La [carta privada](https://etiopia-pinamar-demo.lastingkoala128.chatgpt.site) y el [panel de prueba](https://etiopia-pinamar-demo.lastingkoala128.chatgpt.site/#panel) están en la cuenta de Laureano. Para mostrarla sin esa sesión, la copia portable del kit abre en un navegador de escritorio. Descargá el HTML y abrilo en Chrome o Edge, fuera del visor de adjuntos. Al pie figura «Panel de prueba». En un teléfono es preferible una vista web o una grabación vertical. El soporte de archivos HTML locales y de su almacenamiento varía por navegador.

| Momento | Acción de Cielo | Qué comprueba Etiopía |
|---|---|---|
| 0–10 s | Mostrar la portada con la cheesecake y entrar en Tortas. | Reconoce su marca, su dirección y sus productos. |
| 10–25 s | Abrir la Pavlova de 20 cm y elegir el relleno. Agregar una unidad. | El cliente puede precisar qué quiere sin explicar todo por chat. |
| 25–40 s | Elegir retiro futuro, indicar efectivo y abrir la vista previa. | Ve el producto, el relleno, la fecha y los $51.300 estimados sobre $57.000. |
| 40–55 s | En el panel, buscar Pavlova, cambiar a 58000, guardar y volver a la carta. Después usar «Restaurar original». | Entiende cómo actualizaría un precio por su cuenta. |
| Cierre | «¿Qué te preguntan más seguido antes de encargar una torta? ¿Qué te gustaría que ya viniera resuelto en este mensaje?» | La respuesta define el siguiente ajuste. |

**Mensaje sugerido para acompañar un video o una muestra con acceso habilitado**

> ¡Holaa! 🥰 Te armé una prueba con los productos de Etiopía. Mirá cómo quedaría elegir el relleno de una Pavlova, pedirla para un día y recibir la consulta con todos los detalles juntos. También te muestro cómo podrías cambiar el precio vos misma desde el celu. ¿Qué dato te gustaría que te dejen sí o sí cuando te hacen un encargo?

La demo permite buscar, filtrar, ordenar, guardar favoritos, elegir opciones, armar un pedido y copiar su texto. En el panel se pueden cambiar nombre, descripción, foto y precio, pausar la presentación o restaurarla. Los cambios quedan en el navegador. La consulta se simula. Un pedido no queda enviado, reservado ni cobrado. El login, la publicación entre dispositivos, el acceso del equipo y la instalación desde el celular son la siguiente etapa. Presentalos como parte de la implementación.

## 2. Lo que conviene reutilizar

La investigación comparó el alcance y las licencias de proyectos públicos. Para Comanda también se revisaron el esquema, las opciones, la configuración, el flujo de WhatsApp y el acceso al panel. La revisión fue de código y documentación. Queda pendiente correr ese proyecto en un entorno limpio, probarlo con dos negocios y revisar las dependencias del commit elegido.

| Repositorio | A favor | Decisión para Eleva |
|---|---|---|
| [Softsoto/comanda](https://github.com/Softsoto/comanda) · [MIT](https://github.com/Softsoto/comanda/blob/main/LICENSE) | Carta por comercio, autenticación, panel del local y administración general, productos con opciones, imágenes, QR, pedidos y WhatsApp. Next.js, TypeScript y PostgreSQL. | **Primera elección.** Conservar la lógica útil y construir la experiencia visual con la demo como referencia. Desactivar funciones ajenas al piloto. |
| [mar-js/menu-wapp](https://github.com/mar-js/menu-wapp) · MIT | React, Vite y Supabase con autenticación, almacenamiento, carta por slug, carrito y QR. | Segunda opción si prefieren operar con Supabase. Validar aislamiento, administración de prospectos, variantes y permisos antes de adoptar. |
| [nuvia-ortiz/cafe-kit](https://github.com/nuvia-ortiz/cafe-kit) · MIT | Carta multiempresa, libSQL y edición visual con estilos predefinidos. | Mirar cómo edita el dueño y cómo cambia la marca. Adaptar localización y revisar el circuito de pedidos antes de usarlo como base. |
| [ildrm/atlas-qr-menu-service](https://github.com/ildrm/atlas-qr-menu-service) · MIT | QR, roles y gestión de varios comercios con Next.js, NestJS, PostgreSQL y colas. | Interesante si aparecen equipos y operaciones gastronómicas complejas. Para el piloto agrega servicios que operar. |
| [nextjs/saas-starter](https://github.com/nextjs/saas-starter) · MIT | Autenticación, gestión de equipos y estructura general de SaaS. | Alternativa si hay que rehacer el núcleo. Todavía habría que implementar toda la carta y las opciones. |
| [goncy/pency](https://github.com/goncy/pency) · [licencia del proyecto](https://github.com/goncy/pency/blob/master/LICENSE.md) | Referencia de experiencia para pedidos por WhatsApp. | La licencia CC BY-NC-SA 4.0 tiene una restricción comercial. Dejar fuera el código y los recursos salvo autorización específica. |

Usar una sola base. Conservar el texto de licencia y el aviso de copyright al reutilizar código MIT. Revisar la licencia en el commit efectivamente usado, las dependencias y los derechos de las fotos por separado. La maqueta entregada se hizo con el catálogo suministrado. El kit no incorpora el código de los repositorios comparados. Antes de difundir una carta pública, acordar el uso de las fotos y la marca.

### Los cambios importantes que aparecieron al mirar el código

Revisión de [Comanda en ca75b4e](https://github.com/Softsoto/comanda/tree/ca75b4ec4c29ab0710d09c437ee7b44e1251053c). Los enlaces siguientes apuntan a esa misma revisión.

| Hallazgo | Efecto en el proyecto | Acción |
|---|---|---|
| El [esquema](https://github.com/Softsoto/comanda/blob/ca75b4ec4c29ab0710d09c437ee7b44e1251053c/src/lib/schema.ts) exige que cada owner_id aparezca en un solo negocio y vincula la eliminación del negocio con la del usuario. | Una cuenta propietaria queda limitada a un negocio. Un alta apresurada terminaría con usuarios ficticios por cada demo. | Separar el rol de operador de Eleva de la propiedad de cada local. Preparar negocios en borrador sin dueño, dar acceso mediante membresías y proteger la eliminación. |
| El mismo esquema exige price_cents obligatorio y los renglones de pedidos también esperan importes. | Cinco registros de Etiopía llegarían sin precio. Poner cero falsearía el total. | Admitir precio fijo o consulta. Tratar la consulta como tal en la carta, el detalle, el mensaje, el historial y los reportes. |
| [Opciones](https://github.com/Softsoto/comanda/blob/ca75b4ec4c29ab0710d09c437ee7b44e1251053c/src/lib/options.ts) permite grupos con mínimo, máximo y precio adicional. | Sirve para rellenos o extras. Una torta de 16 cm y otra sin medida pueden tener precio, imagen o disponibilidad propios. | Mantener cada presentación como registro independiente. Agruparlas visualmente y dejar que el dueño confirme cómo se llaman. |
| La [configuración](https://github.com/Softsoto/comanda/blob/ca75b4ec4c29ab0710d09c437ee7b44e1251053c/src/lib/config.ts) incluye ARS y +54, con valores iniciales de Colombia. | Se pueden desfasar teléfono, moneda y agenda. | Guardar es-AR, ARS, +54 y America/Argentina/Buenos_Aires por negocio. Probar desde otro huso horario. |
| El [flujo original](https://github.com/Softsoto/comanda/blob/ca75b4ec4c29ab0710d09c437ee7b44e1251053c/README.md) puede registrar un pedido aunque el cliente nunca toque Enviar en WhatsApp. | El panel podría exagerar la cantidad de ventas. | Medir aperturas como intención. La pastelería confirma por separado la recepción y el estado del pedido. |
| El esquema guarda imágenes dentro de PostgreSQL. La [app](https://github.com/Softsoto/comanda/blob/ca75b4ec4c29ab0710d09c437ee7b44e1251053c/package.json) ya trae pruebas. | Se puede probar el flujo sin contratar otro proveedor de almacenamiento. | Mantener la solución inicialmente con límites, compresión, copia y restauración probada. Migrar si crecen tamaño o tiempo de respaldo. |

## 3. El sistema que vale la pena vender

| Quién lo usa | Entrada | Tareas centrales |
|---|---|---|
| Persona que compra | Carta pública por enlace o QR, sin cuenta | Explorar, elegir presentación y extras, armar consulta y abrir WhatsApp. |
| Pastelería | Panel móvil con login | Editar carta, gestionar disponibilidad y encargos, horarios, contacto, identidad, descuentos y publicación. |
| Cielo y el equipo | Consola interna | Crear muestras, importar, personalizar, compartir, convertir en cuenta, dar soporte y archivar. |

A la pastelería le corresponde un **gestor de carta**. El seguimiento comercial de Cielo puede resolverse con una lista privada de prospectos, etapa, próxima acción, fecha y responsable. Se puede sumar un historial de compradores si aparecen necesidades concretas de recompra o seguimiento. Eviten pedir datos personales para navegar.

### Un nuevo prospecto, de principio a fin

1. Cielo crea una ficha con nombre, Instagram, ciudad y próximo contacto. El sistema crea un negocio en borrador y reserva un slug único.
2. Selecciona una plantilla de pastelería, carga logo, portada y colores y elige los productos destacados. Si hay poco material, alcanza con una selección representativa de productos.
3. Carga un ZIP compatible o completa productos manualmente. Revisa categorías sugeridas, repetidos, precios y horarios. Una importación nunca publica por sí sola.
4. Abre la vista previa móvil y arma un pedido de prueba. Genera un enlace temporal y revocable. Los visitantes de esa muestra acceden solo a la carta. Para enseñar la edición se usa una sesión propia o un entorno aislado con datos descartables.
5. Si el negocio acepta, Cielo confirma la información, invita al titular a su correo y mantiene el mismo catálogo. El titular crea su contraseña y revisa la carta. Se habilitan el enlace público estable, el QR y el destino de WhatsApp una vez aprobados.
6. Si el negocio no avanza, se revoca el enlace y se archiva la ficha. Como política inicial, evalúen depurar el material de prospectos inactivos a los 30 días.

**Personalización escalable.** Guardar por negocio la paleta, tipografías habilitadas, logo, recorte de portada, orden de secciones, fotos, textos, promociones y destacados. La plantilla «Costa» toma el celeste, los trazos de ola y el azul oscuro de Etiopía. En otro negocio se elige otra identidad sin heredar fotos, número, promo ni texto de Etiopía. Reservar diseños especiales para bloques o plantillas reutilizables.

## 4. Control de datos de Etiopía

Fuentes directas del caso, ZIP entregado y captura de [Instagram](https://www.instagram.com/etiopiapinamar/). El teléfono se tomó del [enlace de catálogo](https://wa.me/c/5492254551534). El campo de teléfono del ZIP estaba vacío.

| Lo que encontramos | Cómo se resolvió en la demo |
|---|---|
| 53 artículos con foto y un logo | Se mantienen 53 referencias editables y 49 imágenes de producto distintas en la demo. Cuatro pares repiten la misma foto. 48 tarjetas porque cinco pares se presentan juntos. Se comprobó que están las fotos de Box desayuno y Brownie con nueces pese a dos avisos del exportador. |
| 48 con importe, cinco sin precio | Dos Red Velvet, dos Carrot Cake y Chajá quedan a consultar. Si se mezclan con productos de precio conocido, solo se muestra el parcial. El conteo de precios y el de tarjetas coinciden por casualidad. |
| 25 con la colección genérica como única referencia, ocho sin descripción | Se proponen nueve categorías para navegar. Se conservan el texto y las colecciones de origen en los datos. Faltan validaciones de surtido. |
| Chocotorta, Tiramisú, Balcarce, Red Velvet y Carrot Cake tienen pares que requieren revisión | Se presentan juntos con etiquetas a confirmar. No se deduplicaron ni se infirieron diámetros a partir del precio. La etiqueta 20D se mantiene hasta confirmar su significado. |
| Nueve artículos por encargo | Se identifican en la carta. El horario de 9 a 20 h publicado en el perfil se usa como referencia de retiro deseado, sujeto a confirmación. |
| Pavlova, box desayuno, pan dulce y pastafrola | Selectores de relleno, dos alfajores, variedad y dulce. Los cuatro sabores sugeridos del box provienen de los alfajores de la carta. Validar combinaciones, repetición y recargos. |
| 10 % en efectivo publicado en el perfil | La demo lo aplica sobre lo conocido a modo de ejemplo. En producción dejarlo inactivo hasta validar vigencia, exclusiones y acumulación. |

### Preguntas para activar el primer local

- ¿Qué representan las dos versiones de cada torta y qué tamaño, porciones y precio tiene cada una? ¿Cuáles quieren dejar a consulta?
- ¿Qué productos se consiguen en el día y cuánta anticipación requiere cada encargo? ¿Hay horarios de retiro especiales, días cerrados o seña?
- ¿Se pueden repetir los dos alfajores del desayuno? ¿Alguna elección cambia el precio? ¿Qué variedades siguen vigentes?
- ¿El descuento en efectivo alcanza a toda la carta? ¿Son correctos el número, la dirección y el horario? ¿Solo retiro o también envío?
- ¿Quién va a administrar la carta y con qué correo? ¿Se pueden publicar estas fotos y este logo?

## 5. Orden de construcción y criterio de salida

| Entrega | Trabajo | Se considera lista cuando… |
|---|---|---|
| A · Demostración, disponible | Carta móvil de Etiopía, pedido simulado y editor local. | Cielo puede mostrar la compra y un cambio de precio en menos de un minuto. |
| B · Base técnica | Verificar Comanda en local. Adaptar permisos, precio a consultar y visibilidad. Migrar la interfaz y los datos del kit al servidor. | Dos negocios de prueba se ven distintos. Un usuario nunca puede ver borradores ni cambiar fotos o precios del otro. |
| C · Operación de Cielo | Alta, importación revisable, personalización, enlace de muestra y conversión por invitación. | Cielo arma una segunda demo sin cambiar código ni desplegar otra app. |
| D · Primera venta operativa | Login, recuperación, edición desde celular, publicación, WhatsApp real tras validación y QR. | La dueña cambia un precio y se refleja en otro dispositivo. Un pedido se consulta sin inventar stock, importes ni ventas. |
| E · Instalación y continuidad | Panel instalable, tutorial breve, copias, auditoría y soporte. | Se prueba la instalación en dispositivos compatibles y se restaura una copia en un entorno aislado. |

**Cómo ofrecer el acompañamiento.** Incluir carga inicial, configuración y una capacitación corta con tres tareas reales. Una opción es acompañar los primeros 14 días y luego ofrecer gestión delegada de cambios como adicional. Acordar el alcance y plazo por escrito. Mantener la autogestión disponible. Los accesos de soporte son individuales, temporales y auditados.

**Criterios para no agrandar el piloto.** Posponer la app de tienda, cobros, facturación, delivery por zonas, CRM de consumidores, publicaciones automáticas, inventario de ingredientes y bots. Para el dueño alcanza un panel web móvil instalable como [PWA](https://nextjs.org/docs/app/guides/progressive-web-apps). La [instalación depende del navegador](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). En iPhone se puede guiar al usuario para agregarlo al inicio. Manejar cambios de precios y disponibilidad con conexión.

## 6. Cómo arrancar en el editor

Abrí la carpeta Eleva en el editor y consultá README.md. El sitio de referencia ya está separado en demo/ y se puede ejecutar sin instalar paquetes. La copia de un solo archivo se entrega por separado. El plan actualizado y las instrucciones para el agente están en Prompt_Eleva_Claude.md. El primer objetivo es probar la base en local, portar la carta y demostrar la edición persistente con dos comercios de prueba. Mantené los datos de prospectos fuera de repositorios públicos.
