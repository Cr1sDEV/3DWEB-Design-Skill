# Catálogo de componentes e interacción

43 patrones evaluados. Prioriza claridad, rendimiento y accesibilidad.

## Selección y opciones

- **Presupuesto:** máx. **1 protagonista** (visor 3D, carrusel o stack), **1–2 apoyos** (nav, tarjetas o micro-UX) y **0–1 fondo WebGL**.
- **Opciones:** ejecuta `prepare.py --offline --propose <tipo>` (`tienda|saas|portafolio|eventos|auth|lanzamiento|local|clinica|servicios|b2b`) y ofrece **A · Recomendada, B · Expresiva y C · Ligera** con qué evitar antes de maquetar.
- En vanilla usa [ui-kit.mjs](../assets/ui-kit.mjs) (o submódulos `assets/ui/{galleries,inputs,navigation,pointer,commerce,conversion}.mjs`) + [motion.css](../assets/motion.css); en `--react` aplica equivalentes con mismos límites (sin `captureWheel`, `cursor: none` ni contenido oculto sin JS).

## Carruseles 3D y tarjetas

- **Accordion Gallery** (`accordionGallery`): 4–8 paneles flex (`[data-accordion-gallery]`), foco en flechas y altura fija móvil.
- **Circular Carousel** (`circularCarousel`): anillo 3D con arrastre/teclado; menos DOM curvo, quieto en reducido.
- **Flex Carousel / Liquid Drag**: lente u ola WebGL; fallback sin WebGL, título HTML, sin `captureWheel`.
- **Infinite Spiral / Orbit Images**: hélice 3D o trayectoria SVG; menos blur móvil, `paused` y botones si hay clic.
- **Scroll Stack** (`scrollStack`): mazo `sticky` con escala/dim; sin `overflow: hidden` en ancestros.
- **Bounce Cards**: abanico con rebote; toque explícito en móvil.
- **Spotlight / Border Glow** (`spotlightGrid`/`edgeGlow`): halo (`[data-spotlight]`) o borde cónico (`[data-border-glow]`); uno en móvil.
- **Tilted / Reflective Card** (`tiltedCard`): tilt 3D + brillo + giro `180°` con `Enter`; `webcam: false` por defecto.
- **Lanyard**: credencial 3D elástica (portafolios); carga diferida, `aria-label`, pausa fuera de vista y fallback `tiltedCard`.
- **Dome Gallery**: cúpula CSS 3D con arrastre/lightbox; limita `segments` y ofrece teclado.
- **Model Viewer (R3F)**: visor React (`glb|fbx|obj`), `turntable` y `Ctrl/Cmd+rueda`; evalúa peso vs `studio-3d.mjs`.

## Navegación y micro-UX

- **Gooey Nav**: píldora con gotas; contraste alto y salto en reducido.
- **Rubber Segment** (`rubberSegment`): `role="radiogroup"` (`clip-path`) con flechas.
- **Code Slots** (`codeSlots`): **6 dígitos** (OTP/2FA), `<input>` único (autofill SMS) + `aria-live`.
- **Fold Send** (`foldSend`): evita doble envío, confirma y reintenta.
- **Tear Ticket** (`tearTicket`): talón rasgable (arrastre/`Enter`/`Space`); vertical `<375 px`.
- **Signal Orb** (`signalOrb`): esfera (`idle|listening|thinking|speaking`) + `aria-live`.
- **Pin Cluster**: ≤7 pines radiales (`aria-expanded`, `aria-pressed`).
- **Option Wheel** (`optionWheel`): dial `role="listbox"`; sin blur móvil.
- **Specular Button** (`edgeGlow` + `[data-specular]`): reflejo CSS sin WebGL.
- **Auto-Tabs** (`autoTabs`): `--tab-progress`, pausa en foco/hover y parada en reducido.
- **Feedback Widget**: `Bug/Idea/Otro`; avisa si adjunta URL.
- **Peek Rating** (`peekRating`): `role="radiogroup"` con ola, `Enter`/flechas y `Backspace`.
- **Bell Toggle** (`bellToggle`): péndulo y conteo (`aria-pressed`, `aria-label`).
- **Staggered Menu** (`staggeredDrawer`): cajón con `Escape`, foco y `aria-expanded`.
- **Dialog Light Dismiss** (`dialogLightDismiss`): `<dialog closedby="any">` (fallback Safari), `Escape` y retorno de foco.
- **View Transitions** (`viewFilter`): `view-transition-class`, `:root { view-transition-name: none }` y `::view-transition { pointer-events: none }`.
- **Flowing / Infinite Menu**: marquesina táctil o esfera WebGL2 con título DOM, Prev/Next y fallback.

## Texto cinético, entradas y cursor

- **Animated / Fade Content**: `[data-reveal-scroll]` (`animation-timeline: view()`) o `fade|focus|develop|mist|pixel`; visible sin JS y poco blur móvil.
- **Curved / Text Loop**: `<textPath>` (`[data-curved-loop]`), copias `aria-hidden="true"`, `aria-label` y pausa.
- **Masked Heading**: vídeo/imagen en glifos; conserva espacios y pausa en reducido.
- **Target / Swarm Cursor**: `targetReticle` (`[data-reticle]`) o 2D (`aria-hidden`, `hideCursor: false`), sin `cursor: none`, puntero fino.
- **Magnet** (`magnetPull` + `[data-magnet]`): envoltura fija, `maxOffset`, `exclusive`, puntero fino, cero en foco/reducido.

## Fondos WebGL atmosféricos

- **Light Rays**: haces volumétricos con bruma (SaaS/hardware); resolución `~0.5×` y contraste seguro.
- **Plasma**: pliegues satinados con grano (IA/lujo); `quality ≤ 0.75`, `dpr ≤ 2`.
- **Particle Rays**: rayos + partículas GPU con onda al clic (eventos/lanzamientos); menos partículas móvil, sin bloquear UI.
- **Snow Cap (2D)**: nieve Canvas 2D sobre bordes (`trigger="press"` táctil), pausada fuera de vista.

**Reglas:** máx. **1** WebGL por pantalla, `aria-hidden="true"`, pausa con `inViewPause` fuera de vista/pestaña oculta y gradiente estático sin WebGL o en `prefers-reduced-motion: reduce`.
