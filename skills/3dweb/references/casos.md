# Patrones observados y adaptaciones

Elige por tarea; las medidas son de la referencia, no reglas fijas.

## Cassian · servicios y marca

[Cassian Strategic](https://www.cassianstrategic.com/). Apertura monocroma con título enorme (`#0D0E12` sobre `#F7F8F5`, acento `#007F89`), menú ligero y control de pausa. La imagen se dispersa en puntos y recompone un emblema con volumen; siguen pruebas visuales distintas por servicio, testimonios atribuidos y cierre con flecha.

**Adaptación.** Define una transformación propia del rubro (p. ej. planos → maqueta → obra) con anclaje común. Sin movimiento, deja resultado, explicación y acción directos.

## Seasats · casos geográficos

[Seasats](https://mobbin.com/explore/sections/c68ddfae-31e1-4a8a-ba35-53579d069d96). Globo recortado bajo título serif, rutas punteadas, filtros y marcadores que abren una ficha y devuelven la exploración al cerrar.

**Adaptación.** Sincroniza filtro, marcador y lista por ID; oculta puntos traseros, separa arrastre de tap y restaura cámara y foco.

## Aurora · revelar funcionamiento

[Aurora](https://mobbin.com/explore/sections/8b2fccd6-3778-4eb7-a2fa-3f4ca66893d7). Entorno neutro con sombras suaves; al pulsar un punto acerca la cámara, resalta la pieza y explica su función a lo largo de varios planos.

**Adaptación.** Por paso define pieza, encuadre, función y efecto verificable; mantén contexto, salida al conjunto y separa scroll de arrastre.

## Samara · escoger y recorrer

[Samara](https://mobbin.com/explore/sections/40294f85-43c3-49cd-a2fa-3f4ca66893d7). Selector compara cinco modelos con dimensiones; al elegir abre el interior con selector/cierre discretos.

**Adaptación.** Carga solo la variante activa, conserva altura de ojos y verticales, ofrece alternativa de fotos/plano y lleva la opción al presupuesto.

## Silencio · escaparate 3D con hitos

[Silencio](https://silencio.es/). Convierte 4 servicios en empaques 3D blancos iluminados con HDR sobre gradiente claro (`#dbdad9→#fff`), flotando **delante** de tipografía monumental fina (`z-index`). Cada hito activa un barrido de escaneo rojo, sello de estado y avance mecánico de ticket (`steps(N, end)`). Una lámina oscura redondeada (`#000`, `#dbdad9`) se superpone para mostrar casos antes del cierre colectivo en cesta y CTA píldora. En móvil entra sin compuerta, usa barra inferior fija, toque explícito para escanear y carrusel horizontal.

**Adaptación.** Usa [stage-choreo.mjs](../assets/stage-choreo.mjs) + [motion.css](../assets/motion.css) (`revealChars`, `milestoneTrack`, `steppedDrawer`, `sheetObserver`) sobre scroll nativo o [step-scene.mjs](../assets/step-scene.mjs) sin secuestrar rueda ni ocultar cursor. Ofrece entrada directa sin compuerta bloqueante, pausa/silencio explícito para audio y respuesta inmediata en `prefers-reduced-motion`.

## Abdulsamad · estudio claro y secuencias scrub

[Abdul Samad](https://www.abdulsamad.co.uk/). Estudio claro (`#F5F6F7` papel, `#121212` tinta, único acento `#EEFD53`) con metáforas 3D ligadas al texto (globo hexagonal extruido en portada, hélice ADN interactiva por teclado en «Acerca»). Alterna bloques rápidos de 2 columnas con paralaje opuesto y escenarios `sticky` de pantalla completa que barren secuencias WebP (65–126 cuadros) en `<canvas>` con HUD vectorial/DOM encima, más cajón de navegación en dos tiempos (borde de acento adelantado `140 ms`) y píldoras CTA con texto rodante.

**Adaptación.** Usa [stage-choreo.mjs](../assets/stage-choreo.mjs) (`frameScrub`, `columnParallax`, `revealChars`) y [motion.css](../assets/motion.css) (`[data-lead-drawer]`, `[data-roll-btn]`) sobre scroll nativo (`scroll-scene.mjs`) o pasos (`step-scene.mjs`). Conserva el cursor nativo (sin `cursor: none`) y el scroll nativo; cambia a secuencia compacta/vertical en móvil (`mobileQuery`), gestiona `Escape`/foco en el cajón y muestra cuadro estático sin anclar en `prefers-reduced-motion`.

## Fuego-Rosa · boutique editorial y Estudio 3D

[Fuego Rosa](https://cr1sdev.github.io/Demos-Web/fuego-rosa/). Portada fotográfica en rosa porcelana (`#fffbfa` papel, `#f8efee` marcos, `#fce3e9` banda de tienda, tintas `#3a1823`/`#781532` y acento `#ac1241`), serif variable expresiva (`Fraunces` con `SOFT`/`WONK`) + `DM Sans`, packshots integrados con `mix-blend-mode: multiply` y hotspots `+` (`rotate(90deg)`) sobre la foto que abren un modal `Estudio 3D` WebGL bajo demanda (giro, zoom, teclado, cambio de tonos en vivo y vista macro). Cierra con lista descargable (`Descargar mi lista`), deshacer al quitar y mapa físico sin pasarela de cobro.

**Adaptación.** Usa `[data-hotspot]` y `[data-packshot]` de [motion.css](../assets/motion.css) + `localBag` de [ui-kit.mjs](../assets/ui-kit.mjs) para comercios locales que privilegian fotografía de campaña en portada y reservan WebGL para el modal de inspección.

## Panaderia · vitrina artesanal y letrero

[Panadería Barcelona](https://cr1sdev.github.io/Demos-Web/panaderia-barcelona/?v=letrero-2). Contraste cálido entre portada oscura de madera/espresso (`#211109`/`#361a10`) y vitrina crema (`#fff8eb`) con acento mantequilla (`#ffbe58`), letrero `<h1>` SVG con relieve esmaltado, borde festoneado en CSS (`radial-gradient`) y subrayado de navegación inclinado (`-2deg`). Doble entrada 3D: visor interactivo en portada (pausa, zoom `- / 100% / +`, miniaturas) y chip `3D` en cada tarjeta `4:3` hacia un modal `Vitrina 3D`, filtros con `document.startViewTransition`, `Agregar` convertido en stepper inline y lista copiable para retiro en local.

**Adaptación.** Usa `[data-scallop]` y `[data-nav-tilt]` de [motion.css](../assets/motion.css) + `viewFilter` y `localBag` de [ui-kit.mjs](../assets/ui-kit.mjs); asegura objetivos táctiles `≥44 px`, controles de pausa/zoom por teclado y fallback inmediato sin `startViewTransition` o con movimiento reducido.

## Eugenetkv · carrete 3D cilíndrico y visor

[Eugene Tykva](https://eugenetkv.com/). HUD de 12 columnas anclado al viewport con doble tema (`Lights on/off`: `#0b0b0b` / `#b9b9b9` y acento `#3a5cff`/`#133dfb`, `mix-blend-mode: difference`), carrete cilíndrico vertical de planos `.webp` curvos (sin GLB pesado), gran marquesina curva detrás de las tarjetas, 4 escuadras de visor (`[data-viewfinder]`), índice tabular inferior (`001 / 008`), galería 3D que se desplaza para abrir ficha lateral y formulario conversacional tipo Mad-Libs en contacto.

**Adaptación.** Usa `circularCarousel` + `[data-viewfinder]` + `stage-choreo.mjs`. Mantén máx. **1** canvas WebGL (no 9), **nunca** ocultes el cursor nativo (evita `cursor: none`), no secuestres el scroll (`overflow: clip`), asigna nombre accesible explícito a cada botón del índice y apaga grano/aberración en `prefers-reduced-motion`.

## Healthus · emblema WebM, espina SVG y ecosistema

[Healthus.ai](https://healthus.ai/). Verde clínico (`#f6f9f8`/`#2fe89a`) alternado con bosque oscuro (`#222f30`) y pausa crema cálida; sustituye WebGL pesado en portada por un **emblema 3D pre-renderizado en WebM + póster `.webp`** flanqueado por 4 KPIs, espina SVG continua con punto viajero por scroll (`scrollSpine`), barra superior fina (`[data-scroll-progress]`), bloque dividido `sticky` y ecosistema radial interactivo (`aria-expanded`).

**Adaptación.** Usa `scrollSpine` ([stage-choreo.mjs](../assets/stage-choreo.mjs)) + `[data-scroll-progress]` ([motion.css](../assets/motion.css)). Reserva `padding-inline-end` para que un dock flotante lateral nunca tape el texto de portada, abre menús desplegables por clic y teclado (no solo hover), respeta el orden de tabulación del DOM y muestra póster estático y espina completa en `prefers-reduced-motion`.

## Rebellion · escenario 3D teatral y matriz hover

[Rebellion Records](https://www.rebellionrecords.com/). Escenario `100vh` sobre papel `#E2E2E2` con objeto 3D cromado (`claw.glb` + matcap) siguiendo un riel horizontal de 4 enlaces (`ARTISTS`, `ABOUT US`, `SOCIAL`, `CONTACT US`), matriz hover que revela vídeo mudo a pantalla completa e invierte contraste del HUD (`[data-hover-stage]`), botón arcade (`INSERT COIN`) que anima la acción 3D antes de abrir modal, numeración en círculos (`① ② ③ ④`), preloader con `Skip...` e inversión de tema por ruta (`#E2E2E2` ↔ `#0E0E0E`).

**Adaptación.** Marca como `aria-hidden="true"` cualquier capa de texto duplicada en botones de barrido (evita doble lectura), mantén el logo enlazando a `/` (no a `/404`), precarga vídeos solo por intención o inactividad, guarda en `sessionStorage` si se saltó el preloader para no repetirlo, ofrece equivalente táctil/foco para reveals en hover y respeta `prefers-reduced-motion`.

## Otros usos

- [AirPods Pro](https://www.apple.com/airpods-pro/): acerca detalle constructivo explicando el efecto en uso.
- [Bruno Simon](https://bruno-simon.com/): interacción exploratoria con controles de recuperación y acceso directo.
- [Three.js car](https://threejs.org/examples/webgl_materials_car.html): cambia solo el acabado pedido manteniendo luz y cámara.
