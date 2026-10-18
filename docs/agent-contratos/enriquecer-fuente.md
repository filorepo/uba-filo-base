# Enriquecer una fuente Markdown

**Notas al pie:** al generar o regenerar el MD, aplicar el [contrato de delimitación explícita](notas-al-pie.md): marcas `FOOTNOTE START/END` emparejadas, todos los párrafos y continuaciones cotejados, sin encerrar texto principal ni marcas de página.

«Enriquecer» un artículo, capítulo o libro Markdown significa preparar una capa de estudio en el viewer: OCR legible, resaltados selectivos, comentarios interpretativos sustanciosos y conceptos breves. No sustituye la fuente ni una ficha-resumen aparte.

1. Leer la fuente completa dentro del recorte pedido, su PDF si existe, el `AGENTS.md` de la materia y el sidecar `.meta/<ruta-del-md>.json`. Cotejar muestras de OCR con el original; si está dañado, corregir el Markdown antes de anotar, conservando paginación, original y anotaciones previas. No completar pasajes ilegibles por conjetura.
2. Resaltar tesis, definiciones, distinciones, pasos de argumento, objeciones y respuestas. Marcar tramos concretos; evitar colorear páginas enteras o duplicar automáticamente el mismo pasaje entre tipos de anotación.
3. Escribir un número moderado de **comentarios más amplios y detallados** que una glosa de una frase, proporcional a la fuente. Anclar cada uno a un fragmento suficiente para sostener la interpretación —un párrafo o un pequeño tramo argumental coherente, sin extender el ancla por rutina—. Uno se ancla al **título** y resume tesis, recorrido y conclusión de toda la obra o capítulo.
4. Dar a los comentarios una **forma Markdown reconocible y breve** (orientativamente 150–400 palabras, ajustando a la complejidad), más corta que el ejemplo largo de Heráclito aportado por el estudiante. Estructura preferida:

   ```markdown
   ## Idea central
   Dos o tres frases que sitúen el problema y la tesis.

   ## Cómo leer el pasaje
   Razones, conceptos técnicos, interlocutores u objeciones que el fragmento permita reconstruir.

   ## Para recordar
   Consecuencia interpretativa o error frecuente, solo si aporta valor.
   ```

   Adaptar o suprimir secciones si la fuente no las justifica. Usar párrafos cortos, **negritas** para relaciones clave y listas solo para elementos paralelos. Una tabla compacta, secuencia de flechas o mini mapa puede reemplazar prosa repetitiva cuando aclare distinciones, pasos o relaciones; no introducir adornos ni fórmulas forzadas. Identificar explícitamente inferencias y no atribuir al autor lo que solo propone el intérprete. Un índice, ficha o aparato editorial no se presenta como tesis del autor.
5. **Imágenes**: buscar en Internet cuando una imagen externa realmente aclare el pasaje (por ejemplo, un esquema histórico, obra aludida o mapa de contexto). Preferir fuentes primarias, museos, bibliotecas o repositorios con URL directa estable a la imagen y créditos claros. Verificar que la imagen cargue y corresponda al tema; embeber con `![Descripción breve](https://...)` y enlazar la fuente/crédito debajo. Si la URL no es directa o el viewer no la muestra, usar un enlace verificable en lugar de una imagen rota. No agregar imágenes por cuota ni imágenes genéricas de decoración. Para relaciones puramente conceptuales, preferir tabla o esquema Markdown propio. No usar material local sin ruta estable para el viewer.
6. Crear conceptos para unidades argumentales principales, con ancla de **uno a cinco párrafos contiguos como máximo**. Preferir una sola oración conceptual precisa; cubrir el recorrido sin generar un concepto mecánico por cada párrafo. Mantener separados los comentarios, los conceptos y los textos de editores/prólogos.
7. Guardar en `.meta/<ruta-relativa-del-md>.json`, con `type: "highlight"`, `"comment"` o `"concept"`, `quote` literal y `prefix`/`suffix` para reanclar. Los conceptos incluyen `source_quote`. Conservar IDs y contenido anteriores. No insertar marcas en el Markdown fuente. La generación masiva `viewer/concepts.py` es distinta y solo se usa cuando se piden conceptos para todos los párrafos, empezando por `--dry-run`.
8. Validar JSON y todas las citas contra el texto renderizado. Revisar en el viewer el resumen del título, varios comentarios, conceptos, tablas/esquemas y toda imagen embebida, también en ancho angosto. Reportar cantidades y cualquier límite de OCR o de imágenes que permanezca.
