# Dirección del movimiento

## Dirección

Define por plano una duda, un protagonista, su acción y un intervalo de lectura. [Cassian](https://www.cassianstrategic.com/) transforma imagen en puntos y emblema; conserva silueta entre planos. Si encaja, usa nube de puntos con onda determinista reversible, sin imponer partículas.

En tienda: conjunto → mecanismo → acabado, con precio y variante accesibles y sin audio automático. Para pasos `1→4` usa [pasos](pasos.md) (`--focus pasos`); para 3D sobre tipografía con hitos/lámina de contraste usa `--case silencio` ([stage-choreo.mjs](../assets/stage-choreo.mjs)); para secuencias WebP con HUD y columnas opuestas, `--case abdulsamad`; para piezas, `--focus inspeccion`.

## Implementación

Usa [scroll-scene.mjs](../assets/scroll-scene.mjs) con tramo alto y panel `sticky` (`top` explícito, altura en `svh`). `scrollScene(tramo, panel, dibujar)` filtra progreso con amortiguación crítica; una sola fuente de tiempo, deriva la pose con `phase(p, inicio, fin)` sin doble interpolación.

Fija encuadres por relación de aspecto; interpola orientación por arco corto y distancia logarítmica (no desde la caja que gira). Desfasa levemente objeto, luz y texto; asegura contraste antes del texto. Agrupa geometrías, prepara shaders antes del gesto, detén en reposo, llama a `refresh()` al cambiar contenido y `destroy()` al desmontar. Sin WebGL usa imágenes/controles; con movimiento reducido colapsa al panel y usa `go(0)`, `go(.5)`, `go(1)`. Para tomas fotorrealistas pre-renderizadas sin mallas pesadas, usa `frameScrub` y `columnParallax` de [stage-choreo.mjs](../assets/stage-choreo.mjs).

## Inspección

Reutiliza [inspect-parts.mjs](../assets/inspect-parts.mjs): `pick = partPicker(THREE, canvas, camera, grupo)` una vez y `onTap(canvas, e => pick(e.clientX, e.clientY))`. Marca auxiliares con `userData.skipPick`; usa `arc` (radianes) y `zoomSpan` (distancias positivas) y limpia listeners. Como [Aurora](https://mobbin.com/explore/sections/8b2fccd6-3778-4eb7-a2fa-3f4ca66893d7), explica la función; como [Seasats](https://mobbin.com/explore/sections/c68ddfae-31e1-4a8a-ba35-53579d069d96), conserva la selección.

- Por pieza: ID, nombre, anclaje local, encuadre y beneficio. Detecta malla visible más cercana (incluidos `instanceId` e hijos), separa tap de arrastre y cancela en `pointercancel` sin bloquear scroll vertical.
- Proyecta anclajes a botones HTML táctiles con foco visible; oculta ocluidos y da alternativa por teclado. En móvil reserva franja de texto.
- `control.inspect({part, slot})` acerca a la pieza según `amount` (0→1) sin atravesar geometría, manteniendo escala y parando órbita automática. `control.inspect(null)` (botón/`Escape`) vuelve al conjunto y restaura foco; retomar scroll cierra el detalle.

## Validación

Compara ida y vuelta al mismo progreso tras asentarse. Prueba rueda, saltos, tacto, teclado, variantes, `Escape`, resize, movimiento reducido y clics en instancias. Mide tiempos de cuadro antes de afirmar FPS.
