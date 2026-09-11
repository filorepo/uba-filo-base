# Contrato — Apuntes de clase (FI UBA)

## Grabaciones cortadas: una sola clase

Varias partes de audio de la misma materia, tipo y fecha suelen ser cortes de una **misma clase**, no clases distintas. Por defecto, unirlas en orden antes de transcribir y generar **un audio canónico, un desgrabado, un apunte, unas notas y una entrada de clase** en cada tabla del índice. No generar un apunte o una lecture por parte de grabación.

1. Verificar materia/tipo/fecha indicados por el usuario y el orden numérico de las partes; ante contradicción con contenido o metadatos, resolverla antes de concatenar. No inferir otra clase sólo por un corte.
2. Medir duración, codec, canales y frecuencia con `ffprobe`. Si son compatibles, concatenar con FFmpeg sin recomprimir (`concat`, `-c copy`); si no, normalizar a un formato común sin omitir tramos. Conservar los originales.
3. Guardar el audio unido en la carpeta de clase (`<tipo>_<tema>.m4a`, o `<tipo>_clase_completa.m4a` mientras se determina el tema). Comprobar que la duración coincida con la suma de las partes, admitiendo sólo el redondeo del contenedor, y revisar las uniones si aparece una discrepancia.
4. Documentar en `notas.md` la cantidad, el orden y las duraciones de las partes. Transcribir el audio completo y publicar **un único `<tipo>_<tema>.txt`**, con todas las partes en secuencia, además de **un único apunte `.md`**. Los archivos por segmento o las pasadas de diagnóstico son intermedios, no desgrabados separados que se enlacen desde CURSADA. Si el motor exige segmentar, recomponer y revisar la secuencia antes de publicar. Usar el apunte final para la lecture; no completar contenido supuestamente perdido entre cortes.
5. Indexar **un link `[audio](...)`** al archivo unido. La sintaxis legacy de partes sigue admitida para clases anteriores, sin necesidad de migrarlas. Las partes de un video dividido por tamaño son otra cosa: conservan cada una su VTT.

Las excepciones explícitas del usuario prevalecen: por ejemplo, incorporar Lógica sin generar lecture. Toda lecture solicitada conserva el gate de subtítulos y QA de este contrato.

**Control del desgrabado antes de enriquecer:** revisar principio, puntos de unión, tramos intermedios y final. Buscar bucles de frases repetidas y huecos prolongados; un archivo largo no demuestra cobertura. Ante un bucle de ASR, no generar un apunte a partir de él ni eliminarlo suponiendo que era silencio: retranscribir el tramo o la clase con un motor/modelo más adecuado, desactivando el arrastre de texto si causa repetición, y comprobar nuevamente. Preferir `sk transcribe`; ante fallos del motor local, se puede usar la CLI de Whisper acelerado y después `sk transcribe --enrich-only --from-txt …` con el mismo prompt de la materia. Documentar el fallback y conservar la fuente de audio.

**Prompts de transcripción:** ubicar los metadatos explícitos al final, antes del texto fuente. El marcador de sustitución `TRANSCRIPT` debe aparecer **una sola vez con doble llave**; al documentar variables, escribir sus nombres sin llaves para no insertar accidentalmente el audio transcrito completo dos veces. Verificar con `sk.enrich.render_prompt` que no queden marcadores sin sustituir y que un texto centinela aparezca una sola vez. Un docente o una bibliografía no identificados no se completan por conjetura.

Si se usa `mlx_whisper.cli` como fallback, invocar **un único audio por comando**, con `--output-name` y `--output-dir` explícitos y distintos por clase: algunas versiones reutilizan el nombre de la primera entrada al recibir varios audios. Verificar identidad temática y duración de cada salida antes de `--enrich-only`; no confiar únicamente en el nombre del archivo.

Los artefactos de una clase se escriben en el **repo de la materia**, no en este repo:

```text
uba-<código>-…/cursada/<teorico|practico|teorico-practico>/<YYYY-MM-DD>/
  <tipo>_<tema>.txt          # desgrabado Whisper (si aplica)
  <tipo>_<tema>.md           # apunte enriquecido
  <tipo>_<tema>.mp4          # lecture Remotion (si aplica)
  <tipo>_<tema>.vtt          # subtítulos WebVTT homónimos de la lecture
  notas.md                   # suplemento corto: se crea junto con el apunte
  assets/                    # opcional: pocas imágenes si aportan a notas.md
```

Índice de la materia: `cursada/README.md` — **solo tablas** Por fecha / Por tipo (sin prosa de scaffold). Convención de paths, `notas.md`, `.gitkeep` y plantillas: AGENTS de la materia y este contrato. El atajo **CURSADA** del viewer (`#/<repo>/__cursada__`) muestra ese índice y el mismo calendario que HOME. No aplica en `uba-filo-base`. Plantilla: [`templates/TEMPLATE_CURSADA.md`](../../templates/TEMPLATE_CURSADA.md).

### Contrato de la tabla CURSADA

- La columna de recursos se llama **`Contenido`**, no “Apunte / lecture”.
- En el Markdown fuente, la fecha se conserva como **`YYYY-MM-DD`** para que siga siendo parseable. El viewer la presenta como `DD/MM/AA`.
- La tabla “Por fecha” puede mantenerse en orden natural de edición: el viewer la ordena automáticamente de más reciente a más antigua.
- No escribir iconos manualmente. El viewer asigna el icono estable según el rótulo, la clase del enlace y la extensión: apunte/Markdown, lecture/video, desgrabado/TXT, audio, ficha de clase, bibliografía, PDF, presentación, OCR y video fuente.
- Separar recursos del mismo día con ` · ` en la celda. El viewer los convierte en una lista, un recurso por renglón.
- Audio único: `[audio](ruta/clase.m4a)`.
- Audio en partes **legacy**: `audio [p1](ruta/clase_parte1.m4a) · [p2](ruta/clase_parte2.m4a)`. El viewer lo agrupa bajo **Audio** y muestra `Parte 1`, `Parte 2`, etc. como subítems. Para incorporaciones nuevas, unir las partes e indexar el audio único según «Grabaciones cortadas».
- Usar rótulos semánticos cuando existan (`apunte`, `lecture`, `desgrabado`, `audio`, `ficha`, `bibliografía`) y conservar extensiones correctas; eso permite clasificar recursos nuevos sin acoplar el índice a iconos concretos.
- Si una clase teórica o teórico-práctica tiene una ficha correspondiente, incluirla en **Contenido** como `[ficha Tema](../bibliografia/...md)`, tanto en “Por fecha” como en su tabla “Por tipo”. No anteponer “obligatoria”: en este sistema toda ficha de clase se considera material obligatorio y el rótulo sería redundante.

Prompt editorial por materia:

```text
uba-<código>-…/prompts/TRANSCRIPT_PROMPT.md
```

Prompt canónico para el QA lingüístico del WebVTT: [`../../prompts/LECTURE_SUBTITLES_QA_PROMPT.md`](../../prompts/LECTURE_SUBTITLES_QA_PROMPT.md).

Plantilla de notas (nueva / moving forward): [`templates/TEMPLATE_NOTAS_CLASE.md`](../../templates/TEMPLATE_NOTAS_CLASE.md).

## Flujo preferido (desgrabación)

1. Audio de la clase → CLI `sk transcribe` (repo `~/Documents/personal/sk`).
2. Skill Cursor: `sk-transcribe`.
3. Video-clase opcional → `sk lecture` (skill `sk-lecture`). Por defecto debe producir el `.mp4` y su `.vtt` homónimo; el viewer carga ese sidecar automáticamente.
4. La **estructura del Markdown** la define `prompts/TRANSCRIPT_PROMPT.md` de esa materia (Lógica ≠ Fundamentos ≠ Historia Antigua).
5. No hay `TEMPLATE_CLASE.md` en los repos de materia: quedó obsoleto frente a los prompts por materia.
6. **Después del apunte, sin esperar pedido:** inicializar `notas.md` corto (plantilla de notas; no duplicar el apunte ni el resumen-bib); indexar en `cursada/README.md` (**Por fecha** y **Por tipo**); si `CRONOGRAMA.md` tiene fila de esa fecha/clase, linkear el apunte. **No** crear `notas.md` vacío: si la fecha no tiene contenido, dejar la carpeta (`.gitkeep` si hace falta). El viewer no muestra carpetas que solo tienen `.gitkeep` / ocultos.

## Cuándo usar

- Apunte de una clase teórica, práctica o teórico-práctica.
- Especialmente a partir de grabación / Whisper.
- Cuando el usuario pida “apunte de clase”, “desgrabá”, “markdown de la clase”, “lecture”.
- `notas.md` **siempre** al crear un apunte de clase (suplemento corto: two-liners + links). **No** como segundo apunte largo. No esperar a que el usuario pida “actualizá refs / README / notas”.

## Principios

1. **Fiel a la clase.** No inventar bibliografía, citas ni tesis ausentes en la transcripción / material.
2. **Unidad conceptual.** Reorganizar por problema/conceptos; no minuto a minuto.
3. **Estructura = prompt de la materia.** Seguir `prompts/TRANSCRIPT_PROMPT.md`; no imponer el molde de otra materia.
4. **Mapas con tablas.** Preferir tablas Markdown (secuencias, contrastes, relaciones). **No usar Mermaid** en apuntes: el preview Markdown de Cursor muestra el código crudo.
5. **Anclar a fuentes del repo.** Programa, `CRONOGRAMA.md`, `BIBLIOGRAFIA.md`, PDFs.
6. **Fecha de la clase** en la carpeta (`cursada/<tipo>/<YYYY-MM-DD>/`), no en el nombre del archivo. Si hay duda, `CRONOGRAMA.md` + nota en Datos.

## Naming

`<tipo>_<tema>.{md,txt,mp4,vtt}` — `tipo` ∈ `teorico` \| `practico` \| `teorico-practico`.  
`tema` en snake_case, corto pero informativo.  
Carpeta contenedora: `cursada/<tipo>/<YYYY-MM-DD>/` (ahí vive la fecha).

## Lectures y subtítulos

- Toda lecture completa debe incluir un WebVTT con el mismo stem: `clase.mp4` → `clase.vtt`.
- `sk lecture` genera el sidecar por defecto a partir del video final, de modo que los tiempos correspondan a la narración renderizada. `--no-subtitles` sólo se usa si el usuario lo pide expresamente.
- Si el video se divide por tamaño en `_parteN.mp4`, cada parte debe tener su `_parteN.vtt`.
- La tarea **no está completa** mientras falte un VTT o su QA. No confiar solamente en que el comando terminó sin error.

### Gate técnico obligatorio

Antes de cerrar la tarea, verificar para cada pareja MP4/VTT:

1. El MP4 tiene streams de audio y video válidos y una duración razonable.
2. El VTT es UTF-8, comienza con `WEBVTT`, contiene al menos un cue y todas sus líneas temporales son parseables.
3. Los cues tienen inicio menor que fin, están en orden y el último no excede la duración del MP4 (tolerancia máxima: 100 ms).
4. Cada línea temporal conserva los settings esperados por el viewer: `position:50% size:90% align:center`.
5. Existe paridad uno-a-uno: `clase.mp4`/`clase.vtt`; si hay partes, cada `_parteN.mp4` tiene exactamente su `_parteN.vtt`.
6. Revisar la legibilidad: no aceptar párrafos enteros como un único subtítulo que tape la pantalla. Preferir hasta dos líneas por cue. Si la salida requiere resegmentación, regenerar desde el video con alineación por palabras **antes** del QA lingüístico; no inventar tiempos repartiendo caracteres proporcionalmente. En el fallback MLX se puede usar `--word-timestamps True --max-line-width 64 --max-line-count 2`, seguido de la normalización de settings y validación de `sk.lecture_subtitles`. Desde ese VTT definitivo, congelar tiempos y cantidad de cues para el QA.

### QA lingüístico obligatorio

1. Contrastar el VTT con el `.md` final o `script.md` mediante [`../../prompts/LECTURE_SUBTITLES_QA_PROMPT.md`](../../prompts/LECTURE_SUBTITLES_QA_PROMPT.md).
2. Revisar con especial atención nombres propios, obras, loci, términos griegos/latinos, símbolos y vocabulario técnico de la materia.
3. Aplicar sólo correcciones de alta confianza. No resumir ni mejorar estilísticamente la oralidad y no introducir doctrina ausente.
4. Proteger las líneas temporales: guardar su listado antes de editar y comprobar después que sea idéntico, incluido cada setting.
5. Hacer una inspección auditiva puntual al comienzo, centro y final cuando una corrección no pueda resolverse desde el apunte.
6. Repetir el gate técnico después de las correcciones lingüísticas.

Si un MP4 ya existe pero falta el sidecar, generar el VTT desde ese **MP4 final**, no desde un audio intermedio. Si `sk lecture --help` no muestra soporte de subtítulos, la instalación activa de `sk` está desactualizada: actualizarla desde el repo fuente antes de continuar.

## `notas.md` (default al crear un apunte) — suplemento corto

Archivo fijo `notas.md`: **documento suplementario breve** de la clase. Se crea **junto con el apunte** (`sk transcribe` o markdown a mano). Evitar tensión/duplicación con el apunte (`<tipo>_<tema>.md`) y con los resumenes-bib (`resumenes/…`).

### Qué debe contener (moving forward)

1. **De qué se trató** — 2–4 oraciones.
2. **Ideas en two-liners** — tabla o bullets: idea → una o dos líneas.
3. **Links** — apunte/lecture, `bibliografia/`, `resumenes/` relevantes, **ficha de clase** (si hay).
4. **Notas adicionales** — espacio libre corto (dudas, cruces, recordatorios de valor).

### Qué no debe ser

- Segundo apunte largo / walkthrough dialéctico completo.
- Sustituto de un `sk summary` / resumen-bib.
- Glosas exhaustivas fragmento a fragmento (eso va a resumen-bib o al apunte).

| Qué | Regla |
| --- | --- |
| Path | `cursada/<tipo>/<YYYY-MM-DD>/notas.md` |
| Plantilla | [`TEMPLATE_NOTAS_CLASE.md`](../../templates/TEMPLATE_NOTAS_CLASE.md) |
| Índice | **Siempre** actualizar `cursada/README.md` al crear el apunte (fila en **Por fecha** y en la tabla del tipo, columna **Contenido**, según el contrato anterior). Si `CRONOGRAMA.md` tiene fila de esa fecha, linkear ahí también. No esperar pedido. |
| Cabecera | Apunte · lecture · **ficha** (o `TBD`) |
| Ficha de clase | PDF/MD en `bibliografia/` stem `ficha_de_clase_*`; ítem `- Ficha de clase:` en `BIBLIOGRAFIA.md`. El viewer HOME las lista después de Exámenes. |
| Extensión | Preferir **corta** (orden de magnitud: ~1 pantalla; no ensayo) |
| Imágenes | Solo si aportan de verdad; `assets/` + caption breve |
| Legacy | Notas ya existentes (más largas) **no** reescribir salvo pedido explícito |

## Relación con resúmenes-bib

- **Apunte de clase** = lo que pasó en el aula (gesto pedagógico, recorrido, discusión).
- **`notas.md`** = suplemento corto: tema + two-liners + links + espacio libre.
- **Resumen-bib** = lectura tutor de un texto ([`resumenes-bib.md`](resumenes-bib.md)).
- No mezclar ni duplicar desarrollos entre los tres.

## Manual sin audio

Si no hay grabación y se escribe a mano / desde notas sueltas: igual naming y carpeta `cursada/<tipo>/<YYYY-MM-DD>/`; usar el `TRANSCRIPT_PROMPT.md` de la materia como guía de secciones (ignorando el bloque `{{TRANSCRIPT}}`) o adaptar con criterio.
