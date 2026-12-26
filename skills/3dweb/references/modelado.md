# De la referencia al objeto web

## Elegir la fuente

Fija escala métrica, plano cercano y vistas (frontal, perfil, 3/4, trasera); prioriza CAD en réplicas y escultura/escaneo en orgánico.

- **Sin 3D genérico:** nada de `BoxGeometry`/`SphereGeometry` crudos. Usa [studio-3d.mjs](../assets/studio-3d.mjs) (`roundedSlab`, `recessedFrame`, `bevelBox`, `latheProfile`, `extrudeProfile`, `tubeArc`, `instanceTransforms`) o [models-3d.mjs](../assets/models-3d.mjs) (`createArchetype`: `electronics|vessel|leather|keydeck`).
- **Macro/Meso/Micro:** Macro = silueta y espacio negativo (4 vistas); Meso = biseles, rebajes, juntas, puertos y patas; Micro = moleteado, remaches, costuras o LEDs en `InstancedMesh` (≥3 materiales).

## Pasadas de realismo

Para PBR avanzado, vidrio o fibras usa `--focus materiales`.

1. **Asiento:** valida siluetas en gris (4 vistas), centra XZ en `(0, 0)`, apoya la base en `y = 0` (`groundObject`) y coloca `contactShadow` en `y ≈ -0.001` (`skipPick: true`).
2. **Fabricación e inspección:** biseles, `recessedFrame` y juntas sin z-fighting; calcula asiento curvo (`sqrt(r² - z²)`), pivota bisagras en su eje real y etiqueta subconjuntos (`userData.partId`) para despieces `0→1` sin solapes ni fugas de luz.
3. **Superficie:** [PBR](https://www.khronos.org/gltf/pbr) sin sombras pintadas; `pbrMaterial`, `surfaceTextures` (`grain|brushed|weave|wood|leather|knurl|anodized`) y `canvasTexture` (diales/etiquetas). Albedo/emisión `SRGBColorSpace`; roughness/bump/normales lineales; ORM (R=AO, G=roughness, B=metalness).
4. **Fotografía:** IBL en metales (`RoomEnvironment` o softbox `createStudioEnvironment`) + estudio 3 puntos (key 3/4 cálida, fill fría, rim), `AgXToneMapping` (`exposure ~1.0–1.12`) y `createStudio`/`createOrbitViewer`. [Poly Haven](https://polyhaven.com/license): cita autor y licencia.

## Materiales difíciles

- **Presets calibrados:** `pbrMaterial(THREE, preset)` (`leather`, `brushedMetal`, `anodized`, `mattePlastic`, `ceramic`, `wood`, `fabric`, `glass`, `rubber`) enlaza `surfaceTextures` (`grain|brushed|weave|wood|leather|knurl|anodized`), añade `clearcoat` en `ceramic`/`wood` y `sheen` en `fabric`/`leather` (fallback `MeshStandardMaterial`).
- **Mapas PBR emparejados:** combina `roughnessMap` + `bumpMap` + albedo/emisión con `canvasTexture` para diales o etiquetas; mantén `SRGBColorSpace` en albedo/emisión y espacio lineal en roughness/bump/normales.
- **Calibración física:** dieléctricos `metalness: 0`, metales desnudos `0.85–1.0`, nunca plástico espejo (`roughness: 0`); reduce `envMapIntensity` en caucho, tela y cuero mate para que el IBL no los lave.
- **Metal y vidrio:** orienta `brushed`/`knurl` para reflejos largos; usa [Standard](https://threejs.org/docs/pages/MeshStandardMaterial.html) por defecto y [Physical](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) (`KHR_materials_clearcoat`, `KHR_materials_sheen`, `KHR_materials_transmission`, opacidad 1) solo cuando aporte lectura física. Alinea veta/trama en madera, tejido y cuero sin ruido uniforme.

## Aceptación visual

Ejecuta `auditScene(root, { scene })` (`ok === true`, `rawBoxes === 0`, `sculptedRatio` alto, cero `NaN` y poses `0→1` limpias), libera descartes con `disposeObject(root)` y revisa capturas (3/4, despiece, zoom, móvil) con `review_site.mjs --states --compare anterior/report.json`. Falla en gris → geometría; iluminado → normales, PBR o exposición. Ante junta abierta, flotación, canvas vacío o regresión, **corrige y recaptura**.

## Archivo GLB

Valida con [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) si existe y pasa siempre las compuertas cuantitativas:

- **Auditoría estática:** `python "<skill>/scripts/model_stats.py" modelo.glb --strict` (comprueba inventario, bounds, geometría, dimensiones/VRAM de texturas, riesgos PBR y advertencias).
- **Lámina y auditoría runtime (`three` + `playwright`):** `node "<skill>/scripts/review_glb.mjs" modelo.glb vistas.png --grid --json reporte.json` (+ `chrome`/`msedge`): +Z, +X, −Z, 2 diagonales y arcilla neutra con rejilla `y = 0`, cobertura de píxeles y métricas (sin Draco/KTX2).
- **Metas aprobar/fallar:** héroe móvil `≤50k–100k` triángulos, mínimas draw calls estáticas, texturas `≤1024–2048 px`, compresión `KHR_meshopt_compression` (o Draco) + `KHR_texture_basisu` (KTX2/WebP). Escala métrica real (`0.05–5 m`, nunca `1000×` cm/mm), base apoyada `minY ≈ 0`, centrado en XZ, normales y UVs válidos (cero `missing_normals`, `negative_scale_nodes`, `double_sided_blend` o `NaN`).
- **Revisión visual:** inspecciona la lámina y la vista arcilla buscando normales invertidas, faceteado, piezas flotantes o recorte en bordes antes de entregar.
