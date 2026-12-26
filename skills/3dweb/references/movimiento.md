# Movimiento con una función

Define qué notar, qué dispara el cambio y cómo termina; ajusta intensidad al rubro.

## Botones y transiciones

| Función | Respuesta | Implementación |
| --- | --- | --- |
| Acción destacada | Barrido/relleno radial | Capa recortada; contraste íntegro |
| Enlace editorial | Línea desde inicio | Anima `scaleX` sin variar ancho |
| Avanzar o volver | Flecha al destino | Mueve solo icono; mantiene área táctil |
| Acción frecuente | Presión corta | Hundimiento `:active` sin mover vecinos |
| Filtro o pestaña | Indicador persistente | Estado semántico + marca no solo color |
| Guardar o enviar | Espera y confirmación | Reserva ancho, sin doble envío, reintento |
| Panel o diálogo | Fondo atenuado | `<dialog closedby="any">` + `dialogLightDismiss`, `Escape`, foco y retorno |
| Paso (1→4) | Direccional interrumpible | `aria-current="step"`, `[data-step-panel]`/`data-step-dir` |
| Hito / ticket 3D | Escaneo + sello + cajón | `stage-choreo.mjs` (`milestoneTrack`, `steppedDrawer`, `[data-scan]`) |
| Cajón y CTA rodante | Borde líder + texto vertical | `[data-lead-drawer]`, `[data-roll-btn]`, `columnParallax` |
| Cambio de vista | Fundido/máscara | `view-transition-class`, conserva URL/scroll/foco; fallback inmediato |

Tiempos y curvas: `90–150 ms` pulsación, `160–240 ms` controles, `240–400 ms` vistas; usa `ease-out` fuerte (`cubic-bezier(.23, 1, .32, 1)`, cajones `cubic-bezier(.32, .72, 0, 1)`), nunca `ease-in`, `transition: all` ni `scale(0)` (usa `scale(.95)` + `opacity: 0` con `transform-origin` en el disparador). **Frecuencia:** no animes comandos de teclado repetidos (100×/día); guarda `:hover` en `@media (hover: hover)`, interrumpe desde pose visible y evita lógica en `animationend`. Reutiliza [motion.css](../assets/motion.css) (`data-fx`, pasos, escaneo/sello, cajones, spotlight/borde/specular, acordeón/tilt, rating/campana, `data-magnet`, `data-viewfinder`, `data-scroll-progress`, `data-hover-stage`, `data-hotspot`, `data-scallop`, `[data-lazy-section]` y `[data-reveal-scroll]` bajo `@supports (animation-timeline: view())`, apagado en `prefers-reduced-motion: reduce`) con [step-scene.mjs](../assets/step-scene.mjs), [stage-choreo.mjs](../assets/stage-choreo.mjs) (`scrollSpine`, `frameScrub`) y [ui-kit.mjs](../assets/ui-kit.mjs).

## Fondos que acompañan el contenido

- **Luz/textura:** mueve reflejo en pseudo-elemento al cambiar variante; evita filtros pesados por cuadro.
- **Capas SVG:** separa planos y anima un detalle reservando área de texto.
- **Generativo:** Canvas ligado a datos; reutiliza geometría, limita FPS y evita estado React por cuadro.
- **Shaders WebGL:** `Light Rays`, `Plasma` o `Particle Rays` (`--focus carrusel`); máx. 1 por pantalla + fallback estático.
- **Ambiente:** fundido de opacidad cancelando cargas viejas; reserva imagen inicial.
- **Lectura densa:** fondo quieto; anima solo el dato cambiado.

Decorativos con `aria-hidden="true"` y `pointer-events: none`. Pausa con `inViewPause` fuera de vista/pestaña, ofrece pausa accesible y responde en vivo a `prefers-reduced-motion: reduce`.

## Verificación

Prueba reposo, entrada/salida rápida, foco, toque sin hover, clics repetidos, contraste durante la transición, sin JS, movimiento reducido, pausa y móvil (desbordamiento y CPU en reposo). Mide antes de afirmar fluidez.
