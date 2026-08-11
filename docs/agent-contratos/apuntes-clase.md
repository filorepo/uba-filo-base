# Contrato — Apuntes de clase (FI UBA)

Los artefactos de una clase se escriben en el **repo de la materia**, no en este repo:

```text
uba-<código>-…/cursada/<teorico|practico|teorico-practico>/<YYYY-MM-DD>/
  YYYY-MM-DD_tipo_tema.txt   # desgrabado Whisper (si aplica)
  YYYY-MM-DD_tipo_tema.md    # apunte enriquecido
  YYYY-MM-DD_tipo_tema.mp4   # lecture Remotion (si aplica)
  notas.md                   # notas/comentarios adicionales del estudiante (opcional)
  *.png|*.webp               # assets visuales de notas.md (opcional; mismos folder o subcarpeta assets/)
```

Índice de la materia: `cursada/README.md` (lista clases + links a apunte / notas / lecture).

Prompt editorial por materia:

```text
uba-<código>-…/prompts/TRANSCRIPT_PROMPT.md
```

## Flujo preferido (desgrabación)

1. Audio de la clase → CLI `sk transcribe` (repo `~/Documents/personal/sk`).
2. Skill Cursor: `sk-transcribe`.
3. Video-clase opcional → `sk lecture` (skill `sk-lecture`).
4. La **estructura del Markdown** la define `prompts/TRANSCRIPT_PROMPT.md` de esa materia (Lógica ≠ Fundamentos ≠ Historia Antigua).
5. No hay `TEMPLATE_CLASE.md` en los repos de materia: quedó obsoleto frente a los prompts por materia.

## Cuándo usar

- Apunte de una clase teórica, práctica o teórico-práctica.
- Especialmente a partir de grabación / Whisper.
- Cuando el usuario pida “apunte de clase”, “desgrabá”, “markdown de la clase”, “lecture”.

## Principios

1. **Fiel a la clase.** No inventar bibliografía, citas ni tesis ausentes en la transcripción / material.
2. **Unidad conceptual.** Reorganizar por problema/conceptos; no minuto a minuto.
3. **Estructura = prompt de la materia.** Seguir `prompts/TRANSCRIPT_PROMPT.md`; no imponer el molde de otra materia.
4. **Mapas con tablas.** Preferir tablas Markdown (secuencias, contrastes, relaciones). **No usar Mermaid** en apuntes: el preview Markdown de Cursor muestra el código crudo.
5. **Anclar a fuentes del repo.** Programa, `CRONOGRAMA.md`, `BIBLIOGRAFIA.md`, PDFs.
6. **Fecha del archivo = fecha de la clase** (`YYYY-MM-DD`). Si hay duda, `CRONOGRAMA.md` + nota en Datos.

## Naming

`YYYY-MM-DD_tipo_tema.{md,txt,mp4}` — `tipo` ∈ `teorico` \| `practico` \| `teorico-practico`.  
`tema` en snake_case, corto pero informativo.  
Carpeta contenedora: `cursada/<tipo>/<YYYY-MM-DD>/`.

## `notas.md` (opcional por fecha)

Archivo fijo `notas.md` en la carpeta de la clase: comentarios, cruces bibliográficos, desarrollos propios o material que el estudiante considera valioso **además** del apunte desgrabado.

| Qué | Regla |
| --- | --- |
| Path | `cursada/<tipo>/<YYYY-MM-DD>/notas.md` |
| Índice | Actualizar `cursada/README.md` al crear/editar |
| Cabecera | Incluir **ficha de clase** (PDF de cátedra) si existe; si no, `Ficha: TBD` |
| Links | Relativos a `bibliografia/`, `resumenes/`, apunte de la misma carpeta |
| Imágenes | Si aportan (diagramas, contrastes): guardar junto a `notas.md` o en `assets/` y embeber con Markdown; caption breve |
| Tono | Guía didáctica enriquecida pero **resumida** (no volcar el apunte ni un tratado) |
| No es | Sustituto del apunte `YYYY-MM-DD_tipo_tema.md` ni de un resumen-bib |

## Relación con resúmenes-bib

- **Apunte de clase** = lo que pasó en el aula (gesto pedagógico, recorrido, discusión).
- **`notas.md`** = capa personal / cruces / desarrollos post-clase.
- **Resumen-bib** = lectura tutor de un texto ([`resumenes-bib.md`](resumenes-bib.md)).
- No mezclar.

## Manual sin audio

Si no hay grabación y se escribe a mano / desde notas sueltas: igual naming y carpeta `cursada/<tipo>/<YYYY-MM-DD>/`; usar el `TRANSCRIPT_PROMPT.md` de la materia como guía de secciones (ignorando el bloque `{{TRANSCRIPT}}`) o adaptar con criterio.
