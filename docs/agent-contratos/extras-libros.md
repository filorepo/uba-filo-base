# Extras — libros independientes

## Integración

Extras es una excepción explícita al onboarding académico: repo local `../extras`, ID del viewer `extras`, etiqueta Extras y un único atajo Libros (`__biblioteca__`). No integra el plan de carrera y no requiere código, cuatrimestre, programa, clases, exámenes ni Super Guía. El selector abre directamente el catálogo de libros; las rutas de los documentos conservan el ID `extras`.

Reutiliza `viewer/library.py`, `static/library_ui.js` y el lector existente para formatos agrupados por stem, búsqueda, portadas locales, índice Zen, comentarios, resaltados y audio. La persistencia de anotaciones vive en `extras/.meta/`; el audio conserva el caché compartido por repo/ruta/modo/generación. No introducir implementaciones paralelas de lectura.

## Incorporar libros

Ante «agregar un libro en Extras», seguir [AGENTS de Extras](../../../extras/AGENTS.md). Copiar el original a `extras/bibliografia/<autor_snake>/<titulo_snake>.pdf`; producir el Markdown fiel mediante `sk ocr <pdf> --mode fast` **sin `--use-llm`**, conservando el PDF original, paginación y assets. Marker realiza extracción/OCR local; puede requerir descargar modelos, lo que no equivale a enviar el libro a un servicio de generación.

Cotejar la extracción y añadir encabezados ATX reales según [markdown-indice-zen](markdown-indice-zen.md). Actualizar ambos índices y la ficha editorial en `.meta/library.json` (version 1, items por ruta relativa sin extensión, title/author). Estos metadatos identifican el libro; el índice navegable deriva de sus encabezados Markdown. No generar resúmenes, comentarios interpretativos, conceptos masivos ni audio sin pedido adicional.

## Verificación

Comprobar selector Extras, único atajo Libros, catálogo sin etiquetas académicas inventadas, PDF y MD agrupados, apertura del Markdown completo y capítulos presentes en el índice Zen. Las verificaciones de audio/anotaciones no deben consumir API ni modificar datos personales. Mantener los libros existentes, sus sidecars y cachés al incorporar nuevos.
