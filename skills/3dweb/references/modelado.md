# De la referencia al objeto web

## Elegir la fuente

Define escala, plano más cercano, ángulos disponibles y qué detalle demuestra la función. Para una réplica, prioriza CAD o modelo autorizado, dimensiones y fotos frontal, lateral, trasera y macro con focal comparable. Busca referencias públicas del modelo y versión correctos. Si faltan caras o medidas, identifica la aproximación y no prometas fidelidad industrial.

- Producto mecánico o mobiliario. Usa perfiles, revolución, barridos, piezas instanciadas y biseles en unidades reales. Para CAD, controla la teselación en curvas, elimina internos invisibles y conserva pivotes, variantes y nombres que usa el visor.
- Forma orgánica o artesanal. Usa escultura, escaneo o generación multivista disponible. Corrige reverso, simetría, huecos, topología, escala y UV antes de publicar. Revisa cualquier texto o logotipo deformado. Confirma permisos antes de enviar material privado a terceros.
- Si piden girar, desmontar o configurar, entrega geometría real. Conserva original y fuente editable. Una composición de primitivas sin uniones, un render plano o un objeto de catálogo diferente sirven solo como borrador identificado.

## Pasadas de realismo

Para vidrio, metal cepillado o fibras usa también el apartado de materiales difíciles (`--focus materiales` si partes de una malla existente).

1. **Forma.** Alinea cámara y referencia. Superpón siluetas en frontal, perfil y tres cuartos. Compara proporciones, huecos, ejes y apoyo en gris. Corrige perspectiva antes de deformar la malla. Revisa también desde atrás.
2. **Fabricación.** Modela radios, espesores, rebajes, juntas y apoyos que cambian contorno o reflejos. Prueba piezas móviles hasta sus topes. Elimina intersecciones, parpadeo coplanar, normales invertidas y facetas bajo luz rasante. Hornea el microdetalle de alta a baja resolución cuando proceda.
3. **Superficie.** Usa [PBR](https://www.khronos.org/gltf/pbr) a escala física. Separa metal expuesto, recubrimiento y plástico. Evita sombras pintadas en albedo. Comprueba costuras y densidad con cuadrícula. Con glTF, color base y emisión en sRGB, normales y datos sin conversión de color. En ORM, rojo oclusión, verde rugosidad y azul metalicidad. Enlaza la oclusión también en su campo.
4. **Fotografía.** Prueba un entorno neutro y otro acorde al producto. Una fuente amplia describe la forma, el relleno conserva negros y el borde separa fondo y objeto. Comprueba reflejos continuos al girar, sombra de contacto coherente y blancos con detalle. Fija exposición y evita aplicar dos veces la conversión de salida. Para recursos reutilizables revisa [Poly Haven](https://polyhaven.com/license) y registra URL, autor y licencia.

## Materiales difíciles

- Metal cepillado. Ajusta orientación del cepillado y rugosidad bajo reflejos largos. La pintura cubriente se comporta como recubrimiento, aunque debajo haya metal.
- Vidrio. Distingue transparencia de transmisión y refracción. Revisa espesor, caras, absorción, fondo y orden de capas. En Three.js parte de [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) con entorno y reserva [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) para transmisión, barniz o anisotropía visibles. Al usar transmisión física conserva opacidad 1.
- Tejido, madera y cuero. Alinea trama o veta con el corte de cada pieza. Varía rugosidad y normal a escala sin ruido uniforme. Revisa repetición y parpadeo a distancia.
- Ejemplo de cámara. Alinea barriletes concéntricos, retranquea el vidrio y define estrías según el zoom. Diferencia caucho, aluminio y lente con la misma luz. Ancla el dial al eje y vincula su giro con el control HTML.

## Aceptación visual

Compara original y versión web con cámara y luz idénticas, al zoom máximo y en móvil. Si falla la silueta en gris corrige geometría. Si solo falla iluminado, revisa normales, mapas y exposición. Para GLB/glTF usa `--focus glb` y repite tras comprimir. Revisa [la escena final](integracion.md), incluidas variantes y animaciones. Comunica defectos y vistas pendientes.

## Archivo GLB

Valida la exportación con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) local si está disponible. Una validación técnica no certifica realismo.

- Inventario sin dependencias. `python "<skill>/scripts/model_stats.py" modelo.glb` antes y después. Cuenta por malla, excluye recursos externos, instancias, memoria GPU y FPS.
- Inspección opcional. Desde un proyecto con Node, `three`, `playwright` y Chromium, ejecuta `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png`. Añade `chrome` o `msedge` para el navegador instalado. Abre la lámina. Muestra la escena inicial en +Z, +X, −Z, dos diagonales y gris opaco bajo luz neutra. Usa un PNG nuevo. Para GLB autocontenido, sin Draco ni KTX2 obligatorios. Si falta alguna dependencia, compara capturas del visor disponible.
