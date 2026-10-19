# Carrera Filo

## Orbe

El acceso **ORBE** (`#/base/__orbe__`) abre la pantalla inicial del futuro grafo de autores, conceptos e ideas. Esta primera iteración conserva una presentación de carga: esfera Crystalized Ball arriba y nombre Orbe con Tech Text debajo, sobre fondo oscuro. Los efectos originales de React Bits están adaptados al viewer y servidos localmente; movimiento reducido muestra una esfera y un título estáticos. El grafo queda para próximas iteraciones.

## Autores

El catálogo **AUTORES** del viewer (`#/base/__autores__`) comparte fichas entre materias. Las fichas se almacenan en [`autores/`](autores/): Heráclito, Sócrates, Platón y Aristóteles. Cada una registra nombre, aliases, Markdown, fuentes y estado editorial.

Sólo las fichas `reviewed` aparecen en los libros. Para editar una ficha, usar **Editar ficha global**: guarda con revisión y respaldo, y actualiza todas sus apariciones. El índice de apariciones se calcula al solicitarlo; no modifica fuentes ni comentarios personales.

Las fichas son una orientación introductoria con fuentes académicas; no sustituyen las distinciones y traducciones trabajadas en cada materia. Expandir el catálogo requiere fuentes y revisión explícitas. Conservar `id` al corregir nombre o aliases.
