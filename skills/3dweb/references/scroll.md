# Dirección del movimiento

## Dirección

Define por plano una duda, un protagonista, su acción y un intervalo de lectura. [Cassian](https://www.cassianstrategic.com/) transforma imagen en puntos y después en emblema. Conserva una silueta reconocible entre planos. Si la metáfora encaja, muestrea el modelo en una nube de puntos, desplázalos con una onda determinista y vuelve a las mismas coordenadas. No impongas partículas a cada marca.

En tienda muestra conjunto → mecanismo → acabado. Deja el producto quieto mientras se explora. Para recorridos discretos con botones Paso 1 → 2 → 3 → 4 usa [pasos](pasos.md) (`--focus pasos`). Para tocar piezas aplica `--focus inspeccion`. Mantén precio, variante y salto al configurador accesibles. Sin sonido automático.

## Implementación

Usa [scroll-scene.mjs](../assets/scroll-scene.mjs) con un tramo alto y un panel sticky con top explícito y altura en svh. Sin secuestrar scroll, `scrollScene(tramo,panel,dibujar)` filtra el progreso con amortiguación crítica basada en segundos. Una sola fuente de tiempo. En cada cuadro deriva la pose del progreso absoluto y usa `phase(p,inicio,fin)` para suavizar velocidad y aceleración. Evita una segunda interpolación que añada retraso.

Bloquea encuadres de inicio y fin por relación de aspecto. Interpola orientación por arco corto, objetivo y distancia o escala logarítmica. Evita recalcular el zoom a partir de la caja que gira. Desfase leve entre movimiento del objeto, luz y texto. Cambia contraste antes del texto. Deja aire para piezas separadas y controles.

Agrupa geometrías repetidas. Prepara shaders y mapas antes del gesto. No leas píxeles ni reconstruyas recursos en cada cuadro. El motor se detiene en reposo. Llama a refresh tras cambiar contenido y a destroy al desmontar. Sin WebGL usa imágenes y controles. Con movimiento reducido colapsa el tramo al panel y usa go(0), go(.5), go(1) sin interpolación.

## Inspección

Reutiliza [inspect-parts.mjs](../assets/inspect-parts.mjs). Crea `pick=partPicker(THREE,canvas,camera,grupo)` una vez. En `onTap(canvas,e=>…)` resuelve `pick(e.clientX,e.clientY)`. Marca auxiliares con `userData.skipPick`. Elimina el listener con la función devuelta. Usa `arc` para ángulos en radianes y `zoomSpan` para distancias positivas.

Como [Aurora](https://mobbin.com/explore/sections/8b2fccd6-3778-4eb7-a2fa-3f4ca66893d7), haz que el detalle explique la función. Como [Seasats](https://mobbin.com/explore/sections/c68ddfae-31e1-4a8a-ba35-53579d069d96), conserva la selección al volver.

- Cada pieza necesita ID, nombre, anclaje local, encuadre y una frase sobre lo que cambia para el usuario. Detecta la malla visible más cercana, incluidos instanceId y nodos hijos. Normaliza el puntero al rectángulo del lienzo. Separa tap y arrastre, cancela en pointercancel. No bloquees el desplazamiento vertical.
- Proyecta anclajes a botones HTML con área táctil generosa, nombre y foco visibles. Oculta los ocluidos y ofrece acceso equivalente por teclado. En móvil reserva otra franja para el texto.
- Llama a `control.inspect({part,slot})`. En `dibujar(p,{focus,amount})`, acerca la cámara a la pieza exacta al subir amount de 0 a 1. Aparta obstáculos sin atravesar geometría, mantén una referencia de escala, ajusta planos de recorte y comprueba resolución al máximo zoom. Mientras se lee detén órbita y cámara automática.
- `control.inspect(null)` vuelve al conjunto. Vincúlalo a botón y Escape. Al retomar scroll el controlador cierra el detalle y recupera el progreso real. Respeta interrupciones y restaura foco sin desplazar la página. Si la vista cambia sin salir, actualiza nombre y función juntos.

## Validación

Compara captura al mismo progreso en ambos sentidos tras asentarse. Prueba rueda, saltos, tacto, teclado, cambio de variante, Escape, resize y movimiento reducido. Revisa solapes entre capítulos y clics sobre distintas instancias. Mide tiempos de cuadro en el entorno objetivo antes de afirmar FPS. Distingue vídeo de muestra y rendimiento real.
