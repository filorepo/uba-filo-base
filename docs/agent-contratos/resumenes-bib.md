# Contrato — resúmenes de bibliografía

Contrato **agnóstico de plataforma** para generar resúmenes de lecturas en los repos de materia (`uba-<código>-…`). Este archivo es la fuente de verdad; skills/rules de cada tool solo lo referencian.

## Dónde se escribe

En **todos** los repos de materia, la carpeta raíz de resúmenes es siempre:

```text
uba-<código>-…/resumenes/
```

Estructura por obra (estándar único):

```text
resumenes/
  <nombre_archivo_libro>/          # snake_case, minúsculas, sin extensión
    <slug>_capNN.md                # o <slug>_<seccion>.md
```

| Qué | Dónde |
| --- | --- |
| Carpeta raíz (todas las materias) | `resumenes/` |
| Subcarpeta por libro/ficha | `resumenes/<nombre_archivo_libro>/` |
| Archivo de resumen | `resumenes/<nombre_archivo_libro>/<slug>_capNN.md` |
| Plantilla canónica | [`templates/TEMPLATE_RESUMEN_BIB.md`](../../templates/TEMPLATE_RESUMEN_BIB.md) |
| Contrato (este doc) | `uba-filo-base/docs/agent-contratos/resumenes-bib.md` |
| **No** guardar resúmenes de cursada en `uba-filo-base` | — |

Ejemplo (Lógica / Gamut):

- Fuente: `bibliografia/gamut_introduccion_a_la_logica.pdf`
- Resumen: `resumenes/gamut_introduccion_a_la_logica/gamut_cap01.md`

## Naming

### Carpeta del libro

- Tomar el **nombre de archivo** de la fuente (PDF/ficha), sin extensión.
- Normalizar a **snake_case en minúsculas** (sin acentos, espacios → `_`, guiones opcionales unificados a `_`).
- Ejemplos:
  - `gamut_introduccion_a_la_logica.pdf` → `gamut_introduccion_a_la_logica/`
  - `Gómez Torrente Forma.pdf` → `gomez_torrente_forma/`
  - ficha en `cursada/…/material/foo_bar.pdf` → `foo_bar/`

### Archivo de resumen

- `<slug-corto>_capNN.md` o `<slug-corto>_<seccion>.md`
- Ejemplos: `gamut_cap01.md`, `frege_sentido_referencia.md`
- Capítulo con dos dígitos (`cap01`, `cap02`).

## Frontmatter mínimo

```yaml
---
materia: "12005"           # código FI
fuente: bibliografia/….pdf # ruta relativa al repo de la materia
paginas: "1-28"            # páginas del libro/PDF citado; o "n/d"
unidad: null               # unidad del programa si aplica; si no, null
tipo: resumen-bib
titulo_fuente: ""          # título de la obra
capitulo_o_seccion: ""     # p.ej. "Cap. 1 — Introducción"
---
```

## Procedimiento (obligatorio)

1. Identificar el repo de la materia y la ruta del PDF (preferir `bibliografia/` o `cursada/…/material/` del repo).
2. **Leer la fuente** (texto extraído del PDF o ficha). No resumir de memoria ni de resúmenes ajenos.
3. Copiar la plantilla canónica y completar todas las secciones relevantes.
4. Guardar en `resumenes/<nombre_archivo_libro>/<archivo>.md` (crear la subcarpeta si no existe).
5. Si falta página, unidad o dato del programa: poner `pendiente` / `null`, no inventar.

## Formato del cuerpo

### Encabezados (preview)

- **No usar `#` (H1)** en el cuerpo: en Preview de Cursor/VS Code queda enorme.
- Título del resumen = `##`; secciones = `###`; subapartados = `####` si hace falta.

### Hipermedia

- Linkear la **fuente** (PDF/ficha del repo) cerca del título.
- Linkear piezas de cursada útiles para aprobar: `README.md` de la materia, programa, guía, unidad, próximo capítulo/resumen.
- En tablas de conceptos, columna opcional “Ver también” con links relativos o SEP/IEP **solo** si aportan al estudio (no decorar).
- Anclas internas (`#…`) entre secciones del mismo resumen cuando ayuden a navegar.

### Fórmulas (KaTeX) — reglas anti-rotura

- Solo KaTeX (`$…$` / `$$…$$`). **No** duplicar con fallback ASCII.
- Inline: `$…$`. Display: `$$…$$` en líneas propias.
- **Prohibido** usar `\begin{align*}` + `\hline` para esquemas de argumento: `\hline` no es de `align*` y sin `\\` se aplasta.
- Esquemas premisa/conclusión: `array` (con `\\` + `\hline`) o fracción.

Correcto:

```markdown
$$
\begin{array}{c}
A \lor B \\
\neg A \\
\hline
B
\end{array}
$$
```

También válido: `$$\frac{A \lor B \qquad \neg A}{B}$$`.

Incorrecto (no repetir):

```markdown
$$
\begin{align*}
&A \lor B
&\neg A
&\hline
&B
\end{align*}
$$
```

- Tablas de verdad / árboles: Markdown o Mermaid; anexo `.tex` solo si hace falta, linkeado desde el md.
- No empezar en LaTeX puro.

### Cómo ver las fórmulas (Cursor)

- La pestaña nativa **Preview | Markdown** de Cursor **no** renderiza KaTeX (bug conocido).
- Usar el preview clásico: `⌘⇧V` o comando `Markdown: Open Preview to the Side` (requiere extensión built-in Markdown Math; `markdown.math.enabled` no desactivado).

## Objetivo de estudio (aprobar + conocer)

Cada resumen debe optimizar **retención examinable** y **navegación**, no solo narrar el capítulo:

1. Sección **Prioridad para aprobar** (alta / media / baja) cerca del inicio.
2. Sección **No confundir** con pares trampa (válido≠verdadero, etc.) cuando el texto lo permita.
3. Autotest o preguntas de chequeo (1–3).
4. **Vínculo con la cursada** con próximo paso concreto (ejercicios, TAUT, siguiente cap.).
5. Historia/contexto largo → marcar prioridad baja salvo que el programa lo evalúe.

## Anti-alucinación

- Toda cita literal o ejemplo numerado del autor debe poder rastrearse a la fuente abierta.
- Distinguir **lo que dice el texto** de **comentario del estudiante**.
- No inventar correlatividades, fechas de parcial ni “lo que pide la cátedra” sin respaldo en el repo.

## Checklist de calidad

- [ ] Frontmatter completo y rutas correctas
- [ ] Ruta `resumenes/<libro_snake>/<archivo>.md`
- [ ] Título en `##` (sin H1)
- [ ] Links a fuente + cursada (hipermedia mínima)
- [ ] Prioridad para aprobar + (si aplica) No confundir
- [ ] Tesis en 2–4 oraciones
- [ ] Estructura/argumentos (no solo índice)
- [ ] Conceptos clave operativos
- [ ] Ejemplos KaTeX válidos (sin fallback ASCII)
- [ ] Dudas / puntos a contrastar en clase
- [ ] Vínculo con unidad + próximo paso de estudio
- [ ] Sin copiar páginas enteras
