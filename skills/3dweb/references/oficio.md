# Oficio visual y criterio anti-IA

Convierte cualquier encargo en una pieza con autoría editorial, identidad verificable y acabado de estudio.

## Señales de plantilla IA a erradicar

- **Paleta y presets:** elige en `assets/craft.css` un `[data-craft-preset="editorial|estudio|clinica|industrial|boutique|saas"]` (neutros teñidos **60/30/10**, ≤1 acento saturado, ≤3 familias) y ajusta a la marca. Evita degradados morado/índigo-cian neón, `background-clip: text` en `<h1>`, blobs, glassmorphism repetido y fondo/tinta base en blanco o negro puros.
- **Ritmo y estructura:** sin muros de tarjetas idénticas, sin tarjeta-en-tarjeta ni doble barra `sticky` en `top: 0`. Espacia ≥2× entre grupos que dentro; usa `minmax(0, 1fr)`/`min-width: 0`, `100dvh` (no `100vh`) y `width: 100%` (no `100vw`). Solo **1 CTA primario relleno** por vista; `h1` y foco sobre el pliegue.
- **Copy veraz:** borra clichés IA (*«Eleva/Revoluciona/Potencia/Transforma/Reimagina»*, *«siguiente nivel»*, *«soluciones integrales»*, *«sin fricciones»*, *«di adiós a»*, *«seamless/next-gen/game-changer»*), emojis (`🚀✨💡🔥⚡🎯`) en UI y `>3` pastillas en héroe. Si faltan cifras o reseñas, deja espacios editables sin inventarlos.

## Tipografía, jerarquía y detalle táctil

- **Escala y medida:** evita `Inter`/`Roboto`/`system-ui` iguales para todo; combina display con carácter + cuerpo (`16–18 px`, `line-height` `1.5–1.6`, `55–68 ch`, peso `≥400` bajo `18 px`, izquierda) + mono `tabular-nums`. `h1 / body ≥ 2,4×` en escritorio (`letter-spacing -0.03em`, `text-wrap: balance`), rótulos `≥12 px` e inputs móvil `≥16 px`.
- **Materialidad (`assets/craft.css`):** usa filetes `1 px`, radios concéntricos (`outer = inner + padding`), `[data-craft-media]` (borde interior 10 % neutro), `[data-craft-spec-list]`, `[data-craft-index]`, `[data-craft-field]`, `[data-craft-table]` y `[data-craft-overlay]` (`overscroll-behavior: contain`). Curvas `ease-out` fuertes (nunca `ease-in` ni `transition: all`).

## Regla de autoría y verificación de oficio

- **Prueba de reemplazo:** si cambiando el logo sirve para otra marca, rehace héroe, paleta y demo antes de pulir CSS.
- **Compuerta:** ejecuta `review_site.mjs <url> <carpeta> --states --craft --compare <prev>/report.json`, inspecciona `escritorio.png` y `movil.png` y corrige cada alerta antes de entregar.
