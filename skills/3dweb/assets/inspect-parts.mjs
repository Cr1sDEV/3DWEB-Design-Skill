// One tap per gesture. Do not block native scroll, pinch zoom or browser controls.
export function onTap(element, action, tolerance = 8) {
  if (!element || typeof element.addEventListener !== 'function' || typeof action !== 'function') {
    return () => {};
  }
  const tol = Number.isFinite(tolerance) ? Math.max(0, tolerance) : 8;
  const events = typeof AbortController === 'function' ? new AbortController() : null;
  const options = events ? { passive: true, signal: events.signal } : { passive: true };
  let start = null;

  const isTracked = (e) => Boolean(start && (e?.pointerId === undefined || e.pointerId === start.id));
  const withinTol = (e) => (
    isTracked(e)
    && Number.isFinite(e?.clientX)
    && Number.isFinite(e?.clientY)
    && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= tol
  );

  const onDown = (e) => {
    if (e?.isPrimary && e.button === 0 && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else if (isTracked(e)) {
      start = null;
    }
  };
  const onMove = (e) => {
    if (isTracked(e) && !withinTol(e)) start = null;
  };
  const onUp = (e) => {
    if (!isTracked(e)) return;
    const tapped = withinTol(e);
    start = null;
    if (tapped) action(e);
  };
  const onCancel = (e) => {
    if (isTracked(e)) start = null;
  };

  element.addEventListener('pointerdown', onDown, options);
  element.addEventListener('pointermove', onMove, options);
  element.addEventListener('pointerup', onUp, options);
  const cancelTypes = ['pointercancel', 'pointerleave', 'lostpointercapture'];
  for (const type of cancelTypes) element.addEventListener(type, onCancel, options);

  return () => {
    start = null;
    if (events) {
      events.abort();
    } else if (typeof element.removeEventListener === 'function') {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      for (const type of cancelTypes) element.removeEventListener(type, onCancel);
    }
  };
}

function isPickableHit(hit) {
  const object = hit?.object;
  if (!object) return false;
  for (let n = object; n; n = n.parent) {
    if (n.visible === false || n.userData?.skipPick) return false;
  }
  const m = Array.isArray(object.material)
    ? object.material[hit.face?.materialIndex ?? 0]
    : object.material;
  return m?.visible !== false && m?.opacity !== 0;
}

// Pass the project's THREE namespace. Return the actual hit including instanceId.
export function partPicker(THREE, canvas, camera, root) {
  if (
    !THREE
    || typeof THREE.Raycaster !== 'function'
    || typeof THREE.Vector2 !== 'function'
    || !canvas
    || !camera
    || !root
  ) {
    return () => null;
  }
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  return (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const r = canvas.getBoundingClientRect?.();
    if (!r || !(r.width > 0 && r.height > 0) || x < r.left || x > r.right || y < r.top || y > r.bottom) {
      return null;
    }
    point.set((2 * (x - r.left)) / r.width - 1, 1 - (2 * (y - r.top)) / r.height);
    if (ray.layers && camera.layers) ray.layers.mask = camera.layers.mask;
    ray.setFromCamera(point, camera);
    const hits = ray.intersectObject(root, true) || [];
    return hits.find(isPickableHit) ?? null;
  };
}

// Positive camera distance or orthographic width. Pass an already eased blend.
export const zoomSpan = (from, to, amount) => {
  const a = Number(from);
  const b = Number(to);
  const t = Number(amount);
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(t)) {
    return Number.isFinite(a) ? a : 0;
  }
  if (a > 0 && b > 0) return a * Math.pow(b / a, t);
  return a + (b - a) * t;
};

export const arc = (from, to, amount) => {
  const a = Number(from);
  const b = Number(to);
  const t = Number(amount);
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(t)) {
    return Number.isFinite(a) ? a : 0;
  }
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
};

// Walk parent chain to find the nearest ancestor tagged with userData.partId.
export function findPartNode(object) {
  for (let n = object; n; n = n.parent) {
    const id = n.userData?.partId;
    if (id != null && id !== '') return n;
  }
  return null;
}

export function findPartId(object) {
  return findPartNode(object)?.userData?.partId ?? null;
}

function walkTree(node, fn) {
  if (!node) return;
  if (typeof node.traverse === 'function') {
    node.traverse(fn);
    return;
  }
  fn(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) walkTree(child, fn);
  }
}

function readVec3(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v)) {
    return [
      Number.isFinite(v[0]) ? v[0] : fallback[0],
      Number.isFinite(v[1]) ? v[1] : fallback[1],
      Number.isFinite(v[2]) ? v[2] : fallback[2],
    ];
  }
  if (v && typeof v === 'object') {
    return [
      Number.isFinite(v.x) ? v.x : fallback[0],
      Number.isFinite(v.y) ? v.y : fallback[1],
      Number.isFinite(v.z) ? v.z : fallback[2],
    ];
  }
  return [...fallback];
}

function applyEmissive(mat, color, intensity) {
  if (!mat || typeof mat !== 'object') return;
  if (mat.emissive && typeof mat.emissive.set === 'function') {
    mat.emissive.set(color);
  } else if (mat.emissive && typeof mat.emissive.setHex === 'function' && typeof color === 'number') {
    mat.emissive.setHex(color);
  } else if ('emissive' in mat) {
    mat.emissive = color;
  }
  if ('emissiveIntensity' in mat || mat.emissive !== undefined) {
    mat.emissiveIntensity = intensity;
  }
}

function snapshotEmissive(mat) {
  const snap = {};
  if ('emissive' in mat) {
    const e = mat.emissive;
    snap.emissive = typeof e?.clone === 'function'
      ? e.clone()
      : (e && typeof e === 'object' ? { ...e } : e);
  }
  if ('emissiveIntensity' in mat) snap.emissiveIntensity = mat.emissiveIntensity;
  return snap;
}

function restoreEmissive(mat, snap) {
  if (!mat || !snap) return;
  if ('emissive' in snap) {
    if (mat.emissive && typeof mat.emissive.copy === 'function' && snap.emissive) {
      mat.emissive.copy(snap.emissive);
    } else if (mat.emissive && typeof mat.emissive === 'object' && snap.emissive && typeof snap.emissive === 'object') {
      Object.assign(mat.emissive, snap.emissive);
    } else {
      mat.emissive = snap.emissive;
    }
  }
  if ('emissiveIntensity' in snap) mat.emissiveIntensity = snap.emissiveIntensity;
}

// Hover/selected emissive highlight with lazy material clone or saved-state restore & full dispose().
export function partHighlighter(THREE, root, opts = {}) {
  const {
    hoverColor = 0x557799,
    hoverIntensity = 0.22,
    selectColor = 0x88bbee,
    selectIntensity = 0.42,
    cloneMaterials = true,
    motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false },
  } = opts;

  const safeHoverInt = Number.isFinite(hoverIntensity) && hoverIntensity >= 0 ? hoverIntensity : 0.22;
  const safeSelectInt = Number.isFinite(selectIntensity) && selectIntensity >= 0 ? selectIntensity : 0.42;

  const originalMaterials = new Map(); // mesh -> original mesh.material
  const clonedMaterials = new Map(); // mesh -> cloned mesh.material
  const ownedClones = new Set(); // every cloned Material created by us
  const savedMatProps = new Map(); // mat -> emissive snapshot (when not cloning)
  const activeMeshes = new Map(); // mesh -> 'hover' | 'select'

  let hovered = null;
  let selected = null;
  let disposed = false;

  const isReduced = () => Boolean(motion?.matches);

  function collectMeshes(target) {
    const out = [];
    if (!target) return out;
    if (typeof target === 'string') {
      if (!root) return out;
      walkTree(root, (n) => {
        if (n.material != null && findPartId(n) === target) out.push(n);
      });
      return out;
    }
    if (typeof target === 'object') {
      walkTree(target, (n) => {
        if (n.material != null) out.push(n);
      });
    }
    return out;
  }

  function mapMaterials(mat, fn) {
    return Array.isArray(mat) ? mat.map(fn) : fn(mat);
  }

  function forEachMaterial(mat, fn) {
    if (Array.isArray(mat)) {
      for (const m of mat) fn(m);
    } else if (mat) {
      fn(mat);
    }
  }

  function ensureMeshMaterial(mesh) {
    if (!cloneMaterials) {
      forEachMaterial(mesh.material, (m) => {
        if (m && typeof m === 'object' && !savedMatProps.has(m)) {
          savedMatProps.set(m, snapshotEmissive(m));
        }
      });
      return mesh.material;
    }
    if (clonedMaterials.has(mesh)) {
      const cached = clonedMaterials.get(mesh);
      mesh.material = cached;
      return cached;
    }
    const orig = mesh.material;
    const canClone = Array.isArray(orig)
      ? orig.some((m) => typeof m?.clone === 'function')
      : typeof orig?.clone === 'function';
    if (!canClone) {
      forEachMaterial(orig, (m) => {
        if (m && typeof m === 'object' && !savedMatProps.has(m)) {
          savedMatProps.set(m, snapshotEmissive(m));
        }
      });
      return orig;
    }
    originalMaterials.set(mesh, orig);
    const cloned = mapMaterials(orig, (m) => {
      if (typeof m?.clone === 'function') {
        const c = m.clone();
        ownedClones.add(c);
        return c;
      }
      if (m && typeof m === 'object' && !savedMatProps.has(m)) {
        savedMatProps.set(m, snapshotEmissive(m));
      }
      return m;
    });
    clonedMaterials.set(mesh, cloned);
    mesh.material = cloned;
    return cloned;
  }

  function restoreMesh(mesh) {
    if (originalMaterials.has(mesh)) {
      mesh.material = originalMaterials.get(mesh);
    }
    forEachMaterial(mesh.material, (m) => {
      if (savedMatProps.has(m)) restoreEmissive(m, savedMatProps.get(m));
    });
  }

  function sync() {
    if (disposed) return;
    const desired = new Map();
    for (const m of collectMeshes(hovered)) desired.set(m, 'hover');
    for (const m of collectMeshes(selected)) desired.set(m, 'select');

    for (const mesh of [...activeMeshes.keys()]) {
      if (!desired.has(mesh)) {
        restoreMesh(mesh);
        activeMeshes.delete(mesh);
      }
    }

    const touchedInPlace = new Set();
    for (const [mesh, mode] of desired) {
      const mat = ensureMeshMaterial(mesh);
      const color = mode === 'select' ? selectColor : hoverColor;
      const intensity = mode === 'select' ? safeSelectInt : safeHoverInt;
      forEachMaterial(mat, (m) => {
        applyEmissive(m, color, intensity);
        if (savedMatProps.has(m)) touchedInPlace.add(m);
      });
      activeMeshes.set(mesh, mode);
    }

    // Restore any saved in-place materials no longer actively highlighted
    for (const [mat, snap] of [...savedMatProps.entries()]) {
      if (!touchedInPlace.has(mat)) {
        restoreEmissive(mat, snap);
        savedMatProps.delete(mat);
      }
    }
  }

  const normalizeTarget = (t) => (t == null || t === '' ? null : t);

  function hover(target) {
    if (disposed) return state();
    hovered = normalizeTarget(target);
    sync();
    return state();
  }

  function select(target) {
    if (disposed) return state();
    selected = normalizeTarget(target);
    sync();
    return state();
  }

  function clear() {
    if (disposed) return state();
    hovered = null;
    selected = null;
    sync();
    return state();
  }

  function state() {
    return {
      hovered,
      selected,
      active: selected ?? hovered,
      reduced: isReduced(),
      clones: ownedClones.size,
      disposed,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    hovered = null;
    selected = null;
    for (const [mesh, orig] of originalMaterials) {
      mesh.material = orig;
    }
    for (const [mat, snap] of savedMatProps) {
      restoreEmissive(mat, snap);
    }
    for (const clone of ownedClones) {
      clone?.dispose?.();
    }
    originalMaterials.clear();
    clonedMaterials.clear();
    ownedClones.clear();
    savedMatProps.clear();
    activeMeshes.clear();
  }

  return { hover, select, clear, state, dispose };
}

// World Box3 / Sphere safe camera framing with min-clearance guard against mesh clipping.
export function framePart(THREE, partOrBox, camera, opts = {}) {
  const {
    margin = 1.25,
    aspect,
    fov,
    minClearance = 0.15,
    minRadius = 0.001,
    minDist = 0,
    maxDist = Infinity,
  } = opts;

  const safeMinRadius = Number.isFinite(minRadius) && minRadius > 0 ? minRadius : 0.001;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let radius = safeMinRadius;

  const fromBox = (box) => {
    if (!box || box.isEmpty?.() || !box.min || !box.max) return false;
    const min = box.min;
    const max = box.max;
    if (
      !Number.isFinite(min.x) || !Number.isFinite(min.y) || !Number.isFinite(min.z)
      || !Number.isFinite(max.x) || !Number.isFinite(max.y) || !Number.isFinite(max.z)
      || min.x > max.x || min.y > max.y || min.z > max.z
    ) {
      return false;
    }
    cx = (min.x + max.x) * 0.5;
    cy = (min.y + max.y) * 0.5;
    cz = (min.z + max.z) * 0.5;
    sx = Math.max(0, max.x - min.x);
    sy = Math.max(0, max.y - min.y);
    sz = Math.max(0, max.z - min.z);
    radius = Math.max(safeMinRadius, 0.5 * Math.hypot(sx, sy, sz));
    return true;
  };

  if (partOrBox && typeof partOrBox === 'object') {
    if (partOrBox.isSphere || (partOrBox.center && Number.isFinite(partOrBox.radius))) {
      const c = readVec3(partOrBox.center);
      cx = c[0]; cy = c[1]; cz = c[2];
      radius = Math.max(safeMinRadius, partOrBox.radius);
      sx = sy = sz = radius * 2;
    } else if (partOrBox.isBox3 || (partOrBox.min && partOrBox.max)) {
      fromBox(partOrBox);
    } else {
      partOrBox.updateWorldMatrix?.(true, true);
      let ok = false;
      if (typeof THREE?.Box3 === 'function') {
        const box = new THREE.Box3();
        if (typeof box.setFromObject === 'function') {
          box.setFromObject(partOrBox);
          ok = fromBox(box);
        }
      }
      if (!ok && partOrBox.position) {
        const p = readVec3(partOrBox.position);
        cx = p[0]; cy = p[1]; cz = p[2];
      }
    }
  }

  const safeMargin = Number.isFinite(margin) && margin > 0 ? margin : 1.25;
  const fovDeg = Number.isFinite(fov) && fov > 0 && fov < 179
    ? fov
    : (Number.isFinite(camera?.fov) && camera.fov > 0 && camera.fov < 179 ? camera.fov : 34);
  const asp = Number.isFinite(aspect) && aspect > 0
    ? aspect
    : (Number.isFinite(camera?.aspect) && camera.aspect > 0 ? camera.aspect : 1);
  const near = Number.isFinite(camera?.near) && camera.near > 0 ? camera.near : 0.05;
  const clearance = Number.isFinite(minClearance) && minClearance >= 0 ? minClearance : 0.15;

  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.25, asp));
  const halfFov = Math.min(fovV, fovH) / 2;
  const fitDist = (radius / Math.sin(halfFov)) * safeMargin;
  const safeFloor = Math.max(Number.isFinite(minDist) && minDist >= 0 ? minDist : 0, radius + near + clearance);

  let dist = Math.max(fitDist, safeFloor);
  if (Number.isFinite(maxDist) && maxDist > 0) dist = Math.min(dist, maxDist);

  const center = typeof THREE?.Vector3 === 'function'
    ? new THREE.Vector3(cx, cy, cz)
    : { x: cx, y: cy, z: cz };

  return {
    target: [cx, cy, cz],
    dist,
    radius,
    size: [sx, sy, sz],
    center,
  };
}

// 3D -> 2D CSS pixel projection with frustum and optional raycast occlusion checks for HTML hotspots.
export function projectAnchors(THREE, camera, canvas, anchors, opts = {}) {
  if (!Array.isArray(anchors) || !anchors.length) return [];
  const {
    occluder = null,
    occlusionBias = 0.02,
    margin = 0,
    applyDom = true,
    toggleHidden = true,
    updateWorld = true,
  } = opts;

  const rect = canvas?.getBoundingClientRect?.();
  const width = (rect && Number.isFinite(rect.width) && rect.width > 0)
    ? rect.width
    : (Number.isFinite(canvas?.clientWidth) && canvas.clientWidth > 0 ? canvas.clientWidth : (canvas?.width || 0));
  const height = (rect && Number.isFinite(rect.height) && rect.height > 0)
    ? rect.height
    : (Number.isFinite(canvas?.clientHeight) && canvas.clientHeight > 0 ? canvas.clientHeight : (canvas?.height || 0));

  const safeMargin = Number.isFinite(margin) ? margin : 0;
  const safeBias = Number.isFinite(occlusionBias) && occlusionBias >= 0 ? occlusionBias : 0.02;

  const canProject = Boolean(camera && width > 0 && height > 0);
  const Vec3 = THREE?.Vector3;
  const Vec2 = THREE?.Vector2;
  const ray = canProject && occluder && typeof THREE?.Raycaster === 'function' && typeof Vec2 === 'function'
    ? new THREE.Raycaster()
    : null;
  const ndc2 = ray ? new Vec2() : null;

  let camPos = null;
  let camDir = null;
  if (canProject && typeof Vec3 === 'function') {
    if (typeof camera.getWorldPosition === 'function') {
      camPos = new Vec3();
      camera.getWorldPosition(camPos);
    } else if (camera.position) {
      const p = readVec3(camera.position);
      camPos = new Vec3(p[0], p[1], p[2]);
    }
    if (typeof camera.getWorldDirection === 'function') {
      camDir = new Vec3();
      camera.getWorldDirection(camDir);
    }
  }

  return anchors.map((entry) => {
    const isObjOnly = entry && typeof entry === 'object' && !('position' in entry) && !('object' in entry)
      && (typeof entry.getWorldPosition === 'function' || entry.isObject3D);
    const obj = isObjOnly ? entry : entry?.object ?? null;
    const id = (isObjOnly ? findPartId(entry) : entry?.id ?? findPartId(obj)) ?? null;
    const el = isObjOnly ? null : entry?.el ?? null;

    if (!canProject) {
      const item = {
        id, x: 0, y: 0, ndcX: 0, ndcY: 0, ndcZ: 2,
        inFront: false, inFrustum: false, occluded: false, visible: false, anchor: entry,
      };
      if (applyDom && el) syncAnchorEl(el, item, toggleHidden);
      return item;
    }

    let wx = 0; let wy = 0; let wz = 0;
    const offset = isObjOnly ? null : entry?.offset;
    if (obj) {
      if (updateWorld) obj.updateWorldMatrix?.(true, false);
      if (offset && typeof obj.localToWorld === 'function' && typeof Vec3 === 'function') {
        const [ox, oy, oz] = readVec3(offset);
        const tmp = new Vec3(ox, oy, oz);
        obj.localToWorld(tmp);
        wx = tmp.x; wy = tmp.y; wz = tmp.z;
      } else if (typeof obj.getWorldPosition === 'function' && typeof Vec3 === 'function') {
        const tmp = new Vec3();
        obj.getWorldPosition(tmp);
        const [ox, oy, oz] = offset ? readVec3(offset) : [0, 0, 0];
        wx = tmp.x + ox; wy = tmp.y + oy; wz = tmp.z + oz;
      } else {
        const [px, py, pz] = readVec3(obj.position);
        const [ox, oy, oz] = offset ? readVec3(offset) : [0, 0, 0];
        wx = px + ox; wy = py + oy; wz = pz + oz;
      }
    } else {
      const [px, py, pz] = readVec3(entry?.position);
      const [ox, oy, oz] = offset ? readVec3(offset) : [0, 0, 0];
      wx = px + ox; wy = py + oy; wz = pz + oz;
    }

    const worldVec = typeof Vec3 === 'function' ? new Vec3(wx, wy, wz) : { x: wx, y: wy, z: wz };
    const projected = typeof Vec3 === 'function' ? new Vec3(wx, wy, wz) : { x: wx, y: wy, z: wz };
    if (typeof projected.project === 'function') {
      projected.project(camera);
    } else if (typeof camera.projectPoint === 'function') {
      Object.assign(projected, camera.projectPoint(worldVec));
    }

    const ndcX = Number(projected.x);
    const ndcY = Number(projected.y);
    const ndcZ = Number(projected.z);
    const finite = Number.isFinite(ndcX) && Number.isFinite(ndcY) && Number.isFinite(ndcZ);

    let inFront = finite && ndcZ >= -1 && ndcZ <= 1;
    if (inFront && !camera.isOrthographicCamera && camPos && camDir) {
      const dot = (wx - camPos.x) * camDir.x + (wy - camPos.y) * camDir.y + (wz - camPos.z) * camDir.z;
      if (dot <= 0) inFront = false;
    }

    const x = finite ? (ndcX * 0.5 + 0.5) * width : 0;
    const y = finite ? (-ndcY * 0.5 + 0.5) * height : 0;
    const inFrustum = (
      inFront
      && ndcX >= -1 && ndcX <= 1
      && ndcY >= -1 && ndcY <= 1
      && x >= -safeMargin && x <= width + safeMargin
      && y >= -safeMargin && y <= height + safeMargin
    );

    let occluded = false;
    if (inFrustum && ray && ndc2) {
      ndc2.set(ndcX, ndcY);
      if (ray.layers && camera.layers) ray.layers.mask = camera.layers.mask;
      ray.setFromCamera(ndc2, camera);
      const rawHits = Array.isArray(occluder)
        ? (ray.intersectObjects?.(occluder, true) || [])
        : (ray.intersectObject?.(occluder, true) || []);
      const firstHit = rawHits.find(isPickableHit);
      if (firstHit && Number.isFinite(firstHit.distance)) {
        const origin = ray.ray?.origin || camPos;
        const targetDist = origin
          ? Math.hypot(wx - origin.x, wy - origin.y, wz - origin.z)
          : Infinity;
        if (firstHit.distance < targetDist - safeBias) occluded = true;
      }
    }

    const visible = inFrustum && !occluded;
    const item = {
      id, x, y, ndcX, ndcY, ndcZ,
      inFront, inFrustum, occluded, visible, anchor: entry,
    };
    if (applyDom && el) syncAnchorEl(el, item, toggleHidden);
    return item;
  });
}

function syncAnchorEl(el, item, toggleHidden) {
  if (el.style?.setProperty) {
    el.style.setProperty('--anchor-x', `${item.x.toFixed(1)}px`);
    el.style.setProperty('--anchor-y', `${item.y.toFixed(1)}px`);
  }
  if (el.dataset) {
    el.dataset.visible = item.visible ? 'true' : 'false';
    el.dataset.occluded = item.occluded ? 'true' : 'false';
  }
  if (toggleHidden) {
    const isFocused = typeof document !== 'undefined' && document.activeElement === el;
    if (!isFocused) el.hidden = !item.visible;
  }
}

// Reversible local-position exploded view: set(amount 0..1), reset(), dispose().
export function explodeParts(root, spec) {
  const entries = [];
  let current = 0;
  let disposed = false;

  const parentOf = new Map();
  const byPartId = new Map();
  const byName = new Map();
  const recordNode = (node) => {
    const pid = node.userData?.partId;
    if (pid != null && pid !== '') {
      if (!byPartId.has(pid)) byPartId.set(pid, []);
      byPartId.get(pid).push(node);
    }
    if (node.name) {
      if (!byName.has(node.name)) byName.set(node.name, []);
      byName.get(node.name).push(node);
    }
  };
  const indexTree = (node, parent) => {
    if (!node) return;
    if (parent) parentOf.set(node, parent);
    recordNode(node);
    if (Array.isArray(node.children)) {
      for (const child of node.children) indexTree(child, node);
    }
  };
  if (root) {
    if (Array.isArray(root.children)) indexTree(root, null);
    else walkTree(root, recordNode);
  }

  const pruneDescendants = (nodes) => {
    if (nodes.length <= 1) return nodes;
    const set = new Set(nodes);
    return nodes.filter((node) => {
      for (let p = parentOf.get(node) ?? node.parent; p; p = parentOf.get(p) ?? p.parent) {
        if (set.has(p)) return false;
      }
      return true;
    });
  };

  const seenNodes = new Set();
  const addNode = (node, offset) => {
    if (!node || !node.position || seenNodes.has(node)) return;
    seenNodes.add(node);
    const [bx, by, bz] = readVec3(node.position);
    const [ox, oy, oz] = readVec3(offset);
    entries.push({ node, base: [bx, by, bz], offset: [ox, oy, oz] });
  };

  if (Array.isArray(spec)) {
    for (const item of spec) {
      if (!item) continue;
      if (item.object) {
        addNode(item.object, item.offset);
      } else if (item.id != null) {
        const matched = pruneDescendants(byPartId.get(item.id) || byName.get(item.id) || []);
        for (const node of matched) addNode(node, item.offset);
      }
    }
  } else if (spec && typeof spec === 'object') {
    for (const [key, offset] of Object.entries(spec)) {
      const matched = pruneDescendants(byPartId.get(key) || byName.get(key) || []);
      for (const node of matched) addNode(node, offset);
    }
  }

  function applyAmount(a) {
    for (const { node, base, offset } of entries) {
      const x = base[0] + offset[0] * a;
      const y = base[1] + offset[1] * a;
      const z = base[2] + offset[2] * a;
      if (typeof node.position.set === 'function') {
        node.position.set(x, y, z);
      } else {
        node.position.x = x;
        node.position.y = y;
        node.position.z = z;
      }
    }
  }

  function set(amount) {
    if (disposed) return 0;
    const n = Number(amount);
    const clamped = Number.isNaN(n) ? 0 : Math.max(0, Math.min(1, n));
    current = clamped;
    applyAmount(clamped);
    return current;
  }

  function reset() {
    if (disposed) return 0;
    current = 0;
    applyAmount(0);
    return 0;
  }

  function dispose() {
    if (disposed) return;
    applyAmount(0);
    current = 0;
    entries.length = 0;
    disposed = true;
  }

  return {
    set,
    reset,
    state: () => ({ amount: current, count: entries.length, disposed }),
    dispose,
  };
}

// Unified pointer hover (throttled, skipped during touch/drag), tap select & keyboard part cycling.
export function partInspector(THREE, canvas, camera, root, opts = {}) {
  const {
    parts: explicitParts = null,
    tolerance = 8,
    hoverThrottleMs = 32,
    highlight = true,
    keyboardTarget = canvas,
    restoreFocus = true,
    clearOnEmptyTap = true,
    frameOpts = {},
    onHover = null,
    onSelect = null,
    now = typeof performance === 'object' && performance.now ? () => performance.now() : () => Date.now(),
  } = opts;

  const partList = [];
  const partNodes = new Map();
  if (root) {
    walkTree(root, (node) => {
      const id = node.userData?.partId;
      if (id != null && id !== '' && !partNodes.has(id)) {
        partNodes.set(id, node);
        if (!explicitParts) partList.push(id);
      }
    });
  }
  if (Array.isArray(explicitParts)) {
    for (const id of explicitParts) {
      if (id != null && id !== '' && !partList.includes(id)) partList.push(id);
    }
  }

  const pick = partPicker(THREE, canvas, camera, root);
  const highlighter = highlight
    ? partHighlighter(THREE, root, typeof highlight === 'object' ? highlight : {})
    : null;
  const safeThrottle = Number.isFinite(hoverThrottleMs) && hoverThrottleMs >= 0 ? hoverThrottleMs : 32;

  let hoveredId = null;
  let selectedId = null;
  let pointerDown = false;
  let lastHoverAt = -Infinity;
  let returnFocusEl = null;
  let disposed = false;

  const buildInfo = (partId, hit = null, source = 'api') => {
    if (!partId) return null;
    const node = partNodes.get(partId) || (hit ? findPartNode(hit.object) : null);
    const frame = node ? framePart(THREE, node, camera, frameOpts) : null;
    return { partId, node, hit, frame, source };
  };

  function setHover(partId, hit = null, source = 'pointer') {
    if (disposed) return null;
    const next = partId || null;
    if (next === hoveredId) return next ? buildInfo(next, hit, source) : null;
    hoveredId = next;
    highlighter?.hover(hoveredId);
    const info = hoveredId ? buildInfo(hoveredId, hit, source) : null;
    onHover?.(info);
    return info;
  }

  function select(partId, { hit = null, source = 'api', restore = false } = {}) {
    if (disposed) return null;
    const next = partId || null;
    if (next && !selectedId && typeof document !== 'undefined' && document.activeElement) {
      returnFocusEl = document.activeElement;
    }
    const prev = selectedId;
    selectedId = next;
    highlighter?.select(selectedId);
    const info = selectedId ? buildInfo(selectedId, hit, source) : null;
    if (selectedId !== prev || (next === null && prev !== null)) {
      onSelect?.(info);
    }
    if (!selectedId && restore && restoreFocus) {
      const target = returnFocusEl || keyboardTarget;
      returnFocusEl = null;
      target?.focus?.();
    }
    return info;
  }

  function clear({ restore = false, source = 'api' } = {}) {
    if (disposed) return;
    if (hoveredId !== null) setHover(null, null, source);
    if (selectedId !== null) {
      select(null, { source, restore });
    } else if (restore && restoreFocus) {
      const target = returnFocusEl || keyboardTarget;
      returnFocusEl = null;
      target?.focus?.();
    }
  }

  function cycle(delta) {
    if (disposed || !partList.length) return null;
    const anchor = hoveredId ?? selectedId;
    const curIdx = anchor ? partList.indexOf(anchor) : -1;
    let nextIdx;
    if (curIdx < 0) {
      nextIdx = delta >= 0 ? 0 : partList.length - 1;
    } else {
      nextIdx = (curIdx + delta + partList.length) % partList.length;
    }
    return setHover(partList[nextIdx], null, 'keyboard');
  }

  const stopTap = onTap(canvas, (e) => {
    if (disposed) return;
    const hit = pick(e.clientX, e.clientY);
    const partId = hit ? findPartId(hit.object) : null;
    if (partId) {
      select(partId, { hit, source: 'tap' });
    } else if (clearOnEmptyTap && selectedId !== null) {
      select(null, { source: 'tap' });
    }
  }, tolerance);

  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const passiveOpts = ac ? { passive: true, signal: ac.signal } : { passive: true };
  const keyOpts = ac ? { signal: ac.signal } : undefined;

  const onPointerDown = () => { pointerDown = true; };
  const onPointerRelease = () => { pointerDown = false; };
  const onPointerLeave = () => {
    pointerDown = false;
    setHover(null, null, 'pointer');
  };
  const onPointerMove = (e) => {
    if (disposed || pointerDown || e?.pointerType === 'touch' || (e?.buttons && e.buttons > 0)) return;
    const ts = now();
    if (ts - lastHoverAt < safeThrottle) return;
    lastHoverAt = ts;
    const hit = pick(e.clientX, e.clientY);
    const partId = hit ? findPartId(hit.object) : null;
    setHover(partId, hit, 'pointer');
  };

  if (canvas?.addEventListener) {
    canvas.addEventListener('pointerdown', onPointerDown, passiveOpts);
    canvas.addEventListener('pointerup', onPointerRelease, passiveOpts);
    canvas.addEventListener('pointercancel', onPointerRelease, passiveOpts);
    canvas.addEventListener('lostpointercapture', onPointerRelease, passiveOpts);
    canvas.addEventListener('pointerleave', onPointerLeave, passiveOpts);
    canvas.addEventListener('pointermove', onPointerMove, passiveOpts);
  }

  const onKeyDown = (e) => {
    if (disposed || !e) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      if (!partList.length) return;
      e.preventDefault?.();
      cycle(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (!partList.length) return;
      e.preventDefault?.();
      cycle(-1);
    } else if (e.key === 'Home') {
      if (!partList.length) return;
      e.preventDefault?.();
      setHover(partList[0], null, 'keyboard');
    } else if (e.key === 'End') {
      if (!partList.length) return;
      e.preventDefault?.();
      setHover(partList[partList.length - 1], null, 'keyboard');
    } else if (e.key === 'Enter' || e.key === ' ') {
      const targetId = hoveredId ?? selectedId ?? partList[0] ?? null;
      if (!targetId) return;
      e.preventDefault?.();
      select(targetId, { source: 'keyboard' });
    } else if (e.key === 'Escape') {
      if (selectedId !== null || hoveredId !== null) {
        e.preventDefault?.();
        clear({ restore: true, source: 'escape' });
      }
    }
  };

  if (keyboardTarget?.addEventListener) {
    keyboardTarget.addEventListener('keydown', onKeyDown, keyOpts);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopTap();
    if (ac) {
      ac.abort();
    } else {
      if (canvas?.removeEventListener) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerRelease);
        canvas.removeEventListener('pointercancel', onPointerRelease);
        canvas.removeEventListener('lostpointercapture', onPointerRelease);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('pointermove', onPointerMove);
      }
      if (keyboardTarget?.removeEventListener) {
        keyboardTarget.removeEventListener('keydown', onKeyDown);
      }
    }
    highlighter?.dispose();
    hoveredId = null;
    selectedId = null;
    returnFocusEl = null;
  }

  return {
    select,
    hover: (partId) => setHover(partId, null, 'api'),
    clear,
    next: () => cycle(1),
    prev: () => cycle(-1),
    parts: () => [...partList],
    state: () => ({
      hovered: hoveredId,
      selected: selectedId,
      parts: [...partList],
      disposed,
    }),
    dispose,
  };
}
