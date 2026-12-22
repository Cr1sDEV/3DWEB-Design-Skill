# De la referencia al objeto web

## Elegir la fuente

Fija escala, plano más cercano, ángulos y detalle funcional. En réplicas prioriza CAD/modelo autorizado y vistas frontal, lateral, trasera y macro; declara aproximaciones.

- **Prohibido 3D genérico:** sin `BoxGeometry`/`SphereGeometry` crudos. Usa [studio-3d.mjs](../assets/studio-3d.mjs) (`bevelBox`, `latheProfile`, `extrudeProfile`, `tubeArc`, `instanceTransforms`, `pbrMaterial`, `surfaceTextures`, `contactShadow`, `createOrbitViewer`, `auditScene`, `disposeObject`) o [models-3d.mjs](../assets/models-3d.mjs) (`createArchetype`: `electronics|vessel|leather|keydeck`) como base esculpida.
- **Mínimo:** silueta reconocible (3/4, perfil, trasera), ≥3 materiales en rugosidad/metalicidad, repeticiones en `InstancedMesh` y sombra de contacto. En orgánico/artesanal usa escultura/escaneo con geometría editable.

## Pasadas de realismo

Para vidrio, metal o fibras usa `--focus materiales`.

1. **Forma:** valida siluetas en gris (frontal, perfil, 3/4, trasera), frente real y proporciones antes de detallar.
2. **Fabricación:** biseles, espesores, rebajes y juntas sin intersecciones ni z-fighting. En superficies curvas calcula asiento matemático (`sqrt(r² - z²)`) para evitar piezas flotantes; en bisagras traslada al pivote tras extruir espesor y respalda juntas contra fugas de luz.
3. **Superficie:** [PBR](https://www.khronos.org/gltf/pbr) sin sombras pintadas en albedo; usa `pbrMaterial` o `surfaceTextures` (`grain|brushed|weave`). glTF: albedo/emisión sRGB, normales lineales, ORM (R=AO, G=roughness, B=metalness).
4. **Fotografía:** `RoomEnvironment` PBR obligatorio en metales + `createStudio`/`createOrbitViewer` (`toneMapping: 'agx'` usa `AgXToneMapping` con fallback ACES), `contactShadow` y exposición limpia. [Poly Haven](https://polyhaven.com/license): registra URL, autor y licencia.

## Materiales difíciles

- **Presets calibrados:** `pbrMaterial(THREE, preset)` (`leather`, `brushedMetal`, `anodized`, `mattePlastic`, `ceramic`, `wood`, `fabric`, `glass`, `rubber`) enlaza `surfaceTextures` (`grain|brushed|weave`), añade `clearcoat` en `ceramic`/`wood` y `sheen` en `fabric`/`leather` (fallback `MeshStandardMaterial`).
- **Metal cepillado:** `brushed` orientado para reflejos largos; pintura cubriente como recubrimiento.
- **Vidrio y glTF PBR:** [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto; [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) y extensiones Khronos (`KHR_materials_clearcoat`, `KHR_materials_sheen`, `KHR_materials_transmission`) solo para barniz, microfibra o transmisión óptica (opacidad 1).
- **Tejido/madera/cuero:** alinea veta/trama al corte y varía rugosidad/normal sin ruido uniforme.
- **Cámara ejemplo:** barriletes concéntricos, lente retranqueada, estrías en `InstancedMesh` y dial conectado a HTML.

## Aceptación visual

Ejecuta `auditScene(root, { scene })` (`ok === true`, `rawBoxes === 0`, `sculptedRatio` alto), libera descartes con `disposeObject(root)` (sin fugas VRAM) y revisa capturas (3/4, despiece, zoom, móvil) con `review_site.mjs --states --compare anterior/report.json`. Falla en gris → geometría; iluminado → normales, PBR o exposición. Ante fallo, junta abierta, canvas vacío o regresión, **corrige y recaptura**.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si existe.

- Compresión glTF: `KHR_meshopt_compression` (o Draco) en geometría y `KHR_texture_basisu` (KTX2) en texturas GPU; inventario: `python "<skill>/scripts/model_stats.py" modelo.glb` antes/después (por malla; excluye externos, instancias, VRAM y FPS).
- Lámina opcional (`three` + `playwright`): `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png` (+ `chrome`/`msedge`): +Z, +X, −Z, 2 diagonales y arcilla neutra (sin Draco/KTX2).
