// Accessible stage choreography: masked headline reveal, cumulative milestones, stepped drawer, sheet observer, frame scrub & column parallax.
const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function revealChars(el, { stagger = 26, by = 'char' } = {}) {
  if (!el || typeof document === 'undefined') return () => {};
  const raw = (el.textContent || '').trim();
  if (!raw) return () => {};
  el.setAttribute('aria-label', raw);
  el.dataset.reveal = 'ready';
  el.textContent = '';
  const parts = by === 'word' ? raw.split(/(\s+)/) : [...raw];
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
    inner.style.setProperty('--char-delay', `${idx * stagger}ms`);
    inner.textContent = token;
    mask.appendChild(inner);
    el.appendChild(mask);
    idx++;
  }
  return () => {
    delete el.dataset.reveal;
    el.removeAttribute('aria-label');
    el.textContent = raw;
  };
}

export function milestoneTrack(items, onHit, { threshold = 0.55, once = false, scanMs = 520, observe = true } = {}) {
  const list = typeof items === 'number' ? Array.from({ length: Math.max(0, items) }, (_, i) => ({ id: i })) : [...(items || [])];
  const total = list.length;
  const visited = new Set();
  const timers = new Map();
  let active = -1;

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

  function trigger(index) {
    if (index < 0 || index >= total) return snapshot(active);
    const already = visited.has(index);
    if (once && already) return snapshot(index);
    active = index;
    visited.add(index);
    const node = list[index];
    if (node?.dataset) {
      if (timers.has(index)) clearTimeout(timers.get(index));
      if (isReduced() || scanMs <= 0) setAttr(node, 'done');
      else {
        setAttr(node, 'scanning');
        timers.set(index, setTimeout(() => { setAttr(node, 'done'); timers.delete(index); }, scanMs));
      }
    }
    const snap = snapshot(index);
    onHit?.(snap);
    return snap;
  }

  let io = null;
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
      for (const node of list) setAttr(node, 'idle');
    },
    destroy() {
      io?.disconnect();
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}

export function steppedDrawer(el, { total = 4, steps = 6, peek = 0.88 } = {}) {
  let stage = 0;
  let open = false;
  const apply = (nextSteps = steps) => {
    const level = open ? 1 : total > 0 ? Math.max(0, Math.min(1, stage / total)) : 1;
    const offset = (1 - level) * peek;
    if (el?.style?.setProperty) {
      el.style.setProperty('--drawer-level', level.toFixed(4));
      el.style.setProperty('--drawer-offset', `${(offset * 100).toFixed(2)}%`);
      el.style.setProperty('--drawer-steps', String(isReduced() ? 1 : nextSteps));
    }
    if (el?.dataset) el.dataset.drawerStage = String(open ? total : stage);
    return { stage: open ? total : stage, level, offset, open };
  };
  apply();
  return {
    set(n, stepCount = steps) { open = false; stage = Math.max(0, Math.min(total, n)); return apply(stepCount); },
    finish(stepCount = Math.max(steps, 12)) { open = true; stage = total; return apply(stepCount); },
    toggle(force) { open = typeof force === 'boolean' ? force : !open; return apply(steps); },
    current: () => ({ stage, open, total }),
  };
}

export function sheetObserver(sheetEl, onState, { threshold = 0.2 } = {}) {
  if (!sheetEl || typeof IntersectionObserver !== 'function') return () => {};
  const io = new IntersectionObserver((entries) => {
    const covered = entries.some((e) => e.isIntersecting);
    if (sheetEl.dataset) sheetEl.dataset.sheetActive = covered ? 'true' : 'false';
    onState?.({ covered });
  }, { threshold });
  io.observe(sheetEl);
  return () => io.disconnect();
}

export function frameIndex(progress, count) {
  if (!count || count <= 1) return 0;
  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  return Math.round(clamped * (count - 1));
}

export function coverRect(srcW, srcH, dstW, dstH, mode = 'cover') {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) {
    return { dx: 0, dy: 0, dw: dstW, dh: dstH };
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
} = {}) {
  const total = Math.max(1, Math.floor(count));
  const safeStatic = Math.max(0, Math.min(total - 1, Math.floor(staticFrame)));
  const mq = media ?? (typeof matchMedia === 'function' ? matchMedia(mobileQuery) : null);
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const caches = { desktop: new Map(), mobile: new Map() };
  const pending = { desktop: new Set(), mobile: new Set() };
  let active = safeStatic;
  let drawn = -1;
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

  const draw = (img, idx) => {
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
    onFrame?.({ index: active, drawn: idx, count: total, mobile: variant() === 'mobile' });
  };

  const ensure = (v, i) => {
    if (destroyed || i < 0 || i >= total) return;
    if (caches[v].has(i) || pending[v].has(i)) return;
    const url = urlFor(v, i);
    if (!url) return;
    pending[v].add(i);
    Promise.resolve(loader(url, i, v)).then((img) => {
      if (destroyed) return;
      pending[v].delete(i);
      caches[v].set(i, img);
      if (!readyFired && (i === safeStatic || i === 0)) {
        readyFired = true;
        onReady?.({ index: i, count: total, mobile: v === 'mobile' });
      }
      if (v === variant() && (i === active || drawn === -1)) {
        draw(img, i);
      }
    }, () => {
      pending[v].delete(i);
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
    active = Math.max(0, Math.min(total - 1, Math.round(Number(index) || 0)));
    const v = variant();
    const cache = caches[v];
    ensure(v, active);
    for (let d = 1; d <= preload; d++) {
      if (active - d >= 0) ensure(v, active - d);
      if (active + d < total) ensure(v, active + d);
    }
    const show = nearestLoaded(cache, active);
    if (show >= 0) draw(cache.get(show), show);
    return state();
  }

  function render(progress) {
    return setFrame(reduced() ? safeStatic : frameIndex(progress, total));
  }

  const onMedia = () => setFrame(active);
  mq?.addEventListener?.('change', onMedia);

  return {
    render,
    setFrame,
    state,
    destroy() {
      destroyed = true;
      pending.desktop.clear();
      pending.mobile.clear();
      mq?.removeEventListener?.('change', onMedia);
    },
  };
}

export function columnParallax(cols, { maxShift = 48, minWidth = 769, motion, width } = {}) {
  const items = [...(cols || [])].map((c) => (
    c?.el
      ? { el: c.el, speed: Number(c.speed ?? 0) }
      : { el: c, speed: Number(c?.dataset?.parallaxSpeed ?? 0) }
  ));
  const getWidth = () => (
    typeof width === 'function' ? width()
      : typeof width === 'number' ? width
        : typeof innerWidth === 'number' ? innerWidth
          : minWidth
  );
  const reduced = () => (motion ? !!motion.matches : isReduced());

  function reset() {
    for (const { el } of items) {
      if (el?.style) el.style.transform = '';
    }
  }

  function update(progress) {
    const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
    const delta = (clamped - 0.5) * 2;
    if (reduced() || getWidth() < minWidth) {
      reset();
      return items.map(() => 0);
    }
    return items.map(({ el, speed }) => {
      const y = Math.round(delta * maxShift * speed * 100) / 100;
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
  const rawLen = length ?? pathEl?.getTotalLength?.();
  const totalLen = Math.max(1, Number(rawLen) || 100);
  const normStops = (stops || []).map((s) => (
    typeof s === 'number'
      ? { at: Math.max(0, Math.min(1, s)), el: null }
      : { at: Math.max(0, Math.min(1, Number(s?.at) || 0)), el: s?.el || null }
  ));
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let activeStop = -1;
  let currentProgress = 0;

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
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    currentProgress = p;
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
      pt = pathEl.getPointAtLength(drawn);
      if (dotEl && pt) {
        const px = +(Number(pt.x) || 0).toFixed(2);
        const py = +(Number(pt.y) || 0).toFixed(2);
        dotEl.setAttribute?.('cx', String(px));
        dotEl.setAttribute?.('cy', String(py));
        if (dotEl.style) {
          dotEl.style.setProperty?.('--spine-x', `${px}px`);
          dotEl.style.setProperty?.('--spine-y', `${py}px`);
          dotEl.style.opacity = '1';
        }
        pt = { x: px, y: py };
      }
    }
    applyStops(p, false);
    return { progress: p, offset, point: pt, activeStop, reduced: false };
  }

  function reset() {
    currentProgress = 0;
    activeStop = -1;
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
    reset,
    state: () => ({ progress: currentProgress, activeStop, length: totalLen, reduced: reduced() }),
    destroy: reset,
  };
}
