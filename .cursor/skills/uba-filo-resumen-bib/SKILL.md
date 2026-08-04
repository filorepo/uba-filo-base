---
name: uba-filo-resumen-bib
description: >-
  Genera resúmenes-tutor de bibliografía FI UBA (Gamut, fichas, papers) en
  resumenes/<libro_snake>/ del repo de la materia. Usar cuando el usuario pida
  resumir un capítulo/lectura, generar resumen-bib, o aplicar el contrato de
  resúmenes de uba-filo-base. Estilo tutor (4 niveles, formas/estructuras,
  trampas de parcial), no abstract seco.
---

# Resumen bibliográfico (FI UBA) — modo tutor

## Source of truth

1. Contrato: [`docs/agent-contratos/resumenes-bib.md`](../../../docs/agent-contratos/resumenes-bib.md)
2. Plantilla: [`templates/TEMPLATE_RESUMEN_BIB.md`](../../../templates/TEMPLATE_RESUMEN_BIB.md)
3. KaTeX: [`reference-katex.md`](reference-katex.md)
4. `AGENTS.md` del repo de la materia

## Pasos

1. Confirmar materia + PDF; leer el tramo (no de memoria / no copiar otro LLM sin contrastar).
2. Carpeta = stem del archivo fuente en snake_case.
3. Escribir `resumenes/<libro_snake>/<slug>_capNN.md` con la plantilla **modo tutor**.
4. Crear/actualizar `resumenes/<libro_snake>/anclas.md` y linkear cada `§X.Y` / cap. a `pdf#page=N`.
5. Si el texto introduce esquemas: sección **Formas y estructuras** (válido + inválido emparentados).
6. Conceptos centrales en **4 niveles**.
7. Checklist del contrato.

## Reglas que no negociar

- Ruta: `resumenes/<libro_snake>/<archivo>.md`
- Tutor ≠ resumidor
- Formas/estructuras cuando el texto las tenga
- `§` / caps. → etiqueta `· PDF N` + `#page=` + `anclas.md` (Cursor ignora `#page=` en su visor PDF)
- Sin H1; solo KaTeX (`array`+`\\`+`\hline`); preview math con `⌘⇧V`

## Runtime notes (Cursor)

- Si falta `uba-filo-base` en el workspace: `Documents/education/uba-filo-base/`
- Click en link a PDF: el visor interno **no** salta de página; usá el nº `PDF N` del texto del link, o abrí en Chrome (`open -a "Google Chrome" "file://…#page=N"`).
