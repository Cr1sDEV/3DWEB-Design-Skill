import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unit, easeStep, blendPose, stepScene } from '../../skills/3dweb/assets/step-scene.mjs';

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
    emit(type, ev = { preventDefault() {} }) {
      for (const fn of [...(listeners.get(type) || [])]) fn(ev);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
    ...extra,
  };
}

function makeClockRaf() {
  let clock = 0;
  const queue = new Map();
  let nextId = 0;
  const raf = (cb) => {
    const id = ++nextId;
    queue.set(id, cb);
    return id;
  };
  const caf = (id) => { queue.delete(id); };
  const stepTo = (dtMs) => {
    clock += dtMs;
    const batch = [...queue.entries()];
    queue.clear();
    for (const [, cb] of batch) cb(clock);
  };
  const drain = (maxSteps = 40, dtMs = 50) => {
    for (let i = 0; i < maxSteps && queue.size; i++) stepTo(dtMs);
  };
  return { raf, caf, now: () => clock, stepTo, drain, pendingCount: () => queue.size };
}

function makeEl(dataset = {}) {
  const attrs = {};
  const vars = {};
  return makeEventTarget({
    dataset,
    attrs,
    vars,
    disabled: false,
    textContent: '',
    focused: false,
    style: { setProperty: (k, v) => { vars[k] = v; } },
    setAttribute: (k, v) => { attrs[k] = v; },
    focus() { this.focused = true; },
  });
}

describe('step-scene.mjs', () => {
  it('unit, easeStep, and blendPose handle NaN, shortest arc, log zoom, and vectors', () => {
    assert.equal(unit(-5), 0);
    assert.equal(unit(0.5), 0.5);
    assert.equal(unit(5), 1);
    assert.equal(unit(NaN), 0);
    assert.equal(unit(undefined), 0);

    assert.equal(easeStep(0), 0);
    assert.equal(easeStep(1), 1);
    assert.equal(easeStep(NaN), 0);

    const mid = blendPose(
      { az: 3.0, dist: 1, target: [0, 0, 0], label: 'a' },
      { az: -3.0, dist: 4, target: [2, 4, 6], label: 'b' },
      0.5,
    );
    assert.ok(Math.abs(mid.az) > 3.0);
    assert.ok(Math.abs(mid.dist - 2) < 1e-9);
    assert.deepEqual(mid.target, [1, 2, 3]);
    assert.equal(mid.label, 'b');

    // NaN t falls back cleanly to start pose (t=0)
    const fallback = blendPose({ az: 1, dist: 2 }, { az: 2, dist: 8 }, NaN);
    assert.equal(fallback.az, 1);
    assert.equal(fallback.dist, 2);

    // Invalid steps throws RangeError
    assert.throws(() => stepScene(0, () => {}), RangeError);
    assert.throws(() => stepScene([], () => {}), RangeError);
  });

  it('preserves first-frame dt=0 on mid-transition interruption and handles NaN/0 durations cleanly', () => {
    const ctl = makeClockRaf();
    const frames = [];
    const steps = [
      { id: 's0', az: 0, explode: 0 },
      { id: 's1', az: 1.0, explode: 1, duration: NaN },
      { id: 's2', az: 2.0, explode: 0.2, duration: 0 },
    ];
    const tour = stepScene(steps, (s) => frames.push(s), {
      duration: 0.4,
      motion: { matches: false },
      raf: ctl.raf,
      caf: ctl.caf,
      now: ctl.now,
    });

    ctl.stepTo(0);
    assert.equal(frames.at(-1).index, 0);

    // Step with NaN duration falls back to default duration (0.4s) without producing NaN
    tour.go(1);
    ctl.stepTo(0);
    ctl.stepTo(80);
    ctl.stepTo(80);
    ctl.stepTo(40);
    const mid = frames.at(-1);
    assert.ok(mid.t > 0.1 && mid.t < 0.9);
    assert.ok(Number.isFinite(mid.pose.explode));
    const savedExplode = mid.pose.explode;

    // Interrupt with go(0): first frame must keep exact interrupted pose (dt = 0)
    tour.go(0, { duration: NaN });
    ctl.stepTo(0);
    assert.ok(Math.abs(frames.at(-1).pose.explode - savedExplode) < 1e-6);
    ctl.drain();
    assert.equal(frames.at(-1).index, 0);
    assert.equal(frames.at(-1).moving, false);

    // duration: 0 snaps cleanly in a single frame
    tour.go(2);
    ctl.stepTo(0);
    assert.equal(frames.at(-1).index, 2);
    assert.equal(frames.at(-1).rawT, 1);
    assert.equal(frames.at(-1).moving, false);
    assert.equal(ctl.pendingCount(), 0);

    // Explicit go(..., { duration: 0 }) also snaps cleanly
    tour.go(0, { duration: 0 });
    ctl.stepTo(0);
    assert.equal(frames.at(-1).index, 0);
    assert.equal(frames.at(-1).rawT, 1);
    assert.equal(frames.at(-1).moving, false);

    tour.destroy();
  });

  it('snaps synchronously when raf is null (headless / SSR)', () => {
    const frames = [];
    const tour = stepScene([
      { id: 'one', az: 0 },
      { id: 'two', az: 1.5 },
      { id: 'three', az: 3.0 },
    ], (s) => frames.push(s), {
      raf: null,
      caf: null,
      motion: { matches: false },
    });

    assert.equal(frames.length, 1);
    assert.equal(frames[0].index, 0);
    assert.equal(frames[0].moving, false);

    tour.go(2);
    assert.equal(frames.at(-1).index, 2);
    assert.equal(frames.at(-1).pose.az, 3.0);
    assert.equal(frames.at(-1).t, 1);
    assert.equal(frames.at(-1).moving, false);

    tour.inspect({ part: 'motor' });
    assert.equal(frames.at(-1).focus.part, 'motor');
    assert.equal(frames.at(-1).amount, 1);

    tour.pause(true);
    const before = frames.length;
    tour.go(1);
    assert.equal(frames.length, before);
    tour.pause(false);
    assert.equal(frames.at(-1).index, 1);

    tour.destroy();
  });

  it('supports loop wrap-around, pause(true) frame cancellation, and visibilitychange time reset', () => {
    const savedDoc = globalThis.document;
    const doc = makeEventTarget({ hidden: false });
    globalThis.document = doc;

    try {
      const ctl = makeClockRaf();
      const frames = [];
      const tour = stepScene(3, (s) => frames.push(s), {
        loop: true,
        duration: 0.4,
        motion: { matches: false },
        raf: ctl.raf,
        caf: ctl.caf,
        now: ctl.now,
      });

      ctl.stepTo(0);
      assert.equal(tour.prev(), 2); // wraps 0 -> 2
      assert.ok(ctl.pendingCount() > 0);

      // pause(true) cancels pending frame immediately and resets time
      tour.pause(true);
      assert.equal(ctl.pendingCount(), 0);
      const countWhilePaused = frames.length;
      ctl.stepTo(500);
      assert.equal(frames.length, countWhilePaused);

      tour.pause(false);
      ctl.stepTo(0); // fresh first frame dt=0 after resume
      assert.equal(frames.at(-1).rawT, 0);
      ctl.drain();
      assert.equal(frames.at(-1).index, 2);

      assert.equal(tour.next(), 0); // wraps 2 -> 0
      ctl.stepTo(0);
      doc.hidden = true;
      ctl.stepTo(1000); // hidden returns early and resets time = null
      doc.hidden = false;
      doc.emit('visibilitychange');
      ctl.stepTo(0); // resumes smoothly without a stale jump
      assert.equal(frames.at(-1).rawT, 0);
      ctl.drain();
      assert.equal(frames.at(-1).index, 0);

      tour.destroy();
      assert.equal(doc.listenerCount('visibilitychange'), 0);
    } finally {
      globalThis.document = savedDoc;
    }
  });

  it('bind() ignores empty/whitespace data-step, handles Escape, unbind, and keyboard navigation', () => {
    const ctl = makeClockRaf();
    const frames = [];
    const tour = stepScene(3, (s) => frames.push(s), {
      duration: 0.2,
      inspectIn: 0.1,
      inspectOut: 0.1,
      motion: { matches: false },
      raf: ctl.raf,
      caf: ctl.caf,
      now: ctl.now,
    });

    const btnEmpty = makeEl({ step: '' });
    const btnSpace = makeEl({ step: '   ' });
    const btn0 = makeEl({ step: '0' });
    const btn1 = makeEl({ step: '1' });
    const btn2 = makeEl({ step: 'paso-3' });
    const prevBtn = makeEl();
    const nextBtn = makeEl();
    const navEl = makeEl();
    const statusEl = makeEl();
    const barEl = makeEl();
    const root = makeEl();
    root.querySelectorAll = (sel) => ({
      '[data-step]': [btnEmpty, btnSpace, btn0, btn1, btn2],
      '[data-step-prev]': [prevBtn],
      '[data-step-next]': [nextBtn],
      '[data-step-nav]': [navEl],
      '[data-step-status]': [statusEl],
      '[data-step-progress]': [barEl],
    }[sel] || []);

    const changes = [];
    const unbind = tour.bind(root, { onChange: (c) => changes.push(c.index) });

    // Empty / whitespace data-step must NOT match step 0
    assert.equal(btnEmpty.attrs['aria-current'], 'false');
    assert.equal(btnSpace.attrs['aria-current'], 'false');
    assert.equal(btn0.attrs['aria-current'], 'step');
    assert.equal(statusEl.textContent, 'Paso 1 de 3');
    assert.equal(root.dataset.stepIndex, '0');

    // Clicking empty/whitespace button is a no-op
    tour.go(1);
    ctl.drain();
    assert.equal(tour.current().index, 1);
    btnEmpty.emit('click');
    btnSpace.emit('click');
    assert.equal(tour.current().index, 1);

    // Clicking ID-based button works
    btn2.emit('click');
    ctl.drain();
    assert.equal(tour.current().index, 2);
    assert.equal(btn2.attrs['aria-current'], 'step');
    assert.equal(barEl.vars['--step-progress'], '1.0000');

    // Escape clears active inspection
    tour.inspect({ part: 'housing' });
    ctl.drain();
    assert.equal(frames.at(-1).focus?.part, 'housing');
    root.emit('keydown', { key: 'Escape' });
    ctl.drain();
    assert.equal(frames.at(-1).focus, null);
    assert.equal(frames.at(-1).amount, 0);

    // Home / ArrowLeft keyboard nav
    navEl.emit('keydown', { key: 'Home', preventDefault() {} });
    assert.equal(tour.current().index, 0);
    assert.equal(root.dataset.stepDir, 'prev');

    // unbind removes listeners & syncers
    const changesBeforeUnbind = changes.length;
    unbind();
    assert.equal(root.listenerCount('keydown'), 0);
    assert.equal(navEl.listenerCount('keydown'), 0);
    tour.go(2);
    assert.equal(changes.length, changesBeforeUnbind);

    tour.destroy();
  });
});
