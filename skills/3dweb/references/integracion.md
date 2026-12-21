# Visor web

## Carga y elección

Para giro, [anotaciones](https://modelviewer.dev/examples/annotations/) o [variantes](https://modelviewer.dev/examples/scenegraph/) sencillas considera model-viewer. Para despiece, shaders o cámara narrativa usa el motor compatible con el proyecto. Con Three.js configura [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) con los decodificadores del archivo y un entorno prefiltrado para PBR.

Entrega título, precio si corresponde, controles y acción en HTML. Reserva el espacio y usa [póster](https://modelviewer.dev/examples/loading/) del mismo encuadre hasta el primer fotograma válido. Priorízalo si es protagonista. Difiere motor y modelo secundarios hasta visibilidad o intención. Si falla WebGL, importación, red o decodificación, conserva imagen, descripción y opciones con reintento.

En React/Next limita el cliente al visor, separa la importación pesada y usa referencias para cambios por cuadro. Una sola selección alimenta HTML y escena. Descarta cargas antiguas. Evita remontar el lienzo por variante.

## Cámara e interacción

- Para esfera centrada de radio r, distancia mínima `r / sin(min(fovV,fovH)/2)` en radianes. Añade margen, ajusta recorte y recalcula con el contenedor. Considera todo el recorrido, texto y zonas seguras. Evita recentrar durante un gesto.
- Para narrativa por scroll, asigna un estado a cada capítulo con objetivo de cámara, detalle y texto. Interpola de forma reversible, sin capturar la rueda. Congela el movimiento automático al intervenir. Mantén vistas manuales, reinicio y acceso directo con movimiento reducido.
- Para giro horizontal conserva `touch-action: pan-y pinch-zoom`. Separa toque y arrastre con un umbral. Limpia captura al cancelar. En fondos decorativos usa `pointer-events: none`.
- Proyecta anclajes al rectángulo real, oculta los ocluidos y sincroniza una lista HTML por ID. Prueba teclado, foco y tacto. Si el objeto gira, que el punto acompañe a la pieza.

## Rendimiento

Compara en el mismo dispositivo y red. Mide bytes iniciales y diferidos, primer cuadro útil, tiempo por cuadro al girar y actividad en reposo. Como referencia de campo, [Core Web Vitals](https://web.dev/articles/vitals) al percentil 75 por dispositivo buscan LCP ≤ 2,5 s, INP ≤ 200 ms y CLS ≤ 0,1. Distingue laboratorio y usuarios reales.

- Inicio lento. Separa transferencia y decodificación. Ajusta texturas al tamaño proyectado. Compara [glTF Transform](https://gltf-transform.dev/), Meshopt o Draco para mallas y KTX2 para texturas si el visor los admite. Verifica nitidez y tiempos tras cada cambio.
- Tirones. Prueba por separado resolución, sombras, transmisión y posprocesado. Limita densidad de píxeles, instancia repeticiones y usa niveles de detalle donde se note la ganancia.
- Consumo en reposo. Renderiza bajo demanda e invalida al cambiar cámara, tamaño, material o luz. Suspende fuera de pantalla y en pestañas ocultas.
- Degradación al volver. Repite montaje, desmontaje y cambios rápidos. Cancela bucles, solicitudes y observadores. Libera recursos propios respetando cachés compartidas.

Prueba móvil vertical y escritorio, carga lenta, modelo bloqueado, redimensionado y movimiento reducido. Confirma que la última variante gane, que el póster no salte y que la acción siga disponible.
