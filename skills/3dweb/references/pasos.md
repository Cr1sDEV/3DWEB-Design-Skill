# Recorrido por pasos con transiciones

## Cuándo usar pasos

Usa pasos guiados (`Paso 1 → Paso 2 → Paso 3 → Paso 4`) cuando el usuario necesite avanzar a su ritmo sin recorrer un tramo largo de scroll. Encajan en presentaciones con visor fijo, recorridos técnicos, configuradores guiados y móvil. Puedes usarlos en lugar del scroll continuo o combinarlos como saltos directos sobre la misma escena.

Para narrativas continuas vinculadas a la rueda usa [scroll](scroll.md). Para tocar y acercar piezas concretas dentro del paso activo añade `--focus inspeccion`.

## Arquitectura de transiciones

Asigna a cada paso una pregunta, un encuadre de cámara, un estado físico del modelo (ensamblado, despiece, corte o detalle) y una frase breve. Como punto de partida en producto: **Paso 1** conjunto → **Paso 2** mecanismo o interior → **Paso 3** material o detalle crítico → **Paso 4** configuración o acción.

- Interpola ángulos por arco corto (`az`, `azimuth`, `rotY`, `yaw`), distancias o zoom de forma logarítmica (`dist`, `distance`, `zoom`, `scale`) y vectores de objetivo elemento a elemento.
- Haz cada transición interrumpible: si el usuario salta del Paso 1 al Paso 4 a mitad del Paso 2, parte siempre de la pose visible actual sin volver al origen ni dar tirones.
- Acompaña el cambio con dirección coherente en el texto (`next` / `prev`) y conserva las variantes elegidas (acabado, color, switch, talla) entre pasos y al salir de una inspección.

## Implementación

Reutiliza [step-scene.mjs](../assets/step-scene.mjs) junto con [motion.css](../assets/motion.css). El motor funciona en navegador sin dependencias y también admite reloj/RAF inyectados para pruebas.

```js
import { stepScene } from './assets/step-scene.mjs';

const steps = [
  { id: 'conjunto', label: 'Paso 1', az: -2.4, el: 0.44, dist: 4.2, explode: 0 },
  { id: 'mecanismo', label: 'Paso 2', az: -1.9, el: 0.50, dist: 4.9, explode: 1 },
  { id: 'detalle', label: 'Paso 3', az: -2.7, el: 0.40, dist: 2.6, explode: 0.35 },
  { id: 'configurar', label: 'Paso 4', az: -0.7, el: -0.52, dist: 4.1, explode: 0 },
];

const tour = stepScene(steps, ({ step, pose, amount, focus }) => {
  // Actualiza cámara, despiece y copy desde pose (una sola fuente de verdad).
});
tour.bind(document.getElementById('recorrido'));
```

- Expón `Paso X de N`, botones `[data-step]` con `aria-current="step"`, controles Anterior/Siguiente (`[data-step-prev]` / `[data-step-next]`), contenedor `[data-step-nav]` con `ArrowLeft`/`ArrowRight`/`Home`/`End`, `Escape` para cerrar `inspect()` y un aviso `aria-live="polite"`.
- Aplica `data-step-panel` al texto que cambia para animar la entrada según `data-step-dir="next" | "prev"`. Refleja el paso en la URL solo si aporta enlace compartible.
- Detén el bucle cuando `moving` sea `false`. Con `prefers-reduced-motion: reduce`, salta al instante sin interpolación. Sin WebGL conserva el mismo selector de pasos con imágenes y descripciones estáticas.

## Validación

Recorre `1 → 2 → 3 → 4 → 3 → 2 → 1`, salta directo `1 → 4 → 2` e interrumpe a mitad de una transición comprobando continuidad visual. Prueba `inspect()` y su retorno al mismo paso, teclado (`Tab`, flechas, `Home`, `End`, `Escape`), persistencia de variantes, `prefers-reduced-motion`, redimensionado y móvil a 390 px sin solapes ni trabajo en reposo.
