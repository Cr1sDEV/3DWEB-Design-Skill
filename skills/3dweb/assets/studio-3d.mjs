// Studio 3D craft, sculpted geometry, PBR presets, orbit viewer & self-audit kit.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const shortestAngleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function fitDistance(radius, aspect, fovDeg = 34, margin = 1.08) {
  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.25, aspect));
  return (radius / Math.sin(Math.min(fovV, fovH) / 2)) * margin;
}

function traceRoundedRect(target, w, h, cr) {
  const ow = w / 2;
  const oh = h / 2;
  const r = Math.max(0.0005, Math.min(cr, ow * 0.48, oh * 0.48));
  const hw = ow - r;
  const hh = oh - r;
  target.moveTo(-hw, -oh);
  target.lineTo(hw, -oh);
  target.absarc(hw, -hh, r, -Math.PI / 2, 0);
  target.lineTo(ow, hh);
  target.absarc(hw, hh, r, 0, Math.PI / 2);
  target.lineTo(-hw, oh);
  target.absarc(-hw, hh, r, Math.PI / 2, Math.PI);
  target.lineTo(-ow, -hh);
  target.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5);
  return target;
}

export function bevelBox(THREE, w, h, d, radius = Math.min(w, h, d) * 0.08, segments = 3) {
  const r = Math.max(0.001, Math.min(radius, w * 0.45, h * 0.45, d * 0.45));
  const ow = Math.max(0.0005, w / 2 - r);
  const oh = Math.max(0.0005, h / 2 - r);
  const cr = Math.min(r * 0.5, ow * 0.45, oh * 0.45);
  const hw = ow - cr;
  const hh = oh - cr;
  const s = new THREE.Shape();
  s.moveTo(-hw, -oh);
  s.lineTo(hw, -oh);
  s.absarc(hw, -hh, cr, -Math.PI / 2, 0);
  s.lineTo(ow, hh);
  s.absarc(hw, hh, cr, 0, Math.PI / 2);
  s.lineTo(-hw, oh);
  s.absarc(-hw, hh, cr, Math.PI / 2, Math.PI);
  s.lineTo(-ow, -hh);
  s.absarc(-hw, -hh, cr, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * r),
    bevelEnabled: true,
    bevelSegments: segments,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: Math.max(4, segments * 2),
  });
  geo.center();
  return geo;
}

export function roundedSlab(THREE, w, h, d, {
  radius = Math.min(w, d) * 0.12,
  bevel = Math.min(w, h, d) * 0.10,
  bevelSegments = 3,
  curveSegments = 10,
} = {}) {
  const b = Math.max(0.001, Math.min(bevel, w * 0.45, h * 0.45, d * 0.45));
  const sw = Math.max(0.001, w - 2 * b);
  const sd = Math.max(0.001, d - 2 * b);
  const cr = Math.max(0.001, Math.min(Math.max(0.001, radius - b), sw * 0.45, sd * 0.45));
  const s = traceRoundedRect(new THREE.Shape(), sw, sd, cr);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, h - 2 * b),
    bevelEnabled: true,
    bevelSegments: Math.max(1, Math.round(bevelSegments)),
    bevelSize: b,
    bevelThickness: b,
    curveSegments: Math.max(4, Math.round(curveSegments)),
  });
  geo.center?.();
  geo.rotateX?.(-Math.PI / 2);
  return geo;
}

export function recessedFrame(THREE, outerW, outerD, innerW, innerD, h, {
  outerRadius,
  innerRadius,
  bevel,
  bevelSegments = 2,
  curveSegments = 10,
  horizontal = true,
} = {}) {
  const marginW = Math.max(0.004, (outerW - innerW) * 0.5);
  const marginD = Math.max(0.004, (outerD - innerD) * 0.5);
  const maxBevel = Math.min(marginW * 0.42, marginD * 0.42, h * 0.45);
  const rawBevel = bevel !== undefined ? bevel : Math.min(marginW, marginD, h) * 0.2;
  const b = Math.max(0, Math.min(rawBevel, maxBevel));
  const hasBevel = b > 1e-5;

  const sw = Math.max(0.002, outerW - 2 * b);
  const sd = Math.max(0.002, outerD - 2 * b);
  const holeW = Math.min(sw - 0.002, Math.max(0.001, innerW + 2 * b));
  const holeD = Math.min(sd - 0.002, Math.max(0.001, innerD + 2 * b));
  const orVal = outerRadius ?? Math.min(outerW, outerD) * 0.08;
  const irVal = innerRadius ?? Math.min(innerW, innerD) * 0.06;
  const orIn = Math.max(0.001, Math.min(Math.max(0.001, orVal - b), sw * 0.45, sd * 0.45));
  const irIn = Math.max(0.001, Math.min(irVal + b, holeW * 0.45, holeD * 0.45));

  const outer = traceRoundedRect(new THREE.Shape(), sw, sd, orIn);
  const PathCtor = typeof THREE.Path === 'function' ? THREE.Path : THREE.Shape;
  const hole = traceRoundedRect(new PathCtor(), holeW, holeD, irIn);
  outer.holes?.push?.(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.001, h - 2 * b),
    bevelEnabled: hasBevel,
    bevelSegments: hasBevel ? Math.max(1, Math.round(bevelSegments)) : 0,
    bevelSize: hasBevel ? b : 0,
    bevelThickness: hasBevel ? b : 0,
    curveSegments: Math.max(4, Math.round(curveSegments)),
  });
  geo.center?.();
  if (horizontal) geo.rotateX?.(-Math.PI / 2);
  return geo;
}

export function latheProfile(THREE, points, {
  segments = 32,
  phiStart = 0,
  phiLength = Math.PI * 2,
  center = false,
} = {}) {
  const vecs = (Array.isArray(points) ? points : []).map((p) => {
    const r = Array.isArray(p) ? p[0] : p?.x;
    const y = Array.isArray(p) ? p[1] : p?.y;
    return new THREE.Vector2(Math.max(0, Number(r) || 0), Number(y) || 0);
  });
  const geo = new THREE.LatheGeometry(vecs, Math.max(3, Math.round(segments)), phiStart, phiLength);
  if (center) geo.center?.();
  if (!geo.attributes?.normal) geo.computeVertexNormals?.();
  return geo;
}

export function extrudeProfile(THREE, pointsOrShape, {
  depth = 0.1,
  bevel = 0.012,
  segments = 2,
  center = true,
  curveSegments,
} = {}) {
  let shape = pointsOrShape;
  if (Array.isArray(pointsOrShape)) {
    shape = new THREE.Shape();
    pointsOrShape.forEach((p, idx) => {
      const x = Number(Array.isArray(p) ? p[0] : p?.x) || 0;
      const y = Number(Array.isArray(p) ? p[1] : p?.y) || 0;
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    if (pointsOrShape.length > 2) shape.closePath?.();
  }
  const hasBevel = Boolean(bevel && bevel > 0);
  const segs = hasBevel ? Math.max(1, Math.round(segments)) : 0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth),
    bevelEnabled: hasBevel,
    bevelSegments: segs,
    bevelSize: hasBevel ? bevel : 0,
    bevelThickness: hasBevel ? bevel : 0,
    curveSegments: curveSegments ?? Math.max(4, Math.max(1, Math.round(segments)) * 3),
  });
  if (center) geo.center?.();
  geo.computeVertexNormals?.();
  return geo;
}

export function tubeArc(THREE, points, { radius = 0.03, tubular = 28, radial = 12, closed = false } = {}) {
  const pts = (Array.isArray(points) ? points : []).map((p) => {
    if (Array.isArray(p)) return new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0);
    if (p?.isVector3 && typeof p.clone === 'function') return p.clone();
    return new THREE.Vector3(Number(p?.x) || 0, Number(p?.y) || 0, Number(p?.z) || 0);
  });
  if (pts.length < 2) throw new Error('tubeArc requiere al menos 2 puntos');
  const curve = new THREE.CatmullRomCurve3(pts, closed);
  const geo = new THREE.TubeGeometry(
    curve,
    Math.max(2, Math.round(tubular)),
    Math.max(0.0005, radius),
    Math.max(3, Math.round(radial)),
    closed,
  );
  if (!geo.attributes?.normal) geo.computeVertexNormals?.();
  return geo;
}

function readVec3(val, fallback) {
  if (val == null) return fallback;
  if (typeof val === 'number') return [val, val, val];
  if (Array.isArray(val)) return [val[0] ?? fallback[0], val[1] ?? fallback[1], val[2] ?? fallback[2]];
  return [val.x ?? fallback[0], val.y ?? fallback[1], val.z ?? fallback[2]];
}

export function instanceTransforms(THREE, geometry, material, items, {
  partId = '',
  castShadow,
  receiveShadow,
} = {}) {
  const list = Array.isArray(items) ? items : [];
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  const dummy = new THREE.Object3D();
  const canColor = typeof mesh.setColorAt === 'function' && typeof THREE.Color === 'function';
  const hasAnyColor = canColor && list.some((it) => !Array.isArray(it) && it && it.color != null);
  for (let i = 0; i < list.length; i++) {
    const item = list[i] || {};
    let pos, rot, scale;
    if (Array.isArray(item)) {
      pos = [item[0] ?? 0, item[1] ?? 0, item[2] ?? 0];
      rot = [item[3] ?? 0, item[4] ?? 0, item[5] ?? 0];
      scale = item.length >= 9
        ? [item[6] ?? 1, item[7] ?? 1, item[8] ?? 1]
        : item.length >= 7
          ? [item[6] ?? 1, item[6] ?? 1, item[6] ?? 1]
          : [1, 1, 1];
    } else {
      pos = readVec3(item.pos, [0, 0, 0]);
      rot = readVec3(item.rot, [0, 0, 0]);
      scale = readVec3(item.scale, [1, 1, 1]);
    }
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.rotation.set(rot[0], rot[1], rot[2]);
    dummy.scale.set(scale[0], scale[1], scale[2]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, typeof dummy.matrix?.clone === 'function' ? dummy.matrix.clone() : dummy.matrix);
    if (hasAnyColor) {
      const col = (!Array.isArray(item) && item.color != null) ? item.color : 0xffffff;
      mesh.setColorAt(i, new THREE.Color(col));
    }
  }
  if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
  if (hasAnyColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  if (typeof castShadow === 'boolean') mesh.castShadow = castShadow;
  if (typeof receiveShadow === 'boolean') mesh.receiveShadow = receiveShadow;
  if (partId) {
    mesh.userData = mesh.userData || {};
    mesh.userData.partId = partId;
  }
  mesh.computeBoundingBox?.();
  mesh.computeBoundingSphere?.();
  return mesh;
}

function isSkippedBoundsNode(node, root) {
  for (let p = node; p; p = p.parent) {
    if (p.userData?.isContactShadow || p.userData?.skipPick) return true;
    if (p === root) break;
  }
  return false;
}

export function measureBounds(THREE, root, { includeShadow = false } = {}) {
  const empty = {
    valid: false,
    box: null,
    min: [0, 0, 0],
    max: [0, 0, 0],
    center: [0, 0, 0],
    size: [0, 0, 0],
    radius: 1,
  };
  if (!root || typeof THREE?.Box3 !== 'function' || typeof THREE?.Vector3 !== 'function') {
    return empty;
  }
  try {
    root.updateMatrixWorld?.(true);
    const box = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    let matched = false;
    if (typeof root.traverse === 'function') {
      root.traverse((n) => {
        if (!n || !n.isMesh || n.visible === false) return;
        if (!includeShadow && isSkippedBoundsNode(n, root)) return;
        if (n.isInstancedMesh && !n.boundingBox) n.computeBoundingBox?.();
        tmpBox.setFromObject(n);
        if (!tmpBox.isEmpty?.()) {
          box.union(tmpBox);
          matched = true;
        }
      });
    }
    if (!matched || box.isEmpty?.()) {
      box.setFromObject(root);
    }
    if (box.isEmpty?.()) return { ...empty, box };

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    let r = Math.hypot(size.x, size.y, size.z) * 0.5;
    if (typeof THREE.Sphere === 'function' && typeof box.getBoundingSphere === 'function') {
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      if (Number.isFinite(sphere.radius) && sphere.radius > 0) r = sphere.radius;
    }
    const min = [box.min.x, box.min.y, box.min.z];
    const max = [box.max.x, box.max.y, box.max.z];
    const c = [center.x, center.y, center.z];
    const sz = [size.x, size.y, size.z];
    if (!Number.isFinite(r) || r <= 0 || !c.every(Number.isFinite) || !min.every(Number.isFinite)) {
      return { ...empty, box };
    }
    return { valid: true, box, min, max, center: c, size: sz, radius: r };
  } catch {
    return empty;
  }
}

export function groundObject(THREE, root, y = 0, opts = {}) {
  const before = measureBounds(THREE, root, opts);
  if (!before.valid || !root?.position) {
    return { grounded: false, offsetY: 0, bounds: before };
  }
  const offsetY = (Number.isFinite(y) ? y : 0) - before.min[1];
  root.position.y = (root.position.y || 0) + offsetY;
  if (opts?.centerXZ) {
    root.position.x = (root.position.x || 0) - before.center[0];
    root.position.z = (root.position.z || 0) - before.center[2];
  }
  root.updateMatrixWorld?.(true);
  return { grounded: true, offsetY, bounds: measureBounds(THREE, root, opts) };
}

export function canvasTexture(THREE, width, height, drawFn, {
  srgb = true,
  repeat = null,
  anisotropy = 4,
  flipY,
} = {}) {
  if (
    typeof document === 'undefined' ||
    typeof THREE?.CanvasTexture !== 'function' ||
    typeof drawFn !== 'function'
  ) {
    return null;
  }
  const c = document.createElement?.('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.round(Number(width) || 256));
  c.height = Math.max(1, Math.round(Number(height) || 256));
  const ctx = c.getContext?.('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return null;
  try {
    drawFn(ctx, c.width, c.height);
  } catch {
    return null;
  }
  const tex = new THREE.CanvasTexture(c);
  if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat != null) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (Array.isArray(repeat)) tex.repeat?.set?.(repeat[0] ?? 1, repeat[1] ?? 1);
    else tex.repeat?.set?.(repeat, repeat);
  }
  if (typeof anisotropy === 'number' && anisotropy > 0) tex.anisotropy = anisotropy;
  if (typeof flipY === 'boolean') tex.flipY = flipY;
  tex.needsUpdate = true;
  return tex;
}

function hash2D(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, px, py, seed) {
  const fx = u * px;
  const fy = v * py;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const ix0 = ((x0 % px) + px) % px;
  const ix1 = (ix0 + 1) % px;
  const iy0 = ((y0 % py) + py) % py;
  const iy1 = (iy0 + 1) % py;
  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function surfaceTextures(THREE, {
  kind = 'grain',
  size = 128,
  repeat = 6,
  seed = 4219,
  anisotropy = 4,
} = {}) {
  if (typeof document === 'undefined' || typeof THREE?.CanvasTexture !== 'function') return null;
  const sz = Math.max(8, Math.round(Number(size) || 128));
  const c = document.createElement?.('canvas');
  if (!c) return null;
  c.width = c.height = sz;
  const g = c.getContext?.('2d');
  if (!g || typeof g.createImageData !== 'function' || typeof g.putImageData !== 'function') return null;
  const img = g.createImageData(sz, sz);
  const baseSeed = ((Math.abs(Math.round(Number(seed) || 4219)) % 2147483646) || 1);
  const s1 = baseSeed;
  const s2 = (baseSeed * 48271) % 2147483647;
  const s3 = (s2 * 16807) % 2147483647;

  let weaveCells = Math.max(4, Math.round(sz / 8));
  if (weaveCells % 2 !== 0) weaveCells++;
  const cellSize = sz / weaveCells;

  let pebbleCells = 0;
  let pebblePts = null;
  if (kind === 'leather') {
    pebbleCells = Math.max(5, Math.min(18, Math.round(sz / 7)));
    pebblePts = new Float32Array(pebbleCells * pebbleCells * 3);
    for (let cy = 0; cy < pebbleCells; cy++) {
      for (let cx = 0; cx < pebbleCells; cx++) {
        const idx = (cy * pebbleCells + cx) * 3;
        pebblePts[idx] = cx + 0.14 + 0.72 * hash2D(cx, cy, s1);
        pebblePts[idx + 1] = cy + 0.14 + 0.72 * hash2D(cx, cy, s2);
        pebblePts[idx + 2] = hash2D(cx, cy, s3);
      }
    }
  }

  const p1 = Math.max(4, Math.round(sz / 8));
  const p2 = Math.max(8, Math.round(sz / 4));
  const by1 = Math.max(8, Math.round(sz * 0.25));
  const by2 = Math.max(16, Math.round(sz * 0.5));
  const by3 = Math.max(24, Math.round(sz * 0.75));
  const knurlFreq = Math.max(4, Math.round(sz / 12));

  for (let y = 0; y < sz; y++) {
    const vNorm = y / sz;
    for (let x = 0; x < sz; x++) {
      const uNorm = x / sz;
      const i = (y * sz + x) * 4;
      let val;
      if (kind === 'brushed') {
        const streak =
          0.44 * tileNoise(uNorm, vNorm, 2, by1, s1) +
          0.36 * tileNoise(uNorm, vNorm, 5, by2, s2) +
          0.20 * tileNoise(uNorm, vNorm, 10, by3, s3);
        val = 74 + streak * 116;
      } else if (kind === 'weave') {
        const gx = x / cellSize;
        const gy = y / cellSize;
        const bx = Math.floor(gx);
        const by = Math.floor(gy);
        const lx = gx - bx;
        const ly = gy - by;
        const over = ((bx + by) & 1) === 0;
        const across = over ? ly : lx;
        const along = over ? lx : ly;
        const fiber = 0.5 + 0.5 * Math.sin(Math.PI * 6 * across);
        const ridge = Math.sin(Math.PI * across) * (0.62 + 0.38 * Math.sin(Math.PI * along));
        const micro = hash2D(x, y, s3) - 0.5;
        val = 66 + ridge * 118 + fiber * 12 + micro * 10;
      } else if (kind === 'wood') {
        const warp =
          0.65 * tileNoise(uNorm, vNorm, 3, 2, s1) +
          0.35 * tileNoise(uNorm, vNorm, 6, 4, s2);
        const ringPhase = (uNorm * 7 + warp * 1.45) * Math.PI * 2;
        const ring = Math.pow(0.5 + 0.5 * Math.sin(ringPhase), 0.7);
        const fineGrain = tileNoise(uNorm, vNorm, p2, 3, s2);
        const poreRaw = tileNoise(uNorm, vNorm, p2, Math.max(4, Math.round(sz / 10)), s3);
        const pore = poreRaw < 0.16 ? (0.16 - poreRaw) * 2.4 : 0;
        val = 76 + ring * 94 + fineGrain * 26 - pore * 58;
      } else if (kind === 'leather') {
        const gx = uNorm * pebbleCells;
        const gy = vNorm * pebbleCells;
        const bx = Math.floor(gx);
        const by = Math.floor(gy);
        let d1 = 99;
        let d2 = 99;
        let tone = 0.5;
        for (let oy = -1; oy <= 1; oy++) {
          const ncy = ((by + oy) % pebbleCells + pebbleCells) % pebbleCells;
          const wrapY = by + oy - ncy;
          for (let ox = -1; ox <= 1; ox++) {
            const ncx = ((bx + ox) % pebbleCells + pebbleCells) % pebbleCells;
            const wrapX = bx + ox - ncx;
            const idx = (ncy * pebbleCells + ncx) * 3;
            const dx = (pebblePts[idx] + wrapX) - gx;
            const dy = (pebblePts[idx + 1] + wrapY) - gy;
            const dist = Math.hypot(dx, dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
              tone = pebblePts[idx + 2];
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
        const edge = clamp((d2 - d1) * 2.15, 0, 1);
        const dome = edge * edge * (3 - 2 * edge);
        const micro = tileNoise(uNorm, vNorm, p2, p2, s3) - 0.5;
        val = 58 + dome * (114 + tone * 28) + micro * 14;
      } else if (kind === 'knurl') {
        const a = ((uNorm + vNorm) * knurlFreq) % 1;
        const b = (((uNorm - vNorm) * knurlFreq) % 1 + 1) % 1;
        const ta = 1 - 2 * Math.abs(a - 0.5);
        const tb = 1 - 2 * Math.abs(b - 0.5);
        const pyramid = Math.min(1, Math.min(ta, tb) * 1.28);
        const micro = (hash2D(x, y, s3) - 0.5) * 10;
        val = 52 + pyramid * 156 + micro;
      } else if (kind === 'anodized') {
        const n =
          0.30 * tileNoise(uNorm, vNorm, p1, p1, s1) +
          0.42 * tileNoise(uNorm, vNorm, p2, p2, s2) +
          0.28 * hash2D(x, y, s3);
        val = 96 + n * 68;
      } else {
        const n =
          0.44 * tileNoise(uNorm, vNorm, p1, p1, s1) +
          0.34 * tileNoise(uNorm, vNorm, p2, p2, s2) +
          0.22 * hash2D(x, y, s3);
        val = 82 + n * 96;
      }
      const vByte = clamp(Math.round(val), 0, 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = vByte;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat?.set?.(repeat, repeat);
  if (typeof anisotropy === 'number' && anisotropy > 0) tex.anisotropy = anisotropy;
  return tex;
}

const PBR_PRESETS = {
  leather: {
    physical: true,
    params: {
      color: 0x4a3228, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.9,
      sheen: 0.28, sheenRoughness: 0.62, sheenColor: 0x7b5b49,
    },
    fallbackParams: { color: 0x4a3228, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.9 },
    tex: { kind: 'leather', repeat: 6, bumpScale: 0.016, seed: 4219 },
  },
  brushedMetal: {
    params: { color: 0xc8ccd2, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.15 },
    tex: { kind: 'brushed', repeat: 5, bumpScale: 0.008, seed: 7331 },
  },
  anodized: {
    params: { color: 0x2b313a, roughness: 0.34, metalness: 0.82, envMapIntensity: 1.05 },
    tex: { kind: 'anodized', repeat: 10, bumpScale: 0.005, seed: 5171 },
  },
  mattePlastic: {
    params: { color: 0xd8d5ce, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.85 },
    tex: { kind: 'grain', repeat: 9, bumpScale: 0.006, seed: 6143 },
  },
  ceramic: {
    physical: true,
    params: {
      color: 0xebe6dc, roughness: 0.18, metalness: 0.02, envMapIntensity: 1.1,
      clearcoat: 0.65, clearcoatRoughness: 0.12,
    },
    fallbackParams: { color: 0xebe6dc, roughness: 0.18, metalness: 0.02, envMapIntensity: 1.1 },
    tex: { kind: 'grain', repeat: 6, bumpScale: 0.0025, seed: 8297 },
  },
  wood: {
    physical: true,
    params: {
      color: 0x8a5e3c, roughness: 0.56, metalness: 0.02, envMapIntensity: 0.85,
      clearcoat: 0.28, clearcoatRoughness: 0.34,
    },
    fallbackParams: { color: 0x8a5e3c, roughness: 0.66, metalness: 0.02, envMapIntensity: 0.8 },
    tex: { kind: 'wood', repeat: 3, bumpScale: 0.014, seed: 3581 },
  },
  fabric: {
    physical: true,
    params: {
      color: 0x46515c, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.65,
      sheen: 0.65, sheenRoughness: 0.72, sheenColor: 0x9aa6b2,
    },
    fallbackParams: { color: 0x46515c, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.65 },
    tex: { kind: 'weave', repeat: 10, bumpScale: 0.022, seed: 9127 },
  },
  glass: {
    physical: true,
    params: {
      color: 0xf4f8fc, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.25,
      transmission: 0.92, ior: 1.5, thickness: 0.25, opacity: 1, transparent: false,
    },
    fallbackParams: {
      color: 0xf4f8fc, roughness: 0.08, metalness: 0.05, envMapIntensity: 1.25,
      opacity: 0.35, transparent: true,
    },
    tex: null,
  },
  rubber: {
    params: { color: 0x22252a, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.65 },
    tex: { kind: 'grain', repeat: 12, bumpScale: 0.012, seed: 2749 },
  },
};

export function pbrMaterial(THREE, preset = 'mattePlastic', overrides = {}) {
  const key = Object.prototype.hasOwnProperty.call(PBR_PRESETS, preset) ? preset : 'mattePlastic';
  const spec = PBR_PRESETS[key];
  const { texture = true, repeat, size, seed, kind, anisotropy, ...matOverrides } = overrides || {};
  const autoRoughnessMap = matOverrides.roughnessMap === true;
  if (autoRoughnessMap) delete matOverrides.roughnessMap;
  const usePhysical = Boolean(spec.physical && typeof THREE.MeshPhysicalMaterial === 'function');
  const base = usePhysical ? spec.params : (spec.fallbackParams || spec.params);
  const params = { ...base, ...matOverrides };

  let generatedTex = null;
  if (texture !== false && spec.tex && (params.bumpMap === undefined || autoRoughnessMap) && typeof document !== 'undefined') {
    generatedTex = surfaceTextures(THREE, {
      kind: kind ?? spec.tex.kind,
      size: size ?? 128,
      repeat: repeat ?? spec.tex.repeat,
      seed: seed ?? spec.tex.seed,
      anisotropy: anisotropy ?? 4,
    });
    if (generatedTex) {
      if (params.bumpMap === undefined) {
        params.bumpMap = generatedTex;
        if (params.bumpScale === undefined) params.bumpScale = spec.tex.bumpScale;
      }
      if (autoRoughnessMap) {
        params.roughnessMap = generatedTex;
      }
    }
  }

  const Ctor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new Ctor(params);
  if (mat && typeof mat === 'object') {
    mat.userData = mat.userData || {};
    mat.userData.preset = key;
  }
  return mat;
}

function parseRgbColor(color, fallback = [18, 20, 24]) {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  }
  if (typeof color === 'string') {
    const trimmed = color.trim();
    const hex6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
    if (hex6) {
      const n = parseInt(hex6[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const hex3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
    if (hex3) {
      const s = hex3[1];
      return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
    }
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
    if (rgb) {
      return [clamp(Number(rgb[1]), 0, 255), clamp(Number(rgb[2]), 0, 255), clamp(Number(rgb[3]), 0, 255)];
    }
  }
  return fallback;
}

export function contactShadow(THREE, width = 3, depth = 3, y = -0.02, opacity = 0.85, opts = {}) {
  let posY = y;
  let alphaOp = opacity;
  let cfg = opts || {};
  if (y && typeof y === 'object') {
    cfg = y;
    posY = cfg.y ?? -0.02;
    alphaOp = cfg.opacity ?? 0.85;
  }
  const shape = cfg.shape === 'roundedRect' ? 'roundedRect' : 'radial';
  const umbra = clamp(Number.isFinite(cfg.umbra) ? cfg.umbra : 0.42, 0.05, 1);
  const softness = clamp(Number.isFinite(cfg.softness) ? cfg.softness : 0.55, 0.1, 1);
  const cornerRadius = clamp(Number.isFinite(cfg.radius) ? cfg.radius : 0.22, 0.04, 0.46);
  const [cr, cg, cb] = parseRgbColor(cfg.color, [18, 20, 24]);
  const s = clamp(Math.round(Number(cfg.size) || 128), 32, 512);

  let map = null;
  if (typeof document !== 'undefined' && typeof THREE?.CanvasTexture === 'function') {
    const c = document.createElement?.('canvas');
    if (c) {
      c.width = c.height = s;
      const g = c.getContext?.('2d');
      if (g && typeof g.createImageData === 'function' && typeof g.putImageData === 'function') {
        const img = g.createImageData(s, s);
        const umbraSigma = 0.20 + softness * 0.14;
        const penumbraSigma = 0.34 + softness * 0.20;
        const bx = 0.52;
        const by = 0.52;
        const rCorner = Math.min(cornerRadius, bx * 0.85, by * 0.85);
        for (let py = 0; py < s; py++) {
          const ny = ((py + 0.5) / s) * 2 - 1;
          for (let px = 0; px < s; px++) {
            const nx = ((px + 0.5) / s) * 2 - 1;
            const i = (py * s + px) * 4;
            let a = 0;
            if (shape === 'roundedRect') {
              const qx = Math.abs(nx) - (bx - rCorner);
              const qy = Math.abs(ny) - (by - rCorner);
              const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rCorner;
              const edgeDist = Math.max(0, sd);
              const core = sd <= 0
                ? umbra * (0.86 + 0.14 * clamp(-sd / 0.28, 0, 1))
                : umbra * 0.86 * Math.exp(-(edgeDist * edgeDist) / (2 * (umbraSigma * 0.65) ** 2));
              const haloT = clamp(1 - edgeDist / (0.42 + softness * 0.12), 0, 1);
              const halo = umbra * 0.42 * haloT * haloT * (3 - 2 * haloT);
              const borderFade = clamp((0.99 - Math.max(Math.abs(nx), Math.abs(ny))) / 0.16, 0, 1);
              a = clamp((core + halo * (sd <= 0 ? 0.35 : 1)) * borderFade, 0, 1);
            } else {
              const d = Math.hypot(nx, ny);
              const core = umbra * Math.exp(-(d * d) / (2 * umbraSigma * umbraSigma));
              const haloT = clamp(1 - d / 0.98, 0, 1);
              const halo = umbra * 0.46 * Math.exp(-(d * d) / (2 * penumbraSigma * penumbraSigma)) * haloT * haloT * (3 - 2 * haloT);
              const borderFade = clamp((0.99 - d) / 0.16, 0, 1);
              a = clamp((core + halo) * borderFade, 0, 1);
            }
            img.data[i] = cr;
            img.data[i + 1] = cg;
            img.data[i + 2] = cb;
            img.data[i + 3] = Math.round(a * 255);
          }
        }
        g.putImageData(img, 0, 0);
        map = new THREE.CanvasTexture(c);
        if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
      } else if (g && typeof g.createRadialGradient === 'function' && typeof g.fillRect === 'function') {
        const grad = g.createRadialGradient(s / 2, s / 2, s * 0.06, s / 2, s / 2, s * 0.48);
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${umbra.toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${cr}, ${cg}, ${cb}, ${(umbra * 0.42).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, s, s);
        map = new THREE.CanvasTexture(c);
        if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
      }
    }
  }

  const mat = new THREE.MeshBasicMaterial({
    color: map ? 0xffffff : 0x000000,
    map,
    transparent: true,
    opacity: map ? alphaOp : 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const geo = new THREE.PlaneGeometry(width, depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = posY;
  mesh.renderOrder = -1;
  mesh.userData.skipPick = true;
  mesh.userData.isContactShadow = true;

  let disposed = false;
  return {
    mesh,
    mat,
    dispose() {
      if (disposed) return;
      disposed = true;
      geo.dispose?.();
      mat.dispose?.();
      map?.dispose?.();
    },
  };
}

function resolveToneMapping(THREE, toneMapping = 'agx') {
  if (typeof toneMapping === 'number') return toneMapping;
  const mode = typeof toneMapping === 'string' ? toneMapping.toLowerCase() : 'agx';
  if (mode === 'aces' || mode === 'acesfilmic') return THREE.ACESFilmicToneMapping;
  if (mode === 'neutral') return THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  if (mode === 'none') return THREE.NoToneMapping ?? 0;
  return THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
}

const MATERIAL_TEXTURE_KEYS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'displacementMap',
  'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap',
  'specularIntensityMap', 'specularColorMap', 'iridescenceMap', 'iridescenceThicknessMap',
  'anisotropyMap',
];

export function disposeObject(root) {
  const counts = { geometries: 0, materials: 0, textures: 0, instanced: 0 };
  if (!root) return counts;

  const seen = new Set();
  const disposeTexture = (tex) => {
    if (!tex || typeof tex !== 'object' || seen.has(tex)) return;
    if (typeof tex.dispose === 'function') {
      seen.add(tex);
      tex.dispose();
      counts.textures++;
    }
  };
  const disposeMaterial = (mat) => {
    if (!mat || typeof mat !== 'object' || seen.has(mat)) return;
    seen.add(mat);
    for (const key of MATERIAL_TEXTURE_KEYS) {
      disposeTexture(mat[key]);
    }
    for (const [key, val] of Object.entries(mat)) {
      if (key === 'envMap') continue;
      if (val && typeof val === 'object' && val.isTexture) {
        disposeTexture(val);
      }
    }
    if (typeof mat.dispose === 'function') {
      mat.dispose();
      counts.materials++;
    }
  };
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.isInstancedMesh && !seen.has(node) && typeof node.dispose === 'function') {
      seen.add(node);
      node.dispose();
      counts.instanced++;
    }
    const geo = node.geometry;
    if (geo && !seen.has(geo) && typeof geo.dispose === 'function') {
      seen.add(geo);
      geo.dispose();
      counts.geometries++;
    }
    const mat = node.material;
    if (Array.isArray(mat)) {
      for (const item of mat) disposeMaterial(item);
    } else if (mat) {
      disposeMaterial(mat);
    }
  };

  if (typeof root.traverse === 'function') {
    root.traverse(visit);
  } else {
    const visitedNodes = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || visitedNodes.has(node)) return;
      visitedNodes.add(node);
      visit(node);
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    };
    walk(root);
  }
  return counts;
}

export function renderStats(renderer) {
  const info = renderer?.info;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const programs = Array.isArray(info?.programs) ? info.programs.length : num(info?.programs);
  return {
    calls: num(info?.render?.calls),
    triangles: num(info?.render?.triangles),
    geometries: num(info?.memory?.geometries),
    textures: num(info?.memory?.textures),
    programs,
  };
}

export function createStudioEnvironment(THREE, renderer, {
  preset = 'softbox',
  intensity = 1,
  blur = 0.04,
} = {}) {
  if (
    !THREE ||
    !renderer ||
    typeof THREE.PMREMGenerator !== 'function' ||
    typeof THREE.Scene !== 'function' ||
    typeof THREE.Mesh !== 'function' ||
    typeof THREE.PlaneGeometry !== 'function' ||
    typeof THREE.MeshBasicMaterial !== 'function'
  ) {
    return null;
  }

  const palettes = {
    softbox: {
      bg: 0x161920,
      panels: [
        { pos: [0, 5.2, 0.5], rot: [Math.PI / 2, 0, 0], size: [6.5, 4.2], color: 0xffffff, gain: 2.2 },
        { pos: [-5.5, 2.2, 3.2], rot: [0, Math.PI / 3, 0], size: [3.2, 5.4], color: 0xfff3e2, gain: 2.6 },
        { pos: [5.8, 1.8, -1.8], rot: [0, -Math.PI * 0.62, 0], size: [4.0, 4.6], color: 0xdce9ff, gain: 1.45 },
        { pos: [0.4, 2.4, -5.8], rot: [0, 0, 0], size: [7.2, 1.3], color: 0xf4f8ff, gain: 2.1 },
        { pos: [0, -4.4, 0], rot: [-Math.PI / 2, 0, 0], size: [10, 10], color: 0x3b3e46, gain: 0.45 },
      ],
    },
    warm: {
      bg: 0x1a1614,
      panels: [
        { pos: [0, 5.0, 0.4], rot: [Math.PI / 2, 0, 0], size: [6.0, 4.0], color: 0xfff6e8, gain: 2.0 },
        { pos: [-5.4, 2.0, 3.0], rot: [0, Math.PI / 3, 0], size: [3.4, 5.2], color: 0xffdfb8, gain: 2.8 },
        { pos: [5.6, 1.9, -2.0], rot: [0, -Math.PI * 0.6, 0], size: [3.8, 4.4], color: 0xcfe0f8, gain: 1.25 },
        { pos: [0.2, 2.2, -5.6], rot: [0, 0, 0], size: [6.8, 1.1], color: 0xffe8cc, gain: 1.9 },
        { pos: [0, -4.4, 0], rot: [-Math.PI / 2, 0, 0], size: [10, 10], color: 0x453a32, gain: 0.5 },
      ],
    },
    dramatic: {
      bg: 0x0b0d12,
      panels: [
        { pos: [0, 5.4, -0.4], rot: [Math.PI / 2, 0, 0], size: [5.5, 1.8], color: 0xf5f8ff, gain: 2.8 },
        { pos: [-5.6, 2.0, 2.6], rot: [0, Math.PI / 3, 0], size: [1.8, 5.6], color: 0xfff1dc, gain: 3.1 },
        { pos: [5.6, 1.6, -2.4], rot: [0, -Math.PI * 0.62, 0], size: [2.0, 4.8], color: 0xc2d9ff, gain: 1.5 },
        { pos: [0, 2.6, -5.8], rot: [0, 0, 0], size: [6.4, 0.9], color: 0xffffff, gain: 2.6 },
        { pos: [0, -4.4, 0], rot: [-Math.PI / 2, 0, 0], size: [10, 10], color: 0x22262e, gain: 0.3 },
      ],
    },
  };

  const spec = palettes[preset] || palettes.softbox;
  const envScene = new THREE.Scene();
  if (typeof THREE.Color === 'function') {
    envScene.background = new THREE.Color(spec.bg);
  }
  const scale = Number.isFinite(intensity) && intensity > 0 ? intensity : 1;
  for (const p of spec.panels) {
    const matCfg = { color: p.color };
    if (THREE.DoubleSide !== undefined) matCfg.side = THREE.DoubleSide;
    const mat = new THREE.MeshBasicMaterial(matCfg);
    if (mat.color && typeof mat.color.multiplyScalar === 'function') {
      mat.color.multiplyScalar(p.gain * scale);
    }
    const geo = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position?.set?.(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation?.set?.(p.rot[0], p.rot[1], p.rot[2]);
    envScene.add?.(mesh);
  }

  let pmrem = null;
  let target = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    target = pmrem.fromScene(envScene, blur);
  } catch {
    target = null;
  } finally {
    disposeObject(envScene);
    pmrem?.dispose?.();
  }
  return target;
}

export function createStudio(THREE, canvas, {
  RoomEnvironment = null,
  exposure = 1.06,
  fov = 34,
  toneMapping = 'agx',
  keyColor = 0xffffff,
  fillColor = 0xe4ecfa,
  rimColor = 0xffffff,
  shadows = false,
  environment = true,
  envPreset = 'softbox',
  onContextLost = null,
  onContextRestored = null,
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
  renderer.toneMapping = resolveToneMapping(THREE, toneMapping);
  renderer.toneMappingExposure = exposure;
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows && renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1.5, 0.1, 60);
  let envTarget = null;
  if (RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    room.dispose?.();
    pmrem.dispose();
  } else if (environment !== false) {
    envTarget = createStudioEnvironment(THREE, renderer, { preset: envPreset });
    if (envTarget?.texture) scene.environment = envTarget.texture;
  }

  const key = new THREE.DirectionalLight(keyColor, 1.85); key.position.set(-4.5, 6.2, 3.8);
  const fill = new THREE.DirectionalLight(fillColor, 0.85); fill.position.set(4.8, 3.0, -3.5);
  const rim = new THREE.DirectionalLight(rimColor, 0.95); rim.position.set(0.4, 2.4, -5.5);
  if (shadows) {
    key.castShadow = true;
    if (key.shadow) {
      key.shadow.mapSize?.set?.(1024, 1024);
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      if (key.shadow.camera) {
        key.shadow.camera.near = 0.5;
        key.shadow.camera.far = 20;
        key.shadow.camera.left = -3.2;
        key.shadow.camera.right = 3.2;
        key.shadow.camera.top = 3.2;
        key.shadow.camera.bottom = -3.2;
      }
    }
  }
  scene.add(key, fill, rim);

  const onLost = (e) => { e?.preventDefault?.(); onContextLost?.(e); };
  const onRestored = (e) => { onContextRestored?.(e); };
  canvas.addEventListener?.('webglcontextlost', onLost, { passive: false });
  canvas.addEventListener?.('webglcontextrestored', onRestored, { passive: true });

  function resize() {
    const w = Math.max(1, canvas.clientWidth || canvas.width || 1);
    const h = Math.max(1, canvas.clientHeight || canvas.height || 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener?.('webglcontextlost', onLost);
    canvas.removeEventListener?.('webglcontextrestored', onRestored);
    if (scene) scene.environment = null;
    envTarget?.dispose?.();
    envTarget = null;
    renderer.dispose?.();
  }
  return { renderer, scene, camera, lights: { key, fill, rim }, resize, dispose };
}

function defaultPartPicker(THREE, canvas, camera, root) {
  if (typeof THREE.Raycaster !== 'function' || typeof THREE.Vector2 !== 'function' || !root) return null;
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  return (x, y) => {
    const r = canvas.getBoundingClientRect?.();
    if (!r || !r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    point.set((2 * (x - r.left)) / r.width - 1, 1 - (2 * (y - r.top)) / r.height);
    if (ray.layers && camera.layers) ray.layers.mask = camera.layers.mask;
    ray.setFromCamera(point, camera);
    const hits = ray.intersectObject(root, true) || [];
    return hits.find(({ object, face }) => {
      for (let n = object; n; n = n.parent) if (n.visible === false || n.userData?.skipPick) return false;
      const m = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
      return m?.visible !== false && m?.opacity !== 0;
    }) ?? null;
  };
}

function findPartId(object) {
  for (let n = object; n; n = n.parent) {
    if (n.userData?.partId) return n.userData.partId;
  }
  return null;
}

function findNodeByPartId(root, partId) {
  if (!root || !partId) return null;
  let found = null;
  if (typeof root.traverse === 'function') {
    root.traverse((n) => {
      if (!found && n?.userData?.partId === partId) found = n;
    });
  } else if (root.userData?.partId === partId) {
    found = root;
  }
  return found;
}

export function createOrbitViewer(THREE, canvas, model, {
  RoomEnvironment = null,
  fov = 32,
  exposure = 1.08,
  toneMapping = 'agx',
  margin = 1.15,
  autoRotate = true,
  resumeSpinDelay = 0,
  shadows = false,
  environment = true,
  envPreset = 'softbox',
  onPartSelect = null,
  onFallback = null,
  onContextRestored = null,
  partPickerFn = null,
  onTapFn = null,
  minZoom = 0.55,
  maxZoom = 1.95,
  minEl = -0.35,
  maxEl = 1.15,
  spinSpeed = 0.28,
  initialAz = 0.55,
  initialEl = 0.28,
  motion = null,
  raf = null,
  caf = null,
  now = null,
} = {}) {
  const noopState = () => ({
    az: initialAz, el: initialEl, zoom: 1, target: [0, 0, 0],
    paused: true, spin: false, reduced: false, inView: false,
  });
  const makeFallbackHandle = (reason) => {
    onFallback?.({ reason });
    return {
      ok: false,
      studio: null,
      setPose() {},
      zoomBy() { return 1; },
      setSpin() {},
      pause() {},
      reset() {},
      refit() { return null; },
      focusOn() { return null; },
      render() {},
      resize() {},
      state: noopState,
      dispose() {},
    };
  };

  if (!THREE || !canvas) return makeFallbackHandle('no-canvas');

  let disposed = false;
  let paused = false;
  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let frameId = 0;
  let activeModel = model;
  let spinHold = false;
  let spinResumeTimer = null;
  const spinDelayMs = Number.isFinite(resumeSpinDelay) && resumeSpinDelay > 0 ? resumeSpinDelay : 0;

  const reqFrame = raf || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const cancelFrame = caf || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);
  const getNow = now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

  function clearSpinTimer() {
    if (spinResumeTimer !== null) {
      clearTimeout(spinResumeTimer);
      spinResumeTimer = null;
    }
    spinHold = false;
  }

  function cancelLoop() {
    if (frameId && cancelFrame) cancelFrame(frameId);
    frameId = 0;
  }

  const studio = createStudio(THREE, canvas, {
    RoomEnvironment,
    exposure,
    fov,
    toneMapping,
    shadows,
    environment,
    envPreset,
    onContextLost: () => {
      paused = true;
      cancelLoop();
      clearSpinTimer();
      onFallback?.({ reason: 'context-lost' });
    },
    onContextRestored: (e) => {
      if (disposed) return;
      paused = false;
      resize();
      if ((spin && !isReduced() && !spinHold) || !isSettled()) schedule();
      onContextRestored?.(e);
    },
  });
  if (!studio) return makeFallbackHandle('webgl-unavailable');

  if (activeModel) studio.scene.add?.(activeModel);

  // Measure bounds excluding contactShadow / skipPick planes for accurate fitDistance framing
  let radius = 1;
  let baseTarget = [0, 0, 0];
  function applyMeasuredBounds(targetObj) {
    const b = measureBounds(THREE, targetObj, { includeShadow: false });
    if (b.valid) {
      radius = Math.max(0.1, b.radius);
      baseTarget = [...b.center];
      return true;
    }
    return false;
  }
  applyMeasuredBounds(activeModel);

  const initialPose = {
    az: initialAz,
    el: clamp(initialEl, minEl, maxEl),
    zoom: 1,
    target: [...baseTarget],
  };

  let curAz = initialPose.az, targetAz = initialPose.az;
  let curEl = initialPose.el, targetEl = initialPose.el;
  let curZoom = initialPose.zoom, targetZoom = initialPose.zoom;
  let curTarget = [...initialPose.target], targetTarget = [...initialPose.target];
  let spin = Boolean(autoRotate);
  let lastTime = 0;

  const motionQuery = motion || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')) || null;
  const isReduced = () => Boolean(motionQuery?.matches);

  if (canvas.style) canvas.style.touchAction = 'pan-y pinch-zoom';
  if (typeof canvas.hasAttribute === 'function' && typeof canvas.setAttribute === 'function' && !canvas.hasAttribute('tabindex')) {
    canvas.setAttribute('tabindex', '0');
  }

  function applyCamera() {
    const aspect = studio.camera.aspect || 1.5;
    const baseDist = fitDistance(radius, aspect, fov, margin);
    const dist = baseDist * clamp(curZoom, minZoom, maxZoom);
    const cosEl = Math.cos(curEl);
    const [tx, ty, tz] = curTarget;
    studio.camera.position?.set?.(
      tx + dist * cosEl * Math.sin(curAz),
      ty + dist * Math.sin(curEl),
      tz + dist * cosEl * Math.cos(curAz),
    );
    studio.camera.lookAt?.(tx, ty, tz);
  }

  function renderFrame() {
    if (disposed) return;
    applyCamera();
    studio.renderer.render?.(studio.scene, studio.camera);
  }

  function updateFrustum() {
    const baseDist = fitDistance(radius, studio.camera.aspect || 1.5, fov, margin);
    if (typeof studio.camera.near === 'number') studio.camera.near = Math.max(0.01, radius * 0.02);
    if (typeof studio.camera.far === 'number') studio.camera.far = Math.max(60, baseDist * 12);
    studio.camera.updateProjectionMatrix?.();
  }

  function resize() {
    if (disposed) return;
    studio.resize();
    updateFrustum();
    renderFrame();
  }

  function isSettled() {
    return (
      Math.abs(targetAz - curAz) < 1e-4 &&
      Math.abs(targetEl - curEl) < 1e-4 &&
      Math.abs(targetZoom - curZoom) < 1e-4 &&
      Math.abs(targetTarget[0] - curTarget[0]) < 1e-4 &&
      Math.abs(targetTarget[1] - curTarget[1]) < 1e-4 &&
      Math.abs(targetTarget[2] - curTarget[2]) < 1e-4
    );
  }

  function snapToTarget() {
    curAz = targetAz;
    curEl = targetEl;
    curZoom = targetZoom;
    curTarget = [...targetTarget];
  }

  function schedule() {
    if (disposed || paused || !inView || !tabVisible || frameId || !reqFrame) return;
    frameId = reqFrame(step);
  }

  function noteUserInteraction() {
    if (!spinDelayMs || !spin || disposed) return;
    spinHold = true;
    if (spinResumeTimer !== null) clearTimeout(spinResumeTimer);
    spinResumeTimer = setTimeout(() => {
      spinResumeTimer = null;
      spinHold = false;
      if (!disposed && spin && !paused && inView && tabVisible && !isReduced()) {
        lastTime = 0;
        schedule();
      }
    }, spinDelayMs);
  }

  let dragging = false;
  let pointerId = null;
  let dragMode = 'idle';
  let startX = 0, startY = 0, lastX = 0, lastY = 0;
  let moved = false;

  function step(ts) {
    frameId = 0;
    if (disposed || paused || !inView || !tabVisible) { lastTime = 0; return; }
    const nowMs = typeof ts === 'number' ? ts : getNow();
    const dt = lastTime ? clamp((nowMs - lastTime) / 1000, 0.001, 0.08) : 1 / 60;
    lastTime = nowMs;

    const reduced = isReduced();
    if (spin && !spinHold && !dragging && !reduced) {
      targetAz += spinSpeed * dt;
    }

    if (reduced) {
      snapToTarget();
    } else {
      const k = 1 - Math.exp(-10 * dt);
      curAz += (targetAz - curAz) * k;
      curEl += (targetEl - curEl) * k;
      curZoom += (targetZoom - curZoom) * k;
      curTarget[0] += (targetTarget[0] - curTarget[0]) * k;
      curTarget[1] += (targetTarget[1] - curTarget[1]) * k;
      curTarget[2] += (targetTarget[2] - curTarget[2]) * k;
      if (isSettled()) snapToTarget();
    }

    renderFrame();

    if ((spin && !spinHold && !reduced) || dragging || !isSettled()) {
      schedule();
    } else {
      lastTime = 0;
    }
  }

  const makePicker = (targetObj) => (onPartSelect
    ? (typeof partPickerFn === 'function'
      ? partPickerFn(THREE, canvas, studio.camera, targetObj)
      : defaultPartPicker(THREE, canvas, studio.camera, targetObj))
    : null);
  let picker = makePicker(activeModel);

  function handleTap(e) {
    if (disposed || !onPartSelect || !picker) return;
    const hit = picker(e.clientX, e.clientY);
    onPartSelect(hit ? findPartId(hit.object) : null, hit, e);
  }

  const stopTap = onPartSelect && typeof onTapFn === 'function' ? onTapFn(canvas, handleTap) : null;

  let captured = false;

  function capturePointer(id) {
    if (captured || id == null) return;
    try {
      if (typeof canvas.setPointerCapture === 'function') {
        canvas.setPointerCapture(id);
        captured = true;
      }
    } catch {
      captured = false;
    }
  }

  function releasePointer(id) {
    if (!captured || id == null) return;
    captured = false;
    try {
      canvas.releasePointerCapture?.(id);
    } catch {
      // Ignore if pointer already released
    }
  }

  function onPointerDown(e) {
    if (e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;
    dragging = true;
    pointerId = e.pointerId ?? 0;
    dragMode = e.pointerType === 'touch' ? 'pending' : 'orbit';
    startX = lastX = e.clientX ?? 0;
    startY = lastY = e.clientY ?? 0;
    moved = false;
    if (dragMode === 'orbit') capturePointer(pointerId);
  }

  function onPointerMove(e) {
    if (!dragging || (e.pointerId ?? 0) !== pointerId) return;
    const x = e.clientX ?? 0;
    const y = e.clientY ?? 0;
    const totalDx = x - startX;
    const totalDy = y - startY;
    if (dragMode === 'pending') {
      if (Math.hypot(totalDx, totalDy) < 6) return;
      if (Math.abs(totalDy) > Math.abs(totalDx)) {
        dragging = false;
        pointerId = null;
        dragMode = 'idle';
        return;
      }
      dragMode = 'orbit';
      capturePointer(pointerId);
    }
    if (Math.hypot(totalDx, totalDy) > 6) moved = true;
    const dx = x - lastX;
    const dy = y - lastY;
    lastX = x;
    lastY = y;
    noteUserInteraction();
    targetAz -= dx * 0.0085;
    targetEl = clamp(targetEl + dy * 0.006, minEl, maxEl);
    if (isReduced()) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
  }

  function onPointerEnd(e) {
    if (!dragging) return;
    if (e?.type === 'pointerleave' && captured) return;
    if (e?.pointerId !== undefined && e.pointerId !== pointerId) return;
    const shouldTap = e?.type === 'pointerup' && !moved && onPartSelect && !stopTap;
    const activeId = pointerId;
    dragging = false;
    pointerId = null;
    dragMode = 'idle';
    releasePointer(activeId);
    if (moved) noteUserInteraction();
    if (shouldTap) handleTap(e);
  }

  function onWheel(e) {
    if (!(e?.ctrlKey || e?.metaKey)) return;
    e.preventDefault?.();
    const dy = Number(e.deltaY) || 0;
    if (!dy) return;
    noteUserInteraction();
    zoomBy(Math.exp(clamp(dy, -120, 120) * 0.002));
  }

  function onDblClick() {
    reset();
  }

  function onKeyDown(e) {
    if (!e || disposed) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault?.();
      noteUserInteraction();
      setPose({ az: targetAz - 0.22 });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault?.();
      noteUserInteraction();
      setPose({ az: targetAz + 0.22 });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault?.();
      noteUserInteraction();
      setPose({ el: clamp(targetEl + 0.16, minEl, maxEl) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault?.();
      noteUserInteraction();
      setPose({ el: clamp(targetEl - 0.16, minEl, maxEl) });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault?.();
      noteUserInteraction();
      zoomBy(0.88);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault?.();
      noteUserInteraction();
      zoomBy(1.14);
    } else if (e.key === '0' || e.key === 'Home' || e.key === 'r' || e.key === 'R') {
      e.preventDefault?.();
      reset();
    } else if (e.key === ' ') {
      e.preventDefault?.();
      setSpin(!spin);
    }
  }

  const listenerOpts = { passive: true };
  canvas.addEventListener?.('pointerdown', onPointerDown, listenerOpts);
  canvas.addEventListener?.('pointermove', onPointerMove, listenerOpts);
  canvas.addEventListener?.('pointerup', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('pointercancel', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('pointerleave', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('lostpointercapture', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('wheel', onWheel, { passive: false });
  canvas.addEventListener?.('dblclick', onDblClick, listenerOpts);
  canvas.addEventListener?.('keydown', onKeyDown);

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    try {
      io = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting !== false);
        if (!inView) {
          cancelLoop();
          lastTime = 0;
        } else if (!paused && tabVisible) {
          renderFrame();
          if ((spin && !spinHold && !isReduced()) || !isSettled()) schedule();
        }
      }, { threshold: 0.01 });
      io.observe(canvas);
    } catch {
      io = null;
    }
  }

  let ro = null;
  const onWinResize = () => resize();
  if (typeof ResizeObserver !== 'undefined') {
    try {
      ro = new ResizeObserver(() => resize());
      ro.observe(canvas);
    } catch {
      ro = null;
    }
  }
  if (!ro && typeof window !== 'undefined') {
    window.addEventListener?.('resize', onWinResize, listenerOpts);
  }

  function onVisibilityChange() {
    tabVisible = typeof document === 'undefined' ? true : !document.hidden;
    if (!tabVisible) {
      cancelLoop();
      lastTime = 0;
    } else if (!paused && inView) {
      lastTime = 0;
      renderFrame();
      if ((spin && !spinHold && !isReduced()) || !isSettled()) schedule();
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener?.('visibilitychange', onVisibilityChange, listenerOpts);
  }

  function onMotionChange() {
    if (isReduced()) {
      cancelLoop();
      snapToTarget();
      renderFrame();
    } else if (spin && !spinHold && !paused && inView && tabVisible) {
      lastTime = 0;
      schedule();
    }
  }
  motionQuery?.addEventListener?.('change', onMotionChange);

  function setPose({ az, el, zoom, target, instant = false } = {}) {
    if (disposed) return;
    if (typeof az === 'number' && Number.isFinite(az)) {
      targetAz = instant || isReduced() ? az : curAz + shortestAngleDelta(curAz, az);
    }
    if (typeof el === 'number' && Number.isFinite(el)) {
      targetEl = clamp(el, minEl, maxEl);
    }
    if (typeof zoom === 'number' && Number.isFinite(zoom)) {
      targetZoom = clamp(zoom, minZoom, maxZoom);
    }
    if (Array.isArray(target) && target.length >= 3) {
      targetTarget = [Number(target[0]) || 0, Number(target[1]) || 0, Number(target[2]) || 0];
    }
    if (instant || isReduced() || !reqFrame) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
  }

  function zoomBy(factor) {
    if (disposed || typeof factor !== 'number' || !Number.isFinite(factor)) return curZoom;
    const mult = factor > 0 ? factor : Math.exp(factor);
    targetZoom = clamp(targetZoom * mult, minZoom, maxZoom);
    if (isReduced() || !reqFrame) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
    return targetZoom;
  }

  function setSpin(enabled) {
    if (disposed) return;
    clearSpinTimer();
    spin = Boolean(enabled);
    if (spin && !isReduced() && !paused && inView && tabVisible) {
      lastTime = 0;
      schedule();
    } else if (!spin && isSettled()) {
      cancelLoop();
      lastTime = 0;
    }
  }

  function pause(value = true) {
    if (disposed) return;
    paused = Boolean(value);
    if (paused) {
      cancelLoop();
      clearSpinTimer();
      lastTime = 0;
    } else if (inView && tabVisible) {
      lastTime = 0;
      renderFrame();
      if ((spin && !spinHold && !isReduced()) || !isSettled()) schedule();
    }
  }

  function reset(instant = false) {
    setPose({ ...initialPose, instant });
  }

  function refit(targetModel = activeModel, { resetPose = false, instant = true } = {}) {
    if (disposed) return null;
    if (targetModel && targetModel !== activeModel) {
      activeModel = targetModel;
      picker = makePicker(activeModel);
    }
    applyMeasuredBounds(activeModel);
    initialPose.target = [...baseTarget];
    updateFrustum();
    if (resetPose) {
      setPose({ ...initialPose, instant });
    } else {
      setPose({ target: [...baseTarget], instant });
    }
    return { radius, target: [...baseTarget] };
  }

  function focusOn(partOrObj, { zoom = null, az, el, instant = false } = {}) {
    if (disposed || !partOrObj) return null;
    const node = typeof partOrObj === 'string'
      ? findNodeByPartId(activeModel, partOrObj)
      : partOrObj;
    if (!node) return null;
    const b = measureBounds(THREE, node, { includeShadow: false });
    let target = [...baseTarget];
    if (b.valid) {
      target = [...b.center];
    } else if (node.position) {
      target = [Number(node.position.x) || 0, Number(node.position.y) || 0, Number(node.position.z) || 0];
    }
    const chosenZoom = typeof zoom === 'number' && Number.isFinite(zoom)
      ? clamp(zoom, minZoom, maxZoom)
      : (b.valid && radius > 0 ? clamp((b.radius / radius) * 1.45, minZoom, maxZoom) : clamp(0.72, minZoom, maxZoom));
    setPose({ target, zoom: chosenZoom, az, el, instant });
    return { target, zoom: targetZoom, radius: b.valid ? b.radius : null };
  }

  function state() {
    return {
      az: curAz,
      el: curEl,
      zoom: curZoom,
      target: [...curTarget],
      paused,
      spin,
      reduced: isReduced(),
      inView,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelLoop();
    clearSpinTimer();
    stopTap?.();
    io?.disconnect?.();
    ro?.disconnect?.();
    if (!ro && typeof window !== 'undefined') window.removeEventListener?.('resize', onWinResize);
    if (typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', onVisibilityChange);
    motionQuery?.removeEventListener?.('change', onMotionChange);
    canvas.removeEventListener?.('pointerdown', onPointerDown);
    canvas.removeEventListener?.('pointermove', onPointerMove);
    canvas.removeEventListener?.('pointerup', onPointerEnd);
    canvas.removeEventListener?.('pointercancel', onPointerEnd);
    canvas.removeEventListener?.('pointerleave', onPointerEnd);
    canvas.removeEventListener?.('lostpointercapture', onPointerEnd);
    canvas.removeEventListener?.('wheel', onWheel);
    canvas.removeEventListener?.('dblclick', onDblClick);
    canvas.removeEventListener?.('keydown', onKeyDown);
    studio.dispose();
  }

  resize();
  if (spin && !isReduced()) schedule();

  return {
    ok: true,
    studio,
    setPose,
    zoomBy,
    setSpin,
    pause,
    reset,
    refit,
    focusOn,
    render: renderFrame,
    resize,
    state,
    dispose,
  };
}

export function auditScene(root, { scene = null, minMaterials = 2 } = {}) {
  let meshes = 0, sculpted = 0, rawBoxes = 0, instanced = 0, metallic = 0, hasShadow = false, hasNaN = false;
  const matKeys = new Set(), roughnessVals = new Set(), partIds = new Set();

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
      for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { hasNaN = true; break; }
    }
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m) continue;
      if ((m.metalness ?? 0) > 0.3) metallic++;
      if (typeof m.roughness === 'number' && Number.isFinite(m.roughness)) {
        roughnessVals.add(m.roughness.toFixed(2));
      }
      const col = typeof m.color?.getHex === 'function' ? m.color.getHex() : (m.color ?? 0);
      matKeys.add(`${(m.roughness ?? -1).toFixed(2)}/${(m.metalness ?? -1).toFixed(2)}/${col}`);
    }
  });

  const sculptedRatio = meshes > 0 ? sculpted / meshes : 0;
  const issues = [], hints = [];
  if (meshes === 0) issues.push('Escena sin mallas visibles');
  if (hasNaN) issues.push('Vértices con NaN en la geometría');
  if (metallic > 0 && scene && !scene.environment)
    issues.push('Materiales metálicos sin scene.environment (reflejos planos u oscuros)');
  const genericRawBoxes = meshes >= 3 && rawBoxes / meshes > 0.65;
  if (genericRawBoxes)
    issues.push(`Geometría genérica: ${rawBoxes}/${meshes} mallas son BoxGeometry sin bisel; usa bevelBox, extrudeProfile, latheProfile o tubeArc`);
  if (meshes >= 3 && matKeys.size < minMaterials)
    issues.push('Aspecto plano: menos de 2 materiales diferenciados en color/rugosidad/metalicidad');
  if (!genericRawBoxes && rawBoxes > 0)
    hints.push(`Se detectaron ${rawBoxes} BoxGeometry crudos sin bisel; reemplázalos con bevelBox o extrudeProfile`);
  if (meshes >= 6 && instanced === 0)
    hints.push('Escena con ≥6 mallas sin InstancedMesh; agrupa detalles repetidos con instanceTransforms');
  if (meshes >= 2 && matKeys.size < 2 && roughnessVals.size <= 1)
    hints.push('Sin variación de rugosidad (roughness idéntica en todas las mallas); diferencia acabados con pbrMaterial');
  if (!hasShadow) hints.push('Sin sombra de contacto (usa contactShadow para asentar el objeto)');
  if (meshes >= 4 && partIds.size === 0) hints.push('Sin userData.partId para inspección interactiva');

  return {
    ok: issues.length === 0,
    stats: {
      meshes,
      sculpted,
      sculptedRatio,
      rawBoxes,
      instanced,
      materials: matKeys.size,
      metallic,
      hasShadow,
      partIds: [...partIds],
    },
    issues,
    hints,
  };
}
