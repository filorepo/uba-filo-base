# Cronograma visual

## Fuente y límites

`CRONOGRAMA.md` de cada materia es la fuente canónica. La ruta histórica abre una proyección HTML de solo lectura en `schedule_ui.js`, con estilos acotados en `schedule.css`. No escribe archivos, no agrega metadata, no consume API ni modifica Calificaciones. La fuente completa permanece accesible como texto desplegable y enlace directo. Un error HTTP muestra el error del shell; no se fabrica un cronograma vacío.

## Modelo estandarizado compatible

Versión conceptual 1: documento con título y secuencia ordenada de bloques de contexto y grupos. Cada grupo conserva su encabezado, columnas y filas originales. Cada celda conserva el HTML sanitizado del Markdown, incluidos enlaces, notas, saltos, énfasis, estados y rangos de lectura. No se deduplican entradas de secciones diferentes ni se infiere aprobación, asistencia o cumplimiento.

- Horario semanal: columnas `Día`, `Horario`, `Tipo`, `Aula`, `Observaciones`. Una fila es un horario recurrente; no se expande a fechas.
- Eventos: una columna `Fecha`, `Fecha …` o `Inicio`; título preferido `Instancia`, `Tema`, `Tema y materiales`, `Actividad` o `Tipo`; todas las otras columnas se conservan como campos rotulados. Las columnas adicionales son válidas.
- Fecha: el texto original siempre se presenta completo. Solo una fecha única válida `DDD DD/MM/AA` o `DDD DD/MM/AAAA` recibe un atributo ISO `datetime`. Los años de dos dígitos pertenecen al siglo XXI. Rangos, fechas parciales, alternativas, calificaciones de incertidumbre y fechas inválidas permanecen texto, sin adivinar año, límites ni estado. No se usa la fecha actual para declarar tareas vencidas.
- Tablas no reconocidas o filas irregulares: conservar tabla original, sin descartar celdas.
- Contexto: párrafos, listas, encabezados, avisos de clase no dictada, tentatividad y fuentes se mantienen en su posición. Los encabezados y notas fuera de las tablas siguen aplicándose a sus grupos.

Para cronogramas futuros preferir esos encabezados, fechas visibles conforme a AGENTS y columnas explícitas de notas/fuentes. Este contrato no autoriza migrar cronogramas existentes. `examenes/fechas.md` sigue siendo la fuente independiente del calendario HOME.

## Presentación y regresión

Agenda inicial con horarios en tarjetas y entradas por sección, sin reordenar cronología ni perder contexto. Botones Agenda/Tablas con estado accesible; tablas con encabezados completos y desplazamiento horizontal dentro de su propio contenedor. El resumen cuenta filas, no eventos únicos. Claro/oscuro usan tokens del viewer; móvil apila fechas y campos. Cambiar vista no escribe preferencias ni datos académicos.

QA: `node --test viewer/tests/schedule_model.test.cjs` y fixture aislado `viewer/tests/browser_schedule.js` mediante el runner Playwright CLI del repositorio. Bloquear escrituras HTTP durante QA. La integración usa `openOrganization`, cancela resultados obsoletos y respeta salida de lector/audio.
