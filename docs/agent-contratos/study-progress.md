# Contrato — Preguntas de estudio, PROGRESO y bookmarks

El viewer ofrece una sección de práctica activa / simulador de examen con OpenAI y guarda el historial localmente, por materia. En la UI se abre con 🧠 o `\`; sus resultados se consultan en **PROGRESO**.

## Configuración por materia

Archivo obligatorio:

```text
prompts/study_questions.json
```

Plantilla canónica: [`templates/TEMPLATE_STUDY_QUESTIONS.json`](../../templates/TEMPLATE_STUDY_QUESTIONS.json).

La configuración contiene:

- `complexity_levels`: niveles numéricos, nombre visible, descripción e instrucción académica;
- `generation.system` / `generation.prompt`: creación de una pregunta y respuesta ideal interna;
- `evaluation.system` / `evaluation.prompt` / `evaluation.rubric`: corrección estricta de 1 a 10.

Placeholders de generación: `{course}`, `{complexity}`, `{complexity_description}`, `{complexity_instruction}`, `{focus}`, `{program_path}`, `{program}`, `{source_path}`, `{source}`, `{recent_questions}`.

Placeholders de evaluación: `{course}`, `{complexity}`, `{question}`, `{expected_points}`, `{ideal_answer}`, `{answer}`, `{rubric}`.

Los prompts se configuran acá, no en JavaScript ni en `AGENTS.md`. `AGENTS.md` solo debe señalar el archivo y este contrato.

### Responsabilidades de mantenimiento

- Cambiar niveles, exigencia, perfil docente o rúbrica: editar `prompts/study_questions.json` en la materia y mantener la misma estructura de placeholders.
- Incorporar una materia: copiar `templates/TEMPLATE_STUDY_QUESTIONS.json`, personalizarla y registrar la materia en `viewer/serve.py`.
- Cambiar interacción, dropdowns, atajo o dashboard: `viewer/static/study.js`, `viewer/static/index.html` y `viewer/static/style.css`.
- Cambiar contexto, persistencia o selección del programa: `viewer/study.py`; endpoints HTTP: `viewer/serve.py`.
- Mantener acotado el presupuesto de contexto y salida: el programa vigente tiene prioridad, la fuente concreta se recorta al límite de `viewer/study.py`, y las llamadas usan `reasoning_effort="low"` más `max_output_tokens` para evitar bloqueos del viewer.
- No guardar la respuesta ideal en el payload público antes de que el estudiante responda.
- No borrar `.meta/study_progress.json`: contiene el historial del estudiante. Los cambios de esquema deben ser retrocompatibles.

## Fuente académica

Para cada pregunta, el server:

1. elige el PDF con año más reciente de `administracion/programa/`;
2. extrae su texto con `pdftotext`;
3. aplica el recorte libre del estudiante (`focus`) si pertenece al programa;
4. si se eligió una fuente, agrega su texto y exige que la pregunta quede anclada en ella.

Si no puede leer el programa, usa `README.md`, `BIBLIOGRAFIA.md` y `CRONOGRAMA.md`. No debe inventar temas ajenos al material.

## Persistencia

| Dato | Sidecar |
| --- | --- |
| Pregunta, respuesta, evaluación y puntaje | `.meta/study_progress.json` |
| Documentos guardados | `.meta/bookmarks.json` |

Una pregunta se guarda primero con `status: pending`. Al evaluar, el mismo registro recibe respuesta, puntaje entero 1–10, review, aciertos, omisiones y corrección modelo. La respuesta ideal no se muestra antes de la entrega.

## Interfaz

- 🧠 en la barra superior (también con `\`): materia, buscador de archivo/libro como fuente específica, enfoque libre y complejidad. El programa vigente siempre se incorpora automáticamente.
- **PROGRESO** debajo de HOME: KPIs, evolución diaria, rendimiento por complejidad/materia e historial completo.
- Bookmark en la barra superior: toggle del documento actual.
- HOME de cada materia: lista de bookmarks, links y acción para quitarlos.

Modelo y credencial: mismos que Generar (`SK_LLM_MODEL` / `VIEWER_LLM_MODEL`, default `gpt-5-mini`; `OPENAI_API_KEY`).
