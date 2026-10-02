# Segundo incremento: generación, contenido rico y autores

Entregado: 01/10/2026, Argentina. Alcance: T07, T08 A/B y T09 A/B/C. Corresponde al incremento 2 de los 7 acordados; restan 5. La búsqueda automática de medios (T08 C) es opcional y no está habilitada.

## Resultado

**Generar** conserva las seis acciones actuales de cada materia y agrega Comparar, Reconstruir argumento, Mapa conceptual, Resumen de sección y Comprobar comprensión. Se agrupan en Entender, Relacionar, Organizar y Practicar; capacidad máxima 12. La política compartida `prompts/comment_generation.json` admite overrides por claves en cada materia. Mantiene placeholders de selección/documento y añade referencias de fuente. Traducción conserva jerarquía; comparación no completa posiciones ausentes; preguntas deben detectar premisas falsas y ocultar respuestas.

Los conceptos nuevos incorporan un criterio relacional (sujeto + relación + objeto). No se regeneraron conceptos existentes. Los mapas usan datos opcionales de hasta 7 nodos y 10 relaciones: validación backend/frontend, SVG construido localmente y lista textual de relaciones. El texto generado puede editarse y previsualizarse; la nota guarda versión, hashes de selección/configuración y autoría/acción IA.

Fuentes, conceptos, comentarios y evaluaciones de estudio comparten un renderer sanitizado. DOMPurify 3.4.16 está fijado localmente, con licencia y hash; Marked conserva la versión 12.0.2 y ahora se sirve localmente. KaTeX, detalles, fórmulas históricas y tablas se preservan. Sin sanitizador se muestra texto escapado. Imágenes reservan proporción y muestran fallback dentro del mismo marco; video abre sólo por enlace. El editor admite ocho referencias manuales con título/procedencia y metadatos opcionales. El servidor resuelve IDs de medios sólo contra referencias presentes en la fuente y rechaza URLs externas e imágenes desconocidas. Una referencia suministrada no certifica licencia ni corrección académica.

**Autores**: fichas únicas revisadas de Heráclito, Sócrates, Platón y Aristóteles (111–114 palabras), con fuentes académicas registradas. Matching por nombre/alias, mayúsculas y acentos, con offsets Unicode originales y nombres entre spans. Excluye código, fórmulas y UI; conserva enlaces originales. Arcoíris estático comparte `t`, que conserva las marcas personales. Una colisión con nota ofrece elegir la ficha; el modo conceptos oculta su interacción bajo la máscara. «Autores mencionados» da acceso por teclado sin cientos de tab stops. Modo 8 no repite biografías.

El editor global guarda con revisión SHA-256, respaldo exacto y detección de conflicto; conserva borrador y ofrece comparar la ficha actual. BroadcastChannel y foco invalidan la caché entre pestañas. Carrera Filo tiene el atajo AUTORES y catálogo `#/base/__autores__`; las apariciones se solicitan explícitamente, paginadas de a 20 y cacheadas por fuente. No se indexa al pasar el mouse. El índice cuenta coincidencias textuales del Markdown, incluidas referencias: no promete equivalencia con marcas visibles. Excluye archivos mayores de 2.5 MB, rutas privadas y symlinks externos, e informa los grandes omitidos.

## Verificación

- 99 tests Python y 46 tests JavaScript: revisión/backup/conflictos, rutas, aliases, Unicode, 300 coincidencias, política, límites, mapas, medios, 12 pasajes y HTTP real con datos temporales.
- `browser_authors_rich.js`: 45 comprobaciones aisladas; generación/escrituras simuladas. Autores, solapamientos con notas/conceptos, modo 8, sincronización, conflicto, generación de mapa, procedencia multimedia, XSS, imagen fallida, fórmulas, respuestas ocultas, catálogo/paginación y fallbacks.
- Regresiones: grupos de comentarios (29 comprobaciones), modo 8 (12), contraste/Zen (6), tablas reales y sintéticas (27). Claro/oscuro, anchos 1280/390; FT Pink conservado.
- 70 sidecars existentes leídos sin errores y sin escrituras. Auditoría: cero JSON inválidos, cero sidecars huérfanos, cero enlaces rotos en filo-base. Los cinco enlaces rotos preexistentes de las materias permanecen registrados.
- GET real: 11 acciones en las tres materias y 4 autores. Primera búsqueda explícita de Heráclito: 108 documentos, primera página de 20, sin archivos grandes omitidos, ~3.5 s en este equipo.

Comandos repetibles:

```bash
PYTHONPATH=viewer python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
python3 -B viewer/audit.py
# Con servidor 8766 y navegador Playwright CLI aislados:
UBA_TEST_ORIGIN=http://127.0.0.1:8766 node viewer/tests/run_browser_smoke.cjs /ruta/al/cli browser_authors_rich.js
```

Capturas en `output/playwright/` (ignoradas por Git). La prueba de tablas espera 200 ms después del scroll para respetar el bloqueo transitorio de hover; permite sólo lectura de API.

## Límites y continuidad

No hubo llamadas pagas de QA, cambios en notas/fuentes académicas ni modificación de caché de audio. Las fichas nuevas pertenecen al catálogo troncal. Los 12 pasajes reales y sus criterios están en `viewer/tests/fixtures/generation_editorial.json`; las salidas del proveedor se simularon y su evaluación humana permanece `pending`. El prompt reduce errores, pero sus afirmaciones pedagógicas requieren evaluación de muestras reales antes de darlas por certificadas.

La búsqueda de medios por proveedor, verificación externa de licencia y expansión de autores quedan para una decisión posterior. KaTeX y tipografías mantienen las dependencias CDN existentes y el texto sigue legible si no cargan. Las referencias se extraen de sintaxis Markdown estándar; no hay extractor universal de URLs dentro de HTML arbitrario. La sincronización entre procesos escritores mantiene el límite del primer incremento: usar un único servidor escritor; los locks no son transacciones distribuidas.

Siguiente incremento: voces y versiones de audio (T10/T11/T12), preservando el caché permanente.
