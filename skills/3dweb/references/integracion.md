# Visor web

## Carga y elección

Elige la técnica según el objetivo:
- **Procedural editable:** [models-3d.mjs](../assets/models-3d.mjs) + [studio-3d.mjs](../assets/studio-3d.mjs) para acabados, despieces y configuradores sin peso GLB.
- **GLB CAD/escultura:** [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) + Meshopt/Draco/KTX2 con entorno PBR.
- **Giro simple:** `model-viewer` para órbita, [anotaciones](https://modelviewer.dev/examples/annotations/) o [variantes](https://modelviewer.dev/examples/scenegraph/).
- **Fotorrealismo ligero móvil:** `frameScrub` WebP/WebM ([stage-choreo.mjs](../assets/stage-choreo.mjs)).

**Receta sin fricción:** en HTML estático declara `<script type="importmap">` apuntando a Three.js local (o usa bundler) y monta `createOrbitViewer(THREE, canvas, model.root, { RoomEnvironment, margin, onPartSelect, onFallback })` (aplica `createStudio`, `fitDistance`, auto-pausa por vista/pestaña y fallback sin WebGL). Al abrir un modal 3D, pausa el visor de fondo (`heroViewer.pause(true)` y `pause(false)` al cerrar): **máximo 1 bucle WebGL activo simultáneo**. En DOM lee atributos `data-*` con dígitos tras guion (p. ej. `data-view-3d`) con `getAttribute`, no `dataset`.

Entrega título, precio, controles y acción en HTML. Reserva espacio con [póster](https://modelviewer.dev/examples/loading/) (`fetchpriority="high"` en héroe LCP; `loading="lazy"` bajo el pliegue) del mismo encuadre hasta el primer cuadro; difiere visores secundarios y conserva imagen, opciones y reintento sin WebGL/red. En React/Next importa el visor en cliente, usa refs por cuadro y cambia variante sin remontar.

## Cámara e interacción

- **Encuadre de héroe:** `fov 28–36°` (sin distorsión gran angular), 3/4 inicial (`az ≈ 0.55`, `el ≈ 0.25–0.35`), `measureBounds` (excluye `contactShadow`/`skipPick`) y `fitDistance`: `r / sin(min(fovV, fovH) / 2)` + margen. `createOrbitViewer` recalcula en resize sin recentrar gestos y ofrece `focusOn(parte)`/`refit()` coordinados con la amortiguación.
- Scroll/pasos: objetivo, detalle y texto por estado; interpola reversible sin secuestrar rueda, congela al intervenir y ofrece `reset()` + acceso directo en reducido.
- Giro: `touch-action: pan-y pinch-zoom`, umbral tap/arrastre, limpieza en `pointercancel` y `pointer-events: none` en fondos. Zoom solo con `Ctrl/Cmd+rueda` (pista visible) o `zoomBy()`; doble clic reinicia, `setSpin()`/`hoverTilt` opcionales.
- Proyecta anclajes al rectángulo real, oculta ocluidos y sincroniza lista HTML por ID.

## Rendimiento

Mide bytes iniciales/diferidos, primer cuadro, ms/cuadro y `renderStats(renderer)` (`renderer.info`: `calls`, `triangles`, `geometries`, `textures`, `programs`). Meta [Core Web Vitals](https://web.dev/articles/vitals) p75: `LCP ≤ 2,5 s`, `INP ≤ 200 ms`, `CLS ≤ 0,1`.

- **Techos 3D:** héroe `calls ≤ 30–60`, `DPR ≤ 2` (`≤ 1.5` con shaders pesados o transmisión), `shadowMap` desactivado cuando basta `contactShadow` (o `≤ 1024 px`), instancia repeticiones (`instanceTransforms`), usa LOD si compensa y **cero asignaciones por cuadro** (reutiliza `Vector3`/`Matrix4`/`Color` fuera de `rAF`).
- **Inicio y LCP/INP:** `fetchpriority="high"` en el héroe LCP (nunca `loading="lazy"`), `loading="lazy"` y `[data-lazy-section]` (`content-visibility: auto; contain-intrinsic-size`) bajo el pliegue; ajusta texturas y usa [glTF Transform](https://gltf-transform.dev/) (`KHR_meshopt_compression`/Draco y KTX2).
- **Estabilidad visual y navegador (CLS/UX):** declara `width` y `height` (o `aspect-ratio`) en cada `<img>` y contenedor media, `font-display: swap` en fuentes web, `color-scheme` y `<meta name="theme-color">` acordes al tema, `scroll-padding-block-start` para anclas bajo barra fija, `overscroll-behavior: contain` en modales/cajones, `100dvh` en lugar de `100vh` y `width: 100%` en lugar de `100vw`.
- **Reposo, VRAM y contexto WebGL:** render bajo demanda con **máximo 1 bucle WebGL activo**; pausa visores/animaciones fuera de vista o pestaña (`inViewPause` o `pause(true)` en modales), maneja `webglcontextlost`/`webglcontextrestored` (`onContextRestored`) con fallback estático y llama `disposeObject(root)` + `dispose()` al desmontar o descartar cargas.

Prueba móvil/escritorio, carga lenta, modelo bloqueado, resize, pérdida de contexto y movimiento reducido.
