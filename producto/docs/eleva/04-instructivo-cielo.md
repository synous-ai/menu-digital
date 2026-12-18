# Instructivo breve para Cielo

Versión de prueba local. Todavía no hay consola para dar de alta negocios ni invitar personas: eso llega en la fase 3.

## Entrar

1. Laureano levanta la app en la computadora (ver README).
2. Abrí `http://127.0.0.1:3000/entrar` con tu correo de operadora. La clave está en `producto/data/eleva-cuentas-dev.txt` (ese archivo no se comparte ni va a Git).
3. Vas a ver «Tus cartas» con los dos negocios de prueba. Arriba tenés el enlace «Consola» con el listado general.

## Revisar una muestra

- «Ver carta» abre la carta tal como la vería el comercio. Mientras el negocio está en «Muestra», solo la ven personas con cuenta autorizada y las consultas son simuladas: nunca se envía un WhatsApp.
- Para mostrársela a la pastelería sin darle una cuenta, hace falta el enlace de muestra revocable (fase 3). Hasta entonces, mostrala desde tu sesión.

## Cambiar un precio, una foto o pausar un producto

1. En el panel del negocio, tocá «Cambiar precio» o «Pausar».
2. Guardá. El cambio queda en el borrador: aparece «Hay cambios sin publicar».
3. Revisalo con «Vista previa» y tocá «Publicar cambios». Desde ahí lo ve cualquier dispositivo autorizado.
4. Si dos personas editan el mismo producto a la vez, la segunda recibe un aviso de conflicto y tiene que recargar.

## Qué no hacer

- No compartas tus claves ni las de los titulares de prueba.
- No cargues fotos de un cliente en la carta de otro.
- No actives WhatsApp ni cambies un negocio a «En línea»: requiere la aprobación del comercio y la fase 4.
