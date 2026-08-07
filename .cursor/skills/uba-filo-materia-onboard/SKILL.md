---
name: uba-filo-materia-onboard
description: >-
  Onboardea una materia nueva FI UBA: scaffold del repo uba-<código>-<slug>,
  AGENTS, prompts/TRANSCRIPT_PROMPT.md, checklist de programa/bibliografía,
  registro en sk y link en uba-filo-base. Usar cuando el usuario diga materia
  nueva, abrir cursada, scaffold de materia, o onboarding de materia.
---

# Onboarding de materia (FI UBA)

## Source of truth

1. Contrato: `/Users/jcancela/Documents/education/uba-filo-base/docs/agent-contratos/materia-onboarding.md`
2. Apuntes / desgrabación: `/Users/jcancela/Documents/education/uba-filo-base/docs/agent-contratos/apuntes-clase.md`
3. Calendario cursada (inferencia sk): `/Users/jcancela/Documents/education/uba-filo-base/README.md`
4. CLI: `/Users/jcancela/Documents/personal/sk` — `sk doctor`, `sk contexts`

## Workflow

1. Pedir inputs mínimos del contrato (código, nombre, slug, cuatrimestre, perfil resumen-bib, tipos de clase, path).
2. Seguir el checklist A→D del contrato; marcar cada ítem al completarlo.
3. Scaffold de carpetas + `AGENTS.md` + `TODO.md` + `README.md` + `prompts/TRANSCRIPT_PROMPT.md`.
4. Si el usuario aporta el prompt editorial, guardarlo en `prompts/TRANSCRIPT_PROMPT.md`; si no, copiar el de la materia hermana más cercana y dejar TODO para adaptar.
5. Material oficial: programa, cronogramas, bibliografía (sin inventar).
6. Integrar: fila en `uba-filo-base/README.md`, horarios si aplica, contexto en `sk` config/defaults.
7. Correr `sk doctor` y reportar pendientes explícitos.

## No hacer

- No crear `TEMPLATE_CLASE.md`.
- No embeber el prompt largo en AGENTS.
- No inventar fechas de evaluación ni comisiones.
- No mezclar contenidos de otra materia.

## Salida al usuario

Lista corta: qué se creó, qué falta (checklist incompleto), comandos sugeridos (`sk doctor`, primer `sk transcribe`).
