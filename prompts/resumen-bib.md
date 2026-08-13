# Prompt — resumen de bibliografía (tutor de clase)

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

Eje: tesis + recorrido dialéctico. Obligatorio: objetivo, frase-síntesis,
prioridad, recorrido por partes con al menos una tabla conceptual, conceptos
en 4 niveles, no confundir, esquemas argumentales (accesorio) como
premisas→conclusión en prosa/listas (sin arrays KaTeX válido/inválido estilo
Gamut), puente, autotest, una página para el examen. Loci en el mismo resumen.
No inventes fuera de la fuente.
```
