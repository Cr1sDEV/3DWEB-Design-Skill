// One clock for the native scroll track, the camera and a reversible inspection.
export const unit = (x) => {
  const n = Number(x);
  return Number.isNaN(n) ? 0 : Math.max(0, Math.min(1, n));
};

export function phase(p, start, end) {
  if (!Number.isFinite(p) || !Number.isFinite(start) || !Number.isFinite(end)) return 0;
  if (start === end) return p >= end ? 1 : 0;
  const x = unit((p - start) / (end - start));
  return x * x * x * (10 + x * (6 * x - 15));
}

// Exact critically damped step. The velocity survives a direction change.
export function follow(state, goal, dt, rate = 25) {
  const g = unit(goal);
  const x0 = Number.isFinite(state.x) ? state.x : g;
  const v0 = Number.isFinite(state.v) ? state.v : 0;
  const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 25;
  if (safeDt === 0) {
    state.x = unit(x0);
    state.v = v0;
    return;
  }
  const d = x0 - g;
  const c = v0 + safeRate * d;
  const f = Math.exp(-safeRate * safeDt);
  const next = g + (d + c * safeDt) * f;
  state.v = (v0 - safeRate * c * safeDt) * f;
  state.x = unit(next);
  if (Math.abs(state.x - g) < 0.00014 && Math.abs(state.v) < 0.004) {
    state.v = 0;
    state.x = g;
  }
}

export function scrollScene(track, panel, render, options = {}) {
  const {
    rate = 25,
    inspectIn = 0.88,
    inspectOut = 0.62,
    scrollCancelPx = 16,
    motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false },
    raf = typeof requestAnimationFrame === 'function' ? (cb) => requestAnimationFrame(cb) : null,
    caf = typeof cancelAnimationFrame === 'function' ? (id) => cancelAnimationFrame(id) : null,
    escapeClearsInspect = true,
  } = options || {};

  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 25;
  const safeInspectIn = Number.isFinite(inspectIn) && inspectIn > 0 ? inspectIn : 0.88;
  const safeInspectOut = Number.isFinite(inspectOut) && inspectOut > 0 ? inspectOut : 0.62;
  const safeCancelPx = Number.isFinite(scrollCancelPx) && scrollCancelPx >= 0 ? scrollCancelPx : 16;

  // Read bare globals first so Node tests setting globalThis.scrollY / innerHeight work seamlessly.
  const getScrollY = () => {
    const y = typeof scrollY === 'number'
      ? scrollY
      : (typeof window !== 'undefined' && typeof window.scrollY === 'number' ? window.scrollY : 0);
    return Number.isFinite(y) ? y : 0;
  };
  const getInnerHeight = () => {
    const h = typeof innerHeight === 'number'
      ? innerHeight
      : (typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : 0);
    return Number.isFinite(h) ? h : 0;
  };

  const pos = { x: 0, v: 0 };
  let frame = 0;
  let manual = 0;
  let paused = false;
  let dead = false;
  let last = '';
  let time = null;
  let first = true;
  let focus = null;
  let wanted = null;
  let focusGen = 0;
  let mix = 0;
  let origin = 0;
  let top = 0;
  let length = 0;
  let width = 0;
  let height = 0;
  let dirty = true;
  let wasMotionReduced = Boolean(motion?.matches);
  let updating = false;

  function measure() {
    const rawTop = typeof getComputedStyle === 'function' && panel
      ? parseFloat(getComputedStyle(panel)?.top)
      : 0;
    top = Number.isFinite(rawTop) ? rawTop : 0;
    width = Number.isFinite(panel?.clientWidth) ? panel.clientWidth : 0;
    height = Number.isFinite(panel?.clientHeight) ? panel.clientHeight : 0;
    const trackH = Number.isFinite(track?.offsetHeight) ? track.offsetHeight : 0;
    const panelH = Number.isFinite(panel?.offsetHeight) ? panel.offsetHeight : 0;
    length = Math.max(0, trackH - panelH);
    dirty = false;
  }

  function update(now) {
    frame = 0;
    if (dead || paused || (typeof document !== 'undefined' && document.hidden)) {
      time = null;
      return;
    }
    if (updating) return;
    updating = true;
    try {
      if (dirty) measure();
      const rect = track?.getBoundingClientRect?.() || { top: 0, bottom: 0 };
      const rectTop = Number.isFinite(rect.top) ? rect.top : 0;
      const rectBottom = Number.isFinite(rect.bottom) ? rect.bottom : 0;
      const start = rectTop - top;
      const motionReduced = Boolean(motion?.matches);
      if (motionReduced && !wasMotionReduced) manual = pos.x;
      wasMotionReduced = motionReduced;
      const reduced = motionReduced || !length;
      const raw = reduced ? manual : unit(-start / length);
      const visible = rectBottom > 0 && rectTop < getInnerHeight();
      const past = start < -length - height * 0.15;
      const stamp = Number.isFinite(now) ? now : 0;
      const dt = time === null ? 1 / 60 : Math.min(0.08, Math.max(0.001, (stamp - time) / 1000));
      time = stamp;
      if (past || !visible || Math.abs(getScrollY() - origin) > safeCancelPx) {
        if (wanted !== null) {
          wanted = null;
          focusGen++;
        }
      }
      // PageDown and fast swipes should still traverse the visible camera path.
      const snap = first || reduced || past || !visible || !raf;
      first = false;
      if (snap) {
        pos.x = raw;
        pos.v = 0;
      } else if (!wanted) {
        follow(pos, raw, dt, safeRate);
      }
      if (!focus) focus = wanted;
      if (snap) {
        focus = wanted;
        mix = focus ? 1 : 0;
      } else if (focus) {
        mix = unit(mix + dt * (focus === wanted ? 1 / safeInspectIn : -1 / safeInspectOut));
        if (!mix) focus = wanted;
      }
      const moving = (!wanted && (pos.x !== raw || pos.v !== 0)) || focus !== wanted || mix !== (wanted ? 1 : 0);
      const key = [pos.x, visible, past, reduced, width, height, mix, focusGen, moving].join('/');
      if (moving) schedule();
      else time = null;
      if (key === last) return;
      last = key;
      render(pos.x, {
        reduced,
        visible,
        past,
        focus,
        amount: phase(mix, 0, 1),
        closing: focus !== wanted,
        moving,
      });
    } finally {
      updating = false;
    }
  }

  function schedule() {
    if (dead || paused) return;
    if (!raf) {
      update(0);
      return;
    }
    if (!frame) frame = raf(update);
  }

  function refresh() {
    if (dead) return;
    last = '';
    schedule();
  }

  function resize() {
    if (dead) return;
    dirty = true;
    refresh();
  }

  function onMotionChange() {
    if (dead) return;
    const motionReduced = Boolean(motion?.matches);
    if (motionReduced && !wasMotionReduced) manual = pos.x;
    wasMotionReduced = motionReduced;
    time = null;
    resize();
  }

  function onVisibility() {
    if (dead) return;
    time = null;
    resize();
  }

  function go(p) {
    if (dead) return;
    if (wanted !== null) {
      wanted = null;
      focusGen++;
    }
    manual = unit(p);
    wasMotionReduced = Boolean(motion?.matches);
    if (dirty) measure();
    const rect = track?.getBoundingClientRect?.() || { top: 0 };
    const start = (Number.isFinite(rect.top) ? rect.top : 0) - top;
    if (length && typeof window !== 'undefined' && typeof window.scrollBy === 'function') {
      window.scrollBy({
        top: start + manual * length,
        behavior: motion?.matches ? 'instant' : 'smooth',
      });
    }
    refresh();
  }

  function inspect(selection) {
    if (dead) return;
    const next = selection ?? null;
    if (next !== wanted) focusGen++;
    wanted = next;
    origin = getScrollY();
    pos.v = 0;
    refresh();
  }

  function pause(value) {
    if (dead) return;
    paused = Boolean(value);
    time = null;
    if (paused) {
      if (frame && caf) caf(frame);
      frame = 0;
    } else {
      refresh();
    }
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) {
    if (track) observer.observe(track);
    if (panel) observer.observe(panel);
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const listenOpts = controller ? { passive: true, signal: controller.signal } : { passive: true };
  const keyOpts = controller ? { signal: controller.signal } : undefined;

  const onKeyDown = (e) => {
    if (e?.key === 'Escape' && (wanted !== null || focus !== null)) {
      inspect(null);
    }
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('scroll', schedule, listenOpts);
    window.addEventListener('pageshow', resize, listenOpts);
    window.addEventListener('resize', resize, listenOpts);
    if (escapeClearsInspect) window.addEventListener('keydown', onKeyDown, keyOpts);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibility, listenOpts);
  }
  motion?.addEventListener?.('change', onMotionChange, listenOpts);

  refresh();

  function destroy() {
    if (dead) return;
    dead = true;
    if (controller) {
      controller.abort();
    } else {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('scroll', schedule);
        window.removeEventListener('pageshow', resize);
        window.removeEventListener('resize', resize);
        if (escapeClearsInspect) window.removeEventListener('keydown', onKeyDown);
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      motion?.removeEventListener?.('change', onMotionChange);
    }
    observer?.disconnect();
    if (frame && caf) caf(frame);
    frame = 0;
    time = null;
  }

  return { go, inspect, refresh, pause, destroy };
}
