# Recorrido por pasos con transiciones

## Cuándo usar pasos

Usa pasos (`Paso 1 → 2 → 3 → 4`) cuando el usuario avance a su ritmo sin scroll largo: visores fijos, recorridos técnicos, configuradores y móvil. Combinable con [scroll](scroll.md), `--focus inspeccion` o `--case silencio` ([stage-choreo.mjs](../assets/stage-choreo.mjs)).

## Arquitectura de transiciones

Por paso define: pregunta, encuadre, estado físico y frase breve. Base producto: **1** conjunto → **2** mecanismo → **3** detalle/material → **4** configuración/acción.

- Arco corto en ángulos (`az`/`rotY`/`yaw`), zoom logarítmico (`dist`/`zoom`/`scale`) y objetivos vectoriales lineales (`target`).
- Interrumpible: saltar `1→4` a mitad de `1→2` parte de la pose visible sin saltos.
- Dirección coherente (`next`/`prev`) y variantes persistentes (`model.setFinish(id)`) entre pasos e inspecciones.

## Implementación

Usa [step-scene.mjs](../assets/step-scene.mjs) + [motion.css](../assets/motion.css) conectados a `createOrbitViewer` ([studio-3d.mjs](../assets/studio-3d.mjs)) y arquetipos de [models-3d.mjs](../assets/models-3d.mjs):
- En `stepScene(steps, ({ pose }) => { viewer.setPose({ ...pose, instant: true }); model.setPose(pose); })`, usa `instant: true` para mantener un solo reloj sin doble interpolación ni saltos de cámara; desactiva giro automático (`viewer.setSpin(false)`) durante el recorrido y conserva acabados con `model.setFinish(id)`.
- Vincula controles con `tour.bind(root, { onChange, formatStatus })`: `[data-step]` (`aria-current="step"`), `[data-step-prev]`/`[data-step-next]`, `[data-step-nav]` (`ArrowLeft`/`ArrowRight`/`Home`/`End` mueven foco), `Escape` sale de `inspect()`.
- `[data-step-status]` anuncia `Paso X de N`; `[data-step-progress]` y `root` reciben `--step-progress` (0–1). `[data-step-panel]` usa `data-step-dir="next"|"prev"`. Para al quedar `moving: false`; en `prefers-reduced-motion: reduce` salta al instante. Sin WebGL conserva pasos con imágenes estáticas.

## Validación

Recorre `1→2→3→4→3→2→1`, salta `1→4→2`, interrumpe a mitad, prueba `inspect()` + retorno, teclado, persistencia de variantes (`setFinish`), reducido, resize y móvil `390 px`.
