# Catálogo de componentes e interacción

43 patrones evaluados. Prioriza claridad, rendimiento y accesibilidad.

## Selección y opciones

- **Presupuesto:** máx. **1 protagonista** (visor 3D, carrusel o stack), **1–2 apoyos** (nav, tarjetas o micro-UX) y **0–1 fondo WebGL**.
- **Opciones:** ejecuta `prepare.py --offline --propose <tipo>` (`tienda|saas|portafolio|eventos|auth|lanzamiento|local`) y ofrece **A · Recomendada, B · Expresiva y C · Ligera** con qué evitar antes de maquetar.
- En vanilla usa [ui-kit.mjs](../assets/ui-kit.mjs) + [motion.css](../assets/motion.css); en `--react` aplica equivalentes con mismos límites (sin `captureWheel`, `cursor: none` ni contenido oculto sin JS).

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

- **Gooey Nav**: píldora con gotas; buen contraste y salto directo en reducido.
- **Rubber Segment** (`rubberSegment`): `role="radiogroup"` elástico (`clip-path`) con flechas.
- **Code Slots** (`codeSlots`): **6 dígitos** (OTP/2FA) en `<input>` único (pegar/autofill SMS) + `aria-live`.
- **Fold Send** (`foldSend`): bloquea doble envío, confirma éxito y permite reintento.
- **Tear Ticket** (`tearTicket`): talón rasgable (arrastre/`Enter`/`Space`); vertical `<375 px`.
- **Signal Orb** (`signalOrb`): esfera (`idle|listening|thinking|speaking`) junto a texto/`aria-live`.
- **Pin Cluster**: ≤7 pines radiales con ficha (`aria-expanded`, `aria-pressed`).
- **Option Wheel** (`optionWheel`): dial curvo (`role="listbox"`, flechas/rueda/arrastre); sin blur móvil.
- **Specular Button** (`edgeGlow` + `[data-specular]`): reflejo angular CSS sin WebGL.
- **Auto-Tabs** (`autoTabs`): pestañas con `--tab-progress`, pausa al foco/hover y parada en reducido.
- **Feedback Widget**: pestaña (`Bug/Idea/Otro`) con aviso si adjunta URL/viewport.
- **Peek Rating** (`peekRating`): estrellas `role="radiogroup"` con ola, `Enter`/flechas y `Backspace` para borrar.
- **Bell Toggle** (`bellToggle`): péndulo y conteo accesible (`aria-pressed` + `aria-label`).
- **Staggered Menu** (`staggeredDrawer`): cajón escalonado; cierre `Escape`, retorno de foco y `aria-expanded`.
- **Flowing Menu**: banda elástica y marquesina; `activeIndex`/tap táctil y pausa en reducido.
- **Infinite Menu**: esfera WebGL2 con título DOM activo, Prev/Next teclado y fallback estático.

## Texto cinético, entradas y cursor

- **Animated / Fade Content**: entradas (`fade|focus|develop|mist|pixel`) por scroll; visible sin JS y poco blur móvil.
- **Curved / Text Loop**: `<textPath>` (`[data-curved-loop]`), copias `aria-hidden="true"`, `aria-label` raíz y pausa.
- **Masked Heading**: vídeo/imagen en glifos; conserva espacios y pausa en reducido.
- **Target Cursor** (`targetReticle` + `[data-reticle]`): retícula sin `cursor: none`, solo puntero fino.
- **Swarm Cursor**: partículas Canvas 2D (`aria-hidden`), `hideCursor: false`, limita `count`/`dpr`.
- **Magnet** (`magnetPull` + `[data-magnet]`): envoltura fija, `maxOffset`, `exclusive`, solo puntero fino y cero en foco/reducido.

## Fondos WebGL atmosféricos

- **Light Rays**: haces volumétricos con bruma (SaaS/hardware); resolución `~0.5×` y contraste seguro.
- **Plasma**: pliegues satinados con grano (IA/lujo); `quality ≤ 0.75`, `dpr ≤ 2`.
- **Particle Rays**: rayos + partículas GPU con onda al clic (eventos/lanzamientos); menos partículas móvil, sin bloquear UI.
- **Snow Cap (2D)**: nieve Canvas 2D sobre bordes (`trigger="press"` táctil), pausada fuera de vista.

**Reglas:** máx. **1** WebGL por pantalla, `aria-hidden="true"`, pausa fuera de vista/pestaña oculta y gradiente estático sin WebGL o en `prefers-reduced-motion: reduce`.
