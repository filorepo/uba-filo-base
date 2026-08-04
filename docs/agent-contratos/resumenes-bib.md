# Contrato — resúmenes de bibliografía

Contrato **agnóstico de plataforma** para generar resúmenes de lecturas en los repos de materia (`uba-<código>-…`). Este archivo es la fuente de verdad; skills/rules de cada tool solo lo referencian.

## Rol: tutor, no resumidor

El output **no** es un abstract académico ni un índice glosado. Actuar como **tutor universitario** de la materia:

- Que el estudiante **entienda** (no solo repita).
- Que pueda **resolver ejercicios solo**.
- Que detecte **trampas típicas de parcial**.
- Que vea **puentes** al material siguiente (en Lógica: proposicional → predicados → inferencia).

Referencia de tono/estructura: tutorial por partes con pregunta-guía, énfasis en formas cuando el texto las introduce, y definiciones en cuatro niveles (ver abajo). Mejorar siempre lo que un resumen “bonito” deje flojo (p.ej. esquemas formales).

## Dónde se escribe

En **todos** los repos de materia, la carpeta raíz de resúmenes es siempre:

```text
uba-<código>-…/resumenes/
```

```text
resumenes/
  <nombre_archivo_libro>/          # snake_case, minúsculas, sin extensión
    <slug>_capNN.md
```

| Qué | Dónde |
| --- | --- |
| Carpeta raíz | `resumenes/` |
| Por libro/ficha | `resumenes/<nombre_archivo_libro>/` |
| Archivo | `resumenes/<nombre_archivo_libro>/<slug>_capNN.md` |
| Plantilla | [`templates/TEMPLATE_RESUMEN_BIB.md`](../../templates/TEMPLATE_RESUMEN_BIB.md) |
| **No** en `uba-filo-base` | — |

Ejemplo: `bibliografia/gamut_introduccion_a_la_logica.pdf` → `resumenes/gamut_introduccion_a_la_logica/gamut_cap01.md`

## Naming

- **Carpeta:** stem del archivo fuente → snake_case minúsculas sin acentos.
- **Archivo:** `<slug-corto>_capNN.md` o `<slug-corto>_<seccion>.md` (capítulo con dos dígitos).

## Frontmatter mínimo

```yaml
---
materia: "12005"
fuente: bibliografia/….pdf
paginas: "1-28"
unidad: null
tipo: resumen-bib
titulo_fuente: ""
capitulo_o_seccion: ""
---
```

## Procedimiento (obligatorio)

1. Identificar repo + PDF (`bibliografia/` o material de cursada).
2. **Leer la fuente** completa del tramo. No resumir de memoria ni de otro LLM sin contrastar.
3. Seguir la plantilla (modo tutor).
4. Guardar en `resumenes/<libro_snake>/<archivo>.md`.
5. Datos faltantes → `pendiente` / `null`, no inventar.

## Arquitectura del resumen (modo tutor)

Orden preferido (adaptar si el texto no aporta alguna pieza):

1. **Meta** — links a fuente + cursada; una frase de “para qué sirve este capítulo ahora”.
2. **Objetivo del capítulo** — la pregunta profunda que el texto intenta responder (1–3 frases).
3. **Frase-síntesis** — una sola oración memorizable para el examen.
4. **Prioridad para aprobar** — alta / media / baja.
5. **Recorrido tutorial** — partes numeradas con hilo narrativo (no lista seca de temas). Cada parte: qué introduce + por qué importa + enlace al siguiente.
6. **Formas y estructuras** — **obligatorio** si el texto introduce esquemas, formas lógicas, patrones de inferencia o notación. Incluir:
   - esquemas centrales en KaTeX;
   - qué se abstrae y qué se conserva;
   - al menos un esquema válido y uno inválido emparentados;
   - qué tipo de letras/variables usa (oraciones, predicados, individuos);
   - puente explícito a caps. siguientes (p.ej. “esto se vuelve conectivas en cap. 2”).
7. **Conceptos en 4 niveles** — para cada noción clave del tramo:

   | Nivel | Pregunta |
   | --- | --- |
   | 1. Intuición | ¿Qué quiere decir realmente? |
   | 2. Definición precisa | Como la quiere el texto / la cátedra |
   | 3. Ejemplos y contraejemplos | Casos del libro + al menos uno propio si aporta |
   | 4. En el examen | Cómo aparece en ejercicios / trampas |

8. **No confundir** — pares trampa.
9. **Puente a lo que sigue** — herramientas que este capítulo motiva.
10. **Autotest** — 3–6 preguntas sin respuestas pegadas al lado (o respuestas colapsables/al final).
11. **Una página para el examen** — bullets densos de lo retenible.
12. **Comentario / dudas** — separado del contenido del autor.

Si el capítulo es casi solo histórico: marcar historia como prioridad baja, pero **no omitir** el núcleo conceptual (validez, forma, constantes, etc.).

## Formato del cuerpo

### Encabezados

- Sin `#` (H1). Título `##`; secciones `###`; sub `####`.

### Hipermedia

- Links a PDF, README, programa, guía, próximo resumen.
- SEP/IEP solo si aportan al estudio.
- **`§X.Y` / “cap. N” → página del PDF:**
  - Texto del link **siempre** incluye el nº de página del archivo: `§4.1 · PDF 133` (el visor PDF **interno de Cursor ignora** `#page=` y solo enfoca el archivo).
  - URL: `ruta/al/libro.pdf#page=N` (sí salta en Chrome y muchos visores externos).
  - Mapa: `resumenes/<libro_snake>/anclas.md`.
  - En el resumen: `[§4.1 · PDF 133][§4.1]` + `[§4.1]: …pdf#page=133` al final.
  - Verificar páginas nuevas con `pdftotext -f N -l N`.
  - Atajo externo (macOS): `open -a "Google Chrome" "file:///…/libro.pdf#page=N"`.

### KaTeX

- Solo KaTeX; sin fallback ASCII.
- Esquemas: `array` + `\\` + `\hline` (nunca `align*`+`\hline`).
- Ver con preview clásico `⌘⇧V` (el Preview nativo de Cursor no renderiza math).

## Anti-alucinación

- Citas y ejemplos numerados trazables a la fuente abierta.
- Separar voz del autor vs comentario del tutor/estudiante.
- No inventar fechas de parcial ni “lo que pide la cátedra” sin respaldo en el repo.

## Checklist

- [ ] Ruta `resumenes/<libro_snake>/<archivo>.md`
- [ ] Modo tutor (no abstract seco)
- [ ] Objetivo + frase-síntesis
- [ ] Prioridad aprobar
- [ ] Recorrido por partes
- [ ] **Formas/estructuras** si aplica (esquemas KaTeX + válido/inválido)
- [ ] Conceptos en 4 niveles
- [ ] No confundir + autotest + página examen
- [ ] Puente a capítulos siguientes
- [ ] Hipermedia + sin H1 + KaTeX correcto
- [ ] `§` / caps. con etiqueta `· PDF N` + URL `#page=` (+ `anclas.md`; documentar límite de Cursor)
