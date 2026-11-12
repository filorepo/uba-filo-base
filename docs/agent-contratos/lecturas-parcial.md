# Listas de lectura por parcial

La ruta `__tag__/<instancia>` muestra la lista de materiales con enlaces al Markdown original (anotaciones, conceptos y audio intactos). Los fragmentos OCR etiquetados siguen al pie, sin lectores anidados.

## Fuentes y persistencia

- Lista curada: `<materia>/examenes/<instancia>/lecturas.json`, con `version: 1`, `note` y `items: [{title, path, group}]`. Orden y recortes se conservan en el título. `path: null` identifica un faltante, sin enlace ni progreso ficticio.
- Con manifiesto, la lista es exactamente esa selección; los fragmentos se filtran por sus rutas. Sin manifiesto, se deriva de los fragments de content_tags (aplicable a segundo parcial, final y otras materias).
- `.meta/content_tags.json` sigue definiendo clasificación y rangos OCR. No eliminar assignments ni ampliar rangos al importar una lista; incluir un material en un plan personal NO confirma su alcance de examen. Fundamentos mantiene grupos de prácticos, teóricos y adicionales.
- Estado y criticidad: `<materia>/.meta/reading_progress.json`, `items[path] = {state, priority}`. Compartidos entre parciales para el mismo documento, independientes de bookmarks y evaluaciones. Estados de avance: Por leer → Iniciado → Leído → Aprendido → Incorporado; después figura **Omitido**, para apartar visualmente una lectura sin marcarla como completada. Se permite corregir hacia atrás o saltar a un estado reconocido. No avanzar al abrir, hacer scroll ni por nota IA. Son autoevaluaciones.
- Orden personal: las filas completas de lecturas se pueden arrastrar desde cualquier punto dentro de su grupo, sin asa visible y mostrando la tarjeta completa durante el movimiento, igual que los ítems del menú lateral. La fila ocupa en vivo la posición señalada y, al soltar, esa posición se guarda por instancia en `.meta/reading_progress.json` → `orders[tag]`, sin reescribir `lecturas.json`, alterar el alcance curado ni trasladar ítems entre grupos. Ante un fallo de guardado, la interfaz restaura el orden anterior.
- Estrellas: Sin marcar (default), ★, ★★, ★★★. Se guardan esos mismos valores en priority, sin etiquetas nominales alternativas. No inferir prioridad por tipo de fuente.
- GET `/api/reading-list?repo=&tag=`; POST `/api/reading-progress` con repo/path y sólo el campo cambiado; POST `/api/reading-order` con repo/tag y la permutación completa validada. Validación, lock y escritura atómica en reading_list.py. Ante JSON corrupto, reportar error, no reiniciar datos.

## Cuadros y resúmenes del parcial

La sección EXÁMENES puede mostrar un resumen temporal de avance para la instancia activa. Cuenta como completado el tiempo estimado de estados **Leído**, **Aprendido** e **Incorporado**; muestra por separado el porcentaje temporal en **Iniciado** y excluye **Omitido** del denominador. La estimación se basa en 200 palabras por minuto sobre Markdown/TXT/HTML local, o en `estimated_minutes`/`minutes` del manifiesto si existe. Los archivos sin texto medible se informan aparte y no se convierten en minutos ficticios. Es un indicador de cobertura auto-reportada, no certifica comprensión ni aprendizaje.

Los cuadros HTML se enlazan desde `resumenes/README.md`. El viewer abre sus rutas como contenido del área principal, conservando la navegación de la app y los estilos y controles del documento. No se agregan a la lista de libros ni al progreso de lectura.

## Interfaz y bookmarks

La sección visible se llama **Material Exámenes** y conserva las rutas existentes. El selector muestra **Completo** para la clave histórica `Aprendido`; se mantiene ese valor en el almacenamiento y en las API, sin migraciones ni reinterpretación de estados anteriores.

Cada fila usa data-reading-state (0–5): rojo, amarillo, verde claro, verde oscuro, degradado arcoíris estático y gris para Omitido. Elegir texto claro/oscuro por fondo (contraste mínimo 4.5:1), manteniendo el nombre del estado visible. Las estrellas quedan centradas en el espacio disponible entre el selector de estado y el borde derecho del ítem. Oscuro y zen conservan controles tematizados. Cambiar el fondo sólo después de guardar con éxito; ante fallo, conservar estado y color previos. CSS propietario: reading_list.css. Probar los seis estados en claro/oscuro/zen y móvil.

`static/reading_list.js` y `reading_list.css`: filas responsivas con controles ViewerSelects (mismos trigger/menu/options del selector de materias), no select nativo visible. Errores de guardado visibles y rollback, también al reordenar; sin reconstruir página al guardar. No agregar controles al mapa de anotaciones.

Tecla `Option/Alt+'` abre bookmarks de la materia actual; fuera de la edición; en edición, esa combinación alterna los cambios Git. Ignorar Ctrl/Meta/Shift, composición, repetición y otros diálogos. `Option/Alt+H` documenta los atajos. El popup estático usa ViewerDialogs para foco, Tab y Escape; funciona en zen. HOME y popup permiten quitar con la misma API /api/bookmarks action=remove y evento viewer:bookmarks-changed que sincroniza el toggle del documento. Quitar bookmark nunca elimina el libro ni su progreso.

## Actualizaciones y QA

Al agregar material, seguir [prompt de mantenimiento](../../prompts/READING_LIST_PROMPT.md). Primera importación: LISTA_DE_LECTURAS.md del workspace, 32 ítems Antigua y 26 Fundamentos (uno sin archivo). Verificar que todas las rutas existen y no duplicar ediciones. No regenerar IA.

Pruebas: `PYTHONPATH=viewer python3 -m unittest discover -s viewer/tests -p test_reading_list.py` y `browser_reading_list.js` vía Playwright CLI. Browser usa metadata simulada para no modificar el estado real del estudiante. Revisar claro/oscuro/zen, 390px, teclado, error/rollback, persistencia, popup y eliminación.
