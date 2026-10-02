# Cuarto incremento: Recursos, parciales, progreso, HOME y TODO

Entregado: 02/10/2026, Argentina. Alcance: T13–T18, incluyendo actividad local opcional. Incremento 4 de los 7 acordados; restan 3: biblioteca/Cursada/TPs/prompts, Super Guía/Zen y repaso/Carrera Filo/validación.

## Comportamiento

RECURSOS reemplaza el rótulo Resúmenes sin renombrar carpetas ni perder URLs. Descubre materiales del índice y de `resumenes/`; abrir no crea catálogo. Filtros por tipo/tema/parcial. Alta revisada: registrar un archivo existente, crear Markdown vacío o importar hasta 5 MiB bajo `resumenes/`. Confirmación explícita, sin IA ni sobrescritura. Catálogo con revisión SHA-256, respaldo y recarga conservando formulario.

HTML conserva el original y usa una proyección en iframe aislado. Se permiten scripts del paquete e impresión, sin acceso al origen del visor; CSP bloquea fetch, objetos, frames y formularios. Assets locales quedan restringidos al paquete. Los enlaces al documento padre pasan por contentWindow, tipo y lista de fuentes validada por el servidor. Las APIs rechazan origen opaco y cargas como imagen/script/iframe fuera de las rutas del recurso; POST/PUT opacos cierran la conexión sin procesar su cuerpo. El cuadro sinóptico real conserva búsqueda, plegado y alternativa Markdown. La elección de sandbox y CSP se comprobó con la [documentación de iframe de MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) y [connect-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src). No se promete impedir cualquier navegación propia maliciosa de un HTML arbitrario.

EXÁMENES abre Lecturas del parcial elegido y ofrece Práctica, Recursos y Ejemplos/devoluciones como paneles separados. Selección por materia, URL estable, Atrás y tabs con flechas/foco. Reutiliza manifiestos, tags, fragmentos, fechas y motores de práctica existentes. No inventa lecturas obligatorias, fechas ni alcance de preguntas.

PROGRESO diferencia estados personales de cobertura obligatoria. Un porcentaje requiere obligatoriedad, alcance confirmado y procedencia; faltantes/omitidos permanecen en el denominador. Los recortes tienen estado propio, sin heredar el del documento. Datos existentes sin confirmación se muestran como desconocidos. Historial de diez por página, orden por última respuesta y creación/ID; filtros por modalidad/ayuda, página ajustada y notas null ausentes. Los agregados completos de práctica se identifican como de la materia cuando no hay correspondencia explícita con el parcial. Preparación/simulacros sigue disponible en un panel plegado.

HOME muestra Continuar, parcial activo, Ahora, Recursos, próximos exámenes/entregas y guardados. Fichas, anotaciones y calendario completo quedan detrás de Ver todo. Continuar guarda ruta real, modo y posición local, sin depender de actividad; Escuchar requiere click y sólo retoma el tiempo si coincide la generación elegida. Quitar referencia permite abandonar un documento eliminado. Se retira el bloque dominante «Estudiar con propósito» y se conservan los motores existentes.

TODO permite elegir manualmente hasta tres tareas Ahora por materia. Un comentario Duda ofrece Guardar como tarea: borrador editable, cancelar sin escritura y guardar con revisión. El enlace conserva el ID del comentario y vuelve a la fuente; una nota eliminada o sin ancla informa el problema. Completar conserva descripción y sublistas. Revisiones protegen tanto TODO como Ahora, con respaldo; títulos repetidos no transfieren una selección al borrar/editar otro ítem. Las colecciones de rangos no se introducen en esta entrega; el marcado de parciales conserva su almacenamiento previo.

Ajustes → Actividad ofrece opt-in local, inicialmente apagado. Eventos por materia/mes con IDs idempotentes, lotes acotados y validación de timestamps/intervalos. Deduplica presencia y reloj de audio entre pestañas; cobertura distingue generación/parte y reescuchas. Saltos no acreditan el tramo saltado. No guarda cuerpos de libros/respuestas ni cambia estados a Leído/Aprendido. Exportar o borrar actividad no toca preguntas. Son observaciones aproximadas: no indican atención ni comprensión. Cola en memoria y envío best effort; un cierre abrupto o almacenamiento lleno puede perder los últimos intervalos. No constituye un registro contable de tiempo.

La regla de audio permanece: ajustes distintos preguntan **Usar audio existente / Generar con nuevos ajustes / Cancelar**. Usar existente y guardar preferencias no regeneran. No se habilita audio de comentarios filtrados ni borrado de versiones desde la UI.

## Verificación

- **130 pruebas Python**: catálogo, importación, traversal, CSP/assets/fuentes, HTTP real con temporales (incluye importación mayor de 2 MB), conflicto 409 y origen/cargas aisladas 403; cobertura 4/10 con faltantes/omitidos, recortes independientes, TODO anidado/títulos repetidos/revisión/captura Duda, actividad apagada/idempotencia/intervalos solapados/seek/reescucha/exportación y borrado acotado. Incluye todas las regresiones anteriores.
- **48 pruebas JavaScript**: historial 10+1, fechas de respuesta, null y clamp de filtros; suites previas de alineación, seek, scroll, foco y anotaciones.
- `browser_organization.js`: flujo completo con APIs de escritura interceptadas; filtro compartido, alta revisada, parciales/Atrás/flechas/foco, historial, Duda/cancelación/conflicto/recarga/enlace a fuente, Ahora, HOME, opt-in y cuatro pantallas a 1280/390 px.
- `browser_resource_html.js`: 13 comprobaciones sobre el cuadro real servido sin modificar sus archivos. Búsqueda, plegado, aislamiento del padre/fetch, rechazo de mensaje fuera de fuentes, fallback y ancho móvil. La impresión se verifica con stub y eventos antes/después de imprimir; no se abrió el diálogo nativo ni se calificó un PDF impreso.
- Regresiones navegador: audio/versiones **23**, autores/contenido rico **45**, listas de lectura **19**, contraste y Zen **6**. Proveedor, generaciones nuevas y escrituras simulados; ninguna llamada paga ni Whisper real sobre bibliografía.
- Sintaxis Python/JS, `git diff --check` y auditoría: cero JSON inválidos/sidecars huérfanos. Permanecen los cinco enlaces rotos preexistentes de las materias; ninguno en filo-base.

Comandos repetibles:

```bash
PYTHONPATH=viewer python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
python3 -B viewer/audit.py
UBA_TEST_ORIGIN=http://127.0.0.1:8766 node viewer/tests/run_browser_smoke.cjs /ruta/al/cli browser_organization.js
UBA_TEST_ORIGIN=http://127.0.0.1:8766 node viewer/tests/run_browser_smoke.cjs /ruta/al/cli browser_resource_html.js
```

No se curaron requisitos académicos reales para fabricar porcentajes; su confirmación requiere fuentes. Tampoco se hicieron pruebas longitudinales de actividad o de utilidad pedagógica. Las preferencias de audio, los libros, las preguntas y sus caches se preservan.

Verificación final en el servidor actualizado de 8765: Recursos, Exámenes, TODO y Actividad respondieron en Antigua, Fundamentos, Lógica y base. Antigua conserva 47 filas del primer parcial; Progreso abrió con alcance desconocido visible y sin excepciones. Actividad continúa apagada. Los **683 archivos reales de caché** conservaron sus hashes. Revisión visual de Recursos en oscuro/1280 y claro/390, sin desborde y con botones de al menos 44 px. El servidor habitual queda actualizado; recargar el visor incorpora la entrega.
