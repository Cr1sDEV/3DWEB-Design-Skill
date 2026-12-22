# Movimiento con una función

Define qué notar, qué dispara el cambio y cómo termina. Ajusta intensidad al uso (más expresión en cultural, más sobriedad en operación diaria).

## Botones y transiciones

| Función | Respuesta | Implementación |
| --- | --- | --- |
| Acción destacada | Barrido/relleno radial | Capa inferior recortada; asegura contraste en todo el barrido |
| Enlace editorial | Línea desde inicio de lectura | Anima `scaleX` sin variar el ancho |
| Avanzar o volver | Flecha hacia destino | Desplaza solo el icono manteniendo área pulsable |
| Acción frecuente | Presión corta y superficie | Hundimiento en `:active` sin mover vecinos |
| Filtro o pestaña | Indicador persistente | Estado semántico + marca no solo por color |
| Guardar o enviar | Espera y confirmación | Reserva ancho, evita doble envío, anuncia y permite reintento |
| Panel o diálogo | Fondo atenuado y entrada corta | Gestiona `Escape`, foco inicial, cierre y retorno |
| Cambio de paso (1→4) | Direccional interrumpible | `aria-current="step"`, `[data-step-panel]` y `data-step-dir` desde pose visible |
| Hito / ticket 3D | Barrido + sello + bandeja escalonada | `stage-choreo.mjs` (`milestoneTrack`, `steppedDrawer` `steps(N, end)`, `[data-scan]`, `[data-stamp]`) |
| Cajón editorial y CTA rodante | Borde líder + texto vertical | `[data-lead-drawer]` (`--lead-delay`), `[data-roll-btn]`, `columnParallax` |
| Cambio de vista | Fundido/máscara/elemento | Conserva URL, scroll y foco; fallback inmediato |

Tiempos base: 90–150 ms pulsación, 160–240 ms controles, 240–400 ms vistas. Interrumpe desde valor visible (último gesto gana). Evita `transition: all` y lógica atada a `animationend`. Reutiliza [motion.css](../assets/motion.css) (`data-fx`, `data-step-panel`, `data-reveal`, `data-scan`, `data-stamp`, `data-drawer`, `data-marquee`, `data-pill-expand`, `data-lead-drawer`, `data-stagger-drawer`, `data-roll-btn`, `data-spotlight`, `data-border-glow`, `data-specular`, `data-tab-progress`, `data-accordion-gallery`, `data-tilted-card`, `data-peek-rating`, `data-bell-toggle`, `data-rubber-segment`, `data-code-slots`, `data-reticle`, `data-magnet`, `data-viewfinder`, `data-scroll-progress`, `data-hover-stage`, `data-hotspot`, `data-scallop`, `data-nav-tilt`) con [step-scene.mjs](../assets/step-scene.mjs), [stage-choreo.mjs](../assets/stage-choreo.mjs) (`scrollSpine`) y [ui-kit.mjs](../assets/ui-kit.mjs) (`staggeredDrawer`, `tiltedCard`, `accordionGallery`, `peekRating`, `bellToggle`, `optionWheel`, `edgeGlow`, `autoTabs`, `viewFilter`, `magnetPull`).

## Fondos que acompañan el contenido

- **Luz o textura:** desplaza reflejo en pseudo-elemento al cambiar variante; evita filtros grandes por cuadro.
- **Ilustración por capas:** separa SVG y mueve un detalle reservando área de texto.
- **Patrón generativo:** Canvas ligado a datos/selección; reutiliza geometría, limita FPS y no uses estado React por cuadro.
- **Shaders WebGL atmosféricos:** `Light Rays`, `Plasma` o `Particle Rays` (`--focus carrusel`); máx. 1 por pantalla con fallback estático.
- **Transición ambiental:** fundido por opacidad cancelando cargas antiguas; reserva imagen inicial.
- **Lectura/tareas densas:** fondo estable, movimiento solo donde cambia el dato.

Decorativos fuera del árbol accesible (`pointer-events: none`). Pausa fuera de vista o pestaña oculta, ofrece pausa accesible si sigue animando y responde en vivo a `prefers-reduced-motion: reduce`.

## Verificación

Prueba reposo, entrada/salida rápida, foco, toque sin hover, pulsaciones repetidas, contraste en toda la transición, sin JS de animación, movimiento reducido, pausa y móvil (desbordamiento y trabajo en reposo). Mide antes de afirmar fluidez.
