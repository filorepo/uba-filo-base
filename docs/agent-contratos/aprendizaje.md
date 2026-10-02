# Contrato — Preparación y práctica con evidencia

Esta capa convierte el material existente en sesiones de recuperación activa. No reemplaza el programa, la evaluación docente, CALIFICACIONES ni el historial anterior. Complementa los contratos de [práctica](study-progress.md), [Super Guía](super-guia.md) y [calidad](viewer-calidad.md).

## Flujo visible

1. **HOME → Tu próxima sesión:** elegir modalidad y 20/40/60 minutos. Propone hasta cuatro prácticas según dificultades, repasos pendientes y diversidad de temas. El tiempo es orientativo, no el tiempo oficial de un examen; no reserva sesiones ni genera contenido automáticamente.
2. **Mapa de preparación:** tema del programa × operación intelectual, separado por modalidad. Cada celda abre la práctica correspondiente. También aparece expandido en PROGRESO.
3. **🧠 / `\`:** tema, habilidad, modalidad, tiempo, fuente, enfoque y dificultad. El cronómetro no entrega automáticamente la respuesta ni penaliza por excederse.
4. **Respuesta:** puede solicitarse una pista y declarar consulta de fuentes, respuesta vista, trabajo sin ayuda o condiciones no registradas. Se captura confianza de 1 a 5 para el historial. En oral, detener y transcribir; revisar el texto antes de evaluar.
5. **Devolución:** próximo paso, franjas indispensable/sólido/excelente, hallazgos y fuentes. Permite reformular la misma respuesta, generar una variante equivalente o una repregunta oral.
6. **Referencia humana:** guardar nota y devolución con procedencia. Se conserva separada de la nota IA y nunca modifica CALIFICACIONES.

## Configuración y responsabilidades

| Pieza | Responsabilidad |
| --- | --- |
| `uba-filo-base/prompts/learning.json` | Política compartida: operaciones, perfiles, instrucciones de generación/evaluación/pista/variante, umbral y días de repaso |
| `<materia>/prompts/learning.json` (opcional) | Override por claves de primer nivel; una lista u objeto reemplaza la clave completa, no hace merge profundo |
| `<materia>/prompts/study_questions.json` | Dificultad, rúbrica académica, corpus histórico de exámenes, vocabulario de transcripción |
| `viewer/learning.py` | Parseo de temas, recuperación de fragmentos, validación de configuración y proyección conservadora; sin llamadas IA ni escrituras |
| `viewer/study.py` | Generación, evaluación, pistas, transcripción, versiones, persistencia por intento y referencias humanas |
| `viewer/static/learning_ui.js` / `learning.css` | Sesión sugerida, mapa y panel proposicional |
| `viewer/static/study.js` | Modal, cronómetro, captura oral, devolución e historial |
| `viewer/static/logic_check.js` | Validez proposicional clásica por enumeración; no usa IA ni `eval` |

Al editar una política, aumentar `version`. Preservar los identificadores de habilidad/modalidad: son claves históricas, no rótulos cosméticos. El perfil de sesión prevalece sobre expresiones genéricas de la antigua rúbrica.

- **Antigua:** escrito y oral. Un examen histórico no confirma el recorte del próximo parcial ni la comisión actual.
- **Fundamentos:** escrito, oral y taller/domiciliario. El taller admite tesis defendibles y ofrece revisión, no una entrega terminada. El estudiante debe aportar el caso/material cuando la consigna lo requiera.
- **Lógica:** ejercicios básicos; diferenciar verdad/validez, supuestos y reglas. El verificador acepta hasta ocho variables y veinte premisas proposicionales; no certifica deducción natural ni primer orden. Una devolución IA no es una comprobación formal.
- **Nueva materia:** asegurar programa parseable y fuentes MD; agregar su entrada en `courses`, perfiles y notas basadas en documentación vigente. No asignar una modalidad de evaluación por analogía con otra materia.

## Fuentes y corrección

El programa más reciente delimita los temas. El recuperador recorre libros completos en ventanas superpuestas, no sólo sus páginas iniciales. Selecciona hasta seis fragmentos, con máximo dos por archivo, priorizando coincidencias con tema/consigna y fuente elegida. Busca en bibliografía, cursada y resúmenes; no toma entregas del estudiante como autoridad académica por defecto. Para un PDF/TXT seleccionado existe un fallback acotado; conviene disponer del MD completo.

Cada fragmento conserva `id`, ruta, línea inicial, texto y SHA-256 del documento. Es recuperación léxica acotada, no garantía de exhaustividad ni de pertinencia doctrinal. La evaluación recibe esos pasajes, además de la consigna y clave orientativa; debe admitir alternativas defendibles y detectar una clave equivocada.

- `evidence_status: sufficient` habilita una nota 1–10. `insufficient` implica `score: null`: no inventar un cero ni contarlo como evidencia de preparación.
- Un hallazgo conceptual/argumentativo penalizable exige una cita literal del fragmento indicado. Una referencia inexistente o cita no verificable transforma el hallazgo en incierto y suprime la nota.
- La coincidencia literal **no certifica** que la interpretación sea correcta. La interfaz lo aclara; no describir este control como validación semántica.
- No mostrar `ideal_answer`, `expected_points` ni el texto de los extractos antes de entregar. Sí pueden mostrarse las rutas fuente.
- Una pista o respuesta revelada ya registrada no puede borrarse declarando después «sin ayuda».
- En oral: errores plausibles de transcripción, dicción, reiteración y autocorrección no son errores conceptuales. El estudiante revisa la transcripción antes de enviarla.

## Historial y estados

Se sigue usando `<materia>/.meta/study_progress.json`, sin migración destructiva ni límite que descarte intentos. Se guarda con lock y reemplazo atómico. Un JSON inválido produce error; nunca se sustituye silenciosamente por un historial vacío.

Campos nuevos: `topic_id`, `skill_id`, `profile_id`, `time_budget`, `conditions` (ayuda, confianza, segundos), `parent_id`, `retry_kind`, `evidence`, `evidence_status`, `findings`, `next_step`, franjas, versiones/hashes de prompts y modelo. Las referencias humanas se agregan a `human_reviews`, con fecha y origen declarado por el estudiante.

Cada reformulación/variante/repregunta es **otro intento**, vinculado al original. Reformular después de leer la corrección es práctica asistida, no prueba de transferencia. Variantes exactamente iguales a su antecedente se rechazan. El original evaluado no se sobrescribe.

Estados orientativos: **No comprobado**, **Condiciones no registradas**, **Con ayuda**, **En reparación**, **Sin ayuda**, **Repetido en el tiempo**, **Variante resuelta**. Los intentos orales y escritos no se mezclan. Repetición temporal exige al menos 24 horas entre éxitos; dos respuestas inmediatas no la prueban. Umbral inicial 7 y repaso a 1/3/7/14 días son heurísticas configurables, no estándares oficiales de aprobación ni un modelo validado de memoria.

Los intentos antiguos sin etiquetas/condiciones/evidencia se conservan; no inferir esos datos ni promover dominio a partir de notas legacy. El mapa sólo cuenta intentos asociados al hash del programa actual; un cambio de programa no reutiliza silenciosamente sus identificadores de tema. Las preguntas de Super Guía requieren coincidencia de identificador y título con el tema vigente para quedar clasificadas. El promedio general sigue siendo descriptivo: no probabilidad de aprobar. Los resultados de distintas versiones pueden no ser comparables.

## Calibración humana

PROGRESO permite agregar referencias reales con procedencia. La siguiente evaluación puede usar hasta tres referencias de la misma habilidad y modalidad como anclas, tratadas como datos y no instrucciones. HOME/PROGRESO muestran cantidad de pares y diferencia absoluta media IA–referencia. No fabricar ejemplos docentes, no sustituir la nota original, no afirmar que el evaluador está calibrado sin pares suficientes. La calidad y autenticidad de las referencias siguen siendo responsabilidad humana; no se verifican automáticamente.

## API local

- `GET /api/learning?repo=…&profile=…`: catálogo, perfiles, matriz, recomendaciones y calibración.
- `POST /api/study-question`: admite tema/habilidad/perfil/tiempo y vínculo de reintento.
- `POST /api/study-guide-question`: reutiliza una consigna exacta del checkpoint, sin llamada de generación; registra si se abrió su respuesta en la página actual.
- `POST /api/study-hint`: una pista cacheada por intento, registrada como ayuda.
- `POST /api/study-transcribe`: sólo intento oral pendiente; audio máximo 12 MiB, no persistido.
- `POST /api/study-evaluate`: respuesta revisada y condiciones.
- `POST /api/study-human-review`: agrega referencia humana sin sobrescribir la nota IA.

El endpoint oral anterior de Super Guía se mantiene por compatibilidad, pero la interfaz nueva usa crear → grabar → transcribir → revisar → evaluar. Cerrar el modal libera micrófono y cancela la transcripción local pendiente; una solicitud ya enviada al proveedor puede haber consumido API.

### Grabación oral: recuperación y criterio compartido

- Negociar MIME soportado (`audio/webm;codecs=opus`, MP4 o WebM), esperar el evento final de MediaRecorder y liberar las pistas al detener. El envío multipart normaliza el codec conservando los bytes. Referencia: [OpenAI: transcripción de archivos](https://developers.openai.com/api/docs/guides/speech-to-text).
- Estado de permiso/grabación, loader y error junto al botón, no sólo al principio/final del modal. Deben funcionar en fullscreen/zen. Validar bytes no vacíos, máximo 12 MiB y transcripción de tipo string no vacía en cliente y servidor.
- Ante fallo conservar el Blob sólo en memoria para **Reintentar transcripción**, explícito y con posible nuevo consumo API; no reintentar automáticamente. Cerrar/cambiar pregunta/grabar nuevamente descarta el audio. No persistir ni registrar cuerpos de audio/base64. No borrar el borrador al fallar; tampoco pisar ediciones hechas durante la espera. Cancelar solicitudes y callbacks viejos al cerrar.
- `prompts/learning.json` → `oral_evaluation` es obligatorio y configurable globalmente o por override de materia; se carga al evaluar todos los intentos `answer_mode: oral`, incluidas rondas creadas con versiones previas. Incrementar versión al modificarlo. Complementa `oral.evaluation_instruction` de `study_questions.json` y el alcance del tramo de `training.json`.
- No descontar ni reprochar como descuido nombres, grafías, puntuación, segmentación o dicción plausiblemente mal transcritos; no restar por reiteración, muletillas o autocorrección. Evaluar sentido recuperable. Ambigüedad esencial: pedir aclaración, sin inventar un error conceptual; si no permite evaluar, sin nota. No reevaluar automáticamente historial existente.
- QA: `browser_audio_recall.js` usa MediaRecorder nativo con señal sintética (no micrófono real), en zen, y proveedor simulado: 502 → reintento → texto vacío → reintento exitoso, mismo audio, borrador y ediciones concurrentes preservados. `test_study.py` comprueba multipart y rechazo de respuestas vacías/malformadas. Esto no certifica disponibilidad del proveedor ni exactitud del reconocimiento de voz real.

## Verificación y límites de esta entrega

Pruebas deterministas y de persistencia con directorios temporales y OpenAI simulado:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh browser_learning.js
```

La prueba de navegador bloquea/intercepta los POST de API: no genera preguntas pagas ni escribe en el historial académico real. Probar también el smoke de audio/lectura del contrato de calidad. No regenerar guías o conceptos como efecto colateral de probar la UI.

Los planes por parcial confirmado, simulacros completos, OCR de manuscritos y pausas de práctica en audio se implementaron como extensión. Su configuración, esquema, flujo de recuperación y pruebas están en [entrenamiento de examen](entrenamiento-examen.md). No confundir su implementación con una validación empírica de las notas IA.

## Pilotos contextuales opt-in (incremento 7)

Repasar un comentario conserva ID, ruta y hash; el cuerpo se oculta hasta revelar. La autoevaluación voluntaria fácil/difícil/más adelante agrega eventos en `.meta/context_review.json`, usa `learning.review_days` y permanece independiente de notas/progreso académico. Comentario editado o fuente perdida se señala. No convertir todos los comentarios en tarjetas.

Práctica desde comentario requiere acción explícita y reutiliza `study.py`: `comment_origin` valida comentario/fuente y registra ayuda vista; la fuente del intento es la del comentario. Reintentar preserva origen y crea otro intento. Volver abre la fuente y el comentario por ID estable. La reconstrucción de argumentos se solicita con premisas, conclusión y objeciones en este motor compartido, sin otra rúbrica.

El cuaderno proyecta sólo hallazgos cuya `evidence_quote` está literalmente en `evidence.excerpt`. Los presenta como interpretación por revisar, no errores ya confirmados. Preserva `score: null` y notas históricas. La utilidad sostenida del repaso requiere valoración personal; la suite comprueba contratos y seguridad de datos, no mejora pedagógica.
