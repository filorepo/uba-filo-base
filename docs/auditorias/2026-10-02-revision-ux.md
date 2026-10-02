# Revisión de UX y funcionamiento — 02/10/2026

Revisión de los siete incrementos contra el pedido original, el plan y los problemas concretos reportados por Juan. Implementada en el viewer existente, conservando los documentos y los flujos de lectura, práctica y audio.

## Correcciones

| Pantalla / problema | Resultado |
| --- | --- |
| HOME / Retomar | El título de la lectura es grande y en negrita. Cronograma, administración e índices no reemplazan la lectura que se estaba siguiendo. |
| Parcial activo | Selector explícito en HOME, persistente por materia. Se distingue del parcial visitado en Exámenes. Sin elección manual se toma la próxima evaluación: segundo parcial de Antigua, 31/10/2026. |
| HOME / tres columnas | Fichas, anotaciones y calendario quedan visibles, apilados y a ancho completo. |
| Progreso | Distribución de estados y cantidades de lecturas, práctica separada y actividad opcional. Incluye listas legacy por etiquetas: ya no informa 0/0 cuando sí hay materiales. Sin porcentaje obligatorio cuando falta alcance confirmado. Historial de diez, filtros de modalidad/ayuda y notas ausentes conservadas; cero sigue siendo una nota válida. |
| Super Guía | Buscador e índice compactos, botones coherentes y respuestas inicialmente ocultas. La corrección editorial se habilita desde Opciones; se elimina el ambiguo “Revisar clave” del flujo principal. Se conserva el lector, las preguntas y la revisión con diff/conflictos. |
| TODO | Lista completa, incluidas tareas terminadas. Añadir queda en el flujo normal. Priorizar es una acción secundaria explícita; HOME sólo muestra prioridades cuando existen. |
| Cronograma | Se elimina la inyección de autores en documentos administrativos. Las apariciones siguen funcionando dentro del material de estudio. |
| Cursada | Tema significativo de la clase, fecha, apunte, notas y grabación. Buscar/tipo/fecha funcionan; Quitar filtros sólo aparece cuando corresponde. Índice original accesible. |
| TPs | Tarjetas con jerarquía, fechas, estado original, carácter optativo y enlaces directos a desarrollo y consigna. |
| Recursos | Búsqueda por título, tema y ruta, tolerando acentos. Tipos y parciales derivan de opciones reales. Tarjetas clicables. Añadir material reemplaza la acción confusa de registro y mantiene revisión antes de guardar. |
| Exámenes | Lecturas primero, encabezado conciso, texto neutral y contraste comprobado en ambos temas. Colores de estado quedan como indicación lateral. Pestañas accesibles con teclado. |
| Repaso | Se denomina “Repaso de comentarios”, explica qué hace y cómo empezar. Autoevaluación voluntaria y respuestas ocultas hasta revelar. |
| Bibliografía | Tarjetas enteras clicables, formatos independientes y filtros alineados. 26 asociaciones exactas de libros a portadas de internet, con enlace de procedencia. Si no hay portada disponible, vista del PDF local cuando existe; título visible durante carga o fallos. |
| Prompts | Nombres de acciones comprensibles y texto editable como foco. JSON, restauración y prueba con fragmento son secundarios. Se conservan validación, previsualización, revisión de cambios y recuperación ante conflictos. |
| Menú izquierdo | Barra de scroll oculta en menú expandido y colapsado, manteniendo desplazamiento con rueda, trackpad y teclado. |
| Navegación rápida | La carga de anotaciones comprueba que el lector sigue vigente después de esperar. No consulta un documento nulo ni muestra errores de una lectura abandonada. |

## Portadas

Catálogo curado: `viewer/book_covers.json`. Las coincidencias se revisaron por título y autor y se asignaron a rutas exactas; se descartaron resultados de otros libros o volúmenes. Imágenes enlazadas al servidor de Open Library según su [Covers API](https://openlibrary.org/dev/docs/api/covers), con procedencia por obra. Una imagen puede pertenecer a otra edición del mismo libro; no certifica la edición del archivo local. No se descargó un paquete de imágenes ni se tocaron PDFs/Markdown.

Las miniaturas locales requieren `pdftoppm`, disponible en esta máquina. Se almacenan en el directorio temporal del sistema y se limitan a bibliografía pública. Un fallo remoto no impide abrir el texto. La excepción de imagen del mismo origen no habilita APIs a documentos HTML aislados.

## Verificación

- **169 pruebas Python** y **48 pruebas JavaScript** aprobadas.
- **370 comprobaciones de navegador** aprobadas en 11 suites: UX (88), organización (40), biblioteca/cursada/TPs/prompts (47), guía/repaso/cuaderno (30), comentarios múltiples (32), versiones de audio (23), autores y contenido rico (45), tablas (27), comentarios Zen (6), HTML aislado (13), aprendizaje escrito/oral (19).
- Las doce pantallas principales se comprobaron a 1440 y 390 px, en claro y oscuro, sin desbordamiento horizontal ni fallos de API/JavaScript. Contraste de títulos de lecturas de Exámenes ≥ 4,5:1. Portadas remotas comprobadas en el navegador, además de fallback y acciones de formato.
- Audio: usar caché existente, cancelar y generar una nueva versión siguen siendo decisiones distintas. Ninguna muestra o transcripción real se pagó durante QA; las rutas de proveedor y escrituras fueron interceptadas con fixtures.
- Comentarios, mapas, medios, conflictos de revisión, práctica oral simulada, teclado, un único lector y salida de Zen verificados.
- Sintaxis de módulos Python/JavaScript y `git diff --check` correctos.

Evidencias locales: `output/playwright/ux-results.json`, `ux-after-*.png`, `ux-mobile-*.png`, `ux-verified-library.png`, `rich-editor-*.png`. Son artefactos de QA, no contenido de la cursada.

## Integridad y límites

La comparación de 793 archivos protegidos dejó 792 idénticos, incluidos prompts, guías, anotaciones y audios. `uba-12001-historia-filo-antigua/.meta/reading_progress.json` recibió un cambio concurrente durante el trabajo; se conservó su versión actual y no se revirtió. Los tests de interfaz usan un navegador aislado y bloquean/interceptan escrituras reales.

La auditoría de contenido no detecta JSON inválido ni anotaciones huérfanas. Conserva cinco enlaces Markdown rotos preexistentes en fuentes de las materias, fuera de las correcciones de interfaz; no se reescribieron esos documentos como parte del rediseño. La comprobación de grabación/evaluación fue con fixtures, sin activar un micrófono real ni servicios pagos. Las portadas dependen de la disponibilidad de su servidor y tienen fallback local.
