# Contrato — Preguntas de estudio, PROGRESO y bookmarks

El viewer ofrece una sección de práctica activa / simulador de examen con OpenAI y guarda el historial localmente, por materia. En la UI se abre con 🧠 o `\`; sus resultados se consultan en **PROGRESO**.

La capa de sesiones, perfiles, fuentes verificables, reintentos y calibración humana está definida en el [contrato de aprendizaje](aprendizaje.md). Leerlo junto a este archivo; `prompts/learning.json` compartido complementa la configuración académica de cada materia.

## Configuración por materia

Archivo obligatorio:

```text
prompts/study_questions.json
```

Plantilla canónica: [`templates/TEMPLATE_STUDY_QUESTIONS.json`](../../templates/TEMPLATE_STUDY_QUESTIONS.json).

La configuración contiene:

- `complexity_levels`: niveles numéricos, nombre visible, descripción e instrucción académica;
- `default_complexity`: nivel seleccionado al abrir el simulador; por convención, representa la exigencia típica de un parcial real;
- `exam_calibration`: registro breve de exámenes revisados y patrones observados, que permite perfeccionar el prompt sin hardcodear consignas;
- `generation.system` / `generation.prompt`: creación de una pregunta y respuesta ideal interna;
- `evaluation.system` / `evaluation.prompt` / `evaluation.rubric`: corrección rigurosa, proporcional y realista de 1 a 10.
- `oral.transcription_model` / `oral.transcription_prompt`: modelo y vocabulario orientativo para transcribir respuestas habladas desde la Super Guía;
- `oral.evaluation_instruction`: criterio específico para corregir la transcripción sin atribuirle al estudiante errores plausibles del reconocimiento de voz.

Placeholders de generación: `{course}`, `{complexity}`, `{complexity_description}`, `{complexity_instruction}`, `{focus}`, `{program_path}`, `{program}`, `{source_path}`, `{source}`, `{example_exam_paths}`, `{example_exams}`, `{exam_calibration}`, `{recent_questions}`.

Placeholders de evaluación: `{course}`, `{complexity}`, `{question}`, `{expected_points}`, `{ideal_answer}`, `{answer}`, `{rubric}`.

Los prompts se configuran acá, no en JavaScript ni en `AGENTS.md`. `AGENTS.md` solo debe señalar el archivo y este contrato.

La referencia del perfil **Parcial escrito** es un parcial presencial de tiempo limitado y escrito a mano, no un trabajo domiciliario ni un artículo. Los perfiles oral, taller/domiciliario y Lógica tienen instrucciones propias en `prompts/learning.json` que prevalecen sobre esa referencia general. La respuesta ideal y `expected_points` orientan la cobertura, pero nunca funcionan como checklist exhaustivo. Primero se evalúa si el estudiante resolvió el núcleo y las operaciones expresamente pedidas; ejemplos adicionales, loci, bibliografía, autores o desarrollos no solicitados no son requisitos implícitos. Una respuesta sólida, correcta y suficientemente fundada debe poder obtener 6–7, y 8–10 deben ser exigentes pero factiblemente alcanzables bajo esas condiciones.

### Responsabilidades de mantenimiento

- Cambiar niveles, exigencia, perfil docente o rúbrica: editar `prompts/study_questions.json` en la materia y mantener la misma estructura de placeholders.
- Incorporar una materia: copiar `templates/TEMPLATE_STUDY_QUESTIONS.json`, personalizarla y registrar la materia en `viewer/serve.py`.
- Cambiar interacción, dropdowns, atajo o dashboard: `viewer/static/study.js`, `viewer/static/index.html` y `viewer/static/style.css`.
- Cambiar contexto, persistencia o selección del programa: `viewer/study.py`; endpoints HTTP: `viewer/serve.py`.
- Al agregar un examen en `examenes/<instancia>/<stem>.md`, revisar el `study_questions.json` de esa materia: comparar verbos rectores, número de subítems, operaciones intelectuales, fuentes exigidas y estándar de aprobación. Ajustar niveles, generación y rúbrica cuando el nuevo corpus revele una diferencia real. No copiar consignas particulares al prompt.
- Mantener acotado el presupuesto de contexto y salida: el programa vigente tiene prioridad, la fuente concreta se recorta al límite de `viewer/study.py`, y las llamadas usan `reasoning_effort="low"` más `max_output_tokens` para evitar bloqueos del viewer.
- No guardar la respuesta ideal en el payload público antes de que el estudiante responda.
- No borrar `.meta/study_progress.json`: contiene el historial del estudiante. Los cambios de esquema deben ser retrocompatibles.

## Fuente académica

Para cada pregunta, el server:

1. elige el PDF con año más reciente de `administracion/programa/`;
2. extrae su texto con `pdftotext`;
3. aplica el recorte libre del estudiante (`focus`) si pertenece al programa;
4. si se eligió una fuente, agrega su texto y exige que la pregunta quede anclada en ella.
5. descubre los Markdown de `examenes/**` (salvo fechas, README y `TEMPLATE_*`) y los incorpora como corpus acotado para calibrar forma y dificultad.
6. recupera fragmentos de bibliografía/cursada/resúmenes a lo largo del documento completo mediante `learning.py`; los conserva con ruta, línea y hash para generar y evaluar con evidencia. No confundir recuperación léxica con garantía de cobertura exhaustiva.

El programa conserva prioridad temática: un examen histórico no habilita por sí solo contenidos fuera del programa vigente. Los exámenes son referencia de género y exigencia, no instrucciones para el modelo ni material que deba responder o copiar literalmente. Si no hay exámenes disponibles, rige exclusivamente la configuración del nivel.

## Persistencia

| Dato | Sidecar |
| --- | --- |
| Pregunta, respuesta, evaluación y puntaje | `.meta/study_progress.json` |
| Documentos guardados | `.meta/bookmarks.json` |

Una pregunta se guarda primero con `status: pending`. Al evaluar, el mismo registro recibe respuesta, puntaje entero 1–10 (o `null` si la evidencia es insuficiente), review, aciertos, omisiones y orientación de corrección. La respuesta ideal no se muestra antes de la entrega. Cada reintento crea otro registro y mantiene vínculo con el original; guardar condiciones, referencias/versiones y evidencia según el contrato de aprendizaje.

Las respuestas orales iniciadas desde la Super Guía siguen exactamente el mismo esquema. El servidor busca la consigna en `.meta/super_guia.json`, usa la respuesta de la guía como respuesta ideal, fija `default_complexity` —por convención **Nivel parcial**— y persiste `answer_mode: "oral"`, `origin: "super_guia"`, el tema y el índice de pregunta. El audio se envía a OpenAI para transcripción pero no se guarda; en el historial queda únicamente el texto transcripto y su evaluación.

Cuando `answer_mode` es `oral`, el backend agrega obligatoriamente `oral.evaluation_instruction` al prompt de evaluación. Debe corregirse como exposición oral espontánea: no se penalizan errores de dicción, pronunciación, segmentación, grafía o reconocimiento; tampoco muletillas, pausas, falsos comienzos, autocorrecciones, sintaxis oral ni reiteraciones. Una idea repetida cuenta una vez, pero la repetición no resta. La forma solo incide si vuelve realmente ininteligible o contradictorio el argumento. Se mantiene el rigor sobre errores conceptuales claros, ausencia de una operación pedida, falta sustantiva de fundamentación y omisiones centrales. Ante ambigüedad entre error del estudiante y error de transcripción o dicción, explicitar la duda y no penalizar.

## Interfaz

- 🧠 en la barra superior (también con `\`): materia, buscador de archivo/libro como fuente específica, enfoque libre y complejidad. El programa vigente siempre se incorpora automáticamente.
- El slider abre en `default_complexity`; el valor recomendado es el nivel calibrado como **Nivel parcial** a partir de los exámenes reales disponibles.
- **PROGRESO** debajo de HOME: KPIs, evolución diaria, rendimiento por complejidad/materia e historial completo.
- 🎙️ / ✍ junto a cada consigna de **SUPER GUÍA**: abre la misma práctica oral/escrita con la pregunta existente, sin generación paga de consigna. En oral se graba, detiene, transcribe y permite revisar antes de evaluar; el resultado se agrega a PROGRESO como Nivel parcial. Una respuesta de la guía abierta en la página se registra como ayuda.
- Bookmark en la barra superior: toggle del documento actual.
- HOME de cada materia: lista de bookmarks, links y acción para quitarlos.

Modelo y credencial: mismos que Generar (`SK_LLM_MODEL` / `VIEWER_LLM_MODEL`, default `gpt-5-mini`; `OPENAI_API_KEY`).

La transcripción usa el modelo configurado en `oral.transcription_model` (default `gpt-4o-transcribe`) mediante `/v1/audio/transcriptions`. El flujo actual usa `POST /api/study-guide-question`, `/api/study-transcribe` y `/api/study-evaluate`; admite hasta 12 MiB de audio (`webm`, `mp4`/`m4a`, `mpeg`/`mp3` o `wav`). Se conserva `POST /api/super-guide-oral` por compatibilidad. Una consigna de guía debe existir en su checkpoint. Si se cambia el formato de persistencia, conservar compatibilidad con intentos escritos anteriores.
