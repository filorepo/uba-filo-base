# AGENTS.md — uba-filo-base

Instrucciones mínimas para agentes que operan en este repositorio.

**Notas al pie: regla obligatoria para todo Markdown generado o regenerado:** al generar o regenerar documentos, delimitar cada nota completa y sus continuaciones con las marcas explícitas del [contrato de notas al pie](docs/agent-contratos/notas-al-pie.md). Conservar el texto visible y la paginación; el audio omite los bloques marcados. Aplicar después de `sk ocr` y cotejar límites con la fuente. Las llamadas a notas deben escribirse siempre como `<sup>…</sup>`, incluso dentro de una oración; delimitar además el cuerpo completo. Esto también rige para generación directa fuera de `sk`.

**Enriquecer una fuente Markdown:** cuando el estudiante pida «enriquecer» un artículo o libro, seguir el [contrato de enriquecimiento](docs/agent-contratos/enriquecer-fuente.md): OCR cotejado, resaltados pertinentes, comentarios Markdown estructurados y desarrollados (resumen en el título, tablas/esquemas e imágenes verificadas cuando ayuden) y conceptos breves anclados a uno–cinco párrafos, preservados en `.meta/` y verificados en el viewer.

**Listas de lectura por parcial:** seguir [contrato de lecturas](docs/agent-contratos/lecturas-parcial.md) y [prompt de mantenimiento](prompts/READING_LIST_PROMPT.md). Catálogo curado en `examenes/<instancia>/lecturas.json`; estados/criticidad personales en `.meta/reading_progress.json`. Preservar rangos, grupos de alcance, faltantes y progreso. No inferir aprendizaje ni inclusión en examen. Bookmarks: tecla `Option/Alt+'`, eliminación en HOME/popup; nunca borrar documentos.

**Todo Markdown futuro:** al generar o regenerar cualquier archivo `.md`, aplicar el [contrato de encabezados para el índice Zen](docs/agent-contratos/markdown-indice-zen.md). El archivo final debe contener encabezados ATX reales (`#` a `####`) que representen sus partes y permitan poblar el índice. Para un documento extenso, incluir secciones `##` y subsecciones cuando correspondan; para uno breve, al menos un título descriptivo. No hace falta adaptar los Markdown existentes salvo pedido expreso. Obligatorio también: una línea física por párrafo de prosa y unión de palabras partidas por maquetación, conservando guiones léxicos y los saltos estructurales de listas, tablas, versos, código y fórmulas.

**Extras / libros independientes:** ante «agregar un libro en Extras», seguir el [contrato de Extras](docs/agent-contratos/extras-libros.md) y [AGENTS de Extras](../extras/AGENTS.md). Repo `../extras`, ID `extras`, único menú Libros; PDF + Markdown completo vía `sk ocr` local sin `--use-llm`, encabezados para índice Zen y ficha título/autor. No corresponde a materias ni al plan de carrera.

- **Formato visible de fechas:** toda columna Markdown de fecha —encabezada `Fecha`, `Fecha ...`, `Inicio` o equivalente— usa exclusivamente `DDD DD/MM/AA` en español (por ejemplo, `Jue 08/10/26`), sin horarios anexos; los rangos llevan el día de la semana en ambos extremos. Excepciones técnicas: `cursada/README.md` y `examenes/fechas.md` conservan ISO `YYYY-MM-DD` porque el viewer los parsea.

## Qué es

Repo **troncal** de la Licenciatura en Filosofía (FI UBA). Información de carrera, docs de ingreso y links a repos de materias. No es el campus ni un repo de una materia puntual.

## Antes de editar

1. Leer `README.md`.
2. Si el usuario pregunta **qué hay que hacer**, **qué está pendiente** o el estado de tareas troncales/carrera: leer y actualizar [`TODO.md`](TODO.md) (marcadores `[ ]` / `[/]` / `[x]`). Pendientes de una materia puntual viven en el `TODO.md` del repo de esa materia.
3. No inventar estados de aprobación, notas ni correlatividades sin fuente en el repo o indicación del usuario.
4. El plan tentativo está en `docs/plan/PLAN_CARRERA.pdf` (volcado en `docs/plan/README.md`). Resumen de planes: `docs/ingreso/planes-de-estudios-resumen.md`.
5. Para cambios del viewer: leer el [contrato de calidad y mantenimiento](docs/agent-contratos/viewer-calidad.md). Establece módulos responsables, invariantes de audio/scroll/foco, persistencia y pruebas sin generación paga. La [auditoría del 04/09/2026](docs/auditorias/2026-09-04-viewer.md) distingue correcciones implementadas de deuda pendiente.
   Encabezados de tablas: mantener títulos completos en una línea en comentarios y demás vistas; sólo el cuerpo de las celdas envuelve. El exceso de ancho se desplaza dentro de la tabla, no del lector/popup. Política en `style.css` y regresión `viewer/tests/browser_tables.js`; no corregirlo abreviando títulos en los archivos de las materias.
   Conceptos (`Option/Alt+X`): paneles con margen izquierdo común y ancho completo, texto centrado en ambos ejes, espacio reservado para «Concepto / Editar», mínimo 16 px de separación reservada en el flujo del texto, sin desplazar paneles fuera de su propia ancla ni acumular reservas al redibujar; alternar `Option/Alt+X` conserva el mismo pasaje y sin marcas de página, incluidas las legacy `<!-- PAGE N -->`. Ver [presentación y QA](docs/agent-contratos/viewer-calidad.md#presentación-del-modo-conceptos).
6. Para práctica, recomendaciones, mapa de preparación o evaluación: leer también el [contrato de aprendizaje](docs/agent-contratos/aprendizaje.md). Política compartida configurable: [`prompts/learning.json`](prompts/learning.json), con override opcional por materia. Preservar historial, distinguir ayuda/modalidad y no interpretar notas IA como probabilidad de aprobación.
7. Para planes confirmados, simulacros completos, manuscritos o pausas de audio: leer [entrenamiento de examen](docs/agent-contratos/entrenamiento-examen.md). Configuración: [`prompts/training.json`](prompts/training.json). No inferir alcance de parciales, no mostrar claves antes de entregar, no persistir fotos ni exponer credenciales durante inspecciones/QA.
8. **Comprensión oral automática del libro:** cerebro del reproductor, opt-in y consumo API visible. Ventana predeterminada: 3 párrafos o 300 segundos reproducidos, al finalizar un párrafo; tres preguntas orales por ronda. `static/audio_recall.js` calcula límites; `read_aloud.js` pausa/reanuda sin modificar DOM ni caché; `training.audio_round` resuelve el rango desde el caché y guarda tres intentos con idempotencia; `study.js` reutiliza grabación/evaluación. Prompts y frecuencia en `prompts/training.json` → `audio`. No confundir párrafos con partes TTS, no acreditar saltos ni usar el texto actual si difiere del audio. Contrato y QA en entrenamiento-examen.

## Mantenimiento de las funciones del viewer

**Design system:** para nuevas tarjetas o arrastre, seguir [estándar compartido](docs/agent-contratos/design-system.md): tarjetas compactas, arrastre desde el cuerpo sin agarradera, espacio «Soltar aquí» con bordes punteados de 3 px y desplazamiento animado de tarjetas vecinas, sin zoom general, controles independientes, teclado y papelera abajo a la derecha. Reutilizar `ViewerReorder.mount` de `reorder_cards.js` y los tokens `--reorder-*` de `screens.css`; no habilitar otras secciones por defecto. Cronograma usa una proyección HTML de `CRONOGRAMA.md` según [modelo estandarizado](docs/agent-contratos/cronograma.md), preservando la fuente.

Después de cambios del viewer, reiniciar el servidor local en `127.0.0.1:8765` para activar el código nuevo y comprobar la página recargada. Conservar datos, cachés y configuración; reiniciar no implica sincronizar ni publicar.

**Atajos de caracteres:** todos usan `Option/Alt + carácter` en lectura y edición. Las teclas sin modificador son texto; conservar Esc, navegación y ⌘/Ctrl+S/Z/K. Resolver Option mediante `KeyboardEvent.code`, preservando composición y AltGraph, y no interceptar formularios ni campos de búsqueda. Ayuda y tooltips deben mostrar la combinación completa.

**Orbe:** fuera del menú de Carrera; se conserva el enlace directo (`#/base/__orbe__`); primera iteración visual con Crystalized Ball y Tech Text locales, fondo oscuro y variante estática para movimiento reducido. Conservar liberación de animaciones/WebGL al salir; alcance y QA en [mantenimiento vigente](docs/agent-contratos/mantenimiento-viewer.md#orbe-carrera).

Antes de extender o actualizar cualquiera de estas funciones, leer [mantenimiento del viewer](docs/agent-contratos/mantenimiento-viewer.md) y el [contrato de calidad](docs/agent-contratos/viewer-calidad.md). Estos documentos describen el comportamiento vigente; los planes y entregas de incrementos son históricos y no deben reintroducir controles descartados después.

- **Agregar/actualizar autores:** seguir [procedimiento de fichas](carrera/autores/README.md#agregar-o-actualizar-una-ficha). Ficha única global en `carrera/autores/<id>.json`, Markdown en `body_md`, fuentes verificables y aliases inequívocos. `Agregar` → `Autor` y `Agregar autor` del catálogo conservado por enlace directo buscan desde tres caracteres exclusivamente en el índice local versionado `carrera/author_names.json`; actualizarlo sólo de forma explícita con `python3 viewer/sync_author_names.py`, nunca durante una búsqueda. Al elegir una identidad crean un `draft` con `content_schema_version: 1`, URL SEP y la estructura canónica estricta; nunca marcan una ficha como revisada automáticamente. El contenido es una síntesis original fiel en español de SEP, no una copia o traducción íntegra; la revisión valida secciones, orden y ausencia de instrucciones de plantilla. **Apariciones** permanece derivada del corpus, completa y sin paginación. Incluir aliases lingüísticos inequívocos y resolver acentos/tratamientos sin agregar palabras comunes. Guardar con `authors.save`, revisión y respaldo; conservar procedencia Wikipedia y medios. No editar libros/sidecars para insertar biografías. Mantener búsqueda por nombre primero, vista acotada y «...» sin borde; sin «Ficha revisada», nombres de archivo de imagen ni créditos junto a la imagen.
  Procedimiento obligatorio para una ficha nueva: (1) resolver primero la identidad canónica y su entrada individual; (2) ejecutar `sk sep <slug-o-apellido-en-inglés> -o __data/sep/<id>.html`, tratando `sk sep` como caja negra y sin inspeccionar su implementación; `__data/` debe seguir ignorado por Git; (3) usar ese HTML temporal como fuente de trabajo para completar en español la estructura canónica y registrar URL, fecha y SHA-256 del snapshot; (4) elegir de forma aleatoria un PNG de otro autor en `viewer/static/author_banners/`, abrirlo sólo como referencia visual y generar mediante OpenAI Image API —con `OPENAI_API_KEY` ya configurada, nunca expuesta— una ilustración nueva del autor, conservando estilo, relación de aspecto y dimensiones de la referencia; (5) guardar el resultado como `viewer/static/author_banners/<id>.png`, verificar dimensiones y visualización, y conservar el prompt/procedencia editorial; (6) después de guardar y validar la ficha, borrar `__data/sep/<id>.html` y comprobar que no quede ninguna copia del HTML dentro del proyecto. El HTML nunca es una salida persistente. Si el proceso falla después de descargarlo, eliminarlo igualmente antes de cerrar el trabajo. La generación de imagen es un consumo API explícito: no ejecutarla durante búsquedas ni al crear automáticamente el `draft`; se realiza como paso editorial deliberado.
- **Audio:** reproducción directa y borrado explícito según la convención de abajo. Recordar posición por materia/ruta/modo/generación; volver y pulsar audio reanuda, sin reproducción automática al navegar. Una narración nueva no hereda el tiempo anterior. Ajustes se guardan automáticamente; velocidad con dropdown, «Probar voz» al lado de Voz/Perfil y banco de combinaciones cacheadas. Sin botón Guardar, rueda grande, sección Comparar ni avisos repetidos de selección/guardado. Nuevas narraciones unen frases interrumpidas por `.ocr-page`; no regenerar audio guardado por una corrección visual o de extracción. Etiquetas de página pequeñas «pag. N», conservando el número usado para navegación.
- **PROMPTS:** tabla de dos columnas; clic abre sólo Volver, editor del archivo JSON/MD y Guardar cambios. Mantener validación, revisión, respaldo y borrador ante conflicto; guardar no genera contenido.
- **Imágenes del lector:** usar `width="50%"` para un ancho porcentual explícito; el marco se centra automáticamente. No usar estilos inline en el Markdown: se eliminan al sanitizar. Ver [imágenes del lector](docs/agent-contratos/mantenimiento-viewer.md#imágenes-del-lector).
- **Lectura/UX:** ocultar barras de scroll en toda la app conservando desplazamiento. Zen ofrece sólo Índice arriba a la izquierda, lista de enlaces con bullets y toda la altura disponible; sin anillas/papel. `Option/Alt+I` abre y cierra el índice en normal y Zen, con sparks; botón a la derecha de Zen y panel flotante sobre el lector; Option/Alt+Z sale incluso con Índice abierto; Escape cierra primero el panel. Contador del modo 8 alineado con el selector. Su lista incluye sólo comentarios sobre la fuente; las notas sobre esos comentarios conservan el padre y se muestran mediante hover sobre el pasaje marcado, sin cambiar filtro ni posición. Botones de Actividad usan el estilo compartido y cursor de acción.
- **Edición Markdown:** `Option/Alt+E` entra o sale de edición fuera de formularios/modales; `Esc` sale, y `e` se escribe normalmente durante la edición. Lápiz circular verde y etiqueta «Editando» a la izquierda del título. Una sola superficie permite selección entre párrafos y unión con Backspace/Delete; Deshacer/Rehacer agrupa palabras y operaciones. Comparación contra Git `HEAD`: `Option/Alt+'` alterna agregados verdes y eliminaciones rojas inline por carácter, sin bloquear la escritura. `Option/Alt+/` cambia entre renderizado y raw conservando el carácter del cursor y el pasaje visible. Raw abre con colores Git y minimapa; conserva saltos físicos y wrapping suave. Archivos sin `HEAD`: usar el texto al abrir la sesión como base, sin marcar todo como agregado. En raw o al activar la revisión renderizada, minimapa navegable a la derecha con las líneas modificadas; agregados fluorescentes y tachado rojo centrado. Sin panel de bloques raw ni colores en el texto normal; contenido idéntico no genera marcas. Guardar exclusivamente con `⌘/Ctrl+S`, con sparks y sin toast de guardado. Botón circular pegado a «Editando» en el header: commit y push sólo del archivo guardado, preservando otros cambios preparados; exige upstream y rechaza commits pendientes de otros archivos. Si falla el push, conserva el commit y permite reintentarlo. No autoguardar al escribir, perder foco, terminar edición o navegar. Conservar borradores, revisión y respaldos según [mantenimiento](docs/agent-contratos/mantenimiento-viewer.md) y [calidad](docs/agent-contratos/viewer-calidad.md).

Para cada futura modificación, actualizar el contrato correspondiente y sus referencias en AGENTS si cambia una regla. Verificar el flujo afectado sin escribir datos reales ni consumir API paga durante QA. No asumir que una prueba de interfaz verifica la calidad acústica de la voz.

## Notas docentes y organización del viewer

**Notas reales:** fuente única `<materia>/CALIFICACIONES.md`, editable desde las tarjetas de PROGRESO y consumida por ESTADO de Carrera. Cuando el estudiante informe una calificación, actualizar ahí la fila correspondiente (o agregarla si falta); las pantallas la releen automáticamente al abrir, sin espejo JSON ni cambios en el historial IA. Notas numéricas 0–10, Aprobado/Desaprobado o TBD; fechas visibles en español. El umbral configurable afecta sólo colores. El editor permite seleccionar nota numérica o Aprobado/Desaprobado; confeti sólo tras guardar Aprobado o una nota mayor que 7, respetando movimiento reducido. Contrato: [calificaciones](docs/agent-contratos/calificaciones.md).

**Recursos:** entrar compacta el menú izquierdo. Tarjetas compactas reordenables desde su cuerpo o `Alt + flechas`, sin botón de arrastre, con contornos punteados durante el gesto, con orden persistente por materia y sin drag and drop en HOME. Acciones al pie, papelera a la derecha y «Agregar» verde con más; menú compacto sin escalado en hover. Ver [orden y presentación](docs/agent-contratos/mantenimiento-viewer.md#orden-y-presentación-de-recursos). Borrar exige revisar el archivo principal y la versión Markdown declarada; retira esos archivos de `resumenes/` o `recursos/` y el registro, con copia recuperable y validación de revisión/contenido. No borrar fuentes de bibliografía, índices ni assets compartidos. **Material Exámenes** conserva la ruta `__examenes__`; «Completo» es el rótulo visible de la clave histórica `Aprendido`, sin migrar estados. El header superior omite el nombre de la materia en todas las rutas. Las secciones muestran su nombre en mayúsculas y bold dentro de un recuadro redondeado con fondo verde muy suave; los documentos muestran sólo su título junto a los indicadores. El warning de examen próximo del selector de materias usa la variante SVG bold de trazo 2,25. Detalles en [mantenimiento](docs/agent-contratos/mantenimiento-viewer.md).

## Dónde va cada cosa

**Presentación del player:** compacto por sesión, transporte izquierdo y velocidad/cerebro/chevron derechos; barra de progreso y tiempos siempre visibles, incluso colapsado. Sólo las opciones de práctica son plegables, con apertura automática ante una nueva pausa. Shift derecho + ←/→ busca ±10 s; botones ±30 s. Paleta propia de zen y selectores compartidos. No tocar caché ni prompts de voz por cambios visuales. Contrato y regresión: `viewer-calidad.md` / `viewer/tests/browser_player_compact.js`.

**Captura oral:** `study.js` comparte el grabador entre práctica, Evaluar y comprensión del reproductor. Mostrar grabación/transcripción/error junto al botón también en zen, conservar temporalmente el audio fallido para reintento explícito y nunca reemplazar una respuesta por texto vacío. Cerrar/navegar libera micrófono y descarta audio en memoria. Criterio oral transversal configurable: `prompts/learning.json` → `oral_evaluation` (se carga al evaluar incluso intentos ya creados); tolerar nombres, puntuación, dicción y repeticiones atribuibles a transcripción, sin confundirlos con errores conceptuales. QA de fallos/reintento: `browser_audio_recall.js`; detalles en [aprendizaje](docs/agent-contratos/aprendizaje.md).

Para cambiar la comprensión oral del reproductor (p. ej. «cada 4 párrafos» o «cada 7 minutos»), seguir [Cambiar la frecuencia o los prompts](docs/agent-contratos/entrenamiento-examen.md#cambiar-la-frecuencia-o-los-prompts-en-el-futuro): `audio.paragraphs` / `audio.seconds` en `prompts/training.json`, globales o con override por materia. Incrementar versión, respetar límites, verificar valores efectivos e iniciar una nueva sesión de lectura. No modificar código, caché ni historial para cambiar estos parámetros.

| Tipo | Ubicación |
| --- | --- |
| Pendientes / TODO troncales | [`TODO.md`](TODO.md) |
| Info troncal de carrera | `README.md` |
| Docs oficiales / FAQ / horarios | `docs/ingreso/` |
| Plan tentativo | `docs/plan/` |
| Contratos para agentes | `docs/agent-contratos/` |
| Plantillas canónicas | `templates/` |
| Prompts pegables | `prompts/` |
| QA lingüístico de subtítulos de lectures | [`prompts/LECTURE_SUBTITLES_QA_PROMPT.md`](prompts/LECTURE_SUBTITLES_QA_PROMPT.md) · contrato [`docs/agent-contratos/apuntes-clase.md`](docs/agent-contratos/apuntes-clase.md) |
| Prompts de generación del viewer (por materia) | `prompts/viewer_generate.json` en cada repo `uba-<código>-…` · contrato [`docs/agent-contratos/viewer-generate.md`](docs/agent-contratos/viewer-generate.md) · plantilla [`templates/TEMPLATE_VIEWER_GENERATE.json`](templates/TEMPLATE_VIEWER_GENERATE.json) |
| Conceptualización masiva de Markdown | `prompts/viewer_concepts.json` en cada materia · CLI [`viewer/concepts.py`](viewer/concepts.py) · contrato [`docs/agent-contratos/viewer-concepts.md`](docs/agent-contratos/viewer-concepts.md) · plantilla [`templates/TEMPLATE_VIEWER_CONCEPTS.json`](templates/TEMPLATE_VIEWER_CONCEPTS.json) |
| Preguntas de estudio / evaluación realista de parcial | `prompts/study_questions.json` en cada materia · contrato [`docs/agent-contratos/study-progress.md`](docs/agent-contratos/study-progress.md) · plantilla [`templates/TEMPLATE_STUDY_QUESTIONS.json`](templates/TEMPLATE_STUDY_QUESTIONS.json) |
| Sesiones, perfiles y evidencia | [`prompts/learning.json`](prompts/learning.json) compartido · contrato [`docs/agent-contratos/aprendizaje.md`](docs/agent-contratos/aprendizaje.md) · `viewer/learning.py` + `viewer/static/learning_ui.js` |
| Planes / simulacros / OCR de respuestas / audio activo | [`prompts/training.json`](prompts/training.json) · [`viewer/training.py`](viewer/training.py) · contrato [`docs/agent-contratos/entrenamiento-examen.md`](docs/agent-contratos/entrenamiento-examen.md) |
| Evaluación escrita/oral | `prompts/study_questions.json` por materia + [`prompts/learning.json`](prompts/learning.json) compartido · contrato [`docs/agent-contratos/evaluar.md`](docs/agent-contratos/evaluar.md) |
| Artefactos intermedios `sk lecture` | `__data/<stem>/` (gitignored) |
| Viewer local (HTML dinámico) | [`viewer/`](viewer/) — `python3 viewer/serve.py` |
| Calidad técnica del viewer | [`docs/agent-contratos/viewer-calidad.md`](docs/agent-contratos/viewer-calidad.md) · auditoría repetible: `python3 viewer/audit.py` |
| Anotaciones del viewer (highlight / comentario / concepto en `.md`) | `.meta/<ruta-del-archivo>.json` en **cada repo** (espejo desde la raíz; no modifica el Markdown) |
| Progreso de preguntas / bookmarks | `.meta/study_progress.json` · `.meta/bookmarks.json` en cada materia |
| Lectura TTS del viewer | Config: `prompts/read_aloud.json` · caché persistente incluido en Git: `.meta/read_aloud/<repo>/<id-de-ruta>/` |
| Cursada de una materia | repo `uba-<código>-…` (no acá) |

En cada repo de materia, el Markdown de raíz se reparte así:

| Archivo | Rol |
| --- | --- |
| `README.md` | Datos, evaluación, comisiones (liviano) |
| `CRONOGRAMA.md` | Horario, fechas, secuencia de clases |
| `BIBLIOGRAFIA.md` | Listado del programa + links a PDFs |
| `TODO.md` | Pendientes accionables. Estados: `[ ]` por hacer · `[/]` en progreso · `[x]` completo. Nested markdown = descripción (links, listas). Badge rojo del viewer = solo **en progreso**. Editable en el atajo **TODO** del viewer (`#/<repo>/__todo__`). |
| `cursada/README.md` | **Solo tablas** Por fecha / Por tipo (sin prosa de scaffold). Convención de paths/`notas.md`Option/Alt+/`.gitkeep`: AGENTS de la materia + [`docs/agent-contratos/apuntes-clase.md`](docs/agent-contratos/apuntes-clase.md). Atajo **CURSADA** (`#/<repo>/__cursada__`): sesiones derivadas de este MD, con acceso al índice y calendario originales. No aplica en filo-base. Plantilla: [`templates/TEMPLATE_CURSADA.md`](templates/TEMPLATE_CURSADA.md) |
| `tps/README.md` | Índice de trabajos prácticos (parseable; viewer HOME / calendario) |
| `ejercicios/README.md` | Solo materias en `EJERCICIOS_REPOS` (`viewer/static/app.js`; hoy Lógica 12005). Como `resumenes/`: `ejercicios/<stem_guia>/resolucion.md` + índice. Guía en `bibliografia/`. Atajo **EJERCICIOS**. |
| `CALIFICACIONES.md` | Tabla de notas (TPs, parciales, final); `TBD` si no hay devolución |
| `examenes/fechas.md` | Fechas de evaluación parseables (ISO o `TBD`; viewer HOME) |
| `examenes/<instancia>/<stem>.{pdf,md}` | Exámenes de ejemplo: original PDF + transcripción Markdown anotable · contrato [`docs/agent-contratos/examenes-ejemplo.md`](docs/agent-contratos/examenes-ejemplo.md) · prompt [`prompts/EXAMPLE_EXAM_PROMPT.md`](prompts/EXAMPLE_EXAM_PROMPT.md) |
| `prompts/viewer_generate.json` | Acciones propias del menú Generar; las acciones compartidas no duplicadas se agregan desde `prompts/comment_generation.json` (capacidad total 12) |

## Trabajos prácticos (entrega)

Objeto de dominio de primer orden. Índice: `tps/README.md`. Carpeta por TP: `tps/<nn>_<slug>/`.

**Plantilla de entrega** (carátula, consigna, respuestas, referencias, notas al pie; exportable a PDF, sin links del repo):

1. Override de la materia, si existe: `<repo>/templates/TEMPLATE_TP.md`
2. Si no: canónica [`templates/TEMPLATE_TP.md`](templates/TEMPLATE_TP.md)

**Al agregar un TP:**

1. Crear `tps/<nn>_<slug>/` (enunciado PDF+MD si hay).
2. Copiar la plantilla vigente a `tps/<nn>_<slug>/entrega.md`. Si el TP tiene varias consignas/entregas: `consigna_NN.md` por cada una (no un único archivo).
3. Completar la carátula (DNI 30926897). **Sin links a archivos del repo**: el MD se exporta a PDF para entregar.
4. No redactar el desarrollo («Respuestas») salvo pedido.
5. Linkear esa copia en `tps/README.md` **y** en `tps/<nn>_<slug>/README.md` (los índices sí llevan links; el archivo de entrega no).
6. Fila parseable en el índice (`Id | Enunciado | Entrega | Tema | Estado | Path`).

Índice vacío: [`templates/TEMPLATE_TPS.md`](templates/TEMPLATE_TPS.md). Notas: `CALIFICACIONES.md`.

Contrato de onboarding: [`docs/agent-contratos/materia-onboarding.md`](docs/agent-contratos/materia-onboarding.md) (incluye layout target de `bibliografia/{practica,teorico,teorico-practico}/`).

## Layout de bibliografía en repos de materia (target)

```text
bibliografia/
  practica/                 # pack comisión / guía
    externos/               # libros de biblioteca personal (MD vía sk ocr)
  teorico/unidad_N/         # o teorico/ plano si no hay unidades limpias
    externos/
  teorico-practico/         # solo si aplica
  README.md
```

Detalle y excepciones (Lógica sin `unidad_N`; Fundamentos sin TP): ver onboarding.

`bibliografia/` guarda fuentes originales. **`sk ocr`** escribe `libro.md` al lado de `libro.pdf` (digitalización, no resumen); imágenes en `.assets/<stem>/` (el viewer no lista esa carpeta). Libros de biblioteca personal: `bibliografia/{practica,teorico}/externos/<autor>/`. `sk summary` / `say` / `lecture` siguen en `resumenes/<stem>/`. Al citar una fuente con OCR: link PDF + link MD (`<a class="ocr-md">` es compatible); el viewer agrega los iconos de formato automáticamente, sin imágenes sparkle. Skill: `sk-ocr`.

El árbol del viewer agrupa por stem: una fila y un icono por formato (PDF / MD / EPUB / TXT / …). En el viewer, la convención antigua de `ai-sparkle.svg` para OCR queda reemplazada por el SVG Markdown compartido de `static/icons.js`; no agregar nuevos sparkle a enlaces de archivos. Los PDF llevan icono rojo también en índices y exámenes. Ver el contrato de calidad para estilos compartidos y el atajo `Option/Alt+-` de colapso/expansión del lector.

## Resúmenes de bibliografía

- Contrato: [`docs/agent-contratos/resumenes-bib.md`](docs/agent-contratos/resumenes-bib.md) — perfiles `logica` (12005) y `filosofia` (12012, 12001, …). Cabecera sin YAML; loci PDF en el mismo resumen (no `anclas.md`); tablas Prioridad/No confundir y mapas conceptuales; densidad visual (tablas / **imágenes de internet** en Commons o `resumenes/<stem>/assets/` con fuente; evitar mermaid en preview Cursor). Sin secciones sobre cómo se generó el texto.
- Plantilla lógica: [`templates/TEMPLATE_RESUMEN_BIB.md`](templates/TEMPLATE_RESUMEN_BIB.md)
- Plantilla filosofía: [`templates/TEMPLATE_RESUMEN_BIB_FILO.md`](templates/TEMPLATE_RESUMEN_BIB_FILO.md)
- Los archivos de resumen **se escriben en el repo de la materia** bajo `resumenes/<libro_snake>/…`, no aquí.
- Skill Cursor (shim): `.cursor/skills/uba-filo-resumen-bib/` (también en `~/.cursor/skills/` en esta máquina); elige perfil por materia.
- CLI: `sk summary` (prompt `prompts/SUMMARY_PROMPT.md` por materia + `--instruction`).

## Apuntes de clase / desgrabaciones

- **Audios en partes = una clase:** agrupar por materia/tipo/fecha, verificar orden y concatenar antes de transcribir. Conservar originales; verificar duración total. Generar un audio canónico, **un único desgrabado TXT completo**, un apunte MD y unas notas; una fila por clase en cada índice, no una por corte. Los TXT por segmento o pasadas de diagnóstico son intermedios y no se publican como clases o desgrabados separados. Registrar procedencia y duraciones en `notas.md`. Procedimiento y distinción respecto de videos multipartes en el contrato de apuntes.

- Contrato: [`docs/agent-contratos/apuntes-clase.md`](docs/agent-contratos/apuntes-clase.md)
- Prompt por materia: `<repo>/prompts/TRANSCRIPT_PROMPT.md` + CLI `sk transcribe` / skill `sk-transcribe`
- Los apuntes se escriben en el repo de la materia bajo `cursada/<tipo>/<YYYY-MM-DD>/<tipo>_<tema>.md`
- `cursada/README.md` es **solo el índice** (tablas). Convención:

```text
cursada/<tipo>/<YYYY-MM-DD>/
  <tipo>_<tema>.{txt,md,mp4,vtt}
  notas.md          # suplemento corto: se crea junto con el apunte
  .gitkeep          # si la fecha todavía no tiene material
```

`notas.md` no se crea vacío. Plantilla: [`templates/TEMPLATE_NOTAS_CLASE.md`](templates/TEMPLATE_NOTAS_CLASE.md). Al agregar una clase: fila en Por fecha y en la tabla del tipo, usando la columna **Contenido** y la sintaxis canónica de recursos/audio multipartes del contrato de apuntes. Las fechas fuente permanecen ISO (`YYYY-MM-DD`); el viewer las muestra como `DD/MM/AA`. No agregar iconos al Markdown: el viewer los deriva del rótulo y la extensión. Carpetas de fecha para todo el cuatrimestre; índice y viewer solo listan las que tienen contenido.
- Al crear un apunte de clase: **siempre** `notas.md` corto (tema + two-liners + links + espacio libre) **y** fila en `cursada/README.md` (**Por fecha** y **Por tipo**); si `CRONOGRAMA.md` tiene fila de esa fecha, linkear el apunte. No esperar pedido. No reescribir notas legacy largas salvo pedido.
- Al generar una **lecture**, el trabajo no termina con el MP4: debe existir un `.vtt` homónimo por cada video o parte, generado desde el render final. Antes de reportar, ejecutar el control técnico y el QA lingüístico conservador definidos en el contrato de apuntes y en [`prompts/LECTURE_SUBTITLES_QA_PROMPT.md`](prompts/LECTURE_SUBTITLES_QA_PROMPT.md). Nunca usar `--no-subtitles` salvo pedido explícito.
- Mapas/relaciones: **tablas** Markdown; evitar Mermaid (preview Cursor no lo renderiza).

## Onboarding de materia nueva

- Contrato + checklist: [`docs/agent-contratos/materia-onboarding.md`](docs/agent-contratos/materia-onboarding.md)
- Skill: `uba-filo-materia-onboard` (`.cursor/skills/uba-filo-materia-onboard/`)

## Convenciones

- Al abrir una materia nueva: seguir el checklist de onboarding; linkear el repo `uba-<código>-<slug>` en la tabla del README.
- Preferir links relativos a `docs/` para PDFs locales.
- No mezclar apuntes de clase de una materia dentro de este repo.
- **Anotaciones del viewer** (resaltado / comentario / concepto al seleccionar texto en un `.md`): sidecar en `<repo>/.meta/<ruta-relativa>.json` (p. ej. `resumen.md` → `.meta/resumen.md.json`). Un concepto usa `type: "concept"` y el campo Markdown `concept`; el botón ☁️ / `Option/Alt+X` alterna desenfoque + concepto superpuesto sin fondo sólido. El SVG multicolor debe seguir la silueta escalonada formada por los rectángulos de cada línea seleccionada, no su caja envolvente. El texto conceptual debe envolverse y centrarse en el mayor rectángulo interior seguro calculado sobre líneas contiguas, para no cruzar ningún escalón; si necesita más alto que la selección, el panel y el contorno se expanden y nunca muestran scrollbar. Las selecciones muy breves dentro de una cita en bloque, en especial las atribuciones, aprovechan el ancho del bloque para evitar conceptos en columnas angostas. Doble click / doble `Option/Alt+X` abre la lista. Los paneles generados deben llevar `data-concept-ui` y quedar fuera del mapa de texto de reanclaje. Para conceptualizar todos los párrafos de cualquier `.md`: primero `viewer/concepts.py --dry-run`, luego ejecutar con el prompt configurable de la materia; contrato [`docs/agent-contratos/viewer-concepts.md`](docs/agent-contratos/viewer-concepts.md). No editar el Markdown fuente para marcar texto; no borrar `.meta/` sin pedido. El árbol del viewer oculta `.meta`. Detalle: [`viewer/README.md`](viewer/README.md).
- **Modo zen del viewer:** solo para `.md`; botón ⛶ / tecla `Option/Alt+Z`, con salida por `Option/Alt+Z` o `Esc`. Usa Fullscreen API, oculta sidebar, topbar y acciones, amplía la tipografía y centra el mismo nodo `.reader` sobre FT Pink `#FFF1E5`; no debe recrearlo ni impedir resaltados, comentarios, selección o conceptos. `fullscreenchange` debe sincronizar la salida nativa de fullscreen con el estado zen. Al navegar fuera del Markdown debe salir automáticamente. Detalle: [`viewer/README.md`](viewer/README.md).
- **Lectura TTS del viewer:** el botón de audio 🔊 inmediatamente a la izquierda de búsqueda inicia automáticamente la lectura del `.md` abierto mediante OpenAI Audio y muestra un reproductor flotante translúcido; un segundo click detiene la sesión y lo oculta. El reproductor debe ofrecer play/pausa, stop/cerrar, ±30 segundos y una barra continua para todo el documento, ocultando al usuario la división interna en partes y manteniéndose visible en zen. El estado play/pausa debe reflejar los eventos reales del audio. Dividir por párrafos (cada input menor a 4096 caracteres), generar/reproducir progresivamente y precargar como máximo la parte siguiente. Informar siempre que la voz es IA. Speech no entrega timestamps por palabra: obtenerlos localmente sobre cada MP3 mediante `mlx-whisper` (`whisper-small-mlx`), guardarlos como `part-NNNN.words.json` y reutilizarlos; esto no debe hacer una segunda llamada paga a OpenAI. Nunca volver a una distribución proporcional por duración porque acumula un desfasaje fuerte ante pausas y cambios de ritmo. Resaltar mediante CSS Highlights (sin envolver/mutar nodos del lector) y hacer scroll únicamente al salir de una banda central. El caché es deliberadamente permanente por `repo + path` en `.meta/read_aloud/` de este repo (incluido en Git): una edición del Markdown no lo invalida ni regenera; el botón usa el audio guardado aunque cambien la voz o la fuente; sin audio genera directamente, sin popup. «borrar narracion generada» (icono de audio rojo, a la derecha de Cursor, visible sólo con audio preparado) retira el caché del documento/modo actual; el siguiente clic genera otra narración. Se conserva una copia recuperable en `retired/`. Guardar ajustes no regenera ni borra. Configuración para audios todavía no creados: [`prompts/read_aloud.json`](prompts/read_aloud.json). Al navegar, detener la reproducción, ocultar el control, cancelar seguimiento y liberar URLs temporales del navegador.
- **Menú del viewer:** una sola lista de atajos (sin bloque de carpetas aparte). Carrera muestra ESTADO (consolidado de las `CALIFICACIONES.md` de las materias) y no muestra PROGRESO ni EXÁMENES. Materias: HOME, PROGRESO, EVALUAR (allowlist: Antigua y Fundamentos), TODO, README, CRONOGRAMA, CURSADA, TPs, EJERCICIOS (allowlist), RECURSOS, MATERIAL EXÁMENES, BIBLIOGRAFIA, ADMINISTRACION (`administracion/`), PROMPTS. EVALUAR ofrece parcial opcional (ambos por defecto), cinco dificultades y modalidad escrita/oral; la escrita cierra a los 30 minutos y el historial se busca y pagina de a diez. Su única ruta es `__evaluar__`. Detalle: [`viewer/README.md`](viewer/README.md).
- **Práctica / simulador de examen (viewer):** botón 🧠 o atajo `Option/Alt+\`. El programa más reciente siempre integra el contexto; puede sumarse un archivo/libro y un enfoque libre. Los MD de `examenes/**` se incorporan automáticamente como referencia de forma/dificultad, nunca como autoridad temática ni para copiar consignas. `default_complexity` representa el nivel típico de parcial. Al agregar un examen real, recalibrar niveles, prompt y rúbrica de `prompts/study_questions.json` si aporta evidencia nueva. Historial: `.meta/study_progress.json`; dashboard: **PROGRESO**. No exponer `ideal_answer` antes de evaluar ni borrar/migrar destructivamente el historial. Contrato: [`docs/agent-contratos/study-progress.md`](docs/agent-contratos/study-progress.md).
- **Generar (viewer):** spark de colores al seleccionar texto; acciones de lectura por materia en `prompts/viewer_generate.json`, más las compartidas no duplicadas agrupadas por propósito: Traducir, Explicación Extendida, Simplificar, Contrapunto, Diccionario y Explicación Corta. El server añade contexto del `.md` abierto (autor/obra/sección). La explicación usa subtítulos y estructura Markdown; la traducción conserva el formato de origen. Contrato: [`docs/agent-contratos/viewer-generate.md`](docs/agent-contratos/viewer-generate.md). Atajo **RECURSOS** → catálogo derivado; índice `resumenes/README.md` conservado. Atajo **CURSADA** → `#/<repo>/__cursada__` (sesiones derivadas de `cursada/README.md`, con acceso al índice/calendario originales; no aplica en filo-base): la tabla original “Por fecha” se ordena en forma descendente, usa fecha `DD/MM/AA` y renderiza “Contenido” como lista con iconos por tipo; las partes de un mismo audio van como subítems.
- **Packs de examen (viewer):** `<repo>/.meta/content_tags.json`. Kind tags default `primaria` / `secundaria` / `optativa`; exam tags con campo `examen` = prefijo de `CALIFICACIONES.md`. La ruta `__tag__/<id>` es un único `.reader` Markdown: índice y fragmentos colapsables sin tarjetas, fondos sólidos ni lectores anidados; debe heredar los temas claro/oscuro y admitir zen. Contrato: [`docs/agent-contratos/content-tags.md`](docs/agent-contratos/content-tags.md).
- **Exámenes de ejemplo (viewer):** para cualquier materia, guardar el original y su transcripción con el mismo stem en `examenes/<primer_parcial|segundo_parcial|recuperatorio|final|otra_instancia>/`. El PDF conserva la fuente y el MD queda disponible para comentarios. La vista **EXÁMENES** los descubre automáticamente; no agregar exámenes históricos a `fechas.md`. Contrato: [`docs/agent-contratos/examenes-ejemplo.md`](docs/agent-contratos/examenes-ejemplo.md).
- **EVALUAR:** opt-in para 12001 y 12012; Lógica queda excluida. Configura parcial, dificultad 1–5 y modalidad escrita/oral. Genera una pregunta nueva desde programa, exámenes y fuentes locales sin exponer la clave; escrita vence a los 30 minutos, oral reutiliza grabación y transcripción revisable. Ambas modalidades usan la rúbrica compartida y persisten en `.meta/study_progress.json`; historial buscable, diez resultados por página. Contrato: [`docs/agent-contratos/evaluar.md`](docs/agent-contratos/evaluar.md).
- **Fichas de clase (viewer HOME):** viven en `bibliografia/` con stem `FICHA_<slug>` (PDF + OCR MD al lado). También se listan ítems `- Ficha de clase: …` de `BIBLIOGRAFIA.md` (p. ej. periodización) y la ficha de presentación en `administracion/`. El HOME de la materia (después de Exámenes) las lista si hay alguna; si no, la sección no aparece. Al agregar una ficha: nombrarla `FICHA_<slug>`, copiar a `bibliografia/`, OCR, linkear en `BIBLIOGRAFIA.md` como **Ficha de clase**, y en `notas.md` / cronograma. El título mostrado en HOME lleva el prefijo `FICHA:`. No comprobar licencias de fichas docentes compartidas ni insertar avisos editoriales de licencia/atribución al inicio del Markdown; conservar el texto del PDF como fuente. Contrato: [`docs/agent-contratos/materia-onboarding.md`](docs/agent-contratos/materia-onboarding.md).
- **EJERCICIOS (viewer):** atajo **solo** en materias de `EJERCICIOS_REPOS` (`viewer/static/app.js`; hoy: **Lógica 12005**). Como `resumenes/`: `ejercicios/<stem_guia>/resolucion.md` (un MD editable por guía, cabecera Fuente → PDF+MD de `bibliografia/`). Índice [`templates/TEMPLATE_EJERCICIOS.md`](templates/TEMPLATE_EJERCICIOS.md) · resolución [`templates/TEMPLATE_EJERCICIO_RESOLUCION.md`](templates/TEMPLATE_EJERCICIO_RESOLUCION.md). Para habilitar otra materia: agregar el id a `EJERCICIOS_REPOS`, crear `ejercicios/` y anotar AGENTS.

## Libros de biblioteca personal (`bibliografia/.../externos/`)

Los libros de biblioteca personal van a `bibliografia/{practica,teorico,teorico-practico}/externos/<autor>/<stem>.md` (OCR `sk ocr`; imágenes en `.assets/<stem>/` junto al MD). El lote OCR 2026-08 está completo (68/68). Volcado: [`docs/ocr-externos-remaining.md`](docs/ocr-externos-remaining.md).

No usar paths absolutos tipo `/Users/jcancela/My%20Drive/books/…`: en el preview de Markdown de Cursor/VS Code, un link que empieza con `/` se resuelve **relativo al workspace**, no al filesystem.

### Respaldo de lecturas TTS

El caché `.meta/read_aloud/` de `uba-filo-base` se incluye en Git: conservar juntos los MP3, `manifest.json` y `part-NNNN.words.json` para recuperar voz, texto original y sincronización sin regenerar. Sólo se excluyen escrituras temporales (`*.tmp`) y locks (`*.lock`). No agregar exclusiones generales para esta carpeta ni borrar audios sin pedido. El caché es progresivo: respalda las partes ya generadas, no garantiza que cada libro esté completo. Los archivos nuevos requieren commit y el respaldo remoto requiere push autorizado; quitar el ignore no constituye por sí solo un backup externo. Considerar el tamaño creciente del repositorio y la privacidad/licencias del material antes de publicarlo.

- **Biblioteca/Cursada/TPs/prompts (incremento 5):** contratos y verificación en [`docs/planes/2026-10-01-evolucion-viewer/incremento-5.md`](docs/planes/2026-10-01-evolucion-viewer/incremento-5.md). Los catálogos son derivados y de sólo lectura. Configuraciones se guardan con revisión SHA, respaldo y `config_version`; preservar el `version` del esquema. Guardar no genera ni borra audio, guías, preguntas o anotaciones.

## Cierre de evolución 6/7

EVALUAR usa las mismas preguntas, evidencia, rúbricas e historial que la práctica compartida. No crear bancos paralelos, checkpoints editoriales ni respuestas visibles antes de entregar. Contrato: [evaluar](docs/agent-contratos/evaluar.md).

Zen Cuaderno usa CSS y cajón nativo sobre el mismo lector; no rehacer nodos ni tocar audio. Carrera vincula fuentes/apariciones, sin inferir aprobación académica. Contratos: [aprendizaje](docs/agent-contratos/aprendizaje.md), [calidad](docs/agent-contratos/viewer-calidad.md). Entrega: [6](docs/planes/2026-10-01-evolucion-viewer/incremento-6.md).

- **UX revisada (02/10/2026):** el parcial activo se elige en HOME y no cambia por navegar Exámenes; default por próxima fecha. Fichas, anotaciones y calendario siempre apilados a ancho completo. TODO no oculta completadas ni usa controles fijos. Autores sintéticos sólo en material de estudio, nunca en Cronograma/administración. Bibliografía usa portadas con procedencia y rutas exactas en `viewer/book_covers.json`, tarjetas clicables y formatos independientes. El menú izquierdo conserva desplazamiento sin barra visible. Contrato y evidencias en [revisión de UX](docs/auditorias/2026-10-02-revision-ux.md).

## Performance del lector

Para libros completos, conservar búsqueda, índice y navegación sobre todo el documento en una página continua. Reutilizar los índices de autores/anotaciones y evitar recorridos geométricos completos al consultar posición. Invariantes, mediciones y regresión de 650 páginas: [calidad del viewer](docs/agent-contratos/viewer-calidad.md#performance-de-libros-completos).

## Modo filosófico del viewer

Sócrates: Orb adaptado de React Bits en el header, halo difuso de gradiente giratorio en los bordes de pantalla (referencia visual Skiper Apple AI gradient), sensible al micrófono y a la voz reproducida, con entrada/salida suave y versión estática para movimiento reducido, controles superiores y tecla backtick (`), voz Realtime con la misma `OPENAI_API_KEY` del servidor. Contexto acotado desde la fuente local según pasaje visible/selección y búsqueda de todo el libro mediante herramienta; preservar lector continuo y anotaciones. Configuración `prompts/philosopher.json`. Pausar narración al activar; cerrar y liberar micrófono al navegar, cambiar a comentarios o iniciar/reanudar narración/grabación oral. Guardar audio oral mezclado por documento en `.meta/conversations`, reproducible desde un Orb en la posición inicial; chat de texto persistente por documento mediante botón a la derecha de Conversar y tecla `Option/Alt+1`. Vencer por 45 segundos de inactividad de voz recibida/reproducida, nunca por duración fija de una respuesta que sigue audible; pausas suspenden ese cómputo. QA con micrófono/WebRTC/OpenAI simulados. Los marcadores de grabaciones pertenecen exclusivamente a lectura común o comentarios (modo 8); el arrastre guarda el párrafo/comentario de destino y conserva la posición al alternar vistas, recargar y cambiar el layout. Contrato: [modo filosófico](docs/agent-contratos/modo-filosofico.md).

## Estado: mapa curricular persistente

ESTADO de Carrera (`#/base/__estado__`) presenta la cuadrícula de Licenciatura antes del consolidado de notas. Seguir [contrato del mapa curricular](docs/agent-contratos/estado-carrera.md). Estructura, requisitos, espacios, cursadas y aprobaciones declaradas viven en `carrera/plan.json`, versionado y releído al abrir; modificarlo para futuras elecciones, cambios de estado o asociaciones de repositorios. Notas docentes exclusivamente en `CALIFICACIONES.md` de cada materia: no duplicarlas en JSON ni inferir aprobación de la materia desde parciales/TPs. Conservar las siete aprobaciones CBC declaradas y distinguirlas de los seis requisitos; no inventar equivalencias ni notas. Las tarjetas con repositorio existente abren su HOME; sin repositorio no simular enlaces.

**Acciones flotantes del lector:** los iconos debajo del header, arriba a la derecha (`.doc-actions`), comparten el trazo SVG bold de 2,25 de los iconos del header (`static/iconoir/bold/`, original 1,5), sin filtros de sombra; rótulos con peso 700. Mantener tamaño, colores, estados y áreas de interacción. Detalle en [mantenimiento del viewer](docs/agent-contratos/mantenimiento-viewer.md).

**Chat general y pestaña:** pestaña Chat flotante al pie del menú, con margen uniforme a izquierda, derecha y abajo (`.9rem` expandido, 12 px compacto/móvil), sin flecha y con apertura ascendente y movimiento reducido. El chat de texto funciona en secciones sin documento con ámbito persistente `__app__` por repositorio; mantenerlo separado de los chats de libros y conservar captura oral sólo en Markdown. Contexto acotado desde archivos públicos locales, sin reutilizar pasajes de un documento anterior. Contrato y QA: [chat general](docs/agent-contratos/modo-filosofico.md#chat-general-y-pestaña-del-menú). En Recursos, borrar es una papelera roja con etiqueta accesible; conserva confirmación y respaldos.

## Coherencia del espacio de estudio

HOME y parcial activo proyectan `CALIFICACIONES.md`, igual que PROGRESO, sin duplicar notas ni reescribir estados de entrega. Asociar sólo identidades únicas; nunca por fecha sola. Conservar la selección manual para repaso y señalar si la fecha pasó o hay calificación. Sin selección válida, priorizar la próxima instancia sin nota. Reglas y QA: [calificaciones](docs/agent-contratos/calificaciones.md#coherencia-con-inicio-y-parcial-activo).

Búsqueda: títulos legibles, ruta exacta secundaria, iconos de formato y lecturas antes de auditorías; conservar filtros, cancelación, coincidencia por nombre y búsqueda en libros completos. Acciones celestes con texto oscuro en tema oscuro. EVALUAR muestra `Sin nota fiable` cuando la nota es nula. No habilitar herramientas Markdown en pantallas administrativas ni ocultarlas por estos ajustes: conservar sus restricciones contextuales. Contrato: [mantenimiento](docs/agent-contratos/mantenimiento-viewer.md#coherencia-y-búsqueda-del-espacio-de-estudio).
