# Diseñar para elegir

## Decisión comercial

Piensa como especialista del sector: comprador, uso, motivo de devolución y prueba de valor. Contrasta catálogo, FAQ y competidores y traduce hallazgos a decisiones visuales verificables. Si falta contexto pregunta producto estrella, mercado/moneda, variantes/stock, modo de venta y material.

Un producto estrella admite configurar en portada; catálogos amplios abren con búsqueda, filtros y comparación; encargos únicos muestran proceso y cotización. Deriva estilo de rasgos físicos de marca: si al cambiar de rubro ninguna interacción sobra, rediseña.

## Configuración

Resuelve primero la objeción de compra. Muestra precio, variante y acción cerca; ofrece vistas del [rubro](rubros.md), giro, reinicio y alternativa estática. Mantén cámara al comparar y selección perceptible sin color. Vincula modelo, stock, precio, resumen y URL al mismo ID de variante; explica incompatibilidades.

## Carrito

Agrupa solo configuraciones idénticas. Conserva variantes al editar, volver o recargar; usa unidades monetarias menores. En producción valida precio, moneda y stock en servidor y evita duplicados. En demos etiqueta la simulación sin cobrar ni capturar datos. Para verificación de correo/OTP de 6 dígitos, envío de formulario o cupón/recibo usa `codeSlots`, `foldSend` y `tearTicket` de [ui-kit.mjs](../assets/ui-kit.mjs) (`--focus micro`). En comercios locales sin pago online usa `localBag` ([ui-kit.mjs](../assets/ui-kit.mjs)) con lista copiable/descargable, deshacer y enlace a mapa (`--propose local`).

## Pruebas

Prueba variante más cara y agotada (si existe), cambios rápidos, enlace directo, dos configuraciones en carrito, recarga, eliminación y foco. Prueba sin GPU, zoom, teclado, tacto y movimiento reducido sin compras reales.

## Descubrimiento

Conserva nombre, fotos, descripción, precio y stock en HTML accesible. Títulos propios y URL coherente por variante; verifica [ProductGroup, Product y Offer](https://developers.google.com/search/docs/appearance/structured-data/product-variants) sin datos falsos ni reseñas inventadas. Revisa vista previa compartida y enlace al SKU.
