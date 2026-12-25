import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bevelBox,
  createStudio,
  createOrbitViewer,
  disposeObject,
} from '../../skills/3dweb/assets/studio-3d.mjs';
import { MODEL_PRESETS, createArchetype } from '../../skills/3dweb/assets/models-3d.mjs';

function makeMockCanvas() {
  const listeners = new Map();
  let capturedId = null;
  return {
    clientWidth: 800,
    clientHeight: 600,
    width: 800,
    height: 600,
    style: {},
    listeners,
    get capturedId() { return capturedId; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    setPointerCapture(id) { capturedId = id; },
    releasePointerCapture(id) { if (capturedId === id) capturedId = null; },
    addEventListener(t, fn) {
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
    emit(t, ev = {}) {
      for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, ...ev });
    },
  };
}

describe('studio-3d.mjs fixes', () => {
  it('bevelBox computes exact (w, h, d) outer dimensions after bevelSize expansion', () => {
    let shapeExtents = null;
    let extrudeOpts = null;
    const THREE = {
      Shape: class {
        constructor() {
          this.minX = Infinity; this.maxX = -Infinity;
          this.minY = Infinity; this.maxY = -Infinity;
        }
        track(x, y) {
          this.minX = Math.min(this.minX, x); this.maxX = Math.max(this.maxX, x);
          this.minY = Math.min(this.minY, y); this.maxY = Math.max(this.maxY, y);
        }
        moveTo(x, y) { this.track(x, y); }
        lineTo(x, y) { this.track(x, y); }
        absarc(cx, cy, r, a0, a1) {
          for (let i = 0; i <= 8; i++) {
            const a = a0 + ((a1 - a0) * i) / 8;
            this.track(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          }
        }
      },
      ExtrudeGeometry: class {
        constructor(shape, opts) {
          shapeExtents = {
            w: shape.maxX - shape.minX,
            h: shape.maxY - shape.minY,
          };
          extrudeOpts = opts;
          this.type = 'ExtrudeGeometry';
        }
        center() {}
      },
    };

    const w = 2.4, h = 0.8, d = 1.2, r = 0.08;
    bevelBox(THREE, w, h, d, r, 4);
    const finalW = shapeExtents.w + 2 * extrudeOpts.bevelSize;
    const finalH = shapeExtents.h + 2 * extrudeOpts.bevelSize;
    const finalD = extrudeOpts.depth + 2 * extrudeOpts.bevelThickness;
    assert.ok(Math.abs(finalW - w) < 1e-6, `expected width ${w}, got ${finalW}`);
    assert.ok(Math.abs(finalH - h) < 1e-6, `expected height ${h}, got ${finalH}`);
    assert.ok(Math.abs(finalD - d) < 1e-6, `expected depth ${d}, got ${finalD}`);
  });

  it('createStudio disposes RoomEnvironment after PMREM baking and disposeObject disposes InstancedMesh', () => {
    let roomDisposed = 0;
    let pmremDisposed = 0;
    let envDisposed = 0;
    class FakeRoomEnv {
      dispose() { roomDisposed++; }
    }
    const THREE = {
      AgXToneMapping: 6,
      ACESFilmicToneMapping: 4,
      SRGBColorSpace: 'srgb',
      WebGLRenderer: class {
        setPixelRatio() {}
        setSize() {}
        dispose() {}
      },
      Scene: class { add() {} },
      PerspectiveCamera: class {
        constructor() { this.position = { set() {} }; }
        updateProjectionMatrix() {}
      },
      DirectionalLight: class { constructor() { this.position = { set() {} }; } },
      PMREMGenerator: class {
        fromScene() { return { texture: { isTexture: true }, dispose() { envDisposed++; } }; }
        dispose() { pmremDisposed++; }
      },
    };
    const studio = createStudio(THREE, makeMockCanvas(), { RoomEnvironment: FakeRoomEnv });
    assert.equal(roomDisposed, 1);
    assert.equal(pmremDisposed, 1);
    studio.dispose();
    assert.equal(envDisposed, 1);

    let instDisposed = 0;
    let geoDisposed = 0;
    let matDisposed = 0;
    const root = {
      traverse(fn) {
        fn({
          isInstancedMesh: true,
          dispose() { instDisposed++; },
          geometry: { dispose() { geoDisposed++; } },
          material: { dispose() { matDisposed++; } },
        });
      },
    };
    const counts = disposeObject(root);
    assert.deepEqual(counts, { geometries: 1, materials: 1, textures: 0, instanced: 1 });
    assert.equal(instDisposed, 1);
    assert.equal(geoDisposed, 1);
    assert.equal(matDisposed, 1);
  });

  it('createOrbitViewer sets pan-y pinch-zoom, captures pointer, zooms on Ctrl+wheel, resets on dblclick, and handles keyboard', () => {
    const THREE = {
      AgXToneMapping: 6,
      ACESFilmicToneMapping: 4,
      WebGLRenderer: class {
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() {}
      },
      Scene: class { add() {} },
      PerspectiveCamera: class {
        constructor() { this.aspect = 1.5; this.position = { set() {} }; }
        updateProjectionMatrix() {}
        lookAt() {}
      },
      DirectionalLight: class { constructor() { this.position = { set() {} }; } },
    };
    const canvas = makeMockCanvas();
    const motion = { matches: true, addEventListener() {}, removeEventListener() {} };
    const viewer = createOrbitViewer(THREE, canvas, {}, { autoRotate: false, motion });

    assert.equal(canvas.style.touchAction, 'pan-y pinch-zoom');

    // Pointer capture keeps drag alive across pointerleave until pointerup
    const az0 = viewer.state().az;
    canvas.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 9, pointerType: 'mouse', clientX: 200, clientY: 200 });
    assert.equal(canvas.capturedId, 9);
    canvas.emit('pointerleave', { pointerId: 9 });
    canvas.emit('pointermove', { pointerId: 9, clientX: 260, clientY: 200 });
    assert.notEqual(viewer.state().az, az0);
    canvas.emit('pointerup', { pointerId: 9, clientX: 260, clientY: 200 });
    assert.equal(canvas.capturedId, null);

    // Normal wheel does NOT preventDefault or zoom; Ctrl+wheel DOES
    let plainPrevented = false;
    canvas.emit('wheel', { deltaY: -100, ctrlKey: false, metaKey: false, preventDefault() { plainPrevented = true; } });
    assert.equal(plainPrevented, false);
    assert.equal(viewer.state().zoom, 1);

    let ctrlPrevented = false;
    canvas.emit('wheel', { deltaY: -100, ctrlKey: true, preventDefault() { ctrlPrevented = true; } });
    assert.equal(ctrlPrevented, true);
    assert.ok(viewer.state().zoom < 1);

    // dblclick resets pose
    canvas.emit('dblclick');
    assert.equal(viewer.state().zoom, 1);
    assert.ok(Math.abs(viewer.state().az - az0) < 1e-6);

    // Keyboard navigation & zoom & spin toggle
    canvas.emit('keydown', { key: 'ArrowRight', preventDefault() {} });
    assert.ok(viewer.state().az > az0);
    canvas.emit('keydown', { key: '+', preventDefault() {} });
    assert.ok(viewer.state().zoom < 1);
    canvas.emit('keydown', { key: ' ', preventDefault() {} });
    assert.equal(viewer.state().spin, true);
    canvas.emit('keydown', { key: 'r', preventDefault() {} });
    assert.equal(viewer.state().zoom, 1);

    viewer.dispose();
    for (const set of canvas.listeners.values()) assert.equal(set.size, 0);
  });

  it('models-3d archetypes dispose InstancedMeshes on model.dispose()', () => {
    let instancedDisposes = 0;
    class Color {
      constructor(v = 0) { this.hex = v; }
      setHex(v) { this.hex = v; return this; }
      getHex() { return this.hex; }
    }
    class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
    class Vector3 {
      constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
      set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
      length() { return Math.hypot(this.x, this.y, this.z); }
    }
    class BaseGeo {
      constructor(type) { this.type = type; this.attributes = { position: { array: new Float32Array([0, 0, 0, 1, 1, 1]) } }; }
      center() {} translate() {} rotateY() {} computeVertexNormals() {} dispose() {}
    }
    class Shape { constructor() { this.holes = []; } moveTo() {} lineTo() {} absarc() {} quadraticCurveTo() {} closePath() {} }
    class Object3D {
      constructor() {
        this.children = []; this.parent = null; this.visible = true; this.userData = {};
        this.position = new Vector3();
        this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
        this.scale = new Vector3(1, 1, 1);
        this.matrix = {};
      }
      add(...items) { for (const c of items) { c.parent = this; this.children.push(c); } return this; }
      traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
      updateMatrix() {} updateMatrixWorld() {}
    }
    class Group extends Object3D {}
    class Mesh extends Object3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
    class InstancedMesh extends Mesh {
      constructor(g, m, count) { super(g, m); this.isInstancedMesh = true; this.count = count; this.instanceMatrix = { needsUpdate: false }; }
      setMatrixAt() {}
      dispose() { instancedDisposes++; }
    }
    class Mat {
      constructor(p = {}) { this.color = new Color(p.color ?? 0); this.emissive = new Color(p.emissive ?? 0); Object.assign(this, p, { color: this.color, emissive: this.emissive }); }
      dispose() {}
    }
    const THREE = {
      Vector2, Vector3, Shape, Path: Shape, Object3D, Group, Mesh, InstancedMesh,
      MeshBasicMaterial: Mat, MeshStandardMaterial: Mat, MeshPhysicalMaterial: Mat,
      ExtrudeGeometry: class extends BaseGeo { constructor() { super('ExtrudeGeometry'); } },
      LatheGeometry: class extends BaseGeo { constructor() { super('LatheGeometry'); } },
      TubeGeometry: class extends BaseGeo { constructor() { super('TubeGeometry'); } },
      CylinderGeometry: class extends BaseGeo { constructor() { super('CylinderGeometry'); } },
      TorusGeometry: class extends BaseGeo { constructor() { super('TorusGeometry'); } },
      PlaneGeometry: class extends BaseGeo { constructor() { super('PlaneGeometry'); } },
      CatmullRomCurve3: class { constructor(pts) { this.pts = pts; } },
    };

    for (const name of Object.keys(MODEL_PRESETS)) {
      const before = instancedDisposes;
      const model = createArchetype(THREE, name);
      model.dispose();
      assert.ok(instancedDisposes > before, `expected ${name} to dispose InstancedMesh instances`);
    }
  });
});
