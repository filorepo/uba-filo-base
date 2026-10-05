# Prompt — resumen de bibliografía (tutor de clase)

Todo `.md` nuevo producido con estos prompts debe tener encabezados ATX visibles (`#` a `####`) que pueblen el índice Zen. Conservá la jerarquía específica de cada perfil y agregá divisiones descriptivas para las partes reales del texto. Antes de guardar, aplicá el [contrato de encabezados](../docs/agent-contratos/markdown-indice-zen.md).

Usar contrato + plantilla en `uba-filo-base`. Elegir **perfil** según la materia.

**No** YAML. **No** `anclas.md`. Cabecera = `##` + Fuente / Cursada / Siguiente. Tono académico y de clase; tablas para conceptualizar. Imágenes de internet (Commons o `assets/` con fuente) si enseñan una distinción. Sin secciones sobre cómo se generó el texto.

## Perfil lógica (12005)

Plantilla: `templates/TEMPLATE_RESUMEN_BIB.md` · perfil `logica`

```
Resumí <obra> <capítulo> como tutor universitario de Lógica (no abstract seco),
siguiendo el contrato resúmenes-bib. Fuente: <ruta PDF>.
Guardá en resumenes/<libro_snake>/<slug>_capNN.md.
Sin YAML. Sin anclas.md. Loci § en el mismo resumen (PDF N en el texto del link).

Obligatorio: objetivo del capítulo, frase-síntesis, recorrido por partes
con al menos una tabla conceptual, formas/estructuras CENTRAL con esquemas
KaTeX si el texto las introduce (válido + inválido emparentados), conceptos
en 4 niveles (intuición / definición / ejemplos-contraejemplos / examen),
no confundir, puente a lo que sigue, autotest, una página para el examen.
Hipervincular cada §X.Y / cap. N al PDF con #page=N. No inventes fuera del PDF.
```

## Perfil filosofía (12012, 12001, …)

Plantilla: `templates/TEMPLATE_RESUMEN_BIB_FILO.md` · perfil `filosofia`

```
Resumí <obra> <capítulo/diálogo> como tutor universitario de filosofía
(académico y de clase; no abstract seco), siguiendo el contrato resúmenes-bib.
Fuente: <ruta PDF/EPUB>. Guardá en resumenes/<libro_snake>/<slug>.md.
Sin YAML. Sin anclas.md. Usá TEMPLATE_RESUMEN_BIB_FILO — NO el molde de Lógica.

Eje: prosa continua por secciones del PDF (modelo Bravo 2004 editado).
Obligatorio: objetivo, frase-síntesis de 1–2 párrafos, prioridad, cuerpo
sección por sección, autotest, una página para el examen. Griego +
transliteración + glosa cuando el texto lo pide. No uses 4 niveles / No
confundir como eje. Loci en el mismo resumen. No inventes fuera de la fuente.
```
