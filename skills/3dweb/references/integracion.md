# Una escena integrada en la página

## Del HTML al primer fotograma

1. Renderiza primero título, precio si corresponde, controles y acción en HTML. Reserva proporción y tamaño del visor. Usa una imagen inicial del mismo modelo, luz y cámara para evitar saltos. Prioriza esa imagen si es el elemento principal visible.
2. Carga el motor y el modelo según visibilidad, intención y coste. Para un visor secundario usa carga diferida. Para una demostración esencial comienza pronto sin bloquear la lectura. Conserva la imagen hasta que haya un fotograma válido. Gestiona por separado fallo de importación, WebGL no disponible y recurso ausente.
3. En React/Next.js limita el código del navegador al visor. Mantén el resto del contenido en servidor si el proyecto lo permite. Separa el paquete pesado mediante importación dinámica. Usa referencias para transformaciones por cuadro y estado para decisiones de usuario. Evita remontar el lienzo al cambiar una variante.
4. Si la conexión es limitada o el contexto gráfico falla, conserva imagen, descripción, opciones y acción. Ofrece reintento explícito. Si una función requiere el visor, indica qué parte se pierde y ofrece vistas o detalles accesibles.

## Controles que conviven con el scroll

- Da una pista corta la primera vez. Permite girar, volver a la vista inicial y, cuando sea útil, acercar o cambiar vista. Mantén controles fuera del lienzo con etiquetas, foco y estado perceptible. Si es decorativo, evita que el lienzo capture eventos.
- Para giro horizontal incrustado conserva `touch-action: pan-y pinch-zoom` y comprueba que la librería lo respete. Separa toque de arrastre con un umbral. Usa captura del puntero durante el gesto, limpia al cancelar o perder captura. No secuestres la rueda al recorrer la página.
- Para puntos de interés proyecta anclajes locales al rectángulo real del visor y oculta etiquetas tras el objeto o fuera de cámara. Ofrece una lista HTML equivalente. Sincroniza selección y cámara en ambas direcciones.
- Si el usuario toma el control, detén la animación automática. Con `prefers-reduced-motion` conserva vistas manuales y cambios inmediatos. Evita depender de animaciones de scroll para mostrar contenido.

## Rendimiento comprobable

Mide primero en condiciones comparables. Registra bytes iniciales y diferidos, tiempo hasta contenido útil, estabilidad de diseño y respuesta durante el gesto. Distingue carga de red, decodificación y trabajo de GPU.

| Síntoma | Prueba y ajuste |
| --- | --- |
| Llega tarde | Separa motor, modelo y texturas en la cascada de red. Reduce resolución según área proyectada. Evalúa Meshopt o Draco y KTX2 solo con decodificador compatible y ganancia medida |
| Gira a tirones | Compara tiempo de cuadro al bajar resolución, sombras y posprocesado por separado. Ajusta densidad de píxeles al dispositivo. Reutiliza geometría y materiales, instancia piezas repetidas |
| Consume en reposo | Renderiza bajo demanda en escenas estáticas. Invalida al cambiar tamaño, cámara, luz o material. Suspende fuera de pantalla y en pestaña oculta |
| Empeora al volver | Repite montaje y desmontaje. Cancela solicitudes, bucles y observadores. Libera recursos propios y conserva cachés compartidas aún en uso |

Prueba con carga lenta, modelo bloqueado, cambio rápido de variante, redimensionado y movimiento reducido. Comprueba que el último estado solicitado gane y la acción principal siga disponible. Informa las mediciones reproducibles y el dispositivo o emulación usado.
