# Oficio visual y criterio anti-IA

Convierte cualquier encargo en una pieza con autoría editorial, identidad verificable y acabado de estudio.

## Señales de plantilla IA a erradicar

- **Paleta:** prohíbe degradados morado/índigo-cian neón por defecto (`#6366f1`, `#8b5cf6`, `#06b6d4`), `background-clip: text` en `<h1>`, blobs decorativos, glassmorphism repetido y blancos/negros puros. Usa neutros teñidos (piedra, papel, grafito, tinta) con regla **60/30/10** (≤1 acento saturado, ≤3 familias).
- **Ritmo:** nada de muros de tarjetas idénticas (`icono-en-círculo + título + 2 líneas`) ni todas las secciones centradas. Alterna densidad (apertura asimétrica → listado con filetes `1 px` → prueba a sangre → comparativa puntual); usa tarjetas solo para ítems comparables.
- **Copy y ruido:** elimina clichés IA (*«Eleva/Revoluciona/Potencia/Transforma tu…»*, *«siguiente nivel»*, *«soluciones integrales»*, *«todo en un solo lugar»*, *«sin fricciones»*, *«seamless/next-gen»*), emojis (`🚀✨💡🔥⚡🎯`) en titulares/botones, exceso de pastillas (`>3` en héroe) y cifras o testimonios inventados.

## Tipografía, jerarquía y detalle táctil

- **Emparejamiento:** nunca `Inter`/`Roboto`/`system-ui` planos para todo. Combina display con carácter (serif editorial, grotesca expresiva o condensada) + cuerpo legible (`16–18 px`, `line-height 1.5–1.6`, medida `55–68 ch`, alineación izquierda) + mono tabular (`tabular-nums`) en precios y specs.
- **Escala óptica:** `h1 / body ≥ 2,4×` en escritorio (`letter-spacing -0.025em` a `-0.04em`, `line-height 0.98–1.12`, `text-wrap: balance`), `text-wrap: pretty` en párrafos y rótulos `≥12 px`.
- **Materialidad (`assets/craft.css`):** prioriza filetes `1 px` (`color-mix`), saltos tonales sutiles, radios consistentes y `[data-craft-spec-list]`/`[data-craft-index]` sobre sombras pesadas genéricas.

## Regla de autoría y verificación de oficio

- **Prueba de reemplazo:** si cambiando el logo sirve para otra empresa, rediseña héroe, paleta y artefacto demostrativo antes de pulir CSS.
- **Compuerta:** ejecuta `review_site.mjs <url> <carpeta> --states --craft --compare <prev>/report.json`, inspecciona `escritorio.png` y `movil.png` y corrige cada alerta de oficio (copy cliché, degradado en `h1`, emojis UI, texto `<12 px`, medida `>80 ch`, pastillas o escala débil).
