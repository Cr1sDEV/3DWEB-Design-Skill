# De la referencia al objeto web

## Elegir la fuente

Fija escala, plano más cercano, ángulos y detalle funcional. En réplicas prioriza CAD/modelo autorizado y fotos frontal, lateral, trasera y macro; declara aproximaciones.

- **Prohibido 3D genérico:** sin `BoxGeometry`/`SphereGeometry` crudos pegados. Usa [studio-3d.mjs](../assets/studio-3d.mjs) (`createStudio`, `bevelBox`, `surfaceTextures`, `contactShadow`, `fitDistance`, `auditScene`), `ExtrudeGeometry`/`LatheGeometry` o mallas paramétricas cerradas.
- **Mínimo de detalle:** silueta reconocible (3/4, perfil, trasera), ≥3 materiales en rugosidad/metalicidad, detalle repetido en `InstancedMesh` y sombra de contacto.
- Orgánico/artesanal: escultura, escaneo o multivista; corrige reverso, simetría, huecos, UV y texto. Si se gira o configura, entrega geometría real editable.

## Pasadas de realismo

Para vidrio, metal cepillado o fibras usa `--focus materiales`.

1. **Forma:** compara siluetas en gris (frontal, perfil, 3/4, trasera); confirma frente real y proporciones antes de detallar.
2. **Fabricación:** biseles, espesores, rebajes, juntas y topes móviles; sin intersecciones, z-fighting ni normales invertidas. En piezas articuladas aplica espesor antes del pivote y respalda juntas contra fugas de luz.
3. **Superficie:** [PBR](https://www.khronos.org/gltf/pbr) sin sombras pintadas en albedo; añade grano/cepillado (`surfaceTextures`). glTF: albedo/emisión sRGB, normales/datos lineales, ORM (R=AO, G=roughness, B=metalness).
4. **Fotografía:** `RoomEnvironment` PBR obligatorio para metales + luz clave/relleno/borde (`createStudio`), `contactShadow` y exposición limpia. En [Poly Haven](https://polyhaven.com/license) registra URL, autor y licencia.

## Materiales difíciles

- **Metal cepillado:** `surfaceTextures` `brushed` orientado para reflejos largos; pintura cubriente como recubrimiento.
- **Vidrio:** [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto; [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) solo para transmisión (opacidad 1), barniz o anisotropía.
- **Tejido/madera/cuero:** alinea veta/trama al corte y varía rugosidad/normal sin ruido uniforme.
- **Cámara ejemplo:** barriletes concéntricos, lente retranqueada, estrías según zoom y dial conectado a HTML.

## Aceptación visual

Tras crear o editar la escena ejecuta `auditScene(root, { scene })` y revisa capturas (3/4, despiece, zoom, móvil) con `review_site.mjs --states --compare anterior/report.json`. Falla en gris → geometría; falla iluminado → normales, entorno PBR o exposición. Ante aspecto genérico, juntas abiertas, canvas vacío o regresión, **corrige y vuelve a capturar antes de entregar**.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si existe.

- Inventario: `python "<skill>/scripts/model_stats.py" modelo.glb` antes/después (por malla; excluye externos, instancias, VRAM y FPS).
- Lámina opcional (`three` + `playwright`): `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png` (+ `chrome`/`msedge`): +Z, +X, −Z, 2 diagonales y arcilla neutra (sin Draco/KTX2).
