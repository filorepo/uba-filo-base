# Contrato — Etiquetas de contenido (packs de examen)

Fuente de verdad: `<repo>/.meta/content_tags.json` (`tags` + `assignments`).
La lista personal visible puede curarse con `examenes/<instancia>/lecturas.json`; esto no modifica el alcance académico ni los rangos. Estados y criticidad viven separados de tags: [contrato de lecturas](lecturas-parcial.md).
El viewer arma `#/<repo>/__tag__/<id>` juntando fragmentos OCR (`.md`) por rangos de página.
**No** pintar etiquetas en el Markdown fuente. Las anotaciones y los rangos viven en `.meta/`.

Contrato hermano: [`viewer-generate.md`](viewer-generate.md). Viewer: [`viewer/README.md`](../../viewer/README.md).

## Tags de tipo (siempre)

El server inyecta estos ids si faltan (`role: "kind"`):

| id | Uso |
| --- | --- |
| `primaria` | Fuentes primarias |
| `secundaria` | Secundaria **obligatoria** (programa o pack de cátedra) |
| `optativa` | Secundaria **no** obligatoria (complementaria / extra de clase) |

## Tags de examen

Por materia, un tag con `role: "exam"` y campo `examen` igual al **prefijo** de la fila `Instancia` en `CALIFICACIONES.md` (el viewer acepta igualdad, prefijo o substring).

Ejemplos:

| id | label | examen | Matchea |
| --- | --- | --- | --- |
| `primer_parcial` | 1º parcial | `1º parcial` | `1º parcial`, `1º parcial (ventana teóricos/práctica)` |
| `segundo_parcial` | 2º parcial | `2º parcial` | `2º parcial (práctica, lunes)` |

## Assignments

Un assignment = **un** `tag_id` + un `path` (`.md`) + `full: true` **o** `ranges: [[from, to], …]` (páginas OCR, 1-based).

Multi-tag (tipo + examen, o varios exámenes): **varios assignments** con el mismo `path` y los mismos `ranges`/`full`.

Los resúmenes en `resumenes/<stem_fuente>/*.md` se enganchan solos; el TOC los titula `Resumen — …`.

## Flujo al armar un pack (materia nueva o parcial)

1. Asegurar kind tags (el server las crea al guardar).
2. Crear tags de examen con `examen` = prefijo de `CALIFICACIONES.md`.
3. Por cada ítem del programa vigente: localizar el `.md` OCR; asignar **kind + exam**; reutilizar rangos OCR ya mapeados; si no hay mapeo, `full: true` o anotar en `TODO.md` el recorte.
4. Si no hay copia en el repo → ítem en `TODO.md` de esa materia (no inventar el PDF).
5. No editar el `.md` fuente para marcar páginas.

## UI

El diálogo Marcar usa checkboxes: se pueden tildar kind + examen a la vez. Cada checkbox vira un assignment.

La ruta virtual `#/<repo>/__tag__/<id>` se monta como un único `.reader`, igual que un Markdown normal. El índice y los fragmentos colapsables pertenecen a ese mismo flujo de lectura: no usar lectores anidados, tarjetas blancas, fondos sólidos ni separadores decorativos que simulen documentos embebidos. Los fragmentos deben heredar colores, ancho y tipografía del lector raíz en modo claro y oscuro. El modo zen debe estar disponible y aplicar FT Pink a toda la vista.
