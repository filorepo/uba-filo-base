# Design system del viewer

## Alcance

Este documento define el estándar visual e interactivo para nuevas secciones del viewer. Complementa [calidad](viewer-calidad.md) y [mantenimiento](mantenimiento-viewer.md). Aplicarlo al crear o modificar tarjetas reordenables; no habilita arrastre ni migraciones en otras secciones sin pedido. HOME queda fuera del alcance actual.

## Tarjetas compactas reordenables

Usar la cuadrícula `.reorder-grid` y las tarjetas `.reorder-card`, junto a las clases propias del componente. Los tokens compartidos viven en `viewer/static/screens.css`: `--reorder-card-padding: 16px`, `--reorder-card-gap: 12px`, `--reorder-card-min-width: 260px`, `--reorder-card-title-size: 16px`, `--reorder-card-lift: 1.015` y `--reorder-control-size: 36px`. El ancho mínimo se limita al 100% del contenedor para no desbordar móvil. Reducir decoración y espacios, no ocultar contenido esencial; descripciones extensas pueden usar un desplegable rotulado. Mantener título completo, estado y acciones disponibles.

El cuerpo de la tarjeta es la superficie de arrastre. No agregar un botón, agarradera o icono separado para mover. Cursor `grab` sobre el cuerpo y `grabbing` durante el gesto. Las tarjetas llevan `draggable`, foco de teclado visible, etiqueta accesible, ayuda y `aria-keyshortcuts`. `Alt + flechas` mueve un puesto entre tarjetas visibles, conserva foco y anuncia guardado o error. No interceptar composición, AltGraph ni atajos desde controles internos.

Enlaces, botones, formularios, selectores, campos editables y summaries mantienen su uso normal y no inician ordenamiento. Los enlaces internos llevan `draggable="false"`; no extender un enlace invisible sobre todo el cuerpo de una tarjeta reordenable. El inicio del puntero sobre un control debe bloquear el arrastre del contenedor.

Durante el gesto, usar el controlador compartido `ViewerReorder.mount` de `reorder_cards.js`. La tarjeta se levanta con el preview nativo y deja un espacio explícito con «Soltar aquí», título y posición. Al pasar por otra tarjeta, el espacio cambia de posición y las vecinas se desplazan con una animación de 210 ms (FLIP). La posición del espacio es exactamente la que se guardará. En grillas de varias columnas, la mitad izquierda/derecha indica antes/después; en una columna se usa arriba/abajo. Mantener estable el destino con el puntero quieto para evitar oscilaciones.

La cuadrícula recibe `is-sorting`; todas las tarjetas y el espacio tienen borde punteado de 3 px (`--reorder-drop-border`), compensando el padding para no cambiar las dimensiones. El espacio agrega fondo de acento suave y una etiqueta legible. No usar sólo una línea superior/inferior o una sombra como señal de destino. No aplicar zoom out a la página ni a toda la grilla. El movimiento es una previsualización en DOM, nunca una escritura: Escape, soltar fuera, navegar o cambiar de tamaño restaura el orden y limpia estilos/animaciones sin guardar. Sólo un drop válido llama al guardado del dominio. Movimiento reducido mantiene el espacio y desplazamiento instantáneo, sin animación. El estado accesible anuncia posición y cancelación.


## Acciones y color

Las acciones inferiores se alinean al pie de la tarjeta. La papelera Iconoir `trash`, de sólo icono, se ubica siempre abajo a la derecha con el mismo padding del contenedor y un área de 36 px. Usar el estilo rojo compartido, etiqueta accesible, tooltip y foco visible. No inventar iconos Unicode o SVG para controles. La acción primaria «Agregar» reutiliza `.ui-button.add-button`: peso 700, área mínima 44 px, padding 10 × 16 px, esquinas 10 px y separación 10 px. Usa Iconoir `plus` a 26 px con variante bold de trazo 2,25, no un carácter de texto; el icono es decorativo y la etiqueta da el nombre accesible. Verde #207f4e con texto blanco en claro, #62c38f con texto oscuro en oscuro; hover y foco conservan contraste y geometría. El título del header usa fondo verde muy claro, borde suave y color de texto accesible, conservando la geometría y el truncado.

## Persistencia y seguridad

No guardar al iniciar o cancelar el gesto. Al soltar, mantener visible la posición propuesta mientras se guarda, sin un salto al orden anterior; si falla, restaurar el orden confirmado. Guardar el orden completo por IDs estables y ámbito, con revisión optimista, lock, respaldo y reemplazo atómico. Un conflicto o fallo conserva el orden anterior, anuncia el problema y ofrece refrescar. No aplicar respuestas tardías a otra página. Con filtros, conservar posiciones de elementos ocultos.

La papelera no define por sí sola qué se borra: la confirmación debe explicar alcance real y recuperación. Recursos conserva su borrado explícito de archivos aprobados con respaldo; TPs sólo oculta la tarjeta mediante preferencias reversibles y ofrece Restaurar, sin tocar fuentes, entregas, índices ni notas. Nunca copiar una operación destructiva a otra sección por imitar su apariencia.

## Referencias y pruebas obligatorias

Implementaciones de referencia: `organization_ui.js` para Recursos y `coursework_ui.js` para TPs; controlador visual compartido en `reorder_cards.js`, estilos y tokens en `screens.css`. Backend: `resources.py` y `coursework.py`. Antes de extender, leer sus invariantes y mantener APIs de dominio separadas.

Verificar arrastre nativo desde el cuerpo, espacio de inserción exacto, desplazamiento de vecinas, puntero estable, destino antes/después, Escape y drop fuera sin POST, ausencia de agarradera, controles independientes, alternativa de teclado, recarga y persistencia, conflicto, navegación durante guardado, claro/oscuro, movimiento reducido y móvil. Usar fixtures o APIs interceptadas, nunca contenido académico real ni API paga. Pruebas de referencia: `browser_reorder_preview.py`, `browser_resource_order.js`, `browser_coursework_view.py`, `resource_order.test.cjs`, `test_resource_order.py` y `test_coursework_view.py`. Después de cambios, reiniciar el servidor local y comprobar la app recargada.
