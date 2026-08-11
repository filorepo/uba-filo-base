---
name: uba-filo-resumen-bib
description: >-
  Genera resúmenes-tutor de bibliografía FI UBA (Gamut, diálogos, fichas, papers)
  en resumenes/<libro_snake>/ del repo de la materia. Usar cuando el usuario pida
  resumir un capítulo/lectura, generar resumen-bib, o aplicar el contrato de
  resúmenes de uba-filo-base. Elige perfil por materia: logica (formas KaTeX) vs
  filosofia (recorrido dialéctico). No abstract seco; no molde Gamut en filosofía.
---

# Resumen bibliográfico (FI UBA) — modo tutor

## Source of truth

1. Contrato: [`docs/agent-contratos/resumenes-bib.md`](../../../docs/agent-contratos/resumenes-bib.md)
2. Plantilla **lógica**: [`templates/TEMPLATE_RESUMEN_BIB.md`](../../../templates/TEMPLATE_RESUMEN_BIB.md)
3. Plantilla **filosofía**: [`templates/TEMPLATE_RESUMEN_BIB_FILO.md`](../../../templates/TEMPLATE_RESUMEN_BIB_FILO.md)
4. KaTeX (solo perfil lógica): [`reference-katex.md`](reference-katex.md)
5. `AGENTS.md` del repo de la materia

## Elegir perfil por materia

| Materia | Código | Perfil | Plantilla |
| --- | --- | --- | --- |
| Lógica | 12005 | `logica` | `TEMPLATE_RESUMEN_BIB.md` |
| Fundamentos de Filosofía | 12012 | `filosofia` | `TEMPLATE_RESUMEN_BIB_FILO.md` |
| Historia de la Filosofía Antigua | 12001 | `filosofia` | `TEMPLATE_RESUMEN_BIB_FILO.md` |
| Otras de filosofía | — | `filosofia` | `TEMPLATE_RESUMEN_BIB_FILO.md` |

**Regla:** filosofía ≠ molde de lógica. No poner “Formas y estructuras” con arrays válido/inválido como eje en 12012/12001.

## Pasos

1. Preferí **`sk summary PATH`** (OpenAI vía sk; prompt `SUMMARY_PROMPT.md` + `--instruction`) cuando el usuario pida generar el resumen por CLI.
2. Confirmar materia + PDF/EPUB; leer el tramo (no de memoria / no copiar otro LLM sin contrastar).
3. Fijar `perfil` en frontmatter y elegir plantilla.
4. Carpeta = stem del archivo fuente en snake_case.
5. Escribir `resumenes/<libro_snake>/<slug>_capNN.md` (o slug de diálogo) con la plantilla del perfil — o dejar que `sk summary` escriba `YYYY-MM-DD_<slug>.md`.
6. Crear/actualizar `anclas.md` y linkear loci/`§` cuando aplique.
7. **Si `logica`:** sección **Formas y estructuras** CENTRAL (válido + inválido emparentados, KaTeX).
8. **Si `filosofia`:** eje = recorrido dialéctico; **Esquemas argumentales (accesorio)** en prosa/listas (después de conceptos/no confundir).
9. Conceptos centrales en **4 niveles**.
10. Checklist del contrato (sección del perfil).
11. Si aporta: imagen pedagógica en `resumenes/<stem>/assets/` (o Commons estable) + caption que enseña una distinción.

## Reglas que no negociar

- Ruta: `resumenes/<libro_snake>/<archivo>.md`
- Tutor ≠ resumidor
- Perfil correcto a la materia
- `§` / caps. / loci → etiqueta estable + `anclas.md` (Cursor ignora `#page=` en su visor PDF)
- Sin H1
- Perfil lógica: solo KaTeX (`array`+`\\`+`\hline`); preview math con `⌘⇧V`
- Perfil filosofía: sin molde Gamut; esquemas argumentales opcionales en prosa

## Runtime notes (Cursor)

- Si falta `uba-filo-base` en el workspace: `Documents/education/uba-filo-base/`
- Click en link a PDF: el visor interno **no** salta de página; usá el nº `PDF N` del texto del link, o abrí en Chrome (`open -a "Google Chrome" "file://…#page=N"`).
