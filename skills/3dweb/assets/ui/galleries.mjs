// Accessible galleries & cards: circularCarousel (with pointer drag), scrollStack, accordionGallery, tiltedCard.
import { isReduced, clamp } from './shared.mjs';

export function circularCarousel(root, {
  count,
  radius = 340,
  tilt = -5,
  dragFactor = 0.32,
  snap = true,
  initial = 0,
  motion,
  onChange,
} = {}) {
  const items = root?.querySelectorAll ? [...root.querySelectorAll('[data-carousel-item]')] : [];
  const total = Math.max(1, Math.floor(count ?? (items.length || 1)));
  const stepDeg = 360 / total;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const wrap = (i) => ((Math.round(i) % total) + total) % total;
  let active = wrap(initial);
  let angle = active * stepDeg;

  function layout(deg = angle) {
    const out = items.length ? items : Array.from({ length: total });
    let bestIdx = 0;
    let bestAbs = Infinity;
    const rows = out.map((_, i) => {
      const rel = ((i * stepDeg - deg + 540) % 360) - 180;
      const abs = Math.abs(rel);
      if (abs < bestAbs) { bestAbs = abs; bestIdx = i; }
      const depth = (Math.cos((rel * Math.PI) / 180) + 1) / 2;
      return {
        index: i,
        angle: +rel.toFixed(2),
        depth: +depth.toFixed(4),
        opacity: +(0.35 + 0.65 * depth).toFixed(3),
        transform: `rotateY(${rel.toFixed(2)}deg) translateZ(${radius}px)`,
        front: false,
      };
    });
    if (rows[bestIdx]) rows[bestIdx].front = true;
    return rows;
  }

  function apply() {
    const rows = layout(angle);
    if (root?.style?.setProperty) {
      root.style.setProperty('--carousel-tilt', `${reduced() ? 0 : tilt}deg`);
      root.style.setProperty('--carousel-angle', `${angle.toFixed(2)}deg`);
    }
    items.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      if (el?.style) {
        el.style.transform = r.transform;
        el.style.opacity = String(r.opacity);
      }
      if (el?.dataset) el.dataset.front = r.front ? 'true' : 'false';
      el?.setAttribute?.('aria-hidden', r.depth < 0.25 ? 'true' : 'false');
    });
    return rows;
  }

  const state = () => ({ index: active, angle: +angle.toFixed(2), total, reduced: reduced() });

  function go(idx) {
    const nextIdx = wrap(idx);
    const targetDeg = nextIdx * stepDeg;
    const delta = ((targetDeg - angle + 540) % 360) - 180;
    active = nextIdx;
    angle += delta;
    apply();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setAngle(deg) {
    angle = Number(deg) || 0;
    const rows = apply();
    const frontRow = rows.find((r) => r.front);
    if (frontRow) active = frontRow.index;
    return state();
  }

  function drag(deltaPx) {
    return setAngle(angle - (Number(deltaPx) || 0) * dragFactor);
  }

  function release() {
    if (snap) {
      const targetDeg = active * stepDeg;
      const delta = ((targetDeg - angle + 540) % 360) - 180;
      angle += delta;
      apply();
    }
    const s = state();
    onChange?.(s);
    return s;
  }

  // Interactive pointer drag (yields vertical touch swipes to native page scroll)
  let dragId = null;
  let dragMode = 'idle';
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let moved = false;
  let captured = false;

  const capture = (id) => {
    if (captured || id == null || typeof root?.setPointerCapture !== 'function') return;
    try {
      root.setPointerCapture(id);
      captured = true;
    } catch {
      captured = false;
    }
  };
  const uncapture = (id) => {
    if (!captured || id == null) return;
    captured = false;
    try { root?.releasePointerCapture?.(id); } catch { /* ignore */ }
  };

  const onPointerDown = (e) => {
    if (e?.isPrimary === false || (e?.button !== undefined && e.button !== 0)) return;
    dragId = e?.pointerId ?? 0;
    dragMode = e?.pointerType === 'touch' ? 'pending' : 'drag';
    startX = lastX = Number(e?.clientX) || 0;
    startY = Number(e?.clientY) || 0;
    moved = false;
    if (dragMode === 'drag') capture(dragId);
  };
  const onPointerMove = (e) => {
    if (dragMode === 'idle' || (e?.pointerId ?? 0) !== dragId) return;
    const x = Number(e?.clientX) || 0;
    const y = Number(e?.clientY) || 0;
    const totalDx = x - startX;
    const totalDy = y - startY;
    if (dragMode === 'pending') {
      if (Math.hypot(totalDx, totalDy) < 6) return;
      if (Math.abs(totalDy) > Math.abs(totalDx)) {
        dragId = null;
        dragMode = 'idle';
        return;
      }
      dragMode = 'drag';
      capture(dragId);
    }
    if (Math.hypot(totalDx, totalDy) > 6) moved = true;
    const dx = x - lastX;
    lastX = x;
    if (dx) drag(dx);
  };
  const onPointerEnd = (e) => {
    if (dragMode === 'idle') return;
    if (e?.type === 'pointerleave' && captured) return;
    if (e?.pointerId !== undefined && e.pointerId !== dragId) return;
    const wasDragging = dragMode === 'drag' && moved;
    const id = dragId;
    dragId = null;
    dragMode = 'idle';
    moved = false;
    uncapture(id);
    if (wasDragging) release();
  };

  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault?.(); go(active + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault?.(); go(active - 1); }
    else if (e.key === 'Home') { e.preventDefault?.(); go(0); }
    else if (e.key === 'End') { e.preventDefault?.(); go(total - 1); }
  };
  const passiveOpts = { passive: true };
  root?.addEventListener?.('keydown', onKey);
  root?.addEventListener?.('pointerdown', onPointerDown, passiveOpts);
  root?.addEventListener?.('pointermove', onPointerMove, passiveOpts);
  root?.addEventListener?.('pointerup', onPointerEnd, passiveOpts);
  root?.addEventListener?.('pointercancel', onPointerEnd, passiveOpts);
  root?.addEventListener?.('pointerleave', onPointerEnd, passiveOpts);
  root?.addEventListener?.('lostpointercapture', onPointerEnd, passiveOpts);
  apply();

  return {
    go,
    next: () => go(active + 1),
    prev: () => go(active - 1),
    drag,
    release,
    setAngle,
    layout,
    state,
    destroy() {
      root?.removeEventListener?.('keydown', onKey);
      root?.removeEventListener?.('pointerdown', onPointerDown);
      root?.removeEventListener?.('pointermove', onPointerMove);
      root?.removeEventListener?.('pointerup', onPointerEnd);
      root?.removeEventListener?.('pointercancel', onPointerEnd);
      root?.removeEventListener?.('pointerleave', onPointerEnd);
      root?.removeEventListener?.('lostpointercapture', onPointerEnd);
    },
  };
}

export function scrollStack(items, {
  step = 24,
  scaleStep = 0.05,
  minScale = 0.8,
  dimStep = 0.16,
  motion,
} = {}) {
  const list = [...(items || [])];
  const total = list.length;
  const reduced = () => (motion ? !!motion.matches : isReduced());

  function reset() {
    for (const el of list) {
      if (el?.style) {
        el.style.transform = '';
        el.style.setProperty?.('--stack-dim', '0');
      }
    }
  }

  function update(progress) {
    const clamped = clamp(Number(progress) || 0, 0, 1);
    const pos = clamped * Math.max(0, total - 1);
    const red = reduced();
    return list.map((el, i) => {
      const buried = Math.max(0, pos - i);
      const scale = red ? 1 : +Math.max(minScale, 1 - buried * scaleStep).toFixed(4);
      const y = red ? 0 : +(Math.min(i, pos) * step).toFixed(2);
      const dim = red ? 0 : +Math.min(0.65, buried * dimStep).toFixed(3);
      if (el?.style) {
        el.style.transform = red ? '' : `translate3d(0, ${y}px, 0) scale(${scale})`;
        el.style.setProperty?.('--stack-dim', String(dim));
        if ('zIndex' in el.style) el.style.zIndex = String(i + 1);
      }
      return { index: i, scale, y, dim, buried: +buried.toFixed(4) };
    });
  }

  return { update, reset, destroy: reset };
}

// Accessible Accordion Gallery: moves DOM focus on arrow keys & flattens tilt on reduced motion.
export function accordionGallery(root, {
  items,
  initial = 0,
  expandRatio = 0.52,
  tilt = 8,
  orientation = 'horizontal',
  trigger = 'hover',
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[data-accordion-panel]')]
      : [];
  const total = list.length;
  const r = clamp(Number(expandRatio) || 0.52, 0.2, 0.9);
  const activeGrow = total > 1 ? +((r * (total - 1)) / (1 - r)).toFixed(4) : 1;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;

  function layout(sel = active) {
    const axis = orientation === 'vertical' ? 'rotateX' : 'rotateY';
    return list.map((_, i) => {
      const isActive = i === sel;
      const grow = isActive ? activeGrow : 1;
      const deg = reduced() || isActive ? 0 : (i < sel ? tilt : -tilt);
      const transform = deg === 0 ? '' : `${axis}(${deg}deg)`;
      return { index: i, active: isActive, grow, tilt: deg, transform };
    });
  }

  function apply() {
    if (root?.dataset) root.dataset.orientation = orientation;
    const rows = layout(active);
    list.forEach((el, i) => {
      const row = rows[i];
      if (!row) return;
      el?.setAttribute?.('aria-expanded', row.active ? 'true' : 'false');
      el?.setAttribute?.('aria-current', row.active ? 'true' : 'false');
      if (el && 'tabIndex' in el) el.tabIndex = row.active ? 0 : -1;
      if (el?.dataset) el.dataset.active = row.active ? 'true' : 'false';
      if (el?.style) {
        el.style.flexGrow = String(row.grow);
        el.style.setProperty?.('--ag-tilt', `${row.tilt}deg`);
        el.style.transform = row.transform;
      }
    });
    return rows;
  }

  const state = () => ({ index: active, total, expandRatio: r, orientation, reduced: reduced() });

  function select(idx, focusEl = false) {
    if (!total) return state();
    active = ((Math.round(Number(idx) || 0) % total) + total) % total;
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const cleanups = [];
  list.forEach((el, i) => {
    const onClick = () => select(i, false);
    el?.addEventListener?.('click', onClick);
    cleanups.push(() => el?.removeEventListener?.('click', onClick));
    if (trigger === 'hover') {
      const onEnter = (e) => {
        if (e?.pointerType === 'touch') return;
        select(i, false);
      };
      el?.addEventListener?.('pointerenter', onEnter);
      cleanups.push(() => el?.removeEventListener?.('pointerenter', onEnter));
    }
  });

  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault?.();
      select(active + 1, true);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault?.();
      select(active - 1, true);
    } else if (e.key === 'Home') {
      e.preventDefault?.();
      select(0, true);
    } else if (e.key === 'End') {
      e.preventDefault?.();
      select(total - 1, true);
    }
  };
  root?.addEventListener?.('keydown', onKey);
  cleanups.push(() => root?.removeEventListener?.('keydown', onKey));

  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    layout,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
    },
  };
}

// Accessible CSS 3D tilted card with optional specular glare & keyboard 180-deg flip (zero WebGL).
export function tiltedCard(el, {
  maxTilt = 12,
  flipOnClick = false,
  motion,
  onFlip,
} = {}) {
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let rx = 0;
  let ry = 0;
  let alpha = 0;
  let flipped = false;

  function apply() {
    if (el?.style?.setProperty) {
      el.style.setProperty('--tilt-x', `${rx}deg`);
      el.style.setProperty('--tilt-y', `${ry}deg`);
      el.style.setProperty('--glare-alpha', String(alpha));
    }
    if (el?.dataset) el.dataset.flipped = flipped ? 'true' : 'false';
    if (flipOnClick) el?.setAttribute?.('aria-pressed', flipped ? 'true' : 'false');
  }

  const state = () => ({ rx, ry, alpha, flipped, reduced: reduced() });

  function reset() {
    rx = 0;
    ry = 0;
    alpha = 0;
    apply();
    return state();
  }

  function point(x, y) {
    if (reduced() || !el?.getBoundingClientRect) return reset();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return reset();
    const nx = clamp((x - r.left) / r.width, 0, 1);
    const ny = clamp((y - r.top) / r.height, 0, 1);
    ry = +((nx - 0.5) * 2 * maxTilt).toFixed(2);
    rx = +((0.5 - ny) * 2 * maxTilt).toFixed(2);
    alpha = 1;
    if (el?.style?.setProperty) {
      el.style.setProperty('--glare-x', `${(nx * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${(ny * 100).toFixed(1)}%`);
    }
    apply();
    return state();
  }

  function flip(force) {
    flipped = typeof force === 'boolean' ? force : !flipped;
    apply();
    const s = state();
    onFlip?.(s);
    return s;
  }

  const onMove = (e) => { if (e?.pointerType !== 'touch') point(e.clientX, e.clientY); };
  const onLeave = () => reset();
  const onClick = () => { if (flipOnClick) flip(); };
  const onKey = (e) => {
    if (flipOnClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault?.();
      flip();
    }
  };
  el?.addEventListener?.('pointermove', onMove, { passive: true });
  el?.addEventListener?.('pointerleave', onLeave);
  if (flipOnClick) {
    el?.addEventListener?.('click', onClick);
    el?.addEventListener?.('keydown', onKey);
  }
  apply();

  return {
    point,
    reset,
    flip,
    state,
    destroy() {
      el?.removeEventListener?.('pointermove', onMove);
      el?.removeEventListener?.('pointerleave', onLeave);
      if (flipOnClick) {
        el?.removeEventListener?.('click', onClick);
        el?.removeEventListener?.('keydown', onKey);
      }
      reset();
    },
  };
}
