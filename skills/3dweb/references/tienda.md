# Diseñar para elegir

## Decisión comercial

Piensa como especialista del sector: comprador, uso, motivo de devolución y prueba de valor. Contrasta catálogo, FAQ y competidores y tradúcelo en decisiones verificables. Si falta contexto pregunta producto estrella, mercado/moneda, variantes/stock, modo de venta y material.

Producto estrella → configura en portada; catálogo amplio → búsqueda, filtros y comparación; encargos únicos → proceso y cotización. Deriva el estilo de rasgos físicos de marca.

## Configuración

Resuelve primero la objeción de compra. Muestra precio, variante y acción juntos; ofrece vistas del [rubro](rubros.md), giro, reinicio y alternativa estática. Mantén cámara al comparar y selección perceptible sin color. Vincula modelo, stock, precio, resumen y URL al mismo ID de variante; explica incompatibilidades.

## Carrito

Agrupa solo configuraciones idénticas; conserva variantes al editar, volver o recargar en unidades monetarias menores. En producción valida precio, moneda y stock en servidor; en demos etiqueta la simulación sin cobrar ni capturar datos. Para OTP 6 dígitos, envío o cupón usa `codeSlots`, `foldSend` y `tearTicket` ([ui-kit.mjs](../assets/ui-kit.mjs), `--focus micro`); en comercios locales sin cobro online usa `localBag` con lista copiable/descargable, deshacer y mapa (`--propose local`).

## Pruebas

Prueba variante más cara y agotada, cambios rápidos, enlace directo, 2 configuraciones en carrito, recarga, borrado, foco, sin GPU, zoom, teclado, tacto y movimiento reducido sin compras reales.

## Descubrimiento

Conserva nombre, fotos, descripción, precio y stock en HTML accesible. Títulos propios y URL por variante; usa [ProductGroup, Product y Offer](https://developers.google.com/search/docs/appearance/structured-data/product-variants) sin datos ni reseñas inventadas. Revisa vista previa compartida y enlace al SKU.
