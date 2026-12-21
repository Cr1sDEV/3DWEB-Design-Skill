# De la primera mirada a la acción

## Composición con intención

Observa la pantalla a tamaño real. En unos segundos debe entenderse qué se ofrece, para quién y qué se puede hacer. Si al cambiar el logotipo la misma página serviría a otra empresa, rehace el elemento protagonista con pruebas específicas del producto.

- Decide qué debe verse primero y qué puede esperar. En una portada combina una promesa concreta con una demostración. En una herramienta prioriza la tarea, los datos y los controles frecuentes.
- Construye la retícula con las proporciones del objeto, las líneas del texto y los márgenes del sistema. Haz que tipografía, recortes, luz y color compartan una dirección. Reserva espacio legible incluso cuando gire el objeto. Revisa titulares largos y traducciones.
- Usa estructura y espacios para agrupar. Conserva tarjetas cuando cada unidad sea independiente. Sustituye adornos repetidos por detalles que expliquen escala, funcionamiento o procedencia. Cita solo cifras, reseñas y disponibilidad verificables.
- Recompón para móvil. Conserva la acción al alcance, el contenido esencial visible y el espacio para teclado virtual, zoom y áreas seguras. Evita que un panel fijo tape la selección o el foco.

## Interacción que aporta valor

Elige la acción que despeje la duda del visitante. Implementa su efecto real hasta el resultado pedido. Un botón que solo cambia de color deja el flujo incompleto.

| Intención | Interacción posible | Prueba de éxito |
| --- | --- | --- |
| Elegir un acabado | Muestras con nombres y vista de detalle | Selección, objeto, resumen y acción final comparten la misma variante |
| Entender una pieza | Vista en corte o despiece con pasos reversibles | El visitante identifica una función y puede volver al conjunto |
| Explorar proyectos | Previsualización con enlace al caso | Atrás recupera el filtro, posición y foco |
| Comparar opciones | Alternar dos configuraciones con cámara fija | Las diferencias se entienden sin depender del color ni del gesto |
| Solicitar una demo | Formulario breve con validación al campo | Conserva datos si falla y confirma solo una respuesta exitosa |

**Ejemplo de recorrido.** Para una lámpara, muestra primero la luz sobre una mesa. Al seleccionar «Luz cálida», actualiza la escena, el nombre de la opción y su resumen. Mantén el encuadre para comparar. Si la variante tarda, refleja la selección al instante y descarta respuestas antiguas. Si falla, conserva la última vista válida, identifica el error y permite reintentar. Comprueba que la consulta incluya el acabado elegido.

## Estados y movimiento

- Define reposo, foco, pulsación, selección, espera, éxito, vacío y error donde correspondan. Usa enlaces, botones, radios y etiquetas nativos. Ofrece al teclado y al tacto todo lo esencial que haga el puntero. Devuelve el foco al cerrar un diálogo. Anuncia cambios relevantes sin leer cada fotograma.
- Vincula cada transición a su causa. Un cambio de escala explica un acercamiento, un fundido puede enlazar la imagen inicial y el lienzo. Permite interrumpir la transición. Con movimiento reducido, cambia de estado directamente. Conserva el scroll y el zoom del navegador.
- Usa una fuente de estado para HTML y escena. Mantén filtros o variantes en la URL cuando sea útil compartirlos. Prueba entrada directa, recarga y atrás. Respeta rutas, formularios y analítica existentes.

## Prueba de entrega

Desde el proyecto con Playwright usa `node "<skill>/scripts/review_site.mjs" index.html carpeta-nueva`. Admite URL de localhost y al final `chrome` o `msedge` para un navegador instalado. Examina las capturas iniciales y los avisos en escritorio, móvil con movimiento reducido y móvil sin WebGL. Revisa manualmente carga tardía, accesibilidad y acciones. Sin Playwright usa el navegador disponible.

Recorre la página a un ancho estrecho y otro amplio, con ratón, tacto emulado y teclado cuando estén disponibles. Verifica el orden de lectura, foco visible, contraste, zoom al 200 %, desplazamiento, ausencia de solapes y respuesta a acciones rápidas. Revisa consola y red. Compara el primer fotograma y el estado tras interactuar con las referencias elegidas. Corrige la mayor fricción y vuelve a probar el flujo sin efectuar compras ni envíos reales.
