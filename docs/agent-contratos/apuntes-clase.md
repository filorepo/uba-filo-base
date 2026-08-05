# Contrato — Apuntes de clase (FI UBA)

Plantilla canónica: [`templates/TEMPLATE_CLASE.md`](../../templates/TEMPLATE_CLASE.md).

Los apuntes se escriben en el **repo de la materia**, no en este repo:

```text
uba-<código>-…/cursada/<teorico|practico|teorico-practico>/YYYY-MM-DD_tipo_tema.md
```

Ej.: `uba-12012-fundamentos-filo/cursada/teorico/2026-08-05_teorico_practica_filosofica_gesto_ion.md`

## Cuándo usar

- Apunte de una clase teórica, práctica o teórico-práctica.
- Notas a partir de grabación, dictado, campus o reconstrucción (ChatGPT/agente) de fragmentos.
- Cuando el usuario pida “apunte de clase”, “markdown de la clase”, “guardar la clase”.

## Principios

1. **Exhaustivo, no telegráfico.** Conservar argumentos, ejemplos, intervenciones de estudiantes y matices de la cátedra. Condensar solo repeticiones y muletillas.
2. **Organizado en bloques.** Un bloque = un tramo temático de la clase (no un “minuto a minuto”).
3. **Estructura fija** (secciones del template). No inventar secciones nuevas sin actualizar este contrato y el template.
4. **Diagramas cuando aclaran.** Preferir mermaid para cadenas causales, oposiciones y mapas de argumentos (p. ej. doble falla de la *téchne* en el *Ion*).
5. **Anclar a fuentes del repo.** Programa, cronograma, PDFs de `material/`, links del README de la materia.
6. **No inventar.** Si un pasaje de la grabación es ilegible, marcar `[¿?]` o “pendiente de confirmar”. No inventar citas textuales del autor clásico si no están en el material/clase.
7. **Fecha del archivo = fecha de la clase** (`YYYY-MM-DD`). Si hay duda, usar cronograma y anotarlo en Datos.

## Secciones obligatorias

| Sección | Qué va |
| --- | --- |
| Datos | Tipo, docente, aula/horario, unidad del programa, lecturas, fuentes del apunte |
| Mapa de la clase | Lista ordenada o mermaid del recorrido |
| Objetivo de la clase | 2–5 oraciones: qué se buscó hacer |
| Conceptos centrales | Lista o tabla término → sentido en la clase |
| Desarrollo | Bloques numerados con subtítulos; el cuerpo del apunte |
| Esquemas | Diagramas / tablas de argumentos (si aportan) |
| Citas / pasajes | Frases de la cátedra o del texto leído en clase |
| Discusión en clase | Intervenciones de estudiantes + respuesta docente |
| Conexiones | Programa, otras unidades, próxima clase |
| Preguntas abiertas | Para parcial / discusión (no inventar “la” respuesta) |
| Dudas | Pendientes del estudiante |
| Tareas | Lecturas / entregas |

## Naming

`YYYY-MM-DD_tipo_tema.md` — `tipo` ∈ `teorico` \| `practico` \| `teorico-practico`.  
`tema` en snake_case, corto pero informativo (autores o conceptos clave).

## Relación con resúmenes-bib

- **Apunte de clase** = lo que pasó en el aula (gesto pedagógico, recorrido, discusión).
- **Resumen-bib** = lectura tutor de un texto ([`resumenes-bib.md`](resumenes-bib.md)).
- No mezclar: si la clase lee un diálogo, el apunte cubre la sesión; un resumen-bib del *Ion* es otro archivo bajo `resumenes/`.
