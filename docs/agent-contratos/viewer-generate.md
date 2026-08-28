# Contrato — Prompts de generación del viewer

El viewer (`python3 viewer/serve.py`) permite, al seleccionar texto en un `.md`, generar Markdown con OpenAI a partir de **6 prompts de la materia**.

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
| `items` | **Exactamente 6** (el viewer toma como máximo 6) |
| `id` | slug corto, único |
| `title` | lo que se ve en el menú contextual (no se embebe en el Markdown generado ni en el comentario) |
| `prompt` | instrucciones al modelo; `{{selection}}` se reemplaza por el texto marcado. Si no está, el viewer concatena el pasaje al final. `{{source}}` (opcional) se reemplaza por el bloque de documento abierto |

No embeber estos prompts en `AGENTS.md`. Filo-base (carrera) no tiene el archivo: el botón no aparece.

## Contexto del documento abierto

El POST `/api/generate` manda `path` (el `.md` que se está leyendo). El server arma un bloque **Documento abierto** y lo pega al prompt:

- materia (label del repo)
- ruta relativa
- autor si la ruta pasa por `externos/<autor>/`
- título (primer heading o `## Resumen — …`)
- sección cercana al pasaje (último heading antes de la selección, si aparece en el archivo)
- unidad / fecha de clase si se infieren de la ruta

No hace falta un formulario extra: la referencia sale del archivo. El modelo no debe inventar edición ni páginas que no figuren en ese bloque o en el pasaje.

## Flujo

1. Selección en un `.md` → menú Resaltar / Comentar / **Generar** (spark de colores).
2. Generar abre los 6 títulos, incluido «Explicación extendida» (desarrollo académico y didáctico del pasaje).
3. El server arma `prompt + selección + documento abierto`, llama a OpenAI (`OPENAI_API_KEY` en el entorno del viewer) y muestra **solo el cuerpo** (sin encabezados `#` / títulos genéricos). Se puede **copiar** o **agregar como comentario** sobre el pasaje (sidecar `.meta/`), sin repetir el título del menú.

Si se usan fórmulas, deben ser KaTeX delimitado: `$...$` en línea o `$$...$$` en bloque. Nunca dejar comandos TeX (`\Rightarrow`, `\text`, etc.) fuera de esos delimitadores.

Modelo: `SK_LLM_MODEL` o `VIEWER_LLM_MODEL`, default `gpt-5-mini`.

## Al onboardar

Copiar la plantilla a `prompts/viewer_generate.json` y adaptar títulos/prompts al perfil de la materia (`logica` vs `filosofia`). Skill `uba-filo-materia-onboard`.
