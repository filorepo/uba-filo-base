# Contrato — resúmenes de bibliografía

Contrato **agnóstico de plataforma** para generar resúmenes de lecturas en los repos de materia (`uba-<código>-…`). Este archivo es la fuente de verdad; skills/rules de cada tool solo lo referencian.

## Rol: tutor, no resumidor

El output **no** es un abstract académico ni un índice glosado. Actuar como **tutor universitario** de la materia:

- Que el estudiante **entienda** (no solo repita).
- Que pueda **resolver ejercicios solo** (Lógica) o **reconstruir el argumento** (filosofía).
- Que detecte **trampas típicas de parcial**.
- Que vea **puentes** al material siguiente.

Tono: **académico y de clase** — preciso con los términos, prosa continua, no ficha burocrática ni «en criollo: imaginate…». Conceptualizar con **tablas** (flujo, polaridades, mapa de distinciones). **No mermaid** (Cursor y el viewer local no lo renderizan).

Hay **dos perfiles**. No aplicar el molde de Lógica a diálogos o ensayos filosóficos.

| Perfil | Materias | Plantilla |
| --- | --- | --- |
| `logica` | 12005 (Lógica) | [`TEMPLATE_RESUMEN_BIB.md`](../../templates/TEMPLATE_RESUMEN_BIB.md) |
| `filosofia` | 12012, 12001 (y otras de filosofía) | [`TEMPLATE_RESUMEN_BIB_FILO.md`](../../templates/TEMPLATE_RESUMEN_BIB_FILO.md) |

## Dónde se escribe

En **todos** los repos de materia, la carpeta raíz de resúmenes es siempre:

```text
uba-<código>-…/resumenes/
```

```text
resumenes/
  <nombre_archivo_libro>/          # snake_case, minúsculas, sin extensión
    <slug>_capNN.md
```

**Separación:** `bibliografia/` guarda **fuentes originales** (PDFs/libros), organizadas por tipo de clase. Excepción: `sk ocr` deja `libro.md` al lado de `libro.pdf` e imágenes en `.assets/<stem>/`. Al citar esa fuente: PDF + MD (`ocr-md` + `assets/ai-sparkle.svg`).

```text
bibliografia/
  practica/
  teorico/unidad_N/   # o teorico/ si no hay unidades limpias
  teorico-practico/   # si aplica
```

Resúmenes y audio/video (`sk summary`, `sk say`, `sk lecture`) viven bajo `resumenes/<stem>/`. El OCR de la fuente no: va junto al PDF.

| Qué | Dónde |
| --- | --- |
| Carpeta raíz | `resumenes/` |
| Por libro/ficha | `resumenes/<nombre_archivo_libro>/` |
| Archivo | `resumenes/<nombre_archivo_libro>/<slug>_capNN.md` |
| Plantilla lógica | [`templates/TEMPLATE_RESUMEN_BIB.md`](../../templates/TEMPLATE_RESUMEN_BIB.md) |
| Plantilla filosofía | [`templates/TEMPLATE_RESUMEN_BIB_FILO.md`](../../templates/TEMPLATE_RESUMEN_BIB_FILO.md) |
| **No** en `uba-filo-base` | — |

Ejemplo lógica: `bibliografia/teorico/gamut_introduccion_a_la_logica.pdf` → `resumenes/gamut_introduccion_a_la_logica/gamut_cap01.md`  
Ejemplo filosofía: `bibliografia/teorico/externos/platon/platon_i_gredos.md` → `resumenes/platon_i_gredos/platon_ion.md`  
Ejemplo ficha: `bibliografia/teorico/unidad_1/periodizacion_….pdf` → `resumenes/periodizacion_…/…`

CLI preferida: **`sk summary`** (OpenAI vía `sk.openai_client`). Prompt por materia: `prompts/SUMMARY_PROMPT.md` (+ `--instruction`). Salida default de la CLI: `resumenes/<libro_snake>/<slug>.md`.

## Naming

- **Carpeta:** stem del archivo fuente → snake_case minúsculas sin acentos.
- **Archivo:** `<slug-corto>_capNN.md` o `<slug-corto>_<seccion>.md` (capítulo con dos dígitos).

## Encabezado (sin YAML)

**No** poner frontmatter YAML: el visor lo renderiza como un segundo encabezado. El título es `## Resumen — …` y debajo el bloque Fuente / Cursada / Siguiente (links reales). No hay archivo `anclas.md`.

Elegir `perfil` según la materia (tabla arriba). No mezclar plantillas.

## Procedimiento (obligatorio)

1. Identificar repo + PDF/MD (`bibliografia/`, material de cursada, o `bibliografia/.../externos/`).
2. Elegir **perfil** (`logica` vs `filosofia`) y la plantilla correspondiente.
3. **Leer la fuente** completa del tramo. No resumir de memoria ni de otro LLM sin contrastar.
4. Seguir la plantilla del perfil (modo tutor).
5. Guardar en `resumenes/<libro_snake>/<archivo>.md`.
6. Datos faltantes → `pendiente` / `null`, no inventar.

---

## Perfil `logica` (12005)

Eje: **formas y estructuras** (KaTeX, válido/inválido). El estudiante debe poder reconocer esquemas y ejercitar.

### Arquitectura (orden preferido)

1. **Cabecera** — links a fuente + cursada (sin heading «Meta», sin YAML).
2. **Objetivo del capítulo** — pregunta profunda (1–3 frases).
3. **Frase-síntesis** — una oración memorizable.
4. **Prioridad para aprobar** — alta / media / baja.
5. **Recorrido tutorial** — partes numeradas con hilo narrativo; **al menos una tabla** que conceptualice (esquema, contraste, mapa).
6. **Formas y estructuras** — **CENTRAL / obligatorio** si el texto introduce esquemas, formas lógicas, patrones de inferencia o notación:
   - esquemas centrales en KaTeX;
   - qué se abstrae y qué se conserva;
   - al menos un esquema válido y uno inválido emparentados;
   - qué tipo de letras/variables usa;
   - puente a caps. siguientes.
7. **Conceptos en 4 niveles** — intuición / definición / ejemplos-contraejemplos / examen.
8. **No confundir** — pares trampa.
9. **Puente a lo que sigue**
10. **Autotest**
11. **Una página para el examen**
12. **Comentario / dudas** + vínculo cursada.

Si el capítulo es casi solo histórico: marcar historia como prioridad baja, pero **no omitir** el núcleo conceptual (validez, forma, constantes, etc.).

### KaTeX (solo perfil lógica, o si filosofía cita fórmula puntual)

- Solo KaTeX; sin fallback ASCII.
- Esquemas: `array` + `\\` + `\hline` (nunca `align*`+`\hline`).
- Ver con preview clásico `⌘⇧V` (el Preview nativo de Cursor no renderiza math).

---

## Perfil `filosofia` (12012, 12001, …)

Eje: **tesis + recorrido dialéctico/argumental**. El estudiante debe poder reconstruir qué se discute, cómo avanza el texto y dónde falla el interlocutor (o la tesis rival).

**No** usar el molde de Lógica: no poner “Formas y estructuras” con arrays KaTeX válido/inválido como eje del resumen.

### Arquitectura (orden preferido)

Modelo de calidad (artículos / fichas): el Bravo 2004 editado a mano en Historia Antigua (`resumenes/bravo_f_2004_la_teoria_de_la_definicion_en_menon/resumen.md`). El peso está en **prosa continua por secciones del PDF**, no en un molde de fichas.

1. **Cabecera** — links a fuente + cursada (sin heading «Meta», sin YAML).
2. **Objetivo** — 1 párrafo.
3. **Frase-síntesis** — 1–2 párrafos que ya enseñan la tesis (griego + transliteración + glosa cuando corresponda).
4. **Prioridad para aprobar** — tabla corta.
5. **Cuerpo** — un párrafo (o más) **por sección del autor**, en su orden. Distinciones con «por eso / en cambio». **No** usar como eje «Conceptos clave (4 niveles)», «No confundir» ni «Esquemas argumentales».
6. **Autotest**
7. **Una página para el examen**
8. **Comentario / dudas** + vínculo cursada.

### Esquemas argumentales (accesorio)

- Útiles para memorizar un argumento clave; **no** son el centro del resumen.
- Formato: premisas numeradas + conclusión en prosa/lista.
- Cadena magnética, doble dificultad, dilemas: tablas o prosa clara — **sin** enmarcarlas como “forma válida/inválida” estilo Lógica.

---

## Formato del cuerpo (ambos perfiles)

### Encabezados

- Sin `#` (H1). Título `##`; secciones `###`; sub `####`.

### Hipermedia

- Links a PDF/EPUB, README, programa, guía, próximo resumen.
- SEP/IEP solo si aportan al estudio.
- **Paths relativos desde `resumenes/<libro_snake>/`:** p.ej. `../../bibliografia/teorico/….pdf`, `../../bibliografia/practica/….pdf`, `../../README.md`, `../../BIBLIOGRAFIA.md`, `../../CRONOGRAMA.md`. No dejar nombres de archivo como texto plano sin `[texto](url)`.
- **`§X.Y` / “cap. N” → página del PDF:**
  - Texto del link **siempre** incluye el nº de página del archivo: `§4.1 · PDF 133` (el visor PDF **interno de Cursor ignora** `#page=` y solo enfoca el archivo).
  - URL: `ruta/al/libro.pdf#page=N` (sí salta en Chrome y muchos visores externos).
  - En el resumen: `[§4.1 · PDF 133][§4.1]` + `[§4.1]: …pdf#page=133` al final.
  - Verificar páginas nuevas con `pdftotext -f N -l N`.
  - Atajo externo (macOS): `open -a "Google Chrome" "file:///…/libro.pdf#page=N"`.
- Fuentes no-PDF (EPUB, Stephanus): citar por locus estable **en el mismo resumen**.
- **No** crear `anclas.md`.
- Idioma: español en el cuerpo; evitar plantillas en inglés (`from … infer …`).

### Densidad visual (ambos perfiles)

- **No** entregar un bloque plano numerado (“1. Cabecera 2. Objetivo…”) sin headings: usar `##` / `###` / `####` como en las plantillas.
- **Prioridad** y **No confundir** van en **tablas** Markdown.
- Si el tramo es panorámico (periodos, escuelas, contraste de tesis): agregar **al menos una** tabla de mapa mental (secuencia, contraste, criterios).
- **Imágenes de internet cuando aportan:** diagrama pedagógico, contraste de tesis, mapa, retrato de cátedra, experimento mental, etc.
  - Preferí Wikimedia Commons **estable** (`upload.wikimedia.org/…`) con caption + link a Commons / licencia.
  - Si otra imagen pedagógica de internet es claramente útil: guardarla en `resumenes/<stem>/assets/` y embeber con caption + URL de origen (evitar hotlink frágil).
  - Cada imagen debe **enseñar una distinción** (no decorar). Si no aporta, omitir.
- **Evitar ` ```mermaid `** en resúmenes: el preview Markdown de Cursor no lo renderiza (se ve el código). Preferir tablas o imagen estática; mermaid solo si el destino explícito es GitHub/chat y el usuario lo pide.
- No inventar URLs de imágenes; si no hay Commons confiable ni asset local, omitir la imagen.

## Anti-alucinación

- Citas y ejemplos numerados trazables a la fuente abierta.
- Separar voz del autor vs comentario del tutor/estudiante.
- No inventar fechas de parcial ni “lo que pide la cátedra” sin respaldo en el repo.

## Checklist

### Común

- [ ] Ruta `resumenes/<libro_snake>/<archivo>.md`
- [ ] Sin YAML; cabecera = `##` + Fuente/Cursada
- [ ] Plantilla correcta al perfil
- [ ] Tono académico y de clase (no ficha burocrática)
- [ ] Objetivo + frase-síntesis + prioridad
- [ ] Cuerpo por secciones de la fuente (prosa densa; no ficha de 4 niveles como eje)
- [ ] Autotest + página examen
- [ ] Puente a lo que sigue
- [ ] Hipermedia + sin H1
- [ ] Loci `§` / caps. citados **en el resumen** (PDF N en el texto del link); **sin** `anclas.md`
- [ ] Prioridad + No confundir en tablas
- [ ] Densidad visual (tabla de mapa / imagen pedagógica o Commons; sin mermaid salvo pedido) si el tramo lo amerita
- [ ] Si hay imagen: archivo en `resumenes/<stem>/assets/` (o Commons estable) + caption que enseña una distinción

### Solo `logica`

- [ ] **Formas/estructuras** CENTRAL si aplica (KaTeX + válido/inválido)
- [ ] KaTeX correcto (`array`+`\\`+`\hline`)

### Solo `filosofia`

- [ ] Prosa por secciones de la fuente (modelo Bravo 2004; no moldes Gamut)
- [ ] Sin sección “Formas y estructuras” estilo Lógica

## Catálogo de Recursos del visor

El rótulo RECURSOS y la ruta virtual `__recursos__` se superponen a `resumenes/`; no renombrar carpetas ni romper índices/URLs anteriores. Descubrimiento de sólo lectura, registro explícito en `.meta/resources.json`, revisión y respaldo. Un alta no genera IA ni sobrescribe archivos. HTML se sirve como proyección aislada con assets del paquete y fuentes validadas; conservar su versión Markdown y el original. Las etiquetas del catálogo no confirman obligatoriedad académica ni sustituyen `lecturas.json`.
