---
name: uba-filo-materia-onboard
description: >-
  Onboardea una materia nueva FI UBA: scaffold del repo uba-<código>-<slug>,
  AGENTS, README + CRONOGRAMA.md + BIBLIOGRAFIA.md, prompts/TRANSCRIPT_PROMPT.md,
  checklist de programa/bibliografía, registro en sk y link en uba-filo-base.
  Usar cuando el usuario diga materia nueva, abrir cursada, scaffold de materia,
  o onboarding de materia.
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
3. Scaffold: carpetas + `AGENTS.md` + `TODO.md` + `README.md` + `CRONOGRAMA.md` + `BIBLIOGRAFIA.md` + `tps/README.md` + `CALIFICACIONES.md` + `cursada/README.md` (plantilla `TEMPLATE_CURSADA.md`: **solo tablas** Por fecha / Por tipo; el scaffold de paths va en AGENTS) + `prompts/TRANSCRIPT_PROMPT.md` + `prompts/viewer_generate.json` (5 ítems; plantilla `TEMPLATE_VIEWER_GENERATE.json`).
4. Si el usuario aporta el prompt editorial, guardarlo en `prompts/TRANSCRIPT_PROMPT.md`; si no, copiar el de la materia hermana más cercana y dejar TODO para adaptar.
5. Material oficial: programa → `administracion/programa/`; cronogramas PDF → `administracion/` **y** volcado en `CRONOGRAMA.md`; bibliografía → `bibliografia/{practica,teorico[,teorico-practico]}/` **y** listado en `BIBLIOGRAFIA.md` (sin inventar; ver layout target en el contrato).
6. El `README.md` queda liviano: datos, evaluación, comisiones; solo **linkea** a `CRONOGRAMA.md`, `tps/README.md`, `CALIFICACIONES.md`, `BIBLIOGRAFIA.md` y `cursada/README.md`. Al agregar un TP: copiar `uba-filo-base/templates/TEMPLATE_TP.md` (o `templates/TEMPLATE_TP.md` si la materia tiene override) a la carpeta del TP y linkearlo en ambos README.
7. Por clase: carpeta `cursada/<tipo>/<YYYY-MM-DD>/` con apunte + `notas.md` corto (two-liners + links; plantilla `TEMPLATE_NOTAS_CLASE.md`) **y** fila en `cursada/README.md` (**Por fecha** y **Por tipo**). No duplicar el apunte ni un resumen-bib.
8. Integrar: fila en `uba-filo-base/README.md`, horarios si aplica, contexto en `sk` config/defaults.
9. Correr `sk doctor` y reportar pendientes explícitos.

## No hacer

- No crear `TEMPLATE_CLASE.md`.
- No embeber el prompt largo en AGENTS (tampoco los 5 de `viewer_generate.json`).
- No inventar fechas de evaluación ni comisiones.
- No mezclar contenidos de otra materia.
- No meter el cronograma completo ni el listado bibliográfico largo dentro del `README.md`.
- No crear `ejercicios/` ni agregar el id a `EJERCICIOS_REPOS` si la materia no tiene guía de ejercicios.

## Salida al usuario

Lista corta: qué se creó, qué falta (checklist incompleto), comandos sugeridos (`sk doctor`, primer `sk transcribe`).
