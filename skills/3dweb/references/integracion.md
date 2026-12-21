# Visor web

## Carga y elección

Para giro, [anotaciones](https://modelviewer.dev/examples/annotations/) o [variantes](https://modelviewer.dev/examples/scenegraph/) simples considera `model-viewer`. Para despiece, shaders o cámara narrativa usa el motor compatible; en Three.js configura [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) con decodificadores y entorno prefiltrado PBR.

Entrega título, precio, controles y acción en HTML. Reserva espacio con [póster](https://modelviewer.dev/examples/loading/) del mismo encuadre hasta el primer cuadro válido. Difiere visores secundarios hasta visibilidad o intención; si falla WebGL/red/decodificación conserva imagen, opciones y botón de reintento. En React/Next limita el cliente al visor, usa importación dinámica, referencias por cuadro y una sola selección sin remontar el lienzo.

## Cámara e interacción

- Encuadre mínimo para esfera de radio `r`: `r / sin(min(fovV, fovH) / 2)` (radianes) más margen; recalcula al redimensionar sin recentrar durante gestos.
- En scroll/pasos asigna objetivo, detalle y texto por estado; interpola reversible sin capturar rueda, congela al intervenir y ofrece vistas manuales, reinicio y acceso directo con movimiento reducido.
- Giro horizontal: `touch-action: pan-y pinch-zoom`, umbral tap/arrastre, limpieza en `pointercancel` y `pointer-events: none` en fondos decorativos.
- Proyecta anclajes al rectángulo real, oculta ocluidos y sincroniza lista HTML por ID.

## Rendimiento

Mide bytes iniciales/diferidos, primer cuadro, tiempo por cuadro al girar y reposo. Meta [Core Web Vitals](https://web.dev/articles/vitals) p75: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1.

- **Inicio:** ajusta texturas al tamaño proyectado; compara [glTF Transform](https://gltf-transform.dev/), Meshopt/Draco y KTX2.
- **Tirones:** aísla resolución, sombras, transmisión y posprocesado; limita DPR, instancia repeticiones y usa LOD si compensa.
- **Reposo:** render bajo demanda; invalida solo en cambios, suspende fuera de pantalla/pestaña oculta y libera recursos al desmontar descartando cargas antiguas.

Prueba móvil/escritorio, carga lenta, modelo bloqueado, resize y movimiento reducido.
