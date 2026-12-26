// Sculpted PBR 3D archetype presets (zero raw BoxGeometry/SphereGeometry).
// Receives THREE at call time so it runs cleanly in browsers (importmap) and Node ESM.
import {
  bevelBox,
  roundedSlab,
  recessedFrame,
  latheProfile,
  tubeArc,
  instanceTransforms,
  surfaceTextures,
  canvasTexture,
  contactShadow,
  measureBounds,
} from './studio-3d.mjs';

const clamp = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

function hexToCss(hex, fallback = '#ffffff') {
  if (typeof hex !== 'number' || !Number.isFinite(hex)) return fallback;
  return `#${(Math.max(0, Math.round(hex)) & 0xffffff).toString(16).padStart(6, '0')}`;
}

function parseArchetypeOpts(opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const isLite = o.detail === 'lite';
  return {
    isLite,
    useShadow: o.shadow !== false,
    useTextures: o.textures !== false,
    labelText: typeof o.labelText === 'string' && o.labelText.trim() ? o.labelText.trim() : null,
    screenText: typeof o.screenText === 'string' && o.screenText.trim() ? o.screenText.trim() : null,
  };
}

function createResourceTracker() {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  const extra = new Set();
  let disposed = false;

  const trackGeo = (g) => { if (g) geos.add(g); return g; };
  const trackMat = (m) => { if (m) mats.add(m); return m; };
  const trackTex = (t) => { if (t) texs.add(t); return t; };
  const trackDispose = (fn) => { if (typeof fn === 'function') extra.add(fn); };

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const fn of extra) fn();
    for (const g of geos) g.dispose?.();
    for (const m of mats) m.dispose?.();
    for (const t of texs) t.dispose?.();
    extra.clear();
    geos.clear();
    mats.clear();
    texs.clear();
  }

  return { trackGeo, trackMat, trackTex, trackDispose, dispose };
}

function makeMat(THREE, tracker, {
  color = 0x808080, roughness = 0.5, metalness = 0.0,
  bumpMap = null, bumpScale = 0.004,
  map = null, roughnessMap = null, emissiveMap = null,
  emissive = 0x000000, emissiveIntensity = 0,
  clearcoat = 0, clearcoatRoughness = 0.1,
  sheen = 0, sheenRoughness = 0.65, sheenColor = null,
  envMapIntensity = null,
  transparent = false, opacity = 1,
} = {}) {
  const cfg = { color, roughness, metalness };
  if (bumpMap) { cfg.bumpMap = bumpMap; cfg.bumpScale = bumpScale; }
  if (map) cfg.map = map;
  if (roughnessMap) cfg.roughnessMap = roughnessMap;
  if (emissiveMap) cfg.emissiveMap = emissiveMap;
  if (emissive || emissiveIntensity) { cfg.emissive = emissive; cfg.emissiveIntensity = emissiveIntensity; }
  if (envMapIntensity !== null) cfg.envMapIntensity = envMapIntensity;
  if (transparent) { cfg.transparent = true; cfg.opacity = opacity; }
  const wantsPhysical = clearcoat > 0 || sheen > 0;
  const usePhysical = wantsPhysical && typeof THREE.MeshPhysicalMaterial === 'function';
  if (usePhysical) {
    if (clearcoat > 0) {
      cfg.clearcoat = clearcoat;
      cfg.clearcoatRoughness = clearcoatRoughness;
    }
    if (sheen > 0) {
      cfg.sheen = sheen;
      cfg.sheenRoughness = sheenRoughness;
      if (sheenColor != null) cfg.sheenColor = sheenColor;
    }
  }
  const Ctor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return tracker.trackMat(new Ctor(cfg));
}

function makeDynamicCanvasTex(THREE, tracker, width, height, drawFn, opts = {}) {
  let state = opts.initialState;
  const tex = tracker.trackTex(canvasTexture(THREE, width, height, (ctx, w, h) => {
    drawFn(ctx, w, h, state);
  }, opts));
  function redraw(nextState) {
    state = nextState;
    if (!tex) return;
    const canvas = tex.image || tex.canvas;
    const ctx = canvas?.getContext?.('2d');
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    try {
      drawFn(ctx, canvas.width || width, canvas.height || height, state);
      tex.needsUpdate = true;
    } catch {
      // Ignore partial canvas mocks on redraw
    }
  }
  return { tex, redraw };
}

function tagTree(node, partId) {
  if (!node || !partId) return node;
  node.userData.partId = partId;
  node.traverse?.((child) => {
    if (child.isMesh && !child.userData.skipPick && !child.userData.partId) {
      child.userData.partId = partId;
    }
  });
  return node;
}

function lathePoints(THREE, tracker, pts, segments = 32, phiLength = Math.PI * 2, phiStart = 0) {
  return tracker.trackGeo(
    latheProfile(THREE, pts.map(([r, y]) => [Math.max(0.0005, r), y]), { segments, phiStart, phiLength }),
  );
}

function makeInstanced(THREE, tracker, geo, mat, items, partId) {
  const mesh = instanceTransforms(
    THREE,
    geo,
    mat,
    items.map((it) => {
      const entry = {
        pos: [it.x ?? 0, it.y ?? 0, it.z ?? 0],
        rot: [it.rx ?? 0, it.ry ?? 0, it.rz ?? 0],
        scale: [it.sx ?? 1, it.sy ?? 1, it.sz ?? 1],
      };
      if (it.color != null) entry.color = it.color;
      return entry;
    }),
    { partId },
  );
  tracker.trackDispose(() => mesh.dispose?.());
  return mesh;
}

function computeProductRadius(THREE, group, fallback = 1.5) {
  const bounds = measureBounds(THREE, group, { includeShadow: false });
  if (bounds.valid && Number.isFinite(bounds.radius) && bounds.radius > 0.01) {
    return Number(bounds.radius.toFixed(4));
  }
  return fallback;
}

function resolvePalette(palettes, defaultId, finish) {
  if (typeof finish === 'string' && palettes[finish]) return { id: finish, palette: palettes[finish] };
  if (finish && typeof finish === 'object') {
    const baseId = typeof finish.base === 'string' && palettes[finish.base] ? finish.base : defaultId;
    return { id: baseId, palette: { ...palettes[baseId], ...finish } };
  }
  return { id: defaultId, palette: palettes[defaultId] };
}

function applyHex(mat, hex) {
  if (hex == null || !mat?.color) return;
  if (typeof mat.color.setHex === 'function') mat.color.setHex(hex);
  else if (typeof mat.color.set === 'function') mat.color.set(hex);
  else mat.color = hex;
}

function applyEmissive(mat, hex) {
  if (hex == null || !mat?.emissive) return;
  if (typeof mat.emissive.setHex === 'function') mat.emissive.setHex(hex);
  else if (typeof mat.emissive.set === 'function') mat.emissive.set(hex);
  else mat.emissive = hex;
}

// ---------------------------------------------------------------------------
// 1. ELECTRONICS — CNC Desktop Audio DAC / Studio Controller
// ---------------------------------------------------------------------------
const ELECTRONICS_FINISHES = Object.freeze({
  graphite: {
    chassis: 0x2b313a, faceplate: 0x1e232a, accent: 0xc9a35d,
    screen: 0x0b141f, led: 0xffa63d, rubber: 0x15171b, button: 0x39414d,
  },
  silver: {
    chassis: 0xd4dae2, faceplate: 0xbac2cd, accent: 0xd95f2b,
    screen: 0x0a1624, led: 0x56dcff, rubber: 0x262a31, button: 0x9aa3af,
  },
  olive: {
    chassis: 0x465243, faceplate: 0x262b26, accent: 0xb78855,
    screen: 0x0d1714, led: 0x6ef0a8, rubber: 0x161916, button: 0x384137,
  },
});

function drawOledReadout(ctx, w, h, { palette, label }) {
  const bg = hexToCss(palette.screen, '#0b141f');
  const led = hexToCss(palette.led, '#ffa63d');
  const accent = hexToCss(palette.accent, '#c9a35d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle calibration gridlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const y = Math.round((h * i) / 5);
    ctx.beginPath?.();
    ctx.moveTo?.(22, y);
    ctx.lineTo?.(w - 22, y);
    ctx.stroke?.();
  }

  // Top status bar
  ctx.fillStyle = led;
  ctx.fillRect(22, 22, 10, 10);
  if (typeof ctx.fillText === 'function') {
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(235, 242, 252, 0.78)';
    ctx.fillText(label || '96 kHz · 24-BIT · USB-C', 42, 33);

    ctx.font = '700 48px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f3f7fc';
    ctx.fillText('-12.4 dB', 24, 102);

    ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.fillText('MASTER DAC · BALANCED OUT', 26, 132);

    // Stereo meter scale markings along bottom well
    ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(220, 232, 246, 0.58)';
    const marks = ['-48', '-36', '-24', '-12', '-6', '0 dB'];
    marks.forEach((m, idx) => {
      ctx.fillText(m, 28 + idx * 82, h - 22);
    });
  }

  // Thin accent hairline frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect?.(10, 10, w - 20, h - 20);
}

export function craftElectronics(THREE, opts = {}) {
  const cfg = parseArchetypeOpts(opts);
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-electronics';
  const body = new THREE.Group();
  root.add(body);

  const brushedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 1019 }))
    : null;
  const anodizedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'anodized', size: 128, repeat: 8, seed: 2041 }))
    : null;
  const grainTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 8, seed: 2213 }))
    : null;

  const matChassis = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.chassis, roughness: 0.31, metalness: 0.84,
    bumpMap: brushedTex, bumpScale: 0.003, envMapIntensity: 1.12,
  });
  const matFaceplate = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.faceplate, roughness: 0.42, metalness: 0.64,
    bumpMap: anodizedTex, bumpScale: 0.0025, envMapIntensity: 1.0,
  });
  const matAccent = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.accent, roughness: 0.24, metalness: 0.92,
    bumpMap: brushedTex, bumpScale: 0.002, envMapIntensity: 1.18,
  });
  const matScreen = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.screen, roughness: 0.08, metalness: 0.12,
    emissive: 0x0c2136, emissiveIntensity: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.06,
  });
  const oledCanvas = cfg.useTextures
    ? makeDynamicCanvasTex(THREE, tracker, 512, 256, drawOledReadout, {
      srgb: true,
      initialState: { palette: ELECTRONICS_FINISHES.graphite, label: cfg.screenText },
    })
    : { tex: null, redraw() {} };
  const matOled = makeMat(THREE, tracker, {
    color: oledCanvas.tex ? 0xffffff : ELECTRONICS_FINISHES.graphite.screen,
    roughness: 0.10, metalness: 0.08,
    map: oledCanvas.tex,
    emissive: oledCanvas.tex ? 0xffffff : 0x102a42,
    emissiveMap: oledCanvas.tex,
    emissiveIntensity: oledCanvas.tex ? 0.65 : 0.45,
    clearcoat: 0.92, clearcoatRoughness: 0.05,
  });
  const matLed = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.led, roughness: 0.18, metalness: 0.05,
    emissive: ELECTRONICS_FINISHES.graphite.led, emissiveIntensity: 1.35,
  });
  const supportsInstanceColor = typeof THREE.Color === 'function';
  const matVu = makeMat(THREE, tracker, {
    color: supportsInstanceColor ? 0xffffff : ELECTRONICS_FINISHES.graphite.led,
    roughness: 0.22, metalness: 0.05,
    emissive: supportsInstanceColor ? 0x1d2622 : ELECTRONICS_FINISHES.graphite.led,
    emissiveIntensity: supportsInstanceColor ? 0.55 : 1.15,
  });
  const matRubber = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.rubber, roughness: 0.86, metalness: 0.02,
    bumpMap: grainTex, bumpScale: 0.004, envMapIntensity: 0.65,
  });
  const matButton = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.button, roughness: 0.52, metalness: 0.36,
    bumpMap: anodizedTex, bumpScale: 0.002,
  });

  // Isolation feet seated at y = 0..0.08: front pair anchored under hinge line, rear pair moves with chassis
  const footGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.115, 0.0], [0.125, 0.015], [0.118, 0.052], [0.104, 0.068], [0.108, 0.085], [0.001, 0.085],
  ], cfg.isLite ? 16 : 24);

  const feetGroup = new THREE.Group();
  const frontFeet = makeInstanced(THREE, tracker, footGeo, matRubber, [
    { x: -0.94, y: 0, z: 0.58 },
    { x: 0.94, y: 0, z: 0.58 },
  ], 'feet');
  feetGroup.add(frontFeet);
  tagTree(feetGroup, 'feet');
  body.add(feetGroup);

  // Tilt pivot anchored right above the front feet contact line (z = +0.58) so front edge never clips floor
  const tiltPivot = new THREE.Group();
  tiltPivot.position.set(0, 0.08, 0.58);
  body.add(tiltPivot);

  const deck = new THREE.Group();
  deck.position.set(0, 0, -0.58);
  tiltPivot.add(deck);

  // Rear feet attached to underside of deck (rest flush on y = 0 at tilt = 0, rise with chassis when tilted)
  const rearFeet = makeInstanced(THREE, tracker, footGeo, matRubber, [
    { x: -0.94, y: -0.08, z: -0.58 },
    { x: 0.94, y: -0.08, z: -0.58 },
  ], 'feet');
  deck.add(rearFeet);

  // Articulated CNC aluminum rear kickstand bail hinged under rear deck, touching y = 0 across all tilt poses
  const kickLen = 0.368;
  const kickRadius = 0.014;
  const kickHingeZ = -0.52;
  const kickHingeY = 0.02;
  const kickPivot = new THREE.Group();
  kickPivot.position.set(0, kickHingeY, kickHingeZ);
  const bailGeo = tracker.trackGeo(tubeArc(THREE, [
    [-0.72, 0, 0],
    [-0.72, -kickLen * 0.45, 0],
    [-0.72, -kickLen * 0.86, 0],
    [-0.68, -kickLen * 0.985, 0],
    [-0.56, -kickLen, 0],
    [-0.28, -kickLen, 0],
    [0.0, -kickLen, 0],
    [0.28, -kickLen, 0],
    [0.56, -kickLen, 0],
    [0.68, -kickLen * 0.985, 0],
    [0.72, -kickLen * 0.86, 0],
    [0.72, -kickLen * 0.45, 0],
    [0.72, 0, 0],
  ], { radius: kickRadius, tubular: cfg.isLite ? 24 : 36, radial: cfg.isLite ? 8 : 12 }));
  let bailBoxDown = kickLen + kickRadius;
  let bailBoxZ = kickRadius;
  if (typeof bailGeo.computeBoundingBox === 'function') {
    bailGeo.computeBoundingBox();
    const minBailY = bailGeo.boundingBox?.min?.y;
    const maxBailZ = bailGeo.boundingBox?.max?.z;
    if (Number.isFinite(minBailY) && minBailY < -0.1) {
      bailBoxDown = -minBailY;
    }
    if (Number.isFinite(maxBailZ) && maxBailZ > 0) {
      bailBoxZ = maxBailZ;
    }
  }
  kickPivot.add(new THREE.Mesh(bailGeo, matAccent));
  const lugGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.06, 12));
  for (const lx of [-0.72, 0.72]) {
    const lug = new THREE.Mesh(lugGeo, matChassis);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(lx, 0, 0);
    kickPivot.add(lug);
  }
  tagTree(kickPivot, 'feet');
  deck.add(kickPivot);

  // Main CNC chamfered chassis (XZ-rounded slab, exact 2.38 x 0.36 x 1.64) + reveal groove + faceplate + Torx screws
  const chassisGroup = new THREE.Group();
  const mainBodyGeo = tracker.trackGeo(roundedSlab(THREE, 2.38, 0.36, 1.64, {
    radius: 0.11, bevel: 0.042, bevelSegments: cfg.isLite ? 2 : 4, curveSegments: cfg.isLite ? 6 : 12,
  }));
  const mainBody = new THREE.Mesh(mainBodyGeo, matChassis);
  mainBody.position.y = 0.18;
  chassisGroup.add(mainBody);

  const revealGeo = tracker.trackGeo(recessedFrame(THREE, 2.26, 1.52, 2.21, 1.47, 0.014, {
    outerRadius: 0.095, innerRadius: 0.084, bevel: 0.002, bevelSegments: 1,
  }));
  const revealMesh = new THREE.Mesh(revealGeo, matRubber);
  revealMesh.position.y = 0.360;
  chassisGroup.add(revealMesh);

  const faceplateGeo = tracker.trackGeo(roundedSlab(THREE, 2.22, 0.038, 1.48, {
    radius: 0.085, bevel: 0.009, bevelSegments: cfg.isLite ? 2 : 3, curveSegments: cfg.isLite ? 6 : 10,
  }));
  const faceplate = new THREE.Mesh(faceplateGeo, matFaceplate);
  faceplate.position.y = 0.365;
  chassisGroup.add(faceplate);

  // 4 instanced Torx corner fasteners seated cleanly on faceplate corners
  const screwGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.026, 0.0], [0.028, 0.004], [0.020, 0.008], [0.010, 0.008], [0.008, 0.003], [0.001, 0.003],
  ], 12);
  const cornerScrews = makeInstanced(THREE, tracker, screwGeo, matAccent, [
    { x: -1.01, y: 0.383, z: -0.64 },
    { x: 1.01, y: 0.383, z: -0.64 },
    { x: -1.01, y: 0.383, z: 0.64 },
    { x: 1.01, y: 0.383, z: 0.64 },
  ], 'chassis');
  chassisGroup.add(cornerScrews);

  // Side cooling vent slots (InstancedMesh along left & right chassis flanks)
  const ventGeo = tracker.trackGeo(bevelBox(THREE, 0.016, 0.034, 0.125, 0.004, 1));
  const ventItems = [];
  const ventCount = cfg.isLite ? 4 : 6;
  for (let i = 0; i < ventCount; i++) {
    const vz = -0.44 + (i / Math.max(1, ventCount - 1)) * 0.72;
    ventItems.push({ x: -1.186, y: 0.19, z: vz });
    ventItems.push({ x: 1.186, y: 0.19, z: vz });
  }
  const vents = makeInstanced(THREE, tracker, ventGeo, matRubber, ventItems, 'chassis');
  chassisGroup.add(vents);

  tagTree(chassisGroup, 'chassis');
  deck.add(chassisGroup);

  // Recessed display + machined bezel frame + OLED readout + per-instance VU bars
  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.42, 0.386, -0.10);
  const bezelGeo = tracker.trackGeo(recessedFrame(THREE, 1.18, 0.72, 1.02, 0.56, 0.044, {
    outerRadius: 0.065, innerRadius: 0.032, bevel: 0.008, bevelSegments: 2,
  }));
  const bezelMesh = new THREE.Mesh(bezelGeo, matChassis);
  bezelMesh.position.y = 0.018;
  screenGroup.add(bezelMesh);

  const glassGeo = tracker.trackGeo(roundedSlab(THREE, 1.04, 0.026, 0.57, {
    radius: 0.032, bevel: 0.004, bevelSegments: 2,
  }));
  const glassMesh = new THREE.Mesh(glassGeo, matScreen);
  glassMesh.position.y = 0.009;
  screenGroup.add(glassMesh);

  const oledGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.98, 0.51));
  const oledMesh = new THREE.Mesh(oledGeo, matOled);
  oledMesh.rotation.x = -Math.PI / 2;
  oledMesh.position.y = 0.0235;
  screenGroup.add(oledMesh);

  // Recessed stereo VU meter bars (InstancedMesh with green/amber/red per-instance colors)
  const barGeo = tracker.trackGeo(bevelBox(THREE, 0.056, 0.012, 0.086, 0.003, 1));
  const barItems = [];
  for (let i = 0; i < 10; i++) {
    const hScale = 0.42 + 0.58 * Math.sin((i + 1) * 0.55) ** 2;
    const barColor = i < 6 ? 0x3de89a : i < 8 ? 0xffb43b : 0xff5252;
    barItems.push({ x: -0.36 + i * 0.08, y: 0.028, z: 0.145, sz: hScale, color: barColor });
  }
  const meterBars = makeInstanced(THREE, tracker, barGeo, matVu, barItems, 'screen');
  screenGroup.add(meterBars);
  tagTree(screenGroup, 'screen');
  deck.add(screenGroup);

  // Rotary knurled dial (LatheGeometry + InstancedMesh flutes + radial scale ticks)
  const dialAssembly = new THREE.Group();
  dialAssembly.position.set(0.64, 0.386, 0.04);

  const collarGeo = lathePoints(THREE, tracker, [
    [0.34, 0.0], [0.405, 0.0], [0.405, 0.024], [0.388, 0.042], [0.352, 0.042], [0.34, 0.012], [0.34, 0.0],
  ], cfg.isLite ? 24 : 40);
  const collarMesh = new THREE.Mesh(collarGeo, matAccent);
  dialAssembly.add(collarMesh);

  // Radial scale ticks around outer perimeter of dial collar (-135 deg .. +135 deg)
  const tickGeo = tracker.trackGeo(bevelBox(THREE, 0.012, 0.008, 0.042, 0.002, 1));
  const tickCount = cfg.isLite ? 11 : 21;
  const tickItems = [];
  for (let i = 0; i < tickCount; i++) {
    const frac = i / Math.max(1, tickCount - 1);
    const angle = (-0.75 + frac * 1.5) * Math.PI;
    const isMajor = i === 0 || i === tickCount - 1 || i === Math.floor(tickCount / 2);
    const rTick = isMajor ? 0.466 : 0.458;
    tickItems.push({
      x: Math.sin(angle) * rTick,
      y: 0.004,
      z: -Math.cos(angle) * rTick,
      ry: -angle,
      sz: isMajor ? 1.35 : 0.9,
      sx: isMajor ? 1.3 : 1,
    });
  }
  const dialTicks = makeInstanced(THREE, tracker, tickGeo, matAccent, tickItems, 'dial');
  dialAssembly.add(dialTicks);

  const dialRotor = new THREE.Group();
  dialAssembly.add(dialRotor);

  const knobGeo = lathePoints(THREE, tracker, [
    [0.001, 0.008], [0.31, 0.008], [0.33, 0.03], [0.318, 0.055],
    [0.335, 0.075], [0.335, 0.215], [0.312, 0.242], [0.245, 0.246],
    [0.145, 0.232], [0.001, 0.228],
  ], cfg.isLite ? 28 : 44);
  const knobMesh = new THREE.Mesh(knobGeo, matChassis);
  dialRotor.add(knobMesh);

  // Knurling flutes seated mathematically around outer drum radius r = 0.335
  const fluteGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.135, 6));
  const fluteCount = cfg.isLite ? 20 : 36;
  const fluteItems = [];
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    fluteItems.push({ x: Math.cos(a) * 0.335, y: 0.145, z: Math.sin(a) * 0.335, ry: -a });
  }
  const flutes = makeInstanced(THREE, tracker, fluteGeo, matAccent, fluteItems, 'dial');
  dialRotor.add(flutes);

  const indexGeo = tracker.trackGeo(bevelBox(THREE, 0.034, 0.026, 0.11, 0.005, 2));
  const indexMark = new THREE.Mesh(indexGeo, matAccent);
  indexMark.position.set(0, 0.244, -0.215);
  dialRotor.add(indexMark);

  tagTree(dialAssembly, 'dial');
  deck.add(dialAssembly);

  // Tactile transport buttons + beveled rounded-rect machined collars (zero torus collision) + status LED
  const controlsGroup = new THREE.Group();
  const btnGeo = tracker.trackGeo(roundedSlab(THREE, 0.284, 0.082, 0.140, {
    radius: 0.028, bevel: 0.016, bevelSegments: 3,
  }));
  const btnCollarGeo = tracker.trackGeo(recessedFrame(THREE, 0.338, 0.194, 0.296, 0.152, 0.020, {
    outerRadius: 0.038, innerRadius: 0.028, bevel: 0.004, bevelSegments: 2,
  }));
  for (let i = 0; i < 3; i++) {
    const bx = -0.78 + i * 0.35;
    const btn = new THREE.Mesh(btnGeo, matButton);
    btn.position.set(bx, 0.402, 0.46);
    controlsGroup.add(btn);
    const well = new THREE.Mesh(btnCollarGeo, matAccent);
    well.position.set(bx, 0.391, 0.46);
    controlsGroup.add(well);
  }

  // LED bezel + dome cap (fixed bottom-to-top outward Lathe winding)
  const ledRingGeo = tracker.trackGeo(new THREE.TorusGeometry(0.036, 0.01, 10, 20));
  const ledRing = new THREE.Mesh(ledRingGeo, matAccent);
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.set(0.19, 0.391, -0.42);
  controlsGroup.add(ledRing);

  const ledDomeGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.031, 0.0], [0.027, 0.012], [0.016, 0.020], [0.001, 0.022],
  ], 18);
  const ledDome = new THREE.Mesh(ledDomeGeo, matLed);
  ledDome.position.set(0.19, 0.390, -0.42);
  controlsGroup.add(ledDome);
  tagTree(controlsGroup, 'controls');
  deck.add(controlsGroup);

  // Rear I/O panel: 6.35mm TRS jacks + hex lock nuts + USB-C + optical TOSLINK port
  const ioGroup = new THREE.Group();
  const jackCollarGeo = lathePoints(THREE, tracker, [
    [0.048, 0.0], [0.072, 0.0], [0.072, 0.028], [0.060, 0.036], [0.048, 0.036], [0.048, 0.0],
  ], 24);
  const jackCoreGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.032, 20));
  const hexNutGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.018, 6));
  const nutItems = [];
  for (const jx of [-0.66, -0.36, 0.50]) {
    const jCollar = new THREE.Mesh(jackCollarGeo, matAccent);
    jCollar.rotation.x = -Math.PI / 2;
    jCollar.position.set(jx, 0.19, -0.818);
    ioGroup.add(jCollar);
    const jCore = new THREE.Mesh(jackCoreGeo, matRubber);
    jCore.rotation.x = -Math.PI / 2;
    jCore.position.set(jx, 0.19, -0.824);
    ioGroup.add(jCore);
    nutItems.push({ x: jx, y: 0.19, z: -0.822, rx: -Math.PI / 2 });
  }
  const hexNuts = makeInstanced(THREE, tracker, hexNutGeo, matChassis, nutItems, 'io');
  ioGroup.add(hexNuts);

  // Rear USB-C port
  const rearUsbGeo = tracker.trackGeo(recessedFrame(THREE, 0.154, 0.062, 0.104, 0.030, 0.022, {
    outerRadius: 0.024, innerRadius: 0.013, bevel: 0.004, horizontal: false,
  }));
  const rearUsb = new THREE.Mesh(rearUsbGeo, matAccent);
  rearUsb.position.set(0.08, 0.19, -0.822);
  ioGroup.add(rearUsb);
  const rearUsbCavity = new THREE.Mesh(tracker.trackGeo(bevelBox(THREE, 0.104, 0.032, 0.014, 0.003, 1)), matRubber);
  rearUsbCavity.position.set(0.08, 0.19, -0.818);
  ioGroup.add(rearUsbCavity);
  const rearUsbTongue = new THREE.Mesh(tracker.trackGeo(bevelBox(THREE, 0.066, 0.008, 0.016, 0.002, 1)), matFaceplate);
  rearUsbTongue.position.set(0.08, 0.19, -0.824);
  ioGroup.add(rearUsbTongue);

  // Rear optical TOSLINK shutter port
  const optFrameGeo = tracker.trackGeo(recessedFrame(THREE, 0.118, 0.118, 0.072, 0.072, 0.020, {
    outerRadius: 0.016, innerRadius: 0.008, bevel: 0.003, horizontal: false,
  }));
  const optFrame = new THREE.Mesh(optFrameGeo, matFaceplate);
  optFrame.position.set(0.84, 0.19, -0.820);
  ioGroup.add(optFrame);
  const optCore = new THREE.Mesh(tracker.trackGeo(bevelBox(THREE, 0.072, 0.072, 0.012, 0.003, 1)), matRubber);
  optCore.position.set(0.84, 0.19, -0.816);
  ioGroup.add(optCore);

  tagTree(ioGroup, 'io');
  deck.add(ioGroup);

  // Contact shadow seated below y = 0 so it never clips feet/kickstand
  if (cfg.useShadow) {
    const shadow = contactShadow(THREE, 3.5, 2.6, -0.001, 0.85, { shape: 'roundedRect', radius: 0.18 });
    tracker.trackDispose(() => shadow.dispose());
    root.add(shadow.mesh);
  }

  const poseState = { dial: 0.25, tilt: 0.25 };
  let activeFinish = 'graphite';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(ELECTRONICS_FINISHES, 'graphite', finish);
    activeFinish = id;
    applyHex(matChassis, palette.chassis);
    applyHex(matFaceplate, palette.faceplate);
    applyHex(matAccent, palette.accent);
    applyHex(matScreen, palette.screen);
    if (!oledCanvas.tex) applyHex(matOled, palette.screen);
    applyHex(matLed, palette.led);
    applyEmissive(matLed, palette.led);
    if (!supportsInstanceColor) {
      applyHex(matVu, palette.led);
      applyEmissive(matVu, palette.led);
    }
    applyHex(matRubber, palette.rubber);
    applyHex(matButton, palette.button);
    oledCanvas.redraw({ palette, label: cfg.screenText });
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object') {
      if (pose.dial !== undefined) poseState.dial = clamp(pose.dial, 0, 1);
      if (pose.tilt !== undefined) poseState.tilt = clamp(pose.tilt, 0, 1);
    }
    dialRotor.rotation.y = (0.75 - poseState.dial * 1.5) * Math.PI;
    const alpha = poseState.tilt * 0.24;
    tiltPivot.rotation.x = alpha;
    // Exact kickstand kinematics: keep bail flush at y = 0.000 with zero floor/shadow piercing across tilt 0..1
    const zRel = kickHingeZ - 0.58; // -1.10 behind pivot
    const hingeWorldY = 0.08 + kickHingeY * Math.cos(alpha) - zRel * Math.sin(alpha);
    const bailR = Math.hypot(bailBoxDown, bailBoxZ);
    const bailPhi = Math.atan2(bailBoxZ, bailBoxDown);
    const beta = bailPhi + Math.acos(clamp(hingeWorldY / bailR, -1, 1));
    kickPivot.rotation.x = -beta - alpha;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, body, 1.52);
  const parts = {
    chassis: chassisGroup,
    screen: screenGroup,
    dial: dialAssembly,
    controls: controlsGroup,
    io: ioGroup,
    feet: feetGroup,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(ELECTRONICS_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 2. VESSEL — Artisan Fluted Bottle / Apothecary Lamp Vessel
// ---------------------------------------------------------------------------
const VESSEL_FINISHES = Object.freeze({
  amber: {
    body: 0x6f3619, collar: 0xc9a35d, cap: 0x4b301f, label: 0xe9e0d0, trim: 0xb78e46,
  },
  celadon: {
    body: 0x6d8377, collar: 0xcbd1d7, cap: 0x1f2226, label: 0xe2dcd0, trim: 0x9aa3ad,
  },
  obsidian: {
    body: 0x1e2128, collar: 0xc47d5a, cap: 0xc6b9a5, label: 0x2f343c, trim: 0xa96545,
  },
});

function drawApothecaryLabel(ctx, w, h, { palette, label }) {
  const paper = hexToCss(palette.label, '#e9e0d0');
  const trim = hexToCss(palette.trim, '#b78e46');
  const isDarkLabel = palette.label < 0x555555;
  const ink = isDarkLabel ? '#eae4d8' : '#231e19';
  const muted = isDarkLabel ? 'rgba(234, 228, 216, 0.68)' : 'rgba(35, 30, 25, 0.62)';

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);

  // Subtle cotton paper tooth striations
  ctx.fillStyle = isDarkLabel ? 'rgba(255,255,255,0.035)' : 'rgba(70,50,30,0.035)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  // Double-rule apothecary border centered on u = 0.5 (+Z front)
  const padX = Math.round(w * 0.22);
  const padY = 22;
  const bw = w - padX * 2;
  const bh = h - padY * 2;
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  ctx.strokeRect?.(padX, padY, bw, bh);
  ctx.lineWidth = 1;
  ctx.strokeRect?.(padX + 8, padY + 8, bw - 16, bh - 16);

  if (typeof ctx.fillText === 'function') {
    const cx = Math.round(w / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = muted;
    ctx.font = '600 13px Georgia, serif';
    ctx.fillText('ATELIER · NO. 04', cx, padY + 38);

    ctx.fillStyle = ink;
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(label || 'APOTHECARY', cx, Math.round(h * 0.54));

    ctx.fillStyle = trim;
    ctx.fillRect(cx - 56, Math.round(h * 0.62), 112, 2);

    ctx.fillStyle = muted;
    ctx.font = '500 12px ui-monospace, monospace';
    ctx.fillText('BATCH 24 · 250 ML · HAND TURNED', cx, h - padY - 26);
    ctx.textAlign = 'left';
  }
}

export function craftVessel(THREE, opts = {}) {
  const cfg = parseArchetypeOpts(opts);
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-vessel';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const brushedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 3079 }))
    : null;
  const grainTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 8, seed: 4127 }))
    : null;
  const woodTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'wood', size: 128, repeat: 3, seed: 3581 }))
    : null;
  const knurlTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'knurl', size: 128, repeat: 6, seed: 3917 }))
    : null;

  const matBody = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.body, roughness: 0.14, metalness: 0.04,
    clearcoat: 0.90, clearcoatRoughness: 0.09, envMapIntensity: 1.22,
  });
  const matCollar = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.collar, roughness: 0.25, metalness: 0.90,
    bumpMap: brushedTex, bumpScale: 0.0025, envMapIntensity: 1.18,
  });
  const matKnurl = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.collar, roughness: 0.30, metalness: 0.88,
    bumpMap: knurlTex, bumpScale: 0.008, envMapIntensity: 1.15,
  });
  const matCap = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.cap, roughness: 0.52, metalness: 0.03,
    bumpMap: woodTex, bumpScale: 0.008, clearcoat: 0.26, clearcoatRoughness: 0.34,
    envMapIntensity: 0.88,
  });
  const labelCanvas = cfg.useTextures
    ? makeDynamicCanvasTex(THREE, tracker, 512, 256, drawApothecaryLabel, {
      srgb: true,
      initialState: { palette: VESSEL_FINISHES.amber, label: cfg.labelText },
    })
    : { tex: null, redraw() {} };
  const matLabel = makeMat(THREE, tracker, {
    color: labelCanvas.tex ? 0xffffff : VESSEL_FINISHES.amber.label,
    roughness: 0.86, metalness: 0.01,
    map: labelCanvas.tex,
    bumpMap: grainTex, bumpScale: 0.0035, envMapIntensity: 0.72,
  });
  const matTrim = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.trim, roughness: 0.28, metalness: 0.86,
    bumpMap: brushedTex, bumpScale: 0.002, envMapIntensity: 1.15,
  });
  const matCork = makeMat(THREE, tracker, {
    color: 0xa47c51, roughness: 0.90, metalness: 0.0,
    bumpMap: grainTex, bumpScale: 0.006, envMapIntensity: 0.65,
  });

  // Profiled LatheGeometry vessel silhouette (y = 0 .. 1.72) with straight fluted belly y = 0.30..1.04 and closed inner throat/meniscus
  const radialSegs = cfg.isLite ? 32 : 48;
  const vesselGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.35, 0.0], [0.38, 0.024], [0.46, 0.068],
    [0.545, 0.18], [0.575, 0.30], [0.575, 1.04], [0.54, 1.24],
    [0.44, 1.38], [0.31, 1.48], [0.225, 1.56], [0.215, 1.72],
    [0.174, 1.72], [0.164, 1.70], [0.160, 1.48], [0.145, 1.44], [0.001, 1.44],
  ], radialSegs);
  const vesselMesh = new THREE.Mesh(vesselGeo, matBody);
  tagTree(vesselMesh, 'body');
  bodyGroup.add(vesselMesh);

  // Sculpted vertical flutes seated flush along straight cylindrical belly (y = 0.32..0.65, zero air gap)
  const fluteGeo = lathePoints(THREE, tracker, [
    [0.001, -0.165], [0.017, -0.140], [0.023, -0.095], [0.023, 0.095], [0.017, 0.140], [0.001, 0.165],
  ], 10);
  const fluteCount = cfg.isLite ? 16 : 24;
  const fluteItems = [];
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    fluteItems.push({ x: Math.cos(a) * 0.568, y: 0.485, z: Math.sin(a) * 0.568, ry: -a });
  }
  const flutes = makeInstanced(THREE, tracker, fluteGeo, matBody, fluteItems, 'flutes');
  bodyGroup.add(flutes);

  // Wrap-around embossed cotton-paper label band (seam hidden at -Z via phiStart=PI) + brass trim rings + curved arc seal plaque
  const labelGroup = new THREE.Group();
  const labelBandGeo = lathePoints(THREE, tracker, [
    [0.573, 0.68], [0.586, 0.688], [0.586, 1.012], [0.573, 1.02],
  ], radialSegs, Math.PI * 2, Math.PI);
  const labelBand = new THREE.Mesh(labelBandGeo, matLabel);
  labelGroup.add(labelBand);

  const trimRingGeo = tracker.trackGeo(new THREE.TorusGeometry(0.584, 0.011, 10, radialSegs));
  for (const ry of [0.685, 1.015]) {
    const ring = new THREE.Mesh(trimRingGeo, matTrim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    labelGroup.add(ring);
  }

  // Curved arc brass shoulder cartouche hugging vessel shoulder curve above the cotton-paper label (zero label occlusion)
  const plaqueGeo = lathePoints(THREE, tracker, [
    [0.564, 1.080], [0.578, 1.086], [0.580, 1.095],
    [0.560, 1.190], [0.558, 1.198], [0.543, 1.204], [0.564, 1.080],
  ], 16, 0.38, -0.19);
  const plaque = new THREE.Mesh(plaqueGeo, matTrim);
  labelGroup.add(plaque);

  // Embossed center wax/brass medallion button seated tangent to shoulder slope (bottom-to-top outward Lathe)
  const sealGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.040, 0.0], [0.042, 0.006], [0.032, 0.013], [0.001, 0.015],
  ], 18);
  const seal = new THREE.Mesh(sealGeo, matCollar);
  seal.rotation.x = Math.PI / 2 - 0.173;
  seal.position.set(0, 1.142, 0.568);
  labelGroup.add(seal);

  tagTree(labelGroup, 'label');
  bodyGroup.add(labelGroup);

  // Brushed + knurled metal neck collar + InstancedMesh perimeter micro-rivets (fixed winding & outward Euler sign)
  const collarGroup = new THREE.Group();
  const collarGeo = lathePoints(THREE, tracker, [
    [0.295, 1.47], [0.315, 1.485], [0.275, 1.545], [0.258, 1.58],
    [0.258, 1.73], [0.242, 1.755], [0.205, 1.755], [0.195, 1.72], [0.195, 1.55],
  ], cfg.isLite ? 24 : 40);
  const collarMesh = new THREE.Mesh(collarGeo, matCollar);
  collarGroup.add(collarMesh);

  // Knurled grip band wrapped around collar waist
  const knurlBandGeo = lathePoints(THREE, tracker, [
    [0.256, 1.585], [0.264, 1.592], [0.264, 1.675], [0.256, 1.682],
  ], cfg.isLite ? 24 : 40);
  const knurlBand = new THREE.Mesh(knurlBandGeo, matKnurl);
  collarGroup.add(knurlBand);

  // Fixed bottom-to-top outward Lathe winding
  const rivetGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.016, 0.0], [0.012, 0.011], [0.001, 0.014],
  ], 10);
  const rivetItems = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    // Fixed Euler sign: rz = a - PI/2 maps +Y to (+cos a, 0, +sin a) radially outward
    rivetItems.push({
      x: Math.cos(a) * 0.256, y: 1.708, z: Math.sin(a) * 0.256,
      rx: Math.PI / 2, rz: a - Math.PI / 2,
    });
  }
  const collarRivets = makeInstanced(THREE, tracker, rivetGeo, matTrim, rivetItems, 'collar');
  collarGroup.add(collarRivets);
  tagTree(collarGroup, 'collar');
  bodyGroup.add(collarGroup);

  // Turned hardwood stopper/cap + brass crown disc + crown rim torus (articulated via setPose({ capLift }))
  const capGroup = new THREE.Group();
  const corkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.155, 0.142, 0.24, 24));
  const corkMesh = new THREE.Mesh(corkGeo, matCork);
  corkMesh.position.y = 1.63;
  capGroup.add(corkMesh);

  const capGeo = lathePoints(THREE, tracker, [
    [0.001, 1.75], [0.24, 1.75], [0.255, 1.785], [0.23, 1.84],
    [0.275, 1.96], [0.325, 2.12], [0.305, 2.24], [0.22, 2.31], [0.001, 2.32],
  ], cfg.isLite ? 24 : 40);
  const capMesh = new THREE.Mesh(capGeo, matCap);
  capGroup.add(capMesh);

  const crownDiscGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.15, 0.16, 0.022, 32));
  const crownDisc = new THREE.Mesh(crownDiscGeo, matCollar);
  crownDisc.position.y = 2.318;
  capGroup.add(crownDisc);

  const crownRimGeo = tracker.trackGeo(new THREE.TorusGeometry(0.158, 0.010, 10, 32));
  const crownRim = new THREE.Mesh(crownRimGeo, matTrim);
  crownRim.rotation.x = Math.PI / 2;
  crownRim.position.y = 2.320;
  capGroup.add(crownRim);

  tagTree(capGroup, 'cap');
  bodyGroup.add(capGroup);

  // Contact shadow below y = 0
  if (cfg.useShadow) {
    const shadow = contactShadow(THREE, 2.1, 2.1, -0.001, 0.82, { shape: 'radial' });
    tracker.trackDispose(() => shadow.dispose());
    root.add(shadow.mesh);
  }

  const poseState = { capLift: 0 };
  let activeFinish = 'amber';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(VESSEL_FINISHES, 'amber', finish);
    activeFinish = id;
    applyHex(matBody, palette.body);
    applyHex(matCollar, palette.collar);
    applyHex(matKnurl, palette.collar);
    applyHex(matCap, palette.cap);
    if (!labelCanvas.tex) applyHex(matLabel, palette.label);
    applyHex(matTrim, palette.trim);
    labelCanvas.redraw({ palette, label: cfg.labelText });
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object' && pose.capLift !== undefined) {
      poseState.capLift = clamp(pose.capLift, 0, 1);
    }
    capGroup.position.y = poseState.capLift * 0.42;
    capGroup.rotation.y = poseState.capLift * 0.48;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.38);
  const parts = {
    body: vesselMesh,
    flutes,
    label: labelGroup,
    collar: collarGroup,
    cap: capGroup,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(VESSEL_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 3. LEATHER BAG — Vegetable-Tanned Heritage Briefcase / Satchel
// ---------------------------------------------------------------------------
const LEATHER_FINISHES = Object.freeze({
  cognac: {
    leather: 0x7a4222, trim: 0x572c14, hardware: 0xc9a152, stitch: 0xe6d8be,
  },
  espresso: {
    leather: 0x302019, trim: 0x4c1e1c, hardware: 0xa17c4a, stitch: 0xc9a87b,
  },
  olive: {
    leather: 0x454e39, trim: 0x6c3f24, hardware: 0x626973, stitch: 0xd9d2c1,
  },
});

function drawLeatherPatch(ctx, w, h, { palette, label }) {
  const base = hexToCss(palette.trim, '#572c14');
  const stitch = hexToCss(palette.stitch, '#e6d8be');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Subtle debossed vignette
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = base;
  ctx.fillRect(13, 13, w - 26, h - 26);

  // Perimeter stitched rule
  ctx.strokeStyle = stitch;
  ctx.lineWidth = 2;
  ctx.setLineDash?.([8, 6]);
  ctx.strokeRect?.(8, 8, w - 16, h - 16);
  ctx.setLineDash?.([]);

  if (typeof ctx.fillText === 'function') {
    const cx = Math.round(w / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText(label || 'ATELIER CUERO', cx, Math.round(h * 0.54) + 1);
    ctx.fillStyle = 'rgba(240, 224, 198, 0.72)';
    ctx.fillText(label || 'ATELIER CUERO', cx, Math.round(h * 0.54));

    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(230, 216, 190, 0.62)';
    ctx.fillText('VEG-TANNED · HAND STITCHED', cx, Math.round(h * 0.78));
    ctx.textAlign = 'left';
  }
}

export function craftLeatherBag(THREE, opts = {}) {
  const cfg = parseArchetypeOpts(opts);
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-leather';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const leatherTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'leather', size: 128, repeat: 6, seed: 5231 }))
    : null;
  const brushedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 6143 }))
    : null;

  const matLeather = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.leather, roughness: 0.62, metalness: 0.03,
    bumpMap: leatherTex, bumpScale: 0.008,
    sheen: 0.30, sheenRoughness: 0.62, sheenColor: 0x8f674c, envMapIntensity: 0.90,
  });
  const matTrim = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.trim, roughness: 0.54, metalness: 0.05,
    bumpMap: leatherTex, bumpScale: 0.006,
    sheen: 0.24, sheenRoughness: 0.58, sheenColor: 0x7b563e, envMapIntensity: 0.92,
  });
  const matHardware = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.hardware, roughness: 0.24, metalness: 0.91,
    bumpMap: brushedTex, bumpScale: 0.002, envMapIntensity: 1.18,
  });
  const matStitch = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.stitch, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.65,
  });
  const matHole = makeMat(THREE, tracker, {
    color: 0x16110e, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.4,
  });

  const patchCanvas = cfg.useTextures
    ? makeDynamicCanvasTex(THREE, tracker, 256, 128, drawLeatherPatch, {
      srgb: true,
      initialState: { palette: LEATHER_FINISHES.cognac, label: cfg.labelText },
    })
    : { tex: null, redraw() {} };
  const matPatchDecal = patchCanvas.tex
    ? makeMat(THREE, tracker, {
      color: 0xffffff, roughness: 0.58, metalness: 0.04,
      map: patchCanvas.tex, bumpMap: leatherTex, bumpScale: 0.004,
    })
    : null;

  // Main satchel body + front bellows pocket resting flush on y = 0.022 brass base studs
  const bagBodyGroup = new THREE.Group();
  const mainGeo = tracker.trackGeo(bevelBox(THREE, 2.24, 1.44, 0.62, 0.088, cfg.isLite ? 2 : 4));
  const mainMesh = new THREE.Mesh(mainGeo, matLeather);
  mainMesh.position.set(0, 0.742, 0);
  bagBodyGroup.add(mainMesh);

  const pocketGeo = tracker.trackGeo(bevelBox(THREE, 1.884, 0.904, 0.14, 0.042, cfg.isLite ? 2 : 3));
  const pocketMesh = new THREE.Mesh(pocketGeo, matLeather);
  pocketMesh.position.set(0, 0.53, 0.355);
  bagBodyGroup.add(pocketMesh);

  // Lower strap bases anchored cleanly onto front pocket + strap punch holes
  const lowerStrapGeo = tracker.trackGeo(bevelBox(THREE, 0.140, 0.50, 0.032, 0.008, 2));
  const punchHoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.010, 10));
  const punchItems = [];
  for (const sx of [-0.66, 0.66]) {
    const strap = new THREE.Mesh(lowerStrapGeo, matTrim);
    strap.position.set(sx, 0.42, 0.436);
    bagBodyGroup.add(strap);
    for (const py of [0.24, 0.32, 0.40]) {
      punchItems.push({ x: sx, y: py, z: 0.451, rx: Math.PI / 2 });
    }
  }
  const strapHoles = makeInstanced(THREE, tracker, punchHoleGeo, matHole, punchItems, 'body');
  bagBodyGroup.add(strapHoles);

  // Side gusset D-ring shoulder-strap tabs on +/-X flanks
  const sideTabGeo = tracker.trackGeo(bevelBox(THREE, 0.058, 0.19, 0.14, 0.012, 2));
  const sideRingGeo = tracker.trackGeo(new THREE.TorusGeometry(0.064, 0.014, 10, 20));
  for (const side of [-1, 1]) {
    const sTab = new THREE.Mesh(sideTabGeo, matTrim);
    sTab.position.set(side * 1.125, 1.16, 0);
    bagBodyGroup.add(sTab);
    const sRing = new THREE.Mesh(sideRingGeo, matHardware);
    sRing.rotation.y = Math.PI / 2;
    sRing.position.set(side * 1.158, 1.24, 0);
    bagBodyGroup.add(sRing);
  }

  tagTree(bagBodyGroup, 'body');
  bodyGroup.add(bagBodyGroup);

  // Articulated curved leather flap (ExtrudeGeometry pivoted at rear spine)
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 1.46, -0.29);
  bodyGroup.add(flapPivot);

  // Cross-section in XY where X maps to +Z (forward) and Y maps to +Y (up) after rotation.y = -PI/2
  // Front apron x=0.73..0.775 (+bevel 0.018 => outer z=0.793 => world z=+0.503, inner clears pocket z=+0.425)
  const flapShape = new THREE.Shape();
  flapShape.moveTo(0.0, 0.0);
  flapShape.quadraticCurveTo(0.36, 0.11, 0.69, 0.03);
  flapShape.quadraticCurveTo(0.775, 0.0, 0.775, -0.10);
  flapShape.lineTo(0.775, -0.70);
  flapShape.quadraticCurveTo(0.775, -0.75, 0.730, -0.75);
  flapShape.lineTo(0.730, -0.12);
  flapShape.quadraticCurveTo(0.725, -0.04, 0.65, -0.02);
  flapShape.quadraticCurveTo(0.35, 0.05, 0.0, -0.045);
  flapShape.closePath();

  const flapGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(flapShape, {
    depth: 2.22, bevelEnabled: true, bevelSegments: cfg.isLite ? 2 : 3, bevelSize: 0.018, bevelThickness: 0.018,
  }));
  // Center along extrusion Z (which becomes world X after rotateY)
  flapGeo.translate(0, 0, -1.11);
  flapGeo.rotateY(-Math.PI / 2);
  flapGeo.computeVertexNormals?.();

  const flapMesh = new THREE.Mesh(flapGeo, matLeather);
  flapPivot.add(flapMesh);

  // Burnished edge-paint piping along left & right curved profiles of the flap
  const pipePtsL = [
    [-1.124, -0.015, 0.02],
    [-1.124, 0.068, 0.35],
    [-1.124, 0.018, 0.69],
    [-1.124, -0.10, 0.768],
    [-1.124, -0.73, 0.768],
  ];
  const pipeGeoL = tracker.trackGeo(tubeArc(THREE, pipePtsL, { radius: 0.015, tubular: cfg.isLite ? 18 : 28, radial: 8 }));
  const pipeGeoR = tracker.trackGeo(tubeArc(THREE, pipePtsL.map(([x, y, z]) => [-x, y, z]), {
    radius: 0.015, tubular: cfg.isLite ? 18 : 28, radial: 8,
  }));
  flapPivot.add(new THREE.Mesh(pipeGeoL, matTrim));
  flapPivot.add(new THREE.Mesh(pipeGeoR, matTrim));

  // Upper strap tongues mounted onto flap front, aligned to thread cleanly into brass roller buckles
  const upperStrapGeo = tracker.trackGeo(bevelBox(THREE, 0.126, 0.64, 0.026, 0.007, 2));
  for (const sx of [-0.66, 0.66]) {
    const tongue = new THREE.Mesh(upperStrapGeo, matTrim);
    tongue.position.set(sx, -0.56, 0.798);
    flapPivot.add(tongue);
  }

  // Front embossed leather brand patch (moves with flap) + optional debossed canvas crest
  const patchGroup = new THREE.Group();
  const patchGeo = tracker.trackGeo(bevelBox(THREE, 0.44, 0.22, 0.024, 0.009, 2));
  const patchMesh = new THREE.Mesh(patchGeo, matTrim);
  patchMesh.position.set(0, -0.44, 0.796);
  patchGroup.add(patchMesh);
  if (matPatchDecal) {
    const decalGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.39, 0.17));
    const decalMesh = new THREE.Mesh(decalGeo, matPatchDecal);
    decalMesh.position.set(0, -0.44, 0.8095);
    patchGroup.add(decalMesh);
  }
  tagTree(patchGroup, 'patch');
  flapPivot.add(patchGroup);

  // Flap perimeter saddle-stitching (moves with flapPivot)
  const stitchGeo = tracker.trackGeo(bevelBox(THREE, 0.042, 0.018, 0.014, 0.003, 1));
  const flapStitchItems = [];
  const flapHorizCount = cfg.isLite ? 16 : 26;
  for (let i = 0; i < flapHorizCount; i++) {
    const x = -1.02 + i * (2.04 / (flapHorizCount - 1));
    flapStitchItems.push({ x, y: -0.715, z: 0.797, rz: 0.14 });
  }
  for (let i = 0; i < 8; i++) {
    const y = -0.66 + i * (0.52 / 7);
    flapStitchItems.push({ x: -1.045, y, z: 0.797, rz: Math.PI / 2 + 0.12 });
    flapStitchItems.push({ x: 1.045, y, z: 0.797, rz: Math.PI / 2 + 0.12 });
  }
  const flapStitches = makeInstanced(THREE, tracker, stitchGeo, matStitch, flapStitchItems, 'flap');
  flapPivot.add(flapStitches);

  // Fixed bottom-to-top outward Lathe winding for ALL brass rivets & base feet studs
  const rivetGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.026, 0.0], [0.028, 0.006], [0.022, 0.018], [0.001, 0.022],
  ], 14);

  // Arched stitched leather handle + brass D-ring anchors seated cleanly ATOP flap spine inside flapPivot (zero collision!)
  const handleGroup = new THREE.Group();
  const handleGeo = tracker.trackGeo(tubeArc(THREE, [
    [-0.52, 0.175, 0.32],
    [-0.46, 0.36, 0.32],
    [-0.20, 0.445, 0.32],
    [0.20, 0.445, 0.32],
    [0.46, 0.36, 0.32],
    [0.52, 0.175, 0.32],
  ], { radius: 0.042, tubular: cfg.isLite ? 24 : 36, radial: cfg.isLite ? 10 : 14 }));
  handleGroup.add(new THREE.Mesh(handleGeo, matTrim));

  const ringGeo = tracker.trackGeo(new THREE.TorusGeometry(0.064, 0.015, 10, 22));
  const tabGeo = tracker.trackGeo(bevelBox(THREE, 0.182, 0.068, 0.18, 0.014, 2));
  for (const hx of [-0.52, 0.52]) {
    const ring = new THREE.Mesh(ringGeo, matHardware);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(hx, 0.145, 0.32);
    handleGroup.add(ring);
    const tab = new THREE.Mesh(tabGeo, matTrim);
    tab.position.set(hx, 0.095, 0.32);
    handleGroup.add(tab);
  }
  const handleRivets = makeInstanced(THREE, tracker, rivetGeo, matHardware, [
    { x: -0.52, y: 0.126, z: 0.375 },
    { x: -0.52, y: 0.126, z: 0.265 },
    { x: 0.52, y: 0.126, z: 0.375 },
    { x: 0.52, y: 0.126, z: 0.265 },
  ], 'handle');
  handleGroup.add(handleRivets);
  tagTree(handleGroup, 'handle');
  flapPivot.add(handleGroup);

  // Tag remaining flap children AFTER patchGroup & handleGroup so their partIds stay distinct
  tagTree(flapPivot, 'flap');

  // Twin solid brass roller buckles + brass keeper loops aligned cleanly with flap tongues
  const bucklesGroup = new THREE.Group();
  const buckleFrameGeo = tracker.trackGeo(recessedFrame(THREE, 0.196, 0.224, 0.124, 0.150, 0.032, {
    outerRadius: 0.032, innerRadius: 0.016, bevel: 0.006, bevelSegments: 2, horizontal: false,
  }));
  const keeperGeo = tracker.trackGeo(recessedFrame(THREE, 0.174, 0.064, 0.144, 0.036, 0.044, {
    outerRadius: 0.014, innerRadius: 0.006, bevel: 0.003, bevelSegments: 1, horizontal: true,
  }));
  const rollerGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.145, 14));
  const prongGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.008, 0.006, 0.14, 8));

  for (const sx of [-0.66, 0.66]) {
    const b = new THREE.Group();
    b.position.set(sx, 0.62, 0.486);
    b.add(new THREE.Mesh(buckleFrameGeo, matHardware));
    const roller = new THREE.Mesh(rollerGeo, matHardware);
    roller.rotation.z = Math.PI / 2;
    roller.position.y = -0.072;
    b.add(roller);
    const prong = new THREE.Mesh(prongGeo, matHardware);
    prong.position.set(0, -0.01, 0.012);
    b.add(prong);
    const keeper = new THREE.Mesh(keeperGeo, matHardware);
    keeper.position.set(0, -0.17, -0.050);
    b.add(keeper);
    bucklesGroup.add(b);
  }
  tagTree(bucklesGroup, 'buckles');
  bodyGroup.add(bucklesGroup);

  // Pocket saddle-stitching + brass stress rivets & grounded base feet studs (InstancedMesh)
  const hardwareGroup = new THREE.Group();
  const stitchItems = [];
  const pocketHoriz = cfg.isLite ? 16 : 24;
  for (let i = 0; i < pocketHoriz; i++) {
    const x = -0.86 + i * (1.72 / (pocketHoriz - 1));
    stitchItems.push({ x, y: 0.145, z: 0.428, rz: 0.14 });
    stitchItems.push({ x, y: 0.935, z: 0.428, rz: 0.14 });
  }
  for (let i = 0; i < 10; i++) {
    const y = 0.19 + i * (0.70 / 9);
    stitchItems.push({ x: -0.89, y, z: 0.428, rz: Math.PI / 2 + 0.12 });
    stitchItems.push({ x: 0.89, y, z: 0.428, rz: Math.PI / 2 + 0.12 });
  }
  const stitches = makeInstanced(THREE, tracker, stitchGeo, matStitch, stitchItems, 'hardware');
  hardwareGroup.add(stitches);

  const rivetItems = [
    // Front pocket & strap stress rivets (pointing +Z)
    { x: -0.86, y: 0.90, z: 0.425, rx: Math.PI / 2 },
    { x: 0.86, y: 0.90, z: 0.425, rx: Math.PI / 2 },
    { x: -0.66, y: 0.20, z: 0.449, rx: Math.PI / 2 },
    { x: 0.66, y: 0.20, z: 0.449, rx: Math.PI / 2 },
    // 4 brass base feet studs (pointing -Y, dome tips grounded at exact y = 0.000)
    { x: -0.84, y: 0.022, z: 0.20, rx: Math.PI },
    { x: 0.84, y: 0.022, z: 0.20, rx: Math.PI },
    { x: -0.84, y: 0.022, z: -0.20, rx: Math.PI },
    { x: 0.84, y: 0.022, z: -0.20, rx: Math.PI },
  ];
  const rivets = makeInstanced(THREE, tracker, rivetGeo, matHardware, rivetItems, 'hardware');
  hardwareGroup.add(rivets);
  tagTree(hardwareGroup, 'hardware');
  bodyGroup.add(hardwareGroup);

  // Contact shadow below y = 0
  if (cfg.useShadow) {
    const shadow = contactShadow(THREE, 3.3, 1.8, -0.001, 0.85, { shape: 'roundedRect', radius: 0.24 });
    tracker.trackDispose(() => shadow.dispose());
    root.add(shadow.mesh);
  }

  const poseState = { flap: 0 };
  let activeFinish = 'cognac';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(LEATHER_FINISHES, 'cognac', finish);
    activeFinish = id;
    applyHex(matLeather, palette.leather);
    applyHex(matTrim, palette.trim);
    applyHex(matHardware, palette.hardware);
    applyHex(matStitch, palette.stitch);
    patchCanvas.redraw({ palette, label: cfg.labelText });
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object' && pose.flap !== undefined) {
      poseState.flap = clamp(pose.flap, 0, 1);
    }
    flapPivot.rotation.x = -poseState.flap * 1.15;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.56);
  const parts = {
    body: bagBodyGroup,
    flap: flapPivot,
    patch: patchGroup,
    buckles: bucklesGroup,
    handle: handleGroup,
    hardware: hardwareGroup,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(LEATHER_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 4. KEYDECK — 65% CNC Mechanical Keyboard
// ---------------------------------------------------------------------------
const KEYDECK_FINISHES = Object.freeze({
  anodized: {
    case: 0x232d3d, plate: 0x1a1e25, weight: 0xcfa658,
    alpha: 0xe8e2d6, mod: 0x3d4d64, rubber: 0x15171b, led: 0x62d9ff,
  },
  sand: {
    case: 0xc9bba5, plate: 0x394036, weight: 0x805e3b,
    alpha: 0xf1ece2, mod: 0xaa4f36, rubber: 0x2a2723, led: 0xffb347,
  },
  stealth: {
    case: 0x1b1d23, plate: 0x111318, weight: 0xc9d0d9,
    alpha: 0x2d323a, mod: 0xd55b28, rubber: 0x121316, led: 0xff6b35,
  },
});

function makeSculptedKeycapGeo(THREE, tracker, widthU, pitch, { convex = false, bevel = 0.010 } = {}) {
  const targetW = Math.max(0.06, widthU * pitch - 0.022);
  const depth = Math.max(0.016, targetW - 2 * bevel);
  // Side silhouette in XY (X maps to +Z front/back, Y maps to height after rotateY(-PI/2))
  const s = new THREE.Shape();
  s.moveTo(-0.064, 0.008);
  s.lineTo(0.064, 0.008);
  s.lineTo(0.044, convex ? 0.068 : 0.072);
  if (convex) {
    s.quadraticCurveTo(0.0, 0.080, -0.044, 0.068);
  } else {
    s.quadraticCurveTo(0.0, 0.061, -0.044, 0.078);
  }
  s.closePath();

  const geo = tracker.trackGeo(new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 6,
  }));
  geo.center?.();
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals?.();
  return geo;
}

export function craftKeydeck(THREE, opts = {}) {
  const cfg = parseArchetypeOpts(opts);
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-keydeck';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const brushedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 7309 }))
    : null;
  const anodizedTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'anodized', size: 128, repeat: 8, seed: 7741 }))
    : null;
  const grainTex = cfg.useTextures
    ? tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 6, seed: 8419 }))
    : null;

  const matCase = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.case, roughness: 0.30, metalness: 0.80,
    bumpMap: anodizedTex, bumpScale: 0.0025, envMapIntensity: 1.12,
  });
  const matPlate = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.plate, roughness: 0.44, metalness: 0.58, envMapIntensity: 0.95,
  });
  const matWeight = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.weight, roughness: 0.23, metalness: 0.92,
    bumpMap: brushedTex, bumpScale: 0.002, envMapIntensity: 1.20,
  });
  const matAlpha = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.alpha, roughness: 0.66, metalness: 0.02,
    bumpMap: grainTex, bumpScale: 0.003, envMapIntensity: 0.82,
  });
  const matMod = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.mod, roughness: 0.60, metalness: 0.04,
    bumpMap: grainTex, bumpScale: 0.003, envMapIntensity: 0.85,
  });
  const matRubber = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.rubber, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.62,
  });
  const matLed = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.led, roughness: 0.16, metalness: 0.05,
    emissive: KEYDECK_FINISHES.anodized.led, emissiveIntensity: 1.4,
  });

  // 6.5 degree typing wedge profile extruded along X
  // Raised bottom to y = 0.044 so after bevelSize = 0.024 underside sits at y = 0.020 cleanly atop y = 0..0.024 skids
  const typingAngle = 0.114; // ~6.5 deg
  const caseGroup = new THREE.Group();

  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(-0.52, 0.044);
  wedgeShape.lineTo(0.52, 0.044);
  wedgeShape.lineTo(0.52, 0.168);
  wedgeShape.lineTo(-0.52, 0.288);
  wedgeShape.closePath();

  const wedgeGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 2.82, bevelEnabled: true, bevelSegments: cfg.isLite ? 2 : 3, bevelSize: 0.024, bevelThickness: 0.024,
  }));
  wedgeGeo.translate(0, 0, -1.41);
  wedgeGeo.rotateY(-Math.PI / 2);
  wedgeGeo.computeVertexNormals?.();
  caseGroup.add(new THREE.Mesh(wedgeGeo, matCase));

  // Recessed underside CNC case screws (6 countersunk fasteners around skids)
  const underScrewGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.022, 0.0], [0.024, 0.004], [0.014, 0.007], [0.001, 0.007],
  ], 10);
  const underScrews = makeInstanced(THREE, tracker, underScrewGeo, matWeight, [
    { x: -1.24, y: 0.021, z: 0.34, rx: Math.PI },
    { x: 1.24, y: 0.021, z: 0.34, rx: Math.PI },
    { x: -1.24, y: 0.021, z: -0.34, rx: Math.PI },
    { x: 1.24, y: 0.021, z: -0.34, rx: Math.PI },
    { x: 0.0, y: 0.021, z: 0.36, rx: Math.PI },
    { x: 0.0, y: 0.021, z: -0.36, rx: Math.PI },
  ], 'case');
  caseGroup.add(underScrews);

  // Angled top deck frame + two-piece CNC gasket seam accent + switch plate + status LED slit
  const deckPlane = new THREE.Group();
  deckPlane.position.set(0, 0.246, 0);
  deckPlane.rotation.x = typingAngle;
  bodyGroup.add(deckPlane);

  const seamGeo = tracker.trackGeo(recessedFrame(THREE, 2.85, 1.07, 2.70, 0.91, 0.014, {
    outerRadius: 0.048, innerRadius: 0.022, bevel: 0.003, bevelSegments: 1,
  }));
  const seamMesh = new THREE.Mesh(seamGeo, matWeight);
  seamMesh.position.y = 0.008;
  deckPlane.add(seamMesh);

  const frameGeo = tracker.trackGeo(recessedFrame(THREE, 2.84, 1.06, 2.66, 0.88, 0.056, {
    outerRadius: 0.046, innerRadius: 0.020, bevel: 0.010, bevelSegments: 2,
  }));
  const frameMesh = new THREE.Mesh(frameGeo, matCase);
  frameMesh.position.y = 0.042;
  deckPlane.add(frameMesh);

  const plateGeo = tracker.trackGeo(roundedSlab(THREE, 2.68, 0.028, 0.89, {
    radius: 0.020, bevel: 0.006, bevelSegments: 2,
  }));
  const plateMesh = new THREE.Mesh(plateGeo, matPlate);
  plateMesh.position.y = 0.020;
  deckPlane.add(plateMesh);

  // Slim emissive status LED slit on right CNC bezel beside arrow cluster
  const ledSlitGeo = tracker.trackGeo(bevelBox(THREE, 0.016, 0.008, 0.145, 0.002, 1));
  const ledSlit = new THREE.Mesh(ledSlitGeo, matLed);
  ledSlit.position.set(1.372, 0.071, 0.24);
  deckPlane.add(ledSlit);

  tagTree(caseGroup, 'case');
  tagTree(seamMesh, 'case');
  tagTree(frameMesh, 'case');
  tagTree(plateMesh, 'case');
  tagTree(ledSlit, 'case');
  bodyGroup.add(caseGroup);

  // Rear solid brass weight bar + proud recessed USB-C port collar outside weight rear face (z = -0.565)
  const weightGroup = new THREE.Group();
  const weightGeo = tracker.trackGeo(bevelBox(THREE, 2.22, 0.175, 0.12, 0.020, cfg.isLite ? 2 : 3));
  const weightMesh = new THREE.Mesh(weightGeo, matWeight);
  weightMesh.position.set(0, 0.176, -0.505);
  weightGroup.add(weightMesh);

  const usbGeo = tracker.trackGeo(recessedFrame(THREE, 0.156, 0.064, 0.104, 0.032, 0.024, {
    outerRadius: 0.026, innerRadius: 0.014, bevel: 0.004, bevelSegments: 2, horizontal: false,
  }));
  const usbCollar = new THREE.Mesh(usbGeo, matWeight);
  usbCollar.position.set(-0.92, 0.184, -0.568);
  weightGroup.add(usbCollar);

  const usbCavity = new THREE.Mesh(tracker.trackGeo(bevelBox(THREE, 0.106, 0.034, 0.014, 0.003, 1)), matRubber);
  usbCavity.position.set(-0.92, 0.184, -0.564);
  weightGroup.add(usbCavity);

  const usbTongue = new THREE.Mesh(tracker.trackGeo(bevelBox(THREE, 0.068, 0.009, 0.018, 0.002, 1)), matPlate);
  usbTongue.position.set(-0.92, 0.184, -0.571);
  weightGroup.add(usbTongue);

  tagTree(weightGroup, 'weight');
  bodyGroup.add(weightGroup);

  // 65% sculpted Cherry/OEM keycap matrix with width-matched tapered geometries (zero 7x bevel stretch) + F/J homing bars
  const keycapsGroup = new THREE.Group();
  deckPlane.add(keycapsGroup);

  const pitch = 0.172;
  const key1uGeo = makeSculptedKeycapGeo(THREE, tracker, 1.0, pitch);
  const keyModMedGeo = makeSculptedKeycapGeo(THREE, tracker, 1.4, pitch);
  const keyModWideGeo = makeSculptedKeycapGeo(THREE, tracker, 2.0, pitch);
  const keySpaceGeo = makeSculptedKeycapGeo(THREE, tracker, 6.25, pitch, { convex: true });

  // Exact 15u-per-row 65% layout (top-right 1u reserved for rotary knob)
  const rows = [
    [
      [1, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [2, 1],
    ], // 14u + 1u knob = 15u
    [
      [1.5, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1.5, 1], [1, 1],
    ], // 15u
    [
      [1.75, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [2.25, 1], [1, 1],
    ], // 15u
    [
      [2.25, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1.75, 1], [1, 1], [1, 1],
    ], // 15u
    [
      [1.25, 1], [1.25, 1], [1.25, 1], [6.25, 0], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1],
    ], // 15u
  ];

  // Sculpted Cherry/OEM row-by-row elevation & tilt
  const rowProfile = [
    { dy: 0.009, rx: -0.075 },
    { dy: 0.002, rx: -0.025 },
    { dy: -0.003, rx: 0.020 },
    { dy: 0.001, rx: 0.065 },
    { dy: 0.004, rx: 0.035 },
  ];

  const alpha1uItems = [];
  const spaceItems = [];
  const mod1uItems = [];
  const modMedItems = [];
  const modWideItems = [];
  const homingItems = [];
  const startX = -15 * pitch * 0.5;
  const startZ = -4 * pitch * 0.5;

  const baseW1u = 1.0 * pitch - 0.022;
  const baseWMed = 1.4 * pitch - 0.022;
  const baseWWide = 2.0 * pitch - 0.022;

  for (let r = 0; r < rows.length; r++) {
    let cursor = 0;
    const z = startZ + r * pitch;
    const prof = rowProfile[r];
    for (let col = 0; col < rows[r].length; col++) {
      const [u, isMod] = rows[r][col];
      const cx = startX + (cursor + u * 0.5) * pitch;
      const targetW = u * pitch - 0.022;
      const y = 0.068 + prof.dy;

      if (!isMod && u >= 5) {
        spaceItems.push({ x: cx, y: y + 0.002, z, rx: prof.rx });
      } else if (!isMod) {
        alpha1uItems.push({ x: cx, y, z, rx: prof.rx, sx: targetW / baseW1u });
        // F (row 2 col 4) and J (row 2 col 7) tactile homing bars
        if (r === 2 && (col === 4 || col === 7)) {
          homingItems.push({ x: cx, y: y + 0.036, z: z + 0.022, rx: prof.rx });
        }
      } else if (u <= 1.05) {
        mod1uItems.push({ x: cx, y, z, rx: prof.rx, sx: targetW / baseW1u });
      } else if (u <= 1.55) {
        modMedItems.push({ x: cx, y, z, rx: prof.rx, sx: targetW / baseWMed });
      } else {
        modWideItems.push({ x: cx, y, z, rx: prof.rx, sx: targetW / baseWWide });
      }
      cursor += u;
    }
  }

  keycapsGroup.add(
    makeInstanced(THREE, tracker, key1uGeo, matAlpha, alpha1uItems, 'keycaps'),
    makeInstanced(THREE, tracker, keySpaceGeo, matAlpha, spaceItems, 'keycaps'),
    makeInstanced(THREE, tracker, key1uGeo, matMod, mod1uItems, 'keycaps'),
    makeInstanced(THREE, tracker, keyModMedGeo, matMod, modMedItems, 'keycaps'),
    makeInstanced(THREE, tracker, keyModWideGeo, matMod, modWideItems, 'keycaps'),
  );
  if (homingItems.length > 0) {
    const homingGeo = tracker.trackGeo(bevelBox(THREE, 0.044, 0.008, 0.011, 0.002, 1));
    keycapsGroup.add(makeInstanced(THREE, tracker, homingGeo, matMod, homingItems, 'keycaps'));
  }
  tagTree(keycapsGroup, 'keycaps');

  // Top-right machined rotary encoder knob (LatheGeometry + 24 instanced knurl flutes + index dot)
  const knobGroup = new THREE.Group();
  knobGroup.position.set(startX + 14.5 * pitch, 0.026, startZ);
  deckPlane.add(knobGroup);

  const knobCollarGeo = tracker.trackGeo(new THREE.TorusGeometry(0.073, 0.008, 10, 24));
  const knobCollar = new THREE.Mesh(knobCollarGeo, matPlate);
  knobCollar.rotation.x = Math.PI / 2;
  knobCollar.position.y = 0.006;
  knobGroup.add(knobCollar);

  const knobRotor = new THREE.Group();
  knobGroup.add(knobRotor);

  const knobGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.064, 0.0], [0.068, 0.015], [0.068, 0.095],
    [0.060, 0.108], [0.042, 0.106], [0.001, 0.102],
  ], cfg.isLite ? 20 : 32);
  knobRotor.add(new THREE.Mesh(knobGeo, matWeight));

  const knobFluteGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.076, 6));
  const knobFluteCount = cfg.isLite ? 16 : 24;
  const knobFluteItems = [];
  for (let i = 0; i < knobFluteCount; i++) {
    const a = (i / knobFluteCount) * Math.PI * 2;
    knobFluteItems.push({ x: Math.cos(a) * 0.068, y: 0.055, z: Math.sin(a) * 0.068, ry: -a });
  }
  knobRotor.add(makeInstanced(THREE, tracker, knobFluteGeo, matCase, knobFluteItems, 'knob'));

  const knobDotGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.009, 0.0], [0.008, 0.006], [0.001, 0.007],
  ], 10);
  const knobDot = new THREE.Mesh(knobDotGeo, matCase);
  knobDot.position.set(0, 0.103, -0.040);
  knobRotor.add(knobDot);

  tagTree(knobGroup, 'knob');

  // Silicone desk skids (InstancedMesh) seated flush on y = 0..0.024 under raised y = 0.020 case bottom
  const skidGeo = tracker.trackGeo(bevelBox(THREE, 0.53, 0.024, 0.11, 0.005, 2));
  const skids = makeInstanced(THREE, tracker, skidGeo, matRubber, [
    { x: -0.96, y: 0.012, z: 0.36 },
    { x: 0.96, y: 0.012, z: 0.36 },
    { x: -0.96, y: 0.012, z: -0.36 },
    { x: 0.96, y: 0.012, z: -0.36 },
  ], 'skids');
  bodyGroup.add(skids);

  // Contact shadow below y = 0
  if (cfg.useShadow) {
    const shadow = contactShadow(THREE, 3.8, 1.9, -0.001, 0.84, { shape: 'roundedRect', radius: 0.16 });
    tracker.trackDispose(() => shadow.dispose());
    root.add(shadow.mesh);
  }

  const poseState = { press: 0, knob: 0 };
  let activeFinish = 'anodized';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(KEYDECK_FINISHES, 'anodized', finish);
    activeFinish = id;
    applyHex(matCase, palette.case);
    applyHex(matPlate, palette.plate);
    applyHex(matWeight, palette.weight);
    applyHex(matAlpha, palette.alpha);
    applyHex(matMod, palette.mod);
    applyHex(matRubber, palette.rubber);
    if (palette.led != null) {
      applyHex(matLed, palette.led);
      applyEmissive(matLed, palette.led);
    }
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object') {
      if (pose.press !== undefined) poseState.press = clamp(pose.press, 0, 1);
      if (pose.knob !== undefined) poseState.knob = clamp(pose.knob, 0, 1);
    }
    keycapsGroup.position.y = -poseState.press * 0.028;
    knobRotor.rotation.y = -(poseState.knob * Math.PI * 2 + poseState.press * 0.6);
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.62);
  const parts = {
    case: caseGroup,
    weight: weightGroup,
    keycaps: keycapsGroup,
    knob: knobGroup,
    skids,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(KEYDECK_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// Preset registry & factory
// ---------------------------------------------------------------------------
export const MODEL_PRESETS = Object.freeze({
  electronics: Object.freeze({
    id: 'electronics',
    label: 'Consola Audio CNC',
    category: 'electronics',
    finishes: Object.freeze(Object.keys(ELECTRONICS_FINISHES)),
    defaultFinish: 'graphite',
    poses: Object.freeze(['dial', 'tilt']),
    build: craftElectronics,
  }),
  vessel: Object.freeze({
    id: 'vessel',
    label: 'Frasco / Lámpara Artesanal',
    category: 'craft',
    finishes: Object.freeze(Object.keys(VESSEL_FINISHES)),
    defaultFinish: 'amber',
    poses: Object.freeze(['capLift']),
    build: craftVessel,
  }),
  leather: Object.freeze({
    id: 'leather',
    label: 'Maletín de Cuero Vegetal',
    category: 'leather',
    finishes: Object.freeze(Object.keys(LEATHER_FINISHES)),
    defaultFinish: 'cognac',
    poses: Object.freeze(['flap']),
    build: craftLeatherBag,
  }),
  keydeck: Object.freeze({
    id: 'keydeck',
    label: 'Teclado Mecánico 65% CNC',
    category: 'hardware',
    finishes: Object.freeze(Object.keys(KEYDECK_FINISHES)),
    defaultFinish: 'anodized',
    poses: Object.freeze(['press', 'knob']),
    build: craftKeydeck,
  }),
});

export function createArchetype(THREE, name = 'electronics', opts = {}) {
  const key = String(name || '').trim().toLowerCase();
  const preset = MODEL_PRESETS[key];
  if (!preset) {
    throw new Error(`Arquetipo 3D desconocido: "${name}". Disponibles: ${Object.keys(MODEL_PRESETS).join(', ')}`);
  }
  return preset.build(THREE, opts);
}
