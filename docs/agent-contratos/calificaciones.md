# Calificaciones docentes: fuente única y edición desde Progreso

La fuente canónica de notas de cada materia es `<repo>/CALIFICACIONES.md`. Sus filas `Instancia | Tipo | Fecha | Nota | Observaciones` alimentan las tarjetas superiores de PROGRESO y el consolidado ESTADO de Carrera. Los enlaces desde TPs y Material Exámenes apuntan al mismo documento. No crear un espejo JSON de notas docentes ni copiarlas a `.meta/study_progress.json`.

## Carga futura por agentes y por el estudiante

Cuando el estudiante informe una nota real, actualizar la fila correspondiente en `CALIFICACIONES.md` de esa materia, conservando las demás filas, observaciones, enlaces y secciones. Si la instancia no existe, agregarla a esa tabla. No inventar notas, fechas ni aprobación. Las tarjetas y ESTADO se actualizan al volver a abrir sus pantallas, también si la edición se hizo directamente en Markdown; no requieren una actualización paralela.

PROGRESO permite añadir evaluaciones, editar nombre, tipo, fecha, nota y observaciones, y quitar una fila. Se aceptan notas numéricas de 0 a 10, con decimal y `/10` opcional, `Aprobado`, `Desaprobado` o `TBD`. Las fechas se guardan como `DDD DD/MM/AA` en español; el editor admite también entrada ISO y la convierte. Una fecha desconocida permanece `TBD`.

## Selección visual y celebración

El editor permite elegir Numérica, Aprobado / Desaprobado o Sin nota todavía mediante opciones de radio con foco visible. La nota numérica ofrece botones de 0 a 10, vista previa y un campo decimal; el resultado textual ofrece dos tarjetas seleccionables. Al cambiar de modalidad se conserva el borrador local de cada alternativa y sólo se envía el valor de la modalidad activa; Sin nota guarda `TBD`. Los controles se bloquean durante la escritura y se recuperan junto con el borrador si falla.

Después de un guardado exitoso de una calificación Aprobado o numérica estrictamente mayor que 7, aparece confeti local sobre la pantalla, sin sonido ni bloqueo de interacción. No se activa al abrir una nota, cambiar colores, borrar una fila ni ante errores de guardado. Se elimina al terminar o navegar; movimiento reducido conserva sólo el mensaje de éxito. El criterio festivo es independiente del umbral configurable de color y no acredita promoción.

## Colores configurables

Cada tarjeta conserva su nota visible y distingue resultado favorable, desfavorable o pendiente mediante color. «Configurar colores» define el umbral visual de las notas numéricas de 0 a 10, inicialmente 4, guardado en el propio Markdown mediante `<!-- grades-pass-mark: 4 -->`. Es una preferencia de presentación: no declara regularidad, promoción ni correlatividades. Los resultados textuales usan su categoría explícita; no se deducen desde prácticas IA.

## Persistencia y responsabilidades

`viewer/academic_grades.py` proyecta y edita la tabla sin reescribir sus secciones externas ni columnas adicionales; `static/academic_grades.js` y `screens.css` presentan las tarjetas y el editor. GET/POST `/api/academic-grades` usan el repo autorizado y revisión SHA-256, lock, escritura atómica y respaldo recuperable en `.meta/.backups/grades/`. Ante conflictos no se escribe y el formulario conserva el borrador; recargar la revisión sólo permite reintentar si esa fila no cambió. Eliminar una evaluación quita sólo su fila, nunca materiales de examen.

Las notas de práctica IA y las referencias humanas de calibración continúan en el historial de práctica con su procedencia. Una referencia de calibración no se convierte automáticamente en una calificación oficial; son objetos distintos, no fuentes alternativas de la tabla docente.

## Verificación

`test_academic_grades.py` usa repos temporales para verificar notas, fechas, configuración, conflictos, respaldo y conservación de la tabla y su contexto. `test_career_status.py` verifica la proyección compartida. `browser_organization_grades.js` intercepta escrituras y verifica tarjetas, colores, edición con conflicto, configuración y móvil, junto con Recursos y Material Exámenes; no escribe notas reales ni consume API.

## Coherencia con Inicio y parcial activo

HOME y el selector de parcial proyectan las notas desde la misma `CALIFICACIONES.md`, releída al abrir. `academic_grades.match_evaluation` sólo acepta una identidad única: nombre normalizado y tipo, o ID estructurado de TP `bloque.consigna` (por ejemplo `01.1` ↔ `TP Bloque I · consigna 1`). Nunca asociar sólo por fecha, fragmentos de título o una coincidencia ambigua. Sin correspondencia, conservar el estado conocido sin fabricar una nota.

La fecha/estado del calendario y la entrega del índice son distintos de la calificación. Cuando existe una nota canónica, HOME muestra `Calificación: …` en lugar del pendiente obsoleto del índice; preserva el estado original en los datos y no reescribe índices, material académico ni historial IA. El TP sin nota conserva `Entrega: …` y su carácter optativo si está declarado. Una fecha pasada no implica rendido, desaprobado ni aprobado.

El parcial activo explícito se conserva para repaso incluso si pasó o tiene nota. HOME indica la calificación o `Fecha pasada · Sin calificación registrada`, y explica que la elección se mantiene hasta cambiarla. Sin elección válida, el catálogo prefiere la próxima instancia sin nota; después una sin fecha y sin nota; como respaldo conserva una instancia con materiales. No crear instancias, alcance de examen ni estados de lectura por esta selección.

Regresión: `test_display_consistency.py` comprueba identidad única, ambigüedad, separación de fuentes, recarga de notas y selección predeterminada sin cambios en archivos reales.
