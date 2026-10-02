# Especificaciones de implementación

Todas las APIs, módulos y campos nuevos de este anexo son **propuestos**, salvo que se diga «existente». Los ejemplos son contratos de diseño, no payloads ya aceptados por la aplicación. No pegar un ejemplo de datos sobre un sidecar real. Las tareas enlazan estas secciones mediante sus identificadores S01–S15.

## S01 Invariantes y límites del cambio

- Mantener Python y JavaScript sin incorporar React, una base de datos o una reescritura del viewer.
- El Markdown fuente continúa siendo portable. Comentarios, conceptos, rangos, progreso y preferencias van a sus destinos explícitos.
- Mantener un solo nodo raíz .reader para el documento. Zen no lo reemplaza. La tecla 8 puede intercambiar sus hijos preservando los nodos originales como ya hace.
- No borrar audios ni recalcular timestamps para reparar presentación. No convertir tiempo de uso, scroll o nota IA en «Aprendido».
- Conservar rutas existentes, IDs de anotaciones, IDs de habilidades/modalidades, historial y bookmarks.
- Los controles nuevos dentro del lector llevan data-reader-ui; las capas conceptuales llevan data-concept-ui. Sus textos quedan fuera del mapa de anclas. Las palabras originales subrayadas siguen dentro del mapa.
- Conservar t, 8, x, z, Esc, ', m, h, -, audio y atajos existentes. Ningún atajo opera mientras se escribe o detrás de un diálogo. Esc cierra primero el diálogo superior.
- No generar IA en GET nuevos, abrir pantallas, guardar preferencias o migrar datos. Algunos endpoints de audio actuales sí generan; separar en la evolución lectura del estado y solicitud explícita de generación.
- Reutilizar ViewerDialogs, ViewerSelects, storage.atomic_json y file_lock. No duplicar grabador, evaluador, player o renderer por pantalla.
- Los criterios de autoría y evaluación viven en prompts versionados; los mecanismos de persistencia, validación y protección viven en código.

## S02 Persistencia y comentarios múltiples

### Modelo compatible

Conservar la lista plana annotations y los campos existentes. Agregar campos opcionales a comentarios; no inventar un cuarto tipo para un grupo.

~~~json
{
  "version": 2,
  "source": "bibliografia/ficha.md",
  "annotations": [
    {
      "id": "comment-uuid",
      "type": "comment",
      "quote": "Texto literal seleccionado",
      "prefix": "Contexto previo ",
      "suffix": " contexto posterior",
      "created": "2026-10-01T12:00:00Z",
      "updated": "2026-10-01T12:00:00Z",
      "comment": "Desarrollo en Markdown",
      "group_id": "anchor-uuid",
      "title": "La tesis del pasaje",
      "tags": ["resumen"],
      "order": 0,
      "pinned": false,
      "provenance": {
        "kind": "user",
        "source_label": "",
        "source_ref": null
      }
    }
  ]
}
~~~

Reglas:

1. Cada comentario conserva su ID y su propio texto. group_id identifica la selección compartida; no sustituye la cita. Todos los miembros de un grupo deben tener la misma ancla.
2. Al leer v1, proyectar un group_id determinista desde repo/path/quote/prefix/suffix, sin escribir el archivo. Comentarios con anclas exactamente iguales se agrupan. No agrupar por semejanza de ideas ni por solapamiento parcial.
3. Al primer guardado explícito, persistir v2 sólo en ese documento. Mantener todos los IDs, created y contenidos, incluso los comentarios vacíos legacy. No reescribir todos los sidecars al iniciar.
4. Un grupo nuevo recibe UUID. Agregar otro reutiliza el grupo abierto y no depende de que siga viva la selección del navegador.
5. title opcional, máximo 120 caracteres; tags, hasta 8 de 32 caracteres cada uno; normalizar espacios, evitar duplicados por mayúsculas y conservar rótulos legibles. order entero no negativo; ordenar por order, created e id para desempate estable.
6. provenance.kind: user, ai o teacher_quote. El usuario puede registrar docente/clase/locus, pero la aplicación no inventa una atribución. Para IA guardar action_id, prompt_version y hash de fuente/configuración cuando existan.
7. pinned significa «Apertura del documento». Como máximo un comentario fijado por documento en el primer incremento. Fijar otro desfija el anterior en la misma operación; nunca duplica texto.
8. Campos de tipo concept y highlight se mantienen. Actualizar _clean_annotation y todo escritor CLI antes de emitir v2. Un escritor antiguo no puede guardar v2 descartando silenciosamente campos nuevos.

### Guardado y conflictos

El GET existente de anotaciones agrega revision, un hash SHA-256 de los bytes actuales o un valor estable para archivo ausente. El PUT requiere base_revision. Bajo el mismo file_lock: leer bytes, comparar hash, validar, escribir atómicamente y devolver nueva revision. Revisión distinta → HTTP 409 con código annotation_conflict; conservar borrador y ofrecer recargar, comparar o guardar como comentario adicional después de revisar. Nunca repetir el PUT antiguo automáticamente.

No se promete coordinación absoluta con dos servidores o un editor externo que escriba simultáneamente entre lectura y replace. El hash detecta cambios ya observables; las herramientas del repo deben participar del mismo contrato. Documentar un único servidor escritor y comprobar hash inmediatamente antes de guardar.

No usar «si lista inválida, guardar []». JSON corrupto, versión futura o campo requerido inválido produce error sin reemplazo. No unlink de un sidecar por un fallo de validación. Crear respaldo de bytes anteriores al primer cambio de esquema en .meta/.backups/annotations/<id>/, fuera del árbol público; el respaldo no se confunde con versión vigente.

### Interfaz y anclaje

- Un solo marcador visual por grupo sobre la misma selección; contador de comentarios en popup. No anidar N marcas equivalentes para N comentarios.
- Grupos con rangos parcialmente solapados siguen distintos. Resolver interacción por intervalos y mostrar selector de grupos si el punto pertenece a varios; no elegir silenciosamente el último wrapper.
- Popup estable mientras está abierto; no intercambiar comentarios por mouseover de otro fragmento. Lista compacta de títulos/tags y expansión del comentario seleccionado. Editar y agregar son acciones distintas.
- Clic/tap y teclado deben permitir lo que hace hover. No convertir cada aparición sintética de un libro en cientos de paradas Tab; ofrecer lista navegable de autores y activación desde el pasaje.
- Eliminar un comentario de un grupo deja los otros. Eliminar el último quita sólo su marca personal. Guardado fallido conserva contenido y restaura estado visual.
- Al reanclar, priorizar coincidencia exacta y contexto; guardar posición como pista opcional, nunca como autoridad tras editar fuente. Si dos candidatos empatan sin evidencia suficiente, marcar «ancla por revisar» y no elegir el primero por defecto. La nota sigue accesible desde modo 8 y lista de anotaciones.

### Borrado de resaltado

Separar dos operaciones: **Quitar de la selección** sustrae el intervalo seleccionado de todos los resaltados que lo intersectan; **Quitar resaltado completo** usa el ID de una marca elegida. El menú informa cantidad de resaltados afectados si hay varios.

Calcular intervalos sobre un único mapa del texto antes de mutar nodos. Para cada resaltado [a,b) y selección [c,d), conservar [a,min(b,c)) y [max(a,d),b) cuando no estén vacíos. Si queda un fragmento, conservar ID y regenerar quote/prefix/suffix. Si quedan dos, conservar ID en el primero y crear otro con parent_id para el segundo. Validar parent_id en servidor. Commit único; DOM se actualiza tras éxito o tiene rollback completo. Comentarios y conceptos sobre el mismo texto no se eliminan.

Pruebas mínimas: dos párrafos, selección inversa, listas, bold/emphasis, cita repetida, límites de nodo-elemento, selección parcial, dos highlights superpuestos, Unicode, audio activo, error de guardado y recarga. No considerar una solución que simplemente borre todas las anotaciones en el pasaje.

## S03 Modo 8 y continuidad de lectura

El conjunto visible se deriva de comentarios personales del documento. Los sintéticos quedan fuera por defecto para no repetir una biografía veinte veces. Ofrecer más adelante «Autores mencionados» como bloque único, separado del flujo de notas, si el piloto lo justifica.

Orden: apertura fijada, luego grupos por posición de fuente, luego orden dentro de cada grupo. Un comentario fijado se muestra una vez. Anclas no resueltas van al final bajo «Ubicación pendiente» y nunca se pierden.

Filtros: Todos y tags existentes. No ocultar el hecho de que hay filtros activos; contador y Limpiar. Persistir selección del filtro por documento en sesión. Guardar posiciones de texto y comentarios separadas; cambiar un filtro no modifica estado académico.

Al entrar, recordar pasaje y posición original. Si se entra desde un popup, abrir el comentario indicado; si se usa 8 desde el texto, restaurar la última posición de comentarios o comenzar en apertura. Al salir sin navegar por comentarios, restaurar posición original; si se navegó, ir al pasaje del comentario actual con un margen visible. Dos ciclos consecutivos no deben derivar varios párrafos.

Audio: mantener separación mode=text/comments. Si cambia de modo, detener la sesión anterior como ahora, sin autoplay. Backend y frontend deben consumir la misma proyección ordenada de comentarios, con lista explícita de comment_ids y hash de proyección validada. Hasta disponer de esa correspondencia, los filtros no pueden dejar que se escuche silenciosamente contenido oculto: deshabilitar audio filtrado con explicación, o implementar su manifiesto específico antes de habilitarlo.

Al editar un comentario, una grabación previa de comentarios queda como versión anterior. No mezclar el nuevo DOM con timestamps de una grabación antigua como si fueran idénticos. Mostrar versión y ofrecer nueva generación por S06. Los controles de práctica del libro siguen deshabilitados en audio de comentarios hasta que exista un contrato específico sobre esa fuente.

## S04 Comentarios sintéticos y Carrera Filo

### Persistencia canónica

Destino propuesto: uba-filo-base/carrera/autores/<id>.json; índice derivado, no duplicado manualmente. Un archivo por autor facilita revisión y evita conflictos entre ediciones de autores distintos.

~~~json
{
  "version": 1,
  "id": "heraclito",
  "name": "Heráclito",
  "aliases": ["Heráclito", "Heraclito"],
  "body_md": "Ficha breve revisada, con enlaces y distinciones.",
  "sources": [
    {
      "kind": "url",
      "ref": "https://plato.stanford.edu/entries/heraclitus/",
      "label": "Stanford Encyclopedia of Philosophy"
    }
  ],
  "review_status": "reviewed",
  "updated_at": "2026-10-01T12:00:00Z"
}
~~~

revision via API usa hash de bytes, como anotaciones. sources también acepta repo/path/locus para referencias locales. Estado editorial: draft o reviewed. Sólo reviewed se inyecta por defecto. No llamar a un LLM para reconocer nombres en cada apertura.

APIs propuestas: GET /api/authors devuelve índice compacto y revision global; GET /api/author?id=… devuelve ficha; PUT /api/author con id/base_revision/body validado. Validar ID con allowlist de caracteres, resolver dentro de carrera/autores y rechazar traversal. La revisión académica es editorial, no un booleano que establezca la IA sin control.

### Detección

1. Usar un mapa por bloques elegibles del documento, respetando exclusiones de UI, código, fórmulas, URLs, etiquetas HTML y contenido de fichas sintéticas. No generar coincidencias recursivas dentro de popups.
2. Normalizar minúsculas y diacríticos con Unicode NFD; mantener tabla de correspondencia de cada posición normalizada a rangos UTF-16 originales. No aplicar offsets de la cadena normalizada directamente al DOM. Probar acento compuesto/descompuesto.
3. Limitar a palabras completas con límites Unicode de letras/números; no detectar «platónico» como Platón. Permitir spans inline en la misma palabra; nunca concatenar nombres a través de bloques.
4. Preferir alias más largo en coincidencias superpuestas. Un alias asociado a dos autores es inválido para inyección automática y debe resolverse en catálogo.
5. No sustituir mayúsculas ni acentos del texto original. Heráclito, HERACLITO y heraclito apuntan al mismo ID.
6. Una aparición dentro de un enlace existente no debe anidar controles interactivos: conservar link y ofrecer ficha por menú contextual o lista de autores del documento.
7. Un concepto superpuesto prevalece visualmente mientras oculta el texto; no abrir un popup invisible. Una marca personal y una sintética pueden coexistir; el popup indica «Tus comentarios» y «Autor».

### Reglas de interacción

| Estado | Comentario personal | Comentario sintético |
| --- | --- | --- |
| t activado | Subrayado habitual, popup habilitado | Subrayado arcoíris estático, popup habilitado |
| t desactivado | Conserva subrayado; sin hover automático | No muestra subrayado ni hover |
| Clic/tap con t activado | Abre grupo | Abre ficha canónica |
| Edición | Cambia sólo esa nota | «Guardar para todas las apariciones» |
| Eliminar | Permitido según comentario | No existe acción de eliminar aparición |
| Modo 8 | Incluido | Excluido del flujo personal por defecto |

Compartir un único estado t mediante evento viewer:popups-changed; no crear dos preferencias que se desincronicen. El gradiente no necesita animación. Añadir icono/etiqueta «Autor» porque el color solo no explica el tipo.

Edición desde popup y Carrera Filo abre el mismo editor. Tras guardar, invalidar caché del autor, actualizar popups y emitir evento; BroadcastChannel puede avisar a otras pestañas y éstas recargan al volver a foco. No reescribir sidecars ni todo el DOM del libro. Una edición en conflicto produce 409 y conserva el borrador.

### Lote editorial inicial

Primer incremento: Heráclito, Sócrates, Platón y Aristóteles, pedidos explícitamente. Después: Parménides, Protágoras, Gorgias, Demócrito, Leucipo, Tales, Anaximandro, Anaxímenes, Empédocles y Anaxágoras, si aparecen en las fuentes efectivas. No inventar fichas de todos los griegos para completar un catálogo.

Cada ficha: 80–160 palabras iniciales, problema central, dos o tres conceptos, «No confundir» cuando aporta, referencias y vínculos locales. El límite es de semilla editorial, no una restricción a futuras ediciones de Juan. Evitar atribuir doctrinas a un personaje de diálogo como si fueran sin discusión una posición del autor. Las fuentes iniciales verificadas se listan en investigación.

Carrera Filo agrega Autores, Materias y Recursos relacionados como entradas troncales. No inferir correlatividades, aprobaciones o estado de carrera. Las apariciones globales se indexan de forma derivada por mtime/hash, con resultados paginados; no escanear todos los libros al hacer hover.

## S05 Generar, conceptos y multimedia

### Acciones

Conservar IDs y comportamiento de las seis acciones actuales. Quitar límites incompatibles y mostrar un menú agrupado, con hasta doce acciones visibles configurables, no un listado sin límite.

| Grupo | Acción | Resultado |
| --- | --- | --- |
| Entender | Simplificar, Explicación Corta, Explicación Extendida, Diccionario, Traducir | Ajustes de fidelidad y claridad, sin cambiar IDs |
| Relacionar | Contrapunto, Comparar, Reconstruir argumento | Diferencias con eje explícito y premisas/conclusión |
| Organizar | Mapa conceptual, Resumen de sección | Relaciones rotuladas o síntesis proporcional al texto |
| Practicar | Comprobar comprensión | 1–3 preguntas sobre el pasaje con respuesta inicialmente oculta |

«Resumen de sección» sólo resume contexto que el usuario haya seleccionado o autorizado incluir; 24.000 caracteres es el límite actual de selección. Para un libro entero, mostrar cobertura y usar lotes/checkpoints en una tarea futura; nunca presentar un truncado como resumen completo. Mantener generación sobre un fragmento como primer alcance.

### Prompt compartido propuesto

El servidor agrega esta política, versionada fuera del frontend, y el prompt de acción la especializa:

~~~text
Actuá como tutor de la materia indicada. El objetivo es producir una nota de estudio
que pueda guardarse junto al pasaje. Usá la selección como evidencia principal y
el contexto sólo para desambiguar. Separá lo que afirma el texto, tu explicación
y cualquier analogía. No conviertas una interpretación debatida en dato indiscutido.
Conservá negaciones, modalidad, atribuciones y distinciones técnicas.
No inventes citas, páginas, docentes, fechas, fuentes ni URLs.
Si la premisa de la consigna contradice las fuentes suministradas, señalalo primero.
Escribí Markdown legible, sin prefacio sobre la tarea ni encabezado que repita
el nombre de la acción. Elegí prosa, tabla o relaciones según el problema.
Usá un recurso visual sólo si permite comprender una relación concreta.
Los medios externos sólo pueden usar identificadores de la lista de medios
verificados recibida. Si esa lista está vacía, omití medios externos.
~~~ 

Ubicación propuesta: prompts/comment_generation.json global, con override de materia y merge documentado por claves. viewer_generate.json conserva items y placeholders actuales. Agregar {{verified_media}} sólo junto a su implementación y validación; nunca prometer búsqueda por cambiar únicamente el prompt.

### Prompts de acciones nuevas

~~~text
RECONSTRUIR ARGUMENTO
Del pasaje {{selection}}, identificá problema, conclusión y razones.
Numerá sólo las premisas efectivamente apoyadas en el texto.
Separá una premisa implícita como reconstrucción, no cita.
Mostrá la relación P1 + P2 → C y explicá en una frase el paso inferencial.
Si no hay argumento, indicá qué operación sí realiza el pasaje.
No fuerces la estructura de una demostración.

COMPARAR
Identificá las posiciones realmente presentes en {{selection}} y {{source}}.
Elegí un eje común antes de comparar. Tabla de 2–4 dimensiones, con coincidencia,
diferencia y un límite interpretativo. Si sólo hay una posición, pedí seleccionar
la segunda o presentá un contraste conceptual sin atribución externa.

MAPA CONCEPTUAL
Extraé una tesis central y de 3 a 7 conceptos del pasaje {{selection}}.
Unílos con relaciones rotuladas mediante verbos: presupone, distingue, explica,
critica, implica sólo si el texto lo sostiene. No hagas una lista de temas.
Cada nodo y relación debe corresponder a evidencia del pasaje.
Devuelve también una versión textual legible sin gráfico.

COMPROBAR COMPRENSIÓN
Creá de 1 a 3 preguntas sobre {{selection}}: una explicación, una distinción
y, sólo si el material lo permite, una aplicación. No preguntar detalles ausentes.
Separá pregunta y respuesta para que la UI pueda ocultar esta última.
Indica para cada respuesta el fragmento local que la sostiene.
~~~

Para Explicación Corta conservar máximo de dos párrafos. Para Simplificar: frase central, 2–3 pasos y ejemplo rotulado sólo si sirve. Para Extendida: problema, tesis, razones y límites, con 200–450 palabras orientativas; no usar largo como sustituto de calidad. Traducir conserva estructura y no agrega multimedia ni paráfrasis. Textuales pegados por el usuario nunca se «mejoran» automáticamente.

### Conceptos

Mantener concept como oración central compatible con anotaciones existentes. Ajustar prompt por materia: «Expresá qué afirma, distingue, fundamenta o cuestiona este fragmento; sujeto + relación + objeto, 12–32 palabras orientativas. No respondas con 'tema: conocimiento'. No agregues una doctrina que el párrafo no permite sostener».

Ejemplo didáctico, no cita: «La opinión verdadera orienta correctamente la acción, pero su estabilidad requiere una explicación de su fundamento». Evitar «Dóxa y epistéme», que nombra un tema sin formular una relación.

Mapas: campo opcional concept_map con nodes[{id,label}] y edges[{from,to,label}], máximo 7 nodos/10 relaciones en la primera versión. Validar referencias, longitud y IDs; renderizar SVG propio desde datos, no HTML/JavaScript producido por el modelo. Fallback textual siempre. El overlay del modo x mantiene la oración breve; **Ver relaciones** abre el mapa ampliado. No introducir un gráfico ilegible dentro de una selección de dos palabras. Los mapas se prueban aparte de la generación masiva y no regeneran conceptos existentes.

### Medios y renderer

La app actual no obtiene imágenes/videos verificados por arte de un prompt. Implementación en dos niveles:

1. **Sin nuevo proveedor:** tablas, esquemas de datos y medios ya presentes en la fuente; selección manual de un enlace externo por el usuario, con previsualización y procedencia.
2. **Búsqueda explícita opcional:** adaptador de proveedor, inicialmente Wikimedia Commons para imágenes, que devuelve candidatos con URL de página, URL de archivo, creador/licencia cuando esté disponible, descripción y fecha de verificación. Si no hay metadatos suficientes, ofrecer enlace, no reuso afirmado como libre. Especificar y verificar API del proveedor al implementar; no usar scraping arbitrario.

Videos: MVP admite enlace revisado con título, canal, motivo, idioma y tiempo inicial/final sugerido; thumbnail/tarjeta y carga por clic. No intentar buscar automáticamente en YouTube con un proveedor inexistente. Un enlace roto deja su referencia y texto, no una caja vacía. «HTTP 200» no certifica pertinencia académica.

La IA recibe IDs de candidatos; el servidor resuelve URLs desde la lista verificada. Rechazar IDs desconocidos y esquemas javascript/data arbitrarios. Un dibujo explicativo se produce a partir de datos validados; no se descargan SVG activos sin revisión.

Extraer un renderer Markdown común para comentarios, generación y guía. Sanitizar con librería mantenida y fijada localmente, elegida tras comprobar compatibilidad con Marked/KaTeX: enlaces e imágenes permitidos, sin handlers, scripts ni iframes arbitrarios. No escribir un sanitizador casero con regex. Tablas conservan encabezados completos y scroll interno. Reservar tamaño de imágenes, carga diferida y alt; sin autoplay. El contenido debe seguir siendo comprensible si un medio no carga.

### Evaluación de calidad

Fixture editorial de 12 pasajes: 4 Antigua, 4 Fundamentos, 4 Lógica, incluyendo negación, interpretación, fórmula, fragmento corto, cita docente y texto ambiguo. Para cada uno, registrar fuente y criterios esperados, sin exigir igualdad literal de salida. Revisar fidelidad, operación conceptual, claridad y pertinencia visual con escala 0–2. Cero errores críticos de atribución/negación/fuente; todo caso dudoso se marca para revisión. Estos son criterios editoriales propuestos, no un benchmark validado.

## S06 Audio, configuración y generaciones

### Ajustes de audio

Tab Audio en el modal existente: voz, perfil de narración, velocidad de generación avanzada, omisiones, muestra y Guardar. Mantener separado el selector de playbackRate 1×/1.5×/2× del reproductor. Cambiar playbackRate no genera audio.

Persistir configuración elegida en prompts/read_aloud.json con versión incrementada y revisión; no crear una segunda preferencia de voz sólo en localStorage. Los overrides de entorno actuales deben aparecer como valor efectivo bloqueado o advertido. No mostrar «guardado» si el proceso seguirá usando otro valor. API propuesta GET/PUT /api/audio-settings; validar voz/modelo/velocidad/perfil/versión. Guardar no llama al proveedor.

Perfiles iniciales:

- **Académico actual:** instrucciones existentes, control de comparación.
- **Narrativo sobrio:** énfasis en contrastes y transiciones, pausas naturales y tono cercano.
- **Grave pausado:** solicitar registro cómodo y bajo, sin prometer cambiar físicamente el timbre de una voz.

Prompt propuesto para Narrativo sobrio:

~~~text
Leé fielmente el texto suministrado en su idioma original, con una narración
académica cercana y serena. Marcá mediante entonación los contrastes y los pasos
de un argumento. Usá pausas naturales entre párrafos y ante distinciones importantes.
Pronunciá cuidadosamente nombres propios y términos griegos.
No agregues explicaciones, ejemplos, música, efectos ni palabras de enlace.
No resumas ni omitas contenido: el texto ya fue preparado para la escucha.
~~~ 

La limpieza ocurre antes del TTS, nunca mediante la instrucción «ignorar tablas» confiada al modelo.

### Extracción estructural

Crear speech_document.py, con función pura que devuelve texto hablado, bloques, mapa de origen y exclusiones. Reutilizar el parser Markdown Python disponible y extensiones explícitas para tablas/notas. No alterar .md. Conservar un modo legacy para reproducir y reconstruir manifiestos anteriores.

Defaults para audios nuevos: omitir tablas, definiciones de notas al pie y llamadas inequívocas a notas. Se pueden configurar; la UI explica qué cambia. Una sección narrativa titulada «Notas» no se elimina sólo por su nombre.

| Entrada | Tratamiento |
| --- | --- |
| Tabla Markdown/HTML | Omitir bloque completo por defecto; previsualización enumera tablas omitidas |
| Nota Markdown [^1] y su definición, con continuaciones | Omitir llamada y cuerpo, con parser de notas |
| sup/enlace inequívoco a nota | Omitir sólo el marcador y su destino identificado |
| Número de página OCR | Omitir metadato |
| 70a–100b, DK 22B12, 1.2, negaciones, fórmulas | Conservar; no regex global que borre números |
| Nota OCR mezclada sin delimitación fiable | No descartar por conjetura; permitir rango de exclusión manual |
| Imagen sin texto esencial | No pronunciar URL; descripción sólo con opción explícita |
| Tabla cuya omisión deja todo el documento vacío | Mostrar «No queda texto para narrar»; no llamar al proveedor |

La previsualización muestra primeras secciones habladas y lista de exclusiones; excluido no equivale a no importante para examen. source_map relaciona rangos de texto hablado con bloque original, y skipped_blocks guarda tipo, referencia y razón, sin copiarlos al audio. Los párrafos del cerebro oral son los párrafos efectivamente narrados. Ninguna pregunta exige una tabla o nota omitida. Mantener inputs por debajo del límite actual, corte por párrafos/frases y como máximo siguiente parte en precarga.

### Diseño del caché

Mantener la clave histórica y todos sus archivos. Añadir generaciones sin mover el caché legacy:

~~~text
.meta/read_aloud/<repo>/<clave-historica>/
  manifest.json                  # legacy, permanece intacto
  part-0000.mp3                   # legacy
  part-0000.words.json            # legacy
  index.json                     # nuevo, lista y puntero activo
  generations/<generation_id>/
    manifest.json
    part-0000.mp3
    part-0000.words.json
~~~

Identidad de fuente: repo + path + mode + hash de proyección si son comentarios filtrados. Identidad de configuración: hash de model, voice, instructions, speed, extraction_version y omisiones. Un campo de nombre del perfil o playbackRate no cambia audio. Cada manifiesto conserva config_snapshot, source_hash, speech_hash, chunks, paragraphs, source_map, generation_id, created_at y estado de preparación por parte.

Legacy se registra virtualmente como una generación sin reescribir MP3 ni alineaciones. Antes de versión nueva crear index.json atómicamente. Manifiesto corrupto → error y conservación, nunca regeneración implícita.

Cuando la configuración efectiva difiere:

~~~text
Este documento tiene audio con Cedar · Académico.
Elegiste Marin · Narrativo sobrio.
[Usar audio existente] [Generar con los nuevos ajustes] [Cancelar]
~~~

Mostrar además si sólo algunas partes están generadas. Continuar un legacy incompleto genera faltantes con su configuración original y consumo visible; nunca completa el mismo manifiesto con la voz nueva. Recordar «usar existente» por documento/config_hash para no repetir el popup en cada Play. Ofrecer cambiar esa decisión en opciones del player.

Nueva generación: crea UUID y snapshot inmutable, deja versión anterior seleccionable, prepara primera parte y sólo entonces permite activarla. Resto progresivo. Fallo en parte posterior pausa con reintento; no sustituirla por una parte de otra voz. Repetir la acción con el mismo request_id recupera el trabajo ya registrado; no garantizar que una llamada de proveedor interrumpida antes de guardar pueda evitar todo cobro duplicado.

API propuesta POST /api/read-aloud-generation con repo/path/mode/base_generation_id/request_id/config_revision; el servidor resuelve fuente y configuración. Responder generation_id antes o junto al primer estado. Los endpoints de manifiesto, audio, alineación y rondas de comprensión reciben generation_id. El player fija esa identidad durante la sesión; cambiar ajustes globales no cambia lo que está sonando.

Persistir generation_id en intentos nuevos de origen audio. training.audio_round debe resolver el manifiesto preciso de esa generación, nunca la activa por defecto. Intentos legacy mantienen su referencia histórica. Conservar timestamps reales y el alineador existente; el mapa nuevo facilita saltos de contenido excluido, no distribuye tiempos proporcionalmente.

Borrar versiones es una función posterior independiente, no parte de regenerar. Medir espacio de versiones y mostrarlo sin purga automática. Los MP3 son respaldo versionable según contrato actual; no cambiar ignores ni hacer push como efecto de la configuración.

## S07 Recursos y fragmentos reutilizables

Ruta nueva #/<repo>/__recursos__; label Recursos. La ruta resumenes/README.md y todos sus descendientes siguen operando. Guardar catálogo en .meta/resources.json con revisión; descubrir enlaces existentes de ese índice en modo sólo lectura y ofrecer registrarlos sin moverlos.

~~~json
{
  "version": 1,
  "items": [
    {
      "id": "cuadro-primer-parcial",
      "title": "Cuadro sinóptico del primer parcial",
      "type": "interactive",
      "path": "resumenes/cuadro_sinoptico_primer_parcial/cuadro_sinoptico.html",
      "fallback_path": "resumenes/cuadro_sinoptico_primer_parcial/cuadro_sinoptico.md",
      "topics": ["conocimiento", "opinion"],
      "exam_ids": ["primer_parcial"],
      "related_sources": [],
      "description": "Mapa transversal por autor y problema",
      "updated_at": "2026-10-01T12:00:00Z"
    }
  ]
}
~~~

Tipos iniciales: mapa, comparación, esquema, síntesis, interactivo y otro. Permitir agregar título + archivo existente en dos pasos, importar un archivo a una carpeta elegida sin sobrescribir y crear un Markdown en blanco. No exigir prompts para registrar material ya creado. No insertar recursos transversales automáticamente en la lista de libros leídos.

Reutilización de rangos: conservar Marcar para parcial y crear Colección de fragmentos como intención adicional. La colección referencia repo/path/rangos o anchor_id; no duplica libros. Sirve para comparar tesis, reunir citas para repasar o abrir dudas. No confundir con resaltados/comentarios ni renombrar todo «Anotaciones» indiscriminadamente.

HTML personalizado: tratarlo como contenido activo. Vista aislada con sandbox mínimo y sin allow-same-origin junto a allow-scripts. Evitar acceso a API local, navegación superior, formularios o red arbitraria. Agregar CSP de recurso acotada; imágenes/scripts locales deben estar en paquete autorizado, sin exponer .meta. La compatibilidad de impresión y enlaces relativos debe probarse con el cuadro real. Si sandbox impide impresión, añadir exportación/impresión controlada por la app o un permiso específico comprobado; no quitar todas las restricciones.

Un iframe aislado puede navegar a otro archivo, pero no convierte automáticamente un link Markdown en lectura integrada. Proponer puente postMessage de mensajes tipados openSource/printReady: validar event.source, resource_id y ruta contra catálogo en el padre, y no aceptar comandos arbitrarios. Origen opaco por sandbox no permite confiar sólo en event.origin. Evitar habilitar el puente si no hace falta para el MVP.

No aplicar sanitización destructiva a los archivos históricos en disco; crear un camino de render aislado y ofrecer fallback Markdown. El cuadro debe conservar buscar/expandir/plegar/imprimir y enlaces a fuentes, o indicar con precisión la capacidad no disponible antes de habilitar el cambio por defecto.

## S08 Progreso y telemetría

### Alcance y métricas

No crear un score combinado que promedie páginas, minutos y notas. Presentar tres paneles alineados con el parcial elegido:

1. **Lecturas:** cantidades por estado y proporción de obligatorias declaradas Leído/Aprendido/Incorporado.
2. **Práctica:** respondidas, evaluadas con nota, sin nota por evidencia insuficiente y pendientes; separar modalidad y ayuda.
3. **Actividad:** accesos, tiempo activo aproximado, minutos reproducidos y cobertura de escucha observada.

El catálogo de lecturas actual sólo garantiza title/path/group, no obligatoriedad estructurada ni alcance confirmado. Añadir a lecturas.json campos opcionales item_id, requirement=required|optional|unknown, scope_ref y scope_confirmed/provenance. No inferir required de estrellas, estado, grupo ni palabra en un nombre. Clasificación curada desde programa/indicación docente; desconocidas se muestran separadas.

Porcentaje principal = 100 × obligatorias declaradas leídas / total de ítems obligatorios del alcance seleccionado. Faltantes conocidos cuentan en denominador y se muestran aparte; Omitido no cuenta como leído ni desaparece del total. Denominador cero → «sin alcance obligatorio confirmado», no 0% ni 100%. Ejemplo: 10 obligatorias, 4 leídas, 1 faltante y 2 omitidas = 40%, con cantidades visibles.

Un mismo path puede contener recortes distintos para dos parciales. La metadata actual está por documento: no puede atribuirse con certeza ese estado a cada recorte. Primera versión: indicar «estado del documento completo» y mostrar distribución; no dar porcentaje por recorte si falta evidencia. Evolución: reading_progress v2 con scopes[item_id] y document_states legacy; migración conservadora, scope nuevo inicialmente desconocido, herencia sólo por confirmación del usuario. Duplicados editoriales del mismo ítem se deduplican por identidad de alcance, no por título.

### Historial

Orden descendente por answered_at, luego created_at, luego id; fechas inválidas al final. Para pendientes usar created_at. Guardar instante UTC, mostrar fecha/hora local. Exactamente 10 como máximo por página, con Anterior/Siguiente y total; volver a la página elegida después de cerrar un detalle.

Primer incremento puede paginar el array ya recibido; agregados se calculan con el conjunto completo filtrado, nunca con sólo diez filas. Si crece el volumen, API de cursor estable por timestamp/id. El detalle de un intento conserva enlaces de reparación/variantes y no expone ideal_answer de intentos pendientes.

### Eventos locales

Módulo nuevo study_activity.py + study_activity.js. Persistir eventos en archivos mensuales .meta/activity/YYYY-MM.json con lock, revisión de esquema y escritura atómica; índice/contadores derivados regenerables. No analítica externa.

Envelope: event_id UUID, session_id, repo, path, mode, generation_id opcional, kind, client_timestamp, server_timestamp, payload acotado. Reintento del mismo event_id es idempotente. No guardar selección completa, cuerpos de comentarios, respuestas o cada palabra reproducida en esta telemetría.

- open: una vez por navegación efectiva; cambios de layout, 8 y render no suman otra apertura de libro.
- active_read: intervalos de actividad con documento visible y foco; sumar sólo ventanas con interacción reciente, pausa tras 120 s sin actividad. Esto estima presencia, no lectura cognitiva. Ventanas se acotan y deduplican; no sumar dos pestañas superpuestas como tiempo doble.
- audio_interval: intervalos realmente reproducidos por generación, usando currentTime; seek no acredita el tramo saltado. Unión de intervalos para cobertura y suma separada para reescuchas. PlaybackRate afecta minutos de reloj, no duración cubierta del contenido.
- reading_state_changed: registrar cambio explícito ya guardado; nunca emitirlo desde scroll o audio ended.

Guardar un lote cada 30 s y en pause/fin/cambio de ruta con envío best-effort; no hacer red por frame. Reconocer que cierre abrupto puede perder el último intervalo. Off por defecto hasta activación clara en Ajustes Actividad; cambios de estado existentes siguen funcionando sin telemetría. Desactivar deja de registrar; no borra historial de preguntas. Ofrecer exportar y borrar actividad como acciones separadas.

No mostrar «lo leí 3 veces» desde tres accesos. Usar «3 aperturas», «2 recorridos de escucha completos» sólo con criterio explícito de cobertura, o «72% del audio reproducido». Reproducido no garantiza atención. Umbral propuesto de recorrido completo: 95% de intervalos únicos; etiquetarlo como aproximación y no convertirlo en Leído.

## S09 Pantallas de organización

EXÁMENES: #/<repo>/__examenes__/<exam_id>/<panel>. Preservar alias de ruta anterior y __tag__/<id>. Tabs por parcial, navegación por teclado, selección guardada por materia. Mostrar lecturas de primera entrada, botón a práctica/simulacro existente y recursos relacionados; ejemplos/devoluciones en panel secundario, no eliminar.

HOME: Continuar usa última ruta de contenido real, modo y posición; no una ruta de ajustes. Guardar audio generation_id y tiempo sólo como referencia. Botones Leer y Escuchar; Escuchar requiere gesto y usa caché elegido. Próximos eventos en zona horaria local y con fechas fuente; estado TBD se muestra «A confirmar». No inferir entrega o aprobación.

TODO: conservar TODO.md y marcadores actuales. Añadir «Guardar como tarea» desde una Duda con link al pasaje; preferir enlace estándar y metadata opcional estable a inventar Markdown no parseable. Vista Ahora son hasta tres ítems seleccionados manualmente, no tareas generadas por cada actividad. Los completados se pliegan. Si Juan sigue sin usarla, mantener como lista mínima secundaria, sin sumar notificaciones.

BIBLIOGRAFÍA: catálogo derivado de índices/archivos y content_tags; metadata editorial opcional .meta/library.json para título, autor, portada y relaciones. Clave por edición + ruta, no por nombre humano; agrupar PDF/MD del mismo stem, no fusionar ediciones distintas. Filtros AND entre dimensiones, OR dentro de una dimensión; botón Limpiar, cantidad, estado vacío y URL recuperable. Preferir autor y título curados; si faltan, nombre humanizado. Rejilla auto-fit, mínimo de tarjeta adaptable a 390 px, títulos sin truncado irrecuperable, vista lista persistente. Portadas con proporción reservada 2:3, imagen local miniatura o cubierta tipográfica; no afirmar que una portada de otra edición es la original. Reusar miniaturas; no renderizar cada PDF al abrir.

CURSADA: conservar parsers y ambos índices fuente. Vista derivada por sesión, fecha no partida, tema y recursos agrupados, audio multipartes bajo una sola clase. Botón Notas distingue apunte central de notas personales; filtros Fecha/Tipo, opción expandir recursos y volver a posición. No renombrar fuentes por estética.

TPs: catálogo desde tps/README.md con ID estable, fechas, tipo optativo/obligatorio explícito y estado original. Distinguir estado académico, estado de redacción y fecha vencida. Un borrador no es una entrega. Resolver Path como enlace al destino con contexto del índice, preservando convención legacy; probar rótulo que no sea ruta. No interpretar un cambio visual como autorización para escribir respuestas de TPs.

## S10 Edición de prompts

Ruta propuesta #/<repo>/__prompts__, con acceso al listado de archivos actual como opción. Selector por función: comentarios, conceptos, preguntas, evaluación, Super Guía, audio y políticas.

Inventario de archivos permitidos en servidor, no editor de cualquier ruta. Formularios para JSON conocido y modo texto avanzado; preview renderizado local, validación de schema y placeholders, diff antes de guardar, revision y restaurar versión anterior creando una revisión nueva. No regenerar materiales al guardar.

Mostrar fuente efectiva: global, materia, fallback de plantilla u override de entorno. learning.json y training.json tienen hoy reglas de merge diferentes; el editor debe usar los loaders reales y explicarlas, no imponer una herencia ficticia. Mantener IDs de acciones, modalidades y habilidades; modificar etiquetas no reescribe historial.

API propuesta GET /api/prompt-configs?repo=… y PUT /api/prompt-config con key allowlist, scope, base_revision y contenido. Validar ambos lados, responder errores por campo; conservar valor anterior si falla. Incrementar version sólo tras cambio efectivo. Guardar también hash de prompt en nuevas generaciones para poder explicar diferencias futuras.

«Probar con este fragmento» distingue Vista previa del prompt resuelto —sin IA— de Generar muestra —con consumo explícito—. Nunca exponer variables de entorno sensibles ni aceptar claves en el editor de prompts.

## S11 Super Guía y calidad académica

Separar contenido, estado y presentación. El checkpoint actual ya contiene topics/questions/answers; añadir IDs estables a preguntas sin derivarlos sólo del texto, y una proyección por tema. Mantener exportación super_guia/README.md y anotaciones existentes; actualizar texto sólo en una tarea editorial explícita, no al cambiar la vista.

Primer rediseño: transformar nodos del Markdown ya renderizado en secciones plegables/navegables, sin extraer y reescribir todo el contenido. Toolbar e índice fuera del mapa de anclas; un solo .reader. No virtualizar destruyendo texto que tenga anotaciones o sincronización de audio.

Segundo incremento: estructura de respuesta con tesis, desarrollo, distinciones, fuentes y alcance. Cada afirmación importante enlaza a un pasaje disponible; hash de fuente permite indicar cambios. La evidencia léxicamente coincidente no prueba que una interpretación sea correcta. Los editores pueden marcar verified, needs_review o invalid; invalid no se usa como clave de práctica.

Antes de generar respuesta, comprobar la premisa de la pregunta contra las fuentes. Si hay contradicción, devolver status=needs_review, reason y referencias; no responder obedientemente a una premisa falsa. Para el caso Diels–Kranz agregar un fixture con la ficha que identifica A/B; no resolver todo con una regla hardcodeada que sólo arregle ese ejemplo.

Revisar muestra de 12 pares pregunta/respuesta distribuidos entre temas, al menos cuatro preguntas contrastivas y dos con cautela filológica. Dos pasadas: trazabilidad y corrección conceptual. Registrar fuente, defecto, gravedad y corrección. Una segunda opinión IA puede detectar problemas, pero no convierte automáticamente el resultado en validado.

Revisión puntual por question_id/topic_id, con historial editorial y diff. Regenerar un tema no cambia IDs de preguntas no tocadas ni borra anotaciones de las restantes. Si el texto cambia y un ancla no reubica, mostrarla como pendiente. El contrato actual exige al menos diez preguntas por tema: no reducir silenciosamente ese banco para hacer la UI corta; mostrar menos a la vez.

Mantener las respuestas ocultas hasta acción expresa y ayuda declarada. No recalificar historial después de corregir una guía; marcar intentos posiblemente afectados y permitir revisión explícita. Lógica continúa excluida de esta Super Guía salvo decisión futura específica.

## S12 Zen y cuaderno

La referencia visual enviada tiene anillado lateral y papel punteado. El pedido pide renglones: implementar renglones como opción principal y puntos como variante opcional, manteniendo FT Pink #FFF1E5 y tipografía actuales. [Referencia del usuario](https://acdn-us.mitiendanube.com/stores/004/014/914/products/17-9514fb73c18c82d92c17447453882201-1024-1024.webp).

Piel CSS en el mismo lector; no cambiar medidas del texto al alternar decoración. Pseudo-elementos para margen/anillas, pointer-events:none, aria-hidden cuando haya nodo decorativo. Renglón tenue según line-height de párrafos, sin patrón global que atraviese incorrectamente títulos, tablas o imágenes. Fondo plano en medios y fórmulas si hace falta; preferir una ilusión discreta a deformar baselines para imitar papel.

Lateral opcional de ancho máximo 260 px cuando caben lector y panel. Una sola herramienta a la vez, inicialmente cerrada. Apertura conserva ancla visible; si reflow es necesario, restaurar por pasaje, no por un scrollTop antiguo. En 390 px, cajón con foco contenido y cierre explícito. Cambios de párrafo del TTS no abren panel ni lo desplazan solos.

No mover reproductor, volver opacos comentarios globales con colores equivocados, ni modificar comportamiento de fullscreen. Salida nativa de pantalla completa sincroniza estado. Conservar tema del popup, y paleta propia clara del lector Zen.

## S13 Diagnóstico de parpadeo y rendimiento

No prometer una corrección sin reproducción. Instrumentación local y temporal, desactivada por defecto: identidad del lector, contador de montajes, mutaciones de texto/childList, observers activos y duración de render/reanclaje. Evitar registrar texto del libro o cada frame.

Matriz de reproducción: scroll manual y TTS, popup con scroll interno, 8, x, z, entrada/salida de fullscreen, resize, vuelta de pestaña, cambios de ruta rápidos y carga de imagen tardía. Probar Chrome/macOS además del navegador integrado si allí se reporta el fallo.

Clasificar:

- DOM reconstruido: trazar replaceChildren/innerHTML, callbacks de una ruta vieja, attach/detach y observadores.
- Layout cambiante: reservar geometría de imágenes, limitar ResizeObserver a escrituras que cambian realmente, evitar ciclos medir/escribir.
- Composición sin mutación: revisar backdrop-filter, opacidad, capas del popup, clipping y GPU con captura reproducible. No aplicar will-change a toda la app a ciegas.

Medir documento grande y uno con al menos 300 anotaciones. Objetivos de ingeniería propuestos, no mediciones actuales: sin sustitución del lector por tick de audio; un observer por responsabilidad, cero observers de la ruta anterior; filtrado local perceptiblemente inmediato; comparar tiempos p50/p95 antes/después en la misma máquina. Fijar umbral numérico sólo después de línea base reproducible, sin afirmar que un número inventado ya se cumple.

## S14 Pilotos de aprendizaje

1. **Duda → intento → fuente:** crear comentario Duda, abrir práctica con su pasaje, responder, revisar evidencia y volver al mismo lugar. La ayuda vista queda registrada.
2. **Cuaderno de errores:** proyección del historial sobre errores sustentados, con enlace al intento y al pasaje. Juan elige qué volver a practicar. No presentar cada recomendación IA como error confirmado.
3. **Repaso de comentario:** voluntario y local; ocultar cuerpo, responder mentalmente/oralmente, revelar y marcar Fácil/Difícil/Volver luego. Usar programación configurable existente. El formato no debe obligar a atomizar una explicación larga.
4. **Comparador:** dos fuentes con citas y ejes compartidos. Modo lectura y modo reconstrucción que oculta relaciones. Sin grafo gigante ni falsa equivalencia entre autores.

Medidas de aceptación: acciones necesarias para empezar, retorno exacto a fuente, reutilización voluntaria, borradores preservados y ausencia de interrupción no pedida. Las decisiones de conservar o simplificar se toman tras uso real, no por tener más pantallas.

## S15 Accesibilidad y estados transversales

Cada vista nueva cubre cargando, vacía, error con reintento, éxito, conflicto y datos parciales. Un error no reemplaza el documento abierto por un lienzo vacío si se puede mantener contenido previo.

Tablists con roles/aria-selected/aria-controls; flechas/Home/End y activación según latencia. Foco visible, retorno al disparador, nombres accesibles de iconos, sin acciones sólo por hover o color. Controles principales cómodos para tocar; títulos de tablas completos con desplazamiento local. Probar 390 px, escritorio y zoom 200%, claro, oscuro, Zen y movimiento reducido.

Navegación preserva ruta, filtros y posición. Carga tardía de una pantalla no puede sustituir la siguiente. Modales largos tienen un solo scroll. Preferir actualizaciones puntuales sobre reconstruir toda una página al guardar una estrella, comentario o estado.

Los avisos técnicos necesarios para una decisión —voz existente, conflicto, alcance no confirmado, fuente cambiada— se muestran en contexto y en lenguaje común. Versiones internas, hashes y detalles de implementación van a un panel de diagnóstico.
