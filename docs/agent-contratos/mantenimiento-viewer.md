# Mantenimiento del viewer: comportamiento vigente

Este contrato consolida los cambios de organización, comentarios, autores, audio y UX realizados hasta el 02/10/2026. Entrada obligatoria desde [AGENTS](../../AGENTS.md); complementa [calidad y persistencia](viewer-calidad.md). Las entregas de [evolución del viewer](../planes/2026-10-01-evolucion-viewer/implementacion.md) explican antecedentes, no sustituyen las reglas actuales. Un pedido posterior del usuario puede cambiar estas reglas: actualizar aquí, en el contrato específico y en AGENTS cuando corresponda.

## Qué conservar al actualizar

| Área | Comportamiento que debe persistir | Implementación/datos y referencia |
| --- | --- | --- |
| Menú lateral | La tecla `v` es el único control para alternar el estado expandido/colapsado; no mostrar un botón redundante. El selector permanece fijo arriba y los ítems, de altura fija, desplazan verticalmente dentro del espacio restante con la barra oculta. En estado colapsado, la marca UBA Filosofía permanece arriba y todos los accesos siguen siendo alcanzables por scroll o teclado. | `static/app.js`, `static/index.html`, `static/style.css`, `static/ui.css` |
| HOME | Retomar con título grande/negrita; fichas, anotaciones y calendario apilados a ancho completo. El calendario termina en la semana que contiene la última actividad registrada, sin semanas posteriores vacías. Navegación administrativa no reemplaza la lectura retomable. | `viewer/home.py`, `static/organization_ui.js`, `static/screens.css`; [calidad](viewer-calidad.md) |
| Parcial activo | Elección explícita por materia en HOME o «Usar como parcial activo» en Exámenes; navegar otra instancia no la cambia. Default cronológico si no hay elección válida. | `localStorage` → `uba-active-exam:<repo>`; `organization_ui.js` |
| Progreso | Separar cobertura de lecturas y resultados de práctica. No atribuir práctica al parcial sin evidencia ni fabricar porcentajes sin alcance confirmado. Historial de diez intentos por página, notas ausentes conservadas. | `static/progress_model.js`, `learning.py`; [aprendizaje](aprendizaje.md), [lecturas](lecturas-parcial.md) |
| TODO | Todas las tareas/completadas visibles, sin botón fijo ni bloque de otras tareas colapsado; contenedor sin borde. Prioridades manuales en HOME, hasta tres por materia. Conservar descripciones/sublistas y enlaces a Dudas. | `static/task_ui.js`, `task_context.py`; TODO de cada repo y metadata personal |
| Evaluar | Configurador de parcial, dificultad 1–5 y modalidad escrita/oral; evaluación compartida e historial buscable paginado de a diez. Ruta única `__evaluar__`. | `static/app.js`, `static/study.js`; [evaluar](evaluar.md) |
| Cronograma/Cursada | Fuentes originales e índices accesibles. Sesiones deduplicadas por materia/tipo/fecha; partes de una grabación son una clase. Sin autores sintéticos en Cronograma/administración. Controles para quitar filtros sólo cuando hay filtros aplicados. | `cursada/README.md`, `static/app.js`; [apuntes](apuntes-clase.md) |
| TPs | Jerarquía y botones compartidos; distinguir enunciado/entrega, preservar destinos relativos/legacy y estados sin inventar entregas. | `tps/README.md`; [AGENTS](../../AGENTS.md#trabajos-prácticos-entrega) |
| Recursos/resúmenes | Catálogo derivado sin mover archivos; búsqueda y filtros efectivos por tipo/parcial, restablecimiento claro. Añadir material muestra un formulario comprensible y revisión explícita; conservar índice original. | `static/organization_ui.js`, `resources.py`; [resúmenes](resumenes-bib.md) |
| Exámenes | Instancia visitada separada del parcial activo; panel Lecturas inicial, enlaces de formato y texto con contraste. Arriba de las pestañas se muestra el avance temporal de la instancia: estados Leído/Aprendido/Incorporado como tiempo completado, Iniciado como proporción separada y Omitido fuera del denominador; la estimación usa 200 palabras/minuto y no acredita aprendizaje. Fuentes de ejemplo son referencia de forma, no autoridad temática. | `organization_ui.js`, `reading_list.py`; [exámenes](examenes-ejemplo.md), [lecturas](lecturas-parcial.md) |
| Bibliografía | Portadas reales de internet con procedencia, tarjetas clicables y accesos a formatos independientes; fallback si falta imagen. Filtros alineados, funcionales, estado restaurado desde URL. | `viewer/book_covers.json`, `library.py`, `static/library_ui.js`; [calidad](viewer-calidad.md) |
| PROMPTS | Tabla archivo/descripción de JSON/MD reales (materia y compartidos). Clic → sólo Volver, textarea y Guardar cambios. Validación/revisión/respaldo; conflicto conserva borrador. Sin generación al guardar. | `prompt_files.py`, `static/prompt_config_ui.js`; [calidad](viewer-calidad.md#biblioteca-sesiones-tps-y-configuración-de-prompts) |
| Autores | Lista filtrable inicial; abrir ficha y volver al catálogo con Atrás. Biografía independiente del banner. Usar síntesis original sustancial de SEP si existe entrada individual; si no, reutilizar la entrada específica en Wikipedia en español con atribución CC BY-SA 4.0. Sin paginación en apariciones/recursos relacionados. | `static/authors_ui.js`, `carrera/autores/`; [fichas](../../carrera/autores/README.md) |
| Autores | Entrada como lista filtrable por nombre/aliases y contenido, con banners originales; al elegir uno abre la ficha, con regreso a la lista. Fichas Markdown con síntesis SEP, tipografía uniforme, medios con créditos; Apariciones y Recursos Relacionados completos y sin paginación. | `carrera/autores/*.json`, `authors.py`, `static/authors_ui.js`, `static/authors.css`, `static/author_banners/`; [procedimiento completo](../../carrera/autores/README.md#agregar-o-actualizar-una-ficha) |
| Audio de documentos | Clic reproduce existente o genera directamente sin menú. Cambiar preferencias/fuente no regenera. Borrado explícito con botón flotante de sólo icono, accesible como «borrar narracion generada», a la derecha de Cursor y sólo con audio preparado. | `audio_generations.py`, `static/read_aloud.js`; [audio](viewer-calidad.md#generaciones-de-audio-y-reproducción-directa) |
| Posición de escucha | Al volver y pulsar audio, reanudar parte/offset de la misma narración. Separar materia/ruta/modo/generación, guardar al salir y no reproducir automáticamente. Nueva narración comienza en cero. | `static/read_aloud.js`, localStorage; [posición](viewer-calidad.md#posición-persistente-de-escucha) |
| Ajustes de audio | Autoguardado, dropdown de velocidad, Recargar compacto. Probar voz junto a Voz/Perfil usa banco cacheado de combinaciones; no rueda, Guardar, Comparar o textos redundantes. Fallos visibles y borrador conservado. | `audio_settings.py`, `audio_samples.py`, `static/audio_settings.js`; [ajustes](viewer-calidad.md#ajustes-de-audio-y-muestras-de-voces) |
| Paginación narrada | En generaciones nuevas, unir frases incompletas separadas por páginas OCR; eliminar sus metadatos/separadores. Conservar párrafos completos, títulos y números académicos. No modificar fuente ni audio guardado. | `speech_document.py`; [continuidad](viewer-calidad.md#continuidad-de-la-narración-entre-páginas-impresas) |
| Paginación visual | Etiqueta pequeña tipo botón no clickeable «pag. N». Conservar texto numérico original para restauración, bookmarks y navegación. | `.ocr-page strong` y `::before` en `static/ui.css` |
| Lectura, Zen y comentarios | Índice arriba a la izquierda, bullets/enlaces y altura disponible; sin papel/anillas. `i` abre/cierra el índice en Zen; Z sale aunque el índice esté abierto. Cada `.md` futuro lleva encabezados reales que alimentan el panel. Modo 8 alinea contador con filtro; el popup de comentario no incluye un botón para abrirlo. Comentarios conservan IDs/anclas, edición y conflictos. | `static/zen_notebook.js`, `annotations.js`; [calidad](viewer-calidad.md), [encabezados](markdown-indice-zen.md) |
| Estilos globales/Actividad | Sin barras de scroll visibles, manteniendo overflow/rueda/teclado. Botones compartidos con hover, foco y cursor; Exportar/Borrar actividad conservan su alcance por materia. `[hidden]` prevalece. | `static/ui.css`, `screens.css`, `study_activity.js`; [calidad](viewer-calidad.md) |

## Extras

Extras → Libros reutiliza Bibliografía con título y descripción propios, sin menú académico. Los libros siguen el [contrato de Extras](extras-libros.md): conversión local, índices y metadata editorial, con las mismas invariantes de lectura y persistencia.

## Cómo extender sin perder estas reglas

1. Identificar si se modifica contenido, configuración, estado personal o código. Usar el mecanismo responsable: autores globales vía `authors.save`; prompts vía editor/validadores; índices académicos en la materia; estado personal en metadata. No usar caché de audio para almacenar contenido editorial.
2. Leer la implementación actual y el contrato específico antes de tomar un plan antiguo como requisito. Buscar en AGENTS y README referencias que deban cambiar junto con la función.
3. Conservar revisión optimista, escritura atómica, respaldo y borrador ante conflictos. No migrar masivamente fuentes/sidecars al abrir la app. Las anotaciones sintéticas no se persisten en los libros.
4. Para portadas nuevas, buscar el libro/edición exactos y registrar `cover_url`/`cover_source` bajo la clave `<repo>/<edition>` en `viewer/book_covers.json`; no confundir ediciones ni inventar portadas. Validar carga y fallback.
5. Actualizar las versiones de assets modificados en `viewer/static/index.html` para evitar servir JS/CSS antiguos. Reiniciar el servidor cuando cambie Python; recargar el navegador cuando cambien fuentes globales fuera de la UI.
6. Verificar sólo el flujo afectado y sus invariantes. QA de escrituras en temporales o rutas interceptadas; proveedores simulados, sin síntesis paga ni cambios en preferencias, actividad o material reales. Una verificación textual no demuestra calidad acústica real.
7. Documentar el comportamiento final y las limitaciones concretas. Ajustar fixtures al nuevo contenido sin borrar comprobaciones de identidad, persistencia o conflicto. Conservar los documentos históricos como antecedentes identificados.

## Verificaciones disponibles

| Cambio | Pruebas pertinentes en `viewer/tests/` |
| --- | --- |
| Autores | `test_authors_generation.py`, `author_model.test.cjs`, `browser_authors_catalog.js`, `browser_authors_rich.js` |
| Audio/continuidad | `test_audio_versions.py`, `browser_audio_versions.js`, `browser_audio_position.js`; reproductor: `browser_player_compact.js` y `browser_audio_recall.js` |
| Conversar | `test_philosopher.py`, `browser_philosopher.js`; contrato: [Conversar](modo-filosofico.md) |
| Ajustes/muestras | `test_audio_samples.py`, `browser_audio_settings.js` |
| Prompts | `test_prompt_files.py`, `browser_increment5.js` |
| HOME/TODO/actividad/parciales/progreso | `test_organization.py`, `progress_model.test.cjs`, `browser_organization.js`, `browser_ux_repair.js` |
| Recursos/bibliografía/TPs | `test_increment5.py`, `test_ux_repair.py`, `browser_increment5.js`, `browser_resource_html.js` |
| Zen, comentarios y Evaluar | `browser_learning.js`, `browser_annotation_groups.js`, `browser_tables.js` |

Pruebas Python: `python3 -m unittest discover -s viewer/tests -p <archivo.py>`. Pruebas Node: `node --test viewer/tests/<archivo.test.cjs>`. Para fixtures de navegador, abrir una sesión aislada y usar `node viewer/tests/run_browser_smoke.cjs <wrapper-playwright-cli> <fixture.js>`; no reutilizar la pestaña del usuario ni ejecutar fixtures sin sus interceptores. Auditoría estática: `python3 viewer/audit.py`; revisión de whitespace: `git diff --check`.

## Libros largos

Conservar una página continua y la búsqueda sobre todo el documento. Las optimizaciones del lector reutilizan el matcher de autores y el mapa de anotaciones, reducen consultas de geometría OCR y agrupan recuentos de palabras; ver [performance y QA](viewer-calidad.md#performance-de-libros-completos). No reemplazar esto por un paginado que limite búsqueda, selección, índice o audio al fragmento visible.
