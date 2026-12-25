// Accessible navigation, overlays & state primitives: autoTabs, staggeredDrawer, dialogLightDismiss, viewFilter, signalOrb.
import { isReduced, clamp } from './shared.mjs';

export function signalOrb(el, { initial = 'idle', formatLabel, onChange } = {}) {
  const allowed = new Set(['idle', 'listening', 'thinking', 'speaking']);
  let current = allowed.has(initial) ? initial : 'idle';
  let level = 0;

  const state = () => ({ state: current, level });

  function sync() {
    if (el?.dataset) el.dataset.orbState = current;
    el?.style?.setProperty?.('--orb-level', level.toFixed(3));
    const label = formatLabel ? formatLabel(current) : `Estado: ${current}`;
    el?.setAttribute?.('aria-label', label);
  }

  function setState(next) {
    if (!allowed.has(next)) return state();
    current = next;
    sync();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setLevel(next) {
    level = clamp(Number(next) || 0, 0, 1);
    el?.style?.setProperty?.('--orb-level', level.toFixed(3));
    return state();
  }

  sync();
  return { setState, setLevel, state, destroy() {} };
}

// Smooth category/filter reordering using View Transitions when supported and motion is allowed.
export function viewFilter(applyFn, { motion, doc } = {}) {
  const reduced = motion ? !!motion.matches : isReduced();
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!reduced && typeof targetDoc?.startViewTransition === 'function') {
    targetDoc.startViewTransition(() => applyFn?.());
    return { transitioned: true };
  }
  applyFn?.();
  return { transitioned: false };
}

// Accessible auto-advancing workflow tabs with idle-stopped rAF, focus/hover/tab pause & reduced-motion guard.
export function autoTabs(root, {
  tabs,
  panels,
  duration = 4800,
  initial = 0,
  autoPlay = true,
  motion,
  doc,
  onChange,
  raf,
  caf,
} = {}) {
  const tabList = tabs
    ? [...tabs]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="tab"]')]
      : [];
  const panelList = panels
    ? [...panels]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="tabpanel"]')]
      : [];
  const total = tabList.length;
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const motionQuery = motion ?? (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);
  const reduced = () => Boolean(motionQuery?.matches);
  const isHidden = () => Boolean(targetDoc && (targetDoc.hidden === true || targetDoc.visibilityState === 'hidden'));
  const dur = Math.max(200, Number(duration) || 4800);
  const sched = raf !== undefined ? raf : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const cancel = caf !== undefined ? caf : (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

  let active = total ? ((Math.round(initial) % total) + total) % total : 0;
  let elapsed = 0;
  let paused = false;
  let frame = 0;
  let lastTs = null;
  let dead = false;

  const progress = () => (total > 1 ? +(clamp(elapsed / dur, 0, 1)).toFixed(4) : 0);
  const state = () => ({ index: active, total, progress: progress(), paused, reduced: reduced() });

  function syncProgress() {
    const val = String(reduced() ? 0 : progress());
    root?.style?.setProperty?.('--tab-progress', val);
    tabList.forEach((t, i) => t?.style?.setProperty?.('--tab-progress', i === active ? val : '0'));
  }

  function apply() {
    tabList.forEach((t, i) => {
      const sel = i === active;
      t?.setAttribute?.('aria-selected', sel ? 'true' : 'false');
      if (t && 'tabIndex' in t) t.tabIndex = sel ? 0 : -1;
    });
    panelList.forEach((p, i) => {
      if (p) p.hidden = i !== active;
    });
    syncProgress();
  }

  function stopLoop() {
    if (frame && cancel) cancel(frame);
    frame = 0;
    lastTs = null;
  }

  function canRun() {
    return Boolean(!dead && autoPlay && sched && total > 1 && !paused && !reduced() && !isHidden());
  }

  function step(ts) {
    frame = 0;
    if (!canRun()) {
      lastTs = null;
      return;
    }
    const dt = lastTs === null ? 0 : Math.min(250, Math.max(0, ts - lastTs));
    lastTs = ts;
    tick(dt);
    if (canRun()) frame = sched(step);
  }

  function schedule() {
    if (!canRun() || frame) return;
    frame = sched(step);
  }

  function select(idx, focusEl = false) {
    if (!total) return state();
    active = ((Math.round(Number(idx) || 0) % total) + total) % total;
    elapsed = 0;
    apply();
    if (focusEl) tabList[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  function tick(dtMs) {
    if (dead || paused || reduced() || total <= 1) return state();
    elapsed += Math.max(0, Number(dtMs) || 0);
    if (elapsed >= dur) {
      return select(active + 1, false);
    }
    syncProgress();
    return state();
  }

  function pause(v) {
    paused = Boolean(v);
    if (paused) stopLoop();
    else schedule();
    return state();
  }

  const clickHandlers = tabList.map((t, i) => {
    const fn = () => select(i, false);
    t?.addEventListener?.('click', fn);
    return [t, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight') { e.preventDefault?.(); select(active + 1, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault?.(); select(active - 1, true); }
    else if (e.key === 'Home') { e.preventDefault?.(); select(0, true); }
    else if (e.key === 'End') { e.preventDefault?.(); select(total - 1, true); }
  };
  const onEnter = () => pause(true);
  const onLeave = () => pause(false);
  const onVis = () => {
    if (isHidden()) stopLoop();
    else schedule();
  };
  const onMotion = () => {
    syncProgress();
    if (reduced()) stopLoop();
    else schedule();
  };

  root?.addEventListener?.('keydown', onKey);
  root?.addEventListener?.('pointerenter', onEnter);
  root?.addEventListener?.('pointerleave', onLeave);
  root?.addEventListener?.('focusin', onEnter);
  root?.addEventListener?.('focusout', onLeave);
  targetDoc?.addEventListener?.('visibilitychange', onVis);
  motionQuery?.addEventListener?.('change', onMotion);

  apply();
  schedule();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    tick,
    pause,
    state,
    destroy() {
      dead = true;
      stopLoop();
      clickHandlers.forEach(([t, fn]) => t?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
      root?.removeEventListener?.('pointerenter', onEnter);
      root?.removeEventListener?.('pointerleave', onLeave);
      root?.removeEventListener?.('focusin', onEnter);
      root?.removeEventListener?.('focusout', onLeave);
      targetDoc?.removeEventListener?.('visibilitychange', onVis);
      motionQuery?.removeEventListener?.('change', onMotion);
    },
  };
}

// Accessible staggered drawer with Escape closing, click-away, focus return & non-truncated exit animation.
export function staggeredDrawer(root, {
  trigger,
  panel,
  closeBtn,
  closeOnClickAway = true,
  closeMs = 460,
  motion,
  doc,
  onChange,
} = {}) {
  const trig = trigger || (root?.querySelector ? root.querySelector('[data-stagger-trigger]') : null);
  const pan = panel || (root?.querySelector ? root.querySelector('[data-stagger-panel]') : null);
  const cls = closeBtn || (root?.querySelector ? root.querySelector('[data-stagger-close]') : null);
  const keyTarget = doc || (typeof document !== 'undefined' ? document : root);
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let open = false;
  let prevFocus = null;
  let hideTimer = null;

  function clearPendingHide() {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    pan?.removeEventListener?.('transitionend', onPanelTransitionEnd);
  }

  function finishHide() {
    clearPendingHide();
    if (!open && pan && 'hidden' in pan) pan.hidden = true;
  }

  function onPanelTransitionEnd(e) {
    if (open) return;
    if (e?.target && pan && e.target !== pan) return;
    finishHide();
  }

  function sync(immediate = false) {
    if (root?.dataset) root.dataset.open = open ? 'true' : 'false';
    trig?.setAttribute?.('aria-expanded', open ? 'true' : 'false');
    pan?.setAttribute?.('aria-hidden', open ? 'false' : 'true');
    if (pan && typeof pan === 'object') pan.inert = !open;
    if (open) {
      clearPendingHide();
      if (pan && 'hidden' in pan) pan.hidden = false;
    } else if (immediate || reduced() || closeMs <= 0) {
      finishHide();
    } else if (pan && 'hidden' in pan) {
      clearPendingHide();
      pan.addEventListener?.('transitionend', onPanelTransitionEnd);
      hideTimer = setTimeout(finishHide, closeMs);
    }
  }

  const state = () => ({ open });

  function setOpen(next, { restoreFocus = true, immediate = false } = {}) {
    const val = Boolean(next);
    if (val === open) return state();
    if (val) {
      prevFocus = (typeof document !== 'undefined' ? document.activeElement : null) || trig;
      open = true;
      sync(true);
      (cls || pan)?.focus?.();
    } else {
      open = false;
      sync(immediate);
      if (restoreFocus) (prevFocus || trig)?.focus?.();
      prevFocus = null;
    }
    const s = state();
    onChange?.(s);
    return s;
  }

  const onTrig = () => setOpen(!open);
  const onClose = () => setOpen(false);
  const onKey = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault?.();
      setOpen(false, { restoreFocus: true });
    }
  };
  const onAway = (e) => {
    if (!open || !closeOnClickAway) return;
    if (root?.contains && !root.contains(e?.target)) setOpen(false, { restoreFocus: true });
  };

  trig?.addEventListener?.('click', onTrig);
  cls?.addEventListener?.('click', onClose);
  keyTarget?.addEventListener?.('keydown', onKey);
  if (closeOnClickAway && keyTarget?.addEventListener && keyTarget !== root) {
    keyTarget.addEventListener('pointerdown', onAway, { passive: true });
  }
  sync(true);

  return {
    open: () => setOpen(true),
    close: (opts) => setOpen(false, opts),
    toggle: () => setOpen(!open),
    state,
    destroy() {
      clearPendingHide();
      trig?.removeEventListener?.('click', onTrig);
      cls?.removeEventListener?.('click', onClose);
      keyTarget?.removeEventListener?.('keydown', onKey);
      if (closeOnClickAway && keyTarget?.removeEventListener && keyTarget !== root) {
        keyTarget.removeEventListener('pointerdown', onAway);
      }
    },
  };
}

// Accessible <dialog closedby="any"> light-dismiss fallback for browsers without HTMLDialogElement.prototype.closedBy (e.g. Safari).
export function dialogLightDismiss(dialogEl, { onClose } = {}) {
  const proto = typeof HTMLDialogElement !== 'undefined' ? HTMLDialogElement?.prototype : null;
  const nativeSupported = Boolean(proto && 'closedBy' in proto);
  if (!dialogEl) return { native: nativeSupported, destroy() {} };

  if (dialogEl.getAttribute?.('closedby') !== 'any') {
    dialogEl.setAttribute?.('closedby', 'any');
  }

  let downInside = false;
  let suppressNativeClose = false;

  const isOutside = (e) => {
    const r = dialogEl.getBoundingClientRect?.();
    if (!r) return false;
    const x = Number(e?.clientX);
    const y = Number(e?.clientY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const left = Number(r.left) || 0;
    const top = Number(r.top) || 0;
    const right = r.right != null ? Number(r.right) : left + (Number(r.width) || 0);
    const bottom = r.bottom != null ? Number(r.bottom) : top + (Number(r.height) || 0);
    if (right <= left || bottom <= top) return false;
    return x < left || x > right || y < top || y > bottom;
  };

  const onPointerDown = (e) => {
    if (dialogEl.open === false) { downInside = false; return; }
    downInside = e?.target !== dialogEl || !isOutside(e);
  };

  const onClick = (e) => {
    const wasDownInside = downInside;
    downInside = false;
    if (wasDownInside || dialogEl.open === false) return;
    if (e?.target !== dialogEl) return;
    if (e?.detail === 0 && e?.clientX === 0 && e?.clientY === 0) return;
    if (!isOutside(e)) return;
    suppressNativeClose = true;
    dialogEl.close?.();
    onClose?.(dialogEl);
  };

  const onNativeClose = () => {
    if (suppressNativeClose) {
      suppressNativeClose = false;
      return;
    }
    onClose?.(dialogEl);
  };

  if (!nativeSupported) {
    dialogEl.addEventListener?.('pointerdown', onPointerDown, { passive: true });
    dialogEl.addEventListener?.('click', onClick);
  }
  if (onClose) dialogEl.addEventListener?.('close', onNativeClose);

  return {
    native: nativeSupported,
    destroy() {
      if (!nativeSupported) {
        dialogEl.removeEventListener?.('pointerdown', onPointerDown);
        dialogEl.removeEventListener?.('click', onClick);
      }
      if (onClose) dialogEl.removeEventListener?.('close', onNativeClose);
    },
  };
}
