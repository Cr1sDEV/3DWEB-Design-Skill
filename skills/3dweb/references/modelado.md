# De la referencia al objeto web

## Elegir la fuente

Fija escala, plano más cercano, ángulos y detalle funcional. En réplicas prioriza CAD/modelo autorizado y vistas frontal, lateral, trasera y macro; declara aproximaciones.

- **Prohibido 3D genérico:** sin `BoxGeometry`/`SphereGeometry` crudos. Usa [studio-3d.mjs](../assets/studio-3d.mjs) (`bevelBox`, `latheProfile`, `extrudeProfile`, `tubeArc`, `instanceTransforms`, `pbrMaterial`, `surfaceTextures`, `contactShadow`, `createOrbitViewer`, `auditScene`) o [models-3d.mjs](../assets/models-3d.mjs) (`createArchetype`: `electronics|vessel|leather|keydeck`) como base real o plantilla esculpida.
- **Mínimo:** silueta reconocible (3/4, perfil, trasera), ≥3 materiales en rugosidad/metalicidad, repeticiones en `InstancedMesh` y sombra de contacto. En orgánico/artesanal usa escultura/escaneo con geometría editable.

## Pasadas de realismo

Para vidrio, metal o fibras usa `--focus materiales`.

1. **Forma:** valida siluetas en gris (frontal, perfil, 3/4, trasera), frente real y proporciones antes de detallar.
2. **Fabricación:** biseles, espesores, rebajes y juntas sin intersecciones ni z-fighting. En superficies curvas calcula asiento matemático (`sqrt(r² - z²)`) para evitar piezas flotantes; en bisagras traslada al pivote tras extruir espesor y respalda juntas contra fugas de luz.
3. **Superficie:** [PBR](https://www.khronos.org/gltf/pbr) sin sombras pintadas en albedo; usa `pbrMaterial` o `surfaceTextures` (`grain|brushed|weave`). glTF: albedo/emisión sRGB, normales lineales, ORM (R=AO, G=roughness, B=metalness).
4. **Fotografía:** `RoomEnvironment` PBR obligatorio para metales + `createStudio`/`createOrbitViewer`, `contactShadow` y exposición limpia. En [Poly Haven](https://polyhaven.com/license) registra URL, autor y licencia.

## Materiales difíciles

- **Presets calibrados:** `pbrMaterial(THREE, preset)` (`leather`, `brushedMetal`, `anodized`, `mattePlastic`, `ceramic`, `wood`, `fabric`, `glass`, `rubber`) enlaza `surfaceTextures` (`grain|brushed|weave`) sin aspecto plástico plano.
- **Metal cepillado:** `brushed` orientado para reflejos largos; pintura cubriente como recubrimiento.
- **Vidrio:** [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto; [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) solo para transmisión (opacidad 1), barniz o anisotropía.
- **Tejido/madera/cuero:** alinea veta/trama al corte y varía rugosidad/normal sin ruido uniforme.
- **Cámara ejemplo:** barriletes concéntricos, lente retranqueada, estrías en `InstancedMesh` y dial conectado a HTML.

## Aceptación visual

Tras crear o editar ejecuta `auditScene(root, { scene })` exigiendo `ok === true`, `rawBoxes === 0` y `sculptedRatio` alto; revisa capturas (3/4, despiece, zoom, móvil) con `review_site.mjs --states --compare anterior/report.json`. Falla en gris → geometría; falla iluminado → normales, entorno PBR o exposición. Ante aspecto genérico, juntas abiertas, canvas vacío o regresión, **corrige y vuelve a capturar antes de entregar**.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si existe.

- Inventario: `python "<skill>/scripts/model_stats.py" modelo.glb` antes/después (por malla; excluye externos, instancias, VRAM y FPS).
- Lámina opcional (`three` + `playwright`): `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png` (+ `chrome`/`msedge`): +Z, +X, −Z, 2 diagonales y arcilla neutra (sin Draco/KTX2).
