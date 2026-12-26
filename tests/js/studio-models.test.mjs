import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bevelBox,
  roundedSlab,
  recessedFrame,
  latheProfile,
  tubeArc,
  instanceTransforms,
  measureBounds,
  groundObject,
  canvasTexture,
  surfaceTextures,
  pbrMaterial,
  contactShadow,
  createStudioEnvironment,
  createStudio,
  createOrbitViewer,
  disposeObject,
  auditScene,
} from '../../skills/3dweb/assets/studio-3d.mjs';
import { MODEL_PRESETS, createArchetype } from '../../skills/3dweb/assets/models-3d.mjs';

function makeMockCanvas({ withAttributes = false } = {}) {
  const listeners = new Map();
  const attrs = new Map();
  let capturedId = null;
  const c = {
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
  if (withAttributes) {
    c.hasAttribute = (k) => attrs.has(k);
    c.getAttribute = (k) => attrs.get(k) ?? null;
    c.setAttribute = (k, v) => attrs.set(k, String(v));
  }
  return c;
}

function makeRichModelMockThree({ includeColor = true, includeCanvasTex = true } = {}) {
  const stats = {
    instancedDisposes: 0,
    textureDisposes: 0,
    lathes: [],
    extrudes: [],
    instancedMeshes: [],
    torusMeshes: [],
  };

  class Color {
    constructor(v = 0) { this.hex = v; }
    setHex(v) { this.hex = v; return this; }
    set(v) { this.hex = v; return this; }
    getHex() { return this.hex; }
  }
  class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.isVector3 = true; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    length() { return Math.hypot(this.x, this.y, this.z); }
  }
  class BaseGeo {
    constructor(type) {
      this.type = type;
      this.attributes = { position: { array: new Float32Array([0, 0, 0, 1, 1, 1]) } };
    }
    center() {}
    translate() {}
    rotateY() {}
    computeVertexNormals() {}
    dispose() {}
  }
  class Shape {
    constructor() {
      this.holes = [];
      this.ops = [];
    }
    moveTo(x, y) { this.ops.push(['M', x, y]); }
    lineTo(x, y) { this.ops.push(['L', x, y]); }
    absarc(cx, cy, r, a0, a1) { this.ops.push(['A', cx, cy, r, a0, a1]); }
    quadraticCurveTo(cpx, cpy, x, y) { this.ops.push(['Q', cpx, cpy, x, y]); }
    closePath() { this.ops.push(['Z']); }
  }
  class Object3D {
    constructor() {
      this.children = [];
      this.parent = null;
      this.visible = true;
      this.userData = {};
      this.position = new Vector3();
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = new Vector3(1, 1, 1);
      this.matrix = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
    }
    add(...items) { for (const c of items) { c.parent = this; this.children.push(c); } return this; }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
    updateMatrix() {
      this.matrix = {
        pos: [this.position.x, this.position.y, this.position.z],
        rot: [this.rotation.x, this.rotation.y, this.rotation.z],
        scale: [this.scale.x, this.scale.y, this.scale.z],
        clone() { return { pos: [...this.pos], rot: [...this.rot], scale: [...this.scale] }; },
      };
    }
    updateMatrixWorld() {}
  }
  class Group extends Object3D {}
  class Mesh extends Object3D {
    constructor(g, m) {
      super();
      this.isMesh = true;
      this.geometry = g;
      this.material = m;
      if (g?.type === 'TorusGeometry') stats.torusMeshes.push(this);
    }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, count) {
      super(g, m);
      this.isInstancedMesh = true;
      this.count = count;
      this.matrices = new Array(count);
      this.colors = new Array(count);
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = { needsUpdate: false };
      stats.instancedMeshes.push(this);
    }
    setMatrixAt(i, mat) { this.matrices[i] = mat; }
    setColorAt(i, col) { this.colors[i] = col; }
    computeBoundingBox() {}
    computeBoundingSphere() {}
    dispose() { stats.instancedDisposes++; }
  }
  class Mat {
    constructor(p = {}) {
      this.roughness = p.roughness ?? 0.5;
      this.metalness = p.metalness ?? 0;
      this.color = new Color(p.color ?? 0xffffff);
      this.emissive = new Color(p.emissive ?? 0);
      Object.assign(this, p, { color: this.color, emissive: this.emissive });
    }
    dispose() {}
  }
  class PhysicalMat extends Mat {
    constructor(p = {}) { super(p); this.isMeshPhysicalMaterial = true; }
  }
  class CanvasTexture {
    constructor(image) {
      this.isTexture = true;
      this.image = image;
      this.canvas = image;
      this.repeat = { set(x, y) { this.x = x; this.y = y; } };
    }
    dispose() { stats.textureDisposes++; }
  }
  class ExtrudeGeometry extends BaseGeo {
    constructor(shape, opts) {
      super('ExtrudeGeometry');
      this.shape = shape;
      this.opts = opts;
      stats.extrudes.push(this);
    }
  }
  class LatheGeometry extends BaseGeo {
    constructor(points, segments, phiStart, phiLength) {
      super('LatheGeometry');
      this.points = points;
      this.segments = segments;
      this.phiStart = phiStart;
      this.phiLength = phiLength;
      stats.lathes.push(this);
    }
  }

  const THREE = {
    Vector2, Vector3, Shape, Path: Shape, Object3D, Group, Mesh, InstancedMesh,
    MeshBasicMaterial: Mat,
    MeshStandardMaterial: Mat,
    MeshPhysicalMaterial: PhysicalMat,
    ExtrudeGeometry,
    LatheGeometry,
    TubeGeometry: class extends BaseGeo { constructor(curve) { super('TubeGeometry'); this.curve = curve; } },
    CylinderGeometry: class extends BaseGeo { constructor() { super('CylinderGeometry'); } },
    TorusGeometry: class extends BaseGeo { constructor(r, t) { super('TorusGeometry'); this.radius = r; this.tube = t; } },
    PlaneGeometry: class extends BaseGeo { constructor(w, h) { super('PlaneGeometry'); this.width = w; this.height = h; } },
    CatmullRomCurve3: class { constructor(pts) { this.pts = pts; } },
    RepeatWrapping: 1000,
    SRGBColorSpace: 'srgb',
  };
  if (includeColor) THREE.Color = Color;
  if (includeCanvasTex) THREE.CanvasTexture = CanvasTexture;
  return { THREE, stats };
}

function makeFakeBoundsThree() {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Sphere {
    constructor() { this.center = new Vector3(); this.radius = 0; }
  }
  class Box3 {
    constructor() {
      this.min = new Vector3(Infinity, Infinity, Infinity);
      this.max = new Vector3(-Infinity, -Infinity, -Infinity);
    }
    makeEmpty() {
      this.min.set(Infinity, Infinity, Infinity);
      this.max.set(-Infinity, -Infinity, -Infinity);
      return this;
    }
    isEmpty() { return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z; }
    expandByPoint(x, y, z) {
      this.min.x = Math.min(this.min.x, x);
      this.min.y = Math.min(this.min.y, y);
      this.min.z = Math.min(this.min.z, z);
      this.max.x = Math.max(this.max.x, x);
      this.max.y = Math.max(this.max.y, y);
      this.max.z = Math.max(this.max.z, z);
    }
    union(other) {
      if (other.isEmpty()) return this;
      this.expandByPoint(other.min.x, other.min.y, other.min.z);
      this.expandByPoint(other.max.x, other.max.y, other.max.z);
      return this;
    }
    setFromObject(obj) {
      this.makeEmpty();
      const walk = (node, ox, oy, oz) => {
        if (!node) return;
        const px = ox + (node.position?.x || 0);
        const py = oy + (node.position?.y || 0);
        const pz = oz + (node.position?.z || 0);
        if (node.isMesh && node.bounds) {
          this.expandByPoint(px + node.bounds.min[0], py + node.bounds.min[1], pz + node.bounds.min[2]);
          this.expandByPoint(px + node.bounds.max[0], py + node.bounds.max[1], pz + node.bounds.max[2]);
        }
        for (const c of node.children || []) walk(c, px, py, pz);
      };
      // Include ancestor offsets when measuring a child node directly
      let ax = 0, ay = 0, az = 0;
      for (let p = obj?.parent; p; p = p.parent) {
        ax += p.position?.x || 0;
        ay += p.position?.y || 0;
        az += p.position?.z || 0;
      }
      walk(obj, ax, ay, az);
      return this;
    }
    getCenter(out) {
      out.set(
        (this.min.x + this.max.x) * 0.5,
        (this.min.y + this.max.y) * 0.5,
        (this.min.z + this.max.z) * 0.5,
      );
      return out;
    }
    getSize(out) {
      out.set(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z);
      return out;
    }
    getBoundingSphere(out) {
      this.getCenter(out.center);
      const sz = new Vector3();
      this.getSize(sz);
      out.radius = Math.hypot(sz.x, sz.y, sz.z) * 0.5;
      return out;
    }
  }
  return { Box3, Vector3, Sphere };
}

function makeFakeNode(props = {}) {
  const node = {
    children: [],
    parent: null,
    visible: true,
    userData: {},
    position: { x: 0, y: 0, z: 0 },
    add(...items) { for (const c of items) { c.parent = this; this.children.push(c); } return this; },
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); },
    updateMatrixWorld() {},
    ...props,
  };
  return node;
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
    assert.ok(studio.lights?.key && studio.lights?.fill && studio.lights?.rim);
    studio.dispose();
    studio.dispose(); // idempotent
    assert.equal(envDisposed, 1);
    assert.equal(studio.scene.environment, null);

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

describe('studio-3d.mjs new helpers and upgrades', () => {
  it('roundedSlab & recessedFrame compute exact outer dims and stay safe on BaseGeo lacking rotateX', () => {
    const captured = [];
    class TrackShape {
      constructor() {
        this.holes = [];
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
    }
    const THREEWithRot = {
      Shape: TrackShape,
      Path: TrackShape,
      ExtrudeGeometry: class {
        constructor(shape, opts) {
          this.shape = shape; this.opts = opts; this.rotatedX = 0;
          captured.push(this);
        }
        center() { this.centered = true; }
        rotateX(rad) { this.rotatedX = rad; }
      },
    };

    const slab = roundedSlab(THREEWithRot, 2.4, 0.36, 1.6, { radius: 0.12, bevel: 0.04 });
    assert.ok(Math.abs((slab.shape.maxX - slab.shape.minX) + 2 * slab.opts.bevelSize - 2.4) < 1e-6);
    assert.ok(Math.abs((slab.shape.maxY - slab.shape.minY) + 2 * slab.opts.bevelSize - 1.6) < 1e-6);
    assert.ok(Math.abs(slab.opts.depth + 2 * slab.opts.bevelThickness - 0.36) < 1e-6);
    assert.ok(Math.abs(slab.rotatedX + Math.PI / 2) < 1e-6);

    const frameH = recessedFrame(THREEWithRot, 1.2, 0.72, 1.0, 0.52, 0.05, { bevel: 0.008, horizontal: true });
    assert.equal(frameH.shape.holes.length, 1);
    assert.ok(Math.abs((frameH.shape.maxX - frameH.shape.minX) + 2 * frameH.opts.bevelSize - 1.2) < 1e-6);
    assert.ok(Math.abs((frameH.shape.maxY - frameH.shape.minY) + 2 * frameH.opts.bevelSize - 0.72) < 1e-6);
    assert.ok(Math.abs(frameH.opts.depth + 2 * frameH.opts.bevelThickness - 0.05) < 1e-6);
    // Hole inner clear opening after inward bevel expansion matches innerW x innerD
    const hole = frameH.shape.holes[0];
    assert.ok(Math.abs((hole.maxX - hole.minX) - 2 * frameH.opts.bevelSize - 1.0) < 1e-6);
    assert.ok(Math.abs((hole.maxY - hole.minY) - 2 * frameH.opts.bevelSize - 0.52) < 1e-6);
    assert.ok(Math.abs(frameH.rotatedX + Math.PI / 2) < 1e-6);

    const frameV = recessedFrame(THREEWithRot, 0.2, 0.1, 0.12, 0.05, 0.03, { horizontal: false });
    assert.equal(frameV.rotatedX, 0);

    // Mock BaseGeo without rotateX must not throw
    const THREENoRotateX = {
      Shape: TrackShape,
      Path: TrackShape,
      ExtrudeGeometry: class {
        constructor(s, o) { this.shape = s; this.opts = o; }
        center() {}
      },
    };
    assert.doesNotThrow(() => roundedSlab(THREENoRotateX, 1, 0.2, 1));
    assert.doesNotThrow(() => recessedFrame(THREENoRotateX, 1, 1, 0.6, 0.6, 0.1));
  });

  it('latheProfile and tubeArc preserve precomputed seam normals and only recompute when absent', () => {
    let latheComputeCalls = 0;
    let tubeComputeCalls = 0;
    const makeThree = (hasNormal) => ({
      Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
      Vector3: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      CatmullRomCurve3: class { constructor(pts) { this.pts = pts; } },
      LatheGeometry: class {
        constructor(pts, segs, phiStart, phiLength) {
          this.pts = pts; this.segs = segs; this.phiStart = phiStart; this.phiLength = phiLength;
          this.attributes = hasNormal ? { position: {}, normal: {} } : { position: {} };
        }
        computeVertexNormals() { latheComputeCalls++; }
      },
      TubeGeometry: class {
        constructor() { this.attributes = hasNormal ? { position: {}, normal: {} } : { position: {} }; }
        computeVertexNormals() { tubeComputeCalls++; }
      },
    });

    const g1 = latheProfile(makeThree(true), [[0.1, 0], [0.2, 0.5]], { phiStart: 0.25, phiLength: 1.5 });
    assert.equal(latheComputeCalls, 0);
    assert.equal(g1.phiStart, 0.25);
    assert.equal(g1.phiLength, 1.5);
    tubeArc(makeThree(true), [[0, 0, 0], [1, 0, 0]]);
    assert.equal(tubeComputeCalls, 0);

    latheProfile(makeThree(false), [[0.1, 0], [0.2, 0.5]]);
    tubeArc(makeThree(false), [[0, 0, 0], [1, 0, 0]]);
    assert.equal(latheComputeCalls, 1);
    assert.equal(tubeComputeCalls, 1);
  });

  it('instanceTransforms computes boundingBox, applies optional item.color and shadow flags', () => {
    let bbComputed = 0;
    let bsComputed = 0;
    const colors = [];
    const THREE = {
      Color: class { constructor(v) { this.v = v; } },
      Object3D: class {
        constructor() {
          this.position = { set() {} };
          this.rotation = { set() {} };
          this.scale = { set() {} };
          this.matrix = {};
        }
        updateMatrix() {}
      },
      InstancedMesh: class {
        constructor(g, m, c) {
          this.count = c;
          this.instanceMatrix = { needsUpdate: false };
          this.instanceColor = { needsUpdate: false };
          this.userData = {};
        }
        setMatrixAt() {}
        setColorAt(i, c) { colors[i] = c.v; }
        computeBoundingBox() { bbComputed++; }
        computeBoundingSphere() { bsComputed++; }
      },
    };

    const m = instanceTransforms(THREE, {}, {}, [
      { pos: [0, 0, 0], color: 0x00ff00 },
      { pos: [1, 0, 0], color: 0xff0000 },
    ], { partId: 'vu', castShadow: true, receiveShadow: false });

    assert.equal(bbComputed, 1);
    assert.equal(bsComputed, 1);
    assert.deepEqual(colors, [0x00ff00, 0xff0000]);
    assert.equal(m.instanceColor.needsUpdate, true);
    assert.equal(m.castShadow, true);
    assert.equal(m.receiveShadow, false);
    assert.equal(m.userData.partId, 'vu');
  });

  it('measureBounds skips contactShadow/skipPick meshes and groundObject aligns bottom to y', () => {
    const THREE = makeFakeBoundsThree();
    const root = makeFakeNode();
    const body = makeFakeNode({ isMesh: true, bounds: { min: [-0.5, 0.25, -0.5], max: [0.5, 1.25, 0.5] } });
    const shadow = makeFakeNode({
      isMesh: true,
      bounds: { min: [-4.0, -0.001, -4.0], max: [4.0, -0.001, 4.0] },
      userData: { isContactShadow: true, skipPick: true },
    });
    root.add(body, shadow);

    const excluded = measureBounds(THREE, root);
    assert.equal(excluded.valid, true);
    assert.deepEqual(excluded.min, [-0.5, 0.25, -0.5]);
    assert.deepEqual(excluded.max, [0.5, 1.25, 0.5]);
    assert.deepEqual(excluded.center, [0, 0.75, 0]);
    assert.ok(excluded.radius < 1.0);

    const included = measureBounds(THREE, root, { includeShadow: true });
    assert.ok(included.radius > 5.0);

    const gRes = groundObject(THREE, root, 0);
    assert.equal(gRes.grounded, true);
    assert.ok(Math.abs(gRes.offsetY - (-0.25)) < 1e-6);
    assert.ok(Math.abs(gRes.bounds.min[1]) < 1e-6);

    // Fallback when THREE lacks Box3
    assert.equal(measureBounds({}, root).valid, false);
  });

  it('surfaceTextures stays pure ImageData for all 7 kinds, pbrMaterial supports roughnessMap, canvasTexture guards mocks', () => {
    const THREE = {
      CanvasTexture: class {
        constructor(canvas) {
          this.canvas = canvas;
          this.image = canvas;
          this.repeat = { set(x, y) { this.x = x; this.y = y; } };
        }
        dispose() {}
      },
      MeshStandardMaterial: class {
        constructor(p = {}) { Object.assign(this, p); this.userData = {}; }
      },
      MeshPhysicalMaterial: class {
        constructor(p = {}) { Object.assign(this, p); this.userData = {}; }
      },
      RepeatWrapping: 1000,
      SRGBColorSpace: 'srgb',
    };

    // Headless canvasTexture returns null safely
    assert.equal(canvasTexture(THREE, 64, 64, () => {}), null);

    // ImageData-only canvas mock (NO fillRect / fillText)
    const canvases = [];
    globalThis.document = {
      createElement() {
        const c = {
          width: 0, height: 0, lastImage: null,
          getContext() {
            return {
              createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
              putImageData: (img) => { c.lastImage = img; },
            };
          },
        };
        canvases.push(c);
        return c;
      },
    };
    try {
      // canvasTexture must return null safely when fillRect is absent
      assert.equal(canvasTexture(THREE, 64, 64, (ctx) => ctx.fillRect(0, 0, 10, 10)), null);

      for (const kind of ['grain', 'brushed', 'weave', 'wood', 'leather', 'knurl', 'anodized']) {
        const tex = surfaceTextures(THREE, { kind, size: 32, repeat: 4, seed: 1337, anisotropy: 8 });
        assert.ok(tex, `expected texture for ${kind}`);
        assert.equal(tex.wrapS, THREE.RepeatWrapping);
        assert.equal(tex.repeat.x, 4);
        assert.equal(tex.anisotropy, 8);
        const data = canvases.at(-1).lastImage.data;
        const vals = new Set();
        for (let i = 0; i < data.length; i += 4) {
          assert.equal(data[i + 3], 255);
          vals.add(data[i]);
        }
        assert.ok(vals.size > 10, `expected >10 distinct tonal values for ${kind}, got ${vals.size}`);
      }

      const roughMat = pbrMaterial(THREE, 'wood', { roughnessMap: true });
      assert.ok(roughMat.bumpMap);
      assert.ok(roughMat.roughnessMap);

      // Full 2D canvas mock enables canvasTexture
      let drew = false;
      globalThis.document = {
        createElement() {
          return {
            width: 0, height: 0,
            getContext() {
              return { fillRect() { drew = true; } };
            },
          };
        },
      };
      const cTex = canvasTexture(THREE, 128, 64, (ctx, w, h) => ctx.fillRect(0, 0, w, h), { repeat: [2, 3] });
      assert.ok(cTex);
      assert.equal(drew, true);
      assert.equal(cTex.colorSpace, 'srgb');
      assert.equal(cTex.repeat.x, 2);
      assert.equal(cTex.repeat.y, 3);
    } finally {
      delete globalThis.document;
    }
  });

  it('contactShadow is headless-safe (opacity 0 when no map) and renders two-stage radial & roundedRect shadows', () => {
    const THREE = {
      MeshBasicMaterial: class { constructor(p) { Object.assign(this, p); } dispose() {} },
      PlaneGeometry: class { constructor(w, d) { this.w = w; this.d = d; } dispose() {} },
      Mesh: class {
        constructor(g, m) { this.geometry = g; this.material = m; this.rotation = {}; this.position = {}; this.userData = {}; }
      },
      CanvasTexture: class { constructor(c) { this.c = c; } dispose() {} },
      SRGBColorSpace: 'srgb',
    };

    const headless = contactShadow(THREE, 3, 2, -0.001, 0.85);
    assert.equal(headless.mat.map, null);
    assert.equal(headless.mat.opacity, 0);
    assert.equal(headless.mat.polygonOffset, true);
    assert.equal(headless.mesh.renderOrder, -1);
    assert.equal(headless.mesh.position.y, -0.001);
    assert.equal(headless.mesh.userData.isContactShadow, true);
    assert.equal(headless.mesh.userData.skipPick, true);
    headless.dispose();
    headless.dispose();

    let lastImg = null;
    globalThis.document = {
      createElement() {
        return {
          width: 0, height: 0,
          getContext() {
            return {
              createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
              putImageData: (img) => { lastImg = img; },
            };
          },
        };
      },
    };
    try {
      for (const shape of ['radial', 'roundedRect']) {
        const sh = contactShadow(THREE, 3, 2, -0.001, 0.8, { shape, size: 32, color: '#201810', umbra: 0.5 });
        assert.ok(sh.mat.map);
        assert.equal(sh.mat.opacity, 0.8);
        assert.equal(lastImg.data[0], 0x20);
        assert.equal(lastImg.data[1], 0x18);
        assert.equal(lastImg.data[2], 0x10);
        const centerIdx = (16 * 32 + 16) * 4;
        const cornerIdx = 0;
        assert.ok(lastImg.data[centerIdx + 3] > 60, `expected dark umbra at center for ${shape}`);
        assert.equal(lastImg.data[cornerIdx + 3], 0, `expected 0 alpha at quad corner for ${shape}`);
        sh.dispose();
      }
    } finally {
      delete globalThis.document;
    }
  });

  it('createStudioEnvironment bakes and disposes lightformers; createStudio falls back cleanly and handles context restore', () => {
    let tempGeoDisposed = 0;
    let tempMatDisposed = 0;
    let pmremDisposed = 0;
    let envTargetDisposed = 0;
    const THREE = {
      AgXToneMapping: 6,
      ACESFilmicToneMapping: 4,
      SRGBColorSpace: 'srgb',
      PCFSoftShadowMap: 2,
      DoubleSide: 2,
      Color: class { constructor(c) { this.c = c; } multiplyScalar() { return this; } },
      WebGLRenderer: class {
        constructor() { this.shadowMap = { enabled: false, type: 0 }; }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() {}
      },
      Scene: class {
        constructor() { this.children = []; this.environment = null; }
        add(...items) { this.children.push(...items); }
        traverse(fn) { fn(this); for (const c of this.children) fn(c); }
      },
      PerspectiveCamera: class {
        constructor() { this.aspect = 1.5; this.position = { set() {} }; }
        updateProjectionMatrix() {}
        lookAt() {}
      },
      DirectionalLight: class {
        constructor() {
          this.position = { set() {} };
          this.shadow = { mapSize: { set() {} }, camera: {} };
        }
      },
      PlaneGeometry: class { dispose() { tempGeoDisposed++; } },
      MeshBasicMaterial: class {
        constructor(p) { this.color = new THREE.Color(p?.color ?? 0xffffff); }
        dispose() { tempMatDisposed++; }
      },
      Mesh: class {
        constructor(g, m) {
          this.geometry = g; this.material = m;
          this.position = { set() {} }; this.rotation = { set() {} };
        }
      },
      PMREMGenerator: class {
        fromScene() { return { texture: { isTexture: true }, dispose() { envTargetDisposed++; } }; }
        dispose() { pmremDisposed++; }
      },
    };

    const canvas = makeMockCanvas();
    let lostCount = 0;
    let restoredCount = 0;
    const studio = createStudio(THREE, canvas, {
      shadows: true,
      envPreset: 'warm',
      onContextLost: () => { lostCount++; },
      onContextRestored: () => { restoredCount++; },
    });

    assert.ok(studio.scene.environment?.isTexture);
    assert.ok(tempGeoDisposed >= 4);
    assert.ok(tempMatDisposed >= 4);
    assert.equal(pmremDisposed, 1);
    assert.equal(studio.renderer.shadowMap.enabled, true);
    assert.equal(studio.lights.key.castShadow, true);

    canvas.emit('webglcontextlost', { preventDefault() {} });
    canvas.emit('webglcontextrestored', {});
    assert.equal(lostCount, 1);
    assert.equal(restoredCount, 1);

    studio.dispose();
    assert.equal(envTargetDisposed, 1);
    assert.equal(studio.scene.environment, null);
    for (const set of canvas.listeners.values()) assert.equal(set.size, 0);

    // Minimal mock without PlaneGeometry returns null safely from createStudioEnvironment
    assert.equal(createStudioEnvironment({}, {}), null);
  });

  it('createOrbitViewer ignores contactShadow in framing, auto-sets tabindex, and exposes refit/focusOn', () => {
    const boundsThree = makeFakeBoundsThree();
    const THREE = {
      ...boundsThree,
      AgXToneMapping: 6,
      WebGLRenderer: class { setPixelRatio() {} setSize() {} render() {} dispose() {} },
      Scene: class { add() {} },
      PerspectiveCamera: class {
        constructor() { this.aspect = 1.5; this.near = 0.1; this.far = 60; this.position = { set() {} }; }
        updateProjectionMatrix() {}
        lookAt() {}
      },
      DirectionalLight: class { constructor() { this.position = { set() {} }; } },
    };

    const root = makeFakeNode();
    const body = makeFakeNode({
      isMesh: true,
      userData: { partId: 'chassis' },
      bounds: { min: [-0.5, 0, -0.5], max: [0.5, 1.0, 0.5] },
    });
    const dial = makeFakeNode({
      isMesh: true,
      userData: { partId: 'dial' },
      bounds: { min: [0.3, 0.8, 0.2], max: [0.5, 1.0, 0.4] },
    });
    const bigShadow = makeFakeNode({
      isMesh: true,
      userData: { isContactShadow: true, skipPick: true },
      bounds: { min: [-10, -0.001, -10], max: [10, -0.001, 10] },
    });
    root.add(body, dial, bigShadow);

    const canvas = makeMockCanvas({ withAttributes: true });
    const motion = { matches: true, addEventListener() {}, removeEventListener() {} };
    let restoredFired = 0;
    const viewer = createOrbitViewer(THREE, canvas, root, {
      autoRotate: false,
      motion,
      onContextRestored: () => { restoredFired++; },
    });

    assert.equal(canvas.getAttribute('tabindex'), '0');
    // Center Y must reflect body [0..1] (y = 0.5), NOT dragged down by huge shadow plane
    assert.ok(Math.abs(viewer.state().target[1] - 0.5) < 1e-6);

    const focused = viewer.focusOn('dial', { instant: true });
    assert.ok(focused);
    assert.ok(Math.abs(viewer.state().target[0] - 0.4) < 1e-6);
    assert.ok(Math.abs(viewer.state().target[1] - 0.9) < 1e-6);

    const refitted = viewer.refit(root, { resetPose: true, instant: true });
    assert.ok(refitted.radius < 1.2);
    assert.ok(Math.abs(viewer.state().target[1] - 0.5) < 1e-6);

    // Context lost pauses and context restored resumes
    canvas.emit('webglcontextlost', { preventDefault() {} });
    assert.equal(viewer.state().paused, true);
    canvas.emit('webglcontextrestored', {});
    assert.equal(viewer.state().paused, false);
    assert.equal(restoredFired, 1);

    viewer.dispose();
    for (const set of canvas.listeners.values()) assert.equal(set.size, 0);

    // Fallback handle also exposes refit/focusOn no-ops
    const fb = createOrbitViewer(null, null, null);
    assert.equal(fb.refit(), null);
    assert.equal(fb.focusOn('dial'), null);
  });

  it('createOrbitViewer resumeSpinDelay pauses auto-spin on user drag and cleans up timers on dispose', async () => {
    const THREE = {
      AgXToneMapping: 6,
      WebGLRenderer: class { setPixelRatio() {} setSize() {} render() {} dispose() {} },
      Scene: class { add() {} },
      PerspectiveCamera: class {
        constructor() { this.aspect = 1.5; this.position = { set() {} }; }
        updateProjectionMatrix() {}
        lookAt() {}
      },
      DirectionalLight: class { constructor() { this.position = { set() {} }; } },
    };
    const canvas = makeMockCanvas();
    const rafQueue = new Map();
    let seq = 0;
    const raf = (cb) => { const id = ++seq; rafQueue.set(id, cb); return id; };
    const caf = (id) => { rafQueue.delete(id); };
    const motion = { matches: false, addEventListener() {}, removeEventListener() {} };

    const viewer = createOrbitViewer(THREE, canvas, {}, {
      autoRotate: true,
      resumeSpinDelay: 25,
      motion,
      raf,
      caf,
      now: () => 16,
    });
    assert.equal(rafQueue.size, 1);

    // User keyboard orbit triggers spin hold
    canvas.emit('keydown', { key: 'ArrowRight', preventDefault() {} });
    const azAfterKey = viewer.state().az;
    // Drain scheduled easing frames while held; spin must not keep advancing indefinitely
    for (let i = 0; i < 40 && rafQueue.size > 0; i++) {
      const [id, cb] = [...rafQueue.entries()][0];
      rafQueue.delete(id);
      cb(100 + i * 32);
    }
    assert.equal(rafQueue.size, 0, 'loop should settle during resumeSpinDelay hold');
    assert.ok(viewer.state().az > azAfterKey - 1e-3);

    // Wait past resumeSpinDelay and confirm auto-spin reschedules
    await new Promise((r) => setTimeout(r, 45));
    assert.equal(rafQueue.size, 1, 'auto-spin should resume after resumeSpinDelay');

    viewer.dispose();
    assert.equal(rafQueue.size, 0);
  });

  it('auditScene catches Infinity and -Infinity as well as NaN without adding false-positive hints', () => {
    const mat = { roughness: 0.4, metalness: 0.1, color: { getHex: () => 0x888888 } };
    const makeInfRoot = (badVal) => ({
      traverse(fn) {
        fn({
          isMesh: true,
          visible: true,
          geometry: { type: 'ExtrudeGeometry', attributes: { position: { array: [0, badVal, 1] } } },
          material: mat,
          userData: { partId: 'a' },
        });
      },
    });
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const res = auditScene(makeInfRoot(bad));
      assert.equal(res.ok, false);
      assert.ok(res.issues.some((m) => /NaN/.test(m)));
    }
  });
});

describe('models-3d.mjs bug fixes and studio craft upgrades', () => {
  it('fixes all 3 inside-out Lathe domes/rivets, vessel collar Euler sign, closed throat, and contactShadow y = -0.001', () => {
    for (const name of Object.keys(MODEL_PRESETS)) {
      const { THREE, stats } = makeRichModelMockThree();
      const model = createArchetype(THREE, name);

      // Contact shadow at y = -0.001 on all 4 archetypes
      let shadowMesh = null;
      model.root.traverse((n) => { if (n.userData?.isContactShadow) shadowMesh = n; });
      assert.ok(shadowMesh, `${name} missing contactShadow`);
      assert.equal(shadowMesh.position.y, -0.001, `${name} contactShadow must be at y = -0.001`);

      // Check every small dome/rivet LatheGeometry winds bottom-to-top (pts[0].y <= pts.at(-1).y)
      for (const lathe of stats.lathes) {
        const pts = lathe.points;
        if (pts.length >= 4 && pts.length <= 6 && pts[0].x <= 0.002 && pts.at(-1).x <= 0.002) {
          assert.ok(
            pts[0].y < pts.at(-1).y,
            `${name} dome/rivet lathe must wind bottom-to-top, got y: ${pts[0].y} -> ${pts.at(-1).y}`,
          );
        }
      }

      if (name === 'vessel') {
        // Vessel body closes inner throat to axis (r <= 0.002 at end)
        const bodyLathe = model.parts.body.geometry;
        assert.ok(bodyLathe.points.at(-1).x <= 0.002, 'vessel inner throat must close to axis');

        // Collar rivets use fixed Euler sign rz = a - PI/2 -> (+cos a, 0, +sin a)
        const collarRivets = stats.instancedMeshes.find((m) => m.userData.partId === 'collar');
        assert.ok(collarRivets && collarRivets.count === 12);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const rot = collarRivets.matrices[i].rot;
          assert.ok(Math.abs(rot[0] - Math.PI / 2) < 1e-6);
          assert.ok(Math.abs(rot[2] - (a - Math.PI / 2)) < 1e-6, `collar rivet ${i} has inverted Euler rz`);
        }

        // Flutes sit strictly inside straight cylindrical belly y in [0.30, 1.04]
        const flutes = model.parts.flutes;
        const flutePts = flutes.geometry.points;
        const fluteY = flutes.matrices[0].pos[1];
        const minFluteY = fluteY + Math.min(...flutePts.map((p) => p.y));
        const maxFluteY = fluteY + Math.max(...flutePts.map((p) => p.y));
        assert.ok(minFluteY >= 0.30 && maxFluteY <= 1.04, `flutes [${minFluteY}, ${maxFluteY}] outside straight belly`);
      }

      if (name === 'electronics') {
        // Zero scaled torus button collars (only the single small status LED ring is a torus)
        assert.equal(stats.torusMeshes.length, 1, 'electronics button collars must use beveled recessed frames, not tori');
        // Kickstand kinematics keep bail flush at y = 0 across tilt 0..1 with dense corner anchors
        let kickPivot = null;
        model.root.traverse((n) => {
          if (n.userData?.partId === 'feet' && n.children?.some((c) => c.geometry?.type === 'TubeGeometry')) {
            kickPivot = n;
          }
        });
        assert.ok(kickPivot, 'electronics kickstand pivot missing');
        const bailMesh = kickPivot.children.find((c) => c.geometry?.type === 'TubeGeometry');
        assert.ok(bailMesh.geometry.curve.pts.length >= 11, 'bail curve should anchor bottom corners to prevent spline sag');
        const bailDown = 0.368 + 0.014;
        const bailZ = 0.014;
        for (const tilt of [0, 0.25, 0.5, 1.0]) {
          const p = model.setPose({ tilt });
          assert.equal(p.tilt, tilt);
          const alpha = tilt * 0.24;
          const hingeY = 0.08 + 0.02 * Math.cos(alpha) + 1.10 * Math.sin(alpha);
          const beta = -(kickPivot.rotation.x + alpha);
          const lowestBoxY = hingeY - (bailDown * Math.cos(beta) + bailZ * Math.sin(beta));
          assert.ok(Math.abs(lowestBoxY) < 1e-6, `kickstand lowestBoxY=${lowestBoxY} at tilt=${tilt}`);
        }
      }

      if (name === 'leather') {
        // Handle sits inside flapPivot while preserving parts.handle and partId: 'handle'
        assert.equal(model.parts.handle.parent, model.parts.flap);
        assert.equal(model.parts.handle.userData.partId, 'handle');
        // Leather material uses MeshPhysicalMaterial with sheen
        let leatherMat = null;
        model.parts.body.traverse((n) => { if (n.isMesh && !leatherMat) leatherMat = n.material; });
        assert.equal(leatherMat.isMeshPhysicalMaterial, true);
        assert.ok(leatherMat.sheen > 0);
        // Brass keeper loops sit horizontally around lowerStrap (world z = 0.486 - 0.050 = 0.436)
        const buckle0 = model.parts.buckles.children[0];
        const keeperMesh = buckle0.children[3];
        assert.ok(keeperMesh && keeperMesh.geometry?.shape?.holes?.length === 1);
        assert.ok(Math.abs((buckle0.position.z + keeperMesh.position.z) - 0.436) < 1e-6, 'keeper Z must align with lowerStrap');
        // Brass base feet studs sit at y = 0.022 with rx = PI (0.022 dome touches exact y = 0.000)
        const hwRivets = stats.instancedMeshes.find((m) => m.userData.partId === 'hardware' && m.count === 8);
        assert.ok(hwRivets);
        const footStud = hwRivets.matrices.at(-1);
        assert.ok(Math.abs(footStud.pos[1] - 0.022) < 1e-6);
        assert.ok(Math.abs(footStud.rot[0] - Math.PI) < 1e-6);
      }

      if (name === 'keydeck') {
        // USB-C collar protrudes cleanly outside rear weight face (z < -0.565)
        const usbCollar = model.parts.weight.children.find(
          (c) => c.geometry?.type === 'ExtrudeGeometry' && c.geometry.shape?.holes?.length === 1,
        );
        assert.ok(usbCollar, 'keydeck USB-C collar frame missing');
        assert.ok(usbCollar.position.z < -0.565, `USB-C collar z=${usbCollar.position.z} is buried inside weight`);

        // Wedge bottom raised to y >= 0.044 so skids (y=0..0.024) are never swallowed
        const wedgeMesh = model.parts.case.children[0];
        const yMoves = wedgeMesh.geometry.shape.ops.filter((op) => op[0] === 'M' || op[0] === 'L').map((op) => op[2]);
        assert.ok(Math.min(...yMoves) >= 0.044, 'keydeck wedge bottom must clear skids after bevel');

        // Spacebar uses dedicated 6.25u width-matched geometry with scale.x === 1 (no 7x bevel stretch)
        const keyInstanced = stats.instancedMeshes.filter((m) => m.userData.partId === 'keycaps');
        const spaceInst = keyInstanced.find((m) => m.count === 1);
        assert.ok(spaceInst, 'keydeck spacebar must have its own width-matched geometry');
        assert.equal(spaceInst.matrices[0].scale[0], 1);

        // Knob includes instanced knurl flutes
        const knobFlutes = stats.instancedMeshes.find((m) => m.userData.partId === 'knob');
        assert.ok(knobFlutes && knobFlutes.count >= 16);
      }

      model.dispose();
    }
  });

  it('supports detail: lite, shadow: false, textures: false, custom label/screen text, and disposes canvas textures', () => {
    globalThis.document = {
      createElement() {
        return {
          width: 0, height: 0,
          getContext() {
            return {
              createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
              putImageData() {},
              fillRect() {},
              strokeRect() {},
              fillText() {},
              beginPath() {},
              moveTo() {},
              lineTo() {},
              stroke() {},
              setLineDash() {},
            };
          },
        };
      },
    };
    try {
      for (const name of Object.keys(MODEL_PRESETS)) {
        const { THREE, stats } = makeRichModelMockThree();
        const model = createArchetype(THREE, name, {
          detail: 'lite',
          shadow: true,
          textures: true,
          labelText: 'CUSTOM TEST',
          screenText: '192 kHz · STUDIO',
        });
        const audit = auditScene(model.root, { scene: { environment: { isTexture: true } }, minMaterials: 3 });
        assert.equal(audit.ok, true, `${name} lite audit failed: ${JSON.stringify(audit)}`);
        assert.equal(audit.hints.length, 0, `${name} lite had hints: ${JSON.stringify(audit.hints)}`);
        model.setFinish(model.finishes[1]);
        model.dispose();
        assert.ok(stats.instancedDisposes > 0, `${name} did not dispose InstancedMeshes`);
        assert.ok(stats.textureDisposes > 0, `${name} did not dispose procedural/canvas textures`);

        const { THREE: T2 } = makeRichModelMockThree();
        const noShadow = createArchetype(T2, name, { shadow: false, textures: false });
        let foundShadow = false;
        noShadow.root.traverse((n) => { if (n.userData?.isContactShadow) foundShadow = true; });
        assert.equal(foundShadow, false, `${name} with shadow:false should omit contactShadow`);
        noShadow.dispose();
      }
    } finally {
      delete globalThis.document;
    }
  });
});
