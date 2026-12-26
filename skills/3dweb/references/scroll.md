# Dirección del movimiento

## Dirección

Define por plano: duda, protagonista, acción e intervalo de lectura. [Cassian](https://www.cassianstrategic.com/) dispersa imagen en puntos y recompone emblema conservando silueta; usa partículas solo si aportan sentido.

En tienda: conjunto → mecanismo → acabado, con precio/variante accesibles y sin audio automático. Para pasos `1→4` usa [pasos](pasos.md) (`--focus pasos`); para 3D sobre tipografía con hitos, `--case silencio` ([stage-choreo.mjs](../assets/stage-choreo.mjs)); para secuencias WebP con HUD, `--case abdulsamad`; para piezas, `--focus inspeccion`.

## Implementación

Usa [scroll-scene.mjs](../assets/scroll-scene.mjs) con tramo alto y panel `sticky` (`top` explícito, `svh`). `scrollScene(tramo, panel, dibujar)` amortigua progreso desde una sola fuente de tiempo; deriva poses con `phase(p, inicio, fin)` sin doble interpolación.

Conecta el progreso a `createOrbitViewer` ([studio-3d.mjs](../assets/studio-3d.mjs)) con `viewer.setPose({ az, el, zoom, target, instant: true })` y al despiece/articulación reversible en [models-3d.mjs](../assets/models-3d.mjs) (`model.setPose({ flap|capLift|dial|press })`, conservando `model.setFinish(id)`). Fija encuadres por relación de aspecto; interpola ángulos por arco corto y distancia logarítmica. Desfasa objeto, luz y texto asegurando contraste. Agrupa geometrías, compila shaders antes del gesto, pausa en reposo y llama `refresh()`/`destroy()`. Sin WebGL usa imágenes; en movimiento reducido colapsa al panel con `go(0)`, `go(.5)`, `go(1)`. Para tomas pre-renderizadas usa `frameScrub` y `columnParallax` ([stage-choreo.mjs](../assets/stage-choreo.mjs)).

## Inspección

Usa [inspect-parts.mjs](../assets/inspect-parts.mjs) o `createOrbitViewer(..., { onPartSelect })`: `partInspector(THREE, canvas, camera, root, opts)` unifica hover con throttle (omitido en tacto/arrastre), selección por tap (`partPicker` + `onTap`) y navegación por teclado (`Arrow`/`Enter`/`Escape` con retorno de foco), manteniendo el cursor nativo (**nunca** `cursor: none`). Auxiliares con `userData.skipPick`; usa `findPartId`/`findPartNode`, `arc` (rad) y `zoomSpan` (distancias > 0) y llama `dispose()` al desmontar. Como [Aurora](https://mobbin.com/explore/sections/8b2fccd6-3778-4eb7-a2fa-3f4ca66893d7) explica función; como [Seasats](https://mobbin.com/explore/sections/c68ddfae-31e1-4a8a-ba35-53579d069d96) conserva selección.

- **Piezas y resalte:** define por pieza ID (`userData.partId`), nombre, anclaje local, encuadre y beneficio. Detecta malla más cercana (incluidos `instanceId`), separa tap de arrastre y cancela en `pointercancel` sin bloquear scroll. Usa `partHighlighter(THREE, root)` para feedback visual en hover/selección (restauración limpia y respeto a movimiento reducido).
- **Anclajes accesibles:** proyecta anclajes 3D→2D con `projectAnchors(THREE, camera, canvas, anchors)` hacia botones HTML táctiles con foco (paridad total con teclado), oculta ocluidos y reserva franja de texto móvil.
- **Encuadre y despiece:** calcula foco seguro sin atravesar mallas con `framePart(THREE, part, camera)` y coordina piezas internas con `explodeParts(root, spec)` (`set(0→1)`/`reset()`). `control.inspect({part, slot})` acerca según `amount` (0→1) y pausa órbita; `inspect(null)` (`Escape`/botón) restaura vista, despiece y foco; retomar scroll cierra detalle.

## Validación

Compara ida y vuelta al mismo progreso. Prueba rueda, saltos, tacto, teclado, variantes (`setFinish`), `Escape`, resize, movimiento reducido y clics en instancias. Mide tiempos de cuadro antes de afirmar FPS.
