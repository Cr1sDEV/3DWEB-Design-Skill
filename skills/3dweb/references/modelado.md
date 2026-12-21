# De la referencia al objeto web

## Elegir la fuente

Define escala, plano más cercano, ángulos y detalle funcional. Para réplica prioriza CAD/modelo autorizado y fotos frontal, lateral, trasera y macro; declara aproximaciones.

- **Prohibido 3D genérico:** no entregues `BoxGeometry`/`SphereGeometry` crudos pegados sin bisel ni contraste. Reutiliza [studio-3d.mjs](../assets/studio-3d.mjs) (`createStudio`, `bevelBox`, `surfaceTextures`, `contactShadow`, `fitDistance`, `auditScene`), perfiles `ExtrudeGeometry`/`LatheGeometry` o mallas paramétricas cerradas.
- **Mínimo de detalle:** silueta reconocible (3/4, perfil y trasera), ≥3 materiales diferenciados en rugosidad/metalicidad, detalle repetido en `InstancedMesh` (estrías, teclas, tornillos) y sombra de contacto.
- Orgánico/artesanal: escultura, escaneo o multivista; corrige reverso, simetría, huecos, UV y texto. Si piden girar, desmontar o configurar, entrega geometría real editable.

## Pasadas de realismo

Para vidrio, metal cepillado o fibras usa `--focus materiales`.

1. **Forma.** Superpón siluetas en gris (frontal, perfil, 3/4 y trasera); verifica orientación frontal (no de espaldas) y proporciones antes de detallar.
2. **Fabricación.** Modela biseles, espesores, rebajes y juntas; prueba topes móviles. Elimina intersecciones, parpadeo coplanar y normales invertidas. En mallas procedurales articuladas aplica espesor antes de trasladar al pivote y respalda juntas móviles contra fugas de luz.
3. **Superficie.** [PBR](https://www.khronos.org/gltf/pbr) físico sin sombras pintadas en albedo; añade micro-grano/cepillado (`surfaceTextures`) para evitar plástico liso. glTF: albedo/emisión en sRGB; normales/datos lineales; ORM: R=oclusión (enlazada), G=rugosidad, B=metalicidad.
4. **Fotografía.** Entorno `RoomEnvironment` PBR obligatorio para metales + luz principal, relleno y borde (`createStudio`), sombra de contacto (`contactShadow`) y exposición sin doble conversión. En [Poly Haven](https://polyhaven.com/license) registra URL, autor y licencia.

## Materiales difíciles

- **Metal cepillado:** orienta cepillado (`surfaceTextures` `brushed`) y rugosidad para reflejos largos; pintura cubriente actúa como recubrimiento.
- **Vidrio:** [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto; [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) solo para transmisión (opacidad 1), barniz o anisotropía.
- **Tejido/madera/cuero:** alinea veta/trama al corte y varía rugosidad/normal sin ruido uniforme.
- **Ejemplo cámara:** barriletes concéntricos, lente retranqueada, estrías según zoom y dial conectado al control HTML.

## Aceptación visual

Tras crear **o modificar** la escena 3D ejecuta `auditScene(root, { scene })` y revisa capturas reales (3/4, despiece, zoom máximo, móvil) con `review_site.mjs --states --compare anterior/report.json` o visor local. Falla silueta en gris → geometría; falla iluminado → normales, entorno PBR o exposición. Si detectas aspecto genérico, juntas abiertas, canvas vacío o regresión tras un cambio, **corrige y vuelve a capturar antes de entregar**.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si existe (no certifica realismo).

- Inventario: `python "<skill>/scripts/model_stats.py" modelo.glb` antes/después (cuenta por malla; excluye externos, instancias, VRAM y FPS).
- Lámina opcional (Node + `three` + `playwright`): `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png` (+ `chrome`/`msedge`): +Z, +X, −Z, dos diagonales y arcilla neutra (sin Draco/KTX2).
