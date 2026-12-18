# Eleva Cartas

Construimos una sola plataforma para que Cielo prepare y convierta muestras de pastelerías. La primera es Etiopía Pinamar. Laureano quiere conservar la experiencia móvil de la referencia y terminar con una aplicación que admita nuevas marcas sin duplicar la base.

## Contexto de trabajo

- Leé ESTADO.md y Prompt_Eleva_Claude.md al empezar. El documento largo es la especificación de implementación. docs/Guia_Eleva.md aporta la investigación y el contexto comercial. docs/Alta_de_negocio.md contiene el procedimiento para otro cliente.
- La carpeta demo/ contiene la web de referencia antes de la integración. Conservá la copia para comparar. El nuevo producto se desarrolla en producto/ y tiene sus propios scripts y configuración. Evitá sobrescribir trabajo que ya exista.
- Desde la raíz, npm run dev sirve únicamente demo/ en http://127.0.0.1:4173/. El panel de muestra vive en /#panel. npm test ejecuta pruebas de referencia. En producto/ ejecutá además las verificaciones específicas de esa aplicación.
- Los datos visuales de demo/data.js están en pesos. Los dos JSON de datos/ guardan centavos. Los cinco importes faltantes del primer negocio se tratan como consulta. Mantené cada artículo original identificable. No asumas medidas ni condiciones sin confirmar.
- En una instalación nueva ejecutá las fases 0 a 2 del prompt. Si ya están completas continuá con la primera tarea pendiente. La interfaz pública tiene prioridad visual. El aislamiento entre comercios, la persistencia y la autenticación son condiciones para entregar.
- Usá recursos y cuentas de prueba. Mantené las comunicaciones simuladas, los datos locales, los secretos fuera del repo y las funciones externas apagadas hasta que se autorice una activación específica.
- Actualizá ESTADO.md al terminar con pruebas, comandos, riesgos y siguiente paso. Explicá el resultado en español argentino.
