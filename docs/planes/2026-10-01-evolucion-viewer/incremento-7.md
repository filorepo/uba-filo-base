# Incremento 7 — Repaso contextual, Carrera e integración

Implementado el 2 de octubre de 2026. T25, T26 y T27. Cierre de la secuencia: 7/7.

Desde un comentario, **Repasar / practicar** permite intentar recordar, revelar y registrar voluntariamente fácil/difícil/más adelante. Se reutilizan los intervalos configurados de repaso, con eventos separados de las notas. El comentario sigue largo y editable. Generar práctica es explícito, informa consumo API, reutiliza el motor y guarda origen por ID, fuente y ayuda vista. Volver resuelve el mismo comentario, incluso dentro de respuestas plegadas. REPASO señala comentarios editados y fuentes perdidas.

El cuaderno reúne hallazgos con cita literal verificable y permite volver a la fuente o intentar una variante. No convierte una inferencia automática en error confirmado ni inventa notas cuando son `null`. Los pilotos están disponibles bajo elección explícita; su utilidad sostenida requiere valoración personal, sin promesas de aprendizaje.

Carrera Filo añade búsqueda de fichas, apariciones por materia y recursos locales relacionados, paginados. Los vínculos son coincidencias textuales o fuentes compartidas, no equivalencias conceptuales. Abrir una aparición enfoca la marca del autor después de reconstruir anotaciones. La proyección valida fuentes y mtime/tamaño; no deduce materias aprobadas ni correlatividades.

## Validación

- 164 pruebas Python y 48 JavaScript pasan, con proveedores simulados.
- Navegador: 30 controles de los incrementos 6/7; 32 del recorrido comentarios → 8 → audio cacheado → Cuaderno → parcial → HOME; 23 de versiones de audio; 45 de autores/renderer; 40 de organización; 6 de contraste Zen/comentarios; 27 de tablas. 47 controles de regresión del incremento 5. Se ejecutó en una sesión nueva para excluir estado heredado de fixtures anteriores.
- Claro/oscuro, Zen, 1280/390 px, teclado, salida nativa de fullscreen, reduced-motion y zoom simulado de 200%. El zoom no fue una prueba del zoom nativo del sistema. El audio de integración usa fixtures; no verifica calidad acústica real.
- Los 793 archivos protegidos de audio, prompts, guías y metadatos académicos permanecen byte a byte. Sin escrituras de práctica o autoevaluación en datos reales, sin API paga ni Whisper real.
- Auditoría: cero JSON inválidos y cero sidecars huérfanos; cinco enlaces locales rotos preexistentes en materias. No se reescribieron sus fuentes para resolverlos.

No se aplicaron migraciones sobre datos reales. Los nuevos sidecars se crean únicamente al guardar una revisión o autoevaluación explícita. Ocultar un piloto conserva sus eventos. El audio sigue exigiendo el popup ante configuración distinta: usar existente, generar otra versión o cancelar. Guardar ajustes, revisar una guía o cambiar la decoración no regenera ni borra audio.

La entrega queda en el checkout local, sin commit, push ni publicación. Contratos y README actualizados; reiniciar el servidor carga los endpoints nuevos.
