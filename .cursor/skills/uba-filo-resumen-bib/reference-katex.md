# KaTeX en resúmenes — esquemas de argumento

Fórmulas solo en KaTeX (`$…$` / `$$…$$`). No agregar fallback ASCII.

## Cómo verlas en Cursor

| Vista | Atajo / comando | ¿Renderiza KaTeX? |
| --- | --- | --- |
| Preview nativo (`Preview \| Markdown`) | pestaña Preview | No (bug conocido) |
| Preview clásico | `⌘⇧V` o `Markdown: Open Preview to the Side` | Sí |

Requiere extensión built-in **Markdown Math**; no desactivar `markdown.math.enabled`.

## Esquema premisa / conclusión

Usar `array`, con `\\` al final de cada fila y `\hline` antes de la conclusión:

~~~markdown
$$
\begin{array}{c}
A \lor B \\
\neg A \\
\hline
B
\end{array}
$$
~~~

Alternativa compacta:

~~~markdown
$$\frac{A \lor B \qquad \neg A}{B}$$
~~~

## Prohibido (rompe el render)

- `\begin{align*}` … `\hline` … `\end{align*}` — `\hline` no pertenece a `align*`.
- Filas de `align*`/`array` **sin** `\\`.
- Mezclar `&` de columnas de `align` con `\hline` como si fuera tabla de inferencia.
- Duplicar el esquema en ASCII “por si acaso”.

## Otros

- Conectivas: `\lor` `\land` `\neg` `\rightarrow` `\leftrightarrow` `\forall` `\exists`.
- Preferir `$$` en líneas propias; evitar HTML `<br>` dentro del math.
