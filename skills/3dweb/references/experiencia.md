# De la primera mirada a la acción

## Composición con intención

En segundos debe quedar claro qué es, para quién y qué hacer; si al cambiar el logo sirve para otra marca, rehace el protagonista con pruebas reales del producto.

- Prioriza promesa + demostración en portada; tarea, datos y controles frecuentes en herramientas.
- Construye retícula según objeto y tipografía, dejando espacio legible al girar. Agrupa con espacio; usa tarjetas solo para unidades independientes. Cita solo datos verificables.
- Recompón en móvil: acción al alcance, espacio para teclado virtual/zoom/áreas seguras y sin paneles fijos que tapen foco.

## Interacción que aporta valor

Implementa efectos reales hasta el resultado pedido.

| Intención | Interacción | Prueba de éxito |
| --- | --- | --- |
| Elegir acabado | Muestras nombradas + detalle | Selección, modelo, resumen y acción comparten variante |
| Entender pieza | Corte/despiece reversible | Explica función y permite volver al conjunto |
| Explorar proyectos | Previsualización + caso | Atrás recupera filtro, posición y foco |
| Comparar opciones | Alternar con cámara fija | Se distingue sin depender solo del color |
| Solicitar demo | Formulario con validación | Conserva datos si falla; confirma solo éxito real |

Mantén encuadre al comparar; ante cargas lentas refleja la selección al instante, descarta respuestas antiguas y permite reintentar si falla.

## Estados y movimiento

- Cubre reposo, foco, pulsación, selección, espera, éxito, vacío y error con HTML nativo (`button`, `a`, `radio`, `label`). Ofrece acceso por teclado/tacto, devuelve foco al cerrar diálogos y anuncia cambios relevantes con `aria-live`.
- Ata cada transición a su causa, permite interrumpir y respeta `prefers-reduced-motion` sin bloquear scroll ni zoom.
- Una sola fuente de estado alimenta HTML, escena y URL compartible; prueba entrada directa, recarga y atrás.

## Prueba de entrega

Tras cada cambio relevante ejecuta con Playwright: `node "<skill>/scripts/review_site.mjs" index.html carpeta-nueva --states --compare anterior/report.json` (admite localhost y `chrome`/`msedge`). Verifica escritorio, móvil con movimiento reducido, sin WebGL, canvas no vacío, cambio real de estado y cero regresiones en `report.json`. Complementa manualmente teclado, foco, contraste, zoom 200 %, consola y red sin compras ni envíos reales; corrige defectos y vuelve a verificar.
