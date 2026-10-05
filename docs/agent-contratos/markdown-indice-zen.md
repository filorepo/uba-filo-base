# Encabezados de Markdown para el índice de Zen

Esta regla se aplica a **todo archivo `.md` nuevo generado o regenerado**, cualquiera sea su origen: OCR, transcripción, apunte, resumen, examen, guía, resolución, ficha, notas, índice o documento administrativo. No exige modificar archivos ya existentes.

El índice de Zen lee los encabezados HTML `h1` a `h4` que produce el Markdown. Por eso, el archivo final debe incluir encabezados Markdown ATX reales, al comienzo de línea y fuera de bloques de código o citas:

```md
# Título del documento

## Primera sección

Contenido…

## Segunda sección

Contenido…

### Subsección, si corresponde
```

- Incluir al menos un encabezado visible y descriptivo. En documentos con varias partes, usar `##` para las divisiones principales y `###`/`####` para subdivisiones reales. Si la plantilla vigente empieza con `##` en lugar de `#`, respetarla: también puebla el índice.
- Los títulos deben permitir encontrar el contenido: nombres de temas, clases, consignas, capítulos o pasos. Evitar encabezados de relleno y repetir «Contenido» para secciones distintas.
- Mantener una jerarquía coherente. No usar negritas, texto en mayúsculas, encabezados de tabla, numeración suelta ni títulos dentro de un bloque de código como sustitutos de `#` a `####`.
- En OCR o transcripciones fieles, conservar el texto fuente. Se pueden añadir encabezados editoriales descriptivos para separar tramos sin atribuirlos al original. Si hay un único fragmento breve, basta un título real; no inventar divisiones vacías.
- Antes de entregar o guardar, comprobar en el Markdown final que los encabezados se renderizan como tales y que el índice Zen no quedará vacío. Las instrucciones del prompt también deben referirse al **archivo producido**, no solo tener encabezados en el prompt mismo.
