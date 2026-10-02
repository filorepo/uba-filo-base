# Tercer incremento: audio configurable, extracción y versiones

Entregado: 02/10/2026, Argentina. Alcance: T10, T11 A/B/C y T12. Incremento 3 de los 7 acordados; restan 4.

## Comportamiento

Si un documento ya tiene audio y los ajustes nuevos difieren, el popup pregunta **Usar audio existente / Generar con los nuevos ajustes / Cancelar**. Sólo la segunda opción prepara una versión nueva. Usar existente conserva la grabación, su voz y su texto; guardar ajustes no genera ni cambia la sesión actual. La elección de usar existente puede recordarse por documento, modo, configuración efectiva y fuente. Cambiar velocidad de reproducción no dispara una generación. «Voz y versiones de esta lectura», en los controles desplegados, permite volver a elegir. Fuente editada o comentarios cambiados también requieren elegir antes de crear otra versión.

La caché histórica se identifica como `legacy` sin escribir, mover o migrar sus archivos. Generaciones nuevas tienen UUID, fuente/configuración/proyección congeladas y directorio propio. Índice atómico e idempotencia por request_id; activar sólo cuando existe la primera parte preparada. Un fallo conserva la anterior disponible. Partes pendientes se completan con los ajustes de su generación original, con aviso de consumo API. Las llamadas de manifiesto, audio, alineación y práctica incluyen generation_id. Las rondas de comprensión se apoyan exclusivamente en los párrafos cacheados de esa versión; las referencias históricas sin UUID siguen resolviendo a legacy.

Para generaciones nuevas, la extracción estructural omite tablas Markdown/HTML y notas inequívocas por defecto. Conserva notas ambiguas, números académicos como 70a/22B12, negaciones, listas y relaciones de fórmulas soportadas. No reescribe el Markdown. La vista previa muestra texto previsto y exclusiones antes de generar; permite un rango manual por offsets Unicode del Markdown original. El mapa de origen relaciona offsets del texto hablado con bloques renderizados y su texto original; no promete offsets literales Markdown para cada bloque HTML. El texto sin etiquetas en HTML mixto también se conserva.

Ajustes → Audio ofrece 13 voces, perfiles Académico actual / Narrativo sobrio / Grave pausado, velocidad de generación y política de omisiones. Persistencia con revisión SHA-256 y respaldo exacto. Conflictos mantienen el borrador; overrides de entorno se muestran y bloquean un guardado que aparentaría cambiar la configuración efectiva. Muestra fija breve, botón explícito y caché por configuración: usa los ajustes guardados, por lo que cada variante debe guardarse antes de compararla. GET de muestra nunca genera.

La lista de voces y los parámetros se comprobaron en la [guía oficial de TTS](https://developers.openai.com/api/docs/guides/text-to-speech) y la [referencia oficial de speech/create](https://developers.openai.com/api/reference/cli/resources/audio/subresources/speech/methods/create). Se conserva el snapshot configurado `gpt-4o-mini-tts-2025-12-15`; no se cambia la preferencia de voz actual al instalar el incremento.

## Verificación

- 117 pruebas Python: extracción pura, legacy intacto byte por byte en fixtures, fallos/reintentos, configuraciones congeladas, partes concurrentes de dos voces, identidad de alineación, caché corrupta preservada, settings/revisión/entorno, muestra reutilizada y rutas HTTP reales con archivos temporales. Comprensión excluye fuente posterior y omisiones; historial anterior mantiene idempotencia.
- 46 pruebas JavaScript de alineación, seek, recuperación, scroll, foco y anotaciones.
- `browser_audio_versions.js`: 23 comprobaciones con proveedor, audio y escrituras simulados. Popup de voz diferente, cancelar, usar existente, recordar elección, playbackRate, conflicto de ajustes, sesión conservada, fallo de generación, elección nueva explícita, stop durante carga, 1280/390 px, teclado y Zen.
- Regresiones: autores/contenido rico (45 comprobaciones), contraste de comentarios y Zen (6). Los selects compartidos conservan identidad del contenedor y actualizan sus opciones al recargar versiones/configuración.
- Sintaxis Python/JavaScript y `git diff --check` correctos. Auditoría: cero JSON inválidos y sidecars huérfanos; los cinco enlaces rotos preexistentes de las materias permanecen, ninguno en filo-base.

No se llamó al proveedor real, no se ejecutó Whisper sobre bibliografía ni se regeneraron grabaciones reales durante QA. La comparación auditiva real de voces queda para el usuario mediante el botón de muestra. No se habilita audio de comentarios filtrados; requiere identidad de esa proyección. Tampoco se permite borrar versiones desde la UI. El endpoint histórico sin generation_id conserva compatibilidad con clientes anteriores; el nuevo reproductor utiliza siempre una elección con identidad explícita.

Comandos repetibles:

```bash
PYTHONPATH=viewer python3 -B -m unittest discover -s viewer/tests -p 'test_*.py'
node --test viewer/tests/*.test.cjs
python3 -B viewer/audit.py
# Servidor y navegador aislados; proveedor y escrituras interceptados:
UBA_TEST_ORIGIN=http://127.0.0.1:8766 node viewer/tests/run_browser_smoke.cjs /ruta/al/cli browser_audio_versions.js
```

Verificación final por GET en el servidor actualizado: voz efectiva Cedar, caché legacy real con 12 partes preparadas; 683 archivos de caché conservaron sus hashes antes/después de las consultas.

El servidor habitual en 8765 queda actualizado. Recargar el visor incorpora la pestaña Audio y el popup.
