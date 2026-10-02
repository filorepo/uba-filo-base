# Implementación: primer incremento

> Documento histórico de esta entrega. Para actualizaciones futuras seguir [mantenimiento vigente](../../agent-contratos/mantenimiento-viewer.md) y AGENTS; las correcciones de UX posteriores sustituyen las decisiones de interfaz de los incrementos.

Fecha: 01/10/2026. Alcance: base de T00/T01/T02/T03/T05/T06. El resto del plan sigue pendiente; esta entrega no implementa todavía autores sintéticos, Recursos, nuevas voces, progreso académico, Super Guía, bibliografía ni skin de cuaderno.

## Comportamiento disponible

- Comentarios de una misma selección comparten una marca. El popup muestra contador, títulos y etiquetas, permite elegir la nota, abrirla con **Leer en modo 8**, editarla y **Agregar otro** sin recuperar la selección del navegador. Eliminar una nota conserva las demás. Enter o espacio sobre una marca personal abre el popup. En superposiciones, las marcas ancestro aportan sus grupos al selector.
- Cada comentario admite título, etiquetas, orden y **Apertura del documento**. Sólo puede existir una apertura; guardar otra desfija la anterior. Las notas generadas usan el mismo editor y registran autoría IA y la acción que las produjo.
- Modo **8**: apertura primero, notas por ubicación y orden, anclas ambiguas al final, filtro de etiquetas con contador y **Limpiar**. Conserva los nodos originales y posiciones separadas. Entrar/salir sin recorrer notas restaura el scroll original; recorrerlas vuelve al pasaje correspondiente al grupo.
- **Quitar de la selección** sustrae el intervalo de todos los highlights afectados. Conserva extremos, IDs y notas; el segundo fragmento de una división recibe ID nuevo y `parent_id`. **Quitar resaltado completo** está disponible cuando la selección intersecta una sola marca.
- **Generar** muestra todas las acciones configuradas, incluidas las seis actuales. El menú de selección se envuelve para caber en pantallas angostas.

## Persistencia y recuperación

`viewer/annotation_store.py` centraliza lectura, validación y escritura. GET devuelve SHA-256 de los bytes actuales. PUT exige `base_revision`; una revisión vieja recibe 409. Una lista inválida, IDs duplicados, un grupo con distintas anclas, más de una apertura, JSON corrupto o versión futura producen error sin reemplazar el archivo. Los campos adicionales se conservan al guardar.

La lectura de v1 proyecta grupos deterministas sin escribir. El primer guardado explícito del documento escribe v2 y respalda los bytes originales, incluidos CRLF, en `.meta/.backups/annotations/<hash-de-ruta>/<revision>.json`. Guardar una lista vacía válida deja un sidecar v2 vacío: no borra el archivo. Para recuperar un respaldo, detener el servidor escritor, comparar ambos archivos y restaurar el respaldo elegido mediante reemplazo atómico; no mezclar restauración con pestañas que mantienen revisiones antiguas.

Los conflictos de comentarios conservan todos los campos del borrador. **Cargar versión actual para comparar** actualiza la revisión y muestra el comentario guardado sin reemplazar el borrador. Requiere revisión humana antes del siguiente guardado; no hay reintento automático. El generador CLI de conceptos participa del mismo contrato y se detiene si hubo una edición durante la generación. Sus checkpoints ahora utilizan temporales únicos.

Los locks coordinan hilos de un mismo proceso. Usar un único servidor escritor; el hash detecta cambios externos ya observables, pero no garantiza una transacción distribuida con otro proceso/editor que escriba entre la comprobación final y el reemplazo.

## Audio de comentarios

La proyección del backend ordena apertura/posición/orden/fecha/ID y devuelve `comment_ids` y hash. El frontend envía sus IDs y el servidor rechaza diferencias de proyección. Un filtro activo deshabilita audio y explica cómo recuperar la lectura completa. El manifiesto existente se compara con el texto hablado actual antes de reproducir: una grabación anterior permanece intacta y produce un aviso, sin regeneración paga ni sincronización engañosa.

La generación explícita de una nueva versión y el selector de voces corresponden a T11 y siguen pendientes. Este incremento no elimina ningún MP3, manifiesto ni timestamp.

## Verificación

- 84 tests Python y 42 tests JavaScript.
- Fixtures temporales de v1/v2, respaldo exacto, corrupción, conflictos, grupos, etiquetas, apertura, 300 anotaciones, eliminación parcial y citas repetidas.
- Prueba aislada `browser_annotation_groups.js`: guardados simulados, ningún POST de IA permitido; controles de comentarios, borrador, filtros, resaltados, seis acciones, teclado, temas y anchos 1280/390.
- Regresión `browser_zen_comments.js`: contraste superior a 4.5:1 en claro/oscuro, normal/Zen; FT Pink conservado.
- Regresión existente `browser_comments_view.js`: intercambio y restauración de nodos, scroll de ambas vistas y navegación.
- Lectura de los 70 sidecars existentes: cero errores de validación y ninguna escritura.
- Auditoría: cero JSON inválidos y cero sidecars huérfanos; siguen los cinco enlaces rotos de contenido registrados antes del incremento.

Para repetir la prueba de navegador con un servidor aislado:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -B viewer/serve.py --port 8766 --no-open
# En una sesión Playwright CLI aislada ya abierta:
UBA_TEST_ORIGIN=http://127.0.0.1:8766 node viewer/tests/run_browser_smoke.cjs /ruta/al/playwright_cli.sh browser_annotation_groups.js
```

Las capturas del editor viven en `output/playwright/comment-editor-<tema>-<ancho>.png`; son artefactos de QA ignorados por Git. La prueba no certifica ausencia de flashes de GPU durante todas las combinaciones de scroll/audio, ni rendimiento de todos los libros grandes. T04 mantiene esa investigación específica. Tampoco prueba integración con IA paga.

## Pendientes dentro de estos bloques

El alcance disponible está descrito arriba; no se declaran cerradas todas las condiciones ampliadas de cada tarea. Quedan selección de un highlight completo entre varias marcas, controles Subir/Bajar en lugar de orden numérico, recuperación del borrador si se cierra voluntariamente un editor con error, pruebas de audio activo durante cada operación, comparación académica de salidas y mediciones de rendimiento de libros extensos. La coincidencia backend/frontend de proyección se protege con rechazo explícito si difieren sus renderizadores, sin asumir offsets equivalentes.
