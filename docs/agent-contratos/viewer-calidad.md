# Contrato — calidad y mantenimiento del viewer

El player compacto conserva una sola línea: cuatro controles, barra de progreso flexible con tiempos, selector de velocidad, cerebro y chevron. En dark mode el selector cerrado deja ver el fondo del player (no un bloque negro); el menú utiliza su paleta translúcida.

Para extender funciones, consultar también [mantenimiento vigente](mantenimiento-viewer.md).

Aplicable a cambios de interfaz, reproducción, navegación, búsqueda y persistencia. Complementa los contratos académicos: no los reemplaza y no autoriza regenerar material o borrar metadata.

## Límites de responsabilidad

| Componente | Responsabilidad |
| --- | --- |
| `viewer/serve.py` | HTTP, resolución segura de rutas, búsqueda, endpoints |
| `viewer/home.py` | Catálogos derivados de índices, calendario y TODO |
| `viewer/storage.py` | Reemplazo atómico de archivos y locks por archivo dentro del servidor |
| `viewer/static/app.js` | Shell, navegación, montaje del lector y páginas |
| `viewer/static/read_aloud.js` | Sesión de audio, carga/cancelación, controles, seguimiento |
| `viewer/static/read_aloud_alignment.js` | Tokenización, alineación monotónica y tiempo global; funciones puras testeables |
| `viewer/static/audio_recall.js` | Párrafos de la versión escuchada, límites de pausa y cobertura; sin DOM ni llamadas IA |
| `viewer/static/dialogs.js` | Foco, Tab, Escape y bloqueo de atajos detrás de un modal |
| `viewer/static/ui.css` | Ajustes transversales del shell, tarjetas, modales y responsive |
| `viewer/static/style.css` | Tokens de tema, tipografía de lectura, geometría de conceptos y estilos existentes |
| `viewer/audit.py` | Inventario y referencias locales; solo lectura, sin IA |

No volver a insertar el controlador de audio en `app.js`. No sumar frameworks, bases de datos ni migraciones de contenido para un arreglo de presentación. Evitar seguir acumulando overrides contradictorios: localizar el componente dueño del estilo y comprobar claro/oscuro/zen.

## Invariantes de audio

- Player compacto por defecto en cada nueva sesión: transporte a la izquierda; velocidad, cerebro y expansión a la derecha. La timeline y sus tiempos permanecen siempre visibles fuera de `read-aloud-details`; sólo la práctica se colapsa; chevron con `aria-expanded` y `aria-controls`. Abrir detalles al aparecer una nueva pausa de práctica/comprensión para no ocultar acciones necesarias, sin forzar la apertura en cada tick. No reiniciar audio al expandir.
- `ShiftRight` + flechas horizontales busca ±10 segundos usando el mismo `seek` cancelable; no escalar por playbackRate. Distinguirlo de Shift izquierdo, limpiar el modificador en keyup/blur/ocultación; ignorar edición, selectores y modales. Conservar botones ±30 s. Ayuda `h` y regresión `browser_player_compact.js`.
- Selector de velocidad con `ViewerSelects.enhance`, nunca lista nativa. El player define tokens locales claros en zen aunque el tema global sea oscuro; panel translúcido pero menú y botón «Volver a la lectura» opacos para conservar contraste. No eliminar la información de voz sintética de ayuda/etiquetas accesibles al quitar la etiqueta visual permanente. Sidebar inicial 240 px, igual al mínimo; README usa un libro abierto, no un icono de formato Markdown.

- Velocidad de reproducción: selector tematizado 1× / 1.5× / 2× en el player; preferencia local `uba-read-aloud-speed`. Aplicar playbackRate a cada Audio nuevo y al cambiar velocidad, con preservesPitch. Reprogramar el timer de comprensión oral; no escalar currentTime/timestamps, rangos de 30s ni límites de contenido. No tocar prompts de generación, cachés o audio fuente para variar playback. Probar cambio pausado/en reproducción, transición de parte y recarga.

1. El caché es permanente por `repo + path`. No regenerarlo por cambios del MD ni durante QA. Prompts de voz: `prompts/read_aloud.json`; no son la solución a un error de sincronización.
2. Timestamps reales del MP3 → secuencia del texto cacheado → texto del DOM actual. Alinear por contexto y orden; **no** buscar codiciosamente la siguiente aparición de una palabra ni repartir palabras proporcionalmente a la duración. Los tokens no alineados no se resaltan.
3. Un `seek` invalida operaciones anteriores además de la sesión. Completarse una carga vieja jamás puede sustituir el destino más reciente. Parar/navegar aborta peticiones del cliente, descarta callbacks, pausa audio, desconecta observadores y revoca URLs de blobs. Esto no garantiza cancelar un trabajo de IA ya iniciado en el servidor.
4. El desplazamiento manual suspende el autoscroll, no la voz. El botón **Volver a la lectura** reanuda el seguimiento; buscar una posición también lo reanuda. Mientras haya un modal no desplazar el lector. Mantener el texto quieto hasta que el centro de la palabra leída alcance el 70% del área útil entre topbar y player (entrada al 30% inferior). Al alcanzar ese umbral, esperar a que termine de pronunciarse una palabra seguida de punto en el texto; si la palabra ya está en la última línea útil de una cita, lista, tabla o párrafo largo sin punto, esperar a que termine esa palabra y usar el límite del bloque como respaldo. Entonces recentrar suavemente una sola vez y volver a esperar el umbral. No reiniciar la animación por frame; conservar movimiento reducido y no confundir puntos decimales con cierres. El guardado contra repeticiones usa el punto hablado, no un tiempo fijo que pueda fallar con zoom o animaciones largas. Seek y Volver a la lectura pueden recentrar inmediatamente. Sin interpolación por frame ni anticipación entre líneas. Respetar los límites naturales del documento. Regresión: `read_aloud_scroll.test.cjs`.
5. Usar CSS Highlights, nunca wrappers que alteren anotaciones. Excluir `data-concept-ui`, `data-reader-ui`, controles y marcadores OCR del mapa. Recalcular cuando se sustituyan nodos de texto, incluso por conceptos/anotaciones.
6. Barra continua con duraciones reales de MP3 ya cacheados (`ffprobe`, opcional). Las partes todavía no preparadas conservan estimaciones fijas y el total lleva `≈`; no presentarlo como exacto. La barra debe poder alcanzar el final sin redondeo de `step`. Play al final vuelve al inicio.
7. Generación progresiva y precarga solo de la parte siguiente. Probar errores, stop durante carga, pausa, saltos rápidos, ±30 s, salto entre partes y navegación fuera del documento.

## UX y accesibilidad

- Iconografía: los iconos de interfaz se sirven desde la colección regular de Iconoir vendorizada en `viewer/static/iconoir/`, mediante el adaptador central `viewer/static/icons.js` y `iconoir.css`. No agregar nuevos emojis, símbolos Unicode ni SVG manuales para controles; usar `ViewerIcons.icon(...)` o `data-icon`. Se conserva el logo UBA y las ilustraciones de marca que no funcionan como controles.

- Las listas de parcial (`__tag__/…`) conservan posición exacta del viewport y fragmentos expandidos al salir y volver. Restaurar después del montaje, sin usar marcas OCR de documentos embebidos como posición de la lista. No guardar posiciones durante la carga de otra ruta. Regresión: `tag_scroll.test.cjs`.
- HOME, PROGRESO, CURSADA, EXÁMENES, TODO, Evaluar, carpetas y otras vistas también conservan el scroll propio del viewport al volver con el navegador. Cada ruta usa su propia clave; la restauración ocurre tras montar el contenido y nunca mueve una ruta distinta por una carga tardía. Markdown conserva su restauración por página OCR y las listas de parcial sus fragmentos expandidos. Regresión: `tag_scroll.test.cjs`.

- Al volver a la ventana/pestaña o cambiar tamaño/fullscreen, si el audio sigue reproduciéndose y el seguimiento está habilitado, cancelar el RAF pendiente, reiniciar un único ciclo y reanclar a `currentTime`. No esperar un punto que pudo quedar atrás mientras el navegador suspendía frames. Diferir la recuperación mientras haya un modal; no reactivar seguimiento deshabilitado por scroll manual. Un clic en el fondo del lector no es scroll manual. Regresión: `read_aloud_focus.test.cjs`.
- Lectura desde un punto: al mantener `Shift` sobre texto Markdown seleccionable, el cursor adopta el icono de Lectura. `Shift` + clic resuelve la palabra contra el mapa de la narración activa, inicia o reutiliza la generación del documento y reproduce directamente desde allí, sin escuchar antes el comienzo. Si el alineador global de un libro largo dejó un tramo incluido sin mapear, resolverlo mediante una frase local contigua y generar bajo demanda la parte futura; no confundir esa ausencia técnica de mapa con una omisión editorial. No interceptar controles, enlaces, campos, conceptos ni UI interna; si el bloque fue omitido de la narración, informar que no está disponible. Conserva caché, voz, seguimiento y reglas de generación existentes. Regresión hermética en `browser_audio_position.js`.
- Arrastre de la palabra leída: cuando una narración activa resalta una palabra, el mero hover sobre ella cambia el cursor de la plataforma a una forma circular, antes del `pointerdown`. Iniciar allí el arrastre y soltar sobre otra palabra alineada busca su timestamp real y continúa desde ese punto. Durante el gesto se pinta el destino con borde punteado y nunca aparece el caret de selección; no crea selección, no muta el DOM del lector, no regenera audio y no acepta palabras omitidas o fuera del lector. Reutiliza el mismo mapa y la misma carga cancelable que `Shift` + clic.

- Contenido inmutable del comentario abierto: `showHover` no renderiza, carga otra anotación ni reposiciona un popup visible, independientemente de `:hover`. El contenido sólo se monta al abrir desde estado oculto; cerrar antes de mostrar otro comentario. Esto evita intercambios breves de texto por eventos de mouse sobre fragmentos distintos durante scroll.
- Edición sin pérdida de contexto: los campos de comentario y corrección usan el cursor nativo de texto. Los diálogos de capa superior —incluido Índice— conservan el cursor visual de la plataforma por encima del modal: el nodo del cursor se monta temporalmente dentro del `dialog` abierto; sólo los campos editables vuelven al cursor nativo. Guardar una corrección textual desde el menú contextual actualiza el rango ya montado después de persistir el Markdown, sin navegar ni reconstruir el lector; conserva scroll, nodo `.reader`, audio y posición de escucha. Editar sólo el título o contenido de un comentario visible en modo 8 actualiza ese segmento y su futura etiqueta de Índice sin reconstruir la lista ni reiniciar audio. Cambios estructurales de orden, etiquetas, apertura o filtro sí pueden recalcular la proyección.

- Composición del comentario flotante: `.ann-hover` mantiene una superficie opaca aislada (`isolation`, capa propia y clipping); `.ann-hover-body` hereda el fondo y reserva el gutter del scrollbar. Evitar transparencias o filtros de fondo en este popup. Si se ve el documento de abajo durante scroll interno, verificar composición visual en Chrome/macOS además de los tests de eventos: éstos no detectan flashes de GPU.

- Selección durante reproducción: el scroll del lector no cierra ni reposiciona el menú de resaltado/comentario/concepto ni su submenú Generar mientras el rango capturado siga conectado al lector. Mantener controles fijos para poder clickearlos durante el autoscroll; conservar Escape, click exterior y navegación como cierres normales. El scroll nunca cierra un comentario visible y cancela timers de cierre pendientes; su scroll interno no se propaga al lector. Bloquear cambios por mouseover durante 180 ms desde el último scroll. Los timers de mouseout verifican hover/foco actuales y scroll reciente antes de cerrar; click exterior y Escape permiten cierre explícito. No reconstruir el mismo comentario en eventos mouseover repetidos. Regresión: `annotations_scroll.test.cjs`.

- Seguimiento TTS por umbral: usar la posición real de la palabra sincronizada con el audio; no interpolar hacia líneas futuras ni mover el texto durante silencios. El resaltado continúa normalmente mientras el documento permanece quieto. El player, incluso expandido o en zen, delimita el área útil para calcular el 30% inferior.

- Tablas: los encabezados `th` se mantienen en una línea (`white-space: nowrap`). Las celdas de contenido del Markdown envuelven texto sólo entre palabras: nunca parten una palabra ni aplican guionado automático. La tabla es un contenedor con ancho acotado y scroll horizontal local cuando sus títulos completos o un contenido indivisible no caben; no truncar con puntos suspensivos, achicar la letra o ensanchar el popup/página para disimularlo. Política global en `style.css`, compartida por comentarios, lector, HOME y otras pantallas, incluidos los elementos inline dentro de las celdas. Mantener nodos `table`/`thead`/`tbody`/`th` originales para no alterar anclas ni la lógica de CURSADA. No reintroducir `overflow-wrap: anywhere`, `word-break: break-word` ni columnas fijas que recorten etiquetas en las celdas.
- Mantener un único `.reader` para libros, Evaluar y packs de examen. No insertar fondos oscuros dentro de zen. FT Pink necesita texto **y enlaces/metadatos** con contraste propio, aunque el tema general sea oscuro.
- Limitar la paleta clara de zen a `#viewport .reader`: los comentarios flotantes y diálogos Markdown fuera del lector conservan el tema de la aplicación. No aplicar tokens oscuros de texto a todos los `.reader` de la página; comprobar también citas, código, enlaces y tablas del comentario en oscuro + zen. Regresión: `viewer/tests/browser_zen_comments.js`.
- Respetar scroll y posición de lectura. Controles flotantes no pueden tapar el texto que están siguiendo. No asumir que scroll equivale a cambio de posición del audio.
- Diálogos: scroll vertical acotado al viewport, foco contenido con Tab/Shift+Tab, retorno al disparador y Escape para el modal superior antes que zen. El fondo debe quedar inerte.
- HOME: tarjetas con `minmax(0, 1fr)` y elementos internos con `min-width: 0`; nombres y bookmarks deben envolver o truncar sin expulsar sus botones. No aplicar cambios de geometría del dashboard a las citas/conceptos del lector.
- El encabezado del sidebar queda fuera del scroll de `.sidebar-body`; no volver a desplazar todo el sidebar. El selector de materias es sticky dentro de ese scroll, con fondo opaco. Mantener espaciado uniforme y compacto entre atajos. El desplegable de materias debe coincidir con el ancho del disparador y unirse sin esquinas superiores redondeadas.
- HOME adapta columnas al ancho disponible; en cada materia, las fichas, anotaciones y calendario conservan ancho completo para ser legibles y las entradas de fichas van en una columna. Carrera (HOME agregado) excluye fichas y anotaciones. `static/home_layout.js` ajusta alturas con ResizeObserver, sin reconstruir tarjetas ni escuchar scroll; desconectarlo al navegar.
- Ajustes tiene un solo contenedor desplazable (`.settings-scroll`); su modal no hace scroll. Evitar backdrop-filter superpuestos en shell y overlays (el vidrio del reproductor es independiente). Ante parpadeos, distinguir mutaciones reales del DOM de composición gráfica antes de atribuirlos a un rerender.
- Popup de comentario: mantener el mismo contenido durante el scroll del lector y del propio popup, incluido wheel antes del evento scroll. Comprobar la posición real del puntero dentro del rectángulo antes de cerrar por mouseout; `:hover` puede fallar durante composición. El panel usa fondo opaco y contención de pintura, sin capa 3D forzada; cuerpo y acciones caben en la pantalla. Escape, salida intencional del puntero y navegación mantienen su cierre. Los popups sintéticos de autor usan el mismo arrastre con puntero del panel, excluyendo botones y enlaces. Regresión: `annotations_scroll.test.cjs`; QA de navegador con comentario largo, popup de autor, scroll interno y del lector, claro/oscuro y móvil.
- Formatos de archivo: iconos Iconoir compartidos desde `static/icons.js`/`static/iconoir.css`, con caja y proporciones uniformes y nombre accesible/title que indique formato y documento. No reemplazarlos por badges de texto PDF/DOCX/MD.
- Enlaces Markdown a PDF/MD/DOCX también usan esos SVG (PDF rojo, Word azul con contraste oscuro). El renderer reemplaza los marcadores legacy `ai-sparkle.svg` en enlaces OCR; no agregar nuevos marcadores IA a índices. Reservar sparkle para acciones de generación. Los selectores de modalidad/tiempo se mejoran con `ViewerSelects.enhance` (`selects.js`): disparador y opciones reutilizan `.repo-trigger`, `.repo-menu` y `.repo-option` del selector de materias. No basta estilizar el select cerrado con `.mark-select`: la lista nativa sigue sin tematizarse. Se conserva el select oculto como API de valor/change; verificar selección, flechas, Escape y cierre al hacer clic afuera.
- Atajo `-`: alternar juntos los `details` y fragmentos colapsables del lector; si alguno está abierto, cerrar todos; si todos están cerrados, abrir todos. No mutar texto ni metadata. Ignorar edición, modificadores, repetición de tecla y diálogos. Documentar en ayuda `h`.
- Acciones del topbar: conservar posición y mostrar `disabled` atenuado cuando no aplican; proteger también atajos. Audio/conceptos requieren contexto Markdown, marcar requiere además páginas OCR. Bookmarks admiten otros documentos (incluido PDF); búsqueda, práctica y ajustes son globales. Usar `getMarkdownContext()` para distinguir el documento real de rutas virtuales o carpetas.
- Fechas visibles `DD/MM/AA` donde sean compactas; timestamps del historial localizados. Agrupar PROGRESO por día local, no cortando la fecha UTC. Conservar fechas ISO en archivos/API.
- Peticiones de búsqueda nuevas invalidan resultados viejos. No omitir libros grandes: buscar por bloques con memoria acotada y caché de resultados por ruta/mtime/tamaño/consulta. Preservar el ranking de nombre exacto aunque haya muchos resultados de contenido.

## Presentación del modo conceptos

La tecla `x` alinea los paneles al margen izquierdo y les da todo el ancho disponible del lector, incluso si el ancla es breve o empieza a mitad de línea, en una cita o en una lista. El texto se centra horizontal y verticalmente. Usar padding simétrico para reservar la franja superior de «Concepto / Editar», visible con hover o foco, sin tocar el texto ni desplazarlo al aparecer.

Cada panel debe empezar sobre las marcas `.md-ann-concept` de su propio `data-ann-id` (inset de 2 px). Nunca desplazar sólo el panel para evitar colisiones: eso lo deja sobre otro pasaje. Recorrer las anclas en orden DOM y, si hace falta, reservar una sola vez el espacio necesario en el flujo del texto antes de medir el siguiente concepto: padding del bloque anterior o un spacer vacío antes de la siguiente marca dentro del mismo párrafo. Mantener una separación mínima de 16 px; los tramos de fuente sin concepto conservan su espacio. Si una anotación pequeña está dentro de otra más larga, acotar el panel anterior al tramo que precede a esa ancla y reservar espacio allí, sin superponer ambos textos ni alterar citas/metadata.

Al salir de `x`, retirar todos los spacers y restaurar exactamente el padding original. La posición de lectura sigue el concepto bajo el cursor o el más cercano al centro visible: alternar revela la misma cita y volver recupera ese concepto en la misma zona de la pantalla. Conservar nodos de texto, anclas, selección, búsqueda y audio; recalcular desde el flujo original al cambiar ancho o Zen, sin acumular reservas entre redibujados.

`browser_concept_layout.js` verifica los 137 paneles de la ficha de la caverna contra sus marcas, las citas guardadas contra el texto marcado, centrado y ancho completo, huecos sin acumulación y retorno al pasaje «Volvamos a nuestro texto:» desde «Marcación de relectura». Incluye anclas breves, múltiples conceptos por párrafo, anotaciones anidadas, párrafos múltiples y citas/listas en escritorio/móvil, claro/oscuro y Zen.

Las marcas `.ocr-page` y `.page-break` se ocultan en `x` y vuelven al salir. `renderer_markdown.js` reconoce también la convención legacy `<!-- PAGE N -->` seguida de un párrafo con el mismo número; no ocultar números académicos ni modificar el Markdown fuente. QA hermético: `browser_concept_layout.js`, con ficha real de la caverna y anclas/citas/listas simuladas; bloquea escrituras y generación paga.

## Persistencia y datos

- Escritura atómica: temporal único en la misma carpeta + flush/fsync + replace. No volver a escribir JSON directamente ni usar un `.tmp` compartido entre requests.
- PROGRESO: al terminar una llamada de IA, releer el historial bajo lock y actualizar **solo** el intento por ID. Nunca guardar una instantánea vieja del historial completo.
- Bookmarks y TODO: lock durante read/modify/write. Los locks son por proceso; no equivalen a control de conflictos entre dos servidores, un editor externo o dos snapshots de anotaciones.
- No borrar cachés/sidecars para solucionar un fallo visual. No inventar fuentes para enlaces rotos. No exponer `.env`, `.git` o secretos por rutas del viewer.
- Mantener el servidor local en `127.0.0.1`; no asumir autenticación, sandbox de Markdown ni seguridad para exponerlo a Internet.

## Verificación antes de entregar

Desde `uba-filo-base`:

```bash
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=viewer python3 -m unittest discover -s viewer/tests -v
node --test viewer/tests/*.test.cjs
node --check viewer/static/app.js
node --check viewer/static/read_aloud.js
node --check viewer/static/study.js
node --check viewer/static/dialogs.js
git diff --check
PYTHONDONTWRITEBYTECODE=1 python3 viewer/audit.py
```

El smoke test de navegador vive en `viewer/tests/browser_smoke.js`. Ejecutar en una sesión **aislada** de Playwright CLI ya abierta:

```bash
node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh
```

Necesita el servidor en 8765 y las primeras dos partes de audio de la ficha de Parménides I ya cacheadas (ver ruta en el test). Recorta el manifiesto de prueba a esas dos partes y bloquea otros POST para no modificar contenido ni gastar en generación. No usarlo como test hermético en una instalación vacía: preparar fixtures antes. La prueba devuelve error si falla una comprobación.

Comprobar visualmente HOME, PROGRESO, CURSADA, EXÁMENES, pack de examen, Evaluar, Markdown largo, ayuda y ajustes: escritorio y ancho 390 px; claro, oscuro y zen. Verificar teclado y consola. Un test verde no certifica todos los libros ni la calidad académica de salidas IA.

`audit.py --json` muestra hallazgos con archivo/línea. Revisa links Markdown inline relativos, imágenes, JSON de prompts/metadata, sidecars huérfanos y pares de examen. Excluye ejemplos de plantillas/código y notación lógica; no comprueba anchors, enlaces HTML, URLs externas ni exactitud filológica. No escribe archivos.

Regresión de encabezados y tablas (sin audio ni IA): abrir Playwright CLI desde este repo y ejecutar `node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh browser_tables.js`. Revisa un comentario real de Lógica a 1280/390 px, encabezados con varias palabras y énfasis, contenido que envuelve, tablas anchas con desplazamiento local, claro/oscuro/zen y HOME. Los fixtures sólo viven en el DOM y los POST se bloquean. Capturas en `output/playwright/table-headers-*.png` relativas al directorio de apertura de la sesión CLI.

## Lectura de comentarios y progreso

`reading_progress.js` calcula chips de posición/minutos sobre la vista activa (200 palabras/minuto); mantiene una copia visible en zen. No persiste progreso académico. `read_aloud.js` envía `mode: text|comments` en manifiesto, audio y alineación. `comment_audio.py` construye Markdown de comentarios sin modificar fuentes ni sidecars. El sufijo interno NUL + `comments` separa cachés sin cambiar las claves históricas. Cambiar de vista cancela la sesión anterior; el DOM de comentarios participa en alineación TTS y permite selección contextual para resaltar, generar, conceptualizar y editar, incluido comentar. La lista del modo 8 contiene exclusivamente comentarios sobre la fuente original. Las notas sobre el cuerpo de esos comentarios conservan `parent_id` y aparecen únicamente como marcas con popup al pasar el puntero; nunca como entradas de la lista, tampoco si desaparece el padre. El ancla se captura y se aplica dentro del cuerpo del padre, para no confundir pasajes repetidos entre comentarios. `Discutir` conserva ese mismo `parent_id`: al agregar una respuesta del chat como comentario, queda anclada dentro del comentario seleccionado aunque la selección atraviese citas, párrafos u otros bloques Markdown. Guardar, editar o borrar una nota secundaria actualiza sus marcas sin reconstruir la lista, cambiar filtros ni mover la lectura. Editar o borrar un comentario de la fuente actualiza la lista. La proyección de audio también excluye todas las notas con `parent_id`; no regenerar grabaciones existentes. Regresiones: `comments_summary.test.cjs`, `test_comment_audio.py`, `browser_annotation_groups.js`, `browser_discuss_comment.js`. La práctica del libro queda deshabilitada para comentarios para no evaluar con el caché equivocado. Validar separación de cachés con fixtures temporales y solicitudes mock, nunca generando voz paga durante QA.

En audio de comentarios, el umbral del 70% también acepta el final hablado de un párrafo/ítem/celda sin punto. Si un bloque largo carece de puntuación, recentrar al terminar la palabra de la última línea útil antes del reproductor. Mantener timestamps reales, suspensión por scroll manual y un solo movimiento; el texto normal conserva la espera por punto. Regresión: `read_aloud_scroll.test.cjs`.

## Comentarios múltiples y revisión de anotaciones

La lista plana conserva tipos `highlight`, `comment` y `concept`. El lector acepta v1/v2, proyecta grupos legacy sin escribir y guarda v2 sólo por acción explícita. `annotation_store.py` valida y conserva extensiones; `annotation_model.js` contiene búsqueda inequívoca, sustracción de intervalos y orden de comentarios. No elegir una cita repetida cuando el contexto empata.

GET `/api/annotations` devuelve `revision`; PUT requiere `base_revision`. Comparar bajo `file_lock`, respaldar bytes v1 antes de migrar y reemplazar atómicamente. Una revisión vieja produce 409, un payload inválido produce 400; jamás convertir corrupción en una lista vacía. El generador CLI de conceptos usa la misma revisión. Un solo servidor escritor: los locks no coordinan varios procesos.

Una marca por grupo de comentarios; agregar/editar/borrar son acciones distintas. Título, etiquetas, orden y una apertura por documento. Los conflictos conservan el editor y permiten cargar una versión actual para comparar sin sobrescribir el borrador. Evitar callbacks de guardado que actualicen el documento al que se navegó después de iniciar la operación.

Quitar de la selección sustrae sólo el intervalo seleccionado de todos los highlights intersectados; una división preserva ID en el primer fragmento y `parent_id` en el segundo. Quitar completo usa un ID explícito. Nunca eliminar comentarios/conceptos por borrar un highlight.

Modo 8 muestra apertura, notas ubicadas y anclas pendientes, con filtro por etiquetas; se abre desde los controles principales, no desde el popup de comentario. Sin desplazarse por notas, volver restaura scroll original. En Zen, Índice lista exclusivamente los comentarios visibles: usa el título propio y, cuando falta, la primera línea visible del contenido; no incorpora la cita oculta ni encabezados internos del comentario. Las grabaciones de Conversar conservan sus iconos: se reanclan al comentario cuyo pasaje citado contiene el ancla y, si ese pasaje no forma parte de ningún comentario visible, se mantienen accesibles en una columna fija del lector. Al terminar una grabación, la respuesta confirmada del servidor se incorpora inmediatamente a la vista activa —también en modo 8— sin esperar otra carga ni cambiar de modo; su icono nuevo permanece visible en la columna fija aunque el pasaje de origen haya quedado fuera del viewport, hasta arrastrarlo o salir de la vista. La grabación completa más reciente recibe la misma garantía al volver a cargar la página. La preferencia `t` que desactiva popups de anotaciones no oculta grabaciones, porque son controles de reproducción independientes. Arrastrar un icono sustituye esa posición automática por la elegida y lo ancla como elemento absoluto del viewport desplazable, para conservar su ubicación al volver a renderizar y moverse en el mismo frame nativo que el contenido durante el scroll; los controles internos y conceptos continúan excluidos de la búsqueda. Audio filtrado queda deshabilitado con explicación. La proyección de audio valida los IDs ordenados al generar. Una grabación anterior puede escucharse por elección explícita conservando su texto y voz; nunca sobrescribir su caché. Audio filtrado continúa deshabilitado hasta incorporar su identidad de proyección.

Regresión sin IA ni datos reales: `browser_annotation_groups.js`. El runner acepta `UBA_TEST_ORIGIN` para una instancia aislada.


## Renderer y autores canónicos

- Todo Markdown de fuentes, comentarios y conceptos pasa por `ViewerMarkdown`; DOMPurify 3.4.16 local elimina scripts, handlers, iframes y protocolos peligrosos antes de insertar HTML. KaTeX se ejecuta después. Falta de sanitizador: texto escapado. Conservar tablas, `details`, enlaces relativos y compatibilidad matemática histórica.
- Medios manuales/fuente son referencias con procedencia; nunca inferir licencia. Video sólo enlace por acción. Imágenes reservan proporción y mantienen fallback dentro del mismo marco.
- Mapas son datos acotados (`nodes`/`edges`); construir SVG por DOM seguro y mantener relaciones textuales. No aceptar SVG del modelo.
- Fichas únicas en `carrera/autores/<id>.json`, versión 1 y `draft|reviewed`; sólo reviewed se inyecta. Ediciones globales con revisión, respaldo, conflicto visible y sincronización entre pestañas. No persistir anotaciones sintéticas en `.meta/` ni fuente; no repetir biografías en modo 8. Las menciones sintéticas de autores dentro del cuerpo de un comentario pueden marcarse en modo 8 y siguen la preferencia `t`, sin convertirse en entradas del resumen.
- Matching Unicode con offsets originales: excluir código, fórmulas y UI; conservar enlaces. Personal + autor ofrece elección explícita. Arcoíris estático comparte `t`; ninguna acción quita una aparición. Acceso de teclado agrupado por autor, sin 300 tab stops.


### Generaciones de audio y reproducción directa

`audio_settings.py` guarda preferencias futuras con revisión y respaldo; guardar nunca llama TTS. `speech_document.py` extrae estructuralmente sólo para generaciones nuevas: tablas y notas inequívocas según política, números y notas ambiguas preservados. La vista previa es pura. El mapa registra bloques renderizados y offsets Unicode del texto hablado; los rangos manuales son offsets del Markdown original.

`audio_generations.py` mantiene UUIDs bajo `generations/` y un índice atómico. La caché histórica es `legacy` virtual: reproducir no mueve, migra ni sobrescribe MP3, timestamps o manifiestos. Activar una versión nueva sólo tras preparar la primera parte. Reintentar utiliza el mismo request_id; configuración, fuente y comentarios quedan fijados en el manifiesto. Partes pendientes usan siempre los ajustes originales.

El botón de audio reproduce la generación activa existente, aunque difieran configuración o fuente; sin caché prepara directamente una nueva generación con los ajustes actuales. No abre menú. PlaybackRate no cambia identidad. El botón «borrar narracion generada», con el mismo icono de audio en rojo, a la derecha de Cursor, aparece sólo si hay partes de audio preparadas: detiene la sesión y POST `/api/read-aloud-reset` retira exclusivamente el caché del documento y modo actual. Se comprueba la generación activa para evitar borrar cambios de otra pestaña; el caché retirado queda recuperable bajo `retired/`, fuera del lookup normal. El siguiente clic de audio genera de nuevo. Una sesión fija generation_id en manifiesto, audio, alineación y práctica; cambiar ajustes globales no la altera. La práctica usa exclusivamente el texto cacheado de la versión escuchada, incluyendo sus omisiones.

El banco de muestras contiene las combinaciones Voz × Perfil a 1×, preparadas por solicitud explícita. «Probar voz» reproduce la combinación seleccionada desde el caché; si falta, ese botón permite prepararla. GET de muestra nunca genera. QA usa SDK y alineación simulados, archivos temporales y rutas de navegador interceptadas. Ejecutar `test_audio_versions.py` y `browser_audio_versions.js`; nunca generar voz paga ni ejecutar Whisper sobre bibliografía para probar estos flujos.


### Recursos, alcance y tareas contextuales

- Abrir recursos deriva un catálogo sin migrar archivos ni escribir metadata. Altas con revisión, destino validado, confirmación y sin sobrescritura. Rutas antiguas y versión Markdown permanecen accesibles.
- HTML se sirve como proyección con CSP e iframe sin `allow-same-origin`; scripts del paquete siguen funcionando. Nunca aceptar comandos arbitrarios por postMessage: verificar contentWindow, tipo, recurso y path contra enlaces validados del servidor. POST/PUT de origen opaco se rechazan. No prometer aislamiento de cualquier navegación maliciosa ni modificar el original para obtenerlo.
- Porcentajes sólo con requisito obligatorio, alcance confirmado y procedencia; faltantes y omitidos cuentan en el denominador. Un estado del documento no se hereda a un recorte. No modificar manifiestos académicos para producir un porcentaje.
- Historial: diez por página, filtros reinician/clampan página, null sigue ausente. Agregados completos independientes de paginación y no inferir correspondencia de preguntas con un parcial.
- Actividad opt-in inicialmente apagada, lotes acotados e IDs idempotentes; presencia/audio aproximados, sin cuerpos de fuentes/respuestas ni cambios automáticos de estados. Continuar funciona sin actividad. Borrar actividad sólo con acción explícita y no toca historial.
- Duda → TODO requiere revisión y guardado explícito. Cancelar no escribe. Enlace al ID del comentario; completar conserva sublistas. Ahora hasta tres por materia, sin recomendaciones automáticas. Revisión protege TODO y selección; títulos iguales no deben cambiar la identidad de una selección al editar/borrar otra tarea.
- QA de escrituras en temporales o interceptadas: `test_organization.py`, `progress_model.test.cjs`, `browser_organization.js`, `browser_resource_html.js`; repetir `browser_audio_versions.js` cuando cambie continuidad/reproductor.


## Biblioteca, sesiones, TPs y configuración de prompts

Catálogos locales de sólo lectura: agrupar formatos por carpeta + stem, preservar ediciones distintas, validar rutas públicas y no seguir symlinks privados. Una cubierta ausente conserva título y enlaces accesibles. Filtros multidimensionales combinan AND entre dimensiones y OR dentro de cada una; volver del libro restaura URL y vista. Alcance de un recorte no acredita el libro completo.

Cursada deriva sesiones del índice, deduplica por fecha/tipo y agrupa partes de audio; no inventa sesiones vacías. Tema desconocido se informa. TPs resuelve destinos Markdown relativos al índice y rutas legacy; enunciado y desarrollo son distintos. Optativo no se transforma en obligación vencida y archivo disponible no confirma entrega. Mantener acceso a índices originales.

PROMPTS muestra una tabla de dos columnas (archivo y descripción), con los JSON/Markdown reales de la materia y los compartidos. Un clic abre sólo «Volver a los prompts», el contenido completo en un único textarea y «Guardar cambios»; no exige revisar una vista previa ni elegir campos internos. Volver a la tabla conserva borradores por archivo. `prompt_files.py` limita rutas a `prompts/`, excluye archivos ocultos y symlinks, limita tamaño y compara la revisión de bytes bajo lock. JSON de funciones conocidas conserva validadores de esquema, IDs y placeholders de `prompt_config.py`; JSON adicional requiere sintaxis finita y ausencia de credenciales. Markdown se guarda como texto exacto. Respaldo de configuraciones conocidas en `.meta/.backups/prompt-config/`; otros archivos en `.meta/.backups/prompt-files/`. 409 mantiene el borrador y permite ver el contenido guardado para comparar antes de reintentar. Guardar nunca llama a IA ni regenera contenido. La API anterior de configuraciones, preview y respaldos sigue disponible para compatibilidad.

QA del catálogo/editor: `test_prompt_files.py` y `browser_increment5.js`; archivos temporales o escrituras interceptadas.

QA: `test_increment5.py`, `browser_increment5.js` y regresión de versiones de audio; escrituras temporales/interceptadas y proveedores simulados. Muestra paga sólo por botón explícito con consumo visible; vista previa y guardado nunca llaman al proveedor.

## Integración 6/7

Zen conserva el mismo lector y ofrece sólo «Índice», con el botón arriba a la izquierda y entradas como enlaces jerárquicos. No hay anillas ni opciones de papel. La tecla `i` abre y cierra el índice mientras Zen está activo, salvo al escribir en un campo o con otro diálogo abierto. Escape cierra primero el índice; Z cierra el índice y sale de Zen aunque el panel esté abierto. La salida fullscreen sincroniza Zen. Los nuevos Markdown deben seguir el [contrato de encabezados](markdown-indice-zen.md) para poblar el panel. No reemplazar texto ni añadir trabajo por palabra de audio. `DialogManager.active()` incluye `dialog[open]` para suspender seguimiento de audio durante modales. Navegar cierra cajones y pilotos.

Evaluar filtra el índice sin desmontar preguntas; jobs sólo actualizan avisos hasta carga explícita. Corregir claves conserva original y marca UI fuera del mapa de texto. Un retorno por comentario abre `details` ancestros antes de enfocar; apariciones de autor se enfocan tras anotaciones y marcas sintéticas.

QA hermético en `browser_learning.js` y `browser_annotation_groups.js`: móvil/escritorio, claro/oscuro, Zen, zoom CSS 200%, reduced-motion, teclado/fullscreen y recorrido completo con audio simulado. No confundir esta validación con reproducción acústica real ni zoom nativo del SO.

### Correcciones de UX del 02/10/2026

- `static/screens.css` unifica jerarquía, espaciado, botones, filtros y tarjetas de las pantallas de organización. No suplir un filtro roto con un cambio cosmético. Selectores mejorados transforman labels en `.learning-select-field`; estilizar esa estructura real. `[hidden]` debe prevalecer sobre `display` de botones.
- Toda la app: ocultar barras con `scrollbar-width:none` y `::-webkit-scrollbar`, sin desactivar overflow ni el desplazamiento. Incluye menú, lector, tablas, diálogos y editores. Conservar teclado, trackpad y rueda.
- HOME: título Retomar grande/negrita; fichas, anotaciones y calendario son hijos directos full width. Parcial activo separado de navegación, selección explícita persistente y default cronológico. Índices administrativos no sustituyen la lectura de Retomar.
- Sidebar colapsado (`v`): los atajos usan iconos compactos; el atajo activo conserva un borde azul visible dentro de su botón, sin desbordar el ancho del sidebar.
- Progreso: catálogos legacy por etiquetas también cuentan documentos. No mostrar 0/0 como progreso si no existe una lista. Práctica se identifica como agregada de materia; no atribuir notas al parcial sin evidencia. Conserva diez intentos por página.
- Anotaciones: después de cada await al cargar prompts/anotaciones, validar lector vigente antes de consultar, aplicar o presentar errores. Navegar fuera nunca solicita `/api/annotations?repo=null&path=null` ni cambia estado del nuevo lector.
- Portadas remotas curadas por autor/título y ruta exacta, fuente enlazada, carga progresiva con título visible, fallback a miniatura local. GET de miniatura permite destino imagen del mismo origen sin habilitar otros APIs a iframes/orígenes opacos.
- Regresiones: `browser_ux_repair.js`, `test_ux_repair.py`, suites de organización, incrementos 5/6/7, audio, comentarios y HTML aislado. Los fixtures se adaptan a etiquetas/ubicaciones nuevas; no se eliminan verificaciones de persistencia, conflictos ni conservación de fuentes.

### Ajustes de audio y muestras de voces

Los cambios de voz, perfil, velocidad y omisiones se guardan automáticamente sin sintetizar documentos. El cliente agrupa cambios rápidos, guarda en orden con la revisión devuelta y conserva el borrador ante fallos o conflictos. «Reintentar guardado» recupera la revisión actual para guardar el borrador. «Recargar ajustes» no descarta cambios pendientes. La velocidad se elige con un dropdown compacto. No repetir la selección ni mostrar un aviso de guardado exitoso; mostrar fallos conservando el borrador.

«Probar voz» reproduce una única muestra de la combinación seleccionada. El banco contiene las 13 voces × 3 perfiles a velocidad 1× y tiene identidad estable por modelo, instrucciones, versión de perfil y texto. Se almacena separado de los documentos en `.meta/read_aloud/samples/`, ruta lógica `voice-profile-bank-v1.md`. GET `/api/audio-samples` sólo informa disponibilidad; GET `/api/audio-profile-sample-audio` sólo lee caché. POST `/api/audio-profile-sample` prepara una muestra faltante por acción explícita. Preparación completa: `PYTHONPATH=viewer python3 -c 'from pathlib import Path; import audio_samples; print(audio_samples.prepare_all(Path.cwd()))'`. Repetir reutiliza los archivos existentes; un caché inválido se conserva y devuelve error. Cambiar de selección, pestaña o cerrar ajustes detiene la muestra. Los documentos usan reproducción directa y un botón separado para retirar el caché antes de regenerar.

QA: `test_audio_samples.py`, `browser_audio_settings.js` y `browser_audio_versions.js`. Las pruebas del navegador interceptan escrituras para conservar las preferencias reales.

### Catálogo de autores y controles de lectura

Altas y actualizaciones deben seguir [el procedimiento de fichas](../../carrera/autores/README.md#agregar-o-actualizar-una-ficha), incluyendo revisión, aliases, fuentes y medios. El catálogo usa los banners PNG originales importados en `viewer/static/author_banners/`; la [correspondencia de archivos](../../viewer/author_art/import_banners.py) debe seguir el ID de cada ficha. No mostrar «Ficha revisada», el antiguo párrafo introductorio, filenames o enlaces de créditos sobre el banner; conservar fuentes/licencias en el Markdown canónico.

Fichas de autores: Markdown canónico en `body_md`, con atribución y medios remotos cuando se importan de Wikipedia. No editar cachés o anotaciones para cambiar estas fichas. El catálogo muestra un banner por vez, sin flechas ni contador, y una ficha del mismo ancho debajo. Se navega por deslizamiento, arrastre o teclado. «…» expande un tramo amplio de contenido y se oculta si no hay desborde; el bloque plegable «Fuentes de las imágenes» no aparece en el catálogo. Las apariciones destacan la materia y los formatos MD/PDF en la misma fila, con paginación y sin fecha visible. Recursos relacionados y fuentes se muestran automáticamente. El popup del lector conserva el contenido completo. Priorizar coincidencias en nombre/aliases; si no existen, buscar en el contenido. Un enlace enfocado dentro del contenido recortado expande la ficha para que el foco sea visible.

Modo 8: el contador se alinea con el disparador del filtro, sin heredar la altura completa de su etiqueta. Índice de Zen sólo muestra enlaces a encabezados; conservar el lector y sus nodos. Z con el índice abierto cierra el diálogo y sale de Zen en la misma acción.

### Continuidad de la narración entre páginas impresas

Para generaciones nuevas, `speech_document.extract` elimina los marcadores `.ocr-page` y sus separadores adyacentes. Une los párrafos que continúan una frase sin puntuación final a través de ese salto físico, conservando títulos, listas, párrafos completos y números académicos. El manifiesto registra `pagination_flow_version: 1`, los párrafos efectivos y su mapa de offsets. No modifica el Markdown ni regenera caché existente. Las etiquetas visuales usan `pag. ` mediante CSS para preservar el número original utilizado por navegación, bookmarks y restauración de página. QA en `test_audio_versions.py`, sin síntesis paga.

### Posición persistente de escucha

`read_aloud.js` guarda en localStorage `uba-audio-position:` + identidad JSON `[repo, path, mode, generation_id]`, independiente de Actividad opt-in y del documento Retomar de HOME. El registro v1 conserva parte, offset dentro de esa parte, segundos globales y finalización. Guardar cada cinco segundos de reproducción y al pausar, buscar, terminar, navegar, ocultar la pestaña o salir de la página. No sobrescribir una posición válida durante carga fallida o sin audio listo. Al pulsar audio, resolver primero la narración y cargar directamente su parte/offset guardados (evita reproducir el comienzo antes de saltar y no depende de duraciones estimadas de partes anteriores). Navegar no reproduce automáticamente. Una narración distinta empieza en cero; una finalizada vuelve al comienzo. localStorage inválido o no disponible no bloquea reproducción. Mantener compatibilidad con `viewer:audio-position` y `resumeReference` de HOME. QA hermético: `browser_audio_position.js` y `browser_audio_versions.js`, sin audio pago ni preferencias reales.

## Performance de libros completos

El lector conserva una sola página y todos los nodos del documento: búsqueda nativa y global, índice Zen completo, salto a página OCR, selección, comentarios y audio mantienen sus destinos. No pagina ni desmonta capítulos fuera de pantalla.

- `author_model.compile` prepara aliases y expresión regular una vez por catálogo; `synthetic_annotations.js` reutiliza el matcher en todos los párrafos y lo invalida cuando cambian nombres, aliases o estado de revisión. `find` conserva su API y offsets Unicode.
- `annotations.js` construye un mapa de texto por lote, busca por binaria los nodos intersectados y actualiza sus offsets al dividirlos. Conserva anotaciones superpuestas, grupos, líneas en blanco y anclas ambiguas. Redibujar retira las marcas en una pasada y normaliza cada padre una vez.
- `app.js` calcula la página OCR actual mediante búsqueda binaria por posición. Packs y páginas dentro de secciones ocultas conservan el recorrido lineal porque sus rectángulos no son monotónicos.
- `reading_progress.js` agrupa recuentos de palabras con 200 ms de espera, ignora cambios internos de UI/conceptos y cancela el trabajo pendiente al navegar. El indicador de scroll sigue actualizándose por frame.

Validación: `author_model.test.cjs`, `ocr_page_position.test.cjs` y `browser_long_markdown.js` (650 páginas y 654 anotaciones en memoria, APIs de escritura bloqueadas). Complementar con `browser_annotation_groups.js` y `browser_authors_rich.js` para edición/conflictos y coincidencias Unicode. La prueba larga comprueba un solo lector, búsqueda nativa hasta el final, índice completo, comentarios superpuestos y retorno desde modo 8.

Medición local del 07/10/2026 en Chromium: volver a aplicar referencias de autores a `platon_ii_gredos.md` (2,32 MB, 23.960 nodos renderizados, 2.060 marcas OCR) pasó de 1.357 ms a 165–190 ms. Es el tiempo de esa operación, no la carga total ni una garantía para todos los equipos. Localizar página actual requiere unas 11 lecturas de geometría en lugar de 2.060. El parseo Markdown, sanitización, construcción inicial del DOM y memoria del libro completo siguen dependiendo de su tamaño.

## Conversación de lectura

Sócrates usa un panel fuera de `.reader`, sin mutar el libro. Respetar tema/zen/móvil, movimiento reducido, campos editables y modales; cerrar micrófono y conexión al terminar o navegar. Mantener la ubicación de cada intervención y actualizar contexto antes de responder. No enviar el libro completo ni escribir conversaciones en metadata. Contrato y pruebas herméticas: [modo filosófico](modo-filosofico.md).

## Notas al pie OCR en narraciones nuevas

La extracción omite párrafos que comienzan con números elevados Unicode (`¹`, `²`, etc.) o HTML (`<sup>1</sup>`). En páginas OCR, la zona de notas termina en el cambio de página o un encabezado; si hay un separador anterior, se omite desde allí, incluyendo continuaciones sin número. Una zona separada en la página siguiente también se trata como continuación. Sin páginas ni separador, sólo se omite el párrafo marcado: no se infiere el final por puntuación ni se elimina prosa posterior sin evidencia. Es una heurística estructural: los OCR sin límites claros requieren delimitación explícita para resolver continuaciones ambiguas.

Se aplica con la política de omitir notas activada, por defecto. Conserva fuente, anotaciones y narraciones guardadas. Regresiones en `viewer/tests/test_audio_versions.py`; extracción en `viewer/speech_document.py`.

## Superíndices en el audio

Las narraciones nuevas excluyen todas las etiquetas HTML `<sup>` y su contenido, incluso dentro de una oración y aunque no enlacen una nota. Esta regla se aplica también si se permite leer el cuerpo de las notas. Se conserva el texto principal, la puntuación y la fuente visual; no se modifican audios guardados.

## Resaltado separado entre cuerpo y notas al pie

Una selección iniciada en el texto principal excluye las notas intercaladas y se guarda en anclas independientes, conservando los offsets de la fuente. Una selección iniciada en una nota queda limitada a esa misma nota, incluso en selección inversa. Quitar resaltado aplica los mismos límites. No reescribir anotaciones anteriores.

Las etiquetas visuales de página OCR (`.ocr-page` y `.page-break`) no son contenido seleccionable ni forman parte del mapa de texto de anotaciones. Una selección que cruza de una página a otra nunca guarda ni resalta `pag. N` o su número. Regresión: `browser_footnote_selection.js`.

Las marcas explícitas `FOOTNOTE START/END` se renderizan como dominios de nota; en fuentes legacy se reconocen prefijos elevados y zonas separadas al pie de páginas OCR. No se infieren límites ambiguos sin señales. La clasificación sólo añade atributos al DOM, sin cambiar su texto ni la sincronización de audio. Implementación: `static/footnote_selection.js`, `renderer_markdown.js`, `annotations.js`; QA sin escrituras reales: `browser_footnote_selection.js`.

## Alta y resolución de autores

El menú de selección ofrece `Agregar` → `Autor`; `#/base/__autores__` ofrece el mismo flujo mediante `Agregar autor`. Desde tres caracteres, ambos buscan sin red en `carrera/author_names.json`, índice local versionado de personalidades con entrada propia en Stanford Encyclopedia of Philosophy, enlazadas con su QID y aliases de Wikidata. Sólo la creación elegida consulta los datos de ese QID. La lista muestra únicamente nombres, ordena primero nombre/apellido canónico y mantiene el foco dentro del contenedor sin recortar su borde. Una alta crea un borrador canónico y abre el editor; no marca la ficha como revisada automáticamente. El formato, las fuentes, la actualización explícita mediante `viewer/sync_author_names.py` y la política de aliases se definen en [`carrera/autores/README.md`](../../carrera/autores/README.md#agregar-o-actualizar-una-ficha). El reconocimiento ignora mayúsculas y acentos, admite aliases multilingües inequívocos y variantes de tratamientos religiosos, sin convertir palabras comunes en aliases.
