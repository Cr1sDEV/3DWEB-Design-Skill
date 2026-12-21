// One clock for discrete multi-step 3D scenes (Paso 1 -> 2 -> 3 -> 4) with interruptible transitions.
const DEFAULT_ANGLES = ['az', 'azimuth', 'rotY', 'yaw'];
const DEFAULT_ZOOMS = ['dist', 'distance', 'zoom', 'scale'];

export const unit = (x) => Math.max(0, Math.min(1, x));

// Quintic smoothstep: zero velocity and acceleration at both endpoints.
export function easeStep(t) {
  const x = unit(t);
  return x * x * x * (10 + x * (6 * x - 15));
}

function isNumArray(v) {
  return Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function clonePose(pose) {
  const out = {};
  for (const [k, v] of Object.entries(pose || {})) {
    out[k] = Array.isArray(v) ? v.slice() : v;
  }
  return out;
}

export function blendPose(a, b, t, { angles = DEFAULT_ANGLES, zooms = DEFAULT_ZOOMS } = {}) {
  const k = unit(t);
  const out = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const key of keys) {
    const va = a?.[key];
    const vb = b?.[key];
    if (typeof va === 'number' && typeof vb === 'number' && Number.isFinite(va) && Number.isFinite(vb)) {
      if (angles.includes(key)) {
        out[key] = va + Math.atan2(Math.sin(vb - va), Math.cos(vb - va)) * k;
      } else if (zooms.includes(key) && va > 0 && vb > 0) {
        out[key] = va * Math.pow(vb / va, k);
      } else {
        out[key] = va + (vb - va) * k;
      }
    } else if (isNumArray(va) && isNumArray(vb) && va.length === vb.length) {
      out[key] = va.map((n, i) => n + (vb[i] - n) * k);
    } else {
      const pick = vb !== undefined ? vb : va;
      out[key] = Array.isArray(pick) ? pick.slice() : pick;
    }
  }
  return out;
}

function normalizeSteps(steps) {
  if (typeof steps === 'number') {
    if (!Number.isInteger(steps) || steps < 1) {
      throw new RangeError('steps debe ser un entero positivo o un array no vacío');
    }
    return Array.from({ length: steps }, (_, i) => ({ id: `paso-${i + 1}`, index: i }));
  }
  if (!Array.isArray(steps) || steps.length < 1) {
    throw new RangeError('steps debe ser un entero positivo o un array no vacío');
  }
  return steps.map((step, i) => {
    const base = clonePose(step);
    if (base.id === undefined || base.id === null || base.id === '') {
      base.id = `paso-${i + 1}`;
    }
    return base;
  });
}

export function stepScene(steps, render, options = {}) {
  const list = normalizeSteps(steps);
  const count = list.length;
  const {
    initial = 0,
    duration = 0.72,
    inspectIn = 0.78,
    inspectOut = 0.56,
    loop = false,
    angles = DEFAULT_ANGLES,
    zooms = DEFAULT_ZOOMS,
    interpolate = null,
    motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false },
    raf = typeof requestAnimationFrame === 'function' ? (cb) => requestAnimationFrame(cb) : null,
    caf = typeof cancelAnimationFrame === 'function' ? (id) => cancelAnimationFrame(id) : null,
    now = typeof performance === 'object' && performance.now ? () => performance.now() : () => Date.now(),
  } = options;

  const isReduced = () => Boolean(motion?.matches);
  const resolveIndex = (target) => {
    if (typeof target === 'string') {
      const idx = list.findIndex((s) => s.id === target);
      return idx >= 0 ? idx : -1;
    }
    if (typeof target === 'number' && Number.isFinite(target)) {
      const i = Math.trunc(target);
      if (loop) return ((i % count) + count) % count;
      return Math.max(0, Math.min(count - 1, i));
    }
    return -1;
  };
  const stepProgress = (i) => (count > 1 ? i / (count - 1) : 1);
  const blend = (a, b, t) =>
    interpolate ? interpolate(clonePose(a), clonePose(b), t) : blendPose(a, b, t, { angles, zooms });

  const startIdx = resolveIndex(initial);
  let from = startIdx >= 0 ? startIdx : 0;
  let to = from;
  let dir = 0;
  let rawT = 1;
  let stepDur = duration;
  let startPose = clonePose(list[to]);
  let currentPose = clonePose(list[to]);
  let startProgress = stepProgress(to);
  let currentProgress = startProgress;

  let focus = null;
  let wanted = null;
  let focusGen = 0;
  let mix = 0;

  let paused = false;
  let frame = 0;
  let time = null;
  let last = '';
  let destroyed = false;
  const unbinders = [];

  const syncers = new Set();
  const notifyUI = () => {
    for (const fn of syncers) fn();
  };

  function schedule() {
    if (destroyed || frame || !raf) return;
    frame = raf(update);
  }

  function update(ts) {
    frame = 0;
    if (destroyed || paused || (typeof document !== 'undefined' && document.hidden)) return;
    const reduced = isReduced();
    const stamp = typeof ts === 'number' ? ts : now();
    let dt = 0;
    if (time !== null) dt = Math.min(0.08, Math.max(0.001, (stamp - time) / 1000));
    time = stamp;

    if (reduced) {
      rawT = 1;
      focus = wanted;
      mix = focus ? 1 : 0;
    } else {
      if (rawT < 1) rawT = unit(rawT + dt / Math.max(0.001, stepDur));
      if (!focus && wanted) focus = wanted;
      if (focus) {
        const dur = focus === wanted ? inspectIn : inspectOut;
        mix = unit(mix + (focus === wanted ? dt : -dt) / Math.max(0.001, dur));
        if (mix === 0) focus = wanted;
      }
    }

    const t = easeStep(rawT);
    currentPose = rawT >= 1 ? clonePose(list[to]) : blend(startPose, list[to], t);
    currentProgress = rawT >= 1 ? stepProgress(to) : startProgress + (stepProgress(to) - startProgress) * t;

    const moving = rawT < 1 || focus !== wanted || mix !== (wanted ? 1 : 0);
    if (moving) schedule();
    else time = null;

    const key = [from, to, rawT, reduced, mix, focusGen, moving].join('/');
    if (key === last) return;
    last = key;

    render({
      index: to,
      from,
      to,
      count,
      step: list[to],
      prevStep: list[from],
      pose: currentPose,
      t,
      rawT,
      progress: currentProgress,
      dir,
      reduced,
      focus,
      amount: easeStep(mix),
      closing: focus !== wanted,
      moving,
    });
  }

  function refresh() {
    last = '';
    schedule();
  }

  function go(target, { immediate = false, duration: overrideDur } = {}) {
    if (destroyed) return to;
    const idx = resolveIndex(target);
    if (idx < 0) return to;

    const exitingInspect = wanted !== null;
    wanted = null;
    if (exitingInspect) focusGen++;

    // Always snapshot the currently visible pose so interrupting mid-flight never jumps.
    startPose = clonePose(currentPose);
    startProgress = currentProgress;
    from = to;
    to = idx;
    dir = idx === from ? 0 : idx > from ? 1 : -1;
    stepDur = overrideDur ?? list[to].duration ?? duration;

    if (immediate || isReduced() || (idx === from && rawT >= 1)) {
      rawT = 1;
      currentPose = clonePose(list[to]);
      currentProgress = stepProgress(to);
      if (immediate || isReduced()) {
        focus = null;
        mix = 0;
      }
    } else {
      rawT = 0;
    }

    time = null;
    notifyUI();
    refresh();
    return to;
  }

  function next(opts) {
    if (!loop && to >= count - 1) return to;
    return go(to + 1, opts);
  }

  function prev(opts) {
    if (!loop && to <= 0) return to;
    return go(to - 1, opts);
  }

  function inspect(selection) {
    if (destroyed) return;
    wanted = selection || null;
    focusGen++;
    time = null;
    refresh();
  }

  function pause(value) {
    paused = Boolean(value);
    time = null;
    if (!paused) refresh();
  }

  function current() {
    return {
      index: to,
      id: list[to].id,
      step: list[to],
      count,
      moving: rawT < 1 || focus !== wanted || mix !== (wanted ? 1 : 0),
    };
  }

  function bind(root, { onChange } = {}) {
    if (!root || typeof root.addEventListener !== 'function') return () => {};
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    const stepBtns = [...root.querySelectorAll('[data-step]')];
    const prevBtns = [...root.querySelectorAll('[data-step-prev]')];
    const nextBtns = [...root.querySelectorAll('[data-step-next]')];
    const navs = [...root.querySelectorAll('[data-step-nav]')];

    const matchBtn = (btn) => {
      const raw = btn.dataset.step;
      return raw === list[to].id || Number(raw) === to;
    };

    const syncUI = () => {
      root.dataset.stepDir = dir < 0 ? 'prev' : 'next';
      root.dataset.stepIndex = String(to);
      for (const btn of stepBtns) {
        btn.setAttribute('aria-current', matchBtn(btn) ? 'step' : 'false');
      }
      for (const btn of prevBtns) btn.disabled = !loop && to <= 0;
      for (const btn of nextBtns) btn.disabled = !loop && to >= count - 1;
      if (typeof onChange === 'function') onChange(current());
    };

    for (const btn of stepBtns) {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.step;
        go(raw === '' || Number.isNaN(Number(raw)) ? raw : Number(raw));
      }, opts);
    }
    for (const btn of prevBtns) btn.addEventListener('click', () => prev(), opts);
    for (const btn of nextBtns) btn.addEventListener('click', () => next(), opts);

    for (const nav of navs) {
      nav.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          next();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          prev();
        } else if (e.key === 'Home') {
          e.preventDefault();
          go(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          go(count - 1);
        }
      }, opts);
    }

    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && wanted) inspect(null);
    }, opts);

    syncers.add(syncUI);
    syncUI();

    const unbind = () => {
      controller.abort();
      syncers.delete(syncUI);
    };
    unbinders.push(unbind);
    return unbind;
  }

  const envController = typeof AbortController === 'function' ? new AbortController() : null;
  if (envController) {
    const sig = { passive: true, signal: envController.signal };
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        time = null;
        refresh();
      }, sig);
    }
    if (motion && typeof motion.addEventListener === 'function') {
      motion.addEventListener('change', () => {
        time = null;
        refresh();
      }, sig);
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (frame && caf) caf(frame);
    frame = 0;
    if (envController) envController.abort();
    while (unbinders.length) unbinders.pop()();
  }

  refresh();
  return { go, next, prev, inspect, refresh, pause, bind, current, destroy };
}
