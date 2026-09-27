# Contrato — Generar sobre una selección del viewer

Al seleccionar texto de un Markdown, el menú **Generar** ofrece exactamente cuatro acciones, en este orden y con los mismos IDs en todas las materias: **Traducir**, **Explicación Extendida**, **Simplificar** y **Contrapunto**. Viven en `<repo>/prompts/viewer_generate.json`; la plantilla canónica es [`TEMPLATE_VIEWER_GENERATE.json`](../../templates/TEMPLATE_VIEWER_GENERATE.json). No agregar «Tesis vs. objeción» ni «Para el práctico» como subopciones.

Cada ítem tiene `id`, `title` y `prompt`. `{{selection}}` inserta el fragmento marcado; `{{source}}`, opcional, el bloque de documento abierto. El servidor añade materia, ruta, autor cuando se infiere con seguridad, título y sección cercana. No inventar edición, páginas, citas, fuentes o URL externas. El resultado es Markdown editable que puede copiarse o agregarse como comentario.

| Acción | Forma de salida |
| --- | --- |
| Traducir | Español académico claro; conservar párrafos, citas, listas, tablas, énfasis, fórmulas, referencias y jerarquía de títulos del Markdown original. Sin prefacio ni conclusión. Si ya está en español, indicarlo brevemente sin parafrasear. Marcar `[ilegible]` donde corresponda; no completar por conjetura. |
| Explicación Extendida | Seguir el formato de comentario de [`enriquecer-fuente.md`](enriquecer-fuente.md): desarrollo interpretativo detallado pero contenido, con `## Idea central` y `## Cómo funciona` (o sección equivalente), y `## Para recordar` solo si suma. Tabla, mapa mínimo o flechas cuando aclaren una relación. No insertar imagen externa sin URL verificada provista por el pasaje o documento. |
| Simplificar | Explicación muy simple, accesible y didáctica: idea en una frase, dos o tres pasos y definiciones cotidianas; ejemplo breve solo si ayuda y señalado como analogía cuando no viene de la fuente. |
| Contrapunto | Identificar la tesis y hasta dos opiniones contrarias **reconocidas**, con autor/corriente solo si se conoce con seguridad; distinguir objeción explícita del documento de postura externa. Si no hay contrapunto confiable, expresar una tensión sin atribuciones inventadas. |

El servidor preserva títulos Markdown útiles y elimina únicamente un encabezado redundante que repita la acción. Traducir conserva intacta la jerarquía de títulos. Fórmulas en KaTeX: `$...$` o `$$...$$`, nunca comandos TeX sueltos. Modelo: `SK_LLM_MODEL` o `VIEWER_LLM_MODEL`, por defecto `gpt-5-mini`.
