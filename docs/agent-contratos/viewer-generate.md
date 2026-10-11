# Contrato — Generar sobre una selección del viewer

Al seleccionar texto de un Markdown, el menú **Generar** ofrece las 11 acciones del conjunto de lectura: **Traducir**, **Explicación Extendida**, **Simplificar**, **Diccionario**, **Explicación Corta**, **Contrapunto**, **Comparar**, **Reconstruir argumento**, **Mapa conceptual**, **Resumen de sección** y **Comprobar comprensión**. Los prompts se ajustan al contrato de datos de la aplicación: el mapa se genera como nodos y relaciones validados (no SVG libre), y sólo se sustituyen `{{selection}}` y `{{source}}`. Viven en `<repo>/prompts/viewer_generate.json`; la plantilla canónica es [`TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json). La política troncal conserva acciones de respaldo con IDs estables; los IDs ya definidos por la materia se omiten al combinar: `comparar`, `reconstruir_argumento`, `mapa_conceptual`, `resumen_seccion` y `comprobar_comprension`. El menú las agrupa en Entender, Relacionar, Organizar y Practicar (máximo 12 acciones); conserva el orden configurado dentro de cada grupo.

Cada ítem tiene `id`, `title` y `prompt`. `{{selection}}` inserta el fragmento marcado; `{{source}}`, opcional, el bloque de documento abierto. El servidor añade materia, ruta, autor cuando se infiere con seguridad, título y sección cercana. No inventar edición, páginas, citas, fuentes o URL externas. El resultado es Markdown editable que puede copiarse o agregarse como comentario.

| Acción | Forma de salida |
| --- | --- |
| Traducir | Español académico claro; conservar párrafos, citas, listas, tablas, énfasis, fórmulas, referencias y jerarquía de títulos del Markdown original. Sin prefacio ni conclusión. Si ya está en español, indicarlo brevemente sin parafrasear. Marcar `[ilegible]` donde corresponda; no completar por conjetura. |
| Explicación Extendida | Seguir el formato de comentario de [`enriquecer-fuente.md`](enriquecer-fuente.md): desarrollo interpretativo detallado pero contenido, con `## Idea central` y `## Cómo funciona` (o sección equivalente), y `## Para recordar` solo si suma. Tabla, mapa mínimo o flechas cuando aclaren una relación. No insertar imagen externa sin URL verificada provista por el pasaje o documento. |
| Simplificar | Explicación muy simple, accesible y didáctica: idea en una frase, dos o tres pasos y definiciones cotidianas; ejemplo breve solo si ayuda y señalado como analogía cuando no viene de la fuente. La salida contiene únicamente la reescritura: no repite el texto seleccionado ni el contexto como secciones auxiliares del comentario. |
| Diccionario | Entrada breve para el término seleccionado, situada en el contexto del documento y sin etimologías o fuentes inventadas. |
| Explicación Corta | Síntesis fiel del texto seleccionado, de un máximo de dos párrafos. |
| Contrapunto | Identificar la tesis y hasta dos opiniones contrarias **reconocidas**, con autor/corriente solo si se conoce con seguridad; distinguir objeción explícita del documento de postura externa. Si no hay contrapunto confiable, expresar una tensión sin atribuciones inventadas. |

El servidor preserva títulos Markdown útiles y elimina únicamente un encabezado redundante que repita la acción. Traducir conserva intacta la jerarquía de títulos. Fórmulas en KaTeX: `$...$` o `$$...$$`, nunca comandos TeX sueltos. Modelo: `SK_LLM_MODEL` o `VIEWER_LLM_MODEL`, por defecto `gpt-5-mini`.


## Política compartida y medios

`prompts/comment_generation.json` de filo-base define versión, sistema, criterio relacional de conceptos y acciones adicionales. Un archivo homónimo de materia puede reemplazar claves; `items` reemplaza sólo las acciones adicionales, preservando las acciones de `viewer_generate.json`. Una política inválida o futura produce error explícito. La configuración de materia y la política compartida forman el hash de generación.

`{{verified_media}}` recibe referencias extraídas de links/imágenes Markdown de la selección y del documento (máximo 40; fuente hasta 2.5 MB). Son referencias suministradas, no certificaciones de licencia. Los IDs `media:<id>` se resuelven exclusivamente contra esa lista; URLs externas desconocidas e imágenes no suministradas se rechazan. Sin resultados se conserva sólo texto; no hay búsqueda externa automática.

Mapa conceptual usa Structured Outputs con `markdown` y `concept_map` opcional: hasta 7 nodos y 10 relaciones con IDs y etiquetas. El viewer construye su SVG y lista textual; nunca ejecuta SVG/HTML del modelo. La nota guarda `prompt_version`, `source_hash`, `config_hash`, acción y autoría IA. El texto se puede editar y previsualizar antes de incorporarlo.

Las preguntas deben señalar premisas falsas, ocultar respuestas con `details` y citar evidencia presente; comparar no introduce una segunda postura ausente. Traducir conserva la estructura y no agrega mapas o medios. La validación editorial de muestras reales se registra aparte de los tests con proveedor simulado.
