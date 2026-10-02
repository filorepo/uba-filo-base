# Tareas ejecutables para agentes

Este backlog implementa [el plan](README.md) y [las especificaciones](especificaciones.md). Los números S remiten a secciones del segundo documento. Ninguna tarea se considera completada por haber editado archivos: debe cumplir sus criterios de aceptación y reportar límites de verificación.

## Instrucciones para el agente ejecutor

Trabajar una tarea o subentrega a la vez. Antes de empezar, leer AGENTS.md, README.md y los contratos relevantes. Si toca una materia, leer también su AGENTS.md. El plan de octubre expresa cambios solicitados sobre ciertas decisiones anteriores —voces, múltiples comentarios, Recursos—; actualizar contratos al implementar esos cambios, preservando el resto de sus invariantes.

Inspeccionar git status y git diff de los archivos afectados. No revertir, formatear en masa ni incluir cambios ajenos. Si un supuesto de este documento no coincide con el checkout actual, verificar el símbolo y adaptar el paso; no implementar una API paralela sólo porque su nombre apareció aquí. Los módulos marcados «nuevo» son destinos propuestos.

Antes de una migración: fixtures representativas, lectura legacy, backups y reversión. Usar directorios temporales para pruebas. No experimentar con borrado de anotaciones, cambios de nota o generación sobre datos reales. No hacer llamadas pagas durante QA automático. Las muestras de voz o generación real se producen por acción explícita del usuario, con consumo visible.

Plantilla de encargo:

~~~text
Implementá únicamente TNN del plan docs/planes/2026-10-01-evolucion-viewer.
Leé README.md, la ficha TNN completa y sus secciones S de especificaciones.md.
Confirmá en código que están cumplidas sus dependencias.
Preservá cambios locales ajenos y datos de estudio.
Implementá el comportamiento y las pruebas indicadas usando fixtures temporales.
No generes audio, guías, conceptos ni respuestas pagas para verificar.
Actualizá los contratos afectados y entregá: archivos cambiados, decisiones,
pruebas realmente ejecutadas, criterios satisfechos y pendientes concretos.
No declares implementado lo que sólo quedó documentado o simulado.
~~~ 

Al terminar cada ficha, entregar un registro breve con estado pendiente/en curso/completa/bloqueada, revisión del checkout, criterios cumplidos, comandos/resultados y siguiente tarea habilitada. Registrar bloqueo concreto; no cambiar de alcance a escondidas.

Tamaño orientativo: **S** cambio local, **M** varios componentes, **L** dividir en las subentregas indicadas. No son estimaciones de horas ni garantías de velocidad de un modelo.

## Orden y dependencias

~~~text
T00 → T01 → T05 → T06
T00 → T02
T00 → T03 → T07
T00 → T04
T01 → T08 → T09
T10 → T11 → T12
T08 → T13
T00 → T14 → T15
T01 → T16
T06 + T11 + T14 → T17
T05 → T18
T14 + T15 → T19
T00 → T20 → T21
T01 + T03 → T22
T05 + T08 → T23
T04 + T06 → T24
T06 + T07 + T18 → T25
T09 + T13 → T26
todas las tareas habilitadas y elegidas → T27
~~~

Dependencias adicionales de integración: T07 sólo habilita mapas gráficos tras T08; T10 no cambia extracción productiva hasta T11; T06 habilita audio con filtros sólo cuando T11 entiende su proyección; T16 no bloquea HOME porque la continuidad puede usar posición local sin telemetría. T23 tiene una auditoría editorial inicial que puede comenzar inmediatamente después de T00.

## T00 Establecer línea base y fixtures

**Prioridad P0 · tamaño S · depende de nada · especificaciones S01.**

Archivos: AGENTS.md, docs/agent-contratos/viewer-calidad.md, viewer/tests/, viewer/audit.py. Revisar contratos de aprendizaje, entrenamiento, comentarios, lecturas y Super Guía según tarea posterior.

Pasos:

1. Registrar revisión, cambios locales y forma de arranque del servidor; no imprimir entorno completo ni secretos.
2. Ejecutar suites Python/JS sin bytecode y auditoría de sólo lectura. Comparar con la referencia de 78/38, sin exigir que los conteos permanezcan iguales después de cambios legítimos.
3. Crear fixtures pequeñas de Markdown con dos párrafos, citas repetidas, tabla, nota, enlaces, caracteres acentuados y fórmulas; sidecars con comentario largo, dos comentarios en una ancla, highlight/concept superpuestos.
4. Añadir un generador de fixture de rendimiento de texto largo y 300 anotaciones, sin copiar libros enteros.
5. Registrar cinco enlaces rotos existentes como deuda de contenido, no como fallos de este incremento.

**Aceptación:** fixtures independientes de materias reales; ningún test requiere OPENAI_API_KEY; baseline distingue fallos previos de nuevos. Si el proceso vivo difiere del disco, anotarlo y utilizar una instancia de prueba aislada cuando se necesite comprobar backend actualizado.

**Reversión:** sólo retirar archivos de prueba añadidos por esta tarea; no restaurar el checkout completo.

## T01 Proteger escrituras y preparar esquema v2

**P0 · L · T00 · S01–S02.**

Archivos existentes: viewer/serve.py, storage.py, concepts.py, static/annotations.js y tests/test_annotations.py, test_storage.py, test_concepts.py. Buscar todos los escritores de annotations antes de editar.

Subentrega A: revision en GET/PUT, comparación bajo lock, errores 409, preservación de borradores. Subentrega B: lector v1/v2, validación de campos nuevos, respaldo lazy y coordinación con CLI.

Pasos:

1. Extraer validación de anotaciones a un módulo de dominio sólo si reduce duplicación; mantener endpoints existentes.
2. Rechazar payload inválido antes de cualquier eliminación o escritura.
3. Agregar base_revision; actualizar frontend y escritores controlados. No permitir que un cliente antiguo sobrescriba v2 sin revisión.
4. Preservar campos opcionales reconocidos y rechazar versión futura; no limpiar silenciosamente metadata nueva.
5. Probar lectura A/B, guardar A y luego guardar B: B recibe conflicto y A permanece byte por byte.
6. Definir recuperación y backup previo a la primera migración, sin reescribir todo .meta.

**Aceptación:** lectura no escribe; JSON corrupto sobrevive intacto; dos pestañas no pierden comentarios; comentarios/conceptos existentes mantienen IDs y texto. CLI de conceptos respeta revisión o aborta de manera explicable. Un fallo de disco conserva archivo anterior.

**Reversión:** mantener lector v2 aun si se deshabilita UI nueva. No desplegar un escritor v1 que descarte campos; restaurar sólo el sidecar afectado desde backup si hay corrupción confirmada y se han conciliado cambios posteriores.

## T02 Corregir quitar resaltado

**P0 · M · T00; integrar guardado con T01 · S02.**

Archivos: static/annotations.js, tests de anotaciones y un browser_highlight_remove.js nuevo.

Pasos:

1. Construir la reproducción en fixture con dos párrafos y selección cuyo límite final cambia un espacio.
2. Añadir funciones puras de intervalos: intersección, sustracción y nueva ancla.
3. Separar «Quitar de la selección» de «Quitar resaltado completo». El segundo se identifica por ID, no por texto.
4. Resolver rangos antes de mutar wrappers; conservar comentarios/conceptos solapados y rollback en fallo.
5. Actualizar sólo marcas afectadas y notificar invalidación del mapa de audio cuando corresponda.

**Aceptación:** selección completa elimina el highlight; selección central lo divide conservando extremos; seleccionar otro pasaje idéntico no borra el incorrecto. Dos párrafos, listas, selección inversa y formatos inline funcionan después de recargar. Un error no pierde ninguna anotación.

**Pruebas:** funciones de intervalos, persistencia y navegador con POST interceptado. No borrar resaltados reales para «probar rápido».

**Reversión:** deshabilitar nueva operación de sustracción si falla y conservar acceso por ID; no deshacer otras anotaciones del usuario.

## T03 Unificar el menú Generar

**P0 · S · T00 · S05.**

Archivos: generate.py, annotations.js/loadPrompts, templates/TEMPLATE_VIEWER_GENERATE.json, contrato viewer-generate.md y referencias antiguas de AGENTS.md.

Pasos: verificar seis acciones actuales y sus IDs; eliminar slice(0,5); definir capacidad compartida o validada de menú; separar título visible de ID; cubrir configuración ausente/duplicada/inválida. En esta tarea mantener las seis acciones existentes; las nuevas entran con T07.

**Aceptación:** Explicación Corta aparece donde el servidor la devuelve; no se trunca una lista válida sin aviso; botones deshabilitados durante generación no bloquean cerrar o copiar. Traducir mantiene su formato. Los tres repos usan su configuración correspondiente.

**Pruebas:** fixture de 0, 1, 6 y límite de acciones; carga tardía de otra materia no reemplaza el menú actual.

**Reversión:** volver a seis acciones configuradas, nunca a la inconsistencia cinco/seis.

## T04 Diagnosticar y reducir parpadeos

**P0 de investigación · M · T00 · S13.**

Archivos: app.js, annotations.js, read_aloud.js, home_layout.js, style.css/ui.css; pruebas de scroll/foco y popup existentes.

Subentrega A: reproducción e instrumentación. Subentrega B: arreglo de causa demostrada y regresión. No escribir la segunda como si la primera hubiera confirmado una causa.

Pasos: identificar si cambian nodos, geometría o sólo composición; contar montajes/observers; probar eventos del escenario S13 con audio cacheado; registrar navegador y pasos. Si hay callback viejo, agregar token/cancelación en el dueño del lifecycle. Si hay imagen tardía, reservar espacio. Si es composición, modificar sólo el popup/capa responsable y comparar.

**Aceptación:** escenario reproducible deja de parpadear sin romper posición/audio; pruebas anteriores pasan; no listeners/observers de rutas abandonadas. Si no hay reproducción, entregar «diagnóstico pendiente» con instrumentación y matriz recorrida, no «corregido».

**Reversión:** cambios visuales aislados; nunca eliminar caché, desactivar audio o reconstruir el lector por frame.

## T05 Agregar comentarios múltiples por ancla

**P1 · L · T01 · S02.**

Archivos: annotations.js, index.html, style.css y nuevo annotations_model.js si se extraen funciones puras; serve.py y tests de anotaciones.

Subentrega A: agrupación y proyección v1/v2. B: popup de grupo, editor y etiquetas. C: selección solapada y accesibilidad.

Pasos:

1. Implementar grouping determinista de legacy sin escribir.
2. Renderizar una marca por grupo y contador; mantener grupos superpuestos distintos.
3. Añadir Agregar otro, Editar este, título opcional y tags sugeridos/libres.
4. Guardar sólo después de validar; mostrar estado guardando/guardado/error junto al editor.
5. Implementar orden con botones Subir/Bajar antes de drag and drop.
6. Eliminar miembro sin afectar hermanos; apertura fijada por documento.

**Aceptación:** guardar resumen + cita docente + explicación larga sobre el mismo pasaje; recargar conserva tres contenidos, tags y orden. Editar uno no modifica los otros. Las cuatro anclas múltiples existentes se proyectan sin pérdida. Cerrar tras fallo mantiene un borrador recuperable y advierte si se descarta.

**Pruebas:** migración lazy, conflicto, eliminación del último, ancla repetida/ambigua, 390 px, teclado y texto largo con tabla.

**Reversión:** feature flag de interfaz; conservar v2 y lector compatible.

## T06 Mejorar modo 8 sin perder continuidad

**P1 · M · T05 · S03.**

Archivos: annotations.js/setCommentsView, comment_audio.py, reading_progress.js, tests/browser_comments_view.js y browser_zen_comments.js.

Pasos: crear proyección ordenada única de comentarios; fijado sólo una vez; grupos por posición; títulos y filtros; enlaces a pasaje. Guardar posiciones independientes y detectar si el usuario navegó por comentarios. Mantener DocumentFragment original y evento viewer:reading-view-changed.

**Aceptación:** 8 entra y sale en una tecla, conserva Zen, y dos ciclos no provocan deriva. Añadir comentario al grupo lo incluye en orden. Filtrar no lo borra. Comentarios sin ancla siguen disponibles. Audio nunca lee un conjunto distinto del visible sin avisar.

**Pruebas:** texto → comentarios → texto, scroll de cada vista, popup abierto, audio detenido al cambiar, cachés text/comments separados, tema oscuro + Zen, tablas largas.

**Gate:** habilitar audio filtrado sólo al integrar generaciones de T11; mientras tanto mostrar límite específico sin regenerar audio.

## T07 Refinar prompts y conceptos

**P1 · M · T03; T08 para mapa gráfico · S05.**

Archivos: prompts/comment_generation.json nuevo, prompts/viewer_generate.json y viewer_concepts.json de materias, plantillas y generate.py/concepts.py.

Pasos: incorporar política compartida y resolver precedencias; agregar acciones con IDs estables; mantener placeholders actuales; validar cobertura de selección. Añadir concepto relacional, concept_map opcional y fallback de texto, sin reemplazar concept. Versionar prompts sólo en archivos tocados.

**Aceptación:** preguntas con premisa falsa se señalan; no aparecen URLs inventadas; comparación de una sola postura no inventa otra; concepto tiene una relación, no sólo nombres. Traducir sigue limitado a traducción. Los modelos pueden omitir un mapa que no aporta.

**Pruebas:** resolución de placeholders, schema, límites de mapas, IDs inexistentes, ausencia de contexto, máximos de selección y fixtures editoriales de 12 pasajes. Las pruebas automáticas simulan el proveedor; evaluación humana de muestras reales se registra separadamente.

**Reversión:** seleccionar versión anterior del prompt para nuevas generaciones. No borrar contenido ya guardado.

## T08 Renderizar comentarios ricos y medios verificados

**P1 · L · T01 · S05.**

Archivos: renderer_markdown.js nuevo, annotations.js/renderRichMarkdown, app.js y generación; módulo backend de medios sólo si se habilita proveedor.

Subentrega A: renderer compartido, sanitización y tablas. B: imagen/enlace de video manual o de fuente. C: adaptador opcional de búsqueda.

Pasos: inventariar formatos reales antes de cambiar renderer; elegir dependencia local mantenida; preservar KaTeX, details y enlaces compatibles; mapear medios por ID; reservar dimensiones; mantener lectura sin red. Para proveedor, implementar timeout, caché, límites y verificación de procedencia; no afirmar que una respuesta 200 valida licencia o contenido.

**Aceptación:** tabla y diagrama son legibles en popup y modo 8; imagen fallida no cambia altura indefinidamente; video se abre por acción; scripts/handlers no ejecutan; URLs desconocidas no entran en salida del modelo. No romper Markdown existente al activar sanitización.

**Pruebas:** XSS de fixture, imagen fallida, enlace relativo, nota con fórmula, tabla de varias columnas, cero resultados de medios, proveedor caído y fallback sin red.

**Reversión:** deshabilitar medios nuevos; conservar texto/procedencia y renderer seguro.

## T09 Crear autores canónicos y comentarios sintéticos

**P1 · L · T01, T08 · S04.**

Archivos nuevos propuestos: carrera/autores/*.json, viewer/authors.py, static/synthetic_annotations.js y authors_ui.js. Integración en serve.py, app.js, annotations.js y settings/ayuda.

Subentrega A: CRUD revisado y semillas de cuatro autores. B: matching y subrayado. C: editor global, Carrera Filo y sincronización entre pestañas.

Pasos: definir schema y validación; registrar fichas con fuentes; implementar normalización con mapa de offsets; excluir UI/código y resolver solapamientos; compartir t; mostrar arcoíris estático; editor «Guardar para todas las apariciones»; invalidación por autor, sin reescribir documentos.

**Aceptación:** heraclito/Heráclito/HERACLITO y Unicode descompuesto enlazan a una ficha; «heraclíteo» no. t apaga subrayado sintético y mantiene personal. No hay acción de quitar aparición. Editar en un documento se refleja en otro. Modo 8 no repite fichas.

**Pruebas:** límites de palabra, alias ambiguo, nombres partidos por span, mismo nombre en código/link/popup, 300 coincidencias, colisión con concepto/comentario, conflicto concurrente y ruta inválida.

**Reversión:** desactivar inyección; conservar fichas y edición troncal. Ningún cambio debe quedar pintado en Markdown.

## T10 Preparar texto de audio estructuralmente

**P1 · M · T00 · S06.**

Archivos: speech_document.py nuevo, read_aloud.py, comment_audio.py y tests/test_read_aloud.py.

Pasos: implementar función pura de extracción con política; construir mapa de origen y exclusiones; añadir tablas Markdown/HTML y notas multilínea a fixtures; conservar números académicos; permitir rangos explícitos para OCR ambiguo. Añadir preview de salida como dato, sin endpoint que genere voz.

**Aceptación:** el texto nuevo omite exactamente tablas/notas identificadas; sigue conservando «70a», «22B12», negaciones y fórmulas previstas; una nota ambigua no desaparece. Input vacío no llama TTS. Los tests legacy siguen pasando.

**Pruebas:** tabla sin líneas vacías, pipes escapados, notas de varias líneas, sup, enlaces bibliográficos, lista numerada, markdown mixto, comentarios ricos y corte de chunks.

**Gate:** no activar la nueva extracción sobre un manifiesto existente ni cambiar default productivo antes de T11.

## T11 Versionar audio y fijar identidad de sesión

**P1 · L · T10 · S03, S06.**

Archivos: read_aloud.py, serve.py, comment_audio.py, read_aloud.js, training.py, audio_recall.js y tests de audio/entrenamiento.

Subentrega A: índice y lectura legacy. B: generación nueva y selección. C: generation_id extremo a extremo, incluidos intentos de comprensión.

Pasos: registrar legacy sin mover archivos; index atómico; config/source/projection hashes; crear UUID por nueva generación; idempotencia por request_id; propagar identidad a audio, alineación y round. Player no cambia de generación por un ajuste global. Activar sólo versión con primera parte preparada, preservando la anterior.

**Aceptación:** cambiar voz produce otra generación; no modifica un byte de los MP3/words.json previos. Audio parcial se completa con su voz original. Dos requests de partes se aíslan por generación. Fallo mantiene versión anterior disponible. Pregunta del cerebro usa exactamente el texto escuchado, incluidas omisiones.

**Pruebas:** fixtures de manifiesto legacy/corrupto/parcial/nuevo, cambios de config, stop/seek en carga, dos pestañas, modo comentarios filtrado y fuente editada. Proveedor y alineación simulados; no llamar OpenAI ni ejecutar Whisper sobre bibliografía durante QA.

**Reversión:** cambiar puntero a legacy o generación anterior; no borrar generaciones nuevas. Mantener lector de esquema nuevo.

## T12 Añadir ajustes y comparación de voz

**P1 · M · T11 · S06 y protocolo de investigación.**

Archivos: index.html/settings, audio_settings.py o read_aloud.py, UI nueva acotada y read_aloud.json.

Pasos: tab Audio, lista de voces verificadas para modelo actual, perfiles versionados y preview; validación/precedencia de entorno; Guardar sin API paga; popup de configuración diferente; recordar usar anterior por configuración. Añadir muestra cacheada de fragmento fijo con botón explícito de generar.

**Aceptación:** guardar Marin sólo afecta futuras generaciones; Play de libro Cedar pregunta con tres opciones claras. Cancelar no modifica configuración del libro. Cambiar playbackRate no dispara popup de nueva voz. Un override de entorno no simula un guardado efectivo.

**Pruebas:** valores inválidos, conflicto de settings, error de muestra, caché de muestra, teclado/tab, 390 px y modo Zen. Comparación de voces real queda como prueba de usuario independiente.

**Reversión:** volver a cedar/perfil previo para generación futura; nada se borra.

## T13 Convertir Resúmenes en Recursos

**P1 · L · T08 · S07.**

Archivos: app.js/shortcuts/routes, resources.py y resources_ui.js nuevos, .meta/resources.json de fixture, documentación y contratos de resúmenes.

Subentrega A: catálogo y compatibilidad. B: alta de archivo existente/Markdown. C: HTML aislado y prueba del cuadro.

Pasos: añadir ruta __recursos__; cambiar rótulo sin renombrar carpetas; derivar recursos del índice; añadir formulario mínimo; validar rutas y destino; filtro por tipo/tema/parcial. Separar recurso transversal de libro en progreso. Implementar aislamiento y fallback antes de ampliar importaciones HTML.

**Aceptación:** el cuadro solicitado aparece y conserva búsqueda, plegado, impresión o alternativa explícita y versión Markdown; su URL anterior abre. Se registra un recurso sin generar IA. Agregar un archivo no sobrescribe otro. Los resúmenes existentes siguen enlazados desde packs de parcial.

**Pruebas:** índice legacy, recurso sin fuentes, archivo movido, duplicado, ruta traversal, HTML con script de acceso al padre y contenido válido con assets relativos.

**Reversión:** mantener catálogo y archivos; rótulo/ruta pueden volver al índice anterior sin perder material.

## T14 Rediseñar EXÁMENES alrededor del parcial

**P1 · M · T00 · S09, S15.**

Archivos: app.js/openExamenes, reading_list.js, home.py y pruebas browser_reading_list.js; extraer exams_ui.js si reduce el monolito.

Pasos: tabs por instancia; URL estable y selección por materia; Lecturas como panel inicial; enlazar práctica/simulacro existente y Recursos; mover ejemplos/devoluciones a panel secundario. No duplicar ni alterar lecturas.json/content_tags.

**Aceptación:** un clic en EXÁMENES vuelve al parcial elegido; cambiar tab y Atrás restaura tab/scroll. Primer y segundo parcial conservan alcance distinto. Ejemplos siguen accesibles. No aparecen porcentajes sin alcance confirmado.

**Pruebas:** materia sin manifiesto, instancia sin fecha, tag no encontrado, fallback por fragmentos, 390 px, tabs con flechas y foco.

**Reversión:** ruta vieja conserva acceso a tabla/listas; nuevos tabs no son fuente de datos académicos.

## T15 Progreso por alcance e historial de diez

**P1 · M · T14; T01 para cambios de esquema · S08.**

Archivos: reading_list.py, study.py, study.js/renderProgress, learning_ui.js y nuevos agregadores puros.

Pasos: clasificar datos disponibles/desconocidos; añadir requisito y alcance sólo con procedencia; distinguir progreso de documento/recorte; calcular distribución y cobertura; paginar diez, ordenar por answered_at/created_at/id; preservar agregados completos y filtros. Quitar «Estudiar con propósito» sin borrar motores de aprendizaje.

**Aceptación:** ejemplo 4/10=40% con faltante y omitidos; denominador cero no engaña; estados Aprendido/Incorporado permanecen personales. Once intentos producen páginas 10+1; último respondido aparece primero aunque se creó antes. Notas null no se vuelven cero. Modalidad y ayuda no se mezclan sin aviso.

**Pruebas:** duplicados de mismo alcance, dos recortes del mismo path, faltantes, opcionales, fechas UTC cerca de medianoche local, pendiente reciente y filtro que reduce páginas.

**Reversión:** conservar campos nuevos y lectura legacy; nunca reescribir estados para volver al dashboard anterior.

## T16 Registrar actividad local sin inferir aprendizaje

**P2 · M · T01 · S08.**

Archivos: study_activity.py/js nuevos, serve.py, read_aloud.js y configuración de actividad.

Pasos: opt-in, envelope de evento e idempotencia; deduplicación de intervalos; lotes acotados; presencia visible con timeout; audio por generación; consultas agregadas; desactivar/exportar sin tocar preguntas.

**Aceptación:** tres renders son una apertura; seek de 10 a 100 no acredita 90 segundos; dos pestañas no duplican tiempo activo; pause no suma; 2× distingue reloj/contenido; nada cambia a Leído automáticamente.

**Pruebas:** replay de eventos, timestamps fuera de orden, cierre abrupto, storage lleno, mes nuevo, telemetría off y generación de audio distinta.

**Reversión:** apagar captura, conservar archivos. La app sigue plenamente utilizable sin actividad registrada.

## T17 Reorganizar HOME para continuar

**P1 · M · T06, T11, T14 · S09.**

Archivos: app.js/renderHome, home_layout.js, home.py, ui.css; integrar posición local y referencia al audio.

Pasos: quitar bloque dominante de propósito; Continuar con ruta real, vista y posición; parcial activo; próximos eventos; guardados y recursos recientes; anotaciones/fichas/calendario completos detrás de Ver todo. No guardar una ruta virtual administrativa como último libro.

**Aceptación:** volver a leer tarda un clic; escuchar requiere acción y usa la generación elegida; nueva sesión sin historial tiene estado vacío útil; material eliminado deja elegir otro sin loop. Telemetría desactivada no rompe Continuar.

**Pruebas:** título largo, sin bookmarks, múltiples materias, documento cambiado, 390 px, zoom, audio detenido y event listeners al navegar.

**Reversión:** layout anterior sin eliminar última posición o preferencias.

## T18 Hacer TODO contextual y recuperar fragmentos

**P2 · M · T05 · S07, S09.**

Archivos: home.py/TODO, app.js/TODO, annotations.js y módulo de colecciones si se introduce.

Pasos: acción Guardar como tarea en comentario Duda; texto editable y link al pasaje; validar que no se crea una tarea sólo por taggear; lista Ahora de hasta tres seleccionadas manualmente; completar preserva Markdown/descripcion/sublistas. Colecciones de rangos se guardan separadas del TODO.

**Aceptación:** tarea vuelve al documento y comentario; editar título no rompe enlace estable; completar no borra nota; captura cancelada no escribe. Marcar rangos de parcial conserva comportamiento previo.

**Pruebas:** TODO anidado, enlace con caracteres escapados, dos ediciones concurrentes, comentario eliminado y fragmento sin ancla.

**Reversión:** retirar botón/contexto; TODO.md sigue legible y colecciones siguen exportables.

## T19 Construir biblioteca visual filtrable

**P2 · L · T14, T15 · S09.**

Archivos: library.py y library_ui.js nuevos, app.js, home.py, content_tags.py sólo como lector, library.css y metadata editorial.

Subentrega A: catálogo/filtros/lista. B: portadas/miniaturas. C: enlaces con parcial/estado.

Pasos: obtener formatos por stem; títulos/autor de metadata fiable; clasificación sin inventar; filtros multidimensionales y conteo; rejilla accesible; miniaturas cacheadas o cubiertas tipográficas; opcional selección manual de portada. Mantener BIBLIOGRAFIA.md disponible.

**Aceptación:** ficha obligatoria aparece bajo ambos filtros; PDF/MD de misma edición son una tarjeta con dos acciones; ediciones diferentes no se fusionan; sin portada sigue identificable. Filtros se restauran al volver del libro.

**Pruebas:** catálogo vacío/grande, rutas duplicadas, missing cover, título largo, teclado sin hover, 390 px y scroll. No descargar centenares de portadas durante apertura.

**Reversión:** vista lista o índice Markdown; nunca mover fuentes por apariencia.

## T20 Pulir CURSADA

**P2 · M · T00 · S09.**

Archivos: app.js/openCursada y funciones enhanceCursada*, home.py y CSS específico.

Pasos: vista por sesión con tema; fecha nowrap; botones de recursos coherentes; filtros por tipo; una clase para audio multipartes; acceso visible a notas; fuente sigue cursada/README.md. Evitar modificar el índice para resolver un problema de layout.

**Aceptación:** fechas no se parten; acciones indican recurso y clase; se llega al mismo apunte/audio/nota anterior; sesiones sin recursos no se inventan. Atrás preserva filtro y posición.

**Pruebas:** clases del mismo día con distinto tipo, audio por partes, enlaces externos/locales, campo sin tema, 390 px y tablas fallback.

**Reversión:** render de índice original; cero migración de contenidos.

## T21 Mejorar TPs y comprobar resolución de enlaces

**P2 · M · T20 · S09.**

Archivos: home.py/parse_tps_md/load_tps, app.js/renderTpCard y vista nueva específica, tests/test_home.py.

Pasos: comprobar servidor vivo versus disco; definir Path como ruta plain o destino de enlace Markdown relativo al índice; admitir convención legacy con prueba; tarjetas por consigna y estados claros; acciones separadas Enunciado/Desarrollo.

**Aceptación:** rótulo «Consigna 1» con destino relativo resuelve archivo real; ninguna URL contiene sintaxis de enlace Markdown sin parsear. Optativo no se presenta como obligación vencida. Tener desarrollo no cambia estado a entregado.

**Pruebas:** plain path de raíz, enlace de índice, label que parece ruta, destino escapado, archivo faltante y fixture real reducido de Antigua. No corregir fechas contradictorias por inferencia.

**Reversión:** conservar datos y parser compatible; desactivar sólo tarjetas.

## T22 Editar prompts desde la aplicación

**P2 · L · T01, T03 · S10.**

Archivos: prompt_config.py/ui nuevos, serve.py, index.html y loaders existentes.

Subentrega A: lectura/inventario/preview efectivo. B: edición validada/diff/revisiones. C: muestra explícita y restauración.

Pasos: allowlist por función; schema/placeholders; ámbito global/materia; mostrar merge real; guardar con revisión y backup; incrementar versión; invalidar caché de configuración únicamente. Integrar tab Audio de T12 como cliente de la misma persistencia cuando ambos estén listos.

**Aceptación:** se puede editar una instrucción sin salir; error JSON/placeholder no sobrescribe; scope global no modifica materias con override; restaurar crea nueva revisión. Guardar nunca dispara regeneración.

**Pruebas:** prompt conocido/desconocido, override parcial learning/training, modificación externa, versión futura y payload de ruta arbitraria.

**Reversión:** edición externa sigue disponible; no borrar historial de configuración.

## T23 Revisar y rediseñar Super Guía

**P1 por calidad, P2 por presentación · L · T05, T08; auditoría desde T00 · S11.**

Archivos: super_guide.py, learning.py, study.py, app.js/openSuperGuide, super_guide_ui.js nuevo, prompts/super_guia.json y fixtures.

Subentrega A: auditoría y premisas. B: IDs y estado editorial. C: interfaz por tema. D: regeneración puntual preservando historial/anotaciones.

Pasos: incluir caso DK A/B; revisar 12 pares documentados; bloquear como clave una pregunta invalidada; definir IDs estables; construir índice/buscador y panel por tema; respuestas plegadas; conservar reader y Markdown; indicador de fuentes cambiadas; regeneración selectiva con revisión de impacto.

**Aceptación:** consigna con premisa contradictoria no genera evaluación automática como si fuera válida; sólo se muestran fuentes disponibles; pregunta sigue accesible por ID tras editar título. Cambiar presentación no pierde comentarios. Ver respuesta marca ayuda. Intentos anteriores no se recalifican.

**Pruebas:** tema sin respuesta, fuente cambiada, pregunta duplicada, respuesta inválida, Lógica fuera de allowlist, error parcial de generación y anotación huérfana. Pruebas de motor simuladas y revisión editorial separada.

**Reversión:** volver a vista Markdown y versión editorial anterior conservando estado de revisión; no restaurar una clave conocida como falsa para evaluar.

## T24 Añadir Zen Cuaderno y lateral opcional

**P2 · M · T04, T06 · S12.**

Archivos: app.js/Zen, style.css y módulo lateral pequeño si hace falta.

Subentrega A: piel Cuaderno. B: índice lateral. C: comentarios/dudas como herramientas alternativas sólo tras validar A/B.

Pasos: CSS decorativo, mismo color/fuente; renglones y anillas independientes; un panel cerrado por defecto; restaurar ancla tras reflow; cajón en móvil; integrar foco y fullscreen. No meter información dinámica por cada palabra de audio.

**Aceptación:** alternar Cuaderno no cambia nodos de texto ni interrumpe voz; seleccionar, resaltar y abrir comentario siguen funcionando; el player no tapa el renglón actual. Panel cerrado equivale visualmente al Zen actual salvo decoración elegida.

**Pruebas:** imágenes, fórmulas, listas/tablas, 200% zoom, claro/oscuro + Zen, 390 px, Esc, salida nativa fullscreen y reduced-motion.

**Reversión:** desactivar piel/panel, conservar preferencias. No modificar fuente.

## T25 Pilotear repaso contextual y argumentos

**P3 · L · T06, T07, T18 · S14.**

Archivos: learning.py/ui, study.py/ui, proyección de comentarios y Recursos; no crear otro motor de evaluación.

Dividir en tres pilotos independientes: Duda → práctica → fuente; cuaderno de errores; reconstrucción de argumento/repaso de comentario. No activar los tres por defecto.

Pasos: vincular origen con ID estable; reusar perfiles/ayuda/rúbrica; ocultar antes de revelar; reutilizar programación de repaso; volver al mismo pasaje; recoger valoración voluntaria tras sesiones.

**Aceptación:** comentario continúa siendo editable y largo; generar práctica es explícito; no confundir repaso autoevaluado con nota; errores sólo se afirman con evidencia. Repetir no sobrescribe intento previo.

**Pruebas:** fuente perdida, respuesta vista, nota null, comentario editado, reintento y round de audio activo. Validación personal según protocolo del anexo; sin metas inventadas de notas.

**Reversión:** ocultar piloto poco usado y conservar resultados/referencias.

## T26 Ampliar Carrera Filo con conexiones útiles

**P3 · M · T09, T13 · S04, S07.**

Archivos: authors.py/ui, resources.py, HOME base y catálogo de repos.

Pasos: ficha de autor con apariciones por materia, recursos relacionados y búsqueda; indexado derivado por hash/mtime; paginar resultados; abrir una aparición en su contexto. Mantener datos de carrera oficiales separados.

**Aceptación:** una edición de Heráclito se hace en un solo lugar y sirve a dos materias; un link abre pasaje correcto; fuente inaccesible se señala. No mostrar materias aprobadas o correlatividades deducidas de actividad.

**Pruebas:** autor sin apariciones, libro renombrado, dos materias con mismo path relativo y caché de índice invalidado.

**Reversión:** conservar editor de fichas y volver a navegación troncal anterior.

## T27 Cerrar integración y evaluar uso

**P0 de cierre de cada incremento · M · tareas del incremento terminadas · S01, S15.**

No esperar a completar todo el plan para ejecutar esta ficha. Repetir sólo cuando haya nuevas interacciones que lo justifiquen.

Pasos:

1. Ejecutar suites unitarias y pruebas de navegador correspondientes a los componentes modificados.
2. Recorrer libro → seleccionar → agregar dos comentarios → 8 → Zen → audio cacheado → volver → parcial → HOME.
3. Probar conflictos, errores y navegación rápida con fixtures, sin material académico real.
4. Revisar 390 px, escritorio, zoom, oscuro/Zen, teclado y consola. Documentar lo no probado.
5. Actualizar README/AGENTS/contratos donde cambió el comportamiento. Quitar referencias incompatibles a cuatro/cinco acciones o regeneración por borrado.
6. Entregar changelog pequeño con datos preservados, migraciones aplicadas, cómo volver a una versión y qué necesita validación de Juan.

**Aceptación:** ninguna regresión conocida sin declarar en comentarios/audio/scroll/foco; pruebas pagas no usadas como requisito de suite; un usuario puede explicar cómo continuar, comentar, escuchar con otra voz y volver al texto.

## Matriz de pruebas por riesgo

| Riesgo | Prueba necesaria | Datos permitidos |
| --- | --- | --- |
| Pérdida de comentarios | Conflicto, backup, v1→v2, borrado parcial | Directorio temporal |
| Cambio de anclas | Citas repetidas, Unicode, solapamiento y fuente editada | Fixture controlada |
| Audio de voz equivocada | Generaciones concurrentes, partes, mode y round | Proveedor simulado y MP3 de fixture |
| Audio/texto desalineado | Saltos de tablas/notas, offsets y timestamps | Alineación conocida |
| Contenido activo | Sanitización/iframe/CSP y rutas | HTML adversarial de prueba |
| Progreso engañoso | Denominadores, faltantes, recortes y null | Historial ficticio |
| Guía incorrecta | Premisas, citas y atribuciones | Pasajes documentados y revisión editorial |
| UX deteriorada | Flujo completo y teclado/zoom/390 px | Navegador aislado |

Comandos de base, desde uba-filo-base:

~~~sh
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=viewer python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
node --check viewer/static/app.js
node --check viewer/static/annotations.js
node --check viewer/static/read_aloud.js
git diff --check
PYTHONDONTWRITEBYTECODE=1 python3 viewer/audit.py
~~~

Para smoke tests, seguir el runner existente y localizar la instalación real de Playwright CLI en el entorno del ejecutor; no copiar una ruta inexistente. Algunos tests de audio dependen de MP3 ya cacheados. Preferir convertir esa dependencia en fixtures controladas antes de declararlos portables. Si el agente usa una herramienta de navegador con sus propias restricciones, respetarlas y comprobar el mismo escenario a través de su API.

## Decisiones que no requieren otra discusión para comenzar

Nombre Recursos; conservar carpetas legacy; mantener cedar hasta elección; tags opcionales; sintéticos sin borrado por aparición; t compartida; sin promedio único de dominio; historial de diez; ejemplos secundarios; no React; no autoplay; no regeneración al guardar ajustes; no sobrescribir audios.

Las únicas validaciones personales pendientes son preferencias de voz, intensidad visual de Cuaderno y utilidad sostenida de los pilotos. No bloquean las tareas de persistencia, comentarios, extracción o navegación. Las dudas de alcance académico se resuelven con las fuentes de materia; si falta evidencia, mantener «desconocido» y no pedir a Juan confirmaciones sobre decisiones rutinarias de implementación.
