# Catálogo de componentes e interacción

30 patrones evaluados para elegir con criterio. Nunca los apiles todos: prioriza claridad, rendimiento y accesibilidad.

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

- **Circular Carousel** (`circularCarousel`): anillo 3D con arrastre e inercia; teclado (`ArrowLeft`/`ArrowRight`/`Home`/`End`), limita DOM curvo y detiene giro en movimiento reducido.
- **Flex Carousel**: franja WebGL/OGL con lente líquida y `focusOnClick` (moda/editorial); fallback sin WebGL y sin `captureWheel`.
- **Infinite Spiral**: hélice vertical 3D con escala central; limita blur en móvil y ofrece pausa.
- **Liquid Drag**: arrastre WebGL con ola líquida; título/ARIA en HTML y `maxDpr ≤ 2`.
- **Scroll Stack** (`scrollStack`): mazo `sticky` con escala/atenuación progresiva; evita `overflow: hidden` en ancestros.
- **Bounce Cards**: abanico con rebote que separa vecinas (equipo/lookbook); toque explícito en móvil.
- **Spotlight Card / Border Glow** (`spotlightGrid` / `edgeGlow`): halo de superficie (`[data-spotlight]`) o borde cónico (`[data-border-glow]`, sin canvas); usa uno por tarjeta en móvil.
- **Dome Gallery**: cúpula hemisférica CSS 3D con arrastre e inercia y lightbox al clic; controla `segments` en móvil y ofrece teclado.
- **Model Viewer (R3F)**: visor React (`glb`/`fbx`/`obj`) con `turntable`, `hoverTilt` y zoom `Ctrl/Cmd+rueda`; evalúa el peso (`three`+R3F+`drei`) frente a `studio-3d.mjs`.

## Navegación y micro-UX

- **Gooey Nav**: píldora activa que se fragmenta en gotas al cambiar de sección; resérvala para marcas creativas, asegura contraste y salto directo en movimiento reducido.
- **Rubber Segment** (`rubberSegment`): `role="radiogroup"` elástico (`clip-path`) para filtros, vistas o planes (`Mensual/Anual`) con flechas de teclado.
- **Code Slots** (`codeSlots`): código de **6 dígitos** (correo/OTP/2FA) sobre un `<input>` único accesible (pegar/autofill SMS), cursor animado, fusión en éxito y sacudida + borrado con `aria-live` en error.
- **Fold Send** (`foldSend`): botón que pliega icono, bloquea doble envío durante la Promesa, confirma éxito y ofrece reintento en fallo; reserva ancho mínimo.
- **Tear Ticket** (`tearTicket`): tarjeta con inclinación 3D y talón perforado rasgable (arrastre o `Enter`/`Space`) para cupones/entradas/recibos; vertical en móvil `<375 px`.
- **Signal Orb** (`signalOrb`): esfera fluida (`idle|listening|thinking|speaking` + `level`) para IA o voz; acompáñala siempre de texto/`aria-live`.
- **Pin Cluster**: píldora que despliega radialmente ≤7 pines de mapa con conectores y ficha (`aria-expanded`, `aria-pressed`).
- **Option Wheel** (`optionWheel`): dial vertical curvo (`role="listbox"`, flechas/rueda/arrastre, audio opcional); sin blur continuo en móvil.
- **Specular Button** (`edgeGlow` + `[data-specular]`): botón vítreo con reflejo angular al puntero en CSS (evita 1 contexto WebGL por botón).
- **Auto-Tabs** (`autoTabs`): pestañas temporizadas (`Plan/Write/Ship`) con `--tab-progress`, pausa al foco/hover y parada en movimiento reducido.
- **Feedback Widget**: pestaña lateral (`Bug/Idea/Otro`) con aviso si adjunta URL/viewport; cuida teclado virtual móvil.

## Texto cinético, entradas y cursor

- **Animated Content**: entradas por scroll o montaje (desplazamiento, inclinación, barrido); nunca dejes contenido invisible sin JS o con movimiento reducido.
- **Fade Content**: apariciones `fade|focus|develop|dissolve|mist|pixel` para narrativa editorial; evita `blur`/`pixel` pesados en móvil.
- **Curved Loop y Text Loop**: bandas SVG `<textPath>` en arco, onda, círculo, infinito o doble cinta (`[data-curved-loop]`); pon copias internas con `aria-hidden="true"`, un `aria-label` raíz y pausa.
- **Target Cursor** (`targetReticle` + `[data-reticle]`): retícula de 4 esquinas ajustada a `[data-cursor-target]` con etiqueta opcional. **Regla 3DWEB:** jamás ocultes el cursor nativo (sin `cursor: none`) y desactívala en táctil y movimiento reducido.

## Fondos WebGL atmosféricos

- **Light Rays**: haces volumétricos desde un borde con bruma y sombra opcional (SaaS/hardware); baja resolución interna (`~0.5×`) y protege contraste.
- **Plasma**: pliegues satinados con grano e inclinación al puntero (IA/lujo oscuro); fija `quality ≤ 0.75` y `dpr ≤ 2`.
- **Particle Rays**: rayos + partículas GPU con destello y onda al clic (lanzamientos/eventos); recorta partículas en móvil sin bloquear capas frontales.
- **Snow Cap (2D estacional)**: nieve orgánica en Canvas 2D sobre bordes superiores barrida al pasar/pulsar (`trigger="press"` en táctil), pausada fuera de vista.

**Reglas obligatorias:** máx. **1** fondo WebGL por pantalla, `aria-hidden="true"`, pausa fuera de vista/pestaña oculta y gradiente estático sin WebGL o en `prefers-reduced-motion: reduce`.
