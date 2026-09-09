# Contrato — Planes, simulacros, manuscritos y audio activo

Extensión del [contrato de aprendizaje](aprendizaje.md). Disponible en HOME y PROGRESO, dentro de **Planificar un parcial y practicar un simulacro**, sin otra sección de navegación.

## Configuración y archivos

| Pieza | Ruta / responsabilidad |
| --- | --- |
| Política compartida | `uba-filo-base/prompts/training.json` |
| Override opcional | `<materia>/prompts/training.json`: combina claves dentro de cada sección; no modifica el archivo troncal |
| Planes confirmados | `<materia>/.meta/study_plans.json` |
| Simulacros y borradores | `<materia>/.meta/study_simulations.json` |
| Consignas y evaluaciones | `<materia>/.meta/study_progress.json`, con `plan_id`, `simulation_id`, `simulation_slot` y origen |
| Backend | `viewer/training.py`; reutiliza `study.py`, `learning.py`, `storage.py` y `generate.py` |
| Interfaz | `viewer/static/training_ui.js`, `learning.css`, integración en `learning_ui.js` y `study.js` |
| Pausas de audio | `viewer/static/read_aloud.js`; no cambiar alineación ni regenerar caché para habilitarlas |

Versionar `training.json` al cambiar criterios. Secciones: `simulation` (cantidad/límites e instrucción), `planning` (horizonte y minutos diarios), `handwriting` (modelo opcional, prompt de OCR y evaluación), `audio` (instrucción de recuperación y frecuencia). Modelo OCR vacío conserva el modelo existente del viewer; nunca reemplazarlo silenciosamente por otro. La cantidad máxima de preguntas tiene límite de seguridad 10; el default es 3 y el máximo configurado inicialmente 6.

## Planificación por parcial confirmado

El usuario debe ingresar nombre, fecha, modalidad, tiempo diario, temas **seleccionados explícitamente del programa vigente** y procedencia (docente/Campus/etc.). La casilla de confirmación no viene marcada. Las fechas de `examenes/fechas.md` pueden completar el campo como sugerencia: no confirman automáticamente alcance ni fecha.

Se guarda hash del programa, fecha de confirmación y revisión del plan. Si cambia el programa, el plan queda inválido hasta reconfirmarlo. No editar `fechas.md`, `CALIFICACIONES.md` ni cronogramas como efecto colateral. No transformar exámenes históricos en temario vigente.

La agenda es una proyección local, no genera preguntas ni agenda notificaciones. Ofrece hasta 28 días (configurable), desde hoy hasta la fecha del examen; distribuye operaciones y temas, prioriza dificultades y limita prácticas al presupuesto diario. El día del examen propone un solo repaso. Muestra prácticas del plan evaluadas por día. El estudiante abre cada práctica voluntariamente; las recomendaciones se recalculan con el progreso y no equivalen a una predicción de aprobación.

## Simulacro completo y recuperación ante fallos

1. Elegir un plan válido, cantidad de consignas y minutos totales de entrenamiento. Confirmar explícitamente generación IA (paga).
2. Crear el registro `generating`. Cada paso produce **una** consigna, guarda el intento y actualiza el checkpoint. La selección alterna temas para no tomar siempre los primeros en simulacros sucesivos.
3. Al estar `ready`, pulsar **Comenzar examen y cronómetro**. Recién entonces se muestran consignas. La duración corre desde `started_at`, incluso si se cierra la ventana; superar el tiempo no entrega ni penaliza automáticamente.
4. En `running`, guardar borradores automáticamente, con botón explícito y al cerrar el modal. Las revisiones detectan conflictos entre pestañas: no sobrescribir un borrador más nuevo silenciosamente. Ante fallo de guardado se conserva el texto en pantalla; cerrar sin guardar pide confirmación.
5. **Entregar todas las respuestas** confirma y congela el conjunto. No se corrige antes ni se ofrecen pistas. Declarar ayuda utilizada; OCR no cuenta como ayuda conceptual.
6. En `grading`, evaluar una consigna por paso con la rúbrica existente. Reintentar sólo lo pendiente: respuestas ya evaluadas no se recalifican. Un intento asociado al simulacro no puede evaluarse por su cuenta antes de entregar; tampoco cambiar la respuesta congelada mediante el endpoint individual.
7. `completed` muestra cada devolución y el promedio orientativo si todas las consignas tienen nota. Una nota nula impide calcular un promedio engañoso. Las respuestas entregadas en blanco reciben 1/10 y «Sin responder», sin llamar al proveedor; la confirmación de entrega lo advierte.

Los GET no hacen llamadas IA. Cerrar durante un paso lento no borra el trabajo; el paso en vuelo puede terminar y consumir API. Reabrir muestra el checkpoint y permite continuar. Se guarda cada consigna con `simulation_id` y `simulation_slot` para recuperarla si el proceso se interrumpe entre guardar el intento y actualizar el simulacro. La protección de ejecución evita pasos simultáneos del mismo simulacro dentro del servidor; no es coordinación entre varios servidores.

## OCR de respuestas manuscritas

Disponible dentro de una pregunta normal y de cada consigna de un simulacro en curso. Acepta de una a cuatro fotos PNG/JPEG/WebP, máximo 12 MiB en total; muestra miniaturas y permite reordenar páginas. No admite PDF ni HEIC: convertir/exportar primero como imagen compatible.

La acción **Enviar fotos a OpenAI y transcribir** informa el envío y consumo API. Usa entradas de imagen en Responses con salida estructurada y `store: false`; la credencial queda sólo en el servidor. No registrar cuerpos HTTP, imágenes, base64, cabeceras de autorización ni valores de variables secretas en logs o herramientas. Implementación basada en [OpenAI Docs: imágenes y visión](https://developers.openai.com/api/docs/guides/images-vision).

El prompt exige transcripción literal, preserva negaciones/fórmulas y marca `[ilegible]` sin completar argumentos. Devuelve dudas concretas. El texto aparece en un campo revisable separado: **no reemplaza el borrador ni evalúa automáticamente**. El estudiante usa explícitamente el texto revisado y luego entrega/evalúa.

No persistir fotos ni transcripción sin revisar. En el intento se guarda sólo procedencia técnica (hash de imágenes, versión/hash de prompt, fecha); el texto revisado entra en el historial al evaluar, o como borrador del simulacro. La imagen viaja al proveedor; «no guardada localmente» no significa que nunca salió de la máquina. `store: false` no debe describirse como garantía de retención cero por parte del proveedor.

La evaluación distingue ambigüedades de OCR de errores conceptuales. Un `[ilegible]` esencial requiere aclaración, no inventar un error o una respuesta. Cerrar el flujo libera miniaturas y cancela solicitudes del cliente; no garantiza detener una llamada ya iniciada en OpenAI.

## Práctica intercalada en audio

En el reproductor, activar **Pausas para practicar** y elegir frecuencia. Es opt-in; el audio habitual mantiene su comportamiento. Una pausa se produce al finalizar naturalmente un fragmento de audio cacheado, no en cada palabra ni al hacer scroll. Un salto a mitad de fragmento no lo acredita como escuchado completo.

En la pausa se puede **Generar pregunta IA** o **Continuar audio**. Sólo generar consume API; cerrar la práctica no reanuda automáticamente el audio. Continuar pasa al fragmento siguiente; en el último finaliza la sesión. El contexto lo toma el backend del fragmento real del caché, no de texto enviado arbitrariamente por el cliente. La pregunta se limita a ese fragmento y conserva `origin: audio` y `audio_part` en PROGRESO.

Los límites de fragmento son las partes reales de TTS, no intervalos de duración exacta. Si el documento fue editado después de cachear audio, la pregunta responde a la versión **escuchada**; no regenerar el caché para disimular esa diferencia. Stop/navegación/salto limpian la pausa. No alterar el DOM de lectura, el mapa de palabras ni timestamps para insertar preguntas. Claro/oscuro/zen deben conservar contraste y el control debe caber en móvil.

## API y verificación

### Comprensión oral automática (cerebro del reproductor)

- Es un segundo modo opt-in, inicialmente apagado. Al activarlo, deshabilitar la pausa manual por partes para que no compitan. Comunicar consumo API en el control y al activarlo.
- `audio.paragraphs` (default 3) y `audio.seconds` (default 300) en `prompts/training.json` controlan la ventana. Cuenta tiempo reproducido, no tiempo de respuesta, espera de red ni pausa. Al alcanzar cualquiera de los dos límites, esperar un final de párrafo verificable; al terminar el documento ofrecer también la ventana restante. Un salto reinicia la cobertura y excluye el párrafo parcialmente escuchado. Activar a mitad de párrafo aplica esa misma exclusión.
- Los párrafos se ubican sobre la versión hablada del caché. Los manifiestos nuevos guardan `paragraphs`; los legacy se reconstruyen sólo si el texto hablado del Markdown coincide exactamente con los chunks al normalizar espacios. También se admiten correcciones únicamente de espaciado OCR (`oft en` → `often`), mapeando los offsets a los caracteres del caché. Si cambia la secuencia de caracteres, informar y no activar; nunca regenerar audio ni inventar límites a partir de la duración. Un párrafo puede cruzar partes TTS. Una frontera sin timestamp fiable se difiere a la próxima verificable. Si el navegador entrega tarde un callback y ya empezó otro párrafo, esperar su final.
- `static/audio_recall.js`: funciones puras de límites y ventana. `read_aloud.js`: eventos del audio y timer acotado al próximo límite; cancelar al pausar, detener, cambiar de ruta o buscar otra posición. No tocar timestamps ni nodos del lector.
- Al detenerse, `POST /api/study-audio-round` recibe `path`, UUID `round_id` y índices inclusivos `start`/`end`. El servidor resuelve el texto real del caché, valida límites y un máximo de 40.000 caracteres; no admite un excerpt arbitrario. Produce exactamente tres preguntas complementarias en una llamada estructurada, con programa/exámenes como marco, y **sólo AUDIO como evidencia exigible**.
- El UUID da idempotencia dentro del servidor: una ronda guardada se recupera sin nueva generación; un UUID reutilizado para otro tramo se rechaza. Los tres intentos se guardan juntos bajo lock y escritura atómica, con `origin: audio`, `answer_mode/profile_id: oral`, `audio_round` (rango, ruta, hash de texto, versión/hash de prompt e instrucción evaluativa) y `audio_slot`. No exponer claves/evidencia textual antes de evaluar. Reintentar una llamada que falló antes de persistir puede consumir API nuevamente.
- Preguntas y claves: `audio.round_instruction`; evaluación proporcional a escucha inmediata: `audio.evaluation_instruction`, además de rúbrica oral compartida. Mantener tolerancia a dicción, repeticiones y errores plausibles de transcripción, sin tolerar errores conceptuales inequívocos. El perfil oral en audio es práctica, no declaración de una modalidad oficial de examen de esa materia.
- `StudyUI.openStudy` admite un intento existente y callbacks de ronda: grabar → detener/transcribir → revisar → evaluar → siguiente. Cada devolución muestra nota orientativa, aciertos, omisiones, corrección y fundamentos en PROGRESO. Tras la tercera, **Continuar lectura**; nunca reanudar automáticamente. Escape conserva el borrador local mientras la sesión de audio siga abierta. Reabrir recupera la ronda del servidor. Omitir es explícito y no inventa notas; stop/navegación descarta el borrador local, no el historial persistido. El micrófono sólo se habilita por acción del usuario y se libera al cerrar.
- Reutilizar diálogo y evaluación existentes. No mostrar acciones de variante/reformulación dentro de la ronda (siguen en PROGRESO). El botón tiene SVG de cerebro, gradiente monocromo apagado/arcoíris encendido, `aria-pressed` y reflejo desactivado con `prefers-reduced-motion`.

Pruebas específicas: `node --test viewer/tests/audio_recall.test.cjs`, `test_training.py` y `browser_audio_recall.js` con proveedor/micrófono simulados y MP3 ya cacheado. El navegador valida ronda completa, transcripción revisable, cierre/reapertura, tres evaluaciones, continuación, seek, stop y móvil/zen. No hacer QA paga ni usar micrófono real sin pedido. La integración mantiene Structured Outputs existente ([documentación oficial](https://developers.openai.com/api/docs/guides/structured-outputs)); no cambia modelo ni credenciales.

- `GET /api/training?repo=…`: planes, agendas y lista de simulacros.
#### Cambiar la frecuencia o los prompts en el futuro

Fuente global: **`uba-filo-base/prompts/training.json`**, sección `audio`. Editar las claves existentes conservando las demás secciones. No modificar JavaScript para cambiar la frecuencia.

| Clave | Predeterminado | Qué controla / validación |
| --- | --- | --- |
| `audio.paragraphs` | `3` | Párrafos completos por ventana; entero de 1 a 10 |
| `audio.seconds` | `300` | Segundos de audio reproducido; entero de 60 a 1800; espera una frontera segura |
| `audio.round_instruction` | Tres consignas complementarias | Prompt de generación; texto no vacío |
| `audio.evaluation_instruction` | Comprensión oral inmediata | Ajuste de exigencia; complementa la rúbrica académica y oral compartida |
| `audio.default_every_parts` | `2` | Sólo la pausa **manual anterior**, medida en partes TTS, no el cerebro automático |
| `audio.instruction` | Pregunta del fragmento | Sólo el modo manual anterior; no sustituye `round_instruction` |

Los límites funcionan con **O**, no con Y: al alcanzar cualquiera de ellos se espera el próximo final de párrafo verificable. No cuentan grabación, pausa ni carga de red. La última ventana puede tener menos párrafos.

Para cambiar **sólo una materia**, crear o editar `<materia>/prompts/training.json`. Ejemplo: cuatro párrafos o siete minutos:

```json
{
  "version": 3,
  "audio": {
    "paragraphs": 4,
    "seconds": 420
  }
}
```

El override combina claves dentro de cada sección con las globales: este ejemplo conserva los prompts. Si ya existe el archivo, preservar sus demás valores. Incrementar `version` respecto de la política vigente; el número del ejemplo no es obligatorio. Un override por materia prevalece sobre futuros cambios de esos mismos valores globales.

Checklist para el agente:

1. Determinar si el pedido aplica globalmente o a una materia; inspeccionar el archivo global y su override.
2. Cambiar sólo las claves pertinentes e incrementar `version`. Para dificultad académica general, ver `prompts/study_questions.json` de la materia; para criterios por modalidad, `prompts/learning.json`. No poner prompts en el frontend.
3. Validar `training.config(root)` y `GET /api/training?repo=<código>` sin generar contenido. Comprobar valores efectivos y precedencia del override.
4. Detener/iniciar una nueva sesión de lectura para tomar cambios JSON. No requieren regenerar audio ni reiniciar backend. La etiqueta, title y nombre accesible del cerebro reflejan los valores efectivos. Cambios JS requieren recargar; cambios Python requieren reiniciar conservando el entorno, sin imprimir credenciales.
5. Ejecutar tests Python/JS y `browser_audio_recall.js` sin gasto. Si cambian defaults, actualizar fixtures/expectativas, no la biblioteca ni historial. Revisar límites por párrafo/tiempo, cruces entre partes, seek, cierre, error/reintento, micrófono, evaluación, continuación, oscuro/zen/móvil.
6. Conservar `.meta/read_aloud/` y `.meta/study_progress.json`. Las rondas conservan versión/hash e instrucción evaluativa; no regenerar ni recalificar anteriores por cambiar configuración. La rúbrica general se carga al evaluar, como en las demás prácticas.

La cantidad de **preguntas por ronda sigue fija en tres**. Cambiarla requiere modificar juntos esquema/validación de `study.create_question`, orquestación/controles de `read_aloud.js` y `study.js`, tests y documentación. Tampoco activar el cerebro automáticamente al abrir un libro: el opt-in controla gasto e interrupciones.

### Endpoints

- `GET /api/training?repo=…`: planes, agendas y lista de simulacros.
- `POST /api/study-plan`: crear/actualizar plan confirmado con revisión.
- `POST /api/simulation-create`: crea checkpoint tras consentimiento, sin generar todavía.
- `POST /api/simulation`: `get`, `step`, `start`, `draft`, `submit`.
- `POST /api/study-manuscript`: imágenes con consentimiento y pregunta pendiente.
- `POST /api/study-audio-question`: ruta y número de fragmento cacheado.
- `POST /api/study-audio-round`: ruta, UUID de ronda e índices de párrafos inclusivos; tres intentos orales sobre el tramo.

Pruebas sin consumo API ni escritura en materias reales:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh browser_training.js
node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh browser_learning.js
node viewer/tests/run_browser_smoke.cjs /ruta/a/playwright_cli.sh
```

Los tests Python usan directorios temporales y proveedor simulado. Los nuevos flujos de navegador interceptan sus escrituras. La regresión de audio sólo usa MP3/alineaciones existentes. Revisar manuscrito→texto revisado, guardado/reapertura, entrega completa, error/reintento, conflictos, fecha/temario explícitos, scroll de modal, móvil, foco/Escape y pausas/seek/zen. Estas pruebas no certifican lectura correcta de cualquier letra ni exactitud doctrinal de la IA: para QA con documentos reales y proveedor, pedir una muestra y autorización de consumo explícita.
