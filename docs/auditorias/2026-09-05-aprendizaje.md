# Implementación — Preparación y aprendizaje (05/09/2026)

Primera capa operativa del análisis pedagógico: sesiones sugeridas, mapa tema × habilidad × modalidad, evaluación con pasajes locales, práctica asistida/independiente diferenciada, reparación/variantes y referencias humanas.

## Entregado

- HOME propone una sesión acotada al tiempo disponible. PROGRESO muestra cobertura orientativa del programa, sin convertir notas antiguas en dominio ni mezclar oral/escrito/taller/Lógica.
- La práctica registra tiempo, confianza, ayuda y versiones. Ofrece pista y reintentos vinculados, sin sobrescribir la respuesta original.
- La evaluación recibe fuentes recuperadas a lo largo de los documentos. Los errores conceptuales/argumentativos requieren citas comprobables; evidencia insuficiente produce nota nula, no cero. Coincidencia textual no equivale a validación de interpretación.
- Super Guía permite responder por escrito u oralmente; la transcripción puede corregirse antes de enviar. Avisos de vigencia sin regeneración automática.
- Referencias humanas separadas de la IA; pares y discrepancia media visibles, con anclas acotadas para evaluaciones siguientes. No se inventaron devoluciones docentes.
- Lógica dispone de un verificador proposicional clásico determinista con contraejemplos. Primer orden y deducción natural quedan fuera de su alcance.
- Configuración, esquema, APIs y mantenimiento en el [contrato de aprendizaje](../agent-contratos/aprendizaje.md) y [`prompts/learning.json`](../../prompts/learning.json).

## Verificación

- 49 pruebas Python y 11 JavaScript, con directorios temporales y respuestas IA simuladas: correctas.
- 19 comprobaciones de navegador del flujo de aprendizaje: sesiones, modalidades, pistas, reparación, Super Guía oral, revisión de transcripción, liberación de micrófono, Lógica, matriz y ancho móvil.
- 17 comprobaciones de regresión del viewer: foco, rutas, audio cacheado, saltos entre partes, scroll manual, conceptos, zen y móvil.
- Sin llamadas pagas de generación ni modificación del historial académico real. El audio de regresión usa partes y alineaciones existentes.
- Auditoría de material: cero JSON inválidos y cero anotaciones huérfanas. Persisten cinco referencias rotas preexistentes: una imagen OCR de Parménides, dos enlaces a capítulo de Gamut y dos rutas a Ion. No se modificaron como parte de esta entrega.
- No se ejecutó una evaluación real del proveedor: las pruebas verifican contratos y comportamiento, no la precisión pedagógica de una nota futura.

## Límites de la primera entrega

La planificación todavía no conoce un recorte de examen confirmado ni prioriza por una fecha seleccionada. El repaso usa reglas simples configurables, no un modelo validado de retención. La recuperación es léxica y acotada; requiere revisar pertinencia de fuentes y calibrar con devoluciones humanas reales.

En esa primera entrega no se habían implementado simulacros completos de varias consignas, OCR de respuestas manuscritas ni preguntas intercaladas en audio. Las guías existentes no se regeneraron; su vigencia histórica no se certifica retrospectivamente.

## Segunda entrega — pendientes solicitados completados

- **Plan confirmado:** selección explícita de fecha, modalidad, temas y procedencia; agenda orientativa por día y presupuesto, invalidada si cambia el programa. No se deduce alcance de exámenes históricos ni se editan fechas oficiales.
- **Simulacro completo:** varias consignas, cronómetro total, borradores persistentes, guardado al cerrar, reanudación y corrección tras entregar todo. Checkpoints por consigna, conflictos de revisión detectados, respuestas congeladas y recuperación de errores sin recalificar pasos completados.
- **Manuscritos:** hasta cuatro fotos con miniaturas y orden; transcripción mediante OpenAI, dudas marcadas y texto revisable antes de incorporarlo al borrador. No guarda fotos ni reemplaza silenciosamente respuestas. La evaluación contempla incertidumbres de OCR.
- **Audio activo:** pausas opt-in al terminar fragmentos, pregunta sobre el texto realmente cacheado/escuchado y continuación explícita. El scroll, seek y seguimiento por timestamps mantienen su contrato.
- **Mantenimiento:** política versionada `prompts/training.json`, override opcional por materia y [contrato de entrenamiento](../agent-contratos/entrenamiento-examen.md). Sidecars nuevos separados de notas oficiales y material académico.

Verificación final: **65 pruebas Python + 11 JavaScript**, **16 comprobaciones de planes/simulacros/OCR**, **19 del flujo de aprendizaje** y **19 de lectura/audio/zen**, todas correctas. Inspección visual del modal en escritorio y móvil; se corrigió el alto máximo para que el borde inferior no salga del viewport y se ubicó el promedio antes de las devoluciones individuales. Sin llamadas pagas ni planes/simulacros de prueba persistidos en materias reales. OCR y evaluación fueron simulados en QA: no se certificó lectura de una muestra manuscrita real.

Permanecen los límites inherentes: agenda heurística y editable, evaluación IA orientativa, revisión humana de OCR y citas. No se promete una probabilidad de aprobar ni se afirma que cualquier letra o fórmula se transcriba correctamente.
