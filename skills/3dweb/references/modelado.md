# De la referencia al objeto web

## Elegir la fuente

Define escala, plano más cercano, ángulos y detalle funcional. Para réplica prioriza CAD/modelo autorizado, medidas y fotos frontal, lateral, trasera y macro con focal comparable; declara cualquier aproximación.

- Mecánico/mobiliario: perfiles, revolución, barridos, instancias y biseles en unidades reales. En CAD controla teselación, elimina internos invisibles y conserva pivotes/nombres.
- Orgánico/artesanal: escultura, escaneo o multivista. Corrige reverso, simetría, huecos, escala, UV y texto deformado. No envíes material privado sin permiso.
- Si piden girar, desmontar o configurar, entrega geometría real y guarda fuente editable; primitivas sin uniones solo valen como borrador identificado.

## Pasadas de realismo

Para vidrio, metal cepillado o fibras usa `--focus materiales`.

1. **Forma.** Superpón siluetas en gris (frontal, perfil, 3/4 y trasera). Corrige perspectiva, proporciones y apoyo antes de detallar.
2. **Fabricación.** Modela radios, espesores, rebajes y juntas; prueba piezas móviles hasta topes. Elimina intersecciones, parpadeo coplanar, normales invertidas y facetas. En mallas procedurales articuladas aplica espesor antes de trasladar al pivote y respalda juntas móviles para evitar fugas de luz. Hornea microdetalle si procede.
3. **Superficie.** [PBR](https://www.khronos.org/gltf/pbr) a escala física sin sombras pintadas en albedo; separa metal expuesto, recubrimiento y plástico. En glTF: albedo/emisión en sRGB; normales/datos sin conversión. ORM: R=oclusión (enlazada también en su campo), G=rugosidad, B=metalicidad.
4. **Fotografía.** Prueba entorno neutro y uno acorde: luz principal amplia, relleno que preserve negros y borde que recorte silueta. Comprueba reflejos continuos, sombra de contacto y exposición sin doble conversión de salida. En [Poly Haven](https://polyhaven.com/license) registra URL, autor y licencia.

## Materiales difíciles

- **Metal cepillado:** orienta cepillado y rugosidad para reflejos largos; pintura cubriente actúa como recubrimiento.
- **Vidrio:** distingue transparencia de transmisión/refracción. Usa [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto y [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) solo para transmisión, barniz o anisotropía (con opacidad 1 en transmisión).
- **Tejido/madera/cuero:** alinea veta/trama al corte y varía rugosidad/normal sin ruido uniforme ni repetición evidente.
- **Ejemplo cámara:** barriletes concéntricos, lente retranqueada, estrías según zoom y dial anclado al eje conectado al control HTML.

## Aceptación visual

Compara original y web con cámara y luz idénticas, al zoom máximo y en móvil. Falla silueta en gris → geometría; falla solo iluminado → normales, mapas o exposición. Para GLB usa `--focus glb` y repite tras comprimir; revisa [integración](integracion.md) y declara defectos pendientes.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si está disponible (no certifica realismo).

- Inventario: `python "<skill>/scripts/model_stats.py" modelo.glb` antes/después (cuenta por malla; excluye externos, instancias, VRAM y FPS).
- Lámina opcional (Node + `three` + `playwright`): `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png` (+ `chrome`/`msedge`). Muestra +Z, +X, −Z, dos diagonales y gris neutro en PNG nuevo (sin Draco/KTX2).
