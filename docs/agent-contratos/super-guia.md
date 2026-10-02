# Contrato — Super Guía por materia

La **Super Guía** es un Markdown persistente que convierte el programa oficial completo de una materia en un banco exhaustivo de preguntas de examen con respuestas trazables al material local de cursada.

## Archivos y responsabilidades

| Pieza | Ubicación |
| --- | --- |
| Configuración versionada | `<repo>/prompts/super_guia.json` |
| Guía generada y anotable | `<repo>/super_guia/README.md` |
| Checkpoint técnico | `<repo>/.meta/super_guia.json` |
| Plantilla de configuración | `uba-filo-base/templates/TEMPLATE_SUPER_GUIA.json` |
| Generador reutilizable | `uba-filo-base/viewer/super_guide.py` |
| Vista del viewer | `#/<repo>/__super_guia__` |

El output es Markdown deliberadamente: admite búsqueda, links internos, comentarios, resaltados y conceptos mediante las herramientas normales del viewer.

Cada pregunta renderizada incorpora **🎙️ Responder oralmente** y **✍ Practicar por escrito**, que abren el modal compartido con la consigna existente. En oral, el navegador captura hasta que el estudiante detiene la grabación (máximo diez minutos), el servidor transcribe y el estudiante **revisa el texto antes de evaluar**. Se aplica la rúbrica de `prompts/study_questions.json` y el perfil de `prompts/learning.json`. `oral.evaluation_instruction` contempla dicción, reiteraciones, disfluencias y fallas plausibles de transcripción sin relajar la corrección conceptual. El intento se registra en `.meta/study_progress.json` con complejidad predeterminada (**Nivel parcial**) y aparece en PROGRESO; una respuesta desplegada en la página actual cuenta como ayuda. No se persiste audio. Si la evidencia no permite calificar, la nota es `null`. Detalle: [aprendizaje](aprendizaje.md).

## Fuentes de verdad y alcance

1. Usar el `programa_YYYY.pdf` más reciente de `administracion/programa/` para determinar **todos** los temas. No reemplazar el programa por un cronograma, resumen ni examen.
2. Usar `examenes/**.md` únicamente para calibrar forma, alcance y dificultad de las consignas. Nunca copiar una consigna ni tratar un examen como autoridad temática.
3. Construir las respuestas exclusivamente con material local de `bibliografia/`, `resumenes/` y `cursada/`. La recuperación compartida no trata entregas del estudiante como autoridad académica por defecto.
4. Generar al menos `minimum_questions_per_topic` preguntas por tema (el valor efectivo nunca puede ser menor que 10). Agregar más cuando las distinciones, argumentos, loci o cruces bibliográficos lo ameriten.
5. Toda respuesta debe incluir links relativos a las fuentes utilizadas. Los fragmentos marcados como cita textual deben existir literalmente en el extracto entregado al modelo; el generador descarta citas no verificables.

Actualmente la sección está habilitada para Historia de la Filosofía Antigua (`12001`) y Fundamentos de Filosofía (`12012`). Lógica queda excluida. El opt-in vive en `SUPER_GUIA_REPOS` de `viewer/static/app.js` y `SUPER_GUIDE_REPOS` de `viewer/serve.py`.

## Prompts configurables

`prompts/super_guia.json` separa dos etapas independientes:

- `questions.system` y `questions.prompt`: generan el mapa de preguntas a partir del tema, el programa y, cuando existen, exámenes reales.
- `answers.system` y `answers.prompt`: desarrollan respuestas únicamente con los extractos locales seleccionados y producen referencias y citas estructuradas.

El editor incrementa `config_version` al guardar un prompt; `version` identifica el esquema. El hash de la configuración efectiva registra también las instrucciones heredadas. Una modificación muestra desactualización y nunca dispara generación automática. Regenerar todo es explícito; regenerar un tema conserva la vigencia pendiente de los demás.

Placeholders comunes: `{course}`, `{unit}`, `{unit_title}`, `{topic_code}`, `{topic_title}` y `{topic_description}`. La etapa de preguntas admite además `{minimum_questions}`, `{example_exam_paths}` y `{example_exams}`; la de respuestas, `{questions}`, `{source_paths}` y `{sources}`. Los límites de cantidad de fuentes y caracteres también se configuran en el mismo JSON.

## Ejecución segura

Auditar primero el parseo del programa sin consumir API:

```bash
python3 viewer/super_guide.py \
  --repo-root ../uba-12001-historia-filo-antigua \
  --repo-id 12001 \
  --course "Historia de la Filosofía Antigua" \
  --dry-run
```

Generar o reanudar:

```bash
python3 viewer/super_guide.py \
  --repo-root ../uba-12001-historia-filo-antigua \
  --repo-id 12001 \
  --course "Historia de la Filosofía Antigua" \
  --workers 2
```

Usar `--replace` para regenerar todo después de cambiar el programa, incorporar material sustantivo, agregar un examen real o versionar los prompts. El proceso guarda un checkpoint después de cada tema, por lo que una interrupción se reanuda sin repetir temas completos. `--workers` admite de 1 a 4 núcleos simultáneos; usar 2 por defecto para equilibrar tiempo y límites de API.

Desde el viewer, **SUPER GUÍA** muestra el progreso del job y carga `super_guia/README.md` al terminar. Requiere `OPENAI_API_KEY` en el entorno del servidor; nunca pegarla en un chat ni persistirla en el repositorio.

Los controles interactivos inyectados en el lector deben llevar `data-reader-ui` para quedar fuera del mapa de texto de anotaciones. La pregunta enviada debe coincidir con una consigna del checkpoint y la evaluación debe delegarse al evaluador compartido, no duplicar una rúbrica en JavaScript ni en `prompts/super_guia.json`.

El endpoint anterior permanece por compatibilidad; la UI actual usa crear intento (`/api/study-guide-question`) → transcribir (`/api/study-transcribe`) → revisar → evaluar (`/api/study-evaluate`). La creación del intento reutiliza la pregunta y no consume generación IA.

### Vigencia y recuperación de fuentes

El recuperador busca a lo largo de los libros completos y extrae ventanas relevantes, no sólo sus primeras páginas. Es selección léxica acotada, no lectura exhaustiva garantizada. El checkpoint nuevo guarda `input_signature`, calculada sobre rutas/tamaños/mtimes de bibliografía, cursada, resúmenes, programa y exámenes. `public_status` compara esa firma y el hash de configuración: `current`, `stale` o `unknown` para checkpoints antiguos sin firma. La UI muestra el aviso sin cambiar la guía ni disparar generación paga.

Al solicitar generación explícita, un cambio de configuración o insumos reinicia la cobertura del checkpoint para evitar combinar versiones. Sin cambios, la reanudación conserva temas completos. Una guía legacy pasa por regeneración explícita para adquirir firma, nunca mediante una migración que la declare vigente sin verificar. La firma no detecta cambios que preserven deliberadamente tamaño y mtime.

## Al agregar material o una materia

- Nuevo examen de ejemplo: revisar qué evidencia aporta al patrón de preguntas, actualizar si corresponde `prompts/super_guia.json` mediante revisión de configuración y regenerar explícitamente.
- Nuevo programa: verificar con `--dry-run` que el parser cubra todos los temas antes de llamar a la API.
- Bibliografía o clase nueva relevante: regenerar para que las respuestas y referencias la puedan incorporar.
- Materia nueva: incluir la Super Guía en el onboarding estándar salvo exclusión expresa. Copiar y adaptar `TEMPLATE_SUPER_GUIA.json`, sumar el código a las dos allowlists, asegurar un programa oficial parseable y fuentes Markdown locales, ejecutar el dry-run y recién entonces generar. Si faltan insumos, dejar el paso en `TODO.md` hasta poder producir respuestas trazables.

## Control de calidad

- El conteo de secciones coincide con los núcleos temáticos del programa.
- Cada sección tiene 10 o más preguntas distintas y de nivel examen.
- No hay respuestas basadas en conocimiento externo o en el propio examen de ejemplo.
- Cada link resuelve dentro del repo y cada cita textual está verificada.
- El archivo puede abrirse, anotarse y navegarse desde el viewer.
- Cada consigna ofrece grabación oral sin alterar los offsets de anotaciones; al evaluar, el intento aparece en PROGRESO como Nivel parcial y respuesta oral.
- La guía declara programa, versión de prompts y fecha de generación.

## Revisión editorial y regeneración puntual (incremento 6)

La secuencia de generación es preguntas → auditoría genérica de premisas → respuestas. El bloque opcional `premises` configura instrucciones; configuraciones anteriores heredan `TEMPLATE_SUPER_GUIA.json` sin escritura. `supported` requiere cita literal presente en una fuente enviada; una premisa contradicha, incierta o sin evidencia queda pendiente. Ningún resultado automático se declara `verified`.

`guide_editor.py` proyecta IDs legacy por tema/posición y respeta IDs UUID de generaciones nuevas. `.meta/guide_editorial.json` guarda consigna, respuesta, estado (`verified`, `needs_review`, `invalid`), motivo y hash del par original. Un cambio del par o de las fuentes exige revisión; un título editorial nuevo conserva el ID. Las revisiones utilizan SHA del checkpoint, sidecar y Markdown; un conflicto conserva el borrador. Vista previa no escribe. Guardar explícitamente respalda bytes previos en `.meta/.backups/guide-editorial/`, añade historial y muestra la corrección aparte del original. Restaurar historia prepara un borrador para revisar.

Las claves inválidas o pendientes bloquean creación y evaluación. Intentos nuevos guardan ID/hash de clave; cambios posteriores exigen otro intento. El historial previo conserva su nota con aviso, sin recalificación. Las preguntas repetidas por texto requieren ID. Lógica se rechaza también en endpoints de práctica oral de compatibilidad.

La regeneración de tema comprueba encabezado único y revisión antes de consumir API; exige impacto y confirmación. Sustituye sólo esa sección, conserva los bytes externos y checkpoint de otros temas, verifica revisión otra vez al guardar y respalda Markdown/checkpoint en `.meta/.backups/guide-generation/`. La fecha global antigua se conserva; `generated_at` por tema cambia. No promueve la vigencia global de los temas intactos. Fallar no reemplaza la guía. Anotaciones permanecen, pero anclas cuyo texto cambió requieren reparación. La generación completa rechaza checkpoint corrupto antes de sobrescribir y respalda la versión anterior.

La UI conserva una sola `.reader` directamente bajo `#viewport`; buscar/paginar filtra el índice, sin retirar preguntas del mapa de anotaciones. Durante un job, sólo se actualiza el aviso; cargar la versión terminada es explícito. Todos los controles/correcciones tienen `data-reader-ui`. La [auditoría inicial](../planes/2026-10-01-evolucion-viewer/auditoria-guia-12.md) no certifica el banco completo. No regenerar audio por una revisión editorial.
