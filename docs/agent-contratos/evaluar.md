# Contrato — EVALUAR por materia

## Propósito

**EVALUAR** es la sección del viewer para rendir una pregunta individual con condiciones configurables y recibir una devolución uniforme. No es un banco de respuestas ni una predicción de aprobación.

La ruta única es `#/<repo>/__evaluar__`. No mantener aliases de rutas anteriores.

## Configuración inicial

Antes de generar la consigna, el estudiante elige:

- parcial: primero, segundo o ambos por omisión;
- dificultad: cinco niveles mediante slider;
- modalidad: escrita u oral.

El programa oficial vigente define el temario. Los exámenes locales sirven para calibrar forma y dificultad, no como autoridad temática. Las fuentes locales fundamentan la pregunta, la respuesta ideal privada y la corrección.

## Modalidad escrita

- Muestra una consigna y un área amplia de respuesta.
- Inicia una cuenta regresiva estricta de 30 minutos al presentar la pregunta.
- **Entregar** congela la respuesta y ejecuta la evaluación compartida.
- Al llegar a cero, bloquea la edición y registra el intento como perdido sin llamar al modelo.
- Nunca revela respuesta ideal ni criterios internos antes de entregar.

## Modalidad oral

Reutiliza el grabador compartido de `static/study.js`: permiso explícito de micrófono, grabación temporal, transcripción revisable y evaluación posterior. El audio no se persiste. Una repregunta crea un intento vinculado y aplica la misma política oral de `prompts/learning.json`, tolerando artefactos plausibles de transcripción sin relajar la corrección conceptual.

Cerrar, navegar o cambiar a otra captura libera el micrófono y descarta el audio en memoria.

## Evaluación e historial

Ambas modalidades delegan en `study.evaluate_answer` y en las rúbricas de `prompts/study_questions.json` y `prompts/learning.json`. No duplicar criterios en JavaScript.

Los intentos se guardan en `.meta/study_progress.json` y aparecen en PROGRESO. La pantalla EVALUAR muestra debajo modalidad, dificultad, fecha, pregunta y resultado, con búsqueda por pregunta/tema/devolución y páginas de hasta diez registros.

Si no hay evidencia suficiente, la nota es `null`. Las notas son orientativas; no modifican `CALIFICACIONES.md` ni acreditan aprendizaje.

## Implementación y QA

| Pieza | Responsabilidad |
| --- | --- |
| `viewer/static/app.js` | Pantalla, configuración e historial paginado |
| `viewer/static/study.js` | Pregunta, cronómetro, captura oral, entrega y devolución |
| `viewer/study.py` | Generación, vencimiento, evaluación y persistencia |
| `prompts/study_questions.json` | Generación y rúbrica académica por materia |
| `prompts/learning.json` | Perfiles y criterio oral transversal |

El QA automático usa proveedores y micrófono simulados, temporales para toda escritura y cero consumo pago. Verificar escritorio/móvil, temas claro/oscuro, cinco niveles, tres alcances de parcial, ambas modalidades, vencimiento, error/reintento de transcripción, liberación del micrófono, búsqueda y paginación 10+1.

## Buscador del historial

El campo «Buscar por pregunta, tema o devolución» usa `search-input`, tipografía y colores del tema, borde redondeado, icono de búsqueda y foco visible. Conserva etiqueta accesible y el filtrado existente; en móvil ocupa el ancho disponible sin desbordarse. La presentación vive en `.evaluate-search-field` de `style.css`; QA de escritorio/móvil en `browser_application_chat.py`, sin generar preguntas ni evaluaciones.
