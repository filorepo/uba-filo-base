# Viewer local — UBA Filo

SPA HTML dinámica + servidor Python (stdlib) para navegar `uba-filo-base` y los repos de materia hermanos.

## Uso

Desde la raíz de este repo:

```bash
python3 viewer/serve.py
```

O con el comando de shell `uba` (definido en `~/.zshrc`): arranca el server si hace falta y abre Chrome.

Abre `http://127.0.0.1:8765/`. Flags:

```bash
python3 viewer/serve.py --port 8765 --no-open
```

Ctrl+C para parar.

## Qué hace

- Lista repos existentes junto a este (`uba-filo-base`, Lógica, Fundamentos, Historia Antigua).
- El árbol **y el calendario de HOME** no muestran carpetas vacías (solo `.gitkeep` / ocultos). Las fechas de `cursada/` se crean de antemano; aparecen cuando hay apunte, lecture o `notas.md` con contenido.
- Sidebar: **una sola lista de atajos** (no hay bloque de carpetas aparte). Materias: **HOME**, **PROGRESO**, **SUPER GUÍA** (solo `SUPER_GUIA_REPOS`; Antigua y Fundamentos), **TODO**, README, CRONOGRAMA, **CURSADA** (`cursada/README.md` por fecha/tipo + calendario HOME), TPs, **EJERCICIOS** (solo `EJERCICIOS_REPOS`; hoy Lógica), **RESÚMENES**, **EXAMENES**, BIBLIOGRAFIA, **ADMINISTRACION** (listado de `administracion/`), **PROMPTS** (listado de `prompts/`), **ARCHIVOS** (árbol de directorios; colapsado por default; al cliquear se despliega debajo del atajo). filo-base ofrece PROGRESO agregado. HOME también lista TPs, bookmarks, fichas de clase, markdowns anotados y calendario.
- Topbar: iniciar/detener la lectura del Markdown abierto (🔊, voz IA), buscar (`b`), practicar (🧠), modo conceptos (☁️ / `x`), modo zen (⛶ / `z`), marcar contenido (`m` / 🏷️, rangos OCR → etiqueta), bookmark del documento actual y ajustes (⚙️ · **General**: modo oscuro persistente; **Tags**).
- **Lectura en voz alta:** el botón 🔊 inicia automáticamente la voz del `.md` y abre un único reproductor flotante de vidrio translúcido sobre el panel de lectura; volver a tocar 🔊 detiene la sesión y oculta el control. El reproductor ofrece play/pausa, stop/cerrar, ±30 segundos y una barra continua con tiempo actual/total para todo el documento, incluso cuando un salto cruza partes internas; permanece disponible en modo zen. La voz es sintética y la interfaz lo informa explícitamente. Mientras suena, resalta la palabra usando timestamps reales obtenidos localmente con `mlx-whisper` y desplaza el lector solo cuando esa palabra sale de la zona central; usa CSS Highlights para no modificar el DOM ni interferir con anotaciones/conceptos. La primera sincronización de cada parte puede demorar unos segundos y luego queda cacheada como `part-NNNN.words.json`, sin una segunda llamada paga a OpenAI. No se debe volver a la estimación proporcional por duración: acumula desfasaje en pausas y cambios de ritmo. Los documentos largos se dividen por párrafos para respetar el límite de la Audio API; se genera una parte a la vez y se precarga la siguiente. El caché vive en `.meta/read_aloud/<repo>/<id-de-ruta>/` dentro de `uba-filo-base`, queda ligado permanentemente a `repo + path` y no se invalida cuando cambia el Markdown. Modelo, voz, velocidad e instrucciones para documentos nuevos: `prompts/read_aloud.json` (overrides: `VIEWER_TTS_MODEL`, `VIEWER_TTS_VOICE`, `VIEWER_TTS_SPEED`). Para regenerar deliberadamente una ruta hay que borrar solo su carpeta de caché correspondiente.
- 🧠 **Pregunta de estudio / simulador de examen:** elige materia, busca un archivo o libro como fuente específica, define un enfoque libre (p. ej. Unidad 1 / primer parcial) y ajusta la complejidad. El programa vigente siempre delimita los temas; los Markdown de exámenes reales disponibles calibran automáticamente el estilo y la exigencia sin copiar consignas. El slider abre en el `default_complexity` de la materia (**Nivel parcial**). La respuesta se corrige de 1 a 10 con rigor proporcional a un parcial presencial manuscrito y se guarda, junto con las referencias de examen usadas, en `.meta/study_progress.json`. Atajo: `\`. Configuración: `prompts/study_questions.json`; contrato: [`docs/agent-contratos/study-progress.md`](../docs/agent-contratos/study-progress.md).
- **PROGRESO:** dashboard con promedio, historial, evolución diaria, rendimiento por complejidad y, en filo-base, comparación entre materias.
- **SUPER GUÍA:** Markdown por programa para Antigua y Fundamentos. Una vez generado se abre como un `.md` normal, directamente sobre `#viewport` —sin tarjeta o dashboard envolvente—, por lo que comparte lectura, anotaciones y modo zen FT Pink con cualquier libro. Cada consigna incluye 🎙️ **Responder oralmente**: captura la respuesta, la transcribe, la evalúa con la rúbrica realista compartida y la guarda en PROGRESO como **Nivel parcial**; el audio no se persiste. La evaluación usa `oral.evaluation_instruction` para no penalizar errores de dicción, reiteraciones, disfluencias ni artefactos plausibles de transcripción cuando el significado sea claro, sin tolerar errores conceptuales. La acción flotante ↻ permite regenerar la guía. La generación procesa todos los temas, crea al menos diez preguntas por tema y responde solo con bibliografía, resúmenes y cursada locales, incluyendo links y citas verificadas. Persiste en `super_guia/README.md`, reanuda por tema desde `.meta/super_guia.json` y toma prompts separados de `prompts/super_guia.json`. Contrato y CLI: [`docs/agent-contratos/super-guia.md`](../docs/agent-contratos/super-guia.md).
- **Exámenes de ejemplo:** la vista **EXÁMENES** cataloga automáticamente los pares `examenes/<instancia>/<stem>.md` + `.pdf` de cualquier materia. El MD se abre para responder mediante comentarios y también alimenta la calibración del generador de preguntas; el PDF conserva el original. Se ignoran `fechas.md`, `README.md` y archivos `TEMPLATE_*`. Cada incorporación exige revisar el prompt/rúbrica de la materia. Procedimiento: [`docs/agent-contratos/examenes-ejemplo.md`](../docs/agent-contratos/examenes-ejemplo.md); prompt de transcripción: [`prompts/EXAMPLE_EXAM_PROMPT.md`](../prompts/EXAMPLE_EXAM_PROMPT.md).
- **Bookmarks:** toggle sobre cualquier documento; sidecar `.meta/bookmarks.json`; lista removible y navegable en HOME de la materia.
- Etiquetas de contenido: `.meta/content_tags.json` por repo. Tags de tipo siempre disponibles (`primaria` / `secundaria` / `optativa`); tags de examen con campo `examen` (matchean `CALIFICACIONES.md`). Un archivo puede tener varios tags (un assignment por tag, mismos rangos). Vista armada `#/<repo>/__tag__/<id>` junta fragmentos `.md` por rangos OCR dentro de un único lector Markdown, sin tarjetas o fondos embebidos; hereda correctamente los modos claro, oscuro y zen. Los resúmenes se titulan `Resumen — …`. Contrato: [`docs/agent-contratos/content-tags.md`](../docs/agent-contratos/content-tags.md).
- Colapsar el menú con el icono de panel (arriba a la derecha del sidebar) o la tecla `v`. Segundo click / `v` otra vez vuelve al ancho default. Arrastrar el borde derecho para ensanchar.
- Buscar documentos (🔍, `b`, o `⌘/Ctrl+K`). Nombres largos se truncan.
- Abrir una pregunta de estudio con `\` (fuera de inputs, textareas y selects).
- En `.md`, botón chico arriba a la derecha (o tecla `n`) para abrir el archivo en Cursor. Junto a él, **PDF** (botón) exporta a PDF (diálogo de impresión) y **DOCX** (tecla `w`) descarga un Word (`.docx`) que un docente puede abrir y comentar. Tecla `p`: ir a una página OCR.
- En `.md`, al seleccionar texto aparece un menú para **resaltar** (verde), **comentar** (subrayado + popup al hover), crear un **Concepto** (explicación Markdown vinculada al fragmento), **editar** (reemplazo directo y contextualizado de la selección en el Markdown) o **generar** (spark de colores → 6 prompts de la materia en `prompts/viewer_generate.json`, incluido **Explicación extendida** → nota **sin encabezados**, con contexto del archivo abierto: autor/obra/sección). El resultado generado es Markdown editable antes de copiarlo o **agregarlo como comentario**. La metadata de resaltado/comentario/concepto vive en `<repo>/.meta/<ruta-del-archivo>.json`; editar sí modifica el Markdown fuente. Contrato de generación: [`docs/agent-contratos/viewer-generate.md`](../docs/agent-contratos/viewer-generate.md).
- **Modo conceptos:** el botón ☁️ o una pulsación de `x` alterna el modo. Cuando está activo, desenfoca los fragmentos asociados y dibuja un contorno multicolor transparente que sigue la silueta escalonada de sus líneas. El concepto se envuelve y centra horizontal/verticalmente dentro del mayor rectángulo interior seguro de esa silueta, dejando visible el texto original desenfocado y sin cruzar el borde. Si el texto conceptual necesita más altura, el panel y su contorno crecen automáticamente: nunca aparece scroll interno. Las selecciones muy breves dentro de citas en bloque —como una atribución bibliográfica— usan el ancho del bloque para que el concepto siga siendo legible. Doble click rápido en ☁️ o doble `x` abre la lista navegable de conceptos del documento. La interfaz generada usa `data-concept-ui` y nunca debe incorporarse al mapa de texto empleado para reanclar anotaciones.
- **Modo zen:** el botón ⛶ o `z` entra en pantalla completa y deja únicamente el Markdown, con tipografía ampliada, en una columna centrada sobre FT Pink (`#FFF1E5`), sin sidebar, topbar ni acciones flotantes. No recrea el lector, por lo que conserva resaltados, comentarios, selección y modo conceptos. `z` o `Esc` sale de pantalla completa y restaura la interfaz; al abandonar el Markdown también se desactiva.
- Al reabrir un `.md`, el viewer vuelve a la última posición de lectura (nº de página OCR si hay, si no el scroll).
- `h` abre un popup con la lista de atajos. `Esc` sale del modo zen o cierra búsqueda, ayuda, ir a página o el menú de materia.
- Dropdown de materia: badge rojo solo con TODOs **en progreso** (`[/]` en `TODO.md`); ⚠️ si hay examen en ≤10 días (`examenes/fechas.md`).
- Atajo **TODO** (`#/<repo>/__todo__`): lista detallada (título + descripción Markdown con links), dropdown de estado (Por hacer / En progreso / Completo), editar, agregar y borrar. Persiste en `TODO.md` (`POST /api/todo`).
- Atajo **CURSADA** (`#/<repo>/__cursada__`): índice de clases (`cursada/README.md`, por fecha y por tipo) + calendario de HOME. En “Por fecha”, el viewer ordena automáticamente de más reciente a más antigua, muestra la fecha como `DD/MM/AA` y presenta “Contenido” como una lista con iconos por tipo; los audios multipartes quedan agrupados como subítems. No aparece en filo-base.
- Atajos **ADMINISTRACION** / **PROMPTS**: listado de esa carpeta (`#/<repo>/administracion`, `#/<repo>/prompts`). **ARCHIVOS** no cambia el hash: abre o cierra el árbol. Abrir un archivo —incluso mediante deep-link— no abre ni modifica el árbol; al pulsar **ARCHIVOS**, el árbol se expande hasta el archivo abierto y lo selecciona.
- Renderiza Markdown (marked + KaTeX) y abre PDFs en iframe; videos con HTTP Range (seek).
- En el árbol, archivos con el mismo stem y distinta extensión (`.pdf` / `.md` / `.epub` / `.txt` / …) son **una sola fila**; a la izquierda, un icono por formato disponible. Click en el icono abre ese archivo.
- Deep-links por hash: `#/12005/cursada/teorico/2026-08-10/notas.md`.

## Requisitos

Python 3.10+. La lectura en voz alta pide los paquetes Python `openai` y `mlx-whisper`: OpenAI genera la voz y MLX Whisper calcula localmente las marcas temporales por palabra. Si faltan, el resto del viewer sigue funcionando. Marked/KaTeX van por CDN. Exportar a Word pide `python-docx`, `markdown` y `beautifulsoup4` (ya están en esta máquina). Las funciones de IA requieren `OPENAI_API_KEY` en el entorno del viewer.

Las versiones opcionales instaladas durante la revisión están en [`requirements-optional.txt`](requirements-optional.txt); no es un lock transitivo. MLX requiere macOS Apple Silicon. `ffprobe` permite leer la duración exacta de MP3 ya cacheados; si falta, el total se presenta como estimado. `pdftotext` se usa para extraer los programas PDF. Mantener el servidor en `127.0.0.1`: no ofrece autenticación ni aislamiento de contenido para publicarlo en Internet.

## Calidad y arquitectura

El [contrato de mantenimiento](../docs/agent-contratos/viewer-calidad.md) define responsabilidades, accesibilidad, persistencia y pruebas. La [auditoría del 04/09/2026](../docs/auditorias/2026-09-04-viewer.md) registra los problemas corregidos y pendientes.

- Audio: `static/read_aloud.js` controla sesiones; `static/read_aloud_alignment.js` alinea secuencias/timestamps sin buscar codiciosamente palabras repetidas. El scroll manual suspende el seguimiento y **Volver a la lectura** lo recupera. Partes sin duración conocida mantienen `≈` en el total. Editar un documento no regenera el caché: palabras nuevas/no alineadas pueden quedar sin resaltar.
- Shell/lectura: `static/app.js`; anotaciones: `static/annotations.js`; práctica/progreso: `static/study.js`; etiquetas: `static/content_tags.js`. `static/dialogs.js` administra foco y Escape. `static/ui.css` agrupa el pulido transversal sin reescribir la geometría de conceptos de `style.css`.
- Persistencia: `storage.py` hace reemplazos atómicos. Historial se actualiza por intento bajo lock; bookmarks/TODO protegen read/modify/write. Los snapshots de anotaciones de dos pestañas aún requieren control de conflictos; no borrar metadata para resolverlo.
- Búsqueda: recorre libros completos por bloques y cachea resultados por archivo/mtime/tamaño/consulta. El límite de 60 afecta resultados visibles, no el tamaño del libro. El cliente descarta consultas anteriores.

Verificación sin llamadas pagas:

```bash
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=viewer python3 -m unittest discover -s viewer/tests -v
node --test viewer/tests/*.test.cjs
PYTHONDONTWRITEBYTECODE=1 python3 viewer/audit.py
```

Los comandos se ejecutan desde la raíz del repo. `audit.py --json` imprime referencias rotas y su ubicación sin escribir nada. El smoke test de navegador (`tests/browser_smoke.js`, ejecutor `tests/run_browser_smoke.cjs`) requiere una sesión aislada de Playwright CLI y audio existente; precondiciones y ejecución en el contrato.

## Conceptualizar un documento completo

La CLI reutilizable [`concepts.py`](concepts.py) crea una anotación conceptual por cada párrafo renderizado, sin modificar el Markdown ni duplicar conceptos existentes. Primero auditar:

```bash
python3 viewer/concepts.py \
  --repo-root ../uba-12001-historia-filo-antigua \
  --dry-run \
  bibliografia/teorico-practico/ficha_de_clase.md
```

Después repetir sin `--dry-run`. Requiere `OPENAI_API_KEY` en el entorno. El criterio se configura por materia en `prompts/viewer_concepts.json` (fallback: `templates/TEMPLATE_VIEWER_CONCEPTS.json`) y puede complementarse por corrida con `--instruction "…"`. Preserva otras anotaciones, guarda checkpoints por lote para reanudar y solo regenera existentes con `--replace`. Contrato completo: [`docs/agent-contratos/viewer-concepts.md`](../docs/agent-contratos/viewer-concepts.md).
