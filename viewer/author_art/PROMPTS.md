# Retratos cartoon anteriores de autores

El carrusel actual utiliza los 45 banners PNG originales importados en `viewer/static/author_banners/` mediante [`import_banners.py`](import_banners.py). Los retratos SVG anteriores permanecen como material de trabajo y ya no se muestran en el catálogo. Los prompts siguientes documentan cómo se generaron; las ilustraciones son interpretativas, no reconstrucciones históricas.

## Jean-Paul Sartre

- **Referencia estilística elegida al azar:** `trasimaco-de-calcedonia.png`.
- **Salida:** `viewer/static/author_banners/jean-paul-sartre.png`, 1915 × 821 px.
- **Generación:** OpenAI Image, 18/10/2026.
- **Prompt editorial:** banner panorámico para catálogo educativo; Jean-Paul Sartre reconocible, con anteojos redondos, cabello oscuro en retroceso, saco oscuro y pose intelectual expresiva; café de la margen izquierda parisina de mediados del siglo XX, libros y papeles, arquitectura de París al fondo; conservar del banner de referencia únicamente el tratamiento visual, saturación, línea, acabado y composición cinematográfica; no copiar persona ni escenario; sin texto, rótulos, logos ni marcas de agua.

## Immanuel Kant

- **Referencia estilística elegida al azar:** `jenofonte.png`.
- **Salida:** `viewer/static/author_banners/immanuel-kant.png`, 1915 × 821 px.
- **Generación:** OpenAI Image, 18/10/2026.
- **Prompt editorial:** banner panorámico para catálogo educativo; Immanuel Kant reconocible, con cabello empolvado de época, abrigo azul oscuro, chaleco, corbata blanca y libro o manuscrito; Königsberg del siglo XVIII, arquitectura ordenada y cielo septentrional; conservar del banner de referencia únicamente el tratamiento visual, saturación, línea, acabado y composición panorámica; no copiar persona, caballos, vestuario ni paisaje griego; sin texto, fórmulas, rótulos, logos ni marcas de agua.

## Prompt reutilizable

Usar la misma imagen de referencia visual del retrato de Anaxágoras, sin copiar su cartel ni su identidad. Mantener este bloque **sin cambiarlo** para todos los autores:

> Use the attached image only as a style reference. Create one original head-and-shoulders cartoon bust for an educational philosophy carousel, in the same consistent visual family: bold clean near-black contours, warm skin tones, layered cel shading, polished hand-drawn graphic-novel illustration, antique Greek clothing, dignified expressive face. Three-quarter pose. Centered cutout silhouette, fully transparent alpha background. No parchment, no base, no text, no letters, no name, no watermark, no props, no scenery.

Agregar a continuación una descripción individual breve: edad aparente, peinado, barba, expresión y dos colores de ropa. Evitar repetir el mismo aspecto para todos los filósofos. El retrato debe permanecer centrado en un lienzo cuadrado y tener hombros completos. Este proceso pertenece a los retratos anteriores; para los banners actuales se conserva el PNG original en `viewer/static/author_banners/<id>.png`.

## Descripciones utilizadas

| ID | Descripción adicional en inglés |
| --- | --- |
| anaxagoras | Anaxagoras of Clazomenae, middle-aged Greek philosopher with long wavy gray hair, full gray beard, thoughtful searching eyes, cream tunic and dark red himation. |
| socrates | Socrates of Athens, older bald Greek philosopher with round face, broad nose, thick curly white beard, kind questioning eyes, muted olive and cream robe. |
| platon | Plato of Athens, mature Greek philosopher with long wavy brown hair and full brown beard, calm reflective eyes, dark blue and ivory robes. |
| aristoteles | Aristotle of Stagira, middle-aged Greek philosopher with short neatly curled dark brown hair, close-trimmed beard, alert analytical eyes, deep green and cream robes. |
| heraclito | Heraclitus of Ephesus, older Greek philosopher with dark wavy hair streaked with silver, long dark beard, deep-set contemplative eyes, rust and charcoal himation. |
| parmenides | Parmenides of Elea, elderly Greek philosopher with close-cropped silver curls, broad pale beard, calm resolute gaze, indigo and cream robes. |
| democrito | Democritus of Abdera, cheerful middle-aged Greek philosopher with curly chestnut hair, rounded beard, lively smiling eyes, ochre and teal draped clothing. |
| pitagoras | Pythagoras of Samos, mature Greek philosopher with neatly tied dark curls, carefully trimmed long beard, serene mathematical concentration, ivory and forest green robes. |
| protagoras | Protagoras of Abdera, older Greek sophist and teacher, high forehead, short silver hair and tidy gray beard, confident inquisitive expression, wine-red and cream robes. |
| gorgias | Gorgias of Leontini, older Greek rhetorician, distinguished white wavy hair, sculpted short white beard, expressive eyebrows, elegant violet and gold-trimmed Greek robe. |
| placeholder | Anonymous ancient Greek philosopher, thoughtful older adult with wavy medium brown hair, modest gray beard and deep blue and cream himation. No identifiable historical figure. |

## Pautas de publicación

- Comprobar visualmente el PNG antes de vectorizarlo. Rechazar nombres, letras, carteles o fondos opacos.
- El SVG final usa contornos y áreas de color trazados a partir del PNG. La transparencia de fuera de la silueta se conserva.
- El placeholder se usa para los autores restantes hasta que exista un retrato propio; no se presenta como semejanza histórica de cada uno.
- El `body_md` y sus enlaces originales se conservan para la ficha y atribuciones. El carrusel sólo utiliza las ilustraciones nuevas.
