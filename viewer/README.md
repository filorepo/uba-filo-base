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
- Sidebar con atajos (`README`, `CRONOGRAMA`, `BIBLIOGRAFIA`, `TODO`) y árboles lazy (`cursada/`, `bibliografia/`, `resumenes/`, …).
- Botón ☰ para colapsar el menú; se colapsa solo al abrir un PDF o al dar play a un video.
- Buscar documentos (🔍 o `⌘/Ctrl+K`): nombre/ruta + contenido en `.md`/`.txt`.
- Renderiza Markdown (marked + KaTeX) y abre PDFs en iframe; videos con HTTP Range (seek).
- Deep-links por hash: `#/12005/cursada/teorico/2026-08-10/notas.md`.

## Requisitos

Python 3.10+ (solo biblioteca estándar). CDN para marked/KaTeX (hace falta red la primera vez).
