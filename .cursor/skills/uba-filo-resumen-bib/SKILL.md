---
name: uba-filo-resumen-bib
description: >-
  Genera resúmenes-tutor de bibliografía FI UBA (Gamut, diálogos, fichas, papers)
  en resumenes/<libro_snake>/ del repo de la materia. Usar cuando el usuario pida
  resumir un capítulo/lectura, generar resumen-bib, o aplicar el contrato de
  resúmenes de uba-filo-base. Elige perfil por materia: logica (formas KaTeX) vs
  filosofia (recorrido dialéctico). No abstract seco; no molde Gamut en filosofía.
---

# Resumen bibliográfico (FI UBA) — tutor de clase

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
3. Elegir plantilla por perfil. **No** YAML. **No** `anclas.md`.
4. Carpeta = stem del archivo fuente en snake_case.
5. Escribir `resumenes/<libro_snake>/<slug>_capNN.md` (o slug de diálogo) con la plantilla del perfil — o dejar que `sk summary` escriba `<slug>.md`.
6. Linkear loci/`§` **en el mismo resumen** (`[§2.1 · PDF 42][§2.1]` + definición `#page=` al final).
7. **Si `logica`:** sección **Formas y estructuras** CENTRAL (válido + inválido emparentados, KaTeX).
8. **Si `filosofia`:** eje = recorrido dialéctico; **Esquemas argumentales (accesorio)** en prosa/listas (después de conceptos/no confundir).
9. Conceptos centrales en **4 niveles**. Recorrido con **al menos una tabla conceptual**.
10. Checklist del contrato (sección del perfil).
11. Si aporta: imagen de internet (Commons estable o descarga a `resumenes/<stem>/assets/` con URL de origen) + caption que enseña una distinción.

## Reglas que no negociar

- Ruta: `resumenes/<libro_snake>/<archivo>.md`
- Tutor de clase ≠ resumidor; tono académico y ameno
- Perfil correcto a la materia
- Cabecera = `##` + Fuente/Cursada; **sin YAML**; **sin** `anclas.md`
- `§` / caps. / loci → etiqueta estable **en el resumen** (el nº `PDF N` va en el texto del link; Cursor ignora `#page=`)
- Sin H1; sin heading `### Meta`
- Perfil lógica: solo KaTeX (`array`+`\\`+`\hline`); preview math con `⌘⇧V`
- Perfil filosofía: sin molde Gamut; esquemas argumentales opcionales en prosa
- **No mermaid** (preferí tablas)

## Runtime notes (Cursor)

- Si falta `uba-filo-base` en el workspace: `Documents/education/uba-filo-base/`
- Click en link a PDF: el visor interno **no** salta de página; usá el nº `PDF N` del texto del link, o abrí en Chrome (`open -a "Google Chrome" "file://…#page=N"`).
