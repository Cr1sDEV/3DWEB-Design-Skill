# Dirección visual según el producto

## Decidir antes de decorar

Parte del contenido, visitante, frecuencia y confianza; respeta identidad de marca. Si el estilo está abierto, compara 2 composiciones estructurales y elige la mejor. Fija foco visual, evidencia, gesto propio y ritmo antes de decorar.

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

- Define tokens por función (fondo, superficie, tinta, acento, error, foco, tipografía, espacios, tiempos) con escala fluida legible.
- Fija orden de lectura antes de repartir columnas; aplica `text-wrap: balance` en titulares (`h1`–`h3`), recompón en móvil sin romper tabulación y prueba titulares largos, imágenes ausentes y zoom.
- Alterna densidad donde cambie la intención; elimina tarjetas o efectos sin evidencia y repite solo al comparar.
- Si cambiando el nombre sirve para otra marca, reemplaza lo genérico por un rasgo propio.
- En boutiques/gastronomía local (`--case fuego-rosa|panaderia`), usa packshots `[data-packshot]` (`multiply`) o contraste madera/crema con `[data-scallop]`.
- Si superpones tipografía y escena (`[data-depth-stage]`), añade scrim `≥4,5:1` sobre foto/nubes, usa `scrollHeader` (`[data-scroll-header]`) para el contraste de la barra fija al hacer scroll y mantén `≥12 px` en filtros y rótulos accionables.
