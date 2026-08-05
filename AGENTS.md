# AGENTS.md — uba-filo-base

Instrucciones mínimas para agentes que operan en este repositorio.

## Qué es

Repo **troncal** de la Licenciatura en Filosofía (FI UBA). Información de carrera, docs de ingreso y links a repos de materias. No es el campus ni un repo de una materia puntual.

## Antes de editar

1. Leer `README.md`.
2. No inventar estados de aprobación, notas ni correlatividades sin fuente en el repo o indicación del usuario.
3. El plan tentativo está en `docs/plan/PLAN_CARRERA.pdf` (volcado en `docs/plan/README.md`). Resumen de planes: `docs/ingreso/planes-de-estudios-resumen.md`.

## Dónde va cada cosa

| Tipo | Ubicación |
| --- | --- |
| Info troncal de carrera | `README.md` |
| Docs oficiales / FAQ / horarios | `docs/ingreso/` |
| Plan tentativo | `docs/plan/` |
| Contratos para agentes | `docs/agent-contratos/` |
| Plantillas canónicas | `templates/` |
| Prompts pegables | `prompts/` |
| Cursada de una materia | repo `uba-<código>-…` (no acá) |

## Resúmenes de bibliografía

- Contrato: [`docs/agent-contratos/resumenes-bib.md`](docs/agent-contratos/resumenes-bib.md)
- Plantilla: [`templates/TEMPLATE_RESUMEN_BIB.md`](templates/TEMPLATE_RESUMEN_BIB.md)
- Los archivos de resumen **se escriben en el repo de la materia** bajo `resumenes/<libro_snake>/…`, no aquí.
- Skill Cursor (shim): `.cursor/skills/uba-filo-resumen-bib/` (también en `~/.cursor/skills/` en esta máquina).

## Apuntes de clase

- Contrato: [`docs/agent-contratos/apuntes-clase.md`](docs/agent-contratos/apuntes-clase.md)
- Plantilla: [`templates/TEMPLATE_CLASE.md`](templates/TEMPLATE_CLASE.md)
- Los apuntes **se escriben en el repo de la materia** bajo `cursada/<teorico\|practico\|…>/YYYY-MM-DD_tipo_tema.md`, no aquí.

## Convenciones

- Al abrir una materia nueva: crear/linkear el repo `uba-<código>-<slug>` en la tabla del README.
- Preferir links relativos a `docs/` para PDFs locales.
- No mezclar apuntes de clase de una materia dentro de este repo.

## Qué no hacer

- No borrar PDFs de `docs/ingreso/` sin pedido explícito.
- No tratar este repo como fuente de verdad de bibliografía o notas de una cursada concreta.
- No guardar resúmenes de lecturas de cursada en este repo.
