# Visor web

## Carga y elección

Para giro, [anotaciones](https://modelviewer.dev/examples/annotations/) o [variantes](https://modelviewer.dev/examples/scenegraph/) simples usa `model-viewer`. Para despiece, pasos o shaders usa Three.js con [studio-3d.mjs](../assets/studio-3d.mjs) (`createStudio`, `contactShadow`, `auditScene`) y [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) + entorno PBR prefiltrado. Para recorridos fotorrealistas pre-renderizados en móvil, `frameScrub` ([stage-choreo.mjs](../assets/stage-choreo.mjs)) con secuencias WebP y HUD evita mallas pesadas.

Entrega título, precio, controles y acción en HTML. Reserva espacio con [póster](https://modelviewer.dev/examples/loading/) del mismo encuadre hasta el primer cuadro válido; difiere visores secundarios y conserva imagen, opciones y reintento si falla WebGL/red. En React/Next limita el cliente al visor con importación dinámica, refs por cuadro y una selección sin remontar el lienzo.

## Cámara e interacción

- Encuadre mínimo (`fitDistance`): `r / sin(min(fovV, fovH) / 2)` (radianes) + margen; recalcula en resize sin recentrar durante gestos.
- En scroll/pasos asigna objetivo, detalle y texto por estado; interpola reversible sin capturar rueda, congela al intervenir y ofrece reinicio y acceso directo con movimiento reducido.
- Giro horizontal: `touch-action: pan-y pinch-zoom`, umbral tap/arrastre, limpieza en `pointercancel` y `pointer-events: none` en fondos decorativos. Para zoom con rueda sin secuestrar el scroll de página usa `Ctrl/Cmd+rueda` con pista visible, doble clic para restablecer y opción `turntable` / `hoverTilt` suave.
- Proyecta anclajes al rectángulo real, oculta ocluidos y sincroniza lista HTML por ID.

## Rendimiento

Mide bytes iniciales/diferidos, primer cuadro, tiempo por cuadro al girar y reposo. Meta [Core Web Vitals](https://web.dev/articles/vitals) p75: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1.

- **Inicio:** ajusta texturas al tamaño proyectado; compara [glTF Transform](https://gltf-transform.dev/), Meshopt/Draco y KTX2.
- **Tirones:** aísla resolución, sombras, transmisión y posprocesado; limita DPR, instancia repeticiones y usa LOD si compensa.
- **Reposo:** render bajo demanda; invalida solo en cambios, suspende fuera de pantalla/pestaña oculta y libera recursos al desmontar descartando cargas antiguas.

Prueba móvil/escritorio, carga lenta, modelo bloqueado, resize y movimiento reducido.
