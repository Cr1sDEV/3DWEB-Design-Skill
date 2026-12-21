// Accessible stage choreography: masked headline reveal, cumulative milestones, stepped drawer & sheet observer.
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
