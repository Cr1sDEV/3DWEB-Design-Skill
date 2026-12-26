import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  revealChars,
  milestoneTrack,
  steppedDrawer,
  sheetObserver,
  frameIndex,
  coverRect,
  frameScrub,
  columnParallax,
  scrollSpine,
} from '../../skills/3dweb/assets/stage-choreo.mjs';

function makeMockDomNode(tag = 'div', text = '') {
  const attrs = new Map();
  const vars = {};
  const node = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    dataset: {},
    children: [],
    attrs,
    vars,
    style: {
      transform: '',
      strokeDasharray: '',
      strokeDashoffset: '',
      opacity: '',
      setProperty(k, v) { vars[k] = v; },
      removeProperty(k) { delete vars[k]; },
    },
    get textContent() {
      return this._text;
    },
    set textContent(v) {
      this._text = String(v);
      if (v === '') this.children = [];
    },
    _text: text,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(child) { this.children.push(child); return child; },
  };
  return node;
}

describe('stage-choreo.mjs', () => {
  it('revealChars respects reduced motion, preserves graphemes (ZWJ emoji & combining marks), and restores pre-existing aria-label', () => {
    const savedDoc = globalThis.document;
    globalThis.document = {
      createElement: (tag) => makeMockDomNode(tag),
      createTextNode: (t) => ({ nodeType: 3, textContent: t }),
    };

    try {
      // Reduced motion: does NOT split or overwrite aria-label
      const elRed = makeMockDomNode('h1', 'Hola');
      elRed.setAttribute('aria-label', 'Saludo');
      const stopRed = revealChars(elRed, { motion: { matches: true } });
      assert.equal(elRed.dataset.reveal, 'reduced');
      assert.equal(elRed.children.length, 0);
      assert.equal(elRed.textContent, 'Hola');
      assert.equal(elRed.getAttribute('aria-label'), 'Saludo');
      stopRed();
      assert.equal(elRed.dataset.reveal, undefined);
      assert.equal(elRed.getAttribute('aria-label'), 'Saludo');

      // Non-reduced with ZWJ emoji & combining diacritic + pre-existing aria-label
      const el = makeMockDomNode('h1', 'e\u0301 👨‍👩‍👧‍👦');
      el.setAttribute('aria-label', 'Etiqueta previa');
      const cleanup = revealChars(el, { stagger: 20, motion: { matches: false } });
      assert.equal(el.dataset.reveal, 'ready');
      assert.equal(el.getAttribute('aria-label'), 'Etiqueta previa');
      // Expect: mask('e\u0301'), textNode(' '), mask('👨‍👩‍👧‍👦')
      assert.equal(el.children.length, 3);
      assert.equal(el.children[0].children[0].textContent, 'e\u0301');
      assert.equal(el.children[0].children[0].vars['--char-delay'], '0ms');
      assert.equal(el.children[1].nodeType, 3);
      assert.equal(el.children[2].children[0].textContent, '👨‍👩‍👧‍👦');
      assert.equal(el.children[2].children[0].vars['--char-delay'], '20ms');

      cleanup();
      assert.equal(el.dataset.reveal, undefined);
      assert.equal(el.getAttribute('aria-label'), 'Etiqueta previa');
      assert.equal(el.textContent, 'e\u0301 👨‍👩‍👧‍👦');

      // Without pre-existing aria-label: sets raw text and removes on cleanup
      const elAuto = makeMockDomNode('h2', 'Dos palabras');
      const cleanupWord = revealChars(elAuto, { by: 'word', motion: { matches: false } });
      assert.equal(elAuto.getAttribute('aria-label'), 'Dos palabras');
      assert.equal(elAuto.children.length, 3);
      assert.equal(elAuto.children[0].children[0].textContent, 'Dos');
      assert.equal(elAuto.children[2].children[0].textContent, 'palabras');
      cleanupWord();
      assert.equal(elAuto.hasAttribute('aria-label'), false);
    } finally {
      globalThis.document = savedDoc;
    }
  });

  it('milestoneTrack guards NaN/invalid indices, unobserves on once:true, and handles scanMs timers', async () => {
    const savedIO = globalThis.IntersectionObserver;
    const observed = new Set();
    const unobserved = [];
    let ioCallback = null;
    let disconnected = false;

    globalThis.IntersectionObserver = class {
      constructor(cb) { ioCallback = cb; }
      observe(n) { observed.add(n); }
      unobserve(n) { observed.delete(n); unobserved.push(n); }
      disconnect() { disconnected = true; observed.clear(); }
    };

    try {
      const n0 = { nodeType: 1, dataset: {} };
      const n1 = { nodeType: 1, dataset: {} };
      const hits = [];
      const track = milestoneTrack([n0, n1], (s) => hits.push(s.index), {
        once: true,
        scanMs: 15,
        motion: { matches: false },
      });

      assert.equal(observed.size, 2);

      // Invalid indices never corrupt visited or active
      track.trigger(NaN);
      track.trigger(-1);
      track.trigger(1.5);
      track.trigger(99);
      assert.equal(track.state().count, 0);
      assert.equal(track.state().index, -1);

      // IO intersection triggers hit, sets scanning -> done, and calls unobserve because once: true
      ioCallback([{ isIntersecting: true, target: n0 }]);
      assert.deepEqual(hits, [0]);
      assert.equal(n0.dataset.milestone, 'scanning');
      assert.deepEqual(unobserved, [n0]);

      // Repeat trigger with once: true is ignored
      track.trigger(0);
      assert.deepEqual(hits, [0]);

      await new Promise((r) => setTimeout(r, 30));
      assert.equal(n0.dataset.milestone, 'done');

      // reset() clears visited and re-observes nodes
      track.reset();
      assert.equal(track.state().count, 0);
      assert.equal(n0.dataset.milestone, 'idle');
      assert.equal(observed.has(n0), true);

      // Reduced motion skips scanning straight to done
      const n2 = { nodeType: 1, dataset: {} };
      const redTrack = milestoneTrack([n2], null, { observe: false, scanMs: 500, motion: { matches: true } });
      redTrack.trigger(0);
      assert.equal(n2.dataset.milestone, 'done');
      redTrack.destroy();

      track.destroy();
      assert.equal(disconnected, true);
    } finally {
      globalThis.IntersectionObserver = savedIO;
    }
  });

  it('steppedDrawer guards NaN, closes on first toggle() after set(total)/finish(), and supports reset/destroy', () => {
    const el = makeMockDomNode('aside');
    const motion = { matches: false };
    const drawer = steppedDrawer(el, { total: 4, steps: 6, peek: 0.88, motion });

    assert.equal(el.vars['--drawer-offset'], '88.00%');
    assert.equal(el.dataset.drawerStage, '0');

    // NaN inputs never write NaN%
    drawer.set(NaN, NaN);
    assert.ok(!el.vars['--drawer-offset'].includes('NaN'));
    assert.equal(el.vars['--drawer-steps'], '6');

    const badInit = steppedDrawer(makeMockDomNode('aside'), { total: NaN, steps: NaN, peek: NaN });
    assert.equal(badInit.current().total, 4);

    // set(total) marks drawer open so first toggle() immediately closes it visually
    drawer.set(2);
    assert.equal(el.vars['--drawer-offset'], '44.00%');
    const atTop = drawer.set(4);
    assert.equal(atTop.level, 1);
    assert.equal(atTop.open, true);
    assert.equal(el.vars['--drawer-offset'], '0.00%');

    const afterToggle = drawer.toggle();
    assert.equal(afterToggle.open, false);
    assert.equal(afterToggle.stage, 2);
    assert.equal(el.vars['--drawer-offset'], '44.00%');

    // toggle() again opens back to full
    const reopened = drawer.toggle();
    assert.equal(reopened.open, true);
    assert.equal(el.vars['--drawer-offset'], '0.00%');

    // finish() followed by toggle() closes back to prevStage (2)
    drawer.set(1);
    drawer.finish(12);
    assert.equal(el.vars['--drawer-steps'], '12');
    assert.equal(el.vars['--drawer-offset'], '0.00%');
    const closedFromFinish = drawer.toggle();
    assert.equal(closedFromFinish.open, false);
    assert.equal(closedFromFinish.stage, 1);

    // Reduced motion forces 1 step
    motion.matches = true;
    drawer.set(2, 10);
    assert.equal(el.vars['--drawer-steps'], '1');

    // reset() returns to stage 0
    const resetRes = drawer.reset();
    assert.equal(resetRes.stage, 0);
    assert.equal(resetRes.open, false);
    assert.equal(el.vars['--drawer-offset'], '88.00%');

    // destroy() cleans CSS custom properties & dataset
    drawer.destroy();
    assert.equal(el.vars['--drawer-offset'], undefined);
    assert.equal(el.dataset.drawerStage, undefined);
  });

  it('sheetObserver uses latest batch entry instead of stale entries.some()', () => {
    const savedIO = globalThis.IntersectionObserver;
    let ioCallback = null;
    let disconnected = false;
    globalThis.IntersectionObserver = class {
      constructor(cb) { ioCallback = cb; }
      observe() {}
      disconnect() { disconnected = true; }
    };

    try {
      const sheet = { dataset: {} };
      const states = [];
      const stop = sheetObserver(sheet, (s) => states.push(s.covered));

      // Batch [true, false] -> latest entry is false, must NOT report stale true
      ioCallback([{ isIntersecting: true }, { isIntersecting: false }]);
      assert.deepEqual(states, [false]);
      assert.equal(sheet.dataset.sheetActive, 'false');

      // Batch [false, true] -> latest entry is true
      ioCallback([{ isIntersecting: false }, { isIntersecting: true }]);
      assert.deepEqual(states, [false, true]);
      assert.equal(sheet.dataset.sheetActive, 'true');

      // Empty batch ignored
      ioCallback([]);
      assert.deepEqual(states, [false, true]);

      stop();
      assert.equal(disconnected, true);
    } finally {
      globalThis.IntersectionObserver = savedIO;
    }
  });

  it('frameIndex and coverRect guard NaN and non-positive dimensions', () => {
    assert.equal(frameIndex(NaN, 10), 0);
    assert.equal(frameIndex(0.5, NaN), 0);
    assert.equal(frameIndex(0.5, 11), 5);
    assert.equal(frameIndex(Infinity, 11), 10);

    const bad = coverRect(NaN, 100, 400, 300);
    assert.deepEqual(bad, { dx: 0, dy: 0, dw: 400, dh: 300 });
    const badDst = coverRect(100, 100, NaN, -5);
    assert.deepEqual(badDst, { dx: 0, dy: 0, dw: 0, dh: 0 });
  });

  it('frameScrub handles onReady, onFrame, onError, variant switch reset, motion change, resize/redraw, and bitmap close on destroy()', async () => {
    const draws = [];
    const ctx = {
      clearRect() {},
      drawImage: (img, dx, dy, dw, dh) => draws.push({ id: img.id, dx, dy, dw, dh }),
    };
    const canvas = { width: 400, height: 400, getContext: () => ctx };
    const pending = new Map();
    const closed = [];
    const makeImg = (id, w = 800, h = 400) => ({
      id,
      naturalWidth: w,
      naturalHeight: h,
      close() { closed.push(id); },
    });
    const loadImage = (url) => new Promise((resolve, reject) => {
      pending.set(url, { resolve, reject });
    });

    const mediaListeners = [];
    const media = {
      matches: false,
      addEventListener: (_, fn) => mediaListeners.push(fn),
      removeEventListener: (_, fn) => {
        const i = mediaListeners.indexOf(fn);
        if (i >= 0) mediaListeners.splice(i, 1);
      },
    };
    const motionListeners = [];
    const motion = {
      matches: false,
      addEventListener: (_, fn) => motionListeners.push(fn),
      removeEventListener: (_, fn) => {
        const i = motionListeners.indexOf(fn);
        if (i >= 0) motionListeners.splice(i, 1);
      },
    };

    const readyEvents = [];
    const frameEvents = [];
    const errorEvents = [];

    const scrub = frameScrub(canvas, {
      count: 6,
      src: (i) => `desk-${i}.webp`,
      mobileSrc: (i) => `mob-${i}.webp`,
      preload: 1,
      staticFrame: 0,
      media,
      motion,
      loadImage,
      onReady: (e) => readyEvents.push(e),
      onFrame: (e) => frameEvents.push(e),
      onError: (e) => errorEvents.push(e),
    });

    // Render frame 0 -> loads desk-0 and preloads desk-1
    scrub.render(0);
    pending.get('desk-0.webp').resolve(makeImg('desk-0'));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(readyEvents.length, 1);
    assert.equal(scrub.state().drawn, 0);

    // Load error reports to onError without crashing
    pending.get('desk-1.webp').reject(new Error('network fail'));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(errorEvents.length, 1);
    assert.equal(errorEvents[0].url, 'desk-1.webp');

    // resize(w, h) updates canvas dimensions and redraws with recomputed coverRect
    const beforeResize = draws.length;
    scrub.resize(800, 200);
    assert.equal(canvas.width, 800);
    assert.equal(canvas.height, 200);
    assert.equal(draws.length, beforeResize + 1);
    assert.equal(draws.at(-1).dw, 800);

    // Switch to mobile variant at frame 3 -> resets drawn = -1 so preloaded mob-2 draws immediately when it arrives first!
    scrub.render(0.6); // frame 3
    media.matches = true;
    for (const fn of mediaListeners) fn();
    assert.equal(scrub.state().mobile, true);
    assert.equal(scrub.state().drawn, -1);
    pending.get('mob-2.webp').resolve(makeImg('mob-2', 400, 800));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(scrub.state().drawn, 2);
    assert.equal(draws.at(-1).id, 'mob-2');

    // Motion preference change immediately snaps to staticFrame (0)
    motion.matches = true;
    for (const fn of motionListeners) fn();
    assert.equal(scrub.state().index, 0);

    // In-flight image resolving after destroy() is closed and not drawn
    motion.matches = false;
    scrub.setFrame(5);
    const drawsBeforeDestroy = draws.length;
    scrub.destroy();
    assert.equal(mediaListeners.length, 0);
    assert.equal(motionListeners.length, 0);
    assert.ok(closed.includes('desk-0'));
    assert.ok(closed.includes('mob-2'));
    assert.equal(scrub.state().loaded, 0);

    pending.get('mob-5.webp').resolve(makeImg('mob-5'));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(draws.length, drawsBeforeDestroy);
    assert.ok(closed.includes('mob-5'));

    // Non-finite config values never yield NaN
    const safeScrub = frameScrub(null, { count: NaN, staticFrame: NaN, preload: NaN });
    assert.equal(safeScrub.setFrame(NaN).index, 0);
    safeScrub.destroy();
  });

  it('columnParallax guards invalid speed strings and NaN progress', () => {
    const validCol = makeMockDomNode('div');
    validCol.dataset.parallaxSpeed = '-0.5';
    const badCol = makeMockDomNode('div');
    badCol.dataset.parallaxSpeed = 'not-a-number';

    const px = columnParallax([validCol, badCol, { el: makeMockDomNode('div'), speed: NaN }], {
      maxShift: 40,
      minWidth: 768,
      width: 1200,
      motion: { matches: false },
    });

    const out = px.update(1);
    assert.deepEqual(out, [-20, 0, 0]);
    assert.equal(validCol.style.transform, 'translate3d(0, -20px, 0)');
    assert.equal(badCol.style.transform, 'translate3d(0, 0px, 0)');

    // NaN progress treated safely as 0
    const nanOut = px.update(NaN);
    assert.deepEqual(nanOut, [20, 0, 0]);
    px.destroy();
    assert.equal(validCol.style.transform, '');
  });

  it('scrollSpine guards DOMException on empty path, NaN stops, and supports refresh() after resize', () => {
    // 1. Throwing getTotalLength / getPointAtLength (e.g. empty path d="") never crashes
    const brokenPath = {
      ...makeMockDomNode('path'),
      getTotalLength() { throw new Error('DOMException: empty path'); },
      getPointAtLength() { throw new Error('DOMException: empty path'); },
    };
    const safeSpine = scrollSpine(brokenPath, {
      stops: [NaN, { at: NaN, el: makeMockDomNode('div') }, { at: 0.5, el: makeMockDomNode('div') }],
      motion: { matches: false },
    });
    assert.equal(safeSpine.state().length, 100);
    const res = safeSpine.update(0.5);
    assert.equal(res.offset, 50);
    assert.equal(res.point, null);
    assert.equal(res.activeStop, 2);

    // 2. Dynamic SVG path resize -> refresh() re-measures totalLen and updates dash/dot
    let pathLen = 0; // initially hidden (display:none) -> falls back to 100
    const svgPath = {
      ...makeMockDomNode('path'),
      getTotalLength: () => pathLen,
      getPointAtLength: (d) => ({ x: 10, y: d }),
    };
    const dot = makeMockDomNode('circle');
    const spine = scrollSpine(svgPath, { dotEl: dot, motion: { matches: false } });
    assert.equal(spine.state().length, 100);

    spine.update(0.5);
    assert.equal(svgPath.style.strokeDasharray, '100');
    assert.equal(svgPath.style.strokeDashoffset, '50');
    assert.equal(dot.getAttribute('cy'), '50');

    // SVG becomes visible / resizes to length 600
    pathLen = 600;
    const refreshed = spine.refresh();
    assert.equal(spine.state().length, 600);
    assert.equal(refreshed.offset, 300);
    assert.equal(svgPath.style.strokeDasharray, '600');
    assert.equal(svgPath.style.strokeDashoffset, '300');
    assert.equal(dot.getAttribute('cy'), '300');
  });
});
