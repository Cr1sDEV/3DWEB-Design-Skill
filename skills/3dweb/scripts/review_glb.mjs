// Local six-view inspection, with no web server. Run from the project's directory.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join, resolve } from 'node:path';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const USAGE = 'node review_glb.mjs modelo.glb vistas.png [chrome|msedge] [--grid] [--json [archivo.json] | --report archivo.json]';

export function parseGlbArgs(argv) {
  const pos = [];
  let grid = false;
  let jsonOut = null;
  let jsonDefault = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--grid') {
      grid = true;
    } else if (arg === '--report') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw Error(USAGE);
      jsonOut = next;
      jsonDefault = false;
      i++;
    } else if (arg === '--json') {
      const next = argv[i + 1];
      if (next && (next === '-' || (!next.startsWith('-') && (/\.json$/i.test(next) || (pos.length >= 2 && !['chrome', 'msedge'].includes(next)))))) {
        jsonOut = next;
        jsonDefault = false;
        i++;
      } else {
        jsonDefault = true;
      }
    } else if (arg.startsWith('-')) {
      throw Error(USAGE);
    } else {
      pos.push(arg);
    }
  }

  if (pos.length > 3) throw Error(USAGE);
  const [input, output, channel] = pos;
  if (!input || !/\.png$/i.test(output || '') || (channel && !['chrome', 'msedge'].includes(channel))) {
    throw Error(USAGE);
  }
  if (jsonDefault && !jsonOut) {
    jsonOut = output.replace(/\.png$/i, '.json');
  }
  return { input, output, channel, grid, jsonOut };
}

export function validateGlbBuffer(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20) throw Error('Se requiere GLB 2.0');
  if (bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length ||
      bytes.toString('ascii', 16, 20) !== 'JSON') {
    throw Error('Se requiere GLB 2.0');
  }
  const jsonLen = bytes.readUInt32LE(12);
  if (jsonLen === 0 || jsonLen > bytes.length - 20) {
    throw Error('Se requiere GLB 2.0');
  }
  const binStart = 20 + jsonLen;
  if (binStart < bytes.length) {
    if (binStart + 8 > bytes.length) throw Error('Se requiere GLB 2.0');
    const binLen = bytes.readUInt32LE(binStart);
    if (binLen > bytes.length - (binStart + 8)) throw Error('Se requiere GLB 2.0');
  }
  let doc;
  try {
    doc = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLen));
  } catch {
    throw Error('Se requiere GLB 2.0');
  }
  if (!doc || typeof doc !== 'object' || doc.asset?.version !== '2.0') {
    throw Error('Se requiere GLB 2.0');
  }
  for (const part of [...(doc.buffers || []), ...(doc.images || [])]) {
    if (part && part.uri != null && !/^data:/i.test(part.uri)) {
      throw Error('Se requiere GLB autocontenido');
    }
  }
  if (doc.extensionsRequired?.some((e) => ['KHR_draco_mesh_compression', 'KHR_texture_basisu'].includes(e))) {
    throw Error('Prueba Draco y KTX2 en el visor del proyecto con sus decodificadores');
  }
  return doc;
}

function resolveEsmPkgEntry(pkgDir) {
  const pkgJsonPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgJsonPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    const pickExport = (exp) => {
      if (typeof exp === 'string') return exp;
      if (exp && typeof exp === 'object') {
        const rootExp = exp['.'] ?? exp;
        if (typeof rootExp === 'string') return rootExp;
        if (rootExp && typeof rootExp === 'object') {
          return pickExport(rootExp.import ?? rootExp.default ?? rootExp.require ?? rootExp.node);
        }
      }
      return null;
    };
    const rel = pickExport(pkg.exports) || pkg.module || pkg.main || 'index.js';
    const candidate = resolve(pkgDir, rel);
    return existsSync(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function resolvePackagePath(
  specifier,
  { envNodePath = process.env.NODE_PATH, bases = [resolve('package.json'), import.meta.url] } = {},
) {
  for (const base of bases) {
    try {
      return createRequire(base).resolve(specifier);
    } catch { /* try next resolver */ }
  }
  const extraPaths = String(envNodePath || '')
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => resolve(entry));
  if (extraPaths.length) {
    const req = createRequire(bases[0] || resolve('package.json'));
    try {
      return req.resolve(specifier, { paths: extraPaths });
    } catch { /* try direct NODE_PATH entries */ }
    for (const dir of extraPaths) {
      const direct = join(dir, specifier);
      try {
        return req.resolve(direct);
      } catch { /* try ESM package entry */ }
      const esmDirect = resolveEsmPkgEntry(direct) || resolveEsmPkgEntry(join(dir, 'node_modules', specifier));
      if (esmDirect) return esmDirect;
    }
  }
  return null;
}

export function findPackageRoot(entryPath) {
  let cur = dirname(resolve(entryPath));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(cur, 'package.json'))) return cur;
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return resolve(dirname(entryPath), '..');
}

async function loadModuleFromPath(resolved, fallbackSpecifier) {
  if (resolved) {
    try {
      return createRequire(resolve('package.json'))(resolved);
    } catch {
      return await import(pathToFileURL(resolved).href);
    }
  }
  return await import(fallbackSpecifier);
}

async function loadDeps() {
  let chromium;
  try {
    const pwEntry = resolvePackagePath('playwright');
    ({ chromium } = await loadModuleFromPath(pwEntry, 'playwright'));
  } catch {
    throw Error('No se encontró playwright (instala playwright en el proyecto o en NODE_PATH)');
  }
  let resolvedThree = resolvePackagePath('three');
  if (!resolvedThree) {
    try {
      resolvedThree = fileURLToPath(import.meta.resolve('three'));
    } catch {
      throw Error('No se encontró three (instala three en el proyecto o en NODE_PATH)');
    }
  }
  return { chromium, root: findPackageRoot(resolvedThree) };
}

export async function review(argv = process.argv.slice(2)) {
  const { input, output, channel, grid, jsonOut } = parseGlbArgs(argv);
  if (existsSync(output)) throw Error('Ya existe ' + output);
  if (jsonOut && jsonOut !== '-' && existsSync(jsonOut)) throw Error('Ya existe ' + jsonOut);
  const bytes = await readFile(input);
  const doc = validateGlbBuffer(bytes);
  const { chromium, root } = await loadDeps();
  const browser = await chromium.launch({ channel });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const origin = 'https://preview.invalid';
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /couldn.t load texture|unknown extension/i.test(m.text())) {
        errors.push(m.text().slice(0, 180));
      }
    });
    await page.route('**/*', async (route) => {
      const { origin: host, pathname: path } = new URL(route.request().url());
      if (host !== origin) return route.abort();
      if (path === '/') {
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script>',
        });
      }
      if (path === '/asset.glb') return route.fulfill({ body: bytes, contentType: 'model/gltf-binary' });
      if (/^\/(build|examples\/jsm)\/(?:[\w-]+\/)*[\w.-]+\.js$/.test(path)) {
        const file = resolve(root, '.' + path);
        if (existsSync(file)) return route.fulfill({ path: file, contentType: 'application/javascript' });
      }
      return route.abort();
    });
    await page.goto(origin);
    const result = await page.evaluate(async ({ meshopt, showGrid }) => {
      const T = await import('three');
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
      const loader = new GLTFLoader();
      if (meshopt) {
        const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
      const gltf = await loader.loadAsync('/asset.glb');
      const model = gltf.scene;
      model.traverse((n) => { if (n.isLight) n.visible = false; });
      model.updateMatrixWorld(true);

      const box = new T.Box3().setFromObject(model, true);
      const { center, radius } = box.getBoundingSphere(new T.Sphere());
      if (!(radius > 0 && Number.isFinite(radius))) throw Error('Modelo sin volumen visible medible');

      const sizeVec = new T.Vector3();
      box.getSize(sizeVec);
      const maxExtent = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);

      const TEX_KEYS = [
        'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap',
        'alphaMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
        'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularColorMap',
        'specularIntensityMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap',
        'iridescenceThicknessMap', 'anisotropyMap',
      ];
      const matSet = new Set();
      const texSet = new Set();
      let meshes = 0;
      let triangles = 0;
      let missingNormals = 0;
      let missingUVs = 0;
      let unindexedMeshes = 0;
      let hasNaN = !Number.isFinite(box.min.x) || !Number.isFinite(box.min.y) || !Number.isFinite(box.min.z) ||
        !Number.isFinite(box.max.x) || !Number.isFinite(box.max.y) || !Number.isFinite(box.max.z);

      model.traverse((n) => {
        if (!n.isMesh || !n.visible) return;
        meshes++;
        const geo = n.geometry;
        const mats = Array.isArray(n.material) ? n.material : (n.material ? [n.material] : []);
        let needsUV = false;
        let allUnlit = mats.length > 0;
        for (const m of mats) {
          if (!m) continue;
          matSet.add(m);
          if (m.type !== 'MeshBasicMaterial') allUnlit = false;
          for (const k of TEX_KEYS) {
            if (m[k] && m[k].isTexture) {
              texSet.add(m[k]);
              needsUV = true;
            }
          }
        }
        if (geo) {
          const mult = n.isInstancedMesh ? Math.max(0, n.count || 0) : 1;
          if (geo.index) {
            triangles += Math.floor(geo.index.count / 3) * mult;
          } else {
            unindexedMeshes++;
            triangles += Math.floor((geo.attributes?.position?.count || 0) / 3) * mult;
          }
          if (!allUnlit && !geo.attributes?.normal) missingNormals++;
          if (needsUV && !geo.attributes?.uv) missingUVs++;
          const posArr = geo.attributes?.position?.array;
          if (posArr && !hasNaN) {
            for (let i = 0; i < posArr.length; i++) {
              if (!Number.isFinite(posArr[i])) {
                hasNaN = true;
                break;
              }
            }
          }
        }
      });

      let maxTextureSize = 0;
      for (const tex of texSet) {
        const img = tex.image;
        if (img) {
          const w = img.width || img.naturalWidth || img.videoWidth || 0;
          const h = img.height || img.naturalHeight || img.videoHeight || 0;
          if (w > maxTextureSize) maxTextureSize = w;
          if (h > maxTextureSize) maxTextureSize = h;
        }
      }

      let transparentBlend = 0;
      let doubleSided = 0;
      let doubleSidedBlend = 0;
      for (const m of matSet) {
        const isBlend = m.transparent === true && !(m.alphaTest > 0);
        const isDouble = m.side === T.DoubleSide;
        if (isBlend) transparentBlend++;
        if (isDouble) doubleSided++;
        if (isBlend && isDouble) doubleSidedBlend++;
      }

      const scene = new T.Scene();
      const size = 384;
      const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(size, size);
      renderer.toneMapping = T.AgXToneMapping ?? T.ACESFilmicToneMapping;
      scene.background = new T.Color(0x93979c);

      let contextLost = false;
      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        contextLost = true;
      });

      const pmrem = new T.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const envRT = pmrem.fromScene(room, 0.04);
      scene.environment = envRT.texture;
      room.dispose();
      pmrem.dispose();

      const key = new T.DirectionalLight(0xffffff, 1.7);
      key.position.set(-3, 4, 2);
      scene.add(key);

      const camera = new T.PerspectiveCamera(32, 1, radius * 0.01, radius * 12);
      const distance = radius * 1.06 / Math.sin(T.MathUtils.degToRad(camera.fov / 2));

      // Measure exact tone-mapped background color on empty scene before adding model
      const probeSize = 128;
      const probe = document.createElement('canvas');
      probe.width = probeSize;
      probe.height = probeSize;
      const probeCtx = probe.getContext('2d', { willReadFrequently: true });
      renderer.render(scene, camera);
      probeCtx.drawImage(renderer.domElement, 0, 0, probeSize, probeSize);
      const bgPx = probeCtx.getImageData(0, 0, 1, 1).data;
      const bgR = bgPx[0], bgG = bgPx[1], bgB = bgPx[2];

      scene.add(model);

      let gridGroup = null;
      const disposables = [];
      if (showGrid) {
        gridGroup = new T.Group();
        const reach = radius * 2.5 + Math.hypot(center.x, center.z);
        const gridSize = Math.max(1, Math.ceil(reach * 2));
        const divisions = Math.min(24, Math.max(8, gridSize * 2));
        const helper = new T.GridHelper(gridSize, divisions, 0x4f5560, 0x767c85);
        const mats = Array.isArray(helper.material) ? helper.material : [helper.material];
        for (const m of mats) {
          m.transparent = true;
          m.opacity = 0.55;
          m.depthWrite = false;
        }
        helper.position.set(0, 0, 0);
        gridGroup.add(helper);
        disposables.push(helper);

        const ringGeo = new T.RingGeometry(radius * 0.06, radius * 0.085, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new T.MeshBasicMaterial({
          color: 0x3b82f6,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
        });
        const ring = new T.Mesh(ringGeo, ringMat);
        ring.position.set(0, 0.0005, 0);
        gridGroup.add(ring);
        disposables.push(ringGeo, ringMat);
        scene.add(gridGroup);
      }

      const clay = new T.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0, roughness: 0.78 });
      const labelBar = 26;
      const footerBar = 28;
      const sheet = document.createElement('canvas');
      sheet.width = size * 3;
      sheet.height = (size + labelBar) * 2 + footerBar;
      const ctx = sheet.getContext('2d');
      ctx.font = '14px sans-serif';

      const viewSpecs = [
        [0, 0, 1, '+Z'], [1, 0, 0, '+X'], [0, 0, -1, '−Z'],
        [1, 0.48, 1, '3/4'], [-1, 0.48, 1, '3/4 opuesto'], [1, 0.48, 1, '3/4 · arcilla'],
      ];
      const viewMetrics = [];
      let drawCalls = 0;

      const measureProbe = () => {
        probeCtx.drawImage(renderer.domElement, 0, 0, probeSize, probeSize);
        const data = probeCtx.getImageData(0, 0, probeSize, probeSize).data;
        let nonBg = 0;
        let edgeNonBg = 0;
        const total = probeSize * probeSize;
        const edgeTotal = probeSize * 4 - 4;
        for (let y = 0; y < probeSize; y++) {
          for (let x = 0; x < probeSize; x++) {
            const idx = (y * probeSize + x) * 4;
            const diff = Math.abs(data[idx] - bgR) + Math.abs(data[idx + 1] - bgG) + Math.abs(data[idx + 2] - bgB);
            if (diff > 12) {
              nonBg++;
              if (x === 0 || x === probeSize - 1 || y === 0 || y === probeSize - 1) edgeNonBg++;
            }
          }
        }
        const coverage = Number((nonBg / total).toFixed(4));
        const edgeClipRatio = Number((edgeNonBg / edgeTotal).toFixed(4));
        return { coverage, edgeClipRatio, blank: coverage < 0.005 };
      };

      try {
        for (const [i, [x, y, z, label]] of viewSpecs.entries()) {
          camera.position.set(x, y, z).setLength(distance).add(center);
          camera.lookAt(center);
          scene.overrideMaterial = i === 5 ? clay : null;
          if (gridGroup) gridGroup.visible = false;
          renderer.render(scene, camera);
          if (contextLost) throw Error('WebGL context lost');
          if (!renderer.info.render.calls) throw Error('La escena no dibuja objetos');
          if (i === 0) drawCalls = renderer.info.render.calls;

          const metrics = measureProbe();
          viewMetrics.push({ label, ...metrics });

          if (gridGroup) {
            if (i === 5) {
              // Render clay model first, then overlay reference grid cleanly without clay override
              const prevAutoClear = renderer.autoClear;
              const prevBg = scene.background;
              renderer.autoClear = false;
              scene.background = null;
              model.visible = false;
              scene.overrideMaterial = null;
              gridGroup.visible = true;
              renderer.render(scene, camera);
              model.visible = true;
              scene.background = prevBg;
              renderer.autoClear = prevAutoClear;
            } else {
              gridGroup.visible = true;
              renderer.render(scene, camera);
            }
          }

          const left = (i % 3) * size;
          const top = Math.floor(i / 3) * (size + labelBar);
          ctx.drawImage(renderer.domElement, left, top);
          ctx.fillStyle = '#181a1e';
          ctx.fillRect(left, top + size, size, labelBar);
          ctx.fillStyle = '#fff';
          ctx.fillText(label, left + 10, top + size + 18);
          ctx.fillStyle = metrics.blank ? '#f87171' : '#9ca3af';
          const covText = `${Math.round(metrics.coverage * 100)}%`;
          const tw = ctx.measureText(covText).width;
          ctx.fillText(covText, left + size - tw - 10, top + size + 18);
        }

        if (viewMetrics.every((v) => v.blank)) {
          throw Error('La escena no dibuja objetos visibles (render vacío)');
        }

        const round3 = (n) => Number(n.toFixed(4));
        const grounded = Math.abs(box.min.y) <= Math.max(0.01, maxExtent * 0.02);
        const centeredXZ = Math.hypot(center.x, center.z) <= Math.max(0.05, maxExtent * 0.25);
        const extremeScale = maxExtent < 0.01 || maxExtent > 100;

        const warnings = [];
        if (hasNaN) warnings.push('geometría con valores NaN/Inf');
        if (extremeScale) warnings.push(`escala extrema (maxExtent=${round3(maxExtent)})`);
        if (!grounded) warnings.push(`modelo no apoyado en y=0 (minY=${round3(box.min.y)})`);
        if (!centeredXZ) warnings.push(`pivote descentrado en XZ (${round3(center.x)}, ${round3(center.z)})`);
        if (missingNormals > 0) warnings.push(`${missingNormals} malla(s) sin normales`);
        if (missingUVs > 0) warnings.push(`${missingUVs} malla(s) con textura sin UVs`);
        if (unindexedMeshes > 0) warnings.push(`${unindexedMeshes} malla(s) sin índices`);
        if (maxTextureSize > 2048) warnings.push(`textura > 2048px (${maxTextureSize}px)`);
        if (doubleSidedBlend > 0) warnings.push(`${doubleSidedBlend} material(es) transparentes doubleSided`);
        for (const v of viewMetrics) {
          if (v.blank) warnings.push(`vista "${v.label}" vacía (${Math.round(v.coverage * 100)}%)`);
          else if (v.edgeClipRatio > 0.15) warnings.push(`vista "${v.label}" recortada en bordes (${Math.round(v.edgeClipRatio * 100)}%)`);
        }

        const subtitle = [
          `${sizeVec.x.toFixed(2)}×${sizeVec.y.toFixed(2)}×${sizeVec.z.toFixed(2)}`,
          `minY ${box.min.y.toFixed(2)}`,
          `${triangles.toLocaleString('en-US')} tris`,
          `${drawCalls} draws`,
          ...(showGrid ? ['grid y=0'] : []),
          ...(warnings.length ? [`${warnings.length} aviso(s)`] : ['OK']),
        ].join(' · ');

        const footerTop = (size + labelBar) * 2;
        ctx.fillStyle = '#101216';
        ctx.fillRect(0, footerTop, sheet.width, footerBar);
        ctx.fillStyle = warnings.length ? '#fbbf24' : '#d1d5db';
        ctx.font = '13px monospace';
        ctx.fillText(subtitle, 10, footerTop + 19);

        const report = {
          bounds: {
            min: [round3(box.min.x), round3(box.min.y), round3(box.min.z)],
            max: [round3(box.max.x), round3(box.max.y), round3(box.max.z)],
            size: [round3(sizeVec.x), round3(sizeVec.y), round3(sizeVec.z)],
            center: [round3(center.x), round3(center.y), round3(center.z)],
            radius: round3(radius),
          },
          grounded,
          centeredXZ,
          extremeScale,
          meshes,
          triangles,
          drawCalls,
          materials: matSet.size,
          textures: texSet.size,
          maxTextureSize,
          missingNormals,
          missingUVs,
          unindexedMeshes,
          hasNaN,
          transparentBlend,
          doubleSided,
          animations: (gltf.animations || []).length,
          views: viewMetrics,
          warnings,
        };

        return { png: sheet.toDataURL('image/png').split(',')[1], report };
      } finally {
        for (const d of disposables) {
          if (typeof d.dispose === 'function') d.dispose();
          else {
            d.geometry?.dispose?.();
            const ms = Array.isArray(d.material) ? d.material : [d.material];
            for (const m of ms) m?.dispose?.();
          }
        }
        clay.dispose();
        envRT.dispose();
        renderer.dispose();
      }
    }, {
      meshopt: !!doc.extensionsUsed?.some((e) => /meshopt_compression$/.test(e)),
      showGrid: grid,
    });

    if (errors.length) throw Error(errors[0]);
    await writeFile(output, Buffer.from(result.png, 'base64'), { flag: 'wx' });
    if (jsonOut === '-') {
      console.log(JSON.stringify(result.report, null, 2));
    } else if (jsonOut) {
      await writeFile(jsonOut, JSON.stringify(result.report, null, 2), { flag: 'wx' });
      console.log('6 vistas · ' + output + ' · ' + jsonOut);
    } else {
      console.log('6 vistas · ' + output);
    }
    return result.report;
  } finally {
    await browser.close();
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isMainModule()) {
  review().catch((e) => {
    console.error(String(e.message).split('\n').slice(0, 2).join('\n'));
    process.exitCode = 1;
  });
}
