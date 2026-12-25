import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unit, phase, follow, scrollScene } from '../../skills/3dweb/assets/scroll-scene.mjs';
import { onTap, partPicker, zoomSpan, arc } from '../../skills/3dweb/assets/inspect-parts.mjs';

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

describe('inspect-parts.mjs', () => {
  it('zoomSpan interpolates logarithmically and arc takes shortest path', () => {
    assert.ok(Math.abs(zoomSpan(1, 4, 0.5) - 2) < 1e-9);
    assert.equal(zoomSpan(2, 8, 0), 2);
    assert.equal(zoomSpan(2, 8, 1), 8);

    const mid = arc(3.0, -3.0, 0.5);
    assert.ok(Math.abs(mid) > 3.0, `expected shortest arc across PI, got ${mid}`);
    assert.ok(Math.abs(arc(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-9);
  });

  it('onTap fires on clean primary tap, cancels on drag or pointercancel, and unsubscribes cleanly', () => {
    const el = makeEventTarget();
    const taps = [];
    const stop = onTap(el, (e) => taps.push(e.clientX), 8);

    // Clean tap within tolerance
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    el.emit('pointermove', { pointerId: 1, clientX: 104, clientY: 103 });
    el.emit('pointerup', { pointerId: 1, clientX: 104, clientY: 103 });
    assert.deepEqual(taps, [104]);

    // Drag beyond tolerance cancels tap
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, clientX: 100, clientY: 100 });
    el.emit('pointermove', { pointerId: 2, clientX: 120, clientY: 100 });
    el.emit('pointerup', { pointerId: 2, clientX: 120, clientY: 100 });
    assert.deepEqual(taps, [104]);

    // pointercancel cancels tap
    el.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 3, clientX: 50, clientY: 50 });
    el.emit('pointercancel', { pointerId: 3 });
    el.emit('pointerup', { pointerId: 3, clientX: 50, clientY: 50 });
    assert.deepEqual(taps, [104]);

    // Non-primary or right-click ignored
    el.emit('pointerdown', { isPrimary: true, button: 2, pointerId: 4, clientX: 50, clientY: 50 });
    el.emit('pointerup', { pointerId: 4, clientX: 50, clientY: 50 });
    assert.deepEqual(taps, [104]);

    stop();
    assert.equal(el.listenerCount('pointerdown'), 0);
    assert.equal(el.listenerCount('pointerup'), 0);
  });

  it('partPicker converts screen coords to NDC and filters hidden/skipPick/invisible-material hits', () => {
    let lastNdc = null;
    const invisibleParent = { visible: false, userData: {}, parent: null };
    const skipParent = { visible: true, userData: { skipPick: true }, parent: null };
    const visibleParent = { visible: true, userData: {}, parent: null };
    const hits = [
      { object: { visible: true, userData: {}, parent: invisibleParent, material: { visible: true, opacity: 1 } } },
      { object: { visible: true, userData: {}, parent: skipParent, material: { visible: true, opacity: 1 } } },
      { object: { visible: true, userData: {}, parent: visibleParent, material: { visible: true, opacity: 0 } } },
      { object: { visible: true, userData: { partId: 'dial' }, parent: visibleParent, material: [{ visible: false }, { visible: true, opacity: 1 }] }, face: { materialIndex: 1 }, instanceId: 3 },
    ];
    const THREE = {
      Vector2: class {
        set(x, y) { this.x = x; this.y = y; return this; }
      },
      Raycaster: class {
        constructor() { this.layers = { mask: 0 }; }
        setFromCamera(pt) { lastNdc = { x: pt.x, y: pt.y }; }
        intersectObject() { return hits; }
      },
    };
    const canvas = { getBoundingClientRect: () => ({ left: 100, top: 50, right: 300, bottom: 250, width: 200, height: 200 }) };
    const pick = partPicker(THREE, canvas, { layers: { mask: 7 } }, {});

    assert.equal(pick(50, 100), null); // outside canvas
    const hit = pick(200, 150); // exact center -> NDC (0, 0)
    assert.deepEqual(lastNdc, { x: 0, y: 0 });
    assert.equal(hit.object.userData.partId, 'dial');
    assert.equal(hit.instanceId, 3);
  });
});

describe('scroll-scene.mjs', () => {
  it('unit, phase, and follow behave accurately and converge', () => {
    assert.equal(unit(-1), 0);
    assert.equal(unit(0.4), 0.4);
    assert.equal(unit(2), 1);

    assert.equal(phase(0.1, 0.2, 0.8), 0);
    assert.ok(Math.abs(phase(0.5, 0.2, 0.8) - 0.5) < 1e-12);
    assert.equal(phase(0.9, 0.2, 0.8), 1);

    const s = { x: 0, v: 0 };
    for (let i = 0; i < 60; i++) follow(s, 1, 1 / 60);
    assert.equal(s.x, 1);
    assert.equal(s.v, 0);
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

      // Pause suppresses rendering until unpaused
      const beforePause = renders.length;
      ctrl.pause(true);
      ctrl.refresh();
      flush(2900);
      assert.equal(renders.length, beforePause);
      ctrl.pause(false);
      flush(2920);
      assert.ok(renders.length > beforePause);

      // Reduced motion uses manual go() directly
      motion.matches = true;
      motion.emit('change');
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
    } finally {
      Object.assign(globalThis, saved);
    }
  });
});
