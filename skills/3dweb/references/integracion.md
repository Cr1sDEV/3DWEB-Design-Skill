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

- Encuadre mínimo (`fitDistance`): `r / sin(min(fovV, fovH) / 2)` (rad) + margen; `createOrbitViewer` recalcula en resize sin recentrar durante gestos.
- Scroll/pasos: objetivo, detalle y texto por estado; interpola reversible sin secuestrar rueda, congela al intervenir y ofrece reinicio (`reset()`) + acceso directo en reducido.
- Giro horizontal: `touch-action: pan-y pinch-zoom`, umbral tap/arrastre, limpieza en `pointercancel` y `pointer-events: none` en fondos. Zoom con rueda solo con `Ctrl/Cmd+rueda` (pista visible) o `zoomBy()`, doble clic reinicia y `setSpin()`/`hoverTilt` opcional.
- Proyecta anclajes al rectángulo real, oculta ocluidos y sincroniza lista HTML por ID.

## Rendimiento

Mide bytes iniciales/diferidos, primer cuadro, ms/cuadro y `renderStats(renderer)` (`renderer.info`: `calls`, `triangles`, `geometries`, `textures`, `programs`). Meta [Core Web Vitals](https://web.dev/articles/vitals) p75: `LCP ≤ 2,5 s`, `INP ≤ 200 ms`, `CLS ≤ 0,1`.

- **Inicio y LCP/INP:** usa `fetchpriority="high"` en el héroe LCP (nunca `loading="lazy"`), aplica `loading="lazy"` y `[data-lazy-section]` (`content-visibility: auto; contain-intrinsic-size`) bajo el pliegue; ajusta texturas y usa [glTF Transform](https://gltf-transform.dev/) (`KHR_meshopt_compression`/Draco y KTX2).
- **Tirones:** aísla resolución, sombras, transmisión y posprocesado; limita DPR, instancia repeticiones (`instanceTransforms`) y usa LOD si compensa.
- **Reposo y VRAM:** render bajo demanda con **máximo 1 bucle WebGL activo**; pausa visores/animaciones fuera de vista o pestaña con `inViewPause` (`IntersectionObserver` + `visibilitychange`) o `pause(true)` tras modales, invalida solo en cambios y llama `disposeObject(root)` + `dispose()` al desmontar o descartar cargas.

Prueba móvil/escritorio, carga lenta, modelo bloqueado, resize y movimiento reducido.
