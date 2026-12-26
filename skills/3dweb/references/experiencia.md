# De la primera mirada a la acción

## Composición con intención

En segundos debe quedar claro qué es, para quién y qué hacer; si al cambiar el logo sirve para otra marca, rehace el protagonista con pruebas reales.

- Prioriza promesa + demo en portada; tarea, datos y controles frecuentes en herramientas.
- Construye retícula según objeto y tipografía dejando aire al girar. Agrupa con espacio; usa tarjetas solo para unidades independientes. Solo datos verificables.
- Móvil: acción al alcance, espacio para teclado virtual/zoom/áreas seguras y sin paneles fijos tapando foco.

## Interacción que aporta valor

Implementa efectos reales hasta el resultado pedido.

| Intención | Interacción | Prueba de éxito |
| --- | --- | --- |
| Elegir acabado | Muestras nombradas + detalle | Selección, modelo, resumen y acción comparten ID |
| Entender pieza | Corte/despiece reversible | Explica función y vuelve al conjunto |
| Explorar proyectos | Previsualización + caso | Atrás recupera filtro, posición y foco |
| Comparar opciones | Alternar con cámara fija | Perceptible sin depender solo del color |
| Solicitar demo | Formulario validado | Conserva datos si falla; confirma solo éxito real |

Mantén encuadre al comparar; ante carga lenta refleja selección al instante, descarta respuestas viejas y permite reintento.

## Estados y movimiento

- Cubre reposo, foco, pulsación, selección, espera, éxito, vacío y error con HTML nativo (`button`, `a`, `radio`, `label`, `<dialog closedby="any">`), teclado/tacto y `aria-live`. En modales (`showModal()`) añade `dialogLightDismiss` (fallback Safari) y retorno de foco al disparador (WAI-ARIA APG).
- Ata cada transición a su causa, permite interrumpir y respeta `prefers-reduced-motion` sin bloquear scroll ni zoom. En View Transitions usa `view-transition-class` con `:root { view-transition-name: none }` y `::view-transition { pointer-events: none }`.
- Una sola fuente de estado alimenta HTML, escena y URL compartible; prueba entrada directa, recarga y atrás.

## Prueba de entrega

Tras cambios relevantes ejecuta con Playwright: `node "<skill>/scripts/review_site.mjs" index.html carpeta-nueva --states --craft --compare anterior/report.json` (admite localhost y `chrome`/`msedge`). Verifica escritorio, móvil, movimiento reducido, sin WebGL, canvas no vacío, controles nombrados, cambio de estado y cero regresiones en `report.json`. Revisa teclado, foco, contraste, zoom 200 %, consola y red sin cobros reales; corrige y re-verifica.

- **Compuerta de oficio visual (anti-IA):**
  - Pasa `--craft` sin alertas (y resuelve avisos relevantes): cero copy cliché (*«Eleva/Revoluciona/Reimagina»*, *«siguiente nivel»*, *«di adiós a»*), cero emojis decorativos en UI, sin `background-clip: text` con degradado en `h1`, `h1` sobre el pliegue, escala `h1 / body ≥ 1,8×`, texto `≥ 12 px`, inputs móvil `≥ 16 px`, párrafos `≤ 82 ch` sin abuso de centrado, sin tarjeta-en-tarjeta, sin doble barra `sticky`/`fixed`, sin `transition: all` en controles e imágenes con `width`/`height` o `aspect-ratio`.
  - Inspecciona las capturas reales (`escritorio.png` y `movil.png`) antes de entregar: verifica ritmo entre secciones, aire en el héroe, contraste real sobre fondos y que el sitio no parezca plantilla genérica.
- **Compuerta QA 3D (cuando exista WebGL o GLB):**
  - Escena procedural: `auditScene(root, { scene })` (`ok === true`, `rawBoxes === 0`, `hasShadow`, cero `NaN`) y `renderStats(renderer)` dentro de presupuesto.
  - Activos GLB: `python "<skill>/scripts/model_stats.py" modelo.glb --strict` y `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png --grid --json reporte.json` comprobando apoyo `minY ≈ 0`, centrado XZ, normales limpias en arcilla y metales iluminados.
  - Página viva: `review_site.mjs` confirmando `drawCalls > 0` en cada canvas WebGL visible (nunca un canvas transparente vacío), cero `webglcontextlost`, encuadre móvil `390 px` sin recortes ni desborde horizontal, y fallback funcional sin WebGL.
