# Viewer local — UBA Filo

El player abre **compacto, con barra de progreso siempre visible**: retroceso/play/avance/stop a la izquierda; velocidad, cerebro y chevron a la derecha. La posición y los tiempos permanecen visibles; el chevron despliega las opciones de práctica; una pausa que requiere respuesta abre sus acciones automáticamente. **Shift + clic** sobre texto Markdown inicia o continúa la narración desde la palabra elegida; el cursor adopta mientras tanto el icono de Lectura. **Shift derecho + → / ←** adelanta/retrocede **10 segundos de audio**, también en zen, sin actuar en campos editables ni modales. Los botones conservan sus saltos de 30 s. Ayuda: `Option/Alt+H`. El menú lateral inicia en 240 px (mínimo redimensionable). La voz IA se informa en la ayuda y el nombre accesible del control, sin etiqueta permanente en el player.

El reproductor ofrece velocidad **1× / 1.5× / 2×**. Se aplica al audio cacheado sin regenerarlo ni consumir API, conserva el tono y recuerda la elección en este navegador. La barra y los saltos de 30 segundos usan tiempo del documento; resaltado y pausas siguen ese reloj a la velocidad elegida. La palabra resaltada se puede arrastrar hasta otra palabra alineada para saltar exactamente a su timestamp, sin regenerar el audio.

SPA HTML dinámica + servidor Python (stdlib) para navegar `uba-filo-base` y los repos de materia hermanos.

**Lecturas por parcial:** cada `__tag__/<id>` muestra materiales con enlaces al documento y selectores tematizados de estado (Por leer → Iniciado → Leído → Aprendido → Incorporado → Omitido, en gris) y criticidad. La tarjeta completa se puede arrastrar desde cualquier punto dentro de su grupo y el orden personal queda guardado por parcial. Catálogo curado en `examenes/<id>/lecturas.json`; progreso y orden personales persistentes en `.meta/reading_progress.json`. Tecla `Option/Alt+'`: popup de bookmarks de la materia con botón Quitar, igual que HOME. [Contrato y QA](../docs/agent-contratos/lecturas-parcial.md).

**Comprensión oral mientras escuchás:** el cerebro del reproductor (arcoíris activo, monocromo apagado) genera automáticamente tres preguntas tras 3 párrafos o 5 minutos reproducidos, siempre al final de un párrafo. Cada pregunta usa el micrófono y la evaluación compartidos, permite revisar la transcripción y queda en PROGRESO. Tras las tres devoluciones, **Continuar lectura** retoma el mismo punto. Cerrar no reanuda; **Omitir ronda y continuar** permite saltearla sin nota. Es opt-in con consumo API. Configuración/prompt: `../prompts/training.json` → `audio`; detalles, límites de cachés legacy y QA: [entrenamiento de examen](../docs/agent-contratos/entrenamiento-examen.md#comprensión-oral-automática-cerebro-del-reproductor).

Atajo `Option/Alt+-`: colapsa todas las secciones desplegables del Markdown si alguna está abierta; vuelve a expandirlas si todas están cerradas. Disponible también en la ayuda `Option/Alt+H`, sin actuar en campos de edición ni diálogos. El encabezado y selector de materias permanecen visibles al desplazar el menú. Los enlaces de formatos usan SVG compartidos, incluidos OCR y exámenes de ejemplo.

**Conversar:** el botón **Conversar** del header, a la izquierda de lectura en voz alta, o la tecla backtick (`) activa la conversación oral sobre el pasaje visible o seleccionado. El avatar flotante inferior muestra el estado y los controles de voz; es el único control flotante, también en zen. Su contexto sigue la lectura y puede buscar en todo el libro. Usa tu misma `OPENAI_API_KEY` personal, con consumo de Realtime. Los subtítulos se alinean localmente sobre la voz Cedar recibida y comparten su reloj de reproducción; se usa un búfer inicial de seis a ocho segundos de voz recibida, sin otra llamada paga ni esperar toda la respuesta. Los turnos sin voz o trabados indican un error recuperable. La voz usa 0,9×. Los modos con subtítulos funcionan por turnos; voz fluida permite interrumpir la conversación para hacer la próxima pregunta. La última palabra de cada bloque de subtítulos permanece al menos un segundo. Activarlo pausa la narración; cerrarlo o navegar libera el micrófono. Ajustes → Conversar permite elegir subtítulos por frases, una palabra a la vez o voz fluida sin subtítulos, y configurar voz, velocidad y tono en este dispositivo. Configuración compartida: `prompts/philosopher.json`. [Contrato y QA](../docs/agent-contratos/modo-filosofico.md).

## Uso

Grabación oral: estado y loader junto al botón; errores visibles también en zen. **Reintentar transcripción** vuelve a enviar el mismo audio a OpenAI (puede consumir API); no vuelve a abrir el micrófono. No se guarda audio en disco: cerrar, cambiar pregunta o grabar otra vez lo descarta. Una respuesta vacía o fallida nunca borra el borrador. `prompts/learning.json` → `oral_evaluation` define la tolerancia transversal a errores de transcripción, además del criterio por materia.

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

- Layout: encabezado del menú fijo y cuerpo desplazable, espaciado uniforme y selector de materia unido al botón. HOME adapta sus columnas al ancho y muestra fichas de clase en una sola columna; `static/home_layout.js` mantiene las alturas sin reconstruir contenido al hacer scroll. Formatos PDF/DOCX/MD usan SVG comunes (`static/icons.js`) con etiquetas accesibles. Acciones no aplicables permanecen visibles y deshabilitadas; Ajustes usa un único scroll interno. Contrato de mantenimiento: [calidad del viewer](../docs/agent-contratos/viewer-calidad.md).
- Lista repos existentes junto a este (`uba-filo-base`, Lógica, Fundamentos, Historia Antigua).
- El árbol **y el calendario de HOME** no muestran carpetas vacías (solo `.gitkeep` / ocultos). Las fechas de `cursada/` se crean de antemano; aparecen cuando hay apunte, lecture o `notas.md` con contenido. El calendario termina en la semana que contiene la última actividad registrada y oculta las semanas posteriores sin actividad.
- Sidebar: **una sola lista de atajos** (no hay bloque de carpetas aparte). Carrera incluye **ESTADO**, una vista de las `CALIFICACIONES.md` de las materias, y omite **PROGRESO** y **EXÁMENES**. Materias: **HOME**, **PROGRESO**, **EVALUAR** (Antigua y Fundamentos), **TODO**, README, CRONOGRAMA, **CURSADA**, TPs, **EJERCICIOS**, **RECURSOS**, **EXAMENES**, BIBLIOGRAFIA, **ADMINISTRACION** y **PROMPTS**. EVALUAR configura parcial, dificultad y modalidad; su única ruta es `__evaluar__`.
- Topbar: iniciar/detener la lectura del Markdown abierto (🔊, voz IA), buscar (`Option/Alt+B`), practicar (🧠), modo conceptos (☁️ / `Option/Alt+X`), modo zen (⛶ / `Option/Alt+Z`), marcar contenido (`Option/Alt+M` / 🏷️, rangos OCR → etiqueta), bookmark del documento actual y ajustes (⚙️ · **General**: modo oscuro persistente; **Tags**).
- **Lectura en voz alta:** el botón 🔊 inicia automáticamente la voz del `.md` y abre un único reproductor flotante de vidrio translúcido sobre el panel de lectura; volver a tocar 🔊 detiene la sesión y oculta el control. El reproductor ofrece play/pausa, stop/cerrar, ±30 segundos y una barra continua con tiempo actual/total para todo el documento, incluso cuando un salto cruza partes internas; permanece disponible en modo zen. La voz es sintética y la interfaz lo informa explícitamente. Mientras suena, resalta la palabra usando timestamps reales obtenidos localmente con `mlx-whisper` y desplaza el lector solo cuando esa palabra sale de la zona central; usa CSS Highlights para no modificar el DOM ni interferir con anotaciones/conceptos. La primera sincronización de cada parte puede demorar unos segundos y luego queda cacheada como `part-NNNN.words.json`, sin una segunda llamada paga a OpenAI. No se debe volver a la estimación proporcional por duración: acumula desfasaje en pausas y cambios de ritmo. Los documentos largos se dividen por párrafos para respetar el límite de la Audio API; se genera una parte a la vez y se precarga la siguiente. El caché vive en `.meta/read_aloud/<repo>/<id-de-ruta>/` dentro de `uba-filo-base`, queda ligado permanentemente a `repo + path` y no se invalida cuando cambia el Markdown. Modelo, voz, velocidad e instrucciones para documentos nuevos: `prompts/read_aloud.json` (overrides: `VIEWER_TTS_MODEL`, `VIEWER_TTS_VOICE`, `VIEWER_TTS_SPEED`). El botón usa el audio guardado sin popup; para generar con otros ajustes se retira primero mediante «borrar narracion generada», con copia recuperable.
- 🧠 **Pregunta de estudio / simulador de examen:** elige materia, busca un archivo o libro como fuente específica, define un enfoque libre (p. ej. Unidad 1 / primer parcial) y ajusta la complejidad. El programa vigente siempre delimita los temas; los Markdown de exámenes reales disponibles calibran automáticamente el estilo y la exigencia sin copiar consignas. El slider abre en el `default_complexity` de la materia (**Nivel parcial**). La respuesta se corrige de 1 a 10 con rigor proporcional a un parcial presencial manuscrito y se guarda, junto con las referencias de examen usadas, en `.meta/study_progress.json`. Atajo: `Option/Alt+\`. Configuración: `prompts/study_questions.json`; contrato: [`docs/agent-contratos/study-progress.md`](../docs/agent-contratos/study-progress.md).
- **ESTADO (Carrera):** consolidado de evaluaciones y notas que lee las `CALIFICACIONES.md` de las materias sin duplicar datos.
- **PROGRESO (materias):** dashboard con promedio, historial, evolución diaria y rendimiento por complejidad.
- **EVALUAR:** pantalla de evaluación individual para Antigua y Fundamentos. Configura parcial, dificultad 1–5 y modalidad escrita/oral. La escrita tiene 30 minutos estrictos; la oral usa grabación temporal y transcripción revisable. Pregunta, devolución y nota se guardan en PROGRESO; el historial local ofrece búsqueda y páginas de diez. Contrato: [`docs/agent-contratos/evaluar.md`](../docs/agent-contratos/evaluar.md).
- **Exámenes de ejemplo:** la vista **EXÁMENES** cataloga automáticamente los pares `examenes/<instancia>/<stem>.md` + `.pdf` de cualquier materia. El MD se abre para responder mediante comentarios y también alimenta la calibración del generador de preguntas; el PDF conserva el original. Se ignoran `fechas.md`, `README.md` y archivos `TEMPLATE_*`. Cada incorporación exige revisar el prompt/rúbrica de la materia. Procedimiento: [`docs/agent-contratos/examenes-ejemplo.md`](../docs/agent-contratos/examenes-ejemplo.md); prompt de transcripción: [`prompts/EXAMPLE_EXAM_PROMPT.md`](../prompts/EXAMPLE_EXAM_PROMPT.md).
- **Bookmarks:** toggle sobre cualquier documento; sidecar `.meta/bookmarks.json`; lista removible y navegable en HOME de la materia.
- Etiquetas de contenido: `.meta/content_tags.json` por repo. Tags de tipo siempre disponibles (`primaria` / `secundaria` / `optativa`); tags de examen con campo `examen` (matchean `CALIFICACIONES.md`). Un archivo puede tener varios tags (un assignment por tag, mismos rangos). Vista armada `#/<repo>/__tag__/<id>` junta fragmentos `.md` por rangos OCR dentro de un único lector Markdown, sin tarjetas o fondos embebidos; hereda correctamente los modos claro, oscuro y zen. Los resúmenes se titulan `Resumen — …`. Contrato: [`docs/agent-contratos/content-tags.md`](../docs/agent-contratos/content-tags.md).
- Colapsar el menú con el icono de panel (arriba a la derecha del sidebar) o la tecla `Option/Alt+V`. Segundo click / `Option/Alt+V` otra vez vuelve al ancho default. Arrastrar el borde derecho para ensanchar.
- Buscar documentos (🔍, `Option/Alt+B`, o `⌘/Ctrl+K`). Nombres largos se truncan.
- Abrir una pregunta de estudio con `\` (fuera de inputs, textareas y selects).
- En `.md`, el lápiz circular verde o `Option/Alt+E` alterna edición y `Esc` también sale. «Editando» aparece a la izquierda del título; `e` sigue siendo texto mientras escribís. El puntero permanece visible y el clic coloca el caret. Podés seleccionar entre párrafos, seleccionar todo y unirlos con Backspace/Delete. `Option/Alt+/` alterna con Markdown raw; `⌘/Ctrl+Z` deshace palabras u operaciones completas y `⌘/Ctrl+Shift+Z` rehace. El texto normal no tiene colores Git. Durante la edición, `Option/Alt+'` muestra u oculta una comparación de sólo lectura sobre el texto renderizado, conservando tipografía y formato: sólo los caracteres agregados en verde y los eliminados en rojo tachado, contra `HEAD`. Otro `Option/Alt+'` vuelve a editar en el caret anterior. Al mostrar cambios aparece un minimapa angosto a la derecha, con líneas modificadas y navegación por clic, arrastre del indicador actual o teclado; al agarrarlo se conserva la posición del pasaje sin saltos. Agregados en verde fluorescente y eliminaciones con tachado rojo centrado; el contenido idéntico no se colorea. Zen mantiene el fondo FT Pink también al editar con tema oscuro. Si el archivo aún no tiene versión en Git, la referencia es el texto al abrir la sesión, sin colorear todo el documento; si no hay repositorio Git se informa. **Sólo `⌘/Ctrl+S` guarda**, con sparks sobre el lápiz y sin toast. Guardar no reinicia la comparación contra Git. Escribir, salir y navegar conservan el borrador en memoria sin guardar; recargar/cerrar advierte si queda pendiente. El botón circular pegado a «Editando» en el header hace **commit y push del archivo guardado**: preserva lo preparado de otros archivos, requiere upstream y rechaza commits pendientes que incluyan otros archivos. Si falla el push, el commit queda local y se puede reintentar. No fuerza pushes ni integra ramas. Cursor (`Option/Alt+N`), PDF y Word (`Option/Alt+W`) conservan sus controles.
- En `.md`, al seleccionar texto aparece un menú para **resaltar** (verde), **comentar** (subrayado + popup al hover), crear un **Concepto** (explicación Markdown vinculada al fragmento), **editar** (reemplazo directo y contextualizado de la selección en el Markdown) o **generar** (spark de colores → 11 acciones configuradas para lectura —Traducir, Explicación Extendida, Simplificar, Diccionario, Explicación Corta, Contrapunto, Comparar, Reconstruir argumento, Mapa conceptual, Resumen de sección y Comprobar comprensión— en `prompts/viewer_generate.json`, incluido **Explicación Extendida** → comentario Markdown estructurado, con contexto del archivo abierto: autor/obra/sección). El resultado generado es Markdown editable antes de copiarlo o **agregarlo como comentario**. La metadata de resaltado/comentario/concepto vive en `<repo>/.meta/<ruta-del-archivo>.json`; editar sí modifica el Markdown fuente. Contrato de generación: [`docs/agent-contratos/viewer-generate.md`](../docs/agent-contratos/viewer-generate.md).
- **Modo conceptos:** el botón ☁️ o una pulsación de `Option/Alt+X` alterna el modo. Cuando está activo, desenfoca los fragmentos asociados y dibuja un contorno multicolor transparente que sigue la silueta escalonada de sus líneas. El concepto se envuelve y centra horizontal/verticalmente dentro del mayor rectángulo interior seguro de esa silueta, dejando visible el texto original desenfocado y sin cruzar el borde. Si el texto conceptual necesita más altura, el panel y su contorno crecen automáticamente: nunca aparece scroll interno. Las selecciones muy breves dentro de citas en bloque —como una atribución bibliográfica— usan el ancho del bloque para que el concepto siga siendo legible. Doble click rápido en ☁️ o doble `Option/Alt+X` abre la lista navegable de conceptos del documento. La interfaz generada usa `data-concept-ui` y nunca debe incorporarse al mapa de texto empleado para reanclar anotaciones.
- **Modo zen:** el botón ⛶ o `Option/Alt+Z` entra en pantalla completa y deja únicamente el Markdown, con tipografía ampliada, en una columna centrada sobre FT Pink (`#FFF1E5`), sin sidebar ni topbar. Los controles de audio y Conversar permanecen disponibles. No recrea el lector, por lo que conserva resaltados, comentarios, selección y modo conceptos. `Option/Alt+Z` o `Esc` sale de pantalla completa y restaura la interfaz; al abandonar el Markdown también se desactiva.
- Al reabrir un `.md`, el viewer vuelve a la última posición de lectura (nº de página OCR si hay, si no el scroll).
- `Option/Alt+H` abre un popup con la lista de atajos. `Esc` sale del modo zen o cierra búsqueda, ayuda, ir a página o el menú de materia.
- Dropdown de materia: badge rojo solo con TODOs **en progreso** (`[/]` en `TODO.md`); ⚠️ si hay examen en ≤10 días (`examenes/fechas.md`).
- Atajo **TODO** (`#/<repo>/__todo__`): lista detallada (título + descripción Markdown con links), dropdown de estado (Por hacer / En progreso / Completo), editar, agregar y borrar. Persiste en `TODO.md` mediante `/api/task-context` con revisión; `/api/todo` conserva compatibilidad histórica.
- **BIBLIOGRAFÍA** (`#/<repo>/__biblioteca__`): catálogo local por edición (carpeta + stem), formatos juntos, cubiertas tipográficas y vista lista/rejilla. Filtros combinables por tipo, obligatoriedad, parcial, estado y formato; URL recuperable al volver del libro. No atribuye al libro completo un alcance confirmado sólo para un recorte. `BIBLIOGRAFIA.md` sigue accesible desde ARCHIVOS.
- **CURSADA** (`#/<repo>/__cursada__`): sesiones por fecha/tipo, tema disponible, notas y recursos; agrupa las partes de audio. Filtros conservados al volver. El enlace a tablas y calendario originales abre `__cursada_indice__`; la fuente sigue siendo `cursada/README.md`. No aparece en filo-base.
- **TPs** (`#/<repo>/__tps__`): tarjetas con consigna, enunciado, desarrollo, fechas y estado declarado. Las optativas permanecen optativas; encontrar un archivo no confirma entrega. El parser usa el destino de los enlaces Markdown relativo al índice y admite rutas legacy desde la raíz.
- **PROMPTS** (`#/<repo>/__prompts__`): editor guiado/JSON para ocho funciones conocidas, con ámbito global/materia y configuración efectiva según cada loader. Validación de esquema, IDs y placeholders; revisión del diff antes de confirmar; conflicto conserva el borrador. Respaldos exactos y restauración como revisión nueva (`config_version`, independiente de `version` del esquema). Guardar no genera contenido ni invalida audio. Muestras de comentarios y Audio consumen API sólo al pedirlas; las demás funciones se prueban en su flujo habitual. Borradores se conservan al navegar dentro de la SPA, no al recargar el navegador. Los prompts Markdown siguen en el listado original.
- **ADMINISTRACION** abre `administracion/`. Los listados originales de carpetas siguen disponibles.
- Renderiza Markdown (marked + KaTeX) y abre PDFs en iframe; videos con HTTP Range (seek).
- En el árbol, archivos con el mismo stem y distinta extensión (`.pdf` / `.md` / `.epub` / `.txt` / …) son **una sola fila**; a la izquierda, un icono por formato disponible. Click en el icono abre ese archivo.
- Deep-links por hash: `#/12005/cursada/teorico/2026-08-10/notas.md`.

## Preparación orientada al aprendizaje

- **HOME → Tu próxima sesión:** elegí modalidad y tiempo disponible. Las propuestas priorizan dificultades y repasos con diversidad temática; no generan contenido hasta que lo pedís.
- **PROGRESO → Mapa de preparación:** tema × habilidad, separado por modalidad. Los intentos sin información histórica suficiente quedan sin comprobar, no se transforman artificialmente en dominio.
- **🧠:** ahora permite elegir tema, operación, modalidad y tiempo. Ofrece pista, cronómetro orientativo y registro de ayuda/confianza. En oral se puede revisar la transcripción antes de evaluar.
- **Devolución:** fuentes concretas, criterios indispensables/sólidos/excelentes y un próximo paso. Reformular, practicar una variante o contestar una repregunta crea otro intento sin borrar el anterior. Si faltan fuentes suficientes o una cita penalizable no se verifica, la evaluación queda sin nota.
- **Referencia humana:** nota y devolución separadas de la IA; la aplicación muestra sus discrepancias y puede usarlas como anclas en evaluaciones posteriores. No modifica CALIFICACIONES ni inventa una validación docente.
- **EVALUAR:** genera una consigna nueva según el alcance y dificultad elegidos. La clave permanece privada hasta la entrega; escrito y oral comparten criterio y persistencia.
- **Lógica:** verificador proposicional local con contraejemplos, sin consumo de API. No verifica primer orden ni deducciones naturales.

Configuración compartida y versionada: [`prompts/learning.json`](../prompts/learning.json), complementaria a `prompts/study_questions.json` por materia. El [contrato de aprendizaje](../docs/agent-contratos/aprendizaje.md) documenta override, esquema, endpoints, estados, pruebas y pendientes; el [registro de implementación](../docs/auditorias/2026-09-05-aprendizaje.md) resume alcance y QA. El promedio IA es descriptivo; no es una probabilidad de aprobar. No se generaron nuevas guías ni se migró el historial al incorporar esta capa.

## Planes, simulacros, manuscritos y audio activo

En **HOME / PROGRESO → Planificar un parcial y practicar un simulacro**, confirmá fecha, temas, modalidad y procedencia. Se genera una agenda local según tiempo diario y dificultades. No modifica fechas oficiales ni supone el alcance por los parciales históricos.

Desde el plan, **Crear simulacro** permite preparar varias consignas con un tiempo total. Se guardan preguntas y borradores; podés cerrar y retomar. El cronómetro empieza al abrir el examen y sigue corriendo al cerrarlo. La corrección llega después de entregar todo; los fallos de API se pueden reintentar sin perder pasos completados.

En cualquier respuesta, **📷 Transcribir respuesta manuscrita** admite hasta cuatro fotos (12 MiB total), con miniaturas y orden de páginas. Se envían a OpenAI sólo al pulsar transcribir. Revisá el texto y las dudas antes de incorporarlo al borrador; no se guardan las fotos.

En el reproductor, activá **Pausas para practicar**. Al terminar un fragmento podrás pedir una pregunta sobre lo escuchado o continuar el audio. La voz no se reanuda sola al cerrar la pregunta; los saltos y el scroll conservan su comportamiento habitual.

Prompts y límites: [`prompts/training.json`](../prompts/training.json), con override opcional por materia. Persistencia: `.meta/study_plans.json`, `.meta/study_simulations.json` y el historial existente. [Contrato y pruebas](../docs/agent-contratos/entrenamiento-examen.md).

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

### Respaldo de lecturas TTS

El caché `.meta/read_aloud/` de `uba-filo-base` se incluye en Git: conservar juntos los MP3, `manifest.json` y `part-NNNN.words.json` para recuperar voz, texto original y sincronización sin regenerar. Sólo se excluyen escrituras temporales (`*.tmp`) y locks (`*.lock`). No agregar exclusiones generales para esta carpeta ni borrar audios sin pedido. El caché es progresivo: respalda las partes ya generadas, no garantiza que cada libro esté completo. Los archivos nuevos requieren commit y el respaldo remoto requiere push autorizado; quitar el ignore no constituye por sí solo un backup externo. Considerar el tamaño creciente del repositorio y la privacidad/licencias del material antes de publicarlo.

- **Solo comentarios:** botón de resumen inmediatamente a la izquierda de Buscar documentos, o tecla `Option/Alt+8`. Alterna el Markdown con sus comentarios numerados en orden de aparición, separados por bordes. Recuerda el scroll de comentarios por documento durante la sesión (también al recargar). Al volver al texto, alinea arriba el pasaje del primer comentario visible; conserva los nodos originales y usa la posición previa si el comentario no tiene un ancla disponible; detiene la lectura de audio al entrar. No actúa mientras se escribe o hay un diálogo abierto.

- **Progreso de lectura:** dos chips junto al título muestran el porcentaje de scroll y los minutos restantes aproximados: `palabras × (1 − progreso) / 200`, redondeados hacia arriba. Cambian con la vista de texto/comentarios; en zen aparecen más grandes arriba a la derecha. Indican posición, no acreditan comprensión ni lectura efectiva.
- **Audio de comentarios:** en modo `Option/Alt+8`, el botón de voz lee todos los comentarios ordenados por su pasaje. Manifiesto, MP3 y alineación usan un caché independiente del texto (`path + \0comments` como clave interna). Ambos cachés son permanentes: editar comentarios no regenera audio existente. Cambiar de vista detiene la sesión y selecciona el otro audio. Las pausas de práctica/comprensión del libro no se habilitan para comentarios. QA sin consumo API: `test_comment_audio.py`, `browser_reading_progress.js`. Los cambios de backend requieren reiniciar `viewer/serve.py`.

- **Seguimiento de comentarios:** al entrar al 30% inferior del área útil, el audio espera el fin de un punto o bloque (párrafo/ítem/celda). En bloques largos sin puntuación, avanza antes de que la palabra quede oculta por el reproductor. El scroll manual sigue suspendiendo el seguimiento.

### Comentarios y resaltados (octubre de 2026)

Los comentarios permiten título, etiquetas, orden y una apertura por documento. Desde el popup, **Agregar otro** crea una nota en la misma selección; Enter/espacio también abre la marca. El modo **8** permite filtrar etiquetas y volver al texto conservando la posición. **Quitar de la selección** conserva los extremos no seleccionados del resaltado; **Quitar resaltado completo** aparece si sólo se intersecta una marca.

Los guardados exigen revisión; ante un conflicto, el borrador sigue abierto y se puede cargar la versión actual para comparar. La migración v1→v2 sucede al guardar ese documento y respalda sus bytes en `.meta/.backups/annotations/`. No se reescribe el corpus al iniciar. El audio filtrado está deshabilitado y una grabación antigua de comentarios no se sincroniza con notas editadas. Ver [alcance y pruebas del incremento](../docs/planes/2026-10-01-evolucion-viewer/implementacion.md).


## Generación enriquecida y autores

Generar usa las acciones configuradas en `prompts/viewer_generate.json` y añade las acciones compartidas que no estén ya definidas por la materia. El menú agrupa por propósito. Los mapas guardan datos validados y ofrecen gráfico con lista textual; las respuestas de práctica pueden quedar ocultas. Política troncal: `prompts/comment_generation.json`; admite overrides por materia.

Comentarios y fuentes comparten un renderer sanitizado con DOMPurify local, compatible con KaTeX, tablas y `details`. El editor de comentarios admite hasta ocho imágenes/enlaces de video con título y procedencia. Los videos abren por click; las imágenes reservan espacio y tienen fallback. No hay buscador externo ni inferencia de licencias.

Las fichas globales viven en `carrera/autores/`; el catálogo tiene 45 autores al 04/10/2026. Para agregar o actualizar, seguir [el procedimiento](../carrera/autores/README.md#agregar-o-actualizar-una-ficha). Una selección ofrece `Agregar` → `Autor`, y el catálogo ofrece `Agregar autor`: desde tres caracteres buscan sin red en un índice local de personalidades con entrada propia en la Stanford Encyclopedia of Philosophy, con nombres y aliases resueltos mediante Wikidata, y crean una ficha borrador que se abre para revisión. Los resultados muestran sólo el nombre y priorizan coincidencias canónicas y por apellido sobre aliases secundarios. Los nombres se detectan sin distinguir mayúsculas ni acentos, incluso entre spans; aliases multilingües y variantes como `St.`Option/Alt+/`San`Option/Alt+/`Santo` pueden resolver una misma ficha inequívoca. Código, fórmulas e interfaces quedan excluidos; los enlaces originales permanecen. «Autores mencionados» ofrece acceso con teclado sin convertir cada aparición en un tab stop. `Option/Alt+T` comparte la preferencia de popups y oculta el subrayado de autor; las notas personales se conservan. En modo 8, las menciones de autores dentro del cuerpo de un comentario también siguen `Option/Alt+T`, sin repetir fichas biográficas ni agregarlas al resumen; su popup se puede arrastrar igual que el de un comentario regular.

**AUTORES** en Carrera Filo (`#/base/__autores__`) abre una lista filtrable por nombre/aliases y contenido; elegir un autor muestra su ficha vigente, y Atrás vuelve al catálogo, no a HOME. Las miniaturas usan los banners originales con recorte CSS centrado; el banner no se repite dentro de la biografía. Las fichas usan síntesis originales sustanciales en español basadas en entradas individuales de SEP cuando existen; cuando no, incluyen el artículo específico de Wikipedia en español con atribución CC BY-SA 4.0. Apariciones y recursos relacionados se muestran completos, sin paginación. Los cambios utilizan revisión SHA-256, respaldo exacto y conflictos con borrador conservado. Otras pestañas invalidan su caché mediante BroadcastChannel y al recuperar foco. El catálogo y sus apariciones se derivan de las fuentes; no escriben en libros ni sidecars. El índice excluye archivos mayores de 2.5 MB y lo informa.


## Audio configurable y versiones

Ajustes → Audio guarda automáticamente voz, perfil, velocidad (dropdown) y omisiones. Guardar preferencias no genera audio. «Probar voz», junto a Voz/Perfil, reproduce la combinación cacheada del banco de voces; no hay sección Comparar. Ver [contrato vigente](../docs/agent-contratos/viewer-calidad.md#ajustes-de-audio-y-muestras-de-voces).

El botón principal usa el audio guardado aunque cambien ajustes o fuente; sin audio prepara una narración directamente, sin menú. «borrar narracion generada», junto a Cursor, usa el mismo icono de audio en rojo y sólo aparece con partes preparadas. Detiene la sesión y retira el caché del documento/modo actual; el siguiente clic genera de nuevo. La retirada conserva una copia recuperable bajo `retired/`, fuera de la búsqueda normal. No borrar cachés para resolver conflictos ni para aplicar cambios visuales.

Las generaciones nuevas viven bajo `.meta/read_aloud/<repo>/<hash>/generations/<uuid>/`; `index.json` identifica la activa. Cada manifiesto fija fuente, voz y omisiones; partes faltantes y práctica usan esa identidad. La velocidad de reproducción es independiente. La posición se guarda por materia/documento/modo/narración: volver y pulsar audio reanuda desde el offset escuchado, incluso tras recargar. No reproduce automáticamente al navegar ni hereda el tiempo al regenerar; una narración finalizada vuelve al inicio. Funciona sin activar registro de actividad. La extracción omite tablas y notas identificadas según configuración, conserva números académicos y une frases incompletas cortadas por páginas OCR. Las etiquetas visuales «pag. N» preservan el número original de navegación. Los comentarios filtrados siguen sin audio. Las entregas de incrementos describen antecedentes; para modificar la función seguir [mantenimiento vigente](../docs/agent-contratos/mantenimiento-viewer.md).


## Recursos, parciales y continuidad

RECURSOS (`__recursos__`) descubre los archivos de `resumenes/` sin moverlos ni registrar metadata al abrir. Filtra por tipo, tema y parcial. Agregar permite registrar un archivo existente, crear un Markdown vacío o importar hasta 5 MiB bajo `resumenes/`, con revisión previa y confirmación explícita. No sobrescribe archivos ni genera IA. El catálogo vive en `.meta/resources.json` y usa revisión SHA-256 y respaldo. Recargar conserva el formulario ante conflictos.

Las rutas HTML históricas abren una proyección aislada, sin modificar el archivo original. El iframe permite scripts e impresión, excluye acceso al origen de la aplicación y usa CSP para bloquear conexiones, objetos y formularios. Assets locales sólo dentro del paquete del recurso; enlaces a fuentes se validan por una lista del servidor. La versión Markdown sigue disponible. Se bloquean escrituras HTTP con `Origin: null` desde contenido aislado.

EXÁMENES separa la instancia visitada del parcial activo. HOME permite elegir el parcial activo; se guarda por materia. Sin elección explícita se usa la próxima fecha del calendario, o la última si ya pasaron todas. Navegar pestañas no cambia esa elección. Conserva rutas `__examenes__/<id>/lecturas|practica|recursos|ejemplos`. Lecturas es el panel inicial; no modifica manifiestos ni tags académicos. Las flechas cambian de tab y mantienen el foco. PROGRESO pagina el historial de diez, ordena por respuesta/creación/ID y conserva notas ausentes. La cobertura obligatoria necesita requisito, alcance confirmado y procedencia; los recortes requieren estado propio. Aprendido/Incorporado siguen siendo apreciaciones personales. El historial de práctica informa modalidad y ayuda; sus agregados no se atribuyen a un parcial sin correspondencia explícita.

HOME ofrece Retomar con título destacado, selector de parcial activo y Recursos. Las prioridades de hoy sólo aparecen si hay tareas seleccionadas. Fichas, anotaciones y calendario ocupan cada uno el ancho completo, visibles y apilados. Abrir Cronograma, índices administrativos o prompts no reemplaza la lectura de Retomar. Continuar guarda ruta real, modo y posición en localStorage, independientemente del registro de actividad. Escuchar exige click y usa reproducción directa: retoma el tiempo sólo si coincide la generación guardada. Quitar referencia permite salir de una lectura inexistente.

TODO muestra todas las tareas, incluidas las completadas, sin botón fijo ni bloque Ahora. Priorizar permite destacar hasta tres tareas por materia en HOME, elegidas manualmente. Guardar como tarea aparece en comentarios Duda, abre un borrador editable y sólo escribe al guardar. Mantiene un enlace al ID del comentario y su documento; completar conserva descripción y sublistas. Una nota eliminada o sin ancla muestra un aviso al regresar. Las ediciones de TODO y Ahora comparten revisión y respaldo; no se crean tareas por añadir una etiqueta.

Ajustes → Actividad permite un registro local opcional, desactivado inicialmente. Guarda eventos acotados sin texto de libros o respuestas, en `.meta/activity/YYYY-MM.json` por materia, con IDs para reintentos. Deduplica presencia y reloj de audio entre pestañas; cobertura de audio distingue generación/parte, saltos y reescuchas. Exportar o borrar sólo actividad no toca preguntas ni estados de lectura. La observación es aproximada, no mide atención ni declara aprendizaje. La cola en memoria puede perder los últimos intervalos al cerrar abruptamente. Ver [entrega del incremento 4](../docs/planes/2026-10-01-evolucion-viewer/incremento-4.md).

## Evaluar y Cuaderno

EVALUAR usa el generador y evaluador compartidos. La pantalla inicial define parcial, dificultad y modalidad; después presenta una sola consigna y conserva el resultado en `.meta/study_progress.json`. No mantiene un banco paralelo ni respuestas desplegables. Detalles: [evaluar](../docs/agent-contratos/evaluar.md).

En Zen, **Índice** abre arriba a la izquierda un panel con enlaces jerárquicos y bullets que ocupa la altura disponible. La tecla `Option/Alt+I` abre o cierra ese panel. No hay opciones de papel ni anillas; se mantienen los mismos nodos del lector. Escape cierra primero el panel; Option/Alt+Z cierra el panel y sale de Zen. Los nuevos archivos Markdown siguen el [contrato de encabezados](../docs/agent-contratos/markdown-indice-zen.md) para que el panel muestre sus secciones.

Carrera Filo busca fichas y vincula apariciones/recursos por fuentes o coincidencias textuales. El índice no representa aprobación académica. [Entrega 6](../docs/planes/2026-10-01-evolucion-viewer/incremento-6.md).

## Revisión de interfaz del 02/10/2026

Presentación común de pantallas en `static/screens.css`; la tipografía del lector y los controles de audio conservan sus módulos. El menú lateral se desplaza sin mostrar barra de scroll. Los controles `hidden` permanecen ocultos incluso cuando comparten estilos de botón.

Bibliografía usa tarjetas enteras clicables y acciones de formato independientes. `book_covers.json` asocia rutas exactas a portadas de internet y su procedencia; no se asignan cubiertas por coincidencias vagas de títulos. Las imágenes se sirven desde Open Library, con atribución. Si faltan o fallan, se usa la primera página del PDF local, si existe; el título siempre queda disponible. La edición de la imagen puede diferir de la del archivo. `pdftoppm` es opcional para miniaturas, almacenadas fuera de los repos en el directorio temporal. Nunca se altera el libro ni su caché de audio. Filtros: OR dentro de una categoría, AND entre categorías; URL y preferencias recuperables.

Cursada presenta tema, fecha y acciones de apunte, notas y grabación; el filtro se restablece con Quitar filtros. TPs distingue consigna, desarrollo y carácter optativo. Recursos busca en títulos, rutas, descripciones y temas, tolerando acentos; ofrece sólo opciones presentes en el catálogo. Añadir material mantiene revisión antes de guardar. Prompts muestra nombres de acciones, con JSON, restauración y prueba opcionales.

Progreso computa también los documentos de listas legacy por etiquetas. La distribución de estados de documentos no acredita un recorte ni obligatoriedad. Los porcentajes de alcance confirmado siguen siendo conservadores.

QA y limitaciones: [auditoría de UX](../docs/auditorias/2026-10-02-revision-ux.md). Regresión principal: `tests/browser_ux_repair.js` (catálogos reales; escrituras bloqueadas), además de fixtures de conflictos, audio, anotaciones, HTML aislado y práctica.

## Performance de Markdown largos

Los libros completos mantienen una sola página, búsqueda por todo el documento, índice Zen y saltos a cualquier página OCR. El catálogo de autores se prepara una vez, las anotaciones comparten un mapa de texto y la página actual se localiza sin medir todas las páginas en cada consulta. Los recuentos de palabras agrupan cambios consecutivos. No se modifican libros, metadata ni audio guardado.

Regresión aislada: `tests/browser_long_markdown.js` con 650 páginas y cientos de anotaciones; detalles, mediciones y límites en [calidad del lector](../docs/agent-contratos/viewer-calidad.md#performance-de-libros-completos).
