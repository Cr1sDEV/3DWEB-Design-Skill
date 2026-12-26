# Dirección visual según el producto

## Decidir antes de decorar

Parte del contenido, visitante, frecuencia y confianza; respeta identidad de marca. Compara 2 estructuras antes de decorar y fija foco visual, paleta 60/30/10 en neutros teñidos (≤1 acento saturado), par tipográfico (display + cuerpo + mono tabular) y gesto propio (`--focus oficio`).

## Familias para orientar el diseño

| Necesidad | Composición y tipografía | Medio y movimiento |
| --- | --- | --- |
| **Editorial** | Apertura asimétrica, titular expresivo, lectura cómoda | Foto/ilustración a sangre; subrayado y recorte |
| **Institucional** | Retícula regular, títulos claros, fuentes/fechas, alto contraste | Fondo estable; foco y expansión inmediatos |
| **Producto digital** | Flujo real, datos plausibles, cifras tabulares | Selección persistente; controles estables |
| **Comercio** | Foto consistente, escala comparable, precio/variantes junto a CTA | Fundido entre acabados con encuadre fijo |
| **Artesanal** | Detalle de materia/proceso, voz tipográfica, aire generoso | Textura quieta; barrido de tinta o cambio de luz |
| **Cultural** | Tipografía de cartel, contraste de escala, motivo propio | Fondo ligado al contenido con pausa |
| **Técnica** | Columnas densas, unidades alineadas, rótulos sobrios | Resalta solo el valor cambiado; sin ruido ambiental |

## Llevarlo a código

- Define tokens por función (`assets/craft.css`): fondo teñido, superficie, filete `1 px`, tinta, acento, foco, escala fluida (`h1/body ≥ 2,4×`), medida `55–68 ch` y radios consistentes.
- Aplica `text-wrap: balance` en `h1`–`h3` y `pretty` en párrafos; alterna densidad (listados `[data-craft-spec-list]`/`[data-craft-index]` antes que muros de tarjetas idénticas) y prueba móvil, titulares largos y zoom.
- **Anti-IA:** nada de degradado morado/cian en `h1` (`background-clip: text`), emojis en UI, copy cliché (*«Eleva/Revoluciona»*) ni exceso de pastillas; si cambiando el nombre sirve para otra marca, rehace el rasgo propio.
- En boutiques/gastronomía local (`--case fuego-rosa|panaderia`), usa `[data-packshot]` (`multiply`) o `[data-scallop]`; sobre escena (`[data-depth-stage]`), añade scrim `≥4,5:1`, `scrollHeader` y rótulos `≥12 px`.
