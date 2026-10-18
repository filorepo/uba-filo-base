# Notas al pie en Markdown y exclusión de audio

## Regla obligatoria para toda generación de Markdown

Al generar o regenerar un Markdown que contenga notas al pie, conservar íntegro su contenido y delimitar cada nota con comentarios HTML explícitos. Aplicar también al revisar la salida de `sk ocr`: no sustituye la conversión obligatoria ni el cotejo con el PDF. No modificar masivamente documentos existentes.

```markdown
Texto principal con su llamada<sup>1</sup>.

<!-- FOOTNOTE START id="p1-n1" -->
<sup>1</sup> Texto de la nota.

Segundo párrafo de la misma nota.
<!-- FOOTNOTE END id="p1-n1" -->

Texto principal que continúa.
```

## Identidad, límites y continuaciones

- Usar un identificador único por fragmento dentro del documento: `p1-n1`, `p2-n1-cont1`, etc. Inicio y fin deben tener exactamente el mismo identificador y estar en líneas propias. No anidar ni superponer bloques.
- Encerrar todos los párrafos, citas, listas e imágenes pertenecientes a la nota, hasta su final cotejado con la fuente. Un salto de párrafo no indica su final.
- Mantener fuera las marcas de página OCR y el texto principal. Si una nota atraviesa páginas, cerrar el fragmento antes de la marca de página y abrir otro en su ubicación real en la página siguiente. Identificar la continuación en el ID sin inventar texto ni llamadas en la fuente.
- No marcar números de línea, potencias, referencias académicas ni párrafos del cuerpo como notas. Cuando el límite sea dudoso, cotejar el PDF; si no se puede resolver, registrar el pendiente sin declarar verificada esa delimitación.
- Conservar la numeración original y representar obligatoriamente las llamadas a notas con `<sup>…</sup>`, también dentro de una oración. Convertir llamadas Unicode (`¹`) o Markdown (`[^1]`) sin confundirlas con potencias, números de línea ni referencias académicas. Las marcas de delimitación son metadatos invisibles, no contenido editorial añadido.

## Audio y verificación

`viewer/speech_document.py` excluye el contenido entre marcas emparejadas cuando está activa la omisión de notas (predeterminada), antes de renderizar Markdown. La lectura visual conserva las notas. Los comentarios por sí solos no excluyen texto: deben respetar esta sintaxis exacta. Una marca incompleta no debe consumir el resto del documento.

Cotejar que cada inicio tenga su fin, que ningún bloque contenga prosa principal ni marcas de página y que las continuaciones estén completas. Verificar el texto preparado para audio sin síntesis paga. No borrar ni regenerar narraciones existentes incidentalmente.

## Superíndices en el audio

Las narraciones nuevas excluyen todas las etiquetas HTML `<sup>` y su contenido, incluso dentro de una oración y aunque no enlacen una nota. Esta regla se aplica también si se permite leer el cuerpo de las notas. Se conserva el texto principal, la puntuación y la fuente visual; no se modifican audios guardados.

## Integración con sk

`sk ocr` usa Marker en un proceso externo; el adaptador `sk.marker_footnotes` conserva los límites de sus bloques `Footnote` al renderizar Markdown. No deduce límites por puntuación ni garantiza que el motor detecte todas las notas: el cotejo y la corrección de llamadas/continuaciones son obligatorios antes de declarar verificada la fuente. Las notas omitidas o mal clasificadas por el motor requieren revisión del PDF.

`sk summary` y `sk transcribe` añaden el contrato empaquetado `src/sk/prompts/markdown_rules.md` a las instrucciones de generación, incluso con prompts personalizados. `sk say` elimina bloques explícitos y etiquetas `<sup>` antes de preparar el guion. La regla también aplica a Markdown escrito directamente por agentes, fuera de sk.

## Precedencia de marcas explícitas

Cuando un documento ya contiene bloques de notas delimitados, el audio y el resaltado deben usar esos límites y desactivar la detección legacy por prefijos numéricos. Así, un número marginal elevado al inicio de un párrafo del cuerpo no convierte ese párrafo en nota. Antes de marcar un documento como verificado, completar las delimitaciones faltantes y reunir los párrafos de una misma nota dentro de cada página.
