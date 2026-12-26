// Discrete multi-step 3D clock (Paso 1 -> N) with interruptible transitions and optional DOM bind.
const ANGLES = ['az', 'azimuth', 'rotY', 'yaw'];
const ZOOMS = ['dist', 'distance', 'zoom', 'scale'];

export const unit = (x) => {
  const n = Number(x);
  return Number.isNaN(n) ? 0 : Math.max(0, Math.min(1, n));
};

export function easeStep(t) {
  const x = unit(t);
  return x * x * x * (10 + x * (6 * x - 15));
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isVec = (v) => Array.isArray(v) && v.every(isNum);
const clone = (p) => Object.fromEntries(
  Object.entries(p || {}).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v]),
);

export function blendPose(a, b, t, { angles = ANGLES, zooms = ZOOMS } = {}) {
  const k = unit(t);
  const out = {};
  for (const key of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const va = a?.[key];
    const vb = b?.[key];
    if (isNum(va) && isNum(vb)) {
      out[key] = angles.includes(key)
        ? va + Math.atan2(Math.sin(vb - va), Math.cos(vb - va)) * k
        : zooms.includes(key) && va > 0 && vb > 0
          ? va * Math.pow(vb / va, k)
          : va + (vb - va) * k;
    } else if (isVec(va) && isVec(vb) && va.length === vb.length) {
      out[key] = va.map((n, i) => n + (vb[i] - n) * k);
    } else {
      const v = vb !== undefined ? vb : va;
      out[key] = Array.isArray(v) ? v.slice() : v;
    }
  }
  return out;
}

function normSteps(steps) {
  if (typeof steps === 'number') {
    if (!Number.isInteger(steps) || steps < 1) {
      throw new RangeError('steps debe ser entero positivo o array no vacío');
    }
    return Array.from({ length: steps }, (_, i) => ({ id: `paso-${i + 1}`, index: i }));
  }
  if (!Array.isArray(steps) || !steps.length) {
    throw new RangeError('steps debe ser entero positivo o array no vacío');
  }
  return steps.map((s, i) => {
    const p = clone(s);
    if (p.id == null || p.id === '') p.id = `paso-${i + 1}`;
    return p;
  });
}

function parseStepAttr(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed === '' ? null : trimmed;
}

export function stepScene(steps, render, options = {}) {
  const list = normSteps(steps);
  const count = list.length;
  const {
    initial = 0,
    duration = 0.72,
    inspectIn = 0.78,
    inspectOut = 0.56,
    loop = false,
    angles = ANGLES,
    zooms = ZOOMS,
    interpolate = null,
    motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false },
    raf = typeof requestAnimationFrame === 'function' ? (cb) => requestAnimationFrame(cb) : null,
    caf = typeof cancelAnimationFrame === 'function' ? (id) => cancelAnimationFrame(id) : null,
    now = typeof performance === 'object' && performance.now ? () => performance.now() : () => Date.now(),
  } = options;

  const safeDur = (v, fallback) => (isNum(v) && v >= 0 ? v : fallback);
  const baseDur = safeDur(duration, 0.72);
  const safeInspectIn = safeDur(inspectIn, 0.78);
  const safeInspectOut = safeDur(inspectOut, 0.56);

  const reduced = () => Boolean(motion?.matches);
  const prog = (i) => (count > 1 ? i / (count - 1) : 1);
  const idxOf = (v) => {
    if (typeof v === 'string') return list.findIndex((s) => s.id === v);
    if (isNum(v)) {
      const i = Math.trunc(v);
      return loop ? ((i % count) + count) % count : Math.max(0, Math.min(count - 1, i));
    }
    return -1;
  };
  const blend = (a, b, t) => (interpolate ? interpolate(clone(a), clone(b), t) : blendPose(a, b, t, { angles, zooms }));

  let from = Math.max(0, idxOf(initial));
  let to = from;
  let dir = 0;
  let rawT = 1;
  let stepDur = baseDur;
  let startPose = clone(list[to]);
  let curPose = clone(list[to]);
  let startProg = prog(to);
  let curProg = startProg;
  let focus = null;
  let wanted = null;
  let focusGen = 0;
  let mix = 0;
  let paused = false;
  let frame = 0;
  let time = null;
  let last = '';
  let dead = false;
  let updating = false;

  const syncers = new Set();
  const progHooks = new Set();
  const unbinders = [];
  const notify = () => { for (const fn of syncers) fn(); };
  const notifyProg = (p) => { for (const fn of progHooks) fn(p); };
  const isMoving = () => rawT < 1 || focus !== wanted || mix !== (wanted ? 1 : 0);

  const schedule = () => {
    if (dead || paused) return;
    if (!raf) {
      update(now());
      return;
    }
    if (!frame) frame = raf(update);
  };
  const refresh = () => {
    if (dead) return;
    last = '';
    schedule();
  };

  function update(ts) {
    frame = 0;
    if (dead || paused || (typeof document !== 'undefined' && document.hidden)) {
      time = null;
      return;
    }
    if (updating) return;
    updating = true;
    try {
      const red = reduced();
      const stamp = isNum(ts) ? ts : now();
      const dt = time === null ? 0 : Math.min(0.08, Math.max(0.001, (stamp - time) / 1000));
      time = stamp;
      if (red || !raf) {
        rawT = 1;
        focus = wanted;
        mix = focus ? 1 : 0;
      } else {
        if (rawT < 1) rawT = stepDur <= 0 ? 1 : unit(rawT + dt / stepDur);
        if (!focus && wanted) focus = wanted;
        if (focus) {
          const activeDur = focus === wanted ? safeInspectIn : safeInspectOut;
          mix = activeDur <= 0
            ? (focus === wanted ? 1 : 0)
            : unit(mix + (focus === wanted ? dt : -dt) / activeDur);
          if (!mix) focus = wanted;
        }
      }
      const t = easeStep(rawT);
      curPose = rawT >= 1 ? clone(list[to]) : blend(startPose, list[to], t);
      curProg = rawT >= 1 ? prog(to) : startProg + (prog(to) - startProg) * t;
      const moving = isMoving();
      if (moving) schedule();
      else time = null;
      const key = [from, to, rawT, red, mix, focusGen, moving].join('/');
      if (key === last) return;
      last = key;
      notifyProg(curProg);
      render({
        index: to,
        from,
        to,
        count,
        step: list[to],
        prevStep: list[from],
        pose: curPose,
        t,
        rawT,
        progress: curProg,
        dir,
        reduced: red,
        focus,
        amount: easeStep(mix),
        closing: focus !== wanted,
        moving,
      });
    } finally {
      updating = false;
    }
  }

  function go(target, { immediate = false, duration: dur } = {}) {
    if (dead) return to;
    const idx = idxOf(target);
    if (idx < 0) return to;
    if (wanted !== null) focusGen++;
    wanted = null;
    startPose = clone(curPose);
    startProg = curProg;
    from = to;
    to = idx;
    dir = idx === from ? 0 : idx > from ? 1 : -1;
    stepDur = isNum(dur) && dur >= 0
      ? dur
      : (isNum(list[to].duration) && list[to].duration >= 0 ? list[to].duration : baseDur);
    if (immediate || reduced() || !raf || stepDur === 0 || (idx === from && rawT >= 1)) {
      rawT = 1;
      curPose = clone(list[to]);
      curProg = prog(to);
      if (immediate || reduced() || !raf) {
        focus = null;
        mix = 0;
      }
    } else {
      rawT = 0;
    }
    time = null;
    notify();
    notifyProg(curProg);
    refresh();
    return to;
  }

  const next = (opts) => (!loop && to >= count - 1 ? to : go(to + 1, opts));
  const prev = (opts) => (!loop && to <= 0 ? to : go(to - 1, opts));
  const inspect = (sel) => {
    if (dead) return;
    wanted = sel || null;
    focusGen++;
    time = null;
    refresh();
  };
  const pause = (v) => {
    if (dead) return;
    paused = Boolean(v);
    time = null;
    if (paused) {
      if (frame && caf) caf(frame);
      frame = 0;
    } else {
      refresh();
    }
  };
  const current = () => ({ index: to, id: list[to].id, step: list[to], count, moving: isMoving() });

  function bind(root, { onChange, formatStatus = (i, n) => `Paso ${i + 1} de ${n}` } = {}) {
    if (dead || !root || typeof root.addEventListener !== 'function') return () => {};
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const o = ac ? { signal: ac.signal } : {};
    const q = (sel) => (typeof root.querySelectorAll === 'function' ? [...root.querySelectorAll(sel)] : []);
    const stepBtns = q('[data-step]');
    const prevBtns = q('[data-step-prev]');
    const nextBtns = q('[data-step-next]');
    const navs = q('[data-step-nav]');
    const statuses = q('[data-step-status]');
    const bars = q('[data-step-progress]');

    const isMatch = (b) => {
      const r = parseStepAttr(b.dataset?.step);
      if (r === null) return false;
      const num = Number(r);
      return r === list[to].id || (Number.isFinite(num) && num === to);
    };
    const setProg = (p) => {
      const v = p.toFixed(4);
      root.style?.setProperty?.('--step-progress', v);
      for (const el of bars) el.style?.setProperty?.('--step-progress', v);
    };
    const syncUI = () => {
      if (root.dataset) {
        root.dataset.stepDir = dir < 0 ? 'prev' : 'next';
        root.dataset.stepIndex = String(to);
      }
      for (const b of stepBtns) b.setAttribute('aria-current', isMatch(b) ? 'step' : 'false');
      for (const b of prevBtns) b.disabled = !loop && to <= 0;
      for (const b of nextBtns) b.disabled = !loop && to >= count - 1;
      for (const el of statuses) el.textContent = formatStatus(to, count, list[to]);
      setProg(curProg);
      if (typeof onChange === 'function') onChange(current());
    };
    const focusActive = () => stepBtns.find(isMatch)?.focus?.();

    for (const b of stepBtns) {
      b.addEventListener('click', () => {
        const r = parseStepAttr(b.dataset?.step);
        if (r === null) return;
        const num = Number(r);
        go(Number.isFinite(num) ? num : r);
      }, o);
    }
    for (const b of prevBtns) b.addEventListener('click', () => prev(), o);
    for (const b of nextBtns) b.addEventListener('click', () => next(), o);
    for (const nav of navs) {
      nav.addEventListener('keydown', (e) => {
        const act = e.key === 'ArrowRight'
          ? next
          : e.key === 'ArrowLeft'
            ? prev
            : e.key === 'Home'
              ? () => go(0)
              : e.key === 'End'
                ? () => go(count - 1)
                : null;
        if (act) {
          e.preventDefault();
          act();
          focusActive();
        }
      }, o);
    }
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && wanted) inspect(null);
    }, o);

    syncers.add(syncUI);
    progHooks.add(setProg);
    syncUI();
    const unbind = () => {
      ac?.abort();
      syncers.delete(syncUI);
      progHooks.delete(setProg);
    };
    unbinders.push(unbind);
    return unbind;
  }

  const envAc = typeof AbortController === 'function' ? new AbortController() : null;
  if (envAc) {
    const s = { passive: true, signal: envAc.signal };
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => { time = null; refresh(); }, s);
    }
    motion?.addEventListener?.('change', () => { time = null; refresh(); }, s);
  }

  const destroy = () => {
    if (dead) return;
    dead = true;
    if (frame && caf) caf(frame);
    frame = 0;
    time = null;
    envAc?.abort();
    while (unbinders.length) unbinders.pop()();
  };

  refresh();
  return { go, next, prev, inspect, refresh, pause, bind, current, destroy };
}
