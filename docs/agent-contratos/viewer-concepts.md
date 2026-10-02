# Contrato — conceptos masivos del viewer

Usar cuando el usuario pida conceptualizar todos los párrafos de un Markdown para estudiarlo en el modo ☁️ del viewer.

## Objetivo

Generar una formulación conceptual breve por párrafo, vincularla al texto literal y persistirla como anotación `type: "concept"` en `.meta/<ruta>.json`. El Markdown fuente no se modifica.

La herramienta canónica es [`viewer/concepts.py`](../../viewer/concepts.py). Funciona con cualquier `.md` ubicado dentro de cualquier repo de materia hermano.

## Procedimiento para agentes

1. Leer el `AGENTS.md` del repo de la materia y este contrato.
2. Resolver la raíz exacta del repo y la ruta relativa del `.md`; no operar sobre un path ambiguo.
3. Revisar `prompts/viewer_concepts.json`. Si no existe, se usa la plantilla troncal [`templates/TEMPLATE_VIEWER_CONCEPTS.json`](../../templates/TEMPLATE_VIEWER_CONCEPTS.json).
4. Auditar primero, sin API ni escrituras:

   ```bash
   python3 viewer/concepts.py \
     --repo-root ../uba-12001-historia-filo-antigua \
     --dry-run \
     bibliografia/teorico-practico/ficha.md
   ```

5. Informar cantidad total, conceptos existentes y pendientes. Si `pending` es `0`, detenerse: la operación ya es idempotente.
6. Ejecutar sin `--dry-run` con `OPENAI_API_KEY` cargada en el entorno; nunca pedir que la clave se pegue en el chat.
7. Verificar que el sidecar conserva highlights, comentarios y conceptos preexistentes, y que el viewer reancla los conceptos del documento.
8. Probar visualmente al menos un párrafo corto, uno largo y una atribución breve dentro de una cita en bloque en modo ☁️: el texto conceptual debe estar centrado, sin scrollbar y contenido dentro del contorno multicolor. Las citas breves deben aprovechar el ancho del bloque y no formar columnas angostas.

## CLI

```bash
python3 viewer/concepts.py [opciones] RUTA_RELATIVA.md
```

| Opción | Efecto |
| --- | --- |
| `--repo-root PATH` | Raíz del repo de materia; default `.`. |
| `--config PATH` | Usa otro JSON de configuración. |
| `--instruction "…"` | Criterio puntual para esta corrida; reemplaza `{{instruction}}`. |
| `--dry-run` | Extrae y cuenta; no llama a OpenAI ni escribe. |
| `--replace` | Regenera los conceptos de los párrafos del documento. Usar solo si el usuario pidió reemplazarlos. |

Ejemplo para otro criterio:

```bash
python3 viewer/concepts.py \
  --repo-root ../uba-12001-historia-filo-antigua \
  --instruction "Enfatizá la función argumental de cada párrafo y conservá los términos griegos" \
  bibliografia/teorico-practico/ficha.md
```

## Configuración del prompt

El archivo de la materia es `prompts/viewer_concepts.json`; la plantilla canónica documenta todos los campos. Los campos obligatorios son:

- `generation.system`: rol, estándar disciplinar, fidelidad y anti-alucinación.
- `generation.prompt`: instrucción de lote.

Placeholders disponibles:

| Placeholder | Contenido |
| --- | --- |
| `{{items_json}}` | Array de `{id, section, paragraph}`. Debe permanecer en el prompt. |
| `{{document_path}}` | Ruta relativa del documento. |
| `{{instruction}}` | Criterio opcional de `--instruction`. |

También se configuran `batch_size`, `min_paragraph_chars`, `timeout_seconds`, `max_output_tokens` y `reasoning_effort`. El modelo se elige con `SK_LLM_MODEL` o `VIEWER_LLM_MODEL`, igual que el resto del viewer.

La API devuelve Structured Outputs con un concepto por `id`. No describir una forma JSON alternativa dentro del prompt ni quitar el requisito de conservar todos los ids.

## Persistencia e idempotencia

- Sidecar: `<repo>/.meta/<ruta-relativa>.json`.
- El extractor ignora marcadores `<p class="ocr-page">` y toma los `<p>` renderizados, manteniendo el texto literal necesario para reanclar.
- Sin `--replace`, una quote que ya tiene concepto se omite.
- Highlights, comentarios y conceptos ajenos a la ejecución se preservan.
- Cada lote completo se guarda temporalmente en `.meta/.concept-generation/`; una ejecución repetida reanuda lo generado y el checkpoint se elimina tras escribir el sidecar final.
- La escritura final es atómica (`.tmp` + replace).

## Reglas editoriales

- Un concepto expresa la operación central del párrafo: tesis, distinción, argumento, función, problema o dato relevante.
- La política compartida `prompts/comment_generation.json` añade al sistema un criterio de sujeto + relación + objeto (12–32 palabras orientativas). Un concepto expresa qué afirma, distingue o fundamenta el pasaje, sin reducirlo a nombres. Su hash forma parte del checkpoint; no regenera conceptos existentes.
- Debe poder sustituir visualmente al párrafo durante el estudio; normalmente una oración precisa, no un resumen mecánico.
- No agregar información externa ni volver certeza una cautela filológica.
- Conservar términos técnicos, loci y atribuciones solo cuando el párrafo los sustenta.
- Ajustar el estándar disciplinar en el JSON de la materia, no hardcodearlo en Python.

## No hacer

- No modificar el Markdown fuente para insertar conceptos.
- No borrar ni reconstruir todo `.meta/`.
- No usar `--replace` por defecto.
- No generar a ciegas sin `--dry-run`.
- No pegar secretos en prompts, logs, documentación o chat.
