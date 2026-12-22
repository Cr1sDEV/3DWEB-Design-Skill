# Catálogo de componentes e interacción

43 patrones evaluados para elegir con criterio. Prioriza claridad, rendimiento y accesibilidad.

## Selección y opciones

- **Presupuesto visual:** máx. **1 protagonista** (visor 3D, carrusel o stack), **1–2 apoyos** (nav, tarjetas o micro-UX) y **0–1 fondo WebGL**.
- **Opciones al usuario:** ejecuta `prepare.py --offline --propose <tipo>` (`tienda|saas|portafolio|eventos|auth|lanzamiento`) y ofrece **A · Recomendada, B · Expresiva y C · Ligera** con qué incluyen y qué evitar antes de codificar.

| Caso | Base | Evitar |
| --- | --- | --- |
| Tienda 3D | `circularCarousel` + `spotlightGrid` + `rubberSegment` | `captureWheel`, `cursor: none` |
| SaaS / IA | `Light Rays`/`Plasma` + `spotlightGrid` + `signalOrb` | >1 fondo WebGL |
| Portafolio | `scrollStack` + `circularCarousel` + `bounceCards` | Blur masivo móvil |
| Eventos | `tearTicket` + `pinCluster` + `Particle Rays` | Loop sin pausa |
| Auth / OTP | `codeSlots` (6 dígitos) + `foldSend` + `rubberSegment` | Efectos sobre inputs |
| Lanzamiento | `Particle Rays` + `curvedLoop` + `liquidDrag` | Ocultar sin JS |

Usa [ui-kit.mjs](../assets/ui-kit.mjs) + [motion.css](../assets/motion.css) en vanilla; en `--react` aplica equivalentes con mismos límites.

## Carruseles 3D y tarjetas

- **Accordion Gallery** (`accordionGallery`): 4–8 paneles flex (`[data-accordion-gallery]`) con foco en flechas y altura móvil fija.
- **Circular Carousel** (`circularCarousel`): anillo 3D con arrastre/teclado; limita DOM curvo y detiene giro en reducido.
- **Flex Carousel / Liquid Drag**: WebGL con lente u ola líquida; fallback sin WebGL, título HTML y sin `captureWheel`.
- **Infinite Spiral / Orbit Images**: hélice 3D o trayectoria SVG; menos blur móvil, `paused` y botones si hay clic.
- **Scroll Stack** (`scrollStack`): mazo `sticky` con escala/atenuación; sin `overflow: hidden` en ancestros.
- **Bounce Cards**: abanico con rebote (equipo/lookbook); toque explícito en móvil.
- **Spotlight / Border Glow** (`spotlightGrid`/`edgeGlow`): halo (`[data-spotlight]`) o borde cónico (`[data-border-glow]`); uno en móvil.
- **Tilted / Reflective Card** (`tiltedCard`): tilt 3D + brillo + giro `180°` con `Enter`; `webcam: false` por defecto en `Reflective`.
- **Lanyard (Portafolios 3D)**: credencial Three.js elástica con giro; carga diferida, `aria-label`, pausa fuera de vista y fallback `tiltedCard`.
- **Dome Gallery**: cúpula CSS 3D con arrastre y lightbox; controla `segments` y ofrece teclado.
- **Model Viewer (R3F)**: visor React (`glb`/`fbx`/`obj`) con `turntable` y `Ctrl/Cmd+rueda`; evalúa peso frente a `studio-3d.mjs`.

## Navegación y micro-UX

- **Gooey Nav**: píldora que se fragmenta en gotas; marcas creativas, buen contraste y salto directo en movimiento reducido.
- **Rubber Segment** (`rubberSegment`): `role="radiogroup"` elástico (`clip-path`) para filtros/planes con flechas.
- **Code Slots** (`codeSlots`): **6 dígitos** (OTP/2FA) en `<input>` único (pegar/autofill SMS), éxito y borrado `aria-live`.
- **Fold Send** (`foldSend`): pliega icono, bloquea doble envío, confirma éxito y permite reintento.
- **Tear Ticket** (`tearTicket`): talón perforado rasgable (arrastre/`Enter`/`Space`) para cupones/entradas; vertical `<375 px`.
- **Signal Orb** (`signalOrb`): esfera (`idle|listening|thinking|speaking`) siempre junto a texto/`aria-live`.
- **Pin Cluster**: ≤7 pines radiales con conectores y ficha (`aria-expanded`, `aria-pressed`).
- **Option Wheel** (`optionWheel`): dial curvo (`role="listbox"`, flechas/rueda/arrastre); sin blur móvil.
- **Specular Button** (`edgeGlow` + `[data-specular]`): reflejo angular en CSS (sin WebGL por botón).
- **Auto-Tabs** (`autoTabs`): pestañas temporizadas con `--tab-progress`, pausa al foco/hover y parada en reducido.
- **Feedback Widget**: pestaña lateral (`Bug/Idea/Otro`) con aviso si adjunta URL/viewport.
- **Peek Rating** (`peekRating`): estrellas `role="radiogroup"` con ola, etiqueta, `Enter`/flechas y `Backspace` para borrar.
- **Bell Toggle** (`bellToggle`): píldora con péndulo y contador accesible (`aria-pressed` + `aria-label` con conteo).
- **Staggered Menu** (`staggeredDrawer`): cajón escalonado con enlaces numerados; cierre `Escape`, retorno de foco y `aria-expanded`.
- **Flowing Menu**: filas con banda elástica y marquesina; `activeIndex`/tap táctil y pausa en reducido.
- **Infinite Menu**: esfera WebGL2 arrastrable con título DOM activo; botones Prev/Next de teclado y fallback estático.

## Texto cinético, entradas y cursor

- **Animated / Fade Content**: entradas (`fade|focus|develop|mist|pixel`) por scroll; nunca oculto sin JS y poco blur móvil.
- **Curved / Text Loop**: bandas SVG `<textPath>` (`[data-curved-loop]`), copias `aria-hidden="true"`, `aria-label` raíz y pausa.
- **Masked Heading**: vídeo/imagen en glifos con paralaje; conserva espacios entre palabras y pausa vídeo en reducido.
- **Target Cursor** (`targetReticle` + `[data-reticle]`): retícula sin ocultar cursor nativo (sin `cursor: none`), solo puntero fino.
- **Swarm Cursor**: partículas Canvas 2D (`aria-hidden`) que rodean botones; cursor nativo (`hideCursor: false`), limita `count`/`dpr`.
- **Magnet** (`magnetPull` + `[data-magnet]`): envoltura fija + `maxOffset`, `exclusive`, solo puntero fino y cero en foco/reducido.

## Fondos WebGL atmosféricos

- **Light Rays**: haces volumétricos desde un borde con bruma y sombra opcional (SaaS/hardware); baja resolución interna (`~0.5×`) y protege contraste.
- **Plasma**: pliegues satinados con grano e inclinación al puntero (IA/lujo oscuro); fija `quality ≤ 0.75` y `dpr ≤ 2`.
- **Particle Rays**: rayos + partículas GPU con destello y onda al clic (lanzamientos/eventos); recorta partículas en móvil sin bloquear capas frontales.
- **Snow Cap (2D estacional)**: nieve orgánica en Canvas 2D sobre bordes superiores barrida al pasar/pulsar (`trigger="press"` en táctil), pausada fuera de vista.

**Reglas obligatorias:** máx. **1** fondo WebGL por pantalla, `aria-hidden="true"`, pausa fuera de vista/pestaña oculta y gradiente estático sin WebGL o en `prefers-reduced-motion: reduce`.
