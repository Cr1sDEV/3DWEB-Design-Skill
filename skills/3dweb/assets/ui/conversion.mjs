// Accessible commercial & conversion primitives: beforeAfter, billingSwitch, roiCalculator, stickyDock, slotPicker, scrollHeader.
import { clamp } from './shared.mjs';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

function qAll(root, selector) {
  return root?.querySelectorAll ? [...root.querySelectorAll(selector)] : [];
}

function qOne(root, selector) {
  return root?.querySelector ? root.querySelector(selector) : null;
}

function resolveTargets(input, targetDoc) {
  if (!input) return [];
  if (typeof input === 'string') {
    return targetDoc?.querySelectorAll ? [...targetDoc.querySelectorAll(input)] : [];
  }
  if (typeof input[Symbol.iterator] === 'function') {
    const out = [];
    for (const item of input) {
      if (typeof item === 'string') {
        if (targetDoc?.querySelectorAll) out.push(...targetDoc.querySelectorAll(item));
      } else if (item) {
        out.push(item);
      }
    }
    return [...new Set(out)];
  }
  return [input];
}

/**
 * Accessible Before/After clinical or product comparison slider.
 * Syncs `[data-ba-range]`, pointer drag on `root`/`[data-ba-handle]` (`touch-action: pan-y` safe),
 * keyboard arrows/Home/End, optional `[data-ba-tab]` / `[data-ba-panel]` case switcher,
 * CSS custom property `--ba-pos` (`"${pos}%"`), and slider ARIA attributes.
 */
export function beforeAfter(root, { initial = 50, step = 5, onChange } = {}) {
  const range = qOne(root, '[data-ba-range]');
  const handle = qOne(root, '[data-ba-handle]');
  const tabs = qAll(root, '[data-ba-tab]');
  const panels = qAll(root, '[data-ba-panel]');
  const stepVal = Math.max(0.1, Number(step) || 5);

  const tabKeyOf = (tab, i) => {
    const raw = tab?.dataset?.baTab ?? tab?.getAttribute?.('data-ba-tab');
    return raw !== undefined && raw !== null && String(raw).trim() !== '' ? String(raw).trim() : null;
  };

  let pos = Number.isFinite(Number(initial)) ? +clamp(Number(initial), 0, 100).toFixed(2) : 50;
  let activeTab = 0;
  if (tabs.length) {
    const pre = tabs.findIndex(
      (t) => t?.dataset?.active === 'true' || t?.getAttribute?.('aria-selected') === 'true',
    );
    if (pre >= 0) activeTab = pre;
  }

  const state = () => ({
    pos,
    tab: tabs.length ? (tabKeyOf(tabs[activeTab], activeTab) ?? activeTab) : null,
    tabIndex: activeTab,
    totalTabs: tabs.length,
  });

  function syncPos() {
    root?.style?.setProperty?.('--ba-pos', `${pos}%`);
    if (root?.dataset) root.dataset.baPos = String(pos);
    if (handle) {
      handle.setAttribute?.('aria-valuemin', '0');
      handle.setAttribute?.('aria-valuemax', '100');
      handle.setAttribute?.('aria-valuenow', String(pos));
    }
    if (range) range.value = String(pos);
  }

  function syncTabs() {
    if (!tabs.length) return;
    const activeKey = tabKeyOf(tabs[activeTab], activeTab);
    tabs.forEach((t, i) => {
      const sel = i === activeTab;
      t?.setAttribute?.('aria-selected', sel ? 'true' : 'false');
      if (t?.dataset) t.dataset.active = sel ? 'true' : 'false';
      if (t && 'tabIndex' in t) t.tabIndex = sel ? 0 : -1;
    });
    panels.forEach((p, i) => {
      if (!p) return;
      const pKey = p?.dataset?.baPanel ?? p?.getAttribute?.('data-ba-panel');
      const match = activeKey && pKey ? pKey === activeKey : i === activeTab;
      p.hidden = !match;
    });
  }

  function set(nextPos) {
    const n = Number(nextPos);
    if (!Number.isFinite(n)) return state();
    const clamped = +clamp(n, 0, 100).toFixed(2);
    if (clamped === pos) {
      syncPos();
      return state();
    }
    pos = clamped;
    syncPos();
    const s = state();
    onChange?.(s);
    return s;
  }

  function stepBy(delta) {
    return set(pos + (Number(delta) || 0));
  }

  function selectTab(indexOrKey, focusEl = false) {
    if (!tabs.length) return state();
    let idx = -1;
    if (typeof indexOrKey === 'string') {
      idx = tabs.findIndex((t, i) => tabKeyOf(t, i) === indexOrKey);
    }
    if (idx < 0) {
      const n = Number(indexOrKey);
      if (!Number.isFinite(n)) return state();
      idx = clamp(Math.round(n), 0, tabs.length - 1);
    }
    const changed = idx !== activeTab;
    activeTab = idx;
    syncTabs();
    if (focusEl) tabs[activeTab]?.focus?.();
    const s = state();
    if (changed) onChange?.(s);
    return s;
  }

  function posFromClientX(clientX) {
    const r = root?.getBoundingClientRect?.();
    if (!r) return null;
    const left = Number(r.left) || 0;
    const width = r.width != null ? Number(r.width) : (Number(r.right) || 0) - left;
    if (!(width > 0)) return null;
    const x = Number(clientX);
    if (!Number.isFinite(x)) return null;
    return clamp(((x - left) / width) * 100, 0, 100);
  }

  const onRangeInput = (e) => {
    const raw = e?.target?.value ?? range?.value;
    if (raw === undefined || raw === null || raw === '') return;
    set(raw);
  };

  // Pointer drag on root / handle with touch-action: pan-y vertical-scroll yield
  let dragId = null;
  let dragMode = 'idle';
  let startX = 0;
  let startY = 0;
  let capturedEl = null;
  let lastDownEv = null;
  let lastDownEl = null;
  let lastMoveEv = null;
  let lastMoveEl = null;

  const isTabTarget = (target) => Boolean(
    target && (tabs.includes(target) || target.closest?.('[data-ba-tab]')),
  );

  const capture = (el, id) => {
    if (capturedEl || id == null || typeof el?.setPointerCapture !== 'function') return;
    try {
      el.setPointerCapture(id);
      capturedEl = el;
    } catch {
      capturedEl = null;
    }
  };

  const uncapture = (id) => {
    if (!capturedEl || id == null) return;
    const el = capturedEl;
    capturedEl = null;
    try { el.releasePointerCapture?.(id); } catch { /* ignore */ }
  };

  const makePointerDown = (el) => (e) => {
    if (e && e === lastDownEv && el !== lastDownEl) return;
    if (e?.isPrimary === false || (e?.button !== undefined && e.button !== 0)) return;
    if (range && e?.target === range) return;
    if (isTabTarget(e?.target)) return;
    lastDownEv = e;
    lastDownEl = el;
    dragId = e?.pointerId ?? 0;
    startX = Number(e?.clientX) || 0;
    startY = Number(e?.clientY) || 0;
    if (e?.pointerType === 'touch') {
      dragMode = 'pending';
      return;
    }
    dragMode = 'drag';
    capture(e?.currentTarget || el, dragId);
    const next = posFromClientX(e?.clientX);
    if (next !== null) set(next);
  };

  const makePointerMove = (el) => (e) => {
    if (e && e === lastMoveEv && el !== lastMoveEl) return;
    if (dragMode === 'idle' || (e?.pointerId ?? 0) !== dragId) return;
    lastMoveEv = e;
    lastMoveEl = el;
    const x = Number(e?.clientX) || 0;
    const y = Number(e?.clientY) || 0;
    if (dragMode === 'pending') {
      const dx = x - startX;
      const dy = y - startY;
      if (Math.hypot(dx, dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragMode = 'idle';
        dragId = null;
        return;
      }
      dragMode = 'drag';
      capture(e?.currentTarget || el, dragId);
    }
    const next = posFromClientX(x);
    if (next !== null) set(next);
  };

  const onPointerEnd = (e) => {
    if (dragMode === 'idle') return;
    if (e?.type === 'pointerleave' && capturedEl) return;
    if (e?.pointerId !== undefined && e.pointerId !== dragId) return;
    const id = dragId;
    dragMode = 'idle';
    dragId = null;
    uncapture(id);
  };

  let lastKeyEv = null;
  let lastKeyEl = null;
  const makeSliderKey = (el) => (e) => {
    if (e && e === lastKeyEv && el !== lastKeyEl) return;
    if (range && e?.target === range) return;
    if (isTabTarget(e?.target)) return;
    lastKeyEv = e;
    lastKeyEl = el;
    const delta = e?.shiftKey ? stepVal * 2 : stepVal;
    if (e?.key === 'ArrowLeft' || e?.key === 'ArrowDown') {
      e.preventDefault?.();
      stepBy(-delta);
    } else if (e?.key === 'ArrowRight' || e?.key === 'ArrowUp') {
      e.preventDefault?.();
      stepBy(delta);
    } else if (e?.key === 'Home') {
      e.preventDefault?.();
      set(0);
    } else if (e?.key === 'End') {
      e.preventDefault?.();
      set(100);
    }
  };

  const dragTargets = handle && handle !== root ? [handle, root].filter(Boolean) : [root].filter(Boolean);
  const dragCleanups = dragTargets.map((el) => {
    const onDown = makePointerDown(el);
    const onMove = makePointerMove(el);
    const onKey = makeSliderKey(el);
    el.addEventListener?.('pointerdown', onDown);
    el.addEventListener?.('pointermove', onMove);
    el.addEventListener?.('pointerup', onPointerEnd);
    el.addEventListener?.('pointercancel', onPointerEnd);
    el.addEventListener?.('pointerleave', onPointerEnd);
    el.addEventListener?.('keydown', onKey);
    return () => {
      el.removeEventListener?.('pointerdown', onDown);
      el.removeEventListener?.('pointermove', onMove);
      el.removeEventListener?.('pointerup', onPointerEnd);
      el.removeEventListener?.('pointercancel', onPointerEnd);
      el.removeEventListener?.('pointerleave', onPointerEnd);
      el.removeEventListener?.('keydown', onKey);
    };
  });
  range?.addEventListener?.('input', onRangeInput);

  const tabCleanups = tabs.map((t, i) => {
    const onClick = () => selectTab(i, false);
    const onTabKey = (e) => {
      if (!tabs.length) return;
      if (e?.key === 'ArrowRight') {
        e.preventDefault?.();
        selectTab((activeTab + 1) % tabs.length, true);
      } else if (e?.key === 'ArrowLeft') {
        e.preventDefault?.();
        selectTab((activeTab - 1 + tabs.length) % tabs.length, true);
      } else if (e?.key === 'Home') {
        e.preventDefault?.();
        selectTab(0, true);
      } else if (e?.key === 'End') {
        e.preventDefault?.();
        selectTab(tabs.length - 1, true);
      }
    };
    t?.addEventListener?.('click', onClick);
    t?.addEventListener?.('keydown', onTabKey);
    return () => {
      t?.removeEventListener?.('click', onClick);
      t?.removeEventListener?.('keydown', onTabKey);
    };
  });

  syncPos();
  syncTabs();

  return {
    set,
    stepBy,
    selectTab,
    state,
    destroy() {
      uncapture(dragId);
      dragMode = 'idle';
      dragId = null;
      while (dragCleanups.length) dragCleanups.pop()();
      range?.removeEventListener?.('input', onRangeInput);
      while (tabCleanups.length) tabCleanups.pop()();
    },
  };
}

/**
 * Accessible Monthly/Annual (or Quarterly) billing switcher.
 * Supports `[data-billing-option]` multi-option buttons OR a single `[data-billing-toggle]` button,
 * updates `[data-price-monthly]`/`[data-price-annual]`/`[data-price-quarterly]` (and dynamic `dataset['price' + Cap]`),
 * toggles `[data-billing-save]` visibility, updates `[data-billing-live]`, and handles ArrowLeft/ArrowRight navigation.
 */
export function billingSwitch(root, { initial = 'monthly', onChange } = {}) {
  const options = qAll(root, '[data-billing-option]');
  const toggleBtn = qOne(root, '[data-billing-toggle]');
  const saveBadges = qAll(root, '[data-billing-save]');
  const liveEl = qOne(root, '[data-billing-live]');

  const optionPeriods = options.map((btn, i) => {
    const raw = btn?.dataset?.billingOption ?? btn?.getAttribute?.('data-billing-option');
    return raw ? String(raw).trim() : (i === 0 ? 'monthly' : 'annual');
  });

  function readPrice(el, period) {
    if (!el || !period) return null;
    const key = `price${cap(period)}`;
    if (el.dataset && el.dataset[key] !== undefined) return el.dataset[key];
    const attr = el.getAttribute?.(`data-price-${period}`);
    if (attr !== undefined && attr !== null) return attr;
    return null;
  }

  function hasAnyPrice(el) {
    if (!el) return false;
    if (el.dataset && Object.keys(el.dataset).some((k) => k.startsWith('price'))) return true;
    return Boolean(
      el.getAttribute?.('data-price-monthly') != null
      || el.getAttribute?.('data-price-annual') != null
      || el.getAttribute?.('data-price-quarterly') != null,
    );
  }

  // Collect price nodes across combined and single-attribute selectors for both real and mock DOMs.
  const probePeriods = new Set(['monthly', 'annual', 'quarterly', ...optionPeriods]);
  if (typeof initial === 'string' && initial) probePeriods.add(initial);
  const priceSet = new Set();
  for (const el of qAll(root, '[data-price-monthly], [data-price-annual], [data-price-quarterly]')) {
    if (hasAnyPrice(el)) priceSet.add(el);
  }
  for (const p of probePeriods) {
    for (const el of qAll(root, `[data-price-${p}]`)) {
      if (hasAnyPrice(el)) priceSet.add(el);
    }
  }
  for (const el of qAll(root, '[data-billing-price]')) {
    if (hasAnyPrice(el)) priceSet.add(el);
  }
  const priceNodes = [...priceSet];

  let periods;
  if (optionPeriods.length) {
    periods = [...new Set(optionPeriods)];
  } else {
    const base = toggleBtn?.dataset?.billingOff || 'monthly';
    const hasQuarterly = priceNodes.some((el) => readPrice(el, 'quarterly') !== null);
    const hasAnnual = priceNodes.some((el) => readPrice(el, 'annual') !== null);
    const alt = toggleBtn?.dataset?.billingOn
      || toggleBtn?.dataset?.billingAlt
      || (initial && initial !== base ? initial : (hasQuarterly && !hasAnnual ? 'quarterly' : 'annual'));
    periods = base === alt ? [base, 'annual'] : [base, alt];
  }

  const basePeriod = periods.includes('monthly') ? 'monthly' : periods[0];
  let current = periods.includes(initial) ? initial : periods[0];

  const state = () => ({
    period: current,
    index: periods.indexOf(current),
    isBase: current === basePeriod,
    discounted: current !== basePeriod,
    periods: [...periods],
  });

  function sync() {
    const isBase = current === basePeriod;
    if (root?.dataset) root.dataset.billing = current;

    let activeBtn = null;
    options.forEach((btn, i) => {
      const active = optionPeriods[i] === current;
      if (active) activeBtn = btn;
      btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      if (btn?.dataset) btn.dataset.active = active ? 'true' : 'false';
      if (btn && 'tabIndex' in btn) btn.tabIndex = active ? 0 : -1;
    });

    if (toggleBtn) {
      const pressed = !isBase;
      toggleBtn.setAttribute?.('aria-pressed', pressed ? 'true' : 'false');
      if (toggleBtn.dataset) toggleBtn.dataset.active = pressed ? 'true' : 'false';
    }

    for (const el of priceNodes) {
      const val = readPrice(el, current);
      if (val !== null) el.textContent = String(val);
      if (el?.dataset) el.dataset.billingPeriod = current;
    }

    for (const badge of saveBadges) {
      if (!badge) continue;
      badge.hidden = isBase;
      const saveKey = `save${cap(current)}`;
      if (badge.dataset && badge.dataset[saveKey] !== undefined) {
        badge.textContent = String(badge.dataset[saveKey]);
      }
    }

    if (liveEl) {
      const liveKey = `live${cap(current)}`;
      if (liveEl.dataset && liveEl.dataset[liveKey] !== undefined) {
        liveEl.textContent = String(liveEl.dataset[liveKey]);
      } else if (liveEl.dataset?.liveTemplate) {
        liveEl.textContent = liveEl.dataset.liveTemplate.replaceAll('{period}', current);
      } else {
        const label = activeBtn?.dataset?.billingLabel || activeBtn?.textContent?.trim() || current;
        liveEl.textContent = String(label);
      }
    }
  }

  function set(period, focusEl = false) {
    const next = typeof period === 'string' ? period.trim() : '';
    if (!next) return state();
    const known = periods.includes(next) || (!options.length && priceNodes.some((el) => readPrice(el, next) !== null));
    if (!known) return state();
    if (!periods.includes(next)) periods.push(next);
    const changed = next !== current;
    current = next;
    sync();
    if (focusEl && options.length) {
      const idx = optionPeriods.indexOf(current);
      if (idx >= 0) options[idx]?.focus?.();
    }
    const s = state();
    if (changed) onChange?.(s);
    return s;
  }

  function toggle() {
    if (!periods.length) return state();
    const idx = periods.indexOf(current);
    const next = periods[(idx + 1) % periods.length];
    return set(next, false);
  }

  const optHandlers = options.map((btn, i) => {
    const fn = () => set(optionPeriods[i], false);
    btn?.addEventListener?.('click', fn);
    return [btn, fn];
  });

  const onToggleClick = () => toggle();
  toggleBtn?.addEventListener?.('click', onToggleClick);

  let lastKeyEv = null;
  let lastKeyEl = null;
  const makeKey = (el) => (e) => {
    if (el === root && e?.target && e.target !== root) return;
    if (e && e === lastKeyEv && el !== lastKeyEl) return;
    if (!periods.length) return;
    lastKeyEv = e;
    lastKeyEl = el;
    const idx = Math.max(0, periods.indexOf(current));
    if (e?.key === 'ArrowRight' || e?.key === 'ArrowDown') {
      e.preventDefault?.();
      set(periods[(idx + 1) % periods.length], true);
    } else if (e?.key === 'ArrowLeft' || e?.key === 'ArrowUp') {
      e.preventDefault?.();
      set(periods[(idx - 1 + periods.length) % periods.length], true);
    } else if (e?.key === 'Home') {
      e.preventDefault?.();
      set(periods[0], true);
    } else if (e?.key === 'End') {
      e.preventDefault?.();
      set(periods[periods.length - 1], true);
    }
  };

  const keyTargets = [...new Set([root, ...options, toggleBtn].filter(Boolean))];
  const keyCleanups = keyTargets.map((el) => {
    const fn = makeKey(el);
    el.addEventListener?.('keydown', fn);
    return () => el.removeEventListener?.('keydown', fn);
  });

  sync();

  return {
    set,
    toggle,
    state,
    destroy() {
      optHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      toggleBtn?.removeEventListener?.('click', onToggleClick);
      while (keyCleanups.length) keyCleanups.pop()();
    },
  };
}

/**
 * Preset + Slider ROI or Reverse-Budget Calculator.
 * Syncs `[data-calc-preset]` buttons, `[data-calc-range]` input, optional `[data-calc-term]` pills,
 * CSS custom property `--calc-ratio` (`0..1`), `[data-calc-out="<key>"]` output nodes,
 * and `[data-calc-max]` cards (`data-fit="true"|"false"`, optional `hidden` via `filterHidden`).
 */
export function roiCalculator(root, {
  presets,
  min = 0,
  max = 10000,
  step = 100,
  initial = 3000,
  term = null,
  compute,
  filterHidden = false,
  onChange,
} = {}) {
  const minVal = Number.isFinite(Number(min)) ? Number(min) : 0;
  const maxVal = Number.isFinite(Number(max)) ? Math.max(minVal, Number(max)) : Math.max(minVal, 10000);
  const stepVal = Number(step) > 0 ? Number(step) : 1;

  const presetBtns = qAll(root, '[data-calc-preset]');
  const range = qOne(root, '[data-calc-range]');
  const termBtns = qAll(root, '[data-calc-term]');
  const outEls = qAll(root, '[data-calc-out]');
  const cardEls = qAll(root, '[data-calc-max]');

  const presetValOf = (btn, i) => {
    const raw = btn?.dataset?.calcPreset ?? btn?.getAttribute?.('data-calc-preset') ?? presets?.[i];
    if (raw === undefined || raw === null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  const termValOf = (btn) => {
    const raw = btn?.dataset?.calcTerm ?? btn?.getAttribute?.('data-calc-term');
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : String(raw).trim();
  };

  let value = Number.isFinite(Number(initial)) ? clamp(Number(initial), minVal, maxVal) : minVal;
  let currentTerm = term;
  if (currentTerm === null && termBtns.length) {
    const pre = termBtns.find(
      (b) => b?.dataset?.active === 'true' || b?.getAttribute?.('aria-pressed') === 'true',
    );
    currentTerm = termValOf(pre || termBtns[0]);
  }

  let ratio = 0;
  let results = {};
  let fitCount = 0;

  const state = () => ({
    value,
    term: currentTerm,
    ratio,
    step: stepVal,
    results: { ...results },
    fitCount,
  });

  function sync() {
    const span = maxVal - minVal;
    ratio = span > 0 ? +clamp((value - minVal) / span, 0, 1).toFixed(4) : 0;

    root?.style?.setProperty?.('--calc-ratio', String(ratio));
    range?.style?.setProperty?.('--calc-ratio', String(ratio));
    if (range) range.value = String(value);

    presetBtns.forEach((btn, i) => {
      const pv = presetValOf(btn, i);
      const active = pv !== null && pv === value;
      btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      if (btn?.dataset) btn.dataset.active = active ? 'true' : 'false';
    });

    termBtns.forEach((btn) => {
      const tv = termValOf(btn);
      const active = tv !== null && currentTerm !== null && String(tv) === String(currentTerm);
      btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      if (btn?.dataset) btn.dataset.active = active ? 'true' : 'false';
    });

    const computed = typeof compute === 'function'
      ? (compute({ value, term: currentTerm, ratio }) || {})
      : { value, term: currentTerm };
    results = { ...computed };

    const budgetRaw = results.maxBudget !== undefined ? Number(results.maxBudget) : value;
    const budget = Number.isFinite(budgetRaw) ? budgetRaw : value;

    fitCount = 0;
    for (const card of cardEls) {
      const cardMaxRaw = card?.dataset?.calcMax ?? card?.getAttribute?.('data-calc-max');
      const cardMax = Number(cardMaxRaw);
      const fit = Number.isFinite(cardMax) ? cardMax <= budget : true;
      if (fit) fitCount += 1;
      if (card?.dataset) card.dataset.fit = fit ? 'true' : 'false';
      if (filterHidden && card) card.hidden = !fit;
    }

    for (const el of outEls) {
      const key = el?.dataset?.calcOut ?? el?.getAttribute?.('data-calc-out');
      if (!key) continue;
      if (Object.prototype.hasOwnProperty.call(results, key) && results[key] !== undefined) {
        el.textContent = String(results[key]);
      } else if (key === 'fitCount') {
        el.textContent = String(fitCount);
      }
    }
  }

  function setValue(next) {
    const n = Number(next);
    if (!Number.isFinite(n)) return state();
    const clamped = clamp(n, minVal, maxVal);
    const changed = clamped !== value;
    value = clamped;
    sync();
    const s = state();
    if (changed) onChange?.(s);
    return s;
  }

  function setTerm(nextTerm) {
    if (nextTerm === undefined) return state();
    const changed = String(nextTerm) !== String(currentTerm) || (nextTerm === null) !== (currentTerm === null);
    currentTerm = nextTerm;
    sync();
    const s = state();
    if (changed) onChange?.(s);
    return s;
  }

  const presetHandlers = presetBtns.map((btn, i) => {
    const fn = () => {
      const pv = presetValOf(btn, i);
      if (pv !== null) setValue(pv);
    };
    btn?.addEventListener?.('click', fn);
    return [btn, fn];
  });

  const termHandlers = termBtns.map((btn) => {
    const fn = () => {
      const tv = termValOf(btn);
      if (tv !== null) setTerm(tv);
    };
    btn?.addEventListener?.('click', fn);
    return [btn, fn];
  });

  const onRangeInput = (e) => {
    const raw = e?.target?.value ?? range?.value;
    if (raw === undefined || raw === null || raw === '') return;
    setValue(raw);
  };
  range?.addEventListener?.('input', onRangeInput);

  sync();

  return {
    setValue,
    setTerm,
    state,
    destroy() {
      presetHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      termHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      range?.removeEventListener?.('input', onRangeInput);
    },
  };
}

/**
 * Floating Conversion Dock collision guard.
 * Observes every element in `hideNear` (element, iterable, or CSS selector string) via IntersectionObserver
 * and automatically hides the dock (`data-dock-hidden="true"`, `aria-hidden="true"`, `inert = true`)
 * whenever any target enters the viewport so it never occludes footers or booking forms.
 */
export function stickyDock(dockEl, {
  hideNear = [],
  threshold = 0.05,
  Observer,
  doc,
  onVisibility,
} = {}) {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const ObsCtor = Observer ?? (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
  const targets = resolveTargets(hideNear, targetDoc);
  const intersecting = new Set();

  let hidden = false;
  let dead = false;
  let io = null;

  function writeDock() {
    if (dockEl?.dataset) dockEl.dataset.dockHidden = hidden ? 'true' : 'false';
    dockEl?.setAttribute?.('aria-hidden', hidden ? 'true' : 'false');
    if (dockEl && typeof dockEl === 'object') dockEl.inert = hidden;
  }

  function setHidden(next) {
    const val = Boolean(next);
    if (val === hidden) return !hidden;
    hidden = val;
    writeDock();
    onVisibility?.(!hidden, { visible: !hidden, hidden });
    return !hidden;
  }

  const onEntries = (entries) => {
    if (dead || !Array.isArray(entries) || !entries.length) return;
    for (const entry of entries) {
      if (!entry) continue;
      const target = entry.target ?? '__default__';
      const hit = typeof entry.isIntersecting === 'boolean'
        ? entry.isIntersecting
        : (Number(entry.intersectionRatio) || 0) >= threshold;
      if (hit) intersecting.add(target);
      else intersecting.delete(target);
    }
    setHidden(intersecting.size > 0);
  };

  if (targets.length && typeof ObsCtor === 'function') {
    try {
      io = new ObsCtor(onEntries, { threshold });
      for (const t of targets) io.observe?.(t);
    } catch {
      io = null;
    }
  }

  writeDock();

  return {
    visible: () => !hidden,
    setHidden,
    destroy() {
      if (dead) return;
      dead = true;
      intersecting.clear();
      io?.disconnect?.();
      io = null;
    },
  };
}

/**
 * Interactive Day/Shift + Time Slot Scheduler with waitlist handling.
 * Manages `[data-slot-day]` tabs filtering `[data-slot-panel]` panels, `[data-slot-time]` buttons
 * (`dataset.slotStatus === 'full'` triggers `onWaitlist` + `aria-pressed` toggle; available slots select
 * and sync `[data-slot-input]`, `[data-slot-summary]`, and `[data-slot-cta]` with `dataset.ctaTemplate`).
 */
export function slotPicker(root, { initialDay = 0, onSelect, onWaitlist } = {}) {
  const timeBtns = qAll(root, '[data-slot-time]');
  const timeSet = new Set(timeBtns);
  const dayTabs = qAll(root, '[data-slot-day]').filter(
    (el) => !timeSet.has(el)
      && el?.dataset?.slotTime === undefined
      && el?.getAttribute?.('data-slot-time') == null,
  );
  const panels = qAll(root, '[data-slot-panel]');
  const inputEl = qOne(root, '[data-slot-input]');
  const summaryEl = qOne(root, '[data-slot-summary]');
  const ctaEl = qOne(root, '[data-slot-cta]');

  const dayKeyOf = (tab, i) => {
    const raw = tab?.dataset?.slotDay ?? tab?.getAttribute?.('data-slot-day');
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') return String(raw).trim();
    const txt = tab?.textContent?.trim();
    return txt || String(i);
  };

  const timeOf = (btn) => {
    const raw = btn?.dataset?.slotTime ?? btn?.getAttribute?.('data-slot-time');
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') return String(raw).trim();
    return btn?.textContent?.trim() || '';
  };

  const statusOf = (btn) => {
    const raw = btn?.dataset?.slotStatus ?? btn?.getAttribute?.('data-slot-status');
    return raw ? String(raw).trim() : 'open';
  };

  const resolveDayIndex = (indexOrKey) => {
    if (!dayTabs.length) return 0;
    if (typeof indexOrKey === 'string') {
      const idx = dayTabs.findIndex((t, i) => dayKeyOf(t, i) === indexOrKey);
      if (idx >= 0) return idx;
    }
    const n = Number(indexOrKey);
    if (!Number.isFinite(n)) return 0;
    return clamp(Math.round(n), 0, dayTabs.length - 1);
  };

  let activeDay = resolveDayIndex(initialDay);
  let selected = null;
  const waitlisted = new Set();

  for (const btn of timeBtns) {
    if (statusOf(btn) === 'full') {
      const pressed = btn?.getAttribute?.('aria-pressed') === 'true' || btn?.dataset?.waitlisted === 'true';
      if (pressed) waitlisted.add(btn);
      btn?.setAttribute?.('aria-pressed', pressed ? 'true' : 'false');
    } else {
      btn?.setAttribute?.('aria-pressed', 'false');
      if (btn?.dataset) btn.dataset.selected = 'false';
    }
  }

  const activeDayKey = () => (dayTabs.length ? dayKeyOf(dayTabs[activeDay], activeDay) : null);

  const state = () => ({
    dayIndex: activeDay,
    day: activeDayKey(),
    slot: selected ? selected.time : null,
    value: selected ? selected.value : '',
    selected: selected ? { ...selected } : null,
    waitlisted: [...waitlisted].map((b) => timeOf(b)),
  });

  function syncDays() {
    const key = activeDayKey();
    dayTabs.forEach((tab, i) => {
      const sel = i === activeDay;
      tab?.setAttribute?.('aria-selected', sel ? 'true' : 'false');
      if (tab && 'tabIndex' in tab) tab.tabIndex = sel ? 0 : -1;
      if (tab?.dataset) tab.dataset.active = sel ? 'true' : 'false';
    });
    panels.forEach((panel, i) => {
      if (!panel) return;
      const pKey = panel?.dataset?.slotPanel ?? panel?.getAttribute?.('data-slot-panel');
      const match = key && pKey ? pKey === key : i === activeDay;
      panel.hidden = !match;
    });
    if (!panels.length && dayTabs.length && key) {
      for (const btn of timeBtns) {
        const bDay = btn?.dataset?.slotDay ?? btn?.getAttribute?.('data-slot-day');
        if (bDay) btn.hidden = bDay !== key;
      }
    }
  }

  function selectDay(indexOrKey, focusEl = false) {
    if (!dayTabs.length) return state();
    activeDay = resolveDayIndex(indexOrKey);
    syncDays();
    if (focusEl) dayTabs[activeDay]?.focus?.();
    return state();
  }

  function handleWaitlist(btn) {
    const joined = !waitlisted.has(btn);
    if (joined) waitlisted.add(btn);
    else waitlisted.delete(btn);
    btn?.setAttribute?.('aria-pressed', joined ? 'true' : 'false');
    if (btn?.dataset) btn.dataset.waitlisted = joined ? 'true' : 'false';
    const day = btn?.dataset?.slotDay || activeDayKey();
    const time = timeOf(btn);
    onWaitlist?.({ day, time, el: btn, waitlisted: joined });
    return state();
  }

  function syncSelectionUi(day, time, value) {
    if (inputEl) inputEl.value = value;
    if (summaryEl) {
      const tmpl = summaryEl.dataset?.summaryTemplate ?? summaryEl.getAttribute?.('data-summary-template');
      summaryEl.textContent = tmpl
        ? tmpl.replaceAll('{slot}', value).replaceAll('{day}', day ?? '').replaceAll('{time}', time)
        : value;
    }
    if (ctaEl) {
      const tmpl = ctaEl.dataset?.ctaTemplate ?? ctaEl.getAttribute?.('data-cta-template');
      if (tmpl) {
        ctaEl.textContent = tmpl
          .replaceAll('{slot}', value)
          .replaceAll('{day}', day ?? '')
          .replaceAll('{time}', time);
      }
    }
  }

  function resolveSlotButton(target) {
    if (!target && target !== 0) return null;
    if (typeof target === 'object') return target;
    if (typeof target === 'number') return timeBtns[target] || null;
    const key = String(target).trim();
    const curDay = activeDayKey();
    const activePanel = panels[activeDay] || null;
    const inActiveDay = timeBtns.find((b) => {
      if (timeOf(b) !== key) return false;
      if (b?.dataset?.slotDay && curDay) return b.dataset.slotDay === curDay;
      if (activePanel?.contains) return activePanel.contains(b);
      return false;
    });
    return inActiveDay || timeBtns.find((b) => timeOf(b) === key) || null;
  }

  function selectSlot(target) {
    const btn = resolveSlotButton(target);
    if (btn && statusOf(btn) === 'full') {
      return handleWaitlist(btn);
    }
    const day = btn?.dataset?.slotDay || activeDayKey();
    const time = btn ? timeOf(btn) : (typeof target === 'string' ? target.trim() : '');
    if (!btn && !time) return state();

    for (const b of timeBtns) {
      if (statusOf(b) === 'full') continue;
      const isSel = b === btn;
      b?.setAttribute?.('aria-pressed', isSel ? 'true' : 'false');
      if (b?.dataset) b.dataset.selected = isSel ? 'true' : 'false';
    }

    const slotValue = btn?.dataset?.slotValue || (day ? `${day} · ${time}` : time);
    selected = { day, dayIndex: activeDay, time, value: slotValue, el: btn || null };
    syncSelectionUi(day, time, slotValue);
    onSelect?.({ ...selected });
    return state();
  }

  const dayHandlers = dayTabs.map((tab, i) => {
    const onClick = () => selectDay(i, false);
    tab?.addEventListener?.('click', onClick);
    return [tab, onClick];
  });

  const timeHandlers = timeBtns.map((btn) => {
    const onClick = () => selectSlot(btn);
    btn?.addEventListener?.('click', onClick);
    return [btn, onClick];
  });

  let lastKeyEv = null;
  let lastKeyEl = null;
  const makeDayKey = (el) => (e) => {
    if (el === root && e?.target && e.target !== root) return;
    if (e && e === lastKeyEv && el !== lastKeyEl) return;
    if (!dayTabs.length) return;
    lastKeyEv = e;
    lastKeyEl = el;
    if (e?.key === 'ArrowRight') {
      e.preventDefault?.();
      selectDay((activeDay + 1) % dayTabs.length, true);
    } else if (e?.key === 'ArrowLeft') {
      e.preventDefault?.();
      selectDay((activeDay - 1 + dayTabs.length) % dayTabs.length, true);
    } else if (e?.key === 'Home') {
      e.preventDefault?.();
      selectDay(0, true);
    } else if (e?.key === 'End') {
      e.preventDefault?.();
      selectDay(dayTabs.length - 1, true);
    }
  };

  const keyTargets = [...new Set([root, ...dayTabs].filter(Boolean))];
  const keyCleanups = keyTargets.map((el) => {
    const fn = makeDayKey(el);
    el.addEventListener?.('keydown', fn);
    return () => el.removeEventListener?.('keydown', fn);
  });

  syncDays();

  return {
    selectDay,
    selectSlot,
    state,
    destroy() {
      dayHandlers.forEach(([tab, fn]) => tab?.removeEventListener?.('click', fn));
      timeHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      while (keyCleanups.length) keyCleanups.pop()();
    },
  };
}

/**
 * Progressive Scroll Header Contrast Guard.
 * Sets `headerEl.dataset.scrolled = 'true' | 'false'` via an IntersectionObserver on `sentinel`
 * (or a passive `scroll` listener on `win || window` comparing `scrollY >= offset`), and updates
 * `headerEl.dataset.headerTheme` when `themeSections` with `dataset.headerTheme` enter the viewport top.
 */
export function scrollHeader(headerEl, {
  offset = 24,
  sentinel = null,
  themeSections = [],
  win,
  doc,
  Observer,
  onChange,
} = {}) {
  const targetWin = win ?? (typeof window !== 'undefined' ? window : null);
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const ObsCtor = Observer ?? (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
  const offsetPx = Number.isFinite(Number(offset)) ? Math.max(0, Number(offset)) : 24;
  const sections = resolveTargets(themeSections, targetDoc);

  const initialTheme = headerEl?.dataset?.headerTheme ?? headerEl?.getAttribute?.('data-header-theme') ?? '';
  const manageTheme = sections.length > 0 || Boolean(initialTheme);

  const readScrollY = () => {
    if (!targetWin) return 0;
    if (typeof targetWin.scrollY === 'number') return targetWin.scrollY;
    if (typeof targetWin.pageYOffset === 'number') return targetWin.pageYOffset;
    return 0;
  };

  const themeOf = (el) => el?.dataset?.headerTheme ?? el?.getAttribute?.('data-header-theme') ?? '';

  function probeY() {
    const hr = headerEl?.getBoundingClientRect?.();
    if (!hr) return 1;
    const top = Number(hr.top) || 0;
    const h = Number(hr.height) || 0;
    return h > 0 ? Math.max(0, top + h / 2) : Math.max(0, top + 1);
  }

  function themeFromRects() {
    if (!sections.length) return null;
    let sawRect = false;
    let matched = null;
    const y = probeY();
    for (const sec of sections) {
      const r = sec?.getBoundingClientRect?.();
      if (!r) continue;
      sawRect = true;
      const top = Number(r.top);
      const bottom = r.bottom != null ? Number(r.bottom) : top + (Number(r.height) || 0);
      if (Number.isFinite(top) && Number.isFinite(bottom) && top <= y && bottom > y) {
        matched = themeOf(sec);
      }
    }
    if (!sawRect) return null;
    return matched !== null ? matched : initialTheme;
  }

  let scrolled = false;
  let theme = initialTheme;
  let dead = false;
  let sentinelObs = null;
  let themeObs = null;
  let listeningScroll = false;
  const activeSections = new Set();

  const state = () => ({ scrolled, theme, offset: offsetPx });

  function write() {
    if (headerEl?.dataset) {
      headerEl.dataset.scrolled = scrolled ? 'true' : 'false';
      if (manageTheme) headerEl.dataset.headerTheme = theme;
    }
  }

  function apply(nextScrolled, nextTheme, emit = true) {
    const sVal = Boolean(nextScrolled);
    const tVal = nextTheme !== undefined ? String(nextTheme) : theme;
    const changed = sVal !== scrolled || tVal !== theme;
    scrolled = sVal;
    theme = tVal;
    write();
    const cur = state();
    if (emit && changed) onChange?.(cur);
    return cur;
  }

  const onSentinelEntries = (entries) => {
    if (dead || !Array.isArray(entries) || !entries.length) return;
    const last = entries[entries.length - 1];
    const inView = typeof last?.isIntersecting === 'boolean'
      ? last.isIntersecting
      : (Number(last?.intersectionRatio) || 0) > 0;
    apply(!inView, theme, true);
  };

  const onThemeEntries = (entries) => {
    if (dead || !Array.isArray(entries) || !entries.length) return;
    for (const entry of entries) {
      if (!entry?.target) continue;
      const hit = typeof entry.isIntersecting === 'boolean'
        ? entry.isIntersecting
        : (Number(entry.intersectionRatio) || 0) > 0;
      if (hit) {
        activeSections.delete(entry.target);
        activeSections.add(entry.target);
      } else {
        activeSections.delete(entry.target);
      }
    }
    let nextTheme = initialTheme;
    if (activeSections.size > 0) {
      const rectTheme = themeFromRects();
      if (rectTheme !== null) {
        nextTheme = rectTheme;
      } else {
        const list = [...activeSections];
        nextTheme = themeOf(list[list.length - 1]) || initialTheme;
      }
    }
    apply(scrolled, nextTheme, true);
  };

  function update() {
    if (dead) return state();
    const nextScrolled = sentinelObs ? scrolled : readScrollY() >= offsetPx;
    const rectTheme = themeFromRects();
    const nextTheme = rectTheme !== null ? rectTheme : theme;
    return apply(nextScrolled, nextTheme, true);
  }

  const onScroll = () => update();

  const sentinelEl = typeof sentinel === 'string' ? qOne(targetDoc, sentinel) : sentinel;

  if (sentinelEl && typeof ObsCtor === 'function') {
    try {
      sentinelObs = new ObsCtor(onSentinelEntries, { threshold: 0 });
      sentinelObs.observe?.(sentinelEl);
    } catch {
      sentinelObs = null;
    }
  }

  if (sections.length && typeof ObsCtor === 'function') {
    try {
      themeObs = new ObsCtor(onThemeEntries, { rootMargin: '0px 0px -85% 0px', threshold: 0 });
      for (const sec of sections) themeObs.observe?.(sec);
    } catch {
      themeObs = null;
    }
  }

  if ((!sentinelObs || (sections.length && !themeObs)) && targetWin?.addEventListener) {
    targetWin.addEventListener('scroll', onScroll, { passive: true });
    listeningScroll = true;
  }

  // Initial sync without firing onChange
  const initScrolled = sentinelObs ? false : readScrollY() >= offsetPx;
  const initRectTheme = themeFromRects();
  apply(initScrolled, initRectTheme !== null ? initRectTheme : initialTheme, false);

  return {
    update,
    state,
    destroy() {
      if (dead) return;
      dead = true;
      activeSections.clear();
      sentinelObs?.disconnect?.();
      sentinelObs = null;
      themeObs?.disconnect?.();
      themeObs = null;
      if (listeningScroll) {
        targetWin?.removeEventListener?.('scroll', onScroll);
        listeningScroll = false;
      }
    },
  };
}
