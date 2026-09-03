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

Cada pregunta renderizada incorpora además **🎙️ Responder oralmente**. El navegador captura audio hasta que el estudiante detiene la grabación (o durante un máximo de diez minutos), el servidor lo transcribe y evalúa con la misma rúbrica realista de parcial de `prompts/study_questions.json`. La instrucción configurable `oral.evaluation_instruction` obliga a contemplar errores de dicción, reiteraciones, disfluencias y fallas plausibles de transcripción cuando el sentido pueda reconstruirse, sin relajar la corrección de errores conceptuales reales. El intento se registra en `.meta/study_progress.json` con la complejidad predeterminada de la materia (**Nivel parcial**) y aparece en PROGRESO. El audio no se persiste; sí la transcripción, la nota y la devolución.

## Fuentes de verdad y alcance

1. Usar el `programa_YYYY.pdf` más reciente de `administracion/programa/` para determinar **todos** los temas. No reemplazar el programa por un cronograma, resumen ni examen.
2. Usar `examenes/**.md` únicamente para calibrar forma, alcance y dificultad de las consignas. Nunca copiar una consigna ni tratar un examen como autoridad temática.
3. Construir las respuestas exclusivamente con material local de `bibliografia/`, `resumenes/`, `cursada/` y `tps/`.
4. Generar al menos `minimum_questions_per_topic` preguntas por tema (el valor efectivo nunca puede ser menor que 10). Agregar más cuando las distinciones, argumentos, loci o cruces bibliográficos lo ameriten.
5. Toda respuesta debe incluir links relativos a las fuentes utilizadas. Los fragmentos marcados como cita textual deben existir literalmente en el extracto entregado al modelo; el generador descarta citas no verificables.

Actualmente la sección está habilitada para Historia de la Filosofía Antigua (`12001`) y Fundamentos de Filosofía (`12012`). Lógica queda excluida. El opt-in vive en `SUPER_GUIA_REPOS` de `viewer/static/app.js` y `SUPER_GUIDE_REPOS` de `viewer/serve.py`.

## Prompts configurables

`prompts/super_guia.json` separa dos etapas independientes:

- `questions.system` y `questions.prompt`: generan el mapa de preguntas a partir del tema, el programa y, cuando existen, exámenes reales.
- `answers.system` y `answers.prompt`: desarrollan respuestas únicamente con los extractos locales seleccionados y producen referencias y citas estructuradas.

Al mejorar un prompt, cambiar `version`. La versión y el hash completo de la configuración quedan registrados en el checkpoint y en la cabecera de la guía. Una modificación de configuración obliga a regenerar los temas para evitar una guía híbrida.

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

Los controles interactivos inyectados en el lector deben llevar `data-reader-ui` para quedar fuera del mapa de texto de anotaciones. El flujo oral usa `POST /api/super-guide-oral`; la pregunta enviada debe coincidir con una consigna del checkpoint y la evaluación debe delegarse al evaluador compartido, no duplicar una rúbrica en JavaScript ni en `prompts/super_guia.json`.

## Al agregar material o una materia

- Nuevo examen de ejemplo: revisar qué evidencia aporta al patrón de preguntas, actualizar si corresponde `prompts/super_guia.json` y su `version`, y regenerar.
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
