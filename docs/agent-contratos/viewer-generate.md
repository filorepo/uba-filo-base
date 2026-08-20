# Contrato — Prompts de generación del viewer

El viewer (`python3 viewer/serve.py`) permite, al seleccionar texto en un `.md`, generar Markdown con OpenAI a partir de **5 prompts de la materia**.

## Archivo (obligatorio en cada materia)

```text
uba-<código>-…/prompts/viewer_generate.json
```

Plantilla: [`templates/TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json).

Forma:

```json
{
  "version": 1,
  "items": [
    { "id": "slug", "title": "Título del menú", "prompt": "… {{selection}} …" }
  ]
}
```

| Campo | Regla |
| --- | --- |
| `items` | **Exactamente 5** (el viewer toma como máximo 5) |
| `id` | slug corto, único |
| `title` | lo que se ve en el menú contextual |
| `prompt` | instrucciones al modelo; `{{selection}}` se reemplaza por el texto marcado. Si no está, el viewer concatena el pasaje al final |

No embeber estos prompts en `AGENTS.md`. Filo-base (carrera) no tiene el archivo: el botón no aparece.

## Flujo

1. Selección en un `.md` → menú Resaltar / Comentar / **Generar** (spark de colores).
2. Generar abre los 5 títulos.
3. El server arma `prompt + selección`, llama a OpenAI (`OPENAI_API_KEY` en el entorno del viewer) y muestra el Markdown. Se puede **copiar** o **agregar como comentario** sobre el pasaje (sidecar `.meta/`).

Modelo: `SK_LLM_MODEL` o `VIEWER_LLM_MODEL`, default `gpt-5-mini`.

## Al onboardar

Copiar la plantilla a `prompts/viewer_generate.json` y adaptar títulos/prompts al perfil de la materia (`logica` vs `filosofia`). Skill `uba-filo-materia-onboard`.
