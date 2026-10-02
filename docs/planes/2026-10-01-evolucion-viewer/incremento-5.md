# Quinto incremento: Biblioteca, Cursada, TPs y editor de prompts

Entregado: 02/10/2026, Argentina. T19–T22 completas. Incremento 5 de 7; restan Super Guía/Zen y repaso/Carrera Filo/validación final.

## Comportamiento

BIBLIOGRAFÍA abre un catálogo local con formatos de la misma carpeta/stem agrupados por edición. Rejilla/lista, cubiertas tipográficas, títulos y acciones accesibles sin hover. Metadata editorial opcional en `.meta/library.json` permite título, autor, portada local y clasificación; no se descargan portadas ni se generan miniaturas de cientos de PDFs. Tipo, obligatoriedad, parcial, estado y formato combinan filtros; búsqueda por título/autor/tema. URL recuperable y preferencia por materia conservan filtros y vista al volver. Los tags de un fragmento no acreditan el libro completo. Autor y obligatoriedad desconocidos se informan; las fichas siguen el contrato local de material obligatorio. Índice Markdown original disponible.

CURSADA deriva sesiones de las tablas de `cursada/README.md`, deduplica por fecha/tipo, mantiene notas visibles y agrupa audios multipartes. Filtros por tipo/fecha, fechas sin partir, tema cuando existe en el recurso central y acceso a tablas/calendario originales. No modifica índices ni inventa sesiones sin recursos. Los filtros y posición se conservan al volver dentro de la SPA.

TPs muestra una tarjeta por consigna con estado declarado, fechas, modalidad y enlaces separados a enunciado/desarrollo. Corrige el parser para utilizar el destino Markdown relativo al índice, incluso cuando el rótulo parece otra ruta; admite rutas legacy, carpetas y espacios escapados. Antigua mantiene sus cuatro consignas optativas. Un archivo disponible no confirma entrega; fechas contradictorias no se corrigen por inferencia. Índice y calificaciones originales siguen accesibles.

PROMPTS ofrece edición guiada y JSON avanzado para ocho funciones: acciones/política de comentarios, conceptos, preguntas/evaluación, Super Guía, aprendizaje, entrenamiento y Audio. Inventario por materia/ámbito, fuente y configuración efectiva respetando el merge real de cada loader. JSON, esquema, IDs y placeholders se validan antes de revisar el diff y confirmar. Preview local no escribe ni consume API; exige la revisión actual. Guardado atómico bajo lock, SHA, respaldo exacto y conflicto 409 conservando borrador. Restaurar carga un borrador y luego crea revisión nueva. `config_version` aumenta; `version` conserva el significado del esquema. Ajustes Audio comparte esta persistencia. Overrides de entorno de Audio se muestran y bloquean un guardado que no tendría efecto.

Muestras de comentarios requieren fragmento, configuración guardada vigente y botón explícito con consumo visible; no persisten anotaciones. Audio conserva su panel de muestras. Las demás funciones disponen de preview local y se generan/evalúan desde su flujo habitual. Los prompts Markdown de transcripción/clase permanecen en el listado original; no se incorpora un editor arbitrario de archivos. Borradores sobreviven a navegación SPA, no a recarga completa.

Guardar configuración no borra ni regenera audio, preguntas, guías o anotaciones. En audio existente con preferencias distintas permanece la elección **Usar audio existente / Generar con nuevos ajustes / Cancelar**; sólo Generar inicia una nueva versión.

## Verificación

- 143 pruebas Python y 48 JavaScript, todas aprobadas. Los 13 casos nuevos cubren catálogo, formatos, privacidad de rutas, sesiones, TPs, merge real, validación, conflicto, respaldo/restauración, ajustes Audio y HTTP con proveedor simulado.
- `browser_increment5.js`: 47 comprobaciones. Catálogos reales en lectura; configuración y proveedor interceptados. Filtros combinados/Atrás, vista persistida, sesiones, notas, tabla original, consignas optativas, borrador ante conflicto, restauración y muestra saneada; cuatro pantallas en claro/oscuro a 1280/390 px.
- Regresiones: audio/versiones (23), organización (40), autores/contenido rico (45), tablas/Markdown/HOME (27). Ninguna llamada paga ni Whisper durante QA.
- Sintaxis Python/JavaScript, diff y auditoría. Cero JSON inválidos y sidecars huérfanos; permanecen los cinco enlaces rotos anteriores de las materias, ninguno en filo-base.
- 712 archivos reales de audio y prompts comparados contra snapshot SHA previo, sin cambios; pruebas de escritura en temporales o interceptadas. Servidor principal reiniciado y 16 endpoints de catálogo / 37 configuraciones efectivos verificados en lectura. Sin migración de bibliografía, índices, anotaciones, calificaciones o historial.

## Archivos principales

Backend: `library.py`, `coursework.py`, `prompt_config.py`, `config_store.py`, `home.py`, `audio_settings.py`, `serve.py` y loaders de generación/aprendizaje/entrenamiento/preguntas/Super Guía. Frontend: `library_ui.js`, `coursework_ui.js`, `prompt_config_ui.js`, `app.js`, `index.html`, `ui.css`. Pruebas: `test_increment5.py`, `browser_increment5.js` y adaptación de la prueba de tablas a Ver todo de HOME.

Reversión de presentación: abrir índices y carpetas originales. Reversión de configuración: cargar respaldo, revisar y confirmar una nueva revisión. No retirar fuentes ni borrar cachés.
