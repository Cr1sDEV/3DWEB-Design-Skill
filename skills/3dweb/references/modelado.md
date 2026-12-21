# Modelado para la distancia real de uso

## Define el objeto

Parte de fotos permitidas, planos, modelos del proyecto o una descripción. Distingue medidas reales y supuestos. Establece dimensiones relativas, apoyos, ejes de giro y detalle más cercano que verá el visitante. Guarda el original y trabaja en una variante editable.

- Para productos existentes, ajusta escala, pivote, materiales y encuadre del recurso disponible. Conserva nombres de nodos, variantes, animación y puntos de interacción que usa el sitio.
- Para formas paramétricas usa perfiles de revolución, barridos, extrusiones biseladas y piezas repetidas instanciadas. Usa Blender u otra herramienta disponible cuando la forma necesite escultura, topología o UV complejas. Entrega el generador o fuente editable junto al recurso web cuando se cree uno.
- Si piden un modelo explorable, entrega geometría real. Si falta una vista de referencia, construye el volumen con supuestos explícitos. Una imagen sirve para el estado de carga.

## Tres escalas de detalle

1. **Silueta.** Trabaja primero en gris y sin efectos. Comprueba frontal, perfil y tres cuartos al tamaño de móvil. Ajusta proporciones y espacios negativos hasta reconocer el objeto. Coloca el origen de cada pieza móvil en su eje físico.
2. **Construcción.** Separa uniones, espesores, encastres, costuras y radios de borde según la fabricación. Evita superficies coplanares y piezas flotantes. Revisa normales, sombreado, continuidad de curvas y cruces en todo el recorrido. Reserva polígonos para cambios visibles de contorno.
3. **Superficie.** Diferencia materiales por rugosidad, reflectancia y detalle a escala. Usa biseles para captar la luz y mapas de normales para relieves pequeños. Revisa UV, costuras y densidad. En un flujo PBR conserva color base y emisión en sRGB, y mapas de datos en espacio lineal.

**Ejemplo de construcción.** Para una cámara, crea el cuerpo redondeado desde su perfil. Define un grupo óptico con eje común, barriletes concéntricos y vidrio ligeramente hundido. Instancia estrías alrededor del aro solo si se distinguen al acercarse. Ancla el dial en su centro y conecta su giro al control HTML. Comprueba que carcasa, metal cepillado y vidrio se diferencien con la misma luz.

## Luz y encuadre

Usa una luz principal amplia para leer el volumen, relleno para conservar detalle y reflejos de entorno en metal. Añade luz de borde si la silueta se pierde. Alinea temperatura, fondo, dirección de luz y sombra de contacto con la composición. Revisa blancos quemados, negros cerrados y ruido en transparencias.

Para una cámara perspectiva centrada, encuadra la esfera envolvente de radio `r` con distancia mínima `r / sin(min(fovVertical, fovHorizontal) / 2)` en radianes. Añade aire, ajusta planos de recorte y vuelve a calcular con el tamaño del contenedor. Incluye toda la animación y reserva la zona del texto. Evita recentrar durante un gesto.

## Exportación

Exporta GLB/glTF con escala coherente, jerarquía útil y nombres estables. Abre el archivo exportado en el visor final. Ejecuta `python "<skill>/scripts/model_stats.py" modelo.glb` antes y después. Compara peso, mallas costosas, texturas y apariencia al máximo acercamiento. Los triángulos del archivo se cuentan por malla, no por instancia. El informe no mide memoria GPU, llamadas de dibujo ni FPS.
