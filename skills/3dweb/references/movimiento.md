# Movimiento con una función

Decide qué debe notar la persona, qué desencadena el cambio y cómo termina. Elige un gesto característico para la marca y respuestas consistentes por tipo de control. Ajusta la intensidad al uso. Una web cultural admite más expresión que un panel de uso diario.

## Botones y transiciones

| Función | Respuesta | Detalle de implementación |
| --- | --- | --- |
| Acción destacada | Barrido de tinta o relleno radial | Capa inferior recortada con el radio del botón. Verifica contraste del texto en todo el barrido |
| Enlace editorial | Línea que crece desde el inicio de lectura | Anima `scaleX` del subrayado sin variar el ancho del enlace |
| Avanzar o volver | Flecha que se desplaza hacia el destino | Mueve solo el icono unos píxeles y conserva el área pulsable |
| Acción frecuente | Presión corta y cambio de superficie | Aplica el hundimiento durante `:active`. Evita desplazar los controles vecinos |
| Filtro o pestaña | Indicador persistente que sigue la selección | Actualiza el estado semántico al pulsar. Conserva una forma o marca además del color |
| Guardar o enviar | Texto de espera y confirmación al recibir respuesta | Reserva el ancho, evita el doble envío, anuncia el resultado y permite reintentar |
| Panel o diálogo | Fondo atenuado y entrada corta desde su origen | Gestiona Escape, foco inicial, cierre y retorno del foco. La lógica funciona sin animación |
| Cambio de paso (1→4) | Transición direccional interrumpible con indicador persistente | Marca `aria-current="step"`, anima `[data-step-panel]` según `data-step-dir` y parte de la pose visible al interrumpir |
| Cambio de vista | Fundido cruzado, máscara direccional o elemento compartido | Conserva URL, scroll y foco. Si el navegador carece del efecto, aplica el cambio inmediato |

Como punto de partida usa 90–150 ms para pulsaciones, 160–240 ms para controles y 240–400 ms para vistas. Entrada desacelerada, salida breve, cambio continuo entre estados equivalentes. Interrumpe la transición anterior desde su valor visible. El último gesto gana. Evita `transition: all` y la lógica dependiente de `animationend`.

Para CSS reutilizable consulta [motion.css](../assets/motion.css). Adapta únicamente los selectores necesarios. Ejemplos de uso con colores de la marca.

```html
<button data-fx="fill">Reservar</button>
<a href="#coleccion" data-fx="line">Colección</a>
<button data-fx="arrow">Siguiente <span aria-hidden="true">→</span></button>
```

Define `--fx-fill` para el barrido, `--fx-focus` para el anillo y `--fx-shift` con signo según la flecha. Para pasos guiados combina `data-step-panel` y `data-step-dir="next" | "prev"` con [step-scene.mjs](../assets/step-scene.mjs). Todos los efectos admiten foco, presión y movimiento reducido. Ajusta `data-fx="line"` al contenido del enlace.

## Fondos que acompañan el contenido

- **Luz o textura.** Para una marca material, desplaza un reflejo en un pseudo-elemento al cambiar de variante. Una textura de papel puede permanecer quieta. Evita recalcular filtros grandes en cada cuadro.
- **Ilustración por capas.** Separa planos de un SVG y mueve solo un detalle. Reserva un área estable para titulares y controles. En móvil cambia el recorte y simplifica el número de planos.
- **Patrón generativo.** Vincula una forma a una propiedad de la obra o selección. Usa Canvas para trazos numerosos, reutiliza geometría y limita resolución y frecuencia. Evita actualizar el estado de React por fotograma.
- **Transición ambiental.** Al elegir otra historia combina dos fondos por opacidad, mantén fijo el texto esencial y cancela cargas antiguas. Con fotografías o vídeo reserva una imagen inicial.
- **Lectura o tareas densas.** Prefiere un fondo estable y dirige el movimiento al punto de cambio.

Las capas decorativas quedan fuera del árbol accesible y usan `pointer-events: none`. Pausa los bucles cuando la pestaña esté oculta o el contenido fuera de vista. Si el movimiento continúa, ofrece una pausa accesible y conserva la elección. Con `prefers-reduced-motion: reduce` presenta una composición terminada y responde sin desplazamiento. Reacciona también si la preferencia cambia con la página abierta.

## Verificación

Prueba reposo, entrada y salida rápidas, foco visible, toque sin hover y varias pulsaciones seguidas. Comprueba contraste al inicio, mitad y final, estado final sin JavaScript de animación, movimiento reducido y pausa. Revisa en móvil si hay desbordamiento, saltos o trabajo de dibujo en reposo. Mide antes de afirmar que una animación es fluida.
