import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unit, phase, follow, scrollScene } from '../../skills/3dweb/assets/scroll-scene.mjs';
import {
  onTap,
  partPicker,
  zoomSpan,
  arc,
  findPartId,
  findPartNode,
  partHighlighter,
  framePart,
  projectAnchors,
  explodeParts,
  partInspector,
} from '../../skills/3dweb/assets/inspect-parts.mjs';

function makeEventTarget(extra = {}) {
  const listeners = new Map();
  return {
    addEventListener(type, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      opts?.signal?.addEventListener?.('abort', () => listeners.get(type)?.delete(fn), { once: true });
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, ev = {}) {
      for (const fn of [...(listeners.get(type) || [])]) fn(ev);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
    ...extra,
  };
}

class MockVec2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y) { this.x = x; this.y = y; return this; }
}

class MockVec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  clone() { return new MockVec3(this.x, this.y, this.z); }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  project(camera) {
    if (typeof camera?.projectPoint === 'function') {
      const p = camera.projectPoint(this);
      this.x = p.x; this.y = p.y; this.z = p.z;
    }
    return this;
  }
}

class MockColor {
  constructor(hex = 0) { this.hex = hex; }
  set(v) { this.hex = v; return this; }
  setHex(v) { this.hex = v; return this; }
  clone() { return new MockColor(this.hex); }
  copy(c) { this.hex = c.hex; return this; }
}

class MockMaterial {
  constructor({ emissive = 0, emissiveIntensity = 0, visible = true, opacity = 1 } = {}) {
    this.emissive = new MockColor(emissive);
    this.emissiveIntensity = emissiveIntensity;
    this.visible = visible;
    this.opacity = opacity;
    this.disposed = false;
  }
  clone() {
    return new MockMaterial({
      emissive: this.emissive.hex,
      emissiveIntensity: this.emissiveIntensity,
      visible: this.visible,
      opacity: this.opacity,
    });
  }
  dispose() { this.disposed = true; }
}

class MockBox3 {
  constructor(min = new MockVec3(Infinity, Infinity, Infinity), max = new MockVec3(-Infinity, -Infinity, -Infinity)) {
    this.isBox3 = true;
    this.min = min;
    this.max = max;
  }
  isEmpty() {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
  setFromObject(obj) {
    if (obj?.bounds) {
      this.min = new MockVec3(...obj.bounds.min);
      this.max = new MockVec3(...obj.bounds.max);
    }
    return this;
  }
}

describe('inspect-parts.mjs', () => {
  it('zoomSpan interpolates logarithmically, handles non-positive linear fallback, and arc takes shortest path', () => {
    assert.ok(Math.abs(zoomSpan(1, 4, 0.5) - 2) < 1e-9);
    assert.equal(zoomSpan(2, 8, 0), 2);
    assert.equal(zoomSpan(2, 8, 1), 8);

    // Non-positive fallback avoids NaN / Infinity
    assert.equal(zoomSpan(0, 4, 0.5), 2);
    assert.equal(zoomSpan(4, 0, 0.5), 2);
    assert.equal(zoomSpan(-2, 2, 0.5), 0);
    assert.equal(zoomSpan(NaN, 4, 0.5), 0);
    assert.equal(zoomSpan(2, NaN, 0.5), 2);

    const mid = arc(3.0, -3.0, 0.5);
    assert.ok(Math.abs(mid) > 3.0, `expected shortest arc across PI, got ${mid}`);
    assert.ok(Math.abs(arc(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-9);
    assert.equal(arc(1, NaN, 0.5), 1);
  });

  it('onTap fires on clean primary tap, cancels on drag or pointercancel, ignores unrelated pointers, and guards bad inputs', () => {
    // Missing element or action returns safe no-op
    assert.doesNotThrow(() => onTap(null, () => {})());
    assert.doesNotThrow(() => onTap(makeEventTarget(), null)());

    const el = makeEventTarget();
    const taps = [];
    const stop = onTap(el, (e) => taps.push(e.clientX), 8);

    // Clean tap within tolerance
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    el.emit('pointermove', { pointerId: 1, clientX: 104, clientY: 103 });
    el.emit('pointerup', { pointerId: 1, clientX: 104, clientY: 103 });
    assert.deepEqual(taps, [104]);

    // Unrelated pointerId events must NOT cancel an active tap
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 10, clientX: 60, clientY: 60 });
    el.emit('pointerdown', { isPrimary: false, button: 0, pointerId: 11, clientX: 200, clientY: 200 });
    el.emit('pointermove', { pointerId: 11, clientX: 400, clientY: 400 });
    el.emit('pointercancel', { pointerId: 11 });
    el.emit('pointerleave', { pointerId: 11 });
    el.emit('lostpointercapture', { pointerId: 11 });
    el.emit('pointerup', { pointerId: 11, clientX: 400, clientY: 400 });
    el.emit('pointerup', { pointerId: 10, clientX: 62, clientY: 61 });
    assert.deepEqual(taps, [104, 62]);

    // Drag beyond tolerance cancels tap
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, clientX: 100, clientY: 100 });
    el.emit('pointermove', { pointerId: 2, clientX: 120, clientY: 100 });
    el.emit('pointerup', { pointerId: 2, clientX: 120, clientY: 100 });
    assert.deepEqual(taps, [104, 62]);

    // pointercancel for matching pointerId cancels tap
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 3, clientX: 50, clientY: 50 });
    el.emit('pointercancel', { pointerId: 3 });
    el.emit('pointerup', { pointerId: 3, clientX: 50, clientY: 50 });
    assert.deepEqual(taps, [104, 62]);

    // Non-primary or right-click ignored
    el.emit('pointerdown', { isPrimary: true, button: 2, pointerId: 4, clientX: 50, clientY: 50 });
    el.emit('pointerup', { pointerId: 4, clientX: 50, clientY: 50 });
    assert.deepEqual(taps, [104, 62]);

    stop();
    assert.equal(el.listenerCount('pointerdown'), 0);
    assert.equal(el.listenerCount('pointerup'), 0);

    // Negative tolerance clamps to 0; NaN tolerance falls back to 8
    const elNeg = makeEventTarget();
    const negTaps = [];
    const stopNeg = onTap(elNeg, (e) => negTaps.push(e.clientX), -5);
    elNeg.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    elNeg.emit('pointerup', { pointerId: 1, clientX: 10, clientY: 10 });
    assert.deepEqual(negTaps, [10]);
    stopNeg();

    const elNan = makeEventTarget();
    const nanTaps = [];
    const stopNan = onTap(elNan, (e) => nanTaps.push(e.clientX), NaN);
    elNan.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    elNan.emit('pointerup', { pointerId: 1, clientX: 15, clientY: 10 });
    assert.deepEqual(nanTaps, [15]);
    stopNan();
  });

  it('partPicker converts screen coords to NDC, filters hidden/skipPick/invisible hits, and guards NaN/null inputs', () => {
    let lastNdc = null;
    const invisibleParent = { visible: false, userData: {}, parent: null };
    const skipParent = { visible: true, userData: { skipPick: true }, parent: null };
    const noUserDataParent = { visible: true, parent: null };
    const visibleParent = { visible: true, userData: {}, parent: null };
    const hits = [
      { object: { visible: true, userData: {}, parent: invisibleParent, material: { visible: true, opacity: 1 } } },
      { object: { visible: true, userData: {}, parent: skipParent, material: { visible: true, opacity: 1 } } },
      { object: { visible: true, userData: {}, parent: visibleParent, material: { visible: true, opacity: 0 } } },
      { object: { visible: true, userData: { partId: 'dial' }, parent: noUserDataParent, material: [{ visible: false }, { visible: true, opacity: 1 }] }, face: { materialIndex: 1 }, instanceId: 3 },
    ];
    const THREE = {
      Vector2: MockVec2,
      Raycaster: class {
        constructor() { this.layers = { mask: 0 }; }
        setFromCamera(pt) { lastNdc = { x: pt.x, y: pt.y }; }
        intersectObject() { return hits; }
      },
    };
    const canvas = { getBoundingClientRect: () => ({ left: 100, top: 50, right: 300, bottom: 250, width: 200, height: 200 }) };
    const pick = partPicker(THREE, canvas, { layers: { mask: 7 } }, {});

    assert.equal(pick(50, 100), null); // outside canvas
    assert.equal(pick(NaN, 150), null); // NaN x
    assert.equal(pick(200, Infinity), null); // Infinity y
    const hit = pick(200, 150); // exact center -> NDC (0, 0)
    assert.deepEqual(lastNdc, { x: 0, y: 0 });
    assert.equal(hit.object.userData.partId, 'dial');
    assert.equal(hit.instanceId, 3);

    // Null root & missing camera.layers do not crash
    assert.equal(partPicker(THREE, canvas, {}, null)(200, 150), null);
    const pickNoLayers = partPicker(THREE, canvas, {}, {});
    assert.equal(pickNoLayers(200, 150)?.object?.userData?.partId, 'dial');
  });

  it('findPartNode and findPartId walk parent chain safely', () => {
    const root = { userData: {}, parent: null };
    const partGroup = { userData: { partId: 'crown' }, parent: root };
    const subMesh = { userData: {}, parent: partGroup };
    const emptyTag = { userData: { partId: '' }, parent: partGroup };
    const orphan = { parent: null };

    assert.equal(findPartNode(subMesh), partGroup);
    assert.equal(findPartId(subMesh), 'crown');
    assert.equal(findPartId(emptyTag), 'crown');
    assert.equal(findPartId(orphan), null);
    assert.equal(findPartNode(null), null);
  });

  it('partHighlighter lazily clones shared materials, supports saved-state fallback, and disposes cleanly', () => {
    const sharedMat = new MockMaterial({ emissive: 0x000000, emissiveIntensity: 0 });
    const meshA = { userData: { partId: 'dial' }, material: sharedMat, parent: null };
    const meshB = { userData: { partId: 'case' }, material: sharedMat, parent: null };
    const root = { children: [meshA, meshB] };

    const hl = partHighlighter({}, root, {
      hoverColor: 0x112233,
      hoverIntensity: 0.25,
      selectColor: 0x445566,
      selectIntensity: 0.5,
      motion: { matches: false },
    });

    // Lazy: zero clones before any interaction
    assert.equal(hl.state().clones, 0);

    hl.hover('dial');
    assert.equal(hl.state().clones, 1);
    assert.notEqual(meshA.material, sharedMat);
    assert.equal(meshB.material, sharedMat); // sibling untouched
    assert.equal(meshA.material.emissive.hex, 0x112233);
    assert.equal(meshA.material.emissiveIntensity, 0.25);
    assert.equal(sharedMat.emissive.hex, 0x000000);

    // Selection overrides hover on same part
    const cloneA = meshA.material;
    hl.select('dial');
    assert.equal(hl.state().clones, 1); // reuses cached clone
    assert.equal(meshA.material.emissive.hex, 0x445566);
    assert.equal(meshA.material.emissiveIntensity, 0.5);

    // Clearing hover keeps selection active
    hl.hover(null);
    assert.equal(meshA.material.emissive.hex, 0x445566);

    // Clearing all restores original shared material
    hl.clear();
    assert.equal(meshA.material, sharedMat);

    // Dispose restores and disposes clones
    hl.select('case');
    const cloneB = meshB.material;
    hl.dispose();
    assert.equal(meshA.material, sharedMat);
    assert.equal(meshB.material, sharedMat);
    assert.equal(cloneA.disposed, true);
    assert.equal(cloneB.disposed, true);
    assert.equal(hl.state().disposed, true);

    // Saved-state restore fallback (cloneMaterials: false)
    const plainMat = { emissive: { r: 0.1, g: 0.2, b: 0.3 }, emissiveIntensity: 0.05 };
    const meshC = { userData: { partId: 'hand' }, material: plainMat };
    const hlInPlace = partHighlighter({}, { children: [meshC] }, {
      cloneMaterials: false,
      hoverColor: 0xff0000,
      hoverIntensity: 0.3,
      motion: { matches: true },
    });
    assert.equal(hlInPlace.state().reduced, true);
    hlInPlace.hover('hand');
    assert.equal(plainMat.emissive, 0xff0000);
    assert.equal(plainMat.emissiveIntensity, 0.3);
    hlInPlace.dispose();
    assert.deepEqual(plainMat.emissive, { r: 0.1, g: 0.2, b: 0.3 });
    assert.equal(plainMat.emissiveIntensity, 0.05);
  });

  it('framePart computes world Box3/Sphere framing and enforces min-clearance guard', () => {
    const THREE = { Box3: MockBox3, Vector3: MockVec3 };
    let worldUpdated = false;
    const part = {
      bounds: { min: [-1, 0, -1], max: [1, 2, 1] },
      updateWorldMatrix() { worldUpdated = true; },
    };
    const camera = { fov: 40, aspect: 1.5, near: 0.1 };
    const framed = framePart(THREE, part, camera, { margin: 1.2 });
    assert.equal(worldUpdated, true);
    assert.deepEqual(framed.target, [0, 1, 0]);
    assert.deepEqual(framed.size, [2, 2, 2]);
    assert.ok(Math.abs(framed.radius - Math.sqrt(3)) < 1e-6);
    assert.ok(framed.dist > framed.radius + camera.near);

    // Ultra-wide FOV still obeys minClearance floor so camera never clips mesh
    const wideFramed = framePart(
      THREE,
      { center: new MockVec3(2, 3, 4), radius: 1.0, isSphere: true },
      { fov: 150, aspect: 2, near: 0.2 },
      { margin: 1.0, minClearance: 0.25 },
    );
    assert.deepEqual(wideFramed.target, [2, 3, 4]);
    assert.ok(wideFramed.dist >= 1.0 + 0.2 + 0.25 - 1e-9);

    // Null / empty input never yields NaN
    const emptyFramed = framePart(THREE, null, null);
    assert.ok(Number.isFinite(emptyFramed.dist) && emptyFramed.dist > 0);
    assert.deepEqual(emptyFramed.target, [0, 0, 0]);
  });

  it('projectAnchors projects 3D points to 2D CSS coords, checks frustum/occlusion, and preserves focused element visibility', () => {
    const savedDoc = globalThis.document;
    const focusedBtn = { dataset: {}, style: { vars: {}, setProperty(k, v) { this.vars[k] = v; } }, hidden: false };
    const normalBtn = { dataset: {}, style: { vars: {}, setProperty(k, v) { this.vars[k] = v; } }, hidden: false };
    globalThis.document = { activeElement: focusedBtn };

    try {
      let occluderHits = [];
      const THREE = {
        Vector2: MockVec2,
        Vector3: MockVec3,
        Raycaster: class {
          constructor() {
            this.layers = { mask: 0 };
            this.ray = { origin: new MockVec3(0, 0, 5) };
          }
          setFromCamera() {}
          intersectObject() { return occluderHits; }
        },
      };
      // Simple pinhole projection from z=5 looking down -Z
      const camera = {
        layers: { mask: 1 },
        getWorldPosition(v) { return v.set(0, 0, 5); },
        getWorldDirection(v) { return v.set(0, 0, -1); },
        projectPoint(p) {
          const depth = 5 - p.z;
          if (depth <= 0) return { x: 0, y: 0, z: 2 };
          return { x: p.x / depth, y: p.y / depth, z: 0.5 };
        },
      };
      const canvas = { getBoundingClientRect: () => ({ width: 400, height: 200 }) };

      // 1. Center point visible; behind-camera point hidden
      occluderHits = [{ distance: 5.0, object: { visible: true, material: { visible: true, opacity: 1 } } }];
      const res1 = projectAnchors(THREE, camera, canvas, [
        { id: 'front', position: [0, 0, 0], el: normalBtn },
        { id: 'behind', position: [0, 0, 10], el: focusedBtn },
      ], { occluder: {}, occlusionBias: 0.05 });

      assert.equal(res1[0].visible, true);
      assert.equal(res1[0].occluded, false);
      assert.equal(res1[0].x, 200);
      assert.equal(res1[0].y, 100);
      assert.equal(normalBtn.style.vars['--anchor-x'], '200.0px');
      assert.equal(normalBtn.hidden, false);

      assert.equal(res1[1].inFront, false);
      assert.equal(res1[1].visible, false);
      assert.equal(focusedBtn.dataset.visible, 'false');
      assert.equal(focusedBtn.hidden, false); // activeElement must not be hidden

      // 2. Closer solid hit occludes the front anchor
      occluderHits = [{ distance: 2.0, object: { visible: true, material: { visible: true, opacity: 1 } } }];
      const res2 = projectAnchors(THREE, camera, canvas, [
        { id: 'front', position: [0, 0, 0], el: normalBtn },
      ], { occluder: {}, occlusionBias: 0.05 });
      assert.equal(res2[0].inFrustum, true);
      assert.equal(res2[0].occluded, true);
      assert.equal(res2[0].visible, false);
      assert.equal(normalBtn.dataset.occluded, 'true');
      assert.equal(normalBtn.hidden, true);
    } finally {
      globalThis.document = savedDoc;
    }
  });

  it('explodeParts applies reversible local offsets and restores originals on reset() and dispose()', () => {
    const cap = { userData: { partId: 'cap' }, position: new MockVec3(0, 1, 0) };
    const dial = { name: 'dial', userData: {}, position: new MockVec3(1, 0, 0) };
    const root = { children: [cap, dial] };

    const exp = explodeParts(root, { cap: [0, 2, 0], dial: { x: 0.5, y: 0, z: -1 } });
    assert.equal(exp.state().count, 2);

    exp.set(0.5);
    assert.deepEqual([cap.position.x, cap.position.y, cap.position.z], [0, 2, 0]);
    assert.deepEqual([dial.position.x, dial.position.y, dial.position.z], [1.25, 0, -0.5]);

    // Clamps > 1 and guards NaN
    assert.equal(exp.set(2), 1);
    assert.equal(cap.position.y, 3);
    assert.equal(exp.set(NaN), 0);
    assert.equal(cap.position.y, 1);

    exp.set(1);
    exp.reset();
    assert.deepEqual([cap.position.x, cap.position.y, cap.position.z], [0, 1, 0]);
    assert.deepEqual([dial.position.x, dial.position.y, dial.position.z], [1, 0, 0]);

    exp.set(0.8);
    exp.dispose();
    assert.deepEqual([cap.position.x, cap.position.y, cap.position.z], [0, 1, 0]);
    assert.equal(exp.state().disposed, true);
  });

  it('explodeParts does not double-displace nested descendants sharing the same partId while preserving siblings and separate keys', () => {
    const dialCap = { userData: { partId: 'dial' }, position: new MockVec3(0, 0.2, 0), children: [] };
    const dialInnerGroup = { userData: {}, position: new MockVec3(0, 0.1, 0), children: [dialCap] };
    const dialRing = { userData: { partId: 'dial' }, position: new MockVec3(0, 0.05, 0), children: [] };
    const dialAssembly = {
      userData: { partId: 'dial' },
      position: new MockVec3(0, 1, 0),
      children: [dialRing, dialInnerGroup],
    };
    dialRing.parent = dialAssembly;
    dialInnerGroup.parent = dialAssembly;
    dialCap.parent = dialInnerGroup;

    // Sibling top-level nodes sharing the same partId should both move
    const screwL = { userData: { partId: 'screw' }, position: new MockVec3(-1, 0, 0), children: [] };
    const screwR = { userData: { partId: 'screw' }, position: new MockVec3(1, 0, 0), children: [] };

    // Separate parent/child partIds should move independently
    const handle = { userData: { partId: 'handle' }, position: new MockVec3(0, 0.1, 0), children: [] };
    const flap = { userData: { partId: 'flap' }, position: new MockVec3(0, 2, 0), children: [handle] };
    handle.parent = flap;

    const root = { children: [dialAssembly, screwL, screwR, flap] };
    dialAssembly.parent = root;
    screwL.parent = root;
    screwR.parent = root;
    flap.parent = root;

    const exp = explodeParts(root, {
      dial: [0, 0.5, 0],
      screw: [0, 0, 0.4],
      flap: [0, 0.3, 0],
      handle: [0, 0.2, 0],
    });

    // 1 (dialAssembly only) + 2 (screwL, screwR) + 1 (flap) + 1 (handle) = 5 tracked nodes
    assert.equal(exp.state().count, 5);

    exp.set(1);
    assert.equal(dialAssembly.position.y, 1.5);
    assert.equal(dialRing.position.y, 0.05); // NOT double-displaced!
    assert.equal(dialCap.position.y, 0.2); // deeply nested descendant NOT double-displaced!
    assert.equal(screwL.position.z, 0.4);
    assert.equal(screwR.position.z, 0.4);
    assert.equal(flap.position.y, 2.3);
    assert.ok(Math.abs(handle.position.y - 0.3) < 1e-9);

    exp.reset();
    assert.equal(dialAssembly.position.y, 1);
    assert.equal(dialRing.position.y, 0.05);
    assert.equal(dialCap.position.y, 0.2);
    assert.equal(screwL.position.z, 0);
    assert.equal(screwR.position.z, 0);
    assert.equal(flap.position.y, 2);
    assert.equal(handle.position.y, 0.1);

    exp.dispose();
  });

  it('partInspector unifies throttled hover, tap select, keyboard cycling with focus restore, and dispose()', () => {
    const savedDoc = globalThis.document;
    let triggerFocused = false;
    const triggerEl = { focus() { triggerFocused = true; } };
    globalThis.document = { activeElement: triggerEl };

    try {
      const matA = new MockMaterial();
      const matB = new MockMaterial();
      const meshA = { userData: { partId: 'lens' }, material: matA, visible: true, bounds: { min: [-1, -1, -1], max: [1, 1, 1] }, parent: null };
      const meshB = { userData: { partId: 'dial' }, material: matB, visible: true, bounds: { min: [2, -1, -1], max: [3, 1, 1] }, parent: null };
      const root = { children: [meshA, meshB] };

      let currentHits = [];
      let clock = 100;
      const THREE = {
        Vector2: MockVec2,
        Vector3: MockVec3,
        Box3: MockBox3,
        Raycaster: class {
          constructor() { this.layers = { mask: 0 }; }
          setFromCamera() {}
          intersectObject() { return currentHits; }
        },
      };
      const canvas = makeEventTarget({
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200 }),
        focus() {},
      });
      const camera = { fov: 35, aspect: 1, near: 0.1, layers: { mask: 1 } };

      const hovers = [];
      const selects = [];
      const inspector = partInspector(THREE, canvas, camera, root, {
        hoverThrottleMs: 50,
        now: () => clock,
        onHover: (info) => hovers.push(info?.partId ?? null),
        onSelect: (info) => selects.push(info ? `${info.partId}:${info.source}` : null),
      });

      assert.deepEqual(inspector.parts(), ['lens', 'dial']);

      // Touch move is ignored for hover
      currentHits = [{ object: meshA }];
      canvas.emit('pointermove', { pointerType: 'touch', clientX: 50, clientY: 50 });
      assert.deepEqual(hovers, []);

      // Mouse move triggers hover and respects throttle
      canvas.emit('pointermove', { pointerType: 'mouse', clientX: 50, clientY: 50 });
      assert.deepEqual(hovers, ['lens']);
      currentHits = [{ object: meshB }];
      clock = 120; // within 50ms throttle -> skipped
      canvas.emit('pointermove', { pointerType: 'mouse', clientX: 120, clientY: 50 });
      assert.deepEqual(hovers, ['lens']);
      clock = 160; // past throttle -> updates hover
      canvas.emit('pointermove', { pointerType: 'mouse', clientX: 120, clientY: 50 });
      assert.deepEqual(hovers, ['lens', 'dial']);

      // Drag skips hover
      canvas.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 120, clientY: 50 });
      currentHits = [{ object: meshA }];
      clock = 250;
      canvas.emit('pointermove', { pointerType: 'mouse', clientX: 140, clientY: 50, buttons: 1 });
      assert.deepEqual(hovers, ['lens', 'dial']);
      canvas.emit('pointerup', { pointerId: 1, clientX: 140, clientY: 50 });

      // Clean tap selects picked part
      currentHits = [{ object: meshA }];
      canvas.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, clientX: 50, clientY: 50 });
      canvas.emit('pointerup', { pointerId: 2, clientX: 50, clientY: 50 });
      assert.deepEqual(selects, ['lens:tap']);

      // Keyboard ArrowRight cycles preview -> Enter confirms selection -> Escape clears & restores focus
      let prevented = 0;
      canvas.emit('keydown', { key: 'ArrowRight', preventDefault() { prevented++; } });
      assert.equal(inspector.state().hovered, 'lens'); // wraps from dial -> lens
      canvas.emit('keydown', { key: 'ArrowRight', preventDefault() { prevented++; } });
      assert.equal(inspector.state().hovered, 'dial');
      canvas.emit('keydown', { key: 'Enter', preventDefault() { prevented++; } });
      assert.equal(inspector.state().selected, 'dial');
      assert.equal(selects.at(-1), 'dial:keyboard');

      canvas.emit('keydown', { key: 'Escape', preventDefault() { prevented++; } });
      assert.equal(inspector.state().selected, null);
      assert.equal(inspector.state().hovered, null);
      assert.equal(triggerFocused, true);
      assert.equal(prevented, 4);

      inspector.dispose();
      assert.equal(canvas.listenerCount('pointermove'), 0);
      assert.equal(canvas.listenerCount('keydown'), 0);
      assert.equal(meshA.material, matA);
      assert.equal(meshB.material, matB);
    } finally {
      globalThis.document = savedDoc;
    }
  });
});

describe('scroll-scene.mjs', () => {
  it('unit, phase, and follow behave accurately, handle NaN/edge cases, and converge', () => {
    assert.equal(unit(-1), 0);
    assert.equal(unit(0.4), 0.4);
    assert.equal(unit(2), 1);
    assert.equal(unit(NaN), 0);
    assert.equal(unit(undefined), 0);

    assert.equal(phase(0.1, 0.2, 0.8), 0);
    assert.ok(Math.abs(phase(0.5, 0.2, 0.8) - 0.5) < 1e-12);
    assert.equal(phase(0.9, 0.2, 0.8), 1);
    assert.equal(phase(0.5, 0.5, 0.5), 1);
    assert.equal(phase(0.4, 0.5, 0.5), 0);
    assert.equal(phase(NaN, 0, 1), 0);

    const s = { x: 0, v: 0 };
    for (let i = 0; i < 60; i++) follow(s, 1, 1 / 60);
    assert.equal(s.x, 1);
    assert.equal(s.v, 0);

    // Negative / NaN dt or invalid rate never explodes
    const bad = { x: 0.3, v: 0.5 };
    follow(bad, 1, -2, 25);
    assert.equal(bad.x, 0.3);
    follow(bad, 1, NaN, -10);
    assert.ok(Number.isFinite(bad.x) && Number.isFinite(bad.v));
    follow(bad, 1, 1 / 60, 0);
    assert.ok(Number.isFinite(bad.x) && bad.x > 0.3);
  });

  it('scrollScene tracks progress, supports go(), inspect(), pause(), reduced-motion, and cleans up on destroy()', () => {
    const saved = {
      window: globalThis.window,
      document: globalThis.document,
      matchMedia: globalThis.matchMedia,
      getComputedStyle: globalThis.getComputedStyle,
      ResizeObserver: globalThis.ResizeObserver,
      requestAnimationFrame: globalThis.requestAnimationFrame,
      cancelAnimationFrame: globalThis.cancelAnimationFrame,
      innerHeight: globalThis.innerHeight,
      scrollY: globalThis.scrollY,
    };

    const motion = makeEventTarget({ matches: false });
    let scrollByCalls = [];
    const win = makeEventTarget({
      scrollBy(opts) { scrollByCalls.push(opts); },
    });
    const doc = makeEventTarget({ hidden: false });
    const rafQueue = new Map();
    let rafId = 0;
    let roDisconnected = false;
    let trackTop = 0;

    globalThis.window = win;
    globalThis.document = doc;
    globalThis.matchMedia = () => motion;
    globalThis.getComputedStyle = () => ({ top: '0px' });
    globalThis.innerHeight = 800;
    globalThis.scrollY = 0;
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() { roDisconnected = true; }
    };
    globalThis.requestAnimationFrame = (cb) => { const id = ++rafId; rafQueue.set(id, cb); return id; };
    globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id); };

    const flush = (ts) => {
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(ts);
    };

    try {
      const track = {
        offsetHeight: 2000,
        getBoundingClientRect: () => ({ top: trackTop, bottom: trackTop + 2000 }),
      };
      const panel = { offsetHeight: 1000, clientWidth: 1200, clientHeight: 1000 };
      const renders = [];
      const ctrl = scrollScene(track, panel, (p, info) => renders.push({ p, ...info }));

      flush(16);
      assert.equal(renders.length, 1);
      assert.equal(renders[0].p, 0);

      // Scroll halfway down track (length = 1000 -> top = -500)
      trackTop = -500;
      globalThis.scrollY = 500;
      win.emit('scroll');
      for (let t = 32; t <= 1600; t += 16) flush(t);
      assert.ok(Math.abs(renders.at(-1).p - 0.5) < 0.01, `expected ~0.5, got ${renders.at(-1).p}`);

      // Inspect freezes scroll progress and animates amount -> 1
      ctrl.inspect({ part: 'dial' });
      for (let t = 1616; t <= 2800; t += 32) flush(t);
      assert.equal(renders.at(-1).focus?.part, 'dial');
      assert.equal(renders.at(-1).amount, 1);

      // Pause suppresses rendering and cancels pending rAF until unpaused
      const beforePause = renders.length;
      ctrl.pause(true);
      assert.equal(rafQueue.size, 0);
      ctrl.refresh();
      assert.equal(rafQueue.size, 0);
      flush(2900);
      assert.equal(renders.length, beforePause);
      ctrl.pause(false);
      flush(2920);
      assert.ok(renders.length > beforePause);

      // Reduced motion toggle syncs manual = pos.x instead of snapping back to 0
      motion.matches = true;
      motion.emit('change');
      flush(2940);
      assert.equal(renders.at(-1).reduced, true);
      assert.ok(Math.abs(renders.at(-1).p - 0.5) < 0.01, `expected reduced motion to preserve 0.5, got ${renders.at(-1).p}`);

      // Swapping focus in reduced motion still triggers render via focusGen
      const beforeSwap = renders.length;
      ctrl.inspect({ part: 'a' });
      flush(2945);
      ctrl.inspect({ part: 'b' });
      flush(2948);
      assert.equal(renders.at(-1).focus?.part, 'b');
      assert.ok(renders.length >= beforeSwap + 2);

      // Reduced motion uses manual go() directly
      ctrl.go(0.75);
      flush(2950);
      assert.equal(renders.at(-1).reduced, true);
      assert.equal(renders.at(-1).p, 0.75);
      assert.ok(scrollByCalls.length >= 1);

      ctrl.destroy();
      assert.equal(roDisconnected, true);
      assert.equal(win.listenerCount('scroll'), 0);
      assert.equal(doc.listenerCount('visibilitychange'), 0);
      assert.equal(motion.listenerCount('change'), 0);

      // Dead guard: post-destroy calls schedule nothing and never render
      const afterDestroy = renders.length;
      ctrl.refresh();
      ctrl.go(0.2);
      ctrl.inspect({ part: 'x' });
      ctrl.pause(false);
      assert.equal(rafQueue.size, 0);
      flush(3000);
      assert.equal(renders.length, afterDestroy);
    } finally {
      Object.assign(globalThis, saved);
    }
  });

  it('scrollScene fixes rect.top visibility with sticky offset, timestamp 0 sentinel, options, Escape, and missing browser APIs', () => {
    const saved = {
      window: globalThis.window,
      document: globalThis.document,
      matchMedia: globalThis.matchMedia,
      getComputedStyle: globalThis.getComputedStyle,
      ResizeObserver: globalThis.ResizeObserver,
      innerHeight: globalThis.innerHeight,
      scrollY: globalThis.scrollY,
    };

    const win = makeEventTarget();
    const doc = makeEventTarget({ hidden: false });
    const rafQueue = new Map();
    let rafId = 0;
    const raf = (cb) => { const id = ++rafId; rafQueue.set(id, cb); return id; };
    const caf = (id) => { rafQueue.delete(id); };
    const flush = (ts) => {
      const batch = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of batch) cb(ts);
    };

    globalThis.window = win;
    globalThis.document = doc;
    globalThis.matchMedia = undefined;
    globalThis.ResizeObserver = undefined;
    globalThis.getComputedStyle = () => ({ top: '120px' });
    globalThis.innerHeight = 800;
    globalThis.scrollY = 0;

    try {
      let trackTop = 850; // Below viewport (innerHeight=800), even though start = 850-120 = 730 < 800
      const track = {
        offsetHeight: NaN, // NaN offsetHeight must not corrupt length
        getBoundingClientRect: () => ({ top: trackTop, bottom: trackTop + 2000 }),
      };
      const panel = { offsetHeight: 800, clientWidth: 1000, clientHeight: 800 };
      const renders = [];
      const ctrl = scrollScene(track, panel, (p, info) => renders.push({ p, ...info }), {
        motion: { matches: false },
        raf,
        caf,
        inspectIn: 0.2,
        inspectOut: 0.2,
        scrollCancelPx: 40,
        escapeClearsInspect: true,
      });

      // Timestamp 0 works properly; visible uses rect.top (850 >= 800 => false)
      flush(0);
      assert.equal(renders[0].visible, false);
      assert.equal(renders[0].p, 0);

      // Bring track into viewport with valid height
      track.offsetHeight = 1800;
      trackTop = 120;
      win.emit('resize');
      flush(16);
      assert.equal(renders.at(-1).visible, true);

      // Inspect and verify custom scrollCancelPx (30px does NOT cancel when threshold is 40px)
      ctrl.inspect({ part: 'bezel' });
      flush(32);
      globalThis.scrollY = 30;
      flush(250);
      assert.equal(renders.at(-1).focus?.part, 'bezel');
      assert.equal(renders.at(-1).closing, false);

      // Escape clears inspect(null)
      win.emit('keydown', { key: 'Escape' });
      for (let t = 280; t <= 600; t += 40) flush(t);
      assert.equal(renders.at(-1).focus, null);
      assert.equal(renders.at(-1).amount, 0);

      ctrl.destroy();
      assert.equal(win.listenerCount('keydown'), 0);
    } finally {
      Object.assign(globalThis, saved);
    }
  });
});
