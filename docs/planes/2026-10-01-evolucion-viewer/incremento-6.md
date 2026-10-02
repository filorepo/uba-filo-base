# Incremento 6 — Super Guía y Zen Cuaderno

Implementado el 2 de octubre de 2026. T23 y T24.

La Super Guía conserva un único lector Markdown, con índice paginado, búsqueda y temas; las respuestas permanecen plegadas. Las consignas tienen identidad estable, revisión editorial con motivo, vista previa, conflictos que conservan el borrador, respaldo e historial recuperable. Las correcciones se muestran aparte del texto original y se usan en los nuevos intentos. Las claves invalidadas o pendientes bloquean práctica y evaluación; una clave cambiada obliga a crear otro intento. Las notas previas se conservan y reciben un aviso de revisión.

La [auditoría de doce pares](auditoria-guia-12.md) abarca once temas, cinco comparaciones y dos casos filológicos. Se incorporó una señal inválida (DK A/B) y once pendientes de revisión mediante hashes del contenido original. No se certificó el banco completo ni se modificaron las guías reales. La generación incorpora un control genérico de premisas con cita literal antes de responder; una comprobación automática no equivale a aprobación editorial. El bloque opcional `premises` hereda la plantilla en configuraciones antiguas.

Regenerar un tema requiere revisar impacto y confirmar consumo API. Rechaza encabezados ambiguos antes de llamar al proveedor; conserva los demás temas y los bytes del Markdown fuera de la sección, respalda Markdown/checkpoint y detecta cambios concurrentes. La fecha global original permanece; el checkpoint guarda la fecha del tema renovado. Las anotaciones se conservan; anclas incompatibles pueden requerir reparación. La generación completa también respalda y rechaza checkpoints corruptos.

Zen ofrece un cajón opcional con índice, papel liso/renglones/puntos y anillas independientes. Las preferencias son locales; la decoración conserva los nodos de texto, audio y anotaciones. Escape cierra el cajón antes de salir de Zen; salir del fullscreen nativo sincroniza el estado.

No hubo migración destructiva. Los IDs legacy se proyectan por tema y posición; editar el título editorial conserva identidad. Un cambio externo de pregunta/respuesta invalida su revisión. Las versiones editoriales previas se recuperan como borrador y deben volver a revisarse; nunca rehabilitar automáticamente una clave conocida como falsa. Desactivar Cuaderno conserva sus preferencias y el texto.

Validación conjunta: ver [incremento 7](incremento-7.md). No se hicieron llamadas pagas, regeneraciones reales ni pruebas de Whisper.
