# Contrato — calidad y mantenimiento del viewer

El player compacto conserva una sola línea: cuatro controles, barra de progreso flexible con tiempos, selector de velocidad, cerebro y chevron. En dark mode el selector cerrado deja ver el fondo del player (no un bloque negro); el menú utiliza su paleta translúcida.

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
4. El desplazamiento manual suspende el autoscroll, no la voz. El botón **Volver a la lectura** reanuda el seguimiento; buscar una posición también lo reanuda. Mientras haya un modal no desplazar el lector. Mantener el texto quieto hasta que el centro de la palabra leída alcance el 70% del área útil entre topbar y player (entrada al 30% inferior). Al alcanzar ese umbral, esperar a que termine de pronunciarse una palabra seguida de punto en el texto; entonces recentrar suavemente una sola vez y volver a esperar el umbral. No reiniciar la animación por frame; conservar movimiento reducido y no confundir puntos decimales con cierres. Seek y Volver a la lectura pueden recentrar inmediatamente. Sin interpolación por frame ni anticipación entre líneas. Respetar los límites naturales del documento. Regresión: `read_aloud_scroll.test.cjs`.
5. Usar CSS Highlights, nunca wrappers que alteren anotaciones. Excluir `data-concept-ui`, `data-reader-ui`, controles y marcadores OCR del mapa. Recalcular cuando se sustituyan nodos de texto, incluso por conceptos/anotaciones.
6. Barra continua con duraciones reales de MP3 ya cacheados (`ffprobe`, opcional). Las partes todavía no preparadas conservan estimaciones fijas y el total lleva `≈`; no presentarlo como exacto. La barra debe poder alcanzar el final sin redondeo de `step`. Play al final vuelve al inicio.
7. Generación progresiva y precarga solo de la parte siguiente. Probar errores, stop durante carga, pausa, saltos rápidos, ±30 s, salto entre partes y navegación fuera del documento.

## UX y accesibilidad

- Las listas de parcial (`__tag__/…`) conservan posición exacta del viewport y fragmentos expandidos al salir y volver. Restaurar después del montaje, sin usar marcas OCR de documentos embebidos como posición de la lista. No guardar posiciones durante la carga de otra ruta. Regresión: `tag_scroll.test.cjs`.
- HOME, PROGRESO, CURSADA, EXÁMENES, TODO, Super Guía, carpetas y otras vistas también conservan el scroll propio del viewport al volver con el navegador. Cada ruta usa su propia clave; la restauración ocurre tras montar el contenido y nunca mueve una ruta distinta por una carga tardía. Markdown conserva su restauración por página OCR y las listas de parcial sus fragmentos expandidos. Regresión: `tag_scroll.test.cjs`.

- Al volver a la ventana/pestaña o cambiar tamaño/fullscreen, si el audio sigue reproduciéndose y el seguimiento está habilitado, cancelar el RAF pendiente, reiniciar un único ciclo y reanclar a `currentTime`. No esperar un punto que pudo quedar atrás mientras el navegador suspendía frames. Diferir la recuperación mientras haya un modal; no reactivar seguimiento deshabilitado por scroll manual. Un clic en el fondo del lector no es scroll manual. Regresión: `read_aloud_focus.test.cjs`.

- Contenido inmutable del comentario abierto: `showHover` no renderiza, carga otra anotación ni reposiciona un popup visible, independientemente de `:hover`. El contenido sólo se monta al abrir desde estado oculto; cerrar antes de mostrar otro comentario. Esto evita intercambios breves de texto por eventos de mouse sobre fragmentos distintos durante scroll.

- Composición del comentario flotante: `.ann-hover` mantiene una superficie opaca aislada (`isolation`, capa propia y clipping); `.ann-hover-body` hereda el fondo y reserva el gutter del scrollbar. Evitar transparencias o filtros de fondo en este popup. Si se ve el documento de abajo durante scroll interno, verificar composición visual en Chrome/macOS además de los tests de eventos: éstos no detectan flashes de GPU.

- Selección durante reproducción: el scroll del lector no cierra ni reposiciona el menú de resaltado/comentario/concepto ni su submenú Generar mientras el rango capturado siga conectado al lector. Mantener controles fijos para poder clickearlos durante el autoscroll; conservar Escape, click exterior y navegación como cierres normales. El scroll nunca cierra un comentario visible y cancela timers de cierre pendientes; su scroll interno no se propaga al lector. Bloquear cambios por mouseover durante 180 ms desde el último scroll. Los timers de mouseout verifican hover/foco actuales y scroll reciente antes de cerrar; click exterior y Escape permiten cierre explícito. No reconstruir el mismo comentario en eventos mouseover repetidos. Regresión: `annotations_scroll.test.cjs`.

- Seguimiento TTS por umbral: usar la posición real de la palabra sincronizada con el audio; no interpolar hacia líneas futuras ni mover el texto durante silencios. El resaltado continúa normalmente mientras el documento permanece quieto. El player, incluso expandido o en zen, delimita el área útil para calcular el 30% inferior.

- Tablas: los encabezados `th` se mantienen en una línea (`white-space: nowrap`, sin corte de palabras ni guionado). Las celdas de contenido del Markdown siguen envolviendo texto. La tabla es un contenedor con ancho acotado y scroll horizontal local sólo cuando sus títulos completos no caben; no truncar con puntos suspensivos, achicar la letra o ensanchar el popup/página para disimularlo. Política global en `style.css`, compartida por comentarios, lector, HOME y otras pantallas. Mantener nodos `table`/`thead`/`tbody`/`th` originales para no alterar anclas ni la lógica de CURSADA. No reintroducir `overflow-wrap: anywhere` en `th` ni columnas fijas que recorten etiquetas.
- Mantener un único `.reader` para libros, Super Guía y packs de examen. No insertar fondos oscuros dentro de zen. FT Pink necesita texto **y enlaces/metadatos** con contraste propio, aunque el tema general sea oscuro.
- Limitar la paleta clara de zen a `#viewport .reader`: los comentarios flotantes y diálogos Markdown fuera del lector conservan el tema de la aplicación. No aplicar tokens oscuros de texto a todos los `.reader` de la página; comprobar también citas, código, enlaces y tablas del comentario en oscuro + zen. Regresión: `viewer/tests/browser_zen_comments.js`.
- Respetar scroll y posición de lectura. Controles flotantes no pueden tapar el texto que están siguiendo. No asumir que scroll equivale a cambio de posición del audio.
- Diálogos: scroll vertical acotado al viewport, foco contenido con Tab/Shift+Tab, retorno al disparador y Escape para el modal superior antes que zen. El fondo debe quedar inerte.
- HOME: tarjetas con `minmax(0, 1fr)` y elementos internos con `min-width: 0`; nombres y bookmarks deben envolver o truncar sin expulsar sus botones. No aplicar cambios de geometría del dashboard a las citas/conceptos del lector.
- El encabezado del sidebar queda fuera del scroll de `.sidebar-body`; no volver a desplazar todo el sidebar. El selector de materias es sticky dentro de ese scroll, con fondo opaco. Mantener espaciado uniforme y compacto entre atajos. El desplegable de materias debe coincidir con el ancho del disparador y unirse sin esquinas superiores redondeadas.
- HOME adapta columnas al ancho disponible; fichas, anotaciones y calendario conservan ancho completo para ser legibles. `static/home_layout.js` ajusta alturas con ResizeObserver, sin reconstruir tarjetas ni escuchar scroll; desconectarlo al navegar. Las fichas pueden distribuirse en columnas internas.
- Ajustes tiene un solo contenedor desplazable (`.settings-scroll`); su modal no hace scroll. Evitar backdrop-filter superpuestos en shell y overlays (el vidrio del reproductor es independiente). Ante parpadeos, distinguir mutaciones reales del DOM de composición gráfica antes de atribuirlos a un rerender.
- Formatos de archivo: SVG compartidos en `static/icons.js`, con caja y proporciones uniformes y nombre accesible/title que indique formato y documento. No reemplazarlos por badges de texto PDF/DOCX/MD.
- Enlaces Markdown a PDF/MD/DOCX también usan esos SVG (PDF rojo, Word azul con contraste oscuro). El renderer reemplaza los marcadores legacy `ai-sparkle.svg` en enlaces OCR; no agregar nuevos marcadores IA a índices. Reservar sparkle para acciones de generación. Los selectores de modalidad/tiempo se mejoran con `ViewerSelects.enhance` (`selects.js`): disparador y opciones reutilizan `.repo-trigger`, `.repo-menu` y `.repo-option` del selector de materias. No basta estilizar el select cerrado con `.mark-select`: la lista nativa sigue sin tematizarse. Se conserva el select oculto como API de valor/change; verificar selección, flechas, Escape y cierre al hacer clic afuera.
- Atajo `-`: alternar juntos los `details` y fragmentos colapsables del lector; si alguno está abierto, cerrar todos; si todos están cerrados, abrir todos. No mutar texto ni metadata. Ignorar edición, modificadores, repetición de tecla y diálogos. Documentar en ayuda `h`.
- Acciones del topbar: conservar posición y mostrar `disabled` atenuado cuando no aplican; proteger también atajos. Audio/conceptos requieren contexto Markdown, marcar requiere además páginas OCR. Bookmarks admiten otros documentos (incluido PDF); búsqueda, práctica y ajustes son globales. Usar `getMarkdownContext()` para distinguir el documento real de rutas virtuales o carpetas.
- Fechas visibles `DD/MM/AA` donde sean compactas; timestamps del historial localizados. Agrupar PROGRESO por día local, no cortando la fecha UTC. Conservar fechas ISO en archivos/API.
- Peticiones de búsqueda nuevas invalidan resultados viejos. No omitir libros grandes: buscar por bloques con memoria acotada y caché de resultados por ruta/mtime/tamaño/consulta. Preservar el ranking de nombre exacto aunque haya muchos resultados de contenido.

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

Comprobar visualmente HOME, PROGRESO, CURSADA, EXÁMENES, pack de examen, Super Guía, Markdown largo, ayuda y ajustes: escritorio y ancho 390 px; claro, oscuro y zen. Verificar teclado y consola. Un test verde no certifica todos los libros ni la calidad académica de salidas IA.

`audit.py --json` muestra hallazgos con archivo/línea. Revisa links Markdown inline relativos, imágenes, JSON de prompts/metadata, sidecars huérfanos y pares de examen. Excluye ejemplos de plantillas/código y notación lógica; no comprueba anchors, enlaces HTML, URLs externas ni exactitud filológica. No escribe archivos.

Regresión de encabezados y tablas (sin audio ni IA): abrir Playwright CLI desde este repo y ejecutar `node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh browser_tables.js`. Revisa un comentario real de Lógica a 1280/390 px, encabezados con varias palabras y énfasis, contenido que envuelve, tablas anchas con desplazamiento local, claro/oscuro/zen y HOME. Los fixtures sólo viven en el DOM y los POST se bloquean. Capturas en `output/playwright/table-headers-*.png` relativas al directorio de apertura de la sesión CLI.

## Lectura de comentarios y progreso

`reading_progress.js` calcula chips de posición/minutos sobre la vista activa (200 palabras/minuto); mantiene una copia visible en zen. No persiste progreso académico. `read_aloud.js` envía `mode: text|comments` en manifiesto, audio y alineación. `comment_audio.py` construye Markdown de comentarios sin modificar fuentes ni sidecars. El sufijo interno NUL + `comments` separa cachés sin cambiar las claves históricas. Cambiar de vista cancela la sesión anterior; el DOM de comentarios participa en alineación TTS aunque esté excluido del mapa de anotaciones. La práctica del libro queda deshabilitada para comentarios para no evaluar con el caché equivocado. Validar separación de cachés con fixtures temporales y solicitudes mock, nunca generando voz paga durante QA.

En audio de comentarios, el umbral del 70% también acepta el final hablado de un párrafo/ítem/celda sin punto. Si un bloque largo carece de puntuación, recentrar al terminar la palabra de la última línea útil antes del reproductor. Mantener timestamps reales, suspensión por scroll manual y un solo movimiento; el texto normal conserva la espera por punto. Regresión: `read_aloud_scroll.test.cjs`.
