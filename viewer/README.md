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
- Sidebar: **una sola lista de atajos** (no hay bloque de carpetas aparte). Materias: **HOME**, **TODO**, README, CRONOGRAMA, **CURSADA** (`cursada/README.md` por fecha/tipo + calendario HOME), TPs, **EJERCICIOS** (solo `EJERCICIOS_REPOS`; hoy Lógica), **RESÚMENES**, **EXAMENES**, BIBLIOGRAFIA, **ADMINISTRACION** (listado de `administracion/`), **PROMPTS** (listado de `prompts/`), **ARCHIVOS** (árbol de directorios; colapsado por default; al cliquear se despliega debajo del atajo). filo-base: HOME, TODO, README, EXAMENES, PROMPTS, ARCHIVOS. HOME también lista TPs, fichas de clase si hay, markdowns anotados y calendario.
- Topbar: buscar (`b`), marcar contenido (`m` / 🏷️, rangos OCR → etiqueta), ajustes (⚙️ · **General**: modo oscuro persistente; **Tags**).
- Etiquetas de contenido: `.meta/content_tags.json` por repo. Tags de tipo siempre disponibles (`primaria` / `secundaria` / `optativa`); tags de examen con campo `examen` (matchean `CALIFICACIONES.md`). Un archivo puede tener varios tags (un assignment por tag, mismos rangos). Vista armada `#/<repo>/__tag__/<id>` junta fragmentos `.md` por rangos OCR; los resúmenes se titulan `Resumen — …`. Contrato: [`docs/agent-contratos/content-tags.md`](../docs/agent-contratos/content-tags.md).
- Colapsar el menú con el icono de panel (arriba a la derecha del sidebar) o la tecla `v`. Segundo click / `v` otra vez vuelve al ancho default. Arrastrar el borde derecho para ensanchar.
- Buscar documentos (🔍, `b`, o `⌘/Ctrl+K`). Nombres largos se truncan.
- En `.md`, botón chico arriba a la derecha (o tecla `n`) para abrir el archivo en Cursor. Junto a él, **PDF** (botón) exporta a PDF (diálogo de impresión) y **DOCX** (tecla `w`) descarga un Word (`.docx`) que un docente puede abrir y comentar. Tecla `p`: ir a una página OCR.
- En `.md`, al seleccionar texto aparece un menú para **resaltar** (verde), **comentar** (subrayado + popup al hover), **editar** (reemplazo directo y contextualizado de la selección en el Markdown) o **generar** (spark de colores → 6 prompts de la materia en `prompts/viewer_generate.json`, incluido **Explicación extendida** → nota **sin encabezados**, con contexto del archivo abierto: autor/obra/sección). El resultado generado es Markdown editable antes de copiarlo o **agregarlo como comentario**. La metadata de resaltado/comentario vive en `<repo>/.meta/<ruta-del-archivo>.json`; editar sí modifica el Markdown fuente. Contrato de generación: [`docs/agent-contratos/viewer-generate.md`](../docs/agent-contratos/viewer-generate.md).
- Al reabrir un `.md`, el viewer vuelve a la última posición de lectura (nº de página OCR si hay, si no el scroll).
- `h` abre un popup con la lista de atajos. `Esc` cierra búsqueda, ayuda, ir a página o el menú de materia.
- Dropdown de materia: badge rojo solo con TODOs **en progreso** (`[/]` en `TODO.md`); ⚠️ si hay examen en ≤10 días (`examenes/fechas.md`).
- Atajo **TODO** (`#/<repo>/__todo__`): lista detallada (título + descripción Markdown con links), dropdown de estado (Por hacer / En progreso / Completo), editar, agregar y borrar. Persiste en `TODO.md` (`POST /api/todo`).
- Atajo **CURSADA** (`#/<repo>/__cursada__`): índice de clases (`cursada/README.md`, por fecha y por tipo) + calendario de HOME. No aparece en filo-base.
- Atajos **ADMINISTRACION** / **PROMPTS**: listado de esa carpeta (`#/<repo>/administracion`, `#/<repo>/prompts`). **ARCHIVOS** no cambia el hash: abre o cierra el árbol. Abrir un archivo —incluso mediante deep-link— no abre ni modifica el árbol; al pulsar **ARCHIVOS**, el árbol se expande hasta el archivo abierto y lo selecciona.
- Renderiza Markdown (marked + KaTeX) y abre PDFs en iframe; videos con HTTP Range (seek).
- En el árbol, archivos con el mismo stem y distinta extensión (`.pdf` / `.md` / `.epub` / `.txt` / …) son **una sola fila**; a la izquierda, un icono por formato disponible. Click en el icono abre ese archivo.
- Deep-links por hash: `#/12005/cursada/teorico/2026-08-10/notas.md`.

## Requisitos

Python 3.10+. El server es stdlib; marked/KaTeX van por CDN. Exportar a Word pide `python-docx`, `markdown` y `beautifulsoup4` (ya están en esta máquina).
