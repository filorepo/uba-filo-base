# Investigación y evidencias del plan

Este anexo separa observaciones del producto, evidencia externa e hipótesis. Las propuestas están diseñadas para el uso que describió Juan. La literatura respalda mecanismos de aprendizaje; no demuestra que esta implementación concreta mejore sus parciales.

## Evidencia del código y del uso actual

Rutas relativas a uba-filo-base. Las líneas corresponden al checkout inspeccionado y pueden desplazarse; buscar también por el símbolo indicado.

| Ref. | Archivo y ubicación | Comprobación |
| --- | --- | --- |
| C01 | [annotations.js](../../../viewer/static/annotations.js), buildTextMap 114, captureRange 176, findQuoteOffset 197 | Anclas por quote/prefix/suffix, mapa que excluye UI; repetidos resueltos por puntaje |
| C02 | annotations.js, matchingHighlight 288 y removeHighlight 1323 | El borrado requiere igualdad de los tres campos de ancla; no utiliza intersección de rangos |
| C03 | annotations.js, loadPrompts 1259; [generate.py](../../../viewer/generate.py), MAX_ITEMS | Cinco acciones visibles frente a seis admitidas en servidor |
| C04 | [serve.py](../../../viewer/serve.py), _clean_annotation 412, save_annotations 440 | El servidor admite highlight/comment/concept, descarta campos no reconocidos y escribe un snapshot completo |
| C05 | annotations.js, persist 1285, saveComment 1341, setCommentsView 1527 | Cada comentario tiene ID; modo 8 ordena por aparición y conserva los nodos del libro |
| C06 | [comment_audio.py](../../../viewer/comment_audio.py), comment_audio_source | Audio de comentarios serializado por separado; hoy sin tipos, títulos ni orden explícito de grupo |
| C07 | [read_aloud.py](../../../viewer/read_aloud.py), _config 45, markdown_to_speech_text 82, _prepare_manifest 198 | Configuración de voz, limpieza con regex y caché permanente por ruta |
| C08 | [study.js](../../../viewer/static/study.js), renderProgress 872 | Historial completo en orden inverso del array; estadísticas de notas independientes del avance de lectura |
| C09 | [reading_list.py](../../../viewer/reading_list.py) y [contrato de lecturas](../../agent-contratos/lecturas-parcial.md) | Seis estados autoevaluados; progreso por path compartido entre parciales; faltantes path=null |
| C10 | [app.js](../../../viewer/static/app.js), openSuperGuide 1583, openExamenes 2293, openCursada 2853 | Montaje actual de las pantallas y de un único lector |
| C11 | app.js, openFile, rama HTML aproximadamente 3325 | Iframe del HTML personalizado; en la rama inspeccionada no se asigna sandbox |
| C12 | [home.py](../../../viewer/home.py), parse_tps_md 805 | Parser de Path actualmente extrae el texto del enlace; el destino real necesita una convención inequívoca |
| C13 | [index.html](../../../viewer/static/index.html), settings-tabs 366 | Ajustes tiene General y Tags; falta tab Audio |
| C14 | [learning.py](../../../viewer/learning.py), [training.py](../../../viewer/training.py) y sus contratos | Repaso, ayuda declarada, perfiles, simulacros, OCR y comprensión oral ya implementados |

Las modificaciones previas incluían docs/agent-contratos/examenes-ejemplo.md, viewer-generate.md, prompts/EXAMPLE_EXAM_PROMPT.md, templates/TEMPLATE_VIEWER_GENERATE.json, viewer/README.md, generate.py, home.py, annotations.js, app.js, index.html y style.css, además de bytecode y dos carpetas nuevas de caché TTS. Son contexto de trabajo, no cambios realizados por este plan.

### Inspección de interfaz

Se abrió el cuadro sinóptico solicitado, HOME, EXÁMENES, Super Guía, CURSADA, BIBLIOGRAFÍA y una ficha de Heráclito con modo 8. Se inspeccionaron vistas estrechas y de escritorio en el navegador integrado. No equivale a una matriz completa de móvil, todos los temas y todos los navegadores.

- **Cuadro sinóptico:** tiene buscador, ramas plegables, impresión y una versión Markdown. Es un ejemplo real de recurso transversal, no solamente resumen de un libro. Su contenido menciona un corte de materiales de septiembre; no extrapolar ese alcance al siguiente parcial.
- **HOME:** el bloque «Estudiar con un propósito» domina el primer pantallazo; el resto obliga a desplazarse. Aparecen TPs, evaluaciones, fichas, anotaciones y calendario. La oportunidad es jerarquizar continuidad, no sumar otra gran tarjeta de recomendaciones.
- **EXÁMENES:** ejemplos históricos preceden a la tabla con contenido por instancia. Coincide con la fricción relatada por el usuario.
- **Super Guía:** documento muy largo, índice y metadatos antes de preguntas; el sistema ya muestra aviso de fuentes cambiadas. Ese aviso es evidencia de vigencia pendiente, no prueba de que todas las respuestas sean incorrectas.
- **CURSADA:** listas de recursos por fila útiles, pero fechas estrechas pueden partirse; abundan rótulos genéricos «apunte», «audio», «notas.md». Mejorar títulos y agrupar por sesión permite escanear sin tocar archivos.
- **BIBLIOGRAFÍA:** notas sobre implementación y preview ocupan una zona de consulta académica. Catálogo visual y documentación técnica deben tener destinos distintos.
- **Modo 8:** un comentario inicial ya contiene un mapa amplio de Heráclito. Esto confirma el uso del comentario como documento de estudio asociado; no imponer límites breves a lo que el usuario pega.

### Muestreo académico de Super Guía

Hallazgo localizado en Antigua, super_guia/README.md, línea 440: una pregunta llama A a fragmentos y B a testimonia. La ficha bibliografia/teorico-practico/ficha_de_clase_fuentes_2c_2026.md, líneas 19 y 245, distingue A como testimonios, B como fragmentos y C como imitaciones. La misma pregunta aparece en .meta/super_guia.json.

Esto prueba **un error de premisa en una consigna**, no una tasa de error de toda la guía. Debe corregirse conjuntamente pregunta, clave relacionada y checkpoint en una futura tarea, conservando el historial y señalando posibles evaluaciones afectadas para revisión; nunca recalificar intentos pasados silenciosamente. T23 incluye este caso como prueba editorial.

### Inventario y línea base

| Materia | Archivos auditados | Markdown | Enlaces locales | Rotos |
| --- | ---: | ---: | ---: | ---: |
| Antigua | 1.185 | 201 | 3.199 | 1 |
| Lógica | 422 | 68 | 514 | 2 |
| Fundamentos | 1.243 | 151 | 2.044 | 2 |

Anotaciones: Antigua 48 sidecars / 616 comentarios / 777 resaltados / 2.403 conceptos; Lógica 6 / 77 / 30 / 0; Fundamentos 16 / 78 / 198 / 1.505. Cuatro anclas de Antigua contienen más de un comentario con exactamente quote/prefix/suffix iguales. El conteo no valida la calidad de cada anotación ni su reanclaje visual.

Auditoría actual: una imagen OCR ausente de Parménides, dos links a gamut_cap02.md inexistente y dos rutas relativas incorrectas a Ion desde una clase de Fundamentos. audit.py sólo cubre sus clases de referencia documentadas; no valida todo HTML, URLs externas, anclas ni doctrina.

Ejecuciones realizadas en esta entrega:

~~~sh
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=viewer python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
PYTHONDONTWRITEBYTECODE=1 python3 viewer/audit.py
~~~

Resultado: **78 pruebas Python, 38 pruebas JavaScript, todas correctas**. La auditoría conserva cinco roturas preexistentes. No hubo pruebas pagas de proveedores, regeneraciones ni cambios en materias. No se afirma una verificación exhaustiva de navegador.

## Investigación de aprendizaje y decisiones derivadas

### Recuperar una idea además de releerla

Karpicke y Blunt compararon recuperación activa con estudio elaborativo mediante mapas conceptuales y encontraron ventajas de recuperación en sus condiciones experimentales, incluidas preguntas de comprensión e inferencia. Esto no demuestra que todo mapa sea inútil ni valida una aplicación concreta. [Artículo de 2011, copia del laboratorio de los autores](https://learninglab.psych.purdue.edu/downloads/2011/2011_Karpicke_Blunt_Science.pdf).

**Inferencia de producto:** una explicación excelente gana valor si el estudiante puede ocultarla, intentar reconstruirla y volver a la fuente. Ofrecer ese paso en comentarios seleccionados, sin interrumpir por defecto la escucha ni agregar ejercicios obligatorios a cada párrafo.

### Espaciar sin inventar dominio

La síntesis de Cepeda y colaboradores estudia la distribución de la práctica y muestra que sus efectos dependen, entre otros factores, del intervalo de retención. No proporciona una fórmula universal de calendario para esta carrera. [Artículo de 2006](https://augmentingcognition.com/assets/Cepeda2006.pdf).

**Inferencia de producto:** reutilizar el repaso configurable existente para dudas o errores que el usuario elija. Mostrar «volver a intentar» y la fecha de última práctica; no presentar el cálculo heurístico como probabilidad de recordar o aprobar. Los intervalos iniciales son decisiones de producto ajustables.

### Multimedia explicativa

Mayer presenta un marco de capacidad limitada y procesamiento activo con principios de diseño multimedia. La pertinencia, organización y coordinación de palabras e imágenes importan; agregar elementos decorativos no es un objetivo pedagógico en sí. [Revisión del autor, 2024](https://link.springer.com/article/10.1007/s10648-023-09842-1).

**Inferencia de producto:** usar un diagrama para mostrar relaciones, una tabla para comparar dimensiones, una imagen para un objeto o fuente visual pertinente y un video para una explicación complementaria con tramo indicado. No obligar a que todo comentario contenga todos los formatos. Su cercanía al pasaje responde además a la experiencia reportada por Juan.

### Qué medir en un piloto personal

Después de cada incremento, realizar cinco sesiones reales antes de otra gran ampliación. Registrar voluntariamente: facilidad para encontrar el siguiente material, interrupciones del audio, comentarios que se vuelven a consultar y confusiones que se pudieron explicar después. En un pequeño conjunto de ideas, comparar una respuesta inicial y otra diferida con condiciones similares. La comparación es exploratoria: no atribuir causalmente una mejora de nota a una función ni tratar cinco sesiones como experimento controlado.

Para decidir si conservar una función, priorizar: ¿Juan la usa por iniciativa propia?, ¿reduce acciones para volver al texto?, ¿ayuda a explicar una distinción con fuente?, ¿añade fricción? Una función poco usada se oculta o simplifica; no se compensa con notificaciones insistentes.

## Investigación de voces

Configuración local comprobada: modelo gpt-4o-mini-tts-2025-12-15, voz cedar, velocidad de generación 1.0. Las variables de entorno pueden prevalecer sobre el archivo; este análisis no inspeccionó secretos ni asegura que el proceso vivo no tenga overrides.

La documentación consultada lista 13 voces: alloy, ash, ballad, coral, echo, fable, nova, onyx, sage, shimmer, verse, marin y cedar. Recomienda marin o cedar por calidad e indica que las voces están optimizadas para inglés. Permite orientar entonación, tono y otros rasgos mediante instrucciones. No aporta una clasificación que demuestre cuál maximiza atención al estudiar Filosofía en español. [Guía oficial de texto a voz](https://developers.openai.com/api/docs/guides/text-to-speech).

El endpoint admite el snapshot actual, instrucciones y speed entre 0.25 y 4.0; el input tiene límite de 4.096 caracteres. Esto no debe confundirse con playbackRate del reproductor. [Referencia oficial de Speech](https://developers.openai.com/api/reference/cli/resources/audio/subresources/speech/methods/create).

| Candidato | Papel en la comparación | Qué se puede afirmar |
| --- | --- | --- |
| cedar | Control, ya valorado por Juan | Es la voz configurada y una de las recomendadas oficialmente |
| marin | Primera alternativa | Recomendación oficial de calidad, pendiente de preferencia personal en español |
| onyx | Candidato a probar con perfil de tono grave | La compatibilidad está documentada; la gravedad y el engagement deben escucharse |
| ash | Contraste adicional de timbre | Candidato de exploración, sin ventaja pedagógica establecida |
| fable | Reserva para segunda ronda narrativa | No prometer storytelling por el nombre de la voz |

Protocolo propuesto: un mismo fragmento de 45–60 segundos escrito para la prueba, con nombres griegos, una negación y una distinción conceptual. Primera ronda: cuatro voces con idénticas instrucciones y speed 1.0, reproducción 1×, orden aleatorio y nombres ocultos. Juan puntúa claridad, comodidad, atención y pronunciación de 1 a 5. Segunda ronda: las dos preferidas durante 8–10 minutos con un perfil sobrio y otro narrativo, comprobando fatiga y recuerdo de dos ideas. No llamar esto un ensayo científico ni afirmar que grave equivale a mejor.

La implementación conserva cedar por defecto hasta una elección explícita. Las muestras se generan sólo al pulsar una acción con consumo visible y se cachean por texto/configuración. Esta auditoría no produjo ni escuchó muestras; su resultado es una selección razonada de candidatos y un procedimiento.

## Fuentes técnicas y editoriales

- El patrón de tabs del W3C define roles y navegación de teclado. Aplicarlo a parciales y ajustes, con activación manual si el panel requiere carga perceptible. [WAI ARIA Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).
- La especificación de anotaciones diferencia selectores por cita y por posición; sirve de referencia para anclas con contexto, sin imponer una migración completa al estándar. [Web Annotation Data Model](https://www.w3.org/TR/annotation-model/).
- El aislamiento de HTML debe considerar sandbox y origen. Combinar scripts y mismo origen en contenido no confiable puede anular protecciones. [MDN iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe).
- WCAG contempla tamaño mínimo de objetivos de 24 CSS px con excepciones y reglas de separación. La propuesta usa 44 px como objetivo cómodo para acciones principales, sin atribuir ese número al mínimo AA. [W3C Target Size Minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).

Para las primeras fichas de autores se consultaron entradas especializadas. Son respaldo editorial general; la interpretación exigida por la materia debe seguir fuentes de cátedra. La enciclopedia es fuente académica secundaria, no testimonio antiguo:

- [Heráclito](https://plato.stanford.edu/entries/heraclitus/): cuidar transmisión fragmentaria y evitar reducir toda su filosofía a un eslogan sobre cambio.
- [Sócrates](https://plato.stanford.edu/entries/socrates/): distinguir personaje de las fuentes y reconstrucción histórica.
- [Platón](https://plato.stanford.edu/entries/plato/): distinguir autor, interlocutores y problemas de atribución doctrinal en diálogos.
- [Aristóteles](https://plato.stanford.edu/entries/aristotle/): orientar por obras y problemas, sin presentar una ficha breve como cobertura total de su pensamiento.

No se propone regenerar fichas al abrir un documento. Sus contenidos se revisan y versionan una vez; una corrección explícita actualiza la referencia canónica.
