---
name: uba-filo-resumen-bib
description: >-
  Genera resúmenes de bibliografía FI UBA (Gamut, fichas, papers) en
  resumenes/<libro_snake>/ del repo de la materia. Usar cuando el usuario pida
  resumir un capítulo/lectura, generar resumen-bib, o aplicar el contrato de
  resúmenes de uba-filo-base.
---

# Resumen bibliográfico (FI UBA)

## Source of truth (leer primero)

1. Contrato: [`docs/agent-contratos/resumenes-bib.md`](../../../docs/agent-contratos/resumenes-bib.md)
2. Plantilla: [`templates/TEMPLATE_RESUMEN_BIB.md`](../../../templates/TEMPLATE_RESUMEN_BIB.md)
3. Detalle KaTeX/esquemas: [`reference-katex.md`](reference-katex.md)
4. `AGENTS.md` del repo de la materia (overrides locales)

## Pasos

1. Confirmar materia y ruta del PDF en ese repo.
2. Extraer/leer el tramo pedido (no de memoria).
3. Derivar carpeta: nombre de archivo de la fuente → snake_case minúsculas sin extensión.
4. Escribir `resumenes/<libro_snake>/<slug>_capNN.md` con la plantilla.
5. Pasar checklist del contrato (ruta, prioridad aprobar, hipermedia, KaTeX, sin H1).

## Reglas que no negociar

- **Ruta:** `resumenes/<nombre_archivo_libro>/<archivo>.md` (nunca `resumenes/bibliografia/` plano).
- **Sin `#` H1** (`##` título, `###` secciones).
- **Hipermedia:** links a PDF fuente, README/programa/guía, próximo paso.
- **Estudio:** Prioridad para aprobar + No confundir + próximo paso concreto.
- **KaTeX solo:** `array` + `\\` + `\hline`; nunca `align*`+`\hline`; sin fallback ASCII.

## Runtime notes (Cursor)

- Shim: la lógica vive en el Markdown de `uba-filo-base`.
- Si falta `uba-filo-base` en el workspace, abrir rutas bajo `Documents/education/uba-filo-base/`.
- **KaTeX no se ve** en Preview nativo. Usar `⌘⇧V` / `Markdown: Open Preview to the Side`.
