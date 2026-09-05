# Contrato — calidad y mantenimiento del viewer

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
| `viewer/static/dialogs.js` | Foco, Tab, Escape y bloqueo de atajos detrás de un modal |
| `viewer/static/ui.css` | Ajustes transversales del shell, tarjetas, modales y responsive |
| `viewer/static/style.css` | Tokens de tema, tipografía de lectura, geometría de conceptos y estilos existentes |
| `viewer/audit.py` | Inventario y referencias locales; solo lectura, sin IA |

No volver a insertar el controlador de audio en `app.js`. No sumar frameworks, bases de datos ni migraciones de contenido para un arreglo de presentación. Evitar seguir acumulando overrides contradictorios: localizar el componente dueño del estilo y comprobar claro/oscuro/zen.

## Invariantes de audio

1. El caché es permanente por `repo + path`. No regenerarlo por cambios del MD ni durante QA. Prompts de voz: `prompts/read_aloud.json`; no son la solución a un error de sincronización.
2. Timestamps reales del MP3 → secuencia del texto cacheado → texto del DOM actual. Alinear por contexto y orden; **no** buscar codiciosamente la siguiente aparición de una palabra ni repartir palabras proporcionalmente a la duración. Los tokens no alineados no se resaltan.
3. Un `seek` invalida operaciones anteriores además de la sesión. Completarse una carga vieja jamás puede sustituir el destino más reciente. Parar/navegar aborta peticiones del cliente, descarta callbacks, pausa audio, desconecta observadores y revoca URLs de blobs. Esto no garantiza cancelar un trabajo de IA ya iniciado en el servidor.
4. El desplazamiento manual suspende el autoscroll, no la voz. El botón **Volver a la lectura** reanuda el seguimiento; buscar una posición también lo reanuda. Mientras haya un modal no desplazar el lector.
5. Usar CSS Highlights, nunca wrappers que alteren anotaciones. Excluir `data-concept-ui`, `data-reader-ui`, controles y marcadores OCR del mapa. Recalcular cuando se sustituyan nodos de texto, incluso por conceptos/anotaciones.
6. Barra continua con duraciones reales de MP3 ya cacheados (`ffprobe`, opcional). Las partes todavía no preparadas conservan estimaciones fijas y el total lleva `≈`; no presentarlo como exacto. La barra debe poder alcanzar el final sin redondeo de `step`. Play al final vuelve al inicio.
7. Generación progresiva y precarga solo de la parte siguiente. Probar errores, stop durante carga, pausa, saltos rápidos, ±30 s, salto entre partes y navegación fuera del documento.

## UX y accesibilidad

- Mantener un único `.reader` para libros, Super Guía y packs de examen. No insertar fondos oscuros dentro de zen. FT Pink necesita texto **y enlaces/metadatos** con contraste propio, aunque el tema general sea oscuro.
- Respetar scroll y posición de lectura. Controles flotantes no pueden tapar el texto que están siguiendo. No asumir que scroll equivale a cambio de posición del audio.
- Diálogos: scroll vertical acotado al viewport, foco contenido con Tab/Shift+Tab, retorno al disparador y Escape para el modal superior antes que zen. El fondo debe quedar inerte.
- HOME: tarjetas con `minmax(0, 1fr)` y elementos internos con `min-width: 0`; nombres y bookmarks deben envolver o truncar sin expulsar sus botones. No aplicar cambios de geometría del dashboard a las citas/conceptos del lector.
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
