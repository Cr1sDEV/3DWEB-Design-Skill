// Pointer & viewport-aware helpers: spotlightGrid, edgeGlow, targetReticle, magnetPull, inViewPause.
import { isReduced, isFinePointer } from './shared.mjs';

export function spotlightGrid(cards, { proximity = 80, motion } = {}) {
  const list = [...(cards || [])];
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const cleanups = [];

  function clear() {
    for (const card of list) {
      card?.style?.setProperty?.('--spot-alpha', '0');
    }
  }

  function point(x, y) {
    if (reduced()) {
      clear();
      return list.map(() => ({ x: 0, y: 0, alpha: 0 }));
    }
    return list.map((card) => {
      const r = card?.getBoundingClientRect?.() || { left: 0, top: 0, right: 0, bottom: 0 };
      const lx = +(x - r.left).toFixed(1);
      const ly = +(y - r.top).toFixed(1);
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      const alpha = dist === 0 ? 1 : dist < proximity ? +(1 - dist / proximity).toFixed(3) : 0;
      if (card?.style?.setProperty) {
        card.style.setProperty('--spot-x', `${lx}px`);
        card.style.setProperty('--spot-y', `${ly}px`);
        card.style.setProperty('--spot-alpha', String(alpha));
      }
      return { x: lx, y: ly, alpha };
    });
  }

  function bind(container) {
    if (!container?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      point(e.clientX, e.clientY);
    };
    const onLeave = () => clear();
    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave);
    const unbind = () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
    cleanups.push(unbind);
    return unbind;
  }

  return {
    point,
    clear,
    bind,
    destroy() {
      while (cleanups.length) cleanups.pop()();
      clear();
    },
  };
}

// Zero-WebGL directional conic border glow / specular button pointer tracker.
export function edgeGlow(els, { proximity = 160, motion } = {}) {
  const list = [...(els || [])];
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const cleanups = [];

  function clear() {
    for (const el of list) el?.style?.setProperty?.('--edge-alpha', '0');
  }

  function point(x, y) {
    if (reduced()) {
      clear();
      return list.map(() => ({ angle: 0, alpha: 0 }));
    }
    return list.map((el) => {
      const r = el?.getBoundingClientRect?.() || { left: 0, top: 0, right: 0, bottom: 0 };
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const angle = +((Math.atan2(y - cy, x - cx) * 180) / Math.PI + 450) % 360;
      const deg = +angle.toFixed(1);
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      const alpha = dist === 0 ? 1 : dist < proximity ? +(1 - dist / proximity).toFixed(3) : 0;
      if (el?.style?.setProperty) {
        el.style.setProperty('--edge-angle', `${deg}deg`);
        el.style.setProperty('--edge-alpha', String(alpha));
      }
      return { angle: deg, alpha };
    });
  }

  function bind(container) {
    if (!container?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      point(e.clientX, e.clientY);
    };
    const onLeave = () => clear();
    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave);
    const unbind = () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
    cleanups.push(unbind);
    return unbind;
  }

  return {
    point,
    clear,
    bind,
    destroy() {
      while (cleanups.length) cleanups.pop()();
      clear();
    },
  };
}

// Non-invasive reticle helper: NEVER hides the native OS cursor (no `cursor: none`).
export function targetReticle(el, {
  selector = '[data-cursor-target]',
  padding = 6,
  motion,
  pointer,
} = {}) {
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const fine = () => (pointer ? !!pointer.matches : isFinePointer());
  const enabled = () => !reduced() && fine();
  let locked = false;
  let label = '';
  let rect = null;
  let x = 0;
  let y = 0;
  const cleanups = [];

  const state = () => ({ enabled: enabled(), locked, label, rect, x, y });

  function unlock() {
    locked = false;
    label = '';
    rect = null;
    if (el?.dataset) {
      el.dataset.locked = 'false';
      el.dataset.reticleLabel = '';
    }
    return state();
  }

  function lock(targetEl) {
    if (!enabled() || !targetEl?.getBoundingClientRect) return unlock();
    const r = targetEl.getBoundingClientRect();
    locked = true;
    label = targetEl.dataset?.cursorLabel || '';
    rect = {
      x: +(r.left - padding).toFixed(1),
      y: +(r.top - padding).toFixed(1),
      w: +(r.width + padding * 2).toFixed(1),
      h: +(r.height + padding * 2).toFixed(1),
    };
    if (el?.dataset) {
      el.dataset.locked = 'true';
      el.dataset.reticleLabel = label;
    }
    if (el?.style?.setProperty) {
      el.style.setProperty('--reticle-x', `${rect.x}px`);
      el.style.setProperty('--reticle-y', `${rect.y}px`);
      el.style.setProperty('--reticle-w', `${rect.w}px`);
      el.style.setProperty('--reticle-h', `${rect.h}px`);
    }
    return state();
  }

  function move(nx, ny) {
    if (!enabled()) return unlock();
    x = Number(nx) || 0;
    y = Number(ny) || 0;
    if (!locked && el?.style?.setProperty) {
      el.style.setProperty('--reticle-x', `${x}px`);
      el.style.setProperty('--reticle-y', `${y}px`);
    }
    return state();
  }

  function bind(doc) {
    if (!doc?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      move(e.clientX, e.clientY);
    };
    const onOver = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit) lock(hit);
    };
    const onOut = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit && !e?.relatedTarget?.closest?.(selector)) unlock();
    };
    const onFocusIn = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit) lock(hit);
    };
    const onFocusOut = () => unlock();
    doc.addEventListener('pointermove', onMove, { passive: true });
    doc.addEventListener('pointerover', onOver);
    doc.addEventListener('pointerout', onOut);
    doc.addEventListener('focusin', onFocusIn);
    doc.addEventListener('focusout', onFocusOut);
    const unbind = () => {
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerover', onOver);
      doc.removeEventListener('pointerout', onOut);
      doc.removeEventListener('focusin', onFocusIn);
      doc.removeEventListener('focusout', onFocusOut);
    };
    cleanups.push(unbind);
    return unbind;
  }

  unlock();
  return {
    lock,
    unlock,
    move,
    bind,
    enabled,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
      unlock();
    },
  };
}

// Accessible magnetic pull: fixed outer wrapper holds hit-target/padding rect while inner node shifts.
export function magnetPull(target, {
  padding = 80,
  strength = 0.35,
  maxOffset = 18,
  axis = 'both',
  exclusive = true,
  motion,
  pointer,
} = {}) {
  const list = target
    ? (typeof target[Symbol.iterator] === 'function' ? [...target] : [target])
    : [];
  const pad = Math.max(0, Number(padding) || 0);
  const str = Number(strength) || 0;
  const max = Math.max(0, Number(maxOffset) || 0);
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const fine = () => (pointer ? !!pointer.matches : isFinePointer());
  const enabled = () => !reduced() && fine();
  const innerOf = (el) => el?.querySelector?.('[data-magnet-inner]') || el;
  const offsets = list.map(() => ({ x: 0, y: 0, active: false }));
  const cleanups = [];

  function write(el, x, y, active) {
    if (el?.dataset) el.dataset.magnetActive = active ? 'true' : 'false';
    const inner = innerOf(el);
    if (inner?.style?.setProperty) {
      inner.style.setProperty('--mag-x', `${x}px`);
      inner.style.setProperty('--mag-y', `${y}px`);
    }
  }

  function reset() {
    for (let i = 0; i < list.length; i++) {
      offsets[i] = { x: 0, y: 0, active: false };
      write(list[i], 0, 0, false);
    }
    return offsets.map((o) => ({ ...o }));
  }

  function rectOf(el) {
    const r = el?.getBoundingClientRect?.();
    if (!r) return null;
    const left = Number(r.left) || 0;
    const top = Number(r.top) || 0;
    const right = r.right != null ? Number(r.right) : left + (Number(r.width) || 0);
    const bottom = r.bottom != null ? Number(r.bottom) : top + (Number(r.height) || 0);
    return { left, top, right, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };
  }

  function point(x, y) {
    if (!enabled()) return reset();
    const px = Number(x) || 0;
    const py = Number(y) || 0;
    const hits = [];
    for (let i = 0; i < list.length; i++) {
      const r = rectOf(list[i]);
      if (!r) continue;
      const inside = px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad;
      if (inside) hits.push({ i, r, dist: Math.hypot(px - r.cx, py - r.cy) });
    }
    let chosen = null;
    if (exclusive && hits.length > 0) {
      chosen = hits.reduce((best, cur) => (cur.dist < best.dist ? cur : best));
    }
    for (let i = 0; i < list.length; i++) {
      const hit = exclusive ? (chosen && chosen.i === i ? chosen : null) : hits.find((h) => h.i === i);
      if (!hit) {
        offsets[i] = { x: 0, y: 0, active: false };
        write(list[i], 0, 0, false);
        continue;
      }
      let dx = axis === 'y' ? 0 : (px - hit.r.cx) * str;
      let dy = axis === 'x' ? 0 : (py - hit.r.cy) * str;
      const mag = Math.hypot(dx, dy);
      if (max > 0 && mag > max) {
        dx = (dx * max) / mag;
        dy = (dy * max) / mag;
      }
      const rx = +dx.toFixed(2);
      const ry = +dy.toFixed(2);
      offsets[i] = { x: rx, y: ry, active: true };
      write(list[i], rx, ry, true);
    }
    return offsets.map((o) => ({ ...o }));
  }

  function bind(doc) {
    if (!doc?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      point(e.clientX, e.clientY);
    };
    const onReset = () => reset();
    doc.addEventListener('pointermove', onMove, { passive: true });
    doc.addEventListener('pointerleave', onReset);
    doc.addEventListener('pointercancel', onReset);
    doc.addEventListener('blur', onReset);
    const unbind = () => {
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerleave', onReset);
      doc.removeEventListener('pointercancel', onReset);
      doc.removeEventListener('blur', onReset);
    };
    cleanups.push(unbind);
    return unbind;
  }

  reset();
  return {
    point,
    reset,
    bind,
    enabled,
    state: () => offsets.map((o) => ({ ...o })),
    destroy() {
      while (cleanups.length) cleanups.pop()();
      reset();
    },
  };
}

// Combines IntersectionObserver + document.visibilitychange to pause off-screen or hidden-tab WebGL/Canvas loops.
export function inViewPause(el, onState, { threshold = 0.05, Observer, doc } = {}) {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const ObsCtor = Observer ?? (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
  const isVisible = () => !targetDoc || (targetDoc.hidden !== true && targetDoc.visibilityState !== 'hidden');

  let inView = true;
  let visible = isVisible();
  let current = inView && visible;
  let dead = false;
  let io = null;

  const sync = () => {
    if (dead) return;
    const next = inView && visible;
    if (next === current) return;
    current = next;
    onState?.(current, { inView, visible });
  };

  const onEntries = (entries) => {
    if (dead || !Array.isArray(entries) || !entries.length) return;
    const last = entries[entries.length - 1];
    inView = typeof last?.isIntersecting === 'boolean'
      ? last.isIntersecting
      : (Number(last?.intersectionRatio) || 0) >= threshold;
    sync();
  };

  const onVis = () => {
    if (dead) return;
    visible = isVisible();
    sync();
  };

  if (el && typeof ObsCtor === 'function') {
    try {
      io = new ObsCtor(onEntries, { threshold });
      io.observe?.(el);
    } catch {
      io = null;
    }
  }
  targetDoc?.addEventListener?.('visibilitychange', onVis);

  return {
    active: () => !dead && current,
    destroy() {
      if (dead) return;
      dead = true;
      io?.disconnect?.();
      io = null;
      targetDoc?.removeEventListener?.('visibilitychange', onVis);
    },
  };
}
