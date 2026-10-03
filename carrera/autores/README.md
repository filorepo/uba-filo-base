# Fichas de autores

Las fichas canónicas usan Markdown en `body_md`; el JSON conserva la identidad, los aliases y las fuentes para que el mismo contenido se vea en libros, comentarios y el catálogo de autores. Se editan desde el viewer. Los respaldos anteriores se conservan en `.meta/.backups/authors/`.

El 02/10/2026 se actualizaron Heráclito, Sócrates, Platón y Aristóteles y se incorporaron Parménides de Elea, Tales de Mileto, Anaximandro, Anaxágoras, Empédocles, Demócrito, Protágoras, Gorgias, Zenón de Elea y Pitágoras. Luego se agregaron 31 figuras más mencionadas en lecturas etiquetadas para el primer o segundo parcial de Historia de la Filosofía Antigua: Anaxímenes, Jenófanes, Leucipo, Meliso de Samos, Filolao, Alcmeón de Crotona, Arquitas de Tarento, Hípaso, Diógenes de Apolonia, Pródico de Ceos, Hipias de Élide, Critias, Trasímaco, Licofrón, Euclides de Mégara, Antístenes, Aristipo de Cirene, Espeusipo, Jenofonte, Isócrates, Homero, Hesíodo, Píndaro, Teofrasto, Epicuro, Eudoxo de Cnido, Heródoto, Tucídides, Aristófanes, Solón y Simónides de Ceos. Cada ficha nueva enlaza una mención local y la revisión del artículo de Wikipedia consultada; las imágenes seleccionadas conservan la atribución y licencia de su archivo. El catálogo tiene 45 fichas.

El texto contiene extractos seleccionados de Wikipedia en español, convertidos a Markdown, con enlaces a la revisión consultada y al historial de contribuciones. La adaptación textual mantiene la licencia CC BY-SA 4.0. Se omiten navegación, infoboxes, referencias y apéndices: el enlace al artículo completo conserva esas secciones. Las imágenes de contenido se muestran sin borde ni nombres de archivo; sus páginas de archivo, autoría y condiciones de uso se conservan en «Fuentes de las imágenes» al final de cada ficha. La galería incluye las imágenes adicionales del artículo; se excluyen iconos de interfaz y pequeños símbolos matemáticos. Los recursos audiovisuales se enlazan a sus páginas originales de reproducción.

Los enlaces de las 169 imágenes se verificaron por HTTP el 02/10/2026. Las imágenes se referencian de forma remota; no se descargan ni se transforma su licencia. Los campos `wikipedia` guardan procedencia, revisión, secciones elegidas y el inventario de medios de cada artículo.

No usar «Tales» como alias automático: coincide con una palabra común. «Zenón» tampoco identifica de manera inequívoca al autor de Elea frente al de Citio. Los nombres completos mantienen el reconocimiento sin atribuir una mención ambigua.

## Agregar o actualizar una ficha

1. Buscar primero en `carrera/autores/*.json` por nombre y aliases. Usar una ficha global para el mismo autor, compartida entre materias; no crear copias por libro. El ID es estable, en minúsculas con guiones (`^[a-z][a-z0-9-]{0,63}$`).
2. Cuando se soliciten autores presentes en una materia, comprobar su mención en el corpus y guardar una fuente local con `kind: "local"`, `repo` (por ejemplo `12001`), `path` relativo y `label`. No inferir inclusión en el examen ni aprobación académica por esa mención.
3. Preparar JSON de versión 1 con `id`, `name`, `aliases` (1–20), `body_md` (hasta 100 000 caracteres), `sources` (1–30) y `review_status` (`draft` o `reviewed`). Fuentes web: `kind: "url"`, `ref` y `label`. Conservar campos adicionales existentes, especialmente `wikipedia`, `editorial_note` y procedencia. `reviewed` habilita apariciones en libros; usarlo sólo después de revisar identidad, aliases, fuentes y contenido, sin confundirlo con validación de todas las tesis históricas.
4. Para una ficha basada en Wikipedia, consultar el artículo y registrar revisión `oldid`, URL, fecha, historial, licencia textual y secciones utilizadas. Seleccionar biografía/obras/pensamiento y conservar cautelas históricas; convertir el contenido a Markdown, sin navegación o elementos de interfaz. Añadir retrato y galería de imágenes relevantes del artículo, alt descriptivo y multimedia disponible mediante enlaces al original. Verificar los enlaces y conservar páginas de archivo y licencias individuales en «Fuentes de las imágenes» al final; no presentar el nombre de archivo o «Archivo y créditos» junto al retrato. No asumir que todos los archivos de Wikimedia comparten licencia. Mantener `wikipedia.images`, `multimedia` y las fuentes de la ficha acordes al contenido.
5. Revisar aliases con el catálogo completo: sin colisiones normalizadas, palabras comunes ni nombres ambiguos. No usar «Tales» o «Zenón» solos para detección automática. La UI busca por nombre/aliases primero y sólo pasa al contenido si no hay coincidencias de nombres.
6. Actualizar desde AUTORES → Editar ficha, o guardar el JSON preparado mediante `authors.save`. Para una ficha nueva usar `authors.ABSENT`; para una existente leer su revisión actual con `authors.get`. No sobrescribir directamente archivos existentes ni descartar un conflicto; revisar y conservar las ediciones ajenas. Los respaldos anteriores quedan en `.meta/.backups/authors/<id>/`.

Ejemplo de persistencia desde Python, ejecutado en la raíz de `uba-filo-base` con `PYTHONPATH=viewer` (el JSON preparado debe contener los campos anteriores):

```python
import json
from pathlib import Path
import authors

root = Path.cwd()
body = json.loads(Path("/ruta/al/json-preparado.json").read_text(encoding="utf-8"))
ident = body["id"]
try:
    revision = authors.get(root, ident)["revision"]
except FileNotFoundError:
    revision = authors.ABSENT
saved = authors.save(root, ident, body, revision)
authors.catalog(root)  # valida también aliases entre todas las fichas
```

La API equivalente utiliza GET `/api/author?id=<id>` y PUT `/api/author` con `id`, `body` y `base_revision`; consultar el handler vigente antes de construir un cliente. Una edición mediante Python no emite BroadcastChannel: recargar el catálogo abierto para verla.

## Presentación y verificación

Mantener las fichas en Markdown y el renderer sanitizado compartido. No escribir biografías en los libros, anotaciones sintéticas en sidecars, ni cambiar el audio por actualizar una ficha. Los autores se detectan en material de estudio; no agregar «Autores mencionados» a Cronograma o administración ni repetir biografías en modo 8.

El catálogo presenta un banner original PNG por autor, copiado a `viewer/static/author_banners/` desde los archivos proporcionados en `Downloads/bgs`. La correspondencia entre números y autores está en [`viewer/author_art/import_banners.py`](../../viewer/author_art/import_banners.py). El carrusel se navega deslizando, arrastrando o con las teclas izquierda/derecha; no muestra flechas ni contador. El nombre es texto en la ficha inferior, que tiene el mismo ancho que el banner. El retrato principal de Wikipedia se oculta solamente en la vista de catálogo: el resto del Markdown, la galería y las atribuciones permanecen en el contenido canónico y el popup.

La ficha seleccionada dispone de contenido expandible con «…» después de un tramo de lectura amplio; no muestra el control cuando todo el texto cabe. Oculta en el catálogo el bloque plegable «Fuentes de las imágenes», pero conserva ese bloque en el Markdown canónico. Las apariciones se cargan automáticamente en una lista con materia destacada, título, iconos de formato MD/PDF y páginas numeradas; no muestran la fecha de modificación. Recursos relacionados y fuentes permanecen debajo. «Editar ficha» flota arriba a la derecha. La búsqueda ignora acentos y mayúsculas y prioriza nombre y aliases; si no hay coincidencia, busca en el contenido. «aris» encuentra Aristóteles. El popup del lector mantiene la ficha completa; foco dentro del contenido recortado lo expande.

Validar el catálogo, aliases, links y Markdown; probar búsqueda, expansión, apariciones, edición y conflicto en escritorio/móvil. Pruebas relevantes: `viewer/tests/test_authors_generation.py`, `author_model.test.cjs`, `browser_authors_catalog.js`, `browser_authors_rich.js`. El catálogo actual tiene 45 autores; al incorporar fichas, actualizar las expectativas de cantidad sin quitar las comprobaciones existentes. Las escrituras de QA deben ser temporales o interceptadas; no editar fichas reales para probar conflictos.
