# Contrato — Onboarding de materia nueva (FI UBA)

Usar cuando se abre una materia nueva (`uba-<código>-<slug>`). Skill: `uba-filo-materia-onboard`.

## Excepción: Extras

La biblioteca independiente Extras sigue [extras-libros](extras-libros.md). Reutiliza bibliografía y lector, con sólo Libros en el menú; no requiere los insumos ni el scaffold académico de este contrato.

## Objetivo

Dejar el repo de materia listo para cursar y para que un LLM opere con determinismo: carpetas, AGENTS, prompt de desgrabación, registro en `sk` y link en `uba-filo-base`.

## Inputs mínimos (pedir al usuario si faltan)

| Campo | Ejemplo |
| --- | --- |
| Código FI | `12005` |
| Nombre | Lógica |
| Slug repo | `uba-12005-logica` |
| Cuatrimestre | `2c2026` |
| Perfil resumen-bib | `logica` \| `filosofia` |
| Tipos de clase | teorico / practico / teorico-practico (los que apliquen) |
| Path local del repo | `~/Documents/education/uba-…` |

## Checklist (orden sugerido)

### A. Scaffold del repo

- [ ] Crear repo Git `uba-<código>-<slug>` (o clonar vacío)
- [ ] Carpetas estándar:

```text
administracion/programa/
administracion/inscripcion/
bibliografia/
cursada/
  README.md                 # índice: Por fecha + Por tipo (plantilla TEMPLATE_CURSADA.md)
  teorico/                  # clases: cursada/teorico/<YYYY-MM-DD>/…
  practico/
  teorico-practico/         # omitir o NO_APLICA.md si no aplica
examenes/parciales/
examenes/finales/
resumenes/
tps/
prompts/
```
- [ ] En cada fecha de clase: `cursada/<tipo>/<YYYY-MM-DD>/` incluye apunte `<tipo>_<tema>.*` y, al crear el apunte, `notas.md` (**suplemento corto**: de qué se trató + two-liners + links + espacio libre; plantilla `TEMPLATE_NOTAS_CLASE.md`) + fila en `cursada/README.md` (**Por fecha** y **Por tipo**)
- [ ] `AGENTS.md` (basado en una materia hermana + este contrato; debe apuntar a `TODO.md` para pendientes)
- [ ] `TODO.md` (journal de pendientes; `- [ ]` por hacer · `- [/]` en progreso · `- [x]` completo · opcional `· YYYY-MM-DD`)
- [ ] `prompts/study_questions.json` (simulador de examen: propósito, política de contexto, niveles, generación de preguntas y rúbrica estricta; plantilla `templates/TEMPLATE_STUDY_QUESTIONS.json`; contrato `study-progress.md`)
- [ ] `examenes/fechas.md` (tabla parseable de parciales/final; `TBD` si no hay fecha)
- [ ] `tps/README.md` (índice parseable de TPs; plantilla [`TEMPLATE_TPS.md`](../../templates/TEMPLATE_TPS.md); carpeta `tps/<nn>_<slug>/` por TP)
- [ ] `CALIFICACIONES.md` (tabla de notas; `TBD` hasta devolución; plantilla [`TEMPLATE_CALIFICACIONES.md`](../../templates/TEMPLATE_CALIFICACIONES.md))
- [ ] `README.md` (datos, comisión, evaluación; **sin** embeber cronograma completo ni bibliografía completa)
- [ ] `CRONOGRAMA.md` (horario semanal, fechas de clases/parciales, secuencia teórico/práctico; linkeado desde el README)
- [ ] `BIBLIOGRAFIA.md` (listado del programa con links a `bibliografia/`; linkeado desde el README)
- [ ] `.gitignore` con `.DS_Store`, etc.
- [ ] Libros de biblioteca personal: `bibliografia/{practica,teorico}/externos/<autor>/` (MD vía `sk ocr`)
- [ ] `prompts/TRANSCRIPT_PROMPT.md` (adaptar desde hermana o pedir al usuario el prompt editorial)
- [ ] `prompts/viewer_generate.json` (**4** ítems título+prompt para el menú Generar del viewer, incluido «Explicación extendida»; copiar [`TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json) y adaptar al perfil)
- [ ] `prompts/viewer_concepts.json` (criterio para conceptualizar todos los párrafos de cualquier `.md`; copiar [`TEMPLATE_VIEWER_CONCEPTS.json`](../../templates/TEMPLATE_VIEWER_CONCEPTS.json) y adaptar al perfil; contrato [`viewer-concepts.md`](viewer-concepts.md))
- [ ] **SUPER GUÍA** para toda nueva materia no excluida expresamente: `prompts/super_guia.json` desde [`TEMPLATE_SUPER_GUIA.json`](../../templates/TEMPLATE_SUPER_GUIA.json), programa oficial parseable y registro en ambas allowlists; contrato [`super-guia.md`](super-guia.md). Si aún faltan fuentes, dejar la generación inicial como pendiente en `TODO.md`, no inventar respuestas.

### B. Material oficial

- [ ] Bajar / ubicar **programa** → `administracion/programa/programa_YYYY.pdf`
- [ ] Cronograma(s) PDF si existen → `administracion/` + volcado editable en `CRONOGRAMA.md`
- [ ] Inscripción / comprobantes → `administracion/inscripcion/`
- [ ] Bibliografía del programa → `bibliografia/` con layout target + índice `bibliografia/README.md` + listado en `BIBLIOGRAFIA.md`

Layout target de `bibliografia/` (adaptar a los tipos de clase de la materia):

```text
bibliografia/
  practica/                    # pack de comisión / guía de ejercicios
    primario/ | secundario/ …  # si el pack lo distingue (p.ej. Macías)
    externos/                  # libros de biblioteca personal (MD vía sk ocr)
  teorico/
    unidad_1/ … unidad_N/      # cuando el programa parte por unidades y los PDFs se mapean limpio
    campus/                    # opcional: packs de teórico multi-unidad / aún no clasificados
    externos/
  teorico-practico/            # solo si la materia tiene TP; omitir o NO_APLICA si no aplica
  README.md
```

Reglas: una sola copia por archivo; `BIBLIOGRAFIA.md` es la fuente de verdad del programa; las carpetas reflejan **dónde se usa en la cursada**. Lógica suele omitir `unidad_N` (textos transversales). Fundamentos omite `teorico-practico/`. `sk ocr` de un PDF de `bibliografia/` va al lado (`mismo_stem.md`); imágenes en `.assets/<stem>/`; al citarlo, PDF + MD con icono AI (`ocr-md`, `assets/ai-sparkle.svg`).
- [ ] README solo **linkea** a `CRONOGRAMA.md` y `BIBLIOGRAFIA.md` (no duplicar el contenido largo)

### C. Integración ecosistema

- [ ] Agregar fila en tabla de repos de [`uba-filo-base/README.md`](../../README.md)
- [ ] Si hay horarios de cursada: actualizar tabla “Cursada efectiva” en ese README (fuente de inferencia de `sk`)
- [ ] Registrar contexto en `sk` (`~/.config/sk/config.json` o defaults en `sk/src/sk/config.py`):
  - `id`: `uba-<código>-<slug>`
  - `repo`, `course_name`, `code`, `kind: uba`
- [ ] Verificar: `sk doctor` muestra el contexto con `prompt`
- [ ] Skill desgrabación: `sk-transcribe` ya cubre; no hace falta skill por materia

### D. Calidad / agentes

- [ ] `AGENTS.md` apunta a `prompts/TRANSCRIPT_PROMPT.md`, `CRONOGRAMA.md`, `BIBLIOGRAFIA.md` y al contrato de apuntes
- [ ] Perfil resumen-bib correcto en AGENTS (`logica` vs `filosofia`)
- [ ] Primera desgrabación de prueba (opcional) con un audio corto o `--enrich-only`

## Layout de Markdown en la raíz (estable)

| Archivo | Contenido |
| --- | --- |
| `README.md` | Datos generales, evaluación, docentes/comisiones, links cortos a cronograma/biblio, resúmenes/apuntes si aplica |
| `CRONOGRAMA.md` | Horario semanal + fechas clave + secuencia clase a clase (teórico y/o práctico/comisión) + links a PDFs en `administracion/` |
| `BIBLIOGRAFIA.md` | Listado del programa (fuentes / obligatoria / complementaria / general) con `(bibliografia)` / `(externo)` (este último = `bibliografia/.../externos/`) |
| `TODO.md` | Pendientes accionables (`- [ ]` por hacer; `- [/]` en progreso; `- [x]` completo). El badge del viewer solo cuenta **en progreso**. |
| `tps/README.md` | Índice de TPs (**parseable**: Id / Enunciado / Entrega / Tema / Estado / Path). Una carpeta `tps/<nn>_<slug>/` por TP (enunciado PDF+MD). Al crear el TP: copiar la plantilla de entrega y linkearla en este índice y en el README de la carpeta. Índice: [`TEMPLATE_TPS.md`](../../templates/TEMPLATE_TPS.md) · entrega: [`TEMPLATE_TP.md`](../../templates/TEMPLATE_TP.md) (override: `<repo>/templates/TEMPLATE_TP.md`) |
| `ejercicios/README.md` | **Solo** si la materia está en `EJERCICIOS_REPOS` (`viewer/static/app.js`; hoy Lógica 12005). Como `resumenes/`: `ejercicios/<stem_guia>/resolucion.md`. Atajo **EJERCICIOS**. Índice: [`TEMPLATE_EJERCICIOS.md`](../../templates/TEMPLATE_EJERCICIOS.md) · resolución: [`TEMPLATE_EJERCICIO_RESOLUCION.md`](../../templates/TEMPLATE_EJERCICIO_RESOLUCION.md). Guía oficial en `bibliografia/` (PDF + OCR MD). |
| `CALIFICACIONES.md` | Tabla de notas (TPs, parciales, recuperatorios, final). `TBD` si no hay devolución. Plantilla: [`TEMPLATE_CALIFICACIONES.md`](../../templates/TEMPLATE_CALIFICACIONES.md) |
| `examenes/fechas.md` | Fechas de evaluación **parseables** (ISO `YYYY-MM-DD` o `TBD`) para el viewer HOME / calendario. Plantilla: [`TEMPLATE_FECHAS_EXAMEN.md`](../../templates/TEMPLATE_FECHAS_EXAMEN.md) |
| `bibliografia/README.md` | Índice de **archivos** PDF en la carpeta (no reemplaza `BIBLIOGRAFIA.md`) |
| `cursada/README.md` | **Solo tablas** Por fecha / Por tipo (fecha, apunte, `notas.md`, lecture). Sin prosa de scaffold. Atajo **CURSADA** (`#/<repo>/__cursada__`): este MD + calendario HOME. Plantilla: [`TEMPLATE_CURSADA.md`](../../templates/TEMPLATE_CURSADA.md) |
| `prompts/viewer_generate.json` | 4 acciones del menú Generar del viewer, incluido «Explicación extendida». Contrato: [`viewer-generate.md`](viewer-generate.md) · plantilla: [`TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json) |
| `prompts/super_guia.json` | Prompts independientes para preguntas y respuestas, versión y límites de contexto de la Super Guía opt-in |
| `super_guia/README.md` | Output generado, persistente y anotable; una sección por cada tema oficial, con ≥10 preguntas, respuestas y fuentes |
| `.meta/content_tags.json` | Packs de examen (kind + exam). Lo crea el viewer al marcar; al armar un parcial, seguir [`content-tags.md`](content-tags.md) |

**Fichas de clase.** En `bibliografia/` con stem `FICHA_<slug>` (PDF + OCR MD). Listarlas en `BIBLIOGRAFIA.md` como `- Ficha de clase: …`. El viewer HOME (después de Exámenes) las lista automáticamente con el título `FICHA: …`; si no hay, la sección no aparece. Ficha de presentación (organizacional) va en `administracion/`, no en `bibliografia/`. Al agregar una ficha: copiar a `bibliografia/`, OCR, linkear en `BIBLIOGRAFIA.md` + `bibliografia/README.md` + `notas.md` / cronograma de la clase. No comprobar licencias de fichas docentes compartidas ni añadir encabezados editoriales de licencia/atribución al Markdown; preservar únicamente el aviso que aparezca como parte del texto fuente.

**EJERCICIOS.** Sección de menú opt-in (atajo en mayúsculas). Allowlist: `EJERCICIOS_REPOS` en `viewer/static/app.js` (hoy: Lógica 12005). Si aplica: `ejercicios/<stem_guia>/resolucion.md` (como `resumenes/`; un MD editable por guía, cabecera con Fuente → PDF+MD) + índice [`TEMPLATE_EJERCICIOS.md`](../../templates/TEMPLATE_EJERCICIOS.md). Guía oficial en `bibliografia/`. No crear la carpeta ni el atajo si la materia no está en la lista.

Por clase (`cursada/<tipo>/<YYYY-MM-DD>/`): apunte `<tipo>_<tema>.{md,txt,mp4}` + `notas.md` suplemento corto al crear el apunte (+ assets). Contrato: [`apuntes-clase.md`](apuntes-clase.md) · plantilla: [`TEMPLATE_NOTAS_CLASE.md`](../../templates/TEMPLATE_NOTAS_CLASE.md).

## Plantillas de referencia

| Pieza | Dónde |
| --- | --- |
| Contrato apuntes | [`apuntes-clase.md`](apuntes-clase.md) |
| Plantilla notas de clase | [`TEMPLATE_NOTAS_CLASE.md`](../../templates/TEMPLATE_NOTAS_CLASE.md) |
| Contrato resumen-bib | [`resumenes-bib.md`](resumenes-bib.md) |
| Contrato packs de examen | [`content-tags.md`](content-tags.md) |
| Prompt ejemplo (lógica) | `uba-12005-logica/prompts/TRANSCRIPT_PROMPT.md` |
| Prompt ejemplo (fundamentos) | `uba-12012-fundamentos-filo/prompts/TRANSCRIPT_PROMPT.md` |
| Prompt ejemplo (antigua) | `uba-12001-historia-filo-antigua/prompts/TRANSCRIPT_PROMPT.md` |
| Prompts de generación (viewer) | [`TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json) · contrato [`viewer-generate.md`](viewer-generate.md) |
| Conceptos masivos (viewer) | [`TEMPLATE_VIEWER_CONCEPTS.json`](../../templates/TEMPLATE_VIEWER_CONCEPTS.json) · contrato [`viewer-concepts.md`](viewer-concepts.md) · CLI `viewer/concepts.py` |
| Super Guía | [`TEMPLATE_SUPER_GUIA.json`](../../templates/TEMPLATE_SUPER_GUIA.json) · contrato [`super-guia.md`](super-guia.md) · CLI `viewer/super_guide.py` |
| Plantilla índice de cursada | [`TEMPLATE_CURSADA.md`](../../templates/TEMPLATE_CURSADA.md) |
| Plantilla TPs (índice) | [`TEMPLATE_TPS.md`](../../templates/TEMPLATE_TPS.md) |
| Plantilla TP (entrega) | [`TEMPLATE_TP.md`](../../templates/TEMPLATE_TP.md) |
| Plantilla ejercicios (índice) | [`TEMPLATE_EJERCICIOS.md`](../../templates/TEMPLATE_EJERCICIOS.md) |
| Plantilla ejercicios (resolución) | [`TEMPLATE_EJERCICIO_RESOLUCION.md`](../../templates/TEMPLATE_EJERCICIO_RESOLUCION.md) |
| Plantilla calificaciones | [`TEMPLATE_CALIFICACIONES.md`](../../templates/TEMPLATE_CALIFICACIONES.md) |
| CLI / doctor | `~/Documents/personal/sk` |

## Reglas

1. No inventar fechas de parciales ni comisiones.
2. No mezclar apuntes de otra materia en el repo nuevo.
3. Los prompts configurables **no** se embeben en AGENTS: transcripción vive en `prompts/TRANSCRIPT_PROMPT.md`; las 4 acciones de generación en `prompts/viewer_generate.json`; conceptualización masiva en `prompts/viewer_concepts.json`; Super Guía en `prompts/super_guia.json`. AGENTS solo enlaza sus contratos.
4. No recrear `TEMPLATE_CLASE.md`: la estructura la define el prompt de la materia.
5. Marcar pendientes explícitos en `TODO.md` si falta programa/bibliografía; fechas de examen en `examenes/fechas.md` (`TBD` si no están confirmadas) y el volcado humano en `CRONOGRAMA.md`. TPs en `tps/README.md`; al agregar un TP, copiar `TEMPLATE_TP.md` (override local si existe) a la carpeta del TP y linkearlo en ambos README; notas en `CALIFICACIONES.md` (`TBD` si no hay devolución).
6. No volver a meter el listado bibliográfico completo ni el cronograma clase a clase dentro del `README.md`.
7. `.meta/` lo crea el viewer (resaltado/comentario de `.md`: `.meta/<ruta>.json`; packs de examen: `.meta/content_tags.json`). No scaffold vacío; no agregarlo al `.gitignore`; no borrar sin pedido. Packs: [`content-tags.md`](content-tags.md).
8. Fichas de clase: `bibliografia/FICHA_*` (o el path de unidad/TP) + ítem `- Ficha de clase:` en `BIBLIOGRAFIA.md`. El HOME de la materia las lista solo si hay y les antepone `FICHA:` al título.
9. EJERCICIOS: solo si el código de la materia está en `EJERCICIOS_REPOS` (`viewer/static/app.js`; hoy Lógica). Layout: `ejercicios/<stem_guia>/resolucion.md` + README índice. Guía en `bibliografia/`. No scaffold en materias sin guía.
10. SUPER GUÍA forma parte del onboarding estándar de nuevas materias, salvo exclusión expresa como Lógica en esta etapa. Requiere programa oficial, fuentes Markdown suficientes, config propia, código en `SUPER_GUIA_REPOS` y `SUPER_GUIDE_REPOS`, dry-run exhaustivo y generación inicial. Si los insumos todavía no existen, registrar el pendiente y habilitarla al incorporarlos. Exámenes reales calibran consignas pero nunca fundamentan respuestas.
