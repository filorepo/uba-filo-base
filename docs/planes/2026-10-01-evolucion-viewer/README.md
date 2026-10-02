# Plan de evolución de UBA Filosofía

Estado de ejecución: [primer incremento](implementacion.md), [segundo incremento](incremento-2.md), [tercer incremento](incremento-3.md), [cuarto incremento](incremento-4.md), [quinto incremento](incremento-5.md), [sexto incremento](incremento-6.md) y [séptimo incremento](incremento-7.md) implementados y verificados. Secuencia completada: **7 de 7; no quedan incrementos de implementación**. La preferencia de voz y la utilidad sostenida de los pilotos requieren uso personal.

Fecha de referencia: **1 de octubre de 2026, Argentina**. Estado: **especificación base con ejecución registrada por incremento**. Destinatario: agentes ejecutores de menor capacidad, con tareas acotadas y revisión al cerrar cada etapa.

La decisión central es hacer del documento abierto el centro del estudio. El texto, sus explicaciones, los comentarios, los conceptos y el audio deben permanecer a una tecla de distancia. Las pantallas de organización deben ayudar a volver a ese punto rápidamente. La evolución propuesta conserva la aplicación local, los archivos Markdown, la identidad visual y el flujo Zen con audio.

Este documento y sus tres anexos forman una única especificación. No entregar a un agente solamente el resumen de prioridades.

| Documento | Uso |
| --- | --- |
| [Este plan](README.md) | Diagnóstico, decisiones, prioridades y cobertura del pedido |
| [Especificaciones](especificaciones.md) | Comportamiento, modelos de datos, API, migraciones, prompts y casos límite |
| [Tareas ejecutables](tareas.md) | Unidades de trabajo, archivos, pasos, dependencias, pruebas y entrega |
| [Investigación y evidencias](investigacion.md) | Fuentes, hallazgos verificables, propuestas pedagógicas y límites |

## Qué conservar y qué cambiar

1. **Conservar y potenciar:** comentarios, tecla 8, conceptos, lectura oral y Zen. No introducir una pantalla obligatoria entre el libro y su ayuda.
2. **Reformular:** Resúmenes pasa a **Recursos**. Aloja cuadros sinópticos, comparaciones, mapas, líneas de tiempo y otros materiales transversales, incluidos HTML personalizados. Los resúmenes de un documento siguen funcionando como comentarios de apertura o como recursos existentes.
3. **Convertir en infraestructura compartida:** una ficha canónica de cada autor, editable desde cualquier aparición o desde Carrera Filo, produce comentarios sintéticos en todos los documentos aplicables.
4. **Simplificar:** retirar «Estudiar con un propósito» de HOME y PROGRESO. Preservar sus datos y motores de práctica; llevar sus funciones útiles al contexto del parcial, del comentario o de una dificultad concreta.
5. **Reorientar:** EXÁMENES abre el parcial elegido y sus lecturas; los modelos históricos quedan en una sección secundaria. BIBLIOGRAFÍA se vuelve un catálogo visual filtrable. HOME prioriza continuar lo que se estaba estudiando.
6. **Corregir antes de ampliar:** pérdida por escrituras concurrentes, borrado de resaltados, inconsistencia del menú Generar, diagnóstico de parpadeos y premisas incorrectas de la Super Guía.

## Lo que muestra la aplicación real

Se inspeccionó el checkout de uba-filo-base con HEAD **0a3ef13** y modificaciones locales previas en frontend, backend, contratos y prompts. El análisis incluye esos cambios. El servidor abierto puede tener Python cargado antes de una edición; por eso se distingue código de disco de comportamiento observado. El plan no presupone un checkout limpio y no autoriza descartar trabajo existente.

La aplicación **no usa React**: es una SPA por hash con JavaScript, HTML y CSS, servida por Python. El parpadeo no puede atribuirse a rerenders de React. Debe medirse si proviene de reconstrucción del DOM, geometría, observadores, carga de fuentes/imágenes o composición gráfica.

| Hallazgo | Evidencia | Consecuencia |
| --- | --- | --- |
| Ya hay comentarios múltiples sobre exactamente la misma ancla | 4 grupos en sidecars de Antigua; cada comentario tiene su propio ID | La carencia principal es agruparlos y gestionarlos en la interfaz; evitar una migración destructiva |
| El corpus de anotaciones ya es importante | 771 comentarios, 1.005 resaltados y 3.908 conceptos entre las tres materias | Probar con cientos de anotaciones por documento y preservar todos los IDs |
| Generar tiene límites incompatibles | Backend MAX_ITEMS=6, frontend loadPrompts usa slice(0,5), AGENTS conserva referencias a 4 | Corregir inconsistencia antes de agregar opciones; los seis prompts ya existen en Antigua |
| Quitar resaltado depende de coincidencia exacta | matchingHighlight compara quote, prefix y suffix; removeHighlight usa ese único resultado | Una selección parcial o con otro límite de párrafo puede no encontrarlo |
| El modo 8 ya conserva nodos del texto en un DocumentFragment | setCommentsView separa también el contexto TTS de comentarios | Extender su contrato sin reconstruir el libro ni mezclar cachés |
| La voz configurada es cedar | read_aloud.json: gpt-4o-mini-tts-2025-12-15, speed 1.0 | Probar alternativas manteniendo modelo y voz actual como control |
| El conversor oral procesa tablas como texto | markdown_to_speech_text elimina separadores y transforma barras en puntos | Hace falta extracción estructural; un prompt de voz no resuelve esto |
| El caché conserva la configuración de su primera generación | prepare_manifest devuelve el manifiesto existente por repo/ruta | Cambiar ajustes requiere versiones explícitas de audio, sin borrado silencioso |
| PROGRESO renderiza todo el historial | attempts.slice().reverse().map en renderProgress | Paginar en 10, ordenar por actividad real y mantener agregados globales |
| El avance de lectura ya existe | reading_list.py y reading_progress.json, seis estados personales | Reutilizarlo; actividad observada no debe sobrescribir una autoevaluación |
| Super Guía necesita revisión académica | Consigna de fuentes invierte A/B de Diels–Kranz; ficha de cátedra contradice esa premisa | Auditar preguntas y respuestas; rediseñar la presentación no alcanza |
| HOME dedica su primer bloque al flujo que el usuario no usa | Inspección visual en escritorio | Sustituirlo por Continuar y accesos al parcial activo |
| EXÁMENES prioriza ejemplos antes de contenido | Inspección visual: ejemplos arriba, tabla y links de parciales debajo | Invertir la jerarquía, sin quitar acceso a ejemplos |
| Bibliografía muestra instrucciones de implementación | Primera pantalla habla de Markdown, HTML y preview de Cursor | Sacar esas instrucciones del flujo de consulta, conservarlas en documentación |
| Hay discrepancia entre servidor y disco en TPs | HOME vivo genera URLs con sintaxis Markdown literal; parser de disco ya contempla ese formato | Reproducir contra la revisión ejecutada antes de adjudicar una causa |

La evidencia detallada, los lugares del código y el alcance del muestreo están en [investigación](investigacion.md). No se reprodujo de forma concluyente el parpadeo esporádico ni se modificaron anotaciones reales para reproducir el borrado.

## Arquitectura de la experiencia

### El lector como centro

Hay tres capas conceptualmente distintas:

| Capa | Qué contiene | Dónde se modifica | Cómo se consulta |
| --- | --- | --- | --- |
| Fuente | Texto de cátedra, libro o apunte | Archivo Markdown existente | Lector habitual, Zen, audio |
| Estudio sobre una fuente | Comentarios propios, resumen de apertura, explicación docente, conceptos | Sidecar de esa fuente | Hover/clic, lista por ancla y modo 8 |
| Conocimiento transversal | Fichas canónicas de autores y Recursos de una materia | Carrera Filo / Recursos | Apariciones sintéticas, buscador, enlaces relacionados |

Una anotación personal no se transforma automáticamente en verdad canónica. Un comentario sintético es una referencia global; no debe copiarse miles de veces en sidecars. Un Recurso puede relacionarse con varios textos o con ninguno sin perder utilidad.

### Comentarios que sirven para estudiar

Propuesta visual de un grupo anclado a un pasaje:

~~~text
Pasaje seleccionado                         3 comentarios
[Todos] [Resumen] [Docente] [Explicación]           [+]

Resumen de la sección                   [Editar] [Más]
Idea central, esquema y desarrollo que guardó el usuario

Explicación del docente                 [Editar] [Más]
Texto pegado y procedencia, si fue indicada

[Abrir en modo 8]                         [Ir al pasaje]
~~~

Los tags son opcionales y combinables. Ofrecer inicialmente Resumen, Explicación, Docente, Ejemplo, Comparación y Duda. No exigir clasificar para guardar. Cada comentario tiene título opcional, texto Markdown, orden y procedencia; un textual del docente permanece literal. La UI presenta claramente **Agregar otro** y **Editar este**.

El modo 8 conserva su entrada y salida de una tecla. Dentro de cada sección muestra los comentarios por orden elegido; puede filtrar etiquetas y tener un comentario fijado como apertura del documento. Volver al texto devuelve al pasaje correspondiente; si no se navegó por comentarios, restaura la posición anterior. Nada debe obligar a buscar un resumen separado.

### Recursos

**Recursos** es la elección recomendada de nombre: una palabra comprensible que admite materiales propios, generados e importados. «Síntesis» sería demasiado restrictivo y «Laboratorio» sugiere una herramienta de creación antes que una biblioteca de materiales terminados.

La portada combina buscar, filtrar y agregar; cada tarjeta muestra título, tipo, temas, fuentes relacionadas y última edición. El cuadro sinóptico proporcionado es el caso de aceptación principal. Su búsqueda, plegado de ramas, impresión y versión Markdown deben seguir funcionando. No renombrar físicamente resumenes/ en esta evolución: se mantiene compatibilidad con links, scripts y cachés.

### EXÁMENES y HOME

~~~text
EXÁMENES       [Primer parcial] [Segundo parcial] [Otros]
Fecha registrada · alcance confirmado o pendiente
[Lecturas] [Práctica] [Recursos] [Ejemplos y devoluciones]

Lecturas obligatorias     8 de 20 declaradas leídas
Por leer 9 · Iniciado 3 · Leído o más 8 · Faltantes 2
Lista del parcial con los mismos estados y rangos actuales
~~~

No seleccionar un parcial por adivinación temática. Abrir el último elegido para esa materia; en la primera visita, usar una sugerencia por fecha claramente identificada, o pedir elegir si no hay fecha fiable. El usuario siempre puede cambiar de tab. La navegación debe tener URL propia y funcionar con Atrás/Adelante.

~~~text
HOME · Historia Antigua
Continuar: selección de Platón          [Leer] [Escuchar]
Última posición · vista texto/comentarios · audio disponible

Parcial activo                         Próximas clases / entregas
[Abrir lecturas] [Práctica]              Sólo próximos eventos

Guardados y Recursos recientes          Tareas elegidas para ahora
~~~

«Continuar» requiere registrar posición y referencia al audio, no reproducir automáticamente al abrir HOME. Fichas, anotaciones y calendario completo siguen accesibles mediante expansión o Ver todo. El primer bloque de HOME debe permitir retomar el estudio con un clic.

### BIBLIOGRAFÍA, CURSADA y TPs

- **Bibliografía:** pared de portadas con rejilla vertical y alternativa lista. Filtros por unidad, tipo de material, fuente primaria/secundaria/optativa, parcial, estado y formato. Una ficha de clase es un tipo de material, no una categoría académica excluyente: puede ser también obligatoria. El título siempre es visible; no depender de hover, carátulas o carruseles horizontales. Portadas locales o tipográficas antes que imágenes externas de edición dudosa.
- **Cursada:** filas o tarjetas compactas por fecha, con título temático y acciones Apunte, Audio, Desgrabado, Ficha y Notas. Mantener filtros por tipo y la cronología descendente. Conservar los índices Markdown actuales como fuente de verdad. Evitar repetir íntegramente las mismas clases en dos tablas gigantes en la vista principal.
- **TPs:** tarjetas por consigna con fecha, carácter obligatorio/optativo, estado declarado y acciones Enunciado / Mi desarrollo / Referencias. No inferir entrega a partir de un archivo existente. El tablero es una vista del índice, no una segunda fuente contradictoria.

### Super Guía

La mejor evolución es una **vista HTML interactiva construida por la aplicación desde datos estructurados**, conservando el Markdown anotable. No pedir al modelo que genere toda la interfaz y sus scripts en cada regeneración.

~~~text
SUPER GUÍA            [Buscar tema o pregunta] [Parcial / Programa]
Temas       Heráclito · conocimiento y lógos
            Pregunta concreta, fuente y estado de revisión
            [Responder oralmente] [Por escrito] [Ver respuesta]
            Respuesta plegada + pasajes de apoyo + dudas de fuente
~~~

Mostrar una unidad o tema a la vez, con índice lateral o desplegable. Reducir metadatos técnicos a un panel de detalles. Mantener la respuesta oculta hasta pedirla, registrar ayuda vista y conservar acciones de práctica existentes. Una pregunta con premisa falsa o evidencia insuficiente no puede servir de clave de evaluación. El hallazgo A/B debe convertirse en un caso de evaluación editorial permanente.

### Zen

Zen permanece vacío de paneles por defecto. Probar un lateral opcional por vez: índice del documento, comentarios del tramo o dudas guardadas. Nunca llenar ambos márgenes con información cambiante. En anchos insuficientes, usar un cajón que se abre voluntariamente y no invade el texto ni cambia durante la reproducción.

El modo **Cuaderno** es una piel opcional de Zen: mismo FT Pink, fuente, tamaño y colores; renglones muy tenues y anillado decorativo en el margen. Se implementa con CSS sobre el mismo lector, sin capturas de texto ni páginas artificiales. El renglón no debe atravesar imágenes o fórmulas como si fueran texto de una sola línea. Permitir desactivar renglones y anillado por separado; si perjudica lectura o contraste, prevalece Zen actual.

## Mejoras propuestas además del pedido explícito

Estas propuestas se justifican por el uso descrito, por infraestructura ya presente y por investigación. Son hipótesis de producto que requieren validación; no promesas de mejorar notas.

| Propuesta | Utilidad concreta | Reutilización | Decisión |
| --- | --- | --- | --- |
| Dudas que vuelven al pasaje | Un comentario Duda abre una práctica y vuelve al texto que la originó | Comentarios, TODO y study.py | Incorporar después del núcleo |
| Cuaderno de errores con fuente | Reúne errores conceptuales comprobados y permite reformular o intentar una variante | Historial, feedback y learning.py existentes | Pilotear sin generar otro dashboard enorme |
| Repaso elegido desde comentarios | Ocultar explicación, intentar recordarla y revelarla; revisión posterior de material seleccionado | Modo 8 y programación de repaso existente | Incorporar como opt-in; nunca convertir todos los comentarios en tarjetas |
| Comparador de tesis | Dos pasajes lado a lado con eje común, diferencia y límites | Recursos, fuentes y generación estructurada | Pilotear con Heráclito/Parménides y dóxa/epistéme, cuidando atribuciones |
| Reconstrucción de argumentos | Premisas, inferencia, conclusión y objeción revelables gradualmente | Acción Generar y conceptos | Alta utilidad para Filosofía; añadir al menú y a Recursos |
| Bandeja de calidad del material | Anclas perdidas, enlaces rotos y recursos desactualizados reunidos con reparación puntual | audit.py, hashes y fichas canónicas | Implementar de forma acotada |
| Continuidad entre materias | Autor → apariciones y recursos en Antigua/Fundamentos, con contexto preservado | Catálogo canónico de Carrera Filo | Primera expansión troncal |

No priorizar ahora: grafo global 3D, chatbot general permanente, gamificación por tiempo, recomendaciones sin fuente, sustitución del sistema por un framework, audio con música, videos insertados por cuota ni generación masiva de resúmenes. Su costo y ruido no están justificados frente al flujo que ya funciona.

## Orden de implementación

| Etapa | Resultado utilizable | Tareas | Puerta de salida |
| --- | --- | --- | --- |
| 0 | Base protegida y problemas delimitados | T00–T04 | Conflictos detectados, resaltado reproducido/corregido, menú consistente, evidencia del parpadeo |
| 1 | Comentarios como herramienta principal | T05–T09 | Múltiples comentarios, modo 8, generación útil y autores canónicos sin pérdida de datos |
| 2 | Audio configurable y limpio | T10–T12 | Tabla/notas omitidas en audios nuevos; versiones anteriores recuperables |
| 3 | Acceso directo al estudio | T13–T18 | Recursos, parciales, progreso e inicio rediseñados; historial de 10 por página |
| 4 | Pantallas y guía pulidas | T19–T24 | Catálogo, clases, TPs, prompts, Super Guía y Zen validados |
| 5 | Transformación del repaso | T25–T27 | Pilotos de aprendizaje y revisión integral |

El orden de IDs dentro de una etapa no reemplaza las dependencias expresas. Por ejemplo, la extracción de audio puede diseñarse antes, pero su activación depende de versionar el caché. Recursos interactivos dependen de un renderer y un aislamiento adecuados. No ejecutar todas las tareas en un único prompt.

**Primer incremento recomendado:** T00, T01, T02, T03, T05 y T06. Resuelve problemas visibles, protege los datos y entrega el flujo de comentarios múltiples sin esperar a todo el rediseño. T04 se investiga pronto, pero no debe bloquear indefinidamente ese incremento si el parpadeo no es reproducible.

## Matriz de cobertura del pedido

| Pedido | Respuesta del plan | Tareas |
| --- | --- | --- |
| Varios comentarios por sección, tags | Grupos por ancla, orden, etiquetas opcionales y agregar/editar separados | T05–T06 |
| Mejorar Generar y multimedia | Menú consistente, nuevas acciones, prompts, medios verificados y renderer compartido | T03, T07, T08 |
| Modo 8 y resúmenes | Vista vinculada de comentarios y sección Recursos compatible | T06, T13 |
| Autores sintéticos, t, rainbow, edición global | Registro canónico, normalización Unicode y política de superposición | T09 |
| Conceptos y mapas | Concepto breve con relaciones opcionales y mapa expandido | T07, T25 |
| Voces, entonación, tab de ajustes, regenerar | Comparación controlada, perfiles y generaciones versionadas | T10–T12 |
| Omitir tablas, notas y llamadas | Extracción estructurada, manifiesto de exclusiones y sincronización conservada | T10–T11 |
| Progreso y telemetría | Indicadores independientes por alcance, actividad local e historial paginado | T15–T16 |
| Estudiar con propósito | Retiro visual, conservación de datos y accesos contextuales | T17–T18 |
| Super Guía | Auditoría de calidad y vista por temas con respuestas plegadas | T23 |
| TODO | Captura contextual y lista Ahora elegida por el usuario | T18 |
| Cursada, TPs | Presentación específica desde índices actuales | T20–T21 |
| Exámenes y tabs | Parcial activo primero; ejemplos secundarios | T14 |
| Bibliografía tipo Netflix | Rejilla de portadas, filtros, lista alternativa, formatos agrupados | T19 |
| Edición de prompts | Editor validado, revisión, herencia explícita y vista previa | T22 |
| Carrera Filo | Autores canónicos y continuidad entre materias | T09, T26 |
| HOME | Continuar, parcial activo, próximos eventos y guardados | T17 |
| Zen lateral y cuaderno | Paneles opcionales, CSS sin recrear lector | T24 |
| Reutilizar anotaciones/rangos | Colecciones de fragmentos, citas para comparar y dudas | T13, T18, T25 |
| Resaltado multipárrafo | Operación por ID/intersección con selección robusta | T02 |
| Blink | Instrumentación antes de atribuir causa | T04 |
| Pulido UX transversal | Estados, teclado, accesibilidad, responsive y prueba final | T27 |

## Límites y éxito esperado

Las pruebas de esta auditoría pasaron: **78 Python y 38 JavaScript**, con proveedores simulados. audit.py encontró cinco enlaces locales rotos preexistentes en materias, cero JSON inválidos y cero sidecars huérfanos. No se generó voz, no se llamó a IA paga ni se modificó el historial académico. El navegador se usó para inspección; no se ejecutó en esta entrega toda la suite de smoke tests de navegador.

Para considerar exitosa la implementación: agregar un segundo comentario no debe requerir rehacer la selección; cambiar 8 → texto → 8 debe preservar contexto; elegir otra voz no debe destruir audio; los parciales deben estar a un clic desde EXÁMENES; el historial nunca muestra más de diez intentos por página; ninguna actividad automática declara un libro aprendido; una guía no puede evaluar usando una premisa detectada como falsa.

Las metas de uso y aprendizaje se definen como pilotos personales en el anexo, sin porcentajes inventados. Antes de elegir una voz definitiva o afirmar mejora pedagógica, hace falta escuchar y estudiar con ella. Los agentes pueden implementar y comprobar contratos; la preferencia de voz y la utilidad sostenida se validan con Juan.
