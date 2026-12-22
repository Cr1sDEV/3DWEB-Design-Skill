# Visor web

## Carga y elección

Para giro, [anotaciones](https://modelviewer.dev/examples/annotations/) o [variantes](https://modelviewer.dev/examples/scenegraph/) simples usa `model-viewer`. Para despiece, pasos o shaders usa Three.js + [studio-3d.mjs](../assets/studio-3d.mjs) (`createStudio`, `contactShadow`, `auditScene`) y [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) con entorno PBR. Para secuencias fotorrealistas en móvil usa `frameScrub` ([stage-choreo.mjs](../assets/stage-choreo.mjs)).

Entrega título, precio, controles y acción en HTML. Reserva espacio con [póster](https://modelviewer.dev/examples/loading/) del mismo encuadre hasta el primer cuadro; difiere visores secundarios y conserva imagen, opciones y reintento sin WebGL/red. En React/Next importa el visor en cliente, usa refs por cuadro y cambia variante sin remontar.

## Cámara e interacción

- Encuadre mínimo (`fitDistance`): `r / sin(min(fovV, fovH) / 2)` (rad) + margen; recalcula en resize sin recentrar durante gestos.
- Scroll/pasos: objetivo, detalle y texto por estado; interpola reversible sin secuestrar rueda, congela al intervenir y ofrece reinicio + acceso directo en reducido.
- Giro horizontal: `touch-action: pan-y pinch-zoom`, umbral tap/arrastre, limpieza en `pointercancel` y `pointer-events: none` en fondos. Zoom con rueda solo con `Ctrl/Cmd+rueda` (pista visible), doble clic reinicia y `turntable`/`hoverTilt` opcional.
- Proyecta anclajes al rectángulo real, oculta ocluidos y sincroniza lista HTML por ID.

## Rendimiento

Mide bytes iniciales/diferidos, primer cuadro, ms/cuadro y reposo. Meta [Core Web Vitals](https://web.dev/articles/vitals) p75: `LCP ≤ 2,5 s`, `INP ≤ 200 ms`, `CLS ≤ 0,1`.

- **Inicio:** ajusta texturas al tamaño proyectado; evalúa [glTF Transform](https://gltf-transform.dev/), Meshopt/Draco y KTX2.
- **Tirones:** aísla resolución, sombras, transmisión y posprocesado; limita DPR, instancia repeticiones y usa LOD si compensa.
- **Reposo:** render bajo demanda; invalida solo en cambios, pausa fuera de vista/pestaña y libera recursos descartando cargas viejas.

Prueba móvil/escritorio, carga lenta, modelo bloqueado, resize y movimiento reducido.
