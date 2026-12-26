// Accessible stage choreography: masked headline reveal, cumulative milestones, stepped drawer, sheet observer, frame scrub & column parallax.
const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : Math.max(0, Math.min(1, n));
};
const safeNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function splitGraphemes(str) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return [...seg.segment(str)].map((s) => s.segment);
  }
  return [...str];
}

export function revealChars(el, { stagger = 26, by = 'char', motion } = {}) {
  if (!el || typeof document === 'undefined') return () => {};
  const raw = (el.textContent || '').trim();
  if (!raw) return () => {};
  const reduced = motion ? !!motion.matches : isReduced();
  if (reduced) {
    if (el.dataset) el.dataset.reveal = 'reduced';
    return () => {
      if (el.dataset) delete el.dataset.reveal;
    };
  }
  const safeStagger = Number.isFinite(stagger) && stagger >= 0 ? stagger : 26;
  const hadAria = typeof el.hasAttribute === 'function'
    ? el.hasAttribute('aria-label')
    : el.getAttribute?.('aria-label') != null;
  const prevAria = hadAria ? el.getAttribute?.('aria-label') : null;
  if (!hadAria) el.setAttribute?.('aria-label', raw);
  if (el.dataset) el.dataset.reveal = 'ready';
  el.textContent = '';
  const parts = by === 'word' ? raw.split(/(\s+)/) : splitGraphemes(raw);
  let idx = 0;
  for (const token of parts) {
    if (/^\s+$/.test(token)) {
      el.appendChild(document.createTextNode(token));
      continue;
    }
    const mask = document.createElement('span');
    mask.setAttribute('data-reveal-mask', '');
    mask.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('span');
    inner.setAttribute('data-reveal-item', '');
    inner.style.setProperty('--char-i', String(idx));
    inner.style.setProperty('--char-delay', `${idx * safeStagger}ms`);
    inner.textContent = token;
    mask.appendChild(inner);
    el.appendChild(mask);
    idx++;
  }
  return () => {
    if (el.dataset) delete el.dataset.reveal;
    if (hadAria) el.setAttribute?.('aria-label', prevAria);
    else el.removeAttribute?.('aria-label');
    el.textContent = raw;
  };
}

export function milestoneTrack(items, onHit, { threshold = 0.55, once = false, scanMs = 520, observe = true, motion } = {}) {
  const itemCount = typeof items === 'number'
    ? Math.max(0, Number.isFinite(items) ? Math.floor(items) : 0)
    : 0;
  const list = typeof items === 'number'
    ? Array.from({ length: itemCount }, (_, i) => ({ id: i }))
    : [...(items || [])];
  const total = list.length;
  const safeScanMs = Number.isFinite(scanMs) && scanMs > 0 ? scanMs : 0;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const visited = new Set();
  const timers = new Map();
  let active = -1;
  let destroyed = false;

  const setAttr = (node, val) => { if (node?.dataset) node.dataset.milestone = val; };
  const snapshot = (index) => ({
    index,
    item: list[index] ?? null,
    visited: [...visited].sort((a, b) => a - b),
    count: visited.size,
    total,
    progress: total ? visited.size / total : 1,
    allDone: total > 0 && visited.size >= total,
  });

  let io = null;

  function trigger(index) {
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= total) {
      return snapshot(active);
    }
    const already = visited.has(index);
    if (once && already) return snapshot(index);
    active = index;
    visited.add(index);
    const node = list[index];
    if (once && io && node && typeof node.nodeType === 'number') {
      io.unobserve?.(node);
    }
    if (node?.dataset) {
      if (timers.has(index)) clearTimeout(timers.get(index));
      if (reduced() || safeScanMs <= 0) setAttr(node, 'done');
      else {
        setAttr(node, 'scanning');
        timers.set(index, setTimeout(() => { setAttr(node, 'done'); timers.delete(index); }, safeScanMs));
      }
    }
    const snap = snapshot(index);
    onHit?.(snap);
    return snap;
  }

  if (observe && typeof IntersectionObserver === 'function' && list.some((n) => n && typeof n.nodeType === 'number')) {
    io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = list.indexOf(e.target);
        if (i >= 0) trigger(i);
      }
    }, { threshold });
    for (const node of list) {
      if (node && typeof node.nodeType === 'number') {
        setAttr(node, 'idle');
        io.observe(node);
      }
    }
  }

  return {
    trigger,
    state: () => snapshot(active),
    reset() {
      visited.clear();
      active = -1;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      for (const node of list) {
        setAttr(node, 'idle');
        if (!destroyed && io && node && typeof node.nodeType === 'number') {
          io.observe?.(node);
        }
      }
    },
    destroy() {
      destroyed = true;
      io?.disconnect();
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}

export function steppedDrawer(el, { total = 4, steps = 6, peek = 0.88, motion } = {}) {
  const safeTotal = Number.isFinite(total) && total >= 0 ? Math.floor(total) : 4;
  const safeSteps = Number.isFinite(steps) && steps >= 1 ? Math.round(steps) : 6;
  const safePeek = Number.isFinite(peek) ? Math.max(0, Math.min(1, peek)) : 0.88;
  const reduced = () => (motion ? !!motion.matches : isReduced());

  let stage = 0;
  let prevStage = 0;
  let open = false;
  let destroyed = false;

  const apply = (nextSteps = safeSteps) => {
    const stepCount = Number.isFinite(nextSteps) && nextSteps >= 1 ? Math.round(nextSteps) : safeSteps;
    const level = open ? 1 : safeTotal > 0 ? Math.max(0, Math.min(1, stage / safeTotal)) : 0;
    const offset = (1 - level) * safePeek;
    if (!destroyed && el?.style?.setProperty) {
      el.style.setProperty('--drawer-level', level.toFixed(4));
      el.style.setProperty('--drawer-offset', `${(offset * 100).toFixed(2)}%`);
      el.style.setProperty('--drawer-steps', String(reduced() ? 1 : stepCount));
    }
    if (!destroyed && el?.dataset) el.dataset.drawerStage = String(open ? safeTotal : stage);
    return { stage: open ? safeTotal : stage, level, offset, open };
  };

  apply();

  return {
    set(n, stepCount = safeSteps) {
      const num = Number(n);
      if (Number.isFinite(num)) {
        stage = Math.max(0, Math.min(safeTotal, num));
      }
      if (safeTotal > 0 && stage >= safeTotal) {
        open = true;
      } else {
        open = false;
        prevStage = stage;
      }
      return apply(stepCount);
    },
    finish(stepCount = Math.max(safeSteps, 12)) {
      if (!open && stage < safeTotal) prevStage = stage;
      open = true;
      stage = safeTotal;
      return apply(stepCount);
    },
    toggle(force) {
      const isVisuallyOpen = open || (safeTotal > 0 && stage >= safeTotal);
      const nextOpen = typeof force === 'boolean' ? force : !isVisuallyOpen;
      if (nextOpen) {
        if (!isVisuallyOpen) prevStage = stage;
        open = true;
        stage = safeTotal;
      } else {
        open = false;
        stage = prevStage < safeTotal ? prevStage : 0;
      }
      return apply(safeSteps);
    },
    reset() {
      stage = 0;
      prevStage = 0;
      open = false;
      return apply(safeSteps);
    },
    destroy() {
      destroyed = true;
      stage = 0;
      prevStage = 0;
      open = false;
      if (el?.style?.removeProperty) {
        el.style.removeProperty('--drawer-level');
        el.style.removeProperty('--drawer-offset');
        el.style.removeProperty('--drawer-steps');
      }
      if (el?.dataset) delete el.dataset.drawerStage;
    },
    current: () => ({ stage: open ? safeTotal : stage, open, total: safeTotal }),
  };
}

export function sheetObserver(sheetEl, onState, { threshold = 0.2 } = {}) {
  if (!sheetEl || typeof IntersectionObserver !== 'function') return () => {};
  const io = new IntersectionObserver((entries) => {
    if (!entries || !entries.length) return;
    const covered = Boolean(entries.at(-1)?.isIntersecting);
    if (sheetEl.dataset) sheetEl.dataset.sheetActive = covered ? 'true' : 'false';
    onState?.({ covered });
  }, { threshold });
  io.observe(sheetEl);
  return () => io.disconnect();
}

export function frameIndex(progress, count) {
  const total = Number.isFinite(count) ? Math.floor(count) : 0;
  if (total <= 1) return 0;
  return Math.round(clamp01(progress) * (total - 1));
}

export function coverRect(srcW, srcH, dstW, dstH, mode = 'cover') {
  if (
    !(srcW > 0 && srcH > 0 && dstW > 0 && dstH > 0)
    || !Number.isFinite(srcW)
    || !Number.isFinite(srcH)
    || !Number.isFinite(dstW)
    || !Number.isFinite(dstH)
  ) {
    return {
      dx: 0,
      dy: 0,
      dw: Number.isFinite(dstW) && dstW > 0 ? dstW : 0,
      dh: Number.isFinite(dstH) && dstH > 0 ? dstH : 0,
    };
  }
  const scale = mode === 'contain'
    ? Math.min(dstW / srcW, dstH / srcH)
    : Math.max(dstW / srcW, dstH / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  return { dx: (dstW - dw) / 2, dy: (dstH - dh) / 2, dw, dh };
}

export function frameScrub(canvas, {
  count = 1,
  src,
  mobileSrc,
  mobileQuery = '(max-aspect-ratio: 21/20)',
  cover = true,
  preload = 6,
  staticFrame = 0,
  motion,
  media,
  loadImage,
  onFrame,
  onReady,
  onError,
} = {}) {
  const total = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
  const safeStatic = Number.isFinite(staticFrame)
    ? Math.max(0, Math.min(total - 1, Math.floor(staticFrame)))
    : 0;
  const safePreload = Number.isFinite(preload) ? Math.max(0, Math.floor(preload)) : 6;
  const mq = media ?? (typeof matchMedia === 'function' ? matchMedia(mobileQuery) : null);
  const motionMq = motion ?? (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);
  const reduced = () => Boolean(motionMq?.matches);
  const caches = { desktop: new Map(), mobile: new Map() };
  const pending = { desktop: new Set(), mobile: new Set() };
  let active = safeStatic;
  let lastProgress = total > 1 ? safeStatic / (total - 1) : 0;
  let drawn = -1;
  let drawnVariant = null;
  let readyFired = false;
  let destroyed = false;

  const variant = () => (mobileSrc && mq?.matches ? 'mobile' : 'desktop');
  const urlFor = (v, i) => {
    const fn = v === 'mobile' ? mobileSrc : src;
    return typeof fn === 'function' ? fn(i) : '';
  };
  const loader = loadImage || ((url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  }));

  const nearestLoaded = (cache, target) => {
    if (cache.has(target)) return target;
    for (let d = 1; d < total; d++) {
      if (target - d >= 0 && cache.has(target - d)) return target - d;
      if (target + d < total && cache.has(target + d)) return target + d;
    }
    return -1;
  };

  const draw = (img, idx, v = variant()) => {
    if (destroyed) return;
    if (canvas?.getContext) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dstW = canvas.width || 0;
        const dstH = canvas.height || 0;
        const srcW = img.naturalWidth || img.width || dstW;
        const srcH = img.naturalHeight || img.height || dstH;
        const { dx, dy, dw, dh } = coverRect(srcW, srcH, dstW, dstH, cover ? 'cover' : 'contain');
        ctx.clearRect?.(0, 0, dstW, dstH);
        ctx.drawImage?.(img, dx, dy, dw, dh);
      }
    }
    drawn = idx;
    drawnVariant = v;
    onFrame?.({ index: active, drawn: idx, count: total, mobile: v === 'mobile' });
  };

  const ensure = (v, i) => {
    if (destroyed || i < 0 || i >= total) return;
    if (caches[v].has(i) || pending[v].has(i)) return;
    const url = urlFor(v, i);
    if (!url) return;
    pending[v].add(i);
    Promise.resolve(loader(url, i, v)).then((img) => {
      pending[v].delete(i);
      if (destroyed) {
        img?.close?.();
        return;
      }
      caches[v].set(i, img);
      if (!readyFired && (i === safeStatic || i === 0)) {
        readyFired = true;
        onReady?.({ index: i, count: total, mobile: v === 'mobile' });
      }
      if (v === variant() && (i === active || drawn === -1 || drawnVariant !== v)) {
        draw(img, i, v);
      }
    }, (error) => {
      pending[v].delete(i);
      if (!destroyed) {
        onError?.({ index: i, variant: v, mobile: v === 'mobile', url, error });
      }
    });
  };

  const state = () => ({
    index: active,
    drawn,
    count: total,
    mobile: variant() === 'mobile',
    loaded: caches[variant()].size,
  });

  function setFrame(index) {
    if (destroyed) return state();
    const num = Number(index);
    active = Number.isFinite(num) ? Math.max(0, Math.min(total - 1, Math.round(num))) : 0;
    const v = variant();
    if (drawnVariant !== null && drawnVariant !== v) {
      drawn = -1;
      drawnVariant = v;
    }
    const cache = caches[v];
    ensure(v, active);
    for (let d = 1; d <= safePreload; d++) {
      if (active - d >= 0) ensure(v, active - d);
      if (active + d < total) ensure(v, active + d);
    }
    const show = nearestLoaded(cache, active);
    if (show >= 0) draw(cache.get(show), show, v);
    return state();
  }

  function render(progress) {
    lastProgress = clamp01(progress);
    return setFrame(reduced() ? safeStatic : frameIndex(lastProgress, total));
  }

  function redraw() {
    if (destroyed) return state();
    const v = variant();
    if (drawnVariant !== null && drawnVariant !== v) {
      drawn = -1;
      drawnVariant = v;
    }
    const cache = caches[v];
    const show = nearestLoaded(cache, active);
    if (show >= 0) draw(cache.get(show), show, v);
    return state();
  }

  function resize(w, h) {
    if (destroyed) return state();
    if (canvas) {
      if (Number.isFinite(w) && w > 0) canvas.width = Math.round(w);
      if (Number.isFinite(h) && h > 0) canvas.height = Math.round(h);
    }
    return redraw();
  }

  const onMedia = () => {
    const v = variant();
    if (drawnVariant !== v) {
      drawn = -1;
      drawnVariant = v;
    }
    setFrame(active);
  };
  const onMotion = () => render(lastProgress);

  mq?.addEventListener?.('change', onMedia);
  motionMq?.addEventListener?.('change', onMotion);

  return {
    render,
    setFrame,
    redraw,
    resize,
    state,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const cache of [caches.desktop, caches.mobile]) {
        for (const img of cache.values()) img?.close?.();
        cache.clear();
      }
      pending.desktop.clear();
      pending.mobile.clear();
      mq?.removeEventListener?.('change', onMedia);
      motionMq?.removeEventListener?.('change', onMotion);
    },
  };
}

export function columnParallax(cols, { maxShift = 48, minWidth = 769, motion, width } = {}) {
  const shift = safeNum(maxShift, 48);
  const minW = safeNum(minWidth, 769);
  const items = [...(cols || [])].map((c) => (
    c?.el
      ? { el: c.el, speed: safeNum(c.speed, 0) }
      : { el: c, speed: safeNum(c?.dataset?.parallaxSpeed, 0) }
  ));
  const getWidth = () => {
    const raw = typeof width === 'function'
      ? width()
      : typeof width === 'number'
        ? width
        : typeof innerWidth === 'number'
          ? innerWidth
          : minW;
    return safeNum(raw, minW);
  };
  const reduced = () => (motion ? !!motion.matches : isReduced());

  function reset() {
    for (const { el } of items) {
      if (el?.style) el.style.transform = '';
    }
  }

  function update(progress) {
    const clamped = clamp01(progress);
    const delta = (clamped - 0.5) * 2;
    if (reduced() || getWidth() < minW) {
      reset();
      return items.map(() => 0);
    }
    return items.map(({ el, speed }) => {
      const y = (Math.round(delta * shift * speed * 100) / 100) || 0;
      if (el?.style) el.style.transform = `translate3d(0, ${y}px, 0)`;
      return y;
    });
  }

  return { update, reset, destroy: reset };
}

// Continuous SVG scroll spine with traveling dot, semantic stops & static reduced-motion state.
export function scrollSpine(pathEl, {
  dotEl,
  stops = [],
  length,
  motion,
  onStop,
} = {}) {
  function measureLength() {
    if (Number.isFinite(length) && length > 0) return length;
    if (typeof pathEl?.getTotalLength === 'function') {
      try {
        const measured = Number(pathEl.getTotalLength());
        if (Number.isFinite(measured) && measured > 0) return measured;
      } catch {
        // Empty path d="" or detached SVG may throw DOMException.
      }
    }
    return 100;
  }

  let totalLen = measureLength();
  const normStops = (stops || []).map((s) => (
    typeof s === 'number'
      ? { at: clamp01(s), el: null }
      : { at: clamp01(s?.at), el: s?.el || null }
  ));
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let activeStop = -1;
  let currentProgress = 0;
  let hasUpdated = false;

  function applyStops(p, isRed) {
    let idx = -1;
    for (let i = 0; i < normStops.length; i++) {
      if (p >= normStops[i].at) idx = i;
    }
    normStops.forEach((s, i) => {
      if (s.el?.dataset) {
        s.el.dataset.spineActive = i <= idx ? 'true' : 'false';
        s.el.dataset.spineCurrent = i === idx ? 'true' : 'false';
      }
    });
    if (idx !== activeStop) {
      activeStop = idx;
      onStop?.({ index: activeStop, progress: p, reduced: isRed });
    }
  }

  function update(progress) {
    const p = clamp01(progress);
    currentProgress = p;
    hasUpdated = true;
    if (reduced()) {
      if (pathEl?.style) {
        pathEl.style.strokeDasharray = String(totalLen);
        pathEl.style.strokeDashoffset = '0';
        pathEl.style.setProperty?.('--spine-progress', '1');
      }
      if (dotEl?.style) dotEl.style.opacity = '0';
      applyStops(p, true);
      return { progress: p, offset: 0, point: null, activeStop, reduced: true };
    }
    const drawn = totalLen * p;
    const offset = +(totalLen - drawn).toFixed(2);
    if (pathEl?.style) {
      pathEl.style.strokeDasharray = String(totalLen);
      pathEl.style.strokeDashoffset = String(offset);
      pathEl.style.setProperty?.('--spine-progress', p.toFixed(4));
    }
    let pt = null;
    if (typeof pathEl?.getPointAtLength === 'function') {
      try {
        const rawPt = pathEl.getPointAtLength(drawn);
        if (rawPt && Number.isFinite(Number(rawPt.x)) && Number.isFinite(Number(rawPt.y))) {
          const px = +Number(rawPt.x).toFixed(2);
          const py = +Number(rawPt.y).toFixed(2);
          pt = { x: px, y: py };
          if (dotEl) {
            dotEl.setAttribute?.('cx', String(px));
            dotEl.setAttribute?.('cy', String(py));
            if (dotEl.style) {
              dotEl.style.setProperty?.('--spine-x', `${px}px`);
              dotEl.style.setProperty?.('--spine-y', `${py}px`);
              dotEl.style.opacity = '1';
            }
          }
        }
      } catch {
        pt = null;
      }
    }
    applyStops(p, false);
    return { progress: p, offset, point: pt, activeStop, reduced: false };
  }

  function refresh() {
    totalLen = measureLength();
    if (hasUpdated) return update(currentProgress);
    if (pathEl?.style) {
      pathEl.style.strokeDasharray = String(totalLen);
      pathEl.style.strokeDashoffset = String(totalLen);
    }
    return { progress: currentProgress, offset: totalLen, point: null, activeStop, length: totalLen, reduced: reduced() };
  }

  function reset() {
    currentProgress = 0;
    activeStop = -1;
    hasUpdated = false;
    if (pathEl?.style) {
      pathEl.style.strokeDasharray = String(totalLen);
      pathEl.style.strokeDashoffset = String(totalLen);
      pathEl.style.setProperty?.('--spine-progress', '0');
    }
    if (dotEl?.style) dotEl.style.opacity = '0';
    normStops.forEach((s) => {
      if (s.el?.dataset) {
        s.el.dataset.spineActive = 'false';
        s.el.dataset.spineCurrent = 'false';
      }
    });
  }

  return {
    update,
    refresh,
    reset,
    state: () => ({ progress: currentProgress, activeStop, length: totalLen, reduced: reduced() }),
    destroy: reset,
  };
}
