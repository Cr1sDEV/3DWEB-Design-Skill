// Studio 3D craft & self-audit kit. Prevents flat/primitive-box 3D across any model.

export function fitDistance(radius, aspect, fovDeg = 34, margin = 1.08) {
  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.25, aspect));
  return (radius / Math.sin(Math.min(fovV, fovH) / 2)) * margin;
}

export function bevelBox(THREE, w, h, d, radius = Math.min(w, h, d) * 0.08, segments = 3) {
  const r = Math.max(0.001, Math.min(radius, w * 0.45, h * 0.45, d * 0.45));
  const hw = w / 2 - r, hh = h / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.absarc(hw, -hh, r, -Math.PI / 2, 0);
  s.lineTo(hw + r, hh);
  s.absarc(hw, hh, r, 0, Math.PI / 2);
  s.lineTo(-hw, hh + r);
  s.absarc(-hw, hh, r, Math.PI / 2, Math.PI);
  s.lineTo(-hw - r, -hh);
  s.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * r),
    bevelEnabled: true,
    bevelSegments: segments,
    bevelSize: r,
    bevelThickness: r,
  });
  geo.center();
  return geo;
}

export function surfaceTextures(THREE, { kind = 'grain', size = 128, repeat = 6, seed = 4219 } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) % 256);
  for (let y = 0; y < size; y++) {
    const rowBias = kind === 'brushed' ? 116 + (rnd() % 28) : 0;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const v = kind === 'brushed' ? Math.max(0, Math.min(255, rowBias + (rnd() % 10) - 5)) : 112 + (rnd() % 32);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export function contactShadow(THREE, width = 3, depth = 3, y = -0.02, opacity = 0.85) {
  let map = null;
  if (typeof document !== 'undefined') {
    const s = 256, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.48);
      grad.addColorStop(0, 'rgba(18, 20, 24, 0.34)');
      grad.addColorStop(0.5, 'rgba(18, 20, 24, 0.14)');
      grad.addColorStop(1, 'rgba(18, 20, 24, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      map = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false });
  const geo = new THREE.PlaneGeometry(width, depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.userData.skipPick = true;
  mesh.userData.isContactShadow = true;
  return { mesh, mat, dispose() { geo.dispose(); mat.dispose(); map?.dispose?.(); } };
}

export function createStudio(THREE, canvas, {
  RoomEnvironment = null, exposure = 1.06, fov = 34,
  keyColor = 0xffffff, fillColor = 0xe4ecfa, rimColor = 0xffffff, onContextLost = null,
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1.5, 0.1, 60);
  let envTarget = null;
  if (RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
  }
  const key = new THREE.DirectionalLight(keyColor, 1.85); key.position.set(-4.5, 6.2, 3.8);
  const fill = new THREE.DirectionalLight(fillColor, 0.85); fill.position.set(4.8, 3.0, -3.5);
  const rim = new THREE.DirectionalLight(rimColor, 0.95); rim.position.set(0.4, 2.4, -5.5);
  scene.add(key, fill, rim);

  const onLost = (e) => { e.preventDefault(); onContextLost?.(); };
  canvas.addEventListener?.('webglcontextlost', onLost, { passive: false });

  function resize() {
    const w = Math.max(1, canvas.clientWidth || canvas.width || 1);
    const h = Math.max(1, canvas.clientHeight || canvas.height || 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  function dispose() {
    canvas.removeEventListener?.('webglcontextlost', onLost);
    envTarget?.dispose?.();
    renderer.dispose();
  }
  return { renderer, scene, camera, resize, dispose };
}

export function auditScene(root, { scene = null, minMaterials = 2 } = {}) {
  let meshes = 0, sculpted = 0, rawBoxes = 0, instanced = 0, metallic = 0, hasShadow = false, hasNaN = false;
  const matKeys = new Set(), partIds = new Set();

  const isSkipped = (n) => {
    for (let p = n; p; p = p.parent) if (p.userData?.skipPick) return true;
    return false;
  };
  root?.traverse?.((n) => {
    if (n.userData?.isContactShadow || (n.userData?.skipPick && n.geometry?.type === 'PlaneGeometry')) {
      hasShadow = true;
      return;
    }
    if (!n.isMesh || n.visible === false || isSkipped(n)) return;
    meshes++;
    if (n.isInstancedMesh) instanced++;
    const type = n.geometry?.type || '';
    if (type === 'BoxGeometry') rawBoxes++;
    else if (type && type !== 'SphereGeometry') sculpted++;
    if (n.userData?.partId) partIds.add(n.userData.partId);

    const pos = n.geometry?.attributes?.position?.array;
    if (pos) {
      for (let i = 0; i < pos.length; i++) if (Number.isNaN(pos[i])) { hasNaN = true; break; }
    }
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m) continue;
      if ((m.metalness ?? 0) > 0.3) metallic++;
      const col = typeof m.color?.getHex === 'function' ? m.color.getHex() : (m.color ?? 0);
      matKeys.add(`${(m.roughness ?? -1).toFixed(2)}/${(m.metalness ?? -1).toFixed(2)}/${col}`);
    }
  });

  const issues = [], hints = [];
  if (meshes === 0) issues.push('Escena sin mallas visibles');
  if (hasNaN) issues.push('Vértices con NaN en la geometría');
  if (metallic > 0 && scene && !scene.environment)
    issues.push('Materiales metálicos sin scene.environment (reflejos planos u oscuros)');
  if (meshes >= 3 && rawBoxes / meshes > 0.65 && sculpted === 0)
    issues.push('Geometría genérica: >65% son BoxGeometry sin bisel; usa bevelBox, Extrude/Lathe o BufferGeometry');
  if (meshes >= 3 && matKeys.size < minMaterials)
    issues.push('Aspecto plano: menos de 2 materiales diferenciados en color/rugosidad/metalicidad');
  if (!hasShadow) hints.push('Sin sombra de contacto (usa contactShadow para asentar el objeto)');
  if (meshes >= 4 && partIds.size === 0) hints.push('Sin userData.partId para inspección interactiva');

  return {
    ok: issues.length === 0,
    stats: { meshes, sculpted, rawBoxes, instanced, materials: matKeys.size, metallic, hasShadow, partIds: [...partIds] },
    issues,
    hints,
  };
}
