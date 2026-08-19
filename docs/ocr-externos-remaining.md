# OCR externos — lote pendiente

Volcado 1 (2026-08-17): 30 MD.
Volcado 2 (2026-08-18): 22 MD.
Volcado 3 (2026-08-19): 12 MD más (64/68 en staging). El reinicio del `run.sh` abortó Guthrie IV (ítem 67) y volvió a arrancar en *China Iron* (26), que nunca tuvo `.md`.

Cuando termine `~/Documents/education/_ocr_externos/run.sh`, copiar igual: MD + `.assets/<stem>/` junto al MD, reescribir `(externo)` en `BIBLIOGRAFIA.md`, y si ya no queda ningún `books/` borrar el symlink `books` de cada repo.

Staging: `/Users/jcancela/Documents/education/_ocr_externos/md/`.
Script: solo los 4 de abajo (`run.sh` ya no recorre los 64 hechos).

## Pendientes (4)

- `gabriela_cabezon_camara/las_aventuras_de_la_china_iron.epub` (Calibre ya produjo PDF intermedio)
- `platon/platon_ii_gredos.epub` (falló Calibre; reintentar)
- `william_guthrie/historia_de_la_filosofia_griega_iv.pdf` (abortado a mitad: no hay `.md`)
- `william_guthrie/historia_de_la_filosofia_griega_vi.pdf`
