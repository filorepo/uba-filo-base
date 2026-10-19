# Fichas de autores

Las fichas canónicas usan Markdown en `body_md`; el JSON conserva la identidad, los aliases y las fuentes para que el mismo contenido se vea en libros, comentarios y el catálogo de autores. Se editan desde el viewer. Los respaldos anteriores se conservan en `.meta/.backups/authors/`.

El 02/10/2026 se actualizaron Heráclito, Sócrates, Platón y Aristóteles y se incorporaron Parménides de Elea, Tales de Mileto, Anaximandro, Anaxágoras, Empédocles, Demócrito, Protágoras, Gorgias, Zenón de Elea y Pitágoras. Luego se agregaron 31 figuras más mencionadas en lecturas etiquetadas para el primer o segundo parcial de Historia de la Filosofía Antigua: Anaxímenes, Jenófanes, Leucipo, Meliso de Samos, Filolao, Alcmeón de Crotona, Arquitas de Tarento, Hípaso, Diógenes de Apolonia, Pródico de Ceos, Hipias de Élide, Critias, Trasímaco, Licofrón, Euclides de Mégara, Antístenes, Aristipo de Cirene, Espeusipo, Jenofonte, Isócrates, Homero, Hesíodo, Píndaro, Teofrasto, Epicuro, Eudoxo de Cnido, Heródoto, Tucídides, Aristófanes, Solón y Simónides de Ceos. El 18/10/2026 se incorporaron Jean-Paul Sartre e Immanuel Kant mediante el flujo `sk sep` y banner generado. Cada ficha conserva la procedencia histórica de Wikipedia y la mención local; sus síntesis actuales citan SEP y las imágenes identificadas conservan la atribución y licencia del archivo. El catálogo tiene 47 fichas.

El 04/10/2026 se revisaron los 45 perfiles. Si existe una entrada individual pertinente de la Stanford Encyclopedia of Philosophy (SEP), la ficha ofrece una síntesis sustancial original en español de sus temas, sin reproducir ni traducir íntegramente el texto. El uso educativo o una relación institucional declarada no sustituyen la comprobación de una licencia o autorización de reproducción aplicable. Si no existe entrada individual, se puede reutilizar el texto de la entrada específica de Wikipedia en español bajo CC BY-SA 4.0, con atribución y enlace a la licencia. Se excluyen referencias, bibliografía y elementos editoriales finales. Se evitan páginas de desambiguación y se señala la homonimia o la falta de fuentes específicas cuando corresponde. Las imágenes de contenido se muestran dentro del texto cuando hay una imagen identificada; el banner del catálogo no se duplica como contenido de la ficha.

Los enlaces de las 169 imágenes se verificaron por HTTP el 02/10/2026. Las imágenes se referencian de forma remota; no se descargan ni se transforma su licencia. Los campos `wikipedia` guardan procedencia, revisión, secciones elegidas y el inventario de medios de cada artículo.

No usar «Tales» como alias automático: coincide con una palabra común. «Zenón» tampoco identifica de manera inequívoca al autor de Elea frente al de Citio. Los nombres completos mantienen el reconocimiento sin atribuir una mención ambigua.

## Agregar o actualizar una ficha

El flujo normal está disponible tanto en una selección Markdown —`Agregar` → `Autor`— como en `AUTORES` → `Agregar autor`. A partir del tercer carácter busca en `carrera/author_names.json`, un índice local versionado de personalidades con entrada propia en la Stanford Encyclopedia of Philosophy; Wikidata aporta la identidad, el QID y aliases en español/inglés durante la actualización del archivo, nunca durante una búsqueda. Se elige una identidad, no se guarda texto libre. Una identidad nueva consulta su ficha por QID una sola vez y crea un `draft` con nombre canónico, aliases, la URL SEP del índice, fuentes Wikidata/Wikipedia y, cuando parte de una selección, la mención local. El borrador adopta automáticamente la estructura canónica indicada abajo y lleva `content_schema_version: 1`; no puede pasar a `reviewed` mientras falte una sección o sobrevivan instrucciones de la plantilla. Actualizar deliberadamente el índice con `python3 viewer/sync_author_names.py`; no hacerlo durante una búsqueda normal.

Antes de redactar, resolver la entrada individual y ejecutar `sk sep <slug-o-apellido-en-inglés> -o __data/sep/<id>.html`. El comando se usa como caja negra: no inspeccionar su implementación durante el alta. El HTML es estrictamente temporal: la ficha registra su URL, fecha de consulta y SHA-256, y usa el snapshot para completar todas las secciones en español. Después de guardar y validar la ficha se elimina `__data/sep/<id>.html`; si el alta falla, también debe eliminarse antes de cerrar el trabajo. No debe quedar ninguna copia del HTML dentro del proyecto ni incorporarse a Git.

Cada alta incorpora además un banner original. Elegir aleatoriamente un PNG de otro autor en `viewer/static/author_banners/` como referencia de estilo; generar con OpenAI Image API una escena nueva y reconocible del autor, sin copiar el personaje ni el fondo de referencia, manteniendo dimensiones, relación de aspecto, tratamiento gráfico, ausencia de texto y calidad del catálogo. Guardar en `viewer/static/author_banners/<id>.png` y verificar tamaño y render. La clave se lee sólo desde `OPENAI_API_KEY`; no se imprime ni persiste. Este paso consume API y debe ejecutarse de manera editorial explícita, nunca silenciosamente al buscar o crear un borrador.

## Estructura canónica del contenido

Toda ficha creada a partir de este proceso usa exactamente un título `## <Nombre>` y las siguientes secciones `###`, en este orden y sin renombrarlas:

1. `Perfil histórico`
2. `Contexto intelectual`
3. `Obras y transmisión`
4. `Tesis y conceptos centrales`
5. `Problemas e interpretaciones`
6. `Recepción e influencia`
7. `Cautelas historiográficas`
8. `Fuente editorial`

Se permiten subtítulos `####` dentro de una sección, pero no se permiten otras secciones `###`. Cada párrafo debe cumplir una función distinta, separar hechos de interpretaciones y mantener una línea física por párrafo. `Fuente editorial` identifica la entrada y la edición SEP consultadas, y declara que se trata de una síntesis original fiel en español. No copiar ni traducir la entrada completa; las citas textuales deben ser breves, necesarias, entrecomilladas y atribuidas. Si no hay entrada individual de SEP, explicitarlo y usar una fuente alternativa con licencia compatible o redactar una síntesis propia basada en fuentes citadas.

La UI añade después del cuerpo las secciones **Apariciones**, **Recursos relacionados** y **Fuentes**. No incluirlas en `body_md`, no cambiar su orden y no resumirlas ni paginarlas: **Apariciones** se conserva tal cual, derivada íntegramente del corpus local.

1. Buscar primero en `carrera/autores/*.json` por nombre y aliases. Usar una ficha global para el mismo autor, compartida entre materias; no crear copias por libro. El ID es estable, en minúsculas con guiones (`^[a-z][a-z0-9-]{0,63}$`).
2. Cuando se soliciten autores presentes en una materia, comprobar su mención en el corpus y guardar una fuente local con `kind: "local"`, `repo` (por ejemplo `12001`), `path` relativo y `label`. No inferir inclusión en el examen ni aprobación académica por esa mención.
3. Preparar JSON de versión 1 con `id`, `name`, `aliases` (1–20), `body_md` (hasta 100 000 caracteres), `sources` (1–30) y `review_status` (`draft` o `reviewed`). Fuentes web: `kind: "url"`, `ref` y `label`. Conservar campos adicionales existentes, especialmente `wikipedia`, `editorial_note` y procedencia. `reviewed` habilita apariciones en libros; usarlo sólo después de revisar identidad, aliases, fuentes y contenido, sin confundirlo con validación de todas las tesis históricas.
4. Para una ficha basada en Wikipedia, consultar el artículo y registrar revisión `oldid`, URL, fecha, historial, licencia textual y secciones utilizadas. Seleccionar biografía/obras/pensamiento y conservar cautelas históricas; convertir el contenido a Markdown, sin navegación o elementos de interfaz. Añadir retrato y galería de imágenes relevantes del artículo, alt descriptivo y multimedia disponible mediante enlaces al original. Verificar los enlaces y conservar páginas de archivo y licencias individuales en «Fuentes de las imágenes» al final; no presentar el nombre de archivo o «Archivo y créditos» junto al retrato. No asumir que todos los archivos de Wikimedia comparten licencia. Mantener `wikipedia.images`, `multimedia` y las fuentes de la ficha acordes al contenido.
5. Revisar aliases con el catálogo completo: sin colisiones normalizadas, palabras comunes ni nombres ambiguos. Incluir variantes lingüísticas inequívocas (`Aristóteles` / `Aristotle`) cuando aparezcan en el corpus. El matcher ignora mayúsculas y acentos y expande tratamientos explícitos (`St.`, `Saint`, `San`, `Santo`, `Santa`), de modo que una ficha con `Santo Tomás de Aquino` también resuelve `Tomás de Aquino` y `St. Tomas de Aquino`. No usar «Tales» o «Zenón» solos para detección automática. La UI busca por nombre/aliases primero y sólo pasa al contenido si no hay coincidencias de nombres.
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

El catálogo presenta un banner original PNG por autor, copiado a `viewer/static/author_banners/` desde los archivos proporcionados en `Downloads/bgs`. La correspondencia entre números y autores está en [`viewer/author_art/import_banners.py`](../../viewer/author_art/import_banners.py). La ficha conserva el mismo contenido Markdown y la misma familia tipográfica en toda su extensión.

La ficha seleccionada dispone de contenido expandible con «…» después de un tramo de lectura amplio; no muestra el control cuando todo el texto cabe. Muestra las imágenes en línea; en el catálogo oculta los créditos plegables si los hubiera, pero conserva sus datos en el Markdown canónico. Las apariciones y los recursos relacionados se cargan automáticamente completos, sin paginación. Cada aparición muestra materia, título e iconos de formato MD/PDF; no muestra fecha de modificación. Recursos relacionados y fuentes permanecen debajo. «Editar ficha» flota arriba a la derecha. La búsqueda ignora acentos y mayúsculas y prioriza nombre y aliases; si no hay coincidencia, busca en el contenido. «aris» encuentra Aristóteles. El popup del lector mantiene la ficha completa; foco dentro del contenido recortado lo expande.

Validar el catálogo, aliases, links y Markdown; probar búsqueda, expansión, apariciones, edición y conflicto en escritorio/móvil. Pruebas relevantes: `viewer/tests/test_authors_generation.py`, `author_model.test.cjs`, `browser_authors_catalog.js`, `browser_authors_rich.js`. El catálogo actual tiene 47 autores; al incorporar fichas, actualizar las expectativas de cantidad sin quitar las comprobaciones existentes. Las escrituras de QA deben ser temporales o interceptadas; no editar fichas reales para probar conflictos.
