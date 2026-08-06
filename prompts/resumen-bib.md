# Prompt — resumen de bibliografía (modo tutor)

Usar contrato + plantilla en `uba-filo-base`. Elegir **perfil** según la materia.

## Perfil lógica (12005)

Plantilla: `templates/TEMPLATE_RESUMEN_BIB.md` · `perfil: logica`

```
Resumí <obra> <capítulo> como tutor universitario (perfil lógica; no abstract seco),
siguiendo el contrato resúmenes-bib. Fuente: <ruta PDF>.
Guardá en resumenes/<libro_snake>/<slug>_capNN.md.
Frontmatter: perfil: logica.

Obligatorio: objetivo del capítulo, frase-síntesis, recorrido por partes,
formas/estructuras CENTRAL con esquemas KaTeX si el texto las introduce
(válido + inválido emparentados), conceptos en 4 niveles
(intuición / definición / ejemplos-contraejemplos / examen),
no confundir, puente a lo que sigue, autotest, una página para el examen.
Hipervincular cada §X.Y / cap. N al PDF con #page=N; crear/actualizar
resumenes/<libro>/anclas.md. No inventes fuera del PDF.
```

## Perfil filosofía (12012, 12001, …)

Plantilla: `templates/TEMPLATE_RESUMEN_BIB_FILO.md` · `perfil: filosofia`

```
Resumí <obra> <capítulo/diálogo> como tutor universitario (perfil filosofía; no abstract seco),
siguiendo el contrato resúmenes-bib. Fuente: <ruta PDF/EPUB>.
Guardá en resumenes/<libro_snake>/<slug>.md.
Frontmatter: perfil: filosofia.
Usá TEMPLATE_RESUMEN_BIB_FILO — NO el molde de Lógica.

Eje: tesis + recorrido dialéctico. Obligatorio: objetivo, frase-síntesis,
prioridad, recorrido por partes, conceptos en 4 niveles, no confundir,
esquemas argumentales (accesorio) como premisas→conclusión en prosa/listas
(sin arrays KaTeX válido/inválido estilo Gamut), puente, autotest,
una página para el examen. Anclas/loci cuando aplique. No inventes fuera de la fuente.
```
