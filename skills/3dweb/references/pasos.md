# Recorrido por pasos con transiciones

## Cuándo usar pasos

Elige pasos (`Paso 1 → 2 → 3 → 4`) cuando el usuario deba avanzar a su ritmo sin scroll largo: visores fijos, recorridos técnicos, configuradores guiados y móvil. Combínalos con [scroll](scroll.md) (modo híbrido), `--focus inspeccion` (piezas) o `--case silencio` + [stage-choreo.mjs](../assets/stage-choreo.mjs) para 3D sobre tipografía y hitos acumulativos.

## Arquitectura de transiciones

Por paso define: pregunta, encuadre, estado físico (ensamblado/despiece/detalle) y frase breve. Base en producto: **1** conjunto → **2** mecanismo → **3** detalle/material → **4** configuración/acción.

- Ángulos por arco corto (`az`/`azimuth`/`rotY`/`yaw`), zoom logarítmico (`dist`/`distance`/`zoom`/`scale`) y objetivos vectoriales lineales.
- Interrumpible: saltar `1→4` a mitad de `1→2` parte de la pose visible sin saltos.
- Dirección coherente en copy (`next`/`prev`) y variantes persistentes entre pasos e inspecciones.

## Implementación

Usa [step-scene.mjs](../assets/step-scene.mjs) + [motion.css](../assets/motion.css): `stepScene(steps, render, { initial, duration, loop })` y `tour.bind(root, { onChange, formatStatus })`.

- Controles nativos: `[data-step]` (`aria-current="step"`), `[data-step-prev]`/`[data-step-next]`, `[data-step-nav]` (`ArrowLeft`/`ArrowRight`/`Home`/`End` mueven foco), `Escape` sale de `inspect()`.
- `[data-step-status]` anuncia `Paso X de N`; `[data-step-progress]` y `root` reciben `--step-progress` (0–1).
- `[data-step-panel]` anima según `data-step-dir="next"|"prev"`. Detén trabajo cuando `moving` sea `false`; con `prefers-reduced-motion: reduce` salta al instante. Sin WebGL conserva pasos con imágenes estáticas.

## Validación

Recorre `1→2→3→4→3→2→1`, salta `1→4→2`, interrumpe a mitad, prueba `inspect()` + retorno, teclado, persistencia de variantes, movimiento reducido, resize y móvil 390 px.
