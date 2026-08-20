# Viewer local — UBA Filo

SPA HTML dinámica + servidor Python (stdlib) para navegar `uba-filo-base` y los repos de materia hermanos.

## Uso

Desde la raíz de este repo:

```bash
python3 viewer/serve.py
```

O con el comando de shell `uba` (definido en `~/.zshrc`): arranca el server si hace falta y abre Chrome.

Abre `http://127.0.0.1:8765/`. Flags:

```bash
python3 viewer/serve.py --port 8765 --no-open
```

Ctrl+C para parar.

## Qué hace

- Lista repos existentes junto a este (`uba-filo-base`, Lógica, Fundamentos, Historia Antigua).
- El árbol **y el calendario de HOME** no muestran carpetas vacías (solo `.gitkeep` / ocultos). Las fechas de `cursada/` se crean de antemano; aparecen cuando hay apunte, lecture o `notas.md` con contenido.
- Sidebar: **HOME** (TODOs abiertos, trabajos prácticos, tabla de markdowns anotados, calendario semanal). En filo-base, HOME agrega todas las materias. Atajos: README, CRONOGRAMA, TPs (`tps/README.md`), **RESÚMENES** (`resumenes/README.md`), CALIFICACIONES, BIBLIOGRAFIA, TODO.
- Colapsar el menú con « (arriba a la derecha del sidebar) o la tecla `v`. Segundo click / `v` otra vez vuelve al ancho default. Arrastrar el borde derecho para ensanchar.
- Buscar documentos (🔍, `b`, o `⌘/Ctrl+K`). Nombres largos se truncan.
- En `.md`, botón chico arriba a la derecha (o tecla `n`) para abrir el archivo en Cursor. Junto a él, **PDF** (o tecla `p`) exporta el Markdown a PDF (diálogo de impresión → Guardar como PDF). La plantilla de TP (`TEMPLATE_TP.md`) usa saltos de página (carátula → consigna → respuestas → referencias y notas).
- En `.md`, al seleccionar texto aparece un menú para **resaltar** (verde), **comentar** (subrayado + popup al hover) o **generar** (spark de colores → 5 prompts de la materia en `prompts/viewer_generate.json` → OpenAI → Markdown en un modal; se puede copiar o **agregar como comentario** sobre el pasaje). La metadata de resaltado/comentario vive en `<repo>/.meta/<ruta-del-archivo>.json` y no modifica el Markdown. Contrato de generación: [`docs/agent-contratos/viewer-generate.md`](../docs/agent-contratos/viewer-generate.md).
- Al reabrir un `.md`, el viewer vuelve a la última posición de lectura (nº de página OCR si hay, si no el scroll).
- `h` abre un popup con la lista de atajos. `Esc` cierra búsqueda, ayuda o el menú de materia.
- Dropdown de materia: badge con TODOs abiertos; ⚠️ si hay examen en ≤10 días (`examenes/fechas.md`).
- Renderiza Markdown (marked + KaTeX) y abre PDFs en iframe; videos con HTTP Range (seek).
- En el árbol, archivos con el mismo stem y distinta extensión (`.pdf` / `.md` / `.epub` / `.txt` / …) son **una sola fila**; a la izquierda, un icono por formato disponible. Click en el icono abre ese archivo.
- Links `books/…` (symlink gitignored a My Drive) se sirven aunque el destino esté fuera del repo, mientras quede lote OCR pendiente. El árbol no lista esa carpeta. Destino final: `bibliografia/.../externos/`.
- Deep-links por hash: `#/12005/cursada/teorico/2026-08-10/notas.md`.

## Requisitos

Python 3.10+ (solo biblioteca estándar). CDN para marked/KaTeX (hace falta red la primera vez).
