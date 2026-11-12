# Estado: mapa curricular de Filosofía

La pantalla `#/base/__estado__` muestra una cuadrícula del recorrido de Licenciatura y conserva debajo el consolidado de calificaciones. Fuente curricular: [Departamento de Filosofía, plan de estudios](https://filosofia.filo.uba.ar/node/498), Res. CS 1508/24. No representa el plan del Profesorado.

## Configuración persistente

`carrera/plan.json` es la configuración versionada, con `schema_version: 1`, título, procedencia y `groups`. Cada grupo contiene `id` estable, `title`, `description`, `required` e `items`. Cada espacio tiene `id` estable, `title`, `status` (`pending`, `in_progress`, `approved`) y `repo` opcional, que debe coincidir con el ID del catálogo del viewer. No depende de localStorage; se relee al abrir Estado. Para cambiar la estructura, elección de electivas, idiomas u orientación, editar esta configuración conservando IDs cuando se trate del mismo espacio. Los espacios sin elección son cupos, no asignaturas adicionales obligatorias. No convertir el plan tentativo en cursadas confirmadas.

La estructura inicial contiene CBC (6 requisitos), CFG básico (11) y electivo (3), CFO orientación (4) y electivo (6), dos idiomas de tres niveles y tesis. Las restricciones de seminarios, PST y orientación se explican en cada bloque; la pantalla no certifica correlatividades ni habilitaciones administrativas.

## Estado académico y notas

Las aprobaciones y cursadas son declaraciones explícitas del estudiante. El CBC conserva siete aprobaciones informadas: IPC, ICSE, Filosofía, Química, Física, Álgebra A y Análisis Matemático A. Se muestra el requisito de seis por separado; no se elimina ninguna aprobación para encajar el conteo ni se certifican equivalencias de los nombres matemáticos. Lógica y Antigua están en curso en CFG básico; Fundamentos está en curso en CFG electivo. No asignar notas numéricas desconocidas.

Las notas se proyectan desde `CALIFICACIONES.md` mediante `career_status.py`, sin espejo persistente. Un parcial o TP aprobado no aprueba la materia; cambiar `status` sólo con confirmación del estudiante. Al informar una nota, seguir [calificaciones](calificaciones.md). Los contadores superiores cuentan registros de aprobaciones, cursadas y espacios pendientes; no son porcentaje de título ni suma de requisitos acreditados.

## Presentación y navegación

El mapa completo se presenta como una tarjeta con borde azulado tenue, fondo suave y sombra; cada tramo tiene su propia tarjeta con borde y separación interna. Las materias conservan borde, sombra discreta y fondo por estado, también en tema oscuro y móvil. Tarjetas con tokens compartidos de tipografía, fondo, borde, foco y azul institucional; verde para aprobadas, azul para cursadas y neutro para pendientes. Siempre acompañar color con texto y símbolo. Notas visibles con su instancia. Tarjetas con `repo` existente abren su HOME; las demás indican que no hay repositorio asociado. Mantener encabezados de grupos, requisitos, contexto, responsive y el detalle de notas debajo. No ofrecer enlaces falsos para materias aún no incorporadas.

## Responsabilidades y verificación

`viewer/career_status.py` compone GET `/api/career-status`; `viewer/static/app.js` renderiza el mapa; `viewer/static/screens.css` define las tarjetas. Pruebas de proyección con repos temporales en `viewer/tests/test_career_status.py`; navegación, notas, temas y ancho móvil en `viewer/tests/browser_career_status.py`. QA sólo lectura, sin API paga ni escritura de datos reales.

## Jerarquía visual del recorrido

Los tres contadores superiores se distinguen por símbolo, rótulo y color (verde, azul y neutro). Cada tramo conserva su número y requisito separado, y muestra una tira decorativa con un segmento por registro según su estado. La tira no representa porcentaje de título, acreditación ni equivalencias; los textos y tarjetas siguen siendo la fuente accesible. Conservar contraste en tema oscuro y cuadrícula móvil de dos columnas.
