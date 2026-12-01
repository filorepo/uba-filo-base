# Mantenimiento del viewer: comportamiento vigente

Este contrato consolida los cambios de organización, comentarios, autores, audio y UX realizados hasta el 02/10/2026. Entrada obligatoria desde [AGENTS](../../AGENTS.md); complementa [calidad y persistencia](viewer-calidad.md). Las entregas de [evolución del viewer](../planes/2026-10-01-evolucion-viewer/implementacion.md) explican antecedentes, no sustituyen las reglas actuales. Un pedido posterior del usuario puede cambiar estas reglas: actualizar aquí, en el contrato específico y en AGENTS cuando corresponda.

## Qué conservar al actualizar

| Área | Comportamiento que debe persistir | Implementación/datos y referencia |
| --- | --- | --- |
| Menú lateral | La tecla `Option/Alt+V` es el único control para alternar el estado expandido/colapsado; no mostrar un botón redundante. El selector permanece fijo arriba y los ítems, de altura fija, desplazan verticalmente dentro del espacio restante con la barra oculta. En estado colapsado, la marca UBA Filosofía permanece arriba y todos los accesos siguen siendo alcanzables por scroll o teclado. Carrera ofrece ESTADO, que agrega en lectura las `CALIFICACIONES.md` de las materias, y no muestra PROGRESO ni EXÁMENES. | `static/app.js`, `static/index.html`, `static/style.css`, `static/ui.css`, `career_status.py` |
| HOME | Retomar con título grande/negrita; fichas, anotaciones y calendario apilados a ancho completo. El calendario termina en la semana que contiene la última actividad registrada, sin semanas posteriores vacías. Navegación administrativa no reemplaza la lectura retomable. | `viewer/home.py`, `static/organization_ui.js`, `static/screens.css`; [calidad](viewer-calidad.md) |
| Parcial activo | Elección explícita por materia en HOME o «Usar como parcial activo» en Exámenes; navegar otra instancia no la cambia. Default cronológico si no hay elección válida. | `localStorage` → `uba-active-exam:<repo>`; `organization_ui.js` |
| Progreso | Separar cobertura de lecturas y resultados de práctica. No atribuir práctica al parcial sin evidencia ni fabricar porcentajes sin alcance confirmado. Historial de diez intentos por página, notas ausentes conservadas. | `static/progress_model.js`, `learning.py`; [aprendizaje](aprendizaje.md), [lecturas](lecturas-parcial.md) |
| TODO | Todas las tareas/completadas visibles, sin botón fijo ni bloque de otras tareas colapsado; contenedor sin borde. Prioridades manuales en HOME, hasta tres por materia. Conservar descripciones/sublistas y enlaces a Dudas. | `static/task_ui.js`, `task_context.py`; TODO de cada repo y metadata personal |
| Evaluar | Configurador de parcial, dificultad 1–5 y modalidad escrita/oral; evaluación compartida e historial buscable paginado de a diez. Ruta única `__evaluar__`. | `static/app.js`, `static/study.js`; [evaluar](evaluar.md) |
| Cronograma/Cursada | Fuentes originales e índices accesibles. Sesiones deduplicadas por materia/tipo/fecha; partes de una grabación son una clase. Sin autores sintéticos en Cronograma/administración. Controles para quitar filtros sólo cuando hay filtros aplicados. | `cursada/README.md`, `static/app.js`; [apuntes](apuntes-clase.md) |
| TPs | Jerarquía y botones compartidos; distinguir enunciado/entrega, preservar destinos relativos/legacy y estados sin inventar entregas. | `tps/README.md`; [AGENTS](../../AGENTS.md#trabajos-prácticos-entrega) |
| Recursos/resúmenes | Catálogo derivado sin mover archivos; búsqueda y filtros efectivos por tipo/parcial, restablecimiento claro. Añadir material muestra un formulario comprensible y revisión explícita; conservar índice original. | `static/organization_ui.js`, `resources.py`; [resúmenes](resumenes-bib.md) |
| Exámenes | Instancia visitada separada del parcial activo; panel Lecturas inicial, enlaces de formato y texto con contraste. Las lecturas se reordenan por arrastre dentro de su grupo y el orden personal se persiste por materia/instancia sin modificar el catálogo curado. Arriba de las pestañas se muestra el avance temporal de la instancia: estados Leído/Aprendido/Incorporado como tiempo completado, Iniciado como proporción separada y Omitido fuera del denominador; la estimación usa 200 palabras/minuto y no acredita aprendizaje. Fuentes de ejemplo son referencia de forma, no autoridad temática. | `organization_ui.js`, `reading_list.py`; [exámenes](examenes-ejemplo.md), [lecturas](lecturas-parcial.md) |
| Bibliografía | Portadas reales de internet con procedencia, tarjetas clicables y accesos a formatos independientes; fallback si falta imagen. Filtros alineados, funcionales, estado restaurado desde URL. | `viewer/book_covers.json`, `library.py`, `static/library_ui.js`; [calidad](viewer-calidad.md) |
| PROMPTS | Tabla archivo/descripción de JSON/MD reales (materia y compartidos). Clic → sólo Volver, textarea y Guardar cambios. Validación/revisión/respaldo; conflicto conserva borrador. Sin generación al guardar. | `prompt_files.py`, `static/prompt_config_ui.js`; [calidad](viewer-calidad.md#biblioteca-sesiones-tps-y-configuración-de-prompts) |
| Autores | Lista filtrable inicial; abrir ficha y volver al catálogo con Atrás. Biografía independiente del banner. Las fichas nuevas usan `content_schema_version: 1`, la estructura canónica validada y una síntesis original sustancial de SEP si existe entrada individual; si no, una fuente alternativa con licencia compatible y atribución. Apariciones se conserva íntegra y sin paginación, igual que recursos relacionados. | `static/authors_ui.js`, `authors.py`, `carrera/autores/`; [fichas](../../carrera/autores/README.md) |
| Autores | Entrada como lista filtrable por nombre/aliases y contenido, con banners originales; al elegir uno abre la ficha, con regreso a la lista. Fichas Markdown con síntesis SEP, tipografía uniforme, medios con créditos; Apariciones y Recursos Relacionados completos y sin paginación. | `carrera/autores/*.json`, `authors.py`, `static/authors_ui.js`, `static/authors.css`, `static/author_banners/`; [procedimiento completo](../../carrera/autores/README.md#agregar-o-actualizar-una-ficha) |
| Audio de documentos | Clic reproduce existente o genera directamente sin menú. Cambiar preferencias/fuente no regenera. Borrado explícito con botón flotante de sólo icono, accesible como «borrar narracion generada», a la derecha de Cursor y sólo con audio preparado. | `audio_generations.py`, `static/read_aloud.js`; [audio](viewer-calidad.md#generaciones-de-audio-y-reproducción-directa) |
| Posición de escucha | Al volver y pulsar audio, reanudar parte/offset de la misma narración. Separar materia/ruta/modo/generación, guardar al salir y no reproducir automáticamente. Nueva narración comienza en cero. | `static/read_aloud.js`, localStorage; [posición](viewer-calidad.md#posición-persistente-de-escucha) |
| Ajustes de audio | Autoguardado, dropdown de velocidad, Recargar compacto. Probar voz junto a Voz/Perfil usa banco cacheado de combinaciones; no rueda, Guardar, Comparar o textos redundantes. Fallos visibles y borrador conservado. | `audio_settings.py`, `audio_samples.py`, `static/audio_settings.js`; [ajustes](viewer-calidad.md#ajustes-de-audio-y-muestras-de-voces) |
| Paginación narrada | En generaciones nuevas, unir frases incompletas separadas por páginas OCR; eliminar sus metadatos/separadores. Conservar párrafos completos, títulos y números académicos. No modificar fuente ni audio guardado. | `speech_document.py`; [continuidad](viewer-calidad.md#continuidad-de-la-narración-entre-páginas-impresas) |
| Paginación visual | Etiqueta pequeña tipo botón no clickeable «pag. N». Reconocer también `<!-- PAGE N -->` seguido del número suelto, sin modificar la fuente. En modo conceptos (`Option/Alt+X`), ocultar todas las marcas de página. Conservar texto numérico original para restauración, bookmarks y navegación. | `renderer_markdown.js`, `.ocr-page strong` y `::before` en `static/ui.css` |
| Conceptos (`Option/Alt+X`) | Paneles alineados al margen izquierdo y con todo el ancho disponible del lector; texto centrado horizontal y verticalmente, listas conservan sus marcadores. Reservar espacio permanente para «Concepto / Editar», sin superposición ni salto al hacer hover/foco. Cada panel permanece sobre su propia ancla; separar reservando espacio incremental en el flujo del texto, nunca moviendo sólo el panel. Retirar reservas al salir y preservar el mismo pasaje al alternar `Option/Alt+X`; recalcular desde la fuente original al cambiar ancho o Zen. | `static/annotations.js`, `static/style.css`; [calidad](viewer-calidad.md#presentación-del-modo-conceptos) |
| Lectura, Zen y comentarios | Índice arriba a la izquierda, bullets/enlaces y altura disponible; sin papel/anillas. `Option/Alt+I` abre/cierra el índice en lectura normal y Zen; Option/Alt+Z sale aunque el índice esté abierto. Cada `.md` futuro lleva encabezados reales que alimentan el panel. Modo 8 alinea contador con filtro; el popup de comentario no incluye un botón para abrirlo. Comentarios conservan IDs/anclas, edición y conflictos. Modo 8 lista sólo comentarios de la fuente; las notas sobre esos comentarios aparecen marcadas con popup dentro de su padre, conservando filtro y posición. Las menciones sintéticas de autores dentro del cuerpo de un comentario también se marcan y comparten la tecla `Option/Alt+T`, sin agregar fichas ni entradas al listado. | `static/zen_notebook.js`, `annotations.js`, `synthetic_annotations.js`; [calidad](viewer-calidad.md), [encabezados](markdown-indice-zen.md) |
| Edición Markdown | `Option/Alt+E` alterna edición, `Esc` sale; durante la edición `e` sigue siendo texto. Lápiz circular verde y etiqueta «Editando» a la izquierda del título. Una sola superficie editable conserva selección entre párrafos, unión con Backspace/Delete y clic preciso. Historial por palabras/operaciones en renderizado y raw; `Option/Alt+/` alterna. Comparación contra `HEAD`: `Option/Alt+'` alterna agregados verdes y eliminaciones rojas inline por carácter sobre el propio host editable. `Option/Alt+/` conserva el carácter del cursor y el pasaje al alternar; raw abre con colores y minimapa, conserva saltos físicos y wrapping suave. Archivos sin `HEAD`: base al abrir la sesión, sin marcar todo como agregado. Minimapa derecho en raw y en revisión renderizada, con líneas coloreadas y navegación; verde fluorescente y tachado rojo centrado. Zen del editor conserva papel FT Pink también en oscuro. La barra editorial queda fija al borde superior y ocupa todo el ancho disponible tanto con el menú lateral expandido como colapsado; usa la paleta clara de Zen, sitúa el botón Índice debajo de la barra únicamente durante la edición en Zen y reserva espacio para el contenido y minimapa. Sin bloques diff raw ni colores en edición normal; contenido idéntico no tiene marcas. Guardar conserva esa base. Sólo `⌘/Ctrl+S` escribe, con sparks y sin toast de guardado. Botón circular pegado a «Editando» en el header hace commit y push del archivo guardado, preserva otros archivos preparados y rechaza historia pendiente ajena; exige rama/upstream y no fuerza ni integra cambios remotos. Un push fallido conserva el commit para reintentar. Conservar Markdown intacto de bloques sin editar, borradores en memoria, revisión optimista, escritura atómica y respaldos. Escribir, cerrar o navegar nunca guarda. | `static/markdown_editor.js`, `markdown_raw.js`, `markdown_edit_selection.js`, `markdown_navigation.js`, `markdown_history.js`, `markdown_review.js`, `static/app.js`, `markdown_git.py`, `serve.py`, `storage.py`; [calidad](viewer-calidad.md) |
| Estilos globales/Actividad | Sin barras de scroll visibles, manteniendo overflow/rueda/teclado. Botones compartidos con hover, foco y cursor; Exportar/Borrar actividad conservan su alcance por materia. `[hidden]` prevalece. | `static/ui.css`, `screens.css`, `study_activity.js`; [calidad](viewer-calidad.md) |
| Cursor nativo | El cursor del sistema permanece visible en lectura, controles, edición y diálogos, sin estela, filtros ni RAF de seguimiento. Shift conserva el icono de lectura sobre texto elegible; la palabra narrada y su arrastre usan un cursor circular nativo. El movimiento ordinario no actualiza estilos ni geometría del cursor. | `static/ink_cursor.js`, `static/ink_cursor.css` |

## Orbe (Carrera)

Fuera del menú de Carrera, la ruta directa `#/base/__orbe__` se conserva como pantalla inicial persistente del futuro grafo de autores, conceptos e ideas. Primera iteración: Crystalized Ball sobre el título Orbe con Tech Text, fondo oscuro dentro del área de contenido y navegación disponible. No inicia consultas de IA ni construye relaciones todavía. Los componentes de React Bits se adaptan a montaje/desmontaje explícitos sin React; OGL y licencias se incluyen localmente. Al navegar se cancelan frames, observadores y listeners y se libera WebGL; una pestaña oculta pausa las animaciones. Movimiento reducido usa presentación estática y falta de WebGL2 conserva una esfera alternativa. Implementación: `static/orbe.js`, `orbe.css`, `orbe_tech_text.js`, `orbe_crystalized_ball.js`; QA: `tests/browser_orbe.js`.

## Extras / Libros

Extras → Libros reutiliza Bibliografía con título y descripción propios, sin menú académico. Los libros siguen el [contrato de Extras](extras-libros.md): conversión local, índices y metadata editorial, con las mismas invariantes de lectura y persistencia.

## Cómo extender sin perder estas reglas

1. Identificar si se modifica contenido, configuración, estado personal o código. Usar el mecanismo responsable: autores globales vía `authors.save`; prompts vía editor/validadores; índices académicos en la materia; estado personal en metadata. No usar caché de audio para almacenar contenido editorial.
2. Leer la implementación actual y el contrato específico antes de tomar un plan antiguo como requisito. Buscar en AGENTS y README referencias que deban cambiar junto con la función.
3. Conservar revisión optimista, escritura atómica, respaldo y borrador ante conflictos. No migrar masivamente fuentes/sidecars al abrir la app. Las anotaciones sintéticas no se persisten en los libros.
4. Para portadas nuevas, buscar el libro/edición exactos y registrar `cover_url`Option/Alt+/`cover_source` bajo la clave `<repo>/<edition>` en `viewer/book_covers.json`; no confundir ediciones ni inventar portadas. Validar carga y fallback.
5. Actualizar las versiones de assets modificados en `viewer/static/index.html` para evitar servir JS/CSS antiguos. Reiniciar el servidor cuando cambie Python; recargar el navegador cuando cambien fuentes globales fuera de la UI.
6. Verificar sólo el flujo afectado y sus invariantes. QA de escrituras en temporales o rutas interceptadas; proveedores simulados, sin síntesis paga ni cambios en preferencias, actividad o material reales. Una verificación textual no demuestra calidad acústica real.
7. Documentar el comportamiento final y las limitaciones concretas. Ajustar fixtures al nuevo contenido sin borrar comprobaciones de identidad, persistencia o conflicto. Conservar los documentos históricos como antecedentes identificados.

## Verificaciones disponibles

| Cambio | Pruebas pertinentes en `viewer/tests/` |
| --- | --- |
| Autores | `test_authors_generation.py`, `author_model.test.cjs`, `browser_authors_catalog.js`, `browser_authors_rich.js` |
| Audio/continuidad | `test_audio_versions.py`, `browser_audio_versions.js`, `browser_audio_position.js`; reproductor: `browser_player_compact.js` y `browser_audio_recall.js` |
| Conversar | `test_philosopher.py`, `test_conversations.py`, `browser_philosopher.js`, `browser_conversation_markers.js`; contrato: [Conversar](modo-filosofico.md) |
| Ajustes/muestras | `test_audio_samples.py`, `browser_audio_settings.js` |
| Prompts | `test_prompt_files.py`, `browser_increment5.js` |
| HOME/TODO/actividad/parciales/progreso | `test_organization.py`, `progress_model.test.cjs`, `browser_organization.js`, `browser_ux_repair.js` |
| Recursos/bibliografía/TPs | `test_increment5.py`, `test_ux_repair.py`, `browser_increment5.js`, `browser_resource_html.js` |
| Zen, comentarios y Evaluar | `browser_learning.js`, `browser_annotation_groups.js`, `browser_tables.js` |

Pruebas Python: `python3 -m unittest discover -s viewer/tests -p <archivo.py>`. Pruebas Node: `node --test viewer/tests/<archivo.test.cjs>`. Para fixtures de navegador, abrir una sesión aislada y usar `node viewer/tests/run_browser_smoke.cjs <wrapper-playwright-cli> <fixture.js>`; no reutilizar la pestaña del usuario ni ejecutar fixtures sin sus interceptores. Auditoría estática: `python3 viewer/audit.py`; revisión de whitespace: `git diff --check`.

## Libros largos

Conservar una página continua y la búsqueda sobre todo el documento. Las optimizaciones del lector reutilizan el matcher de autores y el mapa de anotaciones, reducen consultas de geometría OCR y agrupan recuentos de palabras; ver [performance y QA](viewer-calidad.md#performance-de-libros-completos). No reemplazar esto por un paginado que limite búsqueda, selección, índice o audio al fragmento visible.

## Notas al pie OCR en narraciones nuevas

La extracción omite párrafos que comienzan con números elevados Unicode (`¹`, `²`, etc.) o HTML (`<sup>1</sup>`). En páginas OCR, la zona de notas termina en el cambio de página o un encabezado; si hay un separador anterior, se omite desde allí, incluyendo continuaciones sin número. Una zona separada en la página siguiente también se trata como continuación. Sin páginas ni separador, sólo se omite el párrafo marcado: no se infiere el final por puntuación ni se elimina prosa posterior sin evidencia. Es una heurística estructural: los OCR sin límites claros requieren delimitación explícita para resolver continuaciones ambiguas.

Se aplica con la política de omitir notas activada, por defecto. Conserva fuente, anotaciones y narraciones guardadas. Regresiones en `viewer/tests/test_audio_versions.py`; extracción en `viewer/speech_document.py`.

## Superíndices en el audio

Las narraciones nuevas excluyen todas las etiquetas HTML `<sup>` y su contenido, incluso dentro de una oración y aunque no enlacen una nota. Esta regla se aplica también si se permite leer el cuerpo de las notas. Se conserva el texto principal, la puntuación y la fuente visual; no se modifican audios guardados.

## Resaltado separado entre cuerpo y notas al pie

Una selección iniciada en el texto principal excluye las notas intercaladas y se guarda en anclas independientes, conservando los offsets de la fuente. Una selección iniciada en una nota queda limitada a esa misma nota, incluso en selección inversa. Quitar resaltado aplica los mismos límites. No reescribir anotaciones anteriores.

Las marcas explícitas `FOOTNOTE START/END` se renderizan como dominios de nota; en fuentes legacy se reconocen prefijos elevados y zonas separadas al pie de páginas OCR. No se infieren límites ambiguos sin señales. La clasificación sólo añade atributos al DOM, sin cambiar su texto ni la sincronización de audio. Implementación: `static/footnote_selection.js`, `renderer_markdown.js`, `annotations.js`; QA sin escrituras reales: `browser_footnote_selection.js`.

## Imágenes del lector

Las imágenes Markdown conservan su proporción original y altura natural, sin un marco 4:3 predeterminado ni una altura máxima que recorte el contenido. El marco no agrega fondo a los PNG transparentes y la imagen no lleva márgenes internos. Las tarjetas de autor conservan su presentación propia. Para un ancho relativo explícito, usar el atributo HTML `width="50%"` (porcentajes de 1 a 100): el renderer aplica ese ancho al marco y CSS lo centra con márgenes automáticos. Los estilos inline del Markdown se eliminan durante la sanitización.

## Menú contextual durante la edición

El menú editorial de selección se cierra al comenzar a escribir, pegar, borrar o componer texto en la superficie renderizada o raw. Se descarta su selección capturada para evitar acciones sobre un rango anterior; no se interrumpe la entrada ni se cambia el foco.

## Posición al alternar lectura y edición

Al entrar o salir de edición, conservar el pasaje visible y su desplazamiento vertical mediante un ancla de texto, incluso al recuperar un borrador. Si el pasaje ya no existe, conservar el scroll anterior. El cambio de layout de la barra no debe enviar al comienzo del documento.

## Confirmación del push

Sólo después de un push exitoso, el botón de publicación transiciona a un check y dispara los mismos sparks del guardado; a los 1,6 segundos vuelve con transición a la flecha original. Errores y respuestas sin push no muestran éxito. Respetar movimiento reducido.

El botón Publicar queda deshabilitado y gris cuando el archivo guardado coincide con HEAD y no tiene commits pendientes de push. Un push fallido conserva la opción de reintentar aunque el archivo ya coincida con HEAD.

## Índice y posición de lectura

El botón Índice aparece a la derecha de Zen en la barra normal. Comparte el índice de encabezados y el atajo `Option/Alt+I` con Zen; tanto clic como atajo disparan los sparks compartidos, respetando movimiento reducido. En modo normal el panel flota sobre el lienzo sin bloquear la barra ni desplazar el texto; Escape cierra el panel. El índice entra desde la izquierda y sale hacia ese mismo lado al cerrarlo por botón, atajo o Escape, sin desplazar el lector. Un toggle durante la salida invierte el movimiento. Movimiento reducido evita la animación; navegar o cambiar de modo cierra inmediatamente el panel para liberar foco y modalidad.

A la derecha del porcentaje, un círculo muestra página actual/total según las marcas OCR y su numeración original (el máximo es el total); se oculta si no hay numeración de páginas, tanto en modo normal como en Zen. El indicador aparece también en Zen; conserva el diámetro de 34 px de los otros círculos y la misma tipografía, con página actual elevada a la izquierda, total abajo a la derecha y barra oblicua. La duración restante usa `h:mm` cuando alcanza una hora, sin reducir la tipografía; su descripción accesible mantiene horas y minutos explícitos. No cambia el audio ni sus cachés.

## Resaltados de fórmulas

Al resaltar una fórmula KaTeX completa, envolver su rama visual `.katex-html` por fuera, conservando intactos sus nodos de glifos, espacios y acentos. El marcador cubre también el espacio entre símbolos sin insertar padding entre letras ni desarmar los acentos compuestos. Conservar las anclas y anotaciones guardadas; quitar el resaltado debe restaurar el mismo árbol de KaTeX. QA con anotaciones interceptadas, sin escribir metadata real: `viewer/tests/browser_math_highlight.js`.

## Corrección contextual de fórmulas

Una selección dentro de una misma fórmula KaTeX abre para edición su LaTeX original completo, tomado de la anotación `application/x-tex`, en lugar de enviar glifos renderizados al reemplazo literal del Markdown. Validar el LaTeX antes de escribir; sólo después de guardar reemplazar la fórmula renderizada en el mismo lector, conservando audio, scroll y delimitadores de la fuente. La resolución del servidor mantiene el rechazo de coincidencias ambiguas; no convertir automáticamente símbolos Unicode a comandos. QA: `viewer/tests/browser_math_edit.js`, con escritura interceptada.

## Iconos del menú lateral

Los iconos de los ítems del menú izquierdo usan `1.5em` respecto de su tamaño base, tanto con el menú expandido como colapsado. El aumento del 50 % se aplica sólo al icono de cada ítem; conservar la tipografía de las etiquetas y los iconos del header.

## Selección con fórmulas y borrado contextual

El resaltado no agrega padding ni cambia la disposición del texto. Las selecciones parciales de KaTeX marcan la rama visual completa sin insertar elementos dentro de los glifos; no envolver nodos internos de SVG ni MathML. La edición contextual compara el contexto visible normalizado con el Markdown para resolver repeticiones entre énfasis, enlaces y saltos de línea; conserva el rechazo de empates. Las fórmulas usan contexto externo y candidatos delimitados como matemáticas. Un reemplazo vacío elimina la selección; en fórmulas elimina también los delimitadores y retira su representación visual. QA con archivos temporales: `test_selection_edit.py`; navegador con escrituras interceptadas: `browser_math_edit.js` y `browser_math_highlight.js`.

## Líneas de comentarios sobre fórmulas

Los comentarios marcan la fórmula KaTeX completa desde fuera de `.katex`, incluso al anclar sólo algunos símbolos. El borde hereda las métricas del texto circundante, evitando escalones causados por glifos, índices y fracciones. No insertar marcas HTML dentro de SVG o MathML. Conservar las anclas, la geometría del contenido y el popup al pasar sobre la fórmula. Regresión aislada sin escrituras reales: `viewer/tests/browser_comment_rendered.js`.

## Organización, notas docentes y header

RECURSOS compacta automáticamente el menú izquierdo al entrar. Sus tarjetas permiten borrar con confirmación que enumera rutas exactas; el servidor coteja revisión del catálogo y SHA-256 de los archivos antes de retirarlos. El alcance es el archivo principal y su `fallback_path` Markdown explícito, sólo en `resumenes/` o `recursos/`, nunca README, bibliografía ni archivos privados. Rechazar referencias compartidas desde otros recursos. Conservar una copia recuperable en `.meta/.backups/resources-deleted/`; si falla la escritura del catálogo, restaurar los archivos. Los assets, sidecars y enlaces históricos del índice se conservan; no se borran carpetas enteras ni se infieren archivos hermanos por nombre. El catálogo derivado sólo vuelve a listar archivos existentes.

La sección visible se llama MATERIAL EXÁMENES, conservando sus rutas y metadatos. «Completo» reemplaza sólo el rótulo visible de `Aprendido`; las claves y valores históricos y los cálculos de cobertura se conservan. El header de un documento muestra únicamente su nombre en mayúsculas y negrita, dentro de un rectángulo de 34 px de alto con bordes redondeados y truncado accesible mediante el título del header; el nombre de materia sigue en el selector lateral.

PROGRESO muestra arriba tarjetas editables de calificaciones docentes. La fuente única es `CALIFICACIONES.md` de cada materia, compartida con ESTADO y enlaces de TPs. Configuración, actualización futura y QA en [calificaciones](calificaciones.md). Las notas IA y la calibración permanecen separadas. QA adicional: `test_resource_delete.py`, `test_academic_grades.py` y `browser_organization_grades.js`, con temporales o escrituras interceptadas.

Los iconos Iconoir del header superior y de las acciones flotantes del documento debajo del header usan variantes SVG locales en `viewer/static/iconoir/bold/`, con trazo de 2,25 sobre viewBox 24 (original 1,5). `ui.css` selecciona esas máscaras sólo dentro de `.topbar` y `.doc-actions`, incluidos ambos globos del chat; los demás contextos conservan los originales. No usar filtros de sombra para engrosar: las máscaras recortan el efecto y el chat compuesto recibe un peso desproporcionado. Conservar tamaño, color heredado, estados y áreas de interacción; rótulos de `.doc-action-btn` con peso 700. Las variantes derivan de los SVG originales Iconoir bajo su misma licencia; al sumar un icono a estos controles, añadir su variante y el selector correspondiente. QA visual por captura y comparación de píxeles, además de verificar estilos computados.

## Estado de Carrera: mapa curricular

ESTADO incorpora la cuadrícula de Licenciatura por ciclos y tramos, con aprobaciones declaradas, cursadas, notas docentes y navegación a materias existentes. Estructura y estado persistentes en `carrera/plan.json`; notas exclusivamente desde `CALIFICACIONES.md`. Mantenimiento y cambios futuros en [mapa curricular](estado-carrera.md).

## Encabezado de secciones y avisos de examen

El header superior omite el nombre de la materia en todas las rutas. Las secciones (HOME, TODO, PROGRESO, CURSADA, etc.) muestran únicamente su nombre, en mayúsculas y peso 700, dentro de `.crumb-section`: recuadro de 34 px con borde, esquinas de 9 px y fondo verde muy suave derivado de los tokens del tema. Los documentos conservan `.crumb-document` y los indicadores de lectura; sección y documento comparten el tinte verde muy claro, borde suave y texto de alto contraste, con tokens propios para tema oscuro. El nombre de la materia permanece en el selector lateral; el título de la pestaña del navegador mantiene contexto. `setCrumb` en `app.js` deriva una sola etiqueta de sección/documento; `ui.css` comparte el marco y distingue el fondo de sección. El aviso de examen cercano del dropdown usa `static/iconoir/bold/warning-triangle.svg` con trazo 2,25, sólo en `.repo-option .exam-warn`, sin cambiar cuándo aparece. QA con navegación entre secciones/documentos, tema oscuro, móvil y menú abierto, sin escrituras ni consumo API.

## Orden y presentación de Recursos

Las tarjetas de RECURSOS tienen altura uniforme de 260 px y columnas de igual ancho que ocupan toda la cuadrícula, con un mínimo de 260 px limitado al espacio disponible en móvil. Los títulos muestran hasta cuatro líneas y las descripciones se ven directamente, hasta cuatro líneas según el espacio restante, con puntos suspensivos; título y descripción completos quedan disponibles en sus tooltips. Las demás etiquetas de contenido se truncan en una línea y las acciones permanecen visibles al pie. Esta regla específica de Recursos complementa el estándar compartido de tarjetas. Las tarjetas tienen contenido y una fila de acciones al pie: papelera Iconoir `trash` a la derecha, sin botón de arrastre, con el mismo padding del contenedor en todas las tarjetas. El botón superior es «Agregar», verde y con Iconoir `plus`. El menú compacto mantiene controles circulares de 40 px e iconos de 22 px; hover y activo cambian color sin aumentar tamaño ni recortar Ejercicios.

El cuerpo de la tarjeta permite arrastrarla antes o después de otra, con espacio «Soltar aquí», bordes punteados de 3 px y desplazamiento de tarjetas vecinas durante el gesto; no hay botón de arrastre ni zoom general. Una leve elevación identifica la tarjeta activa, sin animación con movimiento reducido. Los enlaces y la papelera conservan su acción normal. Con foco de teclado en la tarjeta, `Alt + flechas` mueve un puesto entre los recursos visibles. La cuadrícula es compacta y muestra la descripción directamente; el tooltip conserva su texto completo. Al filtrar, los recursos ocultos conservan sus posiciones. El orden completo se persiste como `order` (IDs) en `.meta/resources.json`, con revisión optimista, lock, respaldo y reemplazo atómico. No registra materiales derivados, mueve archivos ni cambia HOME. Nuevos recursos no ordenados se agregan después en el orden predeterminado; IDs antiguos ausentes se ignoran. Errores o conflictos conservan el orden previo y ofrecen actualizar el catálogo sin borrar el formulario. QA con datos temporales o peticiones interceptadas: `test_resource_order.py`, `resource_order.test.cjs` y `browser_resource_order.js`.

## Acceso general al chat y controles de Recursos

El chat de texto ofrece una pestaña flotante al pie del menú, con márgenes uniformes a izquierda, derecha y abajo y sin flecha ascendente, y se habilita también en pantallas sin documento con historial separado por repositorio. Mantener la animación ascendente, foco, navegación y aislamiento de datos descritos en [modo filosófico](modo-filosofico.md#chat-general-y-pestaña-del-menú). El buscador del historial de EVALUAR usa el campo compartido tematizado; ver [Evaluar](evaluar.md#buscador-del-historial). Recursos presenta el borrado como botón de sólo icono de papelera rojo, con nombre accesible y tooltip; mantener confirmación, revisión de archivos y copia recuperable. No cambiar el alcance de borrado por este ajuste visual.

## Coherencia y búsqueda del espacio de estudio

HOME, PROGRESO y parcial activo consultan la nota canónica sin duplicarla ni cambiar entregas: [reglas de asociación y selección](calificaciones.md#coherencia-con-inicio-y-parcial-activo). Mantener la elección manual para repaso; señalar fechas pasadas y notas existentes. EVALUAR usa `Sin nota fiable` para intentos evaluados con nota nula, como PROGRESO; no convertirlos en cero ni reevaluarlos.

La búsqueda muestra el primer H1 Markdown (lectura acotada y cacheada por ruta/mtime/tamaño) o un nombre legible sin guiones bajos/extensión; la ruta exacta queda debajo y en el tooltip. Conservar iconos y etiquetas accesibles de formato, formatos independientes, filtros y cancelación de solicitudes. Ordenar material de estudio antes de administración/auditorías/backups, manteniendo dentro de cada grupo la prioridad por coincidencia de nombre sobre contenido y el límite posterior al ranking. No omitir libros grandes ni ocultar definitivamente documentos administrativos. Pruebas: `test_search.py`.

Las acciones primarias de pantallas usan texto oscuro sobre celeste en oscuro; conservar blanco sobre azul en claro y la paleta independiente del lector Zen. Las herramientas del topbar siguen en su posición y deshabilitadas cuando no hay contexto válido: los ajustes visuales no habilitan audio/conceptos fuera de Markdown ni marcado sin páginas OCR.


## Orden y exclusión reversible de trabajos prácticos

TRABAJOS PRÁCTICOS conserva el catálogo derivado y todos sus archivos fuente. El cuerpo de cada tarjeta permite arrastrar sin botón adicional; al enfocarla también funciona `Alt + flechas`. Enlaces y controles conservan sus acciones y no inician ordenamiento. Las tarjetas son compactas; al arrastrar, la seleccionada se eleva ligeramente y la grilla muestra bordes dotted y un destino marcado. No se aplica zoom out; Escape cancela sin guardar y movimiento reducido omite la escala. La papelera Iconoir al pie derecho usa las mismas dimensiones, colores y separación del borde que Recursos. Quitar exige confirmar «Quitar de la lista; los archivos se conservan» y oculta sólo la tarjeta; el desplegable Trabajos ocultos permite restaurarla. No modifica entregas, PDF, Markdown, índices, calificaciones ni HOME.

La presentación personal por materia se guarda exclusivamente en `.meta/coursework_view.json` con IDs estables, orden y exclusiones, bloqueo por archivo, revisión SHA que incluye la proyección derivada, respaldo de metadatos y escritura atómica. `POST /api/tps` acepta `reorder`, `hide` (con confirmación) y `restore`; un conflicto no se reintenta automáticamente ni pierde las fuentes. La interfaz muestra guardado, error y Actualizar lista. Los nuevos trabajos siguen apareciendo aunque existan preferencias anteriores.

QA: `python3 -m unittest discover -s viewer/tests -p test_coursework_view.py` cubre orden, quitar/restaurar, conservación byte a byte de fuentes, validación, corrupción, conflictos y concurrencia. La regresión `test_increment5.py` conserva los catálogos originales. La regresión visual `viewer/tests/browser_coursework_view.py` verifica arrastre nativo, teclado, recarga, quitar/restaurar, conflicto y móvil/oscuro con `/api/tps` interceptada, sin modificar datos académicos reales ni consumir API paga.

## Estándar compartido y Cronograma

Las tarjetas nuevas y sus gestos siguen el [design system del viewer](design-system.md), con tokens reutilizables, `ViewerReorder.mount`, espacio explícito de inserción con borde punteado de 3 px y desplazamiento de las tarjetas vecinas. Verificar arrastre desde el cuerpo, estabilidad del destino y cancelación sin guardar. No reintroducir agarraderas ni zoom general. El [modelo de Cronograma](cronograma.md) conserva Markdown como fuente y define su agenda HTML, tablas y límites de interpretación.

## Banners de HOME por materia

La HOME de cada materia reemplaza la frase introductoria por una imagen panorámica 4:1, de ancho completo, esquinas redondeadas y espacio reservado antes de cargar. Antigua usa *La escuela de Atenas* de Rafael; Lógica, los diagramas combinatorios del *Ars Magna* de Ramon Llull; Fundamentos, *Filósofo en meditación* de Rembrandt. Los archivos locales viven en `viewer/static/home_banners/`, con procedencia y licencia en `sources.json`; el mapa y los textos alternativos están en `renderHome`, y los encuadres en `screens.css`. Las imágenes no agregan controles ni llamadas a servicios externos. Carrera conserva su introducción textual; Extras mantiene su acceso independiente a Libros. Al agregar una materia, incorporar su imagen, procedencia y entrada al mapa. Verificar carga, proporción, encuadre y ausencia de desborde en escritorio y móvil, claro y oscuro.

La pestaña de Chat del menú izquierdo alinea icono y texto a la izquierda mediante `justify-content:flex-start` y `text-align:left`, conservando márgenes, foco y comportamiento del menú compacto.
