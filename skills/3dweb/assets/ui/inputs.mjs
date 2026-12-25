// Accessible inputs & micro-interactions: codeSlots, rubberSegment, optionWheel, peekRating, foldSend, tearTicket, bellToggle.
import { isReduced, clamp } from './shared.mjs';

export function codeSlots(root, {
  length = 6,
  pattern = /^\d$/,
  onChange,
  onComplete,
} = {}) {
  const total = Math.max(1, Math.floor(length));
  const slots = root?.querySelectorAll ? [...root.querySelectorAll('[data-code-slot]')] : [];
  const input = root?.querySelector ? root.querySelector('[data-code-input]') : null;
  const live = root?.querySelector ? root.querySelector('[data-code-live]') : null;
  let digits = Array(total).fill('');
  let status = 'idle';
  let caret = 0;

  const value = () => digits.join('');
  const state = () => ({
    value: value(),
    digits: [...digits],
    caret,
    status,
    complete: digits.every(Boolean),
    length: total,
  });

  function sync(message) {
    const filled = digits.filter(Boolean).length;
    if (root?.dataset) {
      root.dataset.codeStatus = status;
      root.dataset.codeFilled = String(filled);
    }
    slots.forEach((el, i) => {
      el.textContent = digits[i] || '';
      if (el?.dataset) {
        el.dataset.filled = digits[i] ? 'true' : 'false';
        el.dataset.active = status !== 'success' && i === Math.min(caret, total - 1) ? 'true' : 'false';
      }
    });
    if (input) input.value = value();
    if (live && typeof message === 'string') live.textContent = message;
  }

  function emit(maybeComplete = false) {
    const s = state();
    onChange?.(s);
    if (maybeComplete && s.complete) onComplete?.(s.value, s);
    return s;
  }

  function type(char) {
    if (status === 'success') return state();
    const ch = String(char ?? '');
    if (!pattern.test(ch)) return state();
    if (status === 'error') status = 'idle';
    const emptyIdx = digits.indexOf('');
    const idx = emptyIdx >= 0 ? emptyIdx : Math.min(caret, total - 1);
    digits[idx] = ch;
    caret = Math.min(total - 1, idx + 1);
    sync();
    return emit(true);
  }

  function paste(text) {
    if (status === 'success') return state();
    const clean = [...String(text ?? '')].filter((ch) => pattern.test(ch)).slice(0, total);
    if (!clean.length) return state();
    if (status === 'error') status = 'idle';
    digits = Array.from({ length: total }, (_, i) => clean[i] || '');
    caret = Math.min(total - 1, clean.length);
    sync();
    return emit(true);
  }

  function backspace() {
    if (status === 'success') return state();
    if (status === 'error') status = 'idle';
    let idx = -1;
    for (let i = total - 1; i >= 0; i--) {
      if (digits[i]) { idx = i; break; }
    }
    if (idx < 0) return state();
    digits[idx] = '';
    caret = idx;
    sync();
    return emit(false);
  }

  function setStatus(next, message = '') {
    if (!['idle', 'error', 'success'].includes(next)) return state();
    status = next;
    sync(message);
    return state();
  }

  function reset(message = '') {
    digits = Array(total).fill('');
    caret = 0;
    status = 'idle';
    sync(message);
    return state();
  }

  const onInput = (e) => {
    const raw = e?.target?.value ?? '';
    const clean = [...String(raw)].filter((ch) => pattern.test(ch)).slice(0, total);
    digits = Array.from({ length: total }, (_, i) => clean[i] || '');
    caret = Math.min(total - 1, clean.length);
    if (status === 'error') status = 'idle';
    sync();
    emit(true);
  };
  const onPaste = (e) => {
    const text = e?.clipboardData?.getData?.('text');
    if (typeof text === 'string') {
      e.preventDefault?.();
      paste(text);
    }
  };
  const onKey = (e) => {
    if (e.key === 'Backspace' && !input) { e.preventDefault?.(); backspace(); }
  };

  input?.addEventListener?.('input', onInput);
  input?.addEventListener?.('paste', onPaste);
  root?.addEventListener?.('keydown', onKey);
  sync();

  return {
    type,
    paste,
    backspace,
    setStatus,
    reset,
    value,
    state,
    destroy() {
      input?.removeEventListener?.('input', onInput);
      input?.removeEventListener?.('paste', onPaste);
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

export function rubberSegment(root, { items, initial = 0, onChange } = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="radio"], [data-segment]')]
      : [];
  const total = list.length;
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;
  let lastDir = 0;
  let lastSpan = 0;

  const state = () => ({ index: active, total, dir: lastDir, span: lastSpan });

  function apply() {
    if (root?.style?.setProperty) {
      root.style.setProperty('--seg-index', String(active));
      root.style.setProperty('--seg-count', String(Math.max(1, total)));
      root.style.setProperty('--seg-dir', String(lastDir));
      root.style.setProperty('--seg-span', String(lastSpan));
    }
    list.forEach((btn, i) => {
      const selected = i === active;
      btn?.setAttribute?.('aria-checked', selected ? 'true' : 'false');
      if (btn && 'tabIndex' in btn) btn.tabIndex = selected ? 0 : -1;
      if (btn?.dataset) btn.dataset.active = selected ? 'true' : 'false';
    });
  }

  function select(idx, focusEl = false) {
    if (!total) return state();
    const next = clamp(Math.round(Number(idx) || 0), 0, total - 1);
    lastDir = Math.sign(next - active);
    lastSpan = Math.abs(next - active);
    active = next;
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const clickHandlers = list.map((btn, i) => {
    const fn = () => select(i, false);
    btn?.addEventListener?.('click', fn);
    return [btn, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault?.();
      select((active + 1) % total, true);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault?.();
      select((active - 1 + total) % total, true);
    } else if (e.key === 'Home') {
      e.preventDefault?.();
      select(0, true);
    } else if (e.key === 'End') {
      e.preventDefault?.();
      select(total - 1, true);
    }
  };
  root?.addEventListener?.('keydown', onKey);
  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    state,
    destroy() {
      clickHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

export function foldSend(btn, action, {
  resetMs = 1700,
  labels = {},
  onState,
} = {}) {
  const text = {
    idle: 'Enviar',
    pending: 'Enviando…',
    success: 'Enviado',
    error: 'Reintentar',
    ...labels,
  };
  const labelEl = btn?.querySelector ? btn.querySelector('[data-send-label]') : null;
  let current = 'idle';
  let timer = null;
  let destroyed = false;

  function set(next) {
    current = next;
    if (btn?.dataset) btn.dataset.sendState = next;
    btn?.setAttribute?.('aria-busy', next === 'pending' ? 'true' : 'false');
    if (btn && 'disabled' in btn) btn.disabled = next === 'pending';
    if (labelEl) labelEl.textContent = text[next];
    onState?.(next);
    return next;
  }

  async function submit() {
    if (destroyed || current === 'pending') return current;
    if (timer) { clearTimeout(timer); timer = null; }
    set('pending');
    try {
      await action?.();
      if (destroyed) return current;
      set('success');
      if (resetMs > 0) {
        timer = setTimeout(() => {
          timer = null;
          if (!destroyed && current === 'success') set('idle');
        }, resetMs);
      }
    } catch {
      if (destroyed) return current;
      set('error');
    }
    return current;
  }

  function reset() {
    if (timer) { clearTimeout(timer); timer = null; }
    return set('idle');
  }

  const onClick = (e) => { e?.preventDefault?.(); void submit(); };
  btn?.addEventListener?.('click', onClick);
  set('idle');

  return {
    submit,
    reset,
    state: () => current,
    destroy() {
      destroyed = true;
      if (timer) { clearTimeout(timer); timer = null; }
      btn?.removeEventListener?.('click', onClick);
    },
  };
}

export function tearTicket(root, { threshold = 0.72, pullDistance = 140, onTear } = {}) {
  const stub = root?.querySelector ? root.querySelector('[data-ticket-stub]') : null;
  const distSpan = Math.max(24, Number(pullDistance) || 140);
  let current = 'intact';
  let ratio = 0;
  let dragId = null;
  let startX = 0;
  let startY = 0;
  let dragged = false;
  let suppressClick = false;
  let captured = false;

  const state = () => ({ state: current, ratio, torn: current === 'torn' });

  function sync() {
    if (root?.dataset) root.dataset.ticketState = current;
    root?.style?.setProperty?.('--tear-ratio', ratio.toFixed(3));
    stub?.setAttribute?.('aria-pressed', current === 'torn' ? 'true' : 'false');
  }

  function tear() {
    if (current === 'torn') return state();
    current = 'torn';
    ratio = 1;
    sync();
    const s = state();
    onTear?.(s);
    return s;
  }

  function pull(nextRatio) {
    if (current === 'torn') return state();
    ratio = clamp(Number(nextRatio) || 0, 0, 1);
    if (ratio >= threshold) return tear();
    sync();
    return state();
  }

  function reset() {
    current = 'intact';
    ratio = 0;
    dragId = null;
    dragged = false;
    suppressClick = false;
    sync();
    return state();
  }

  const onPointerDown = (e) => {
    if (current === 'torn' || e?.isPrimary === false || (e?.button !== undefined && e.button !== 0)) return;
    dragId = e?.pointerId ?? 0;
    startX = Number(e?.clientX) || 0;
    startY = Number(e?.clientY) || 0;
    dragged = false;
    suppressClick = false;
    try {
      if (typeof stub?.setPointerCapture === 'function') {
        stub.setPointerCapture(dragId);
        captured = true;
      }
    } catch {
      captured = false;
    }
  };
  const onPointerMove = (e) => {
    if (dragId === null || (e?.pointerId ?? 0) !== dragId || current === 'torn') return;
    const dx = (Number(e?.clientX) || 0) - startX;
    const dy = (Number(e?.clientY) || 0) - startY;
    const travel = Math.max(dx, dy, 0);
    if (travel > 6) dragged = true;
    if (dragged) pull(travel / distSpan);
  };
  const onPointerEnd = (e) => {
    if (dragId === null) return;
    if (e?.pointerId !== undefined && e.pointerId !== dragId) return;
    const id = dragId;
    const wasDragged = dragged;
    dragId = null;
    dragged = false;
    if (captured) {
      captured = false;
      try { stub?.releasePointerCapture?.(id); } catch { /* ignore */ }
    }
    if (wasDragged && current === 'intact') {
      suppressClick = true;
      ratio = 0;
      sync();
    }
  };

  const onClick = () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    tear();
  };
  const onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault?.(); tear(); }
  };
  const passiveOpts = { passive: true };
  stub?.addEventListener?.('pointerdown', onPointerDown, passiveOpts);
  stub?.addEventListener?.('pointermove', onPointerMove, passiveOpts);
  stub?.addEventListener?.('pointerup', onPointerEnd, passiveOpts);
  stub?.addEventListener?.('pointercancel', onPointerEnd, passiveOpts);
  stub?.addEventListener?.('lostpointercapture', onPointerEnd, passiveOpts);
  stub?.addEventListener?.('click', onClick);
  stub?.addEventListener?.('keydown', onKey);
  sync();

  return {
    pull,
    tear,
    reset,
    state,
    destroy() {
      stub?.removeEventListener?.('pointerdown', onPointerDown);
      stub?.removeEventListener?.('pointermove', onPointerMove);
      stub?.removeEventListener?.('pointerup', onPointerEnd);
      stub?.removeEventListener?.('pointercancel', onPointerEnd);
      stub?.removeEventListener?.('lostpointercapture', onPointerEnd);
      stub?.removeEventListener?.('click', onClick);
      stub?.removeEventListener?.('keydown', onKey);
    },
  };
}

// Curved vertical dial picker (role="listbox") with arrow-key support and reduced-motion flattening.
export function optionWheel(root, {
  items,
  initial = 0,
  loop = false,
  curve = 48,
  tilt = 14,
  side = 'left',
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="option"], [data-wheel-option]')]
      : [];
  const total = list.length;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const dir = side === 'right' ? -1 : 1;
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;

  function layout(sel = active) {
    return list.map((_, i) => {
      const offset = i - sel;
      const dist = Math.abs(offset);
      const x = reduced() ? 0 : +(dir * Math.min(curve, offset * offset * (curve / 4))).toFixed(1);
      const rotate = reduced() ? 0 : +(clamp(offset * tilt, -42, 42) * dir).toFixed(1);
      const opacity = +(Math.max(0.24, 1 - dist * 0.24)).toFixed(3);
      return { index: i, offset, x, rotate, opacity, selected: i === sel };
    });
  }

  function apply() {
    const rows = layout(active);
    list.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      el?.setAttribute?.('aria-selected', r.selected ? 'true' : 'false');
      if (el && 'tabIndex' in el) el.tabIndex = r.selected ? 0 : -1;
      if (el?.dataset) el.dataset.selected = r.selected ? 'true' : 'false';
      if (el?.style) {
        el.style.transform = reduced() ? '' : `translateX(${r.x}px) rotate(${r.rotate}deg)`;
        el.style.opacity = String(r.opacity);
      }
    });
    return rows;
  }

  const state = () => ({ index: active, total, reduced: reduced() });

  function select(idx, focusEl = false) {
    if (!total) return state();
    const raw = Math.round(Number(idx) || 0);
    active = loop ? ((raw % total) + total) % total : clamp(raw, 0, total - 1);
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const clickHandlers = list.map((el, i) => {
    const fn = () => select(i, false);
    el?.addEventListener?.('click', fn);
    return [el, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowDown') { e.preventDefault?.(); select(active + 1, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault?.(); select(active - 1, true); }
    else if (e.key === 'Home') { e.preventDefault?.(); select(0, true); }
    else if (e.key === 'End') { e.preventDefault?.(); select(total - 1, true); }
  };
  root?.addEventListener?.('keydown', onKey);
  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    layout,
    state,
    destroy() {
      clickHandlers.forEach(([el, fn]) => el?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

// Accessible star rating (role="radiogroup") with stepped hover wave, Enter commit fix & Backspace clear.
export function peekRating(root, {
  items,
  count = 5,
  initial = 0,
  labels = ['Malo', 'Regular', 'Bien', 'Genial', 'Excelente'],
  allowClear = true,
  readOnly = false,
  lift = 8,
  magnify = 1.15,
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="radio"], [data-peek-star]')]
      : [];
  const total = list.length || Math.max(1, Math.floor(count));
  const tipEl = root?.querySelector ? root.querySelector('[data-rating-tip]') : null;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let value = clamp(Math.round(Number(initial) || 0), 0, total);
  let hovered = 0;

  function wave(target = hovered) {
    const out = [];
    for (let i = 1; i <= total; i++) {
      const lit = target > 0 ? i <= target : i <= value;
      const lifting = target > 0 && i <= target && !reduced();
      const y = lifting ? +(-(lift * (0.34 + 0.66 * (i / target)))).toFixed(2) : 0;
      const scale = lifting && i === target ? magnify : 1;
      out.push({ index: i - 1, star: i, lit, y, scale });
    }
    return out;
  }

  function apply() {
    const rows = wave(hovered);
    if (readOnly) {
      root?.setAttribute?.('role', 'img');
      root?.setAttribute?.('aria-label', `${value} de ${total}`);
    } else {
      root?.setAttribute?.('role', 'radiogroup');
    }
    list.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      if (!readOnly) {
        const checked = value === r.star;
        el?.setAttribute?.('aria-checked', checked ? 'true' : 'false');
        el?.setAttribute?.('aria-label', `${r.star} de ${total}${labels[i] ? `, ${labels[i]}` : ''}`);
        if (el && 'tabIndex' in el) el.tabIndex = (checked || (value === 0 && i === 0)) ? 0 : -1;
      }
      if (el?.dataset) el.dataset.lit = r.lit ? 'true' : 'false';
      if (el?.style?.setProperty) {
        el.style.setProperty('--pr-y', `${r.y}px`);
        el.style.setProperty('--pr-scale', String(r.scale));
      }
    });
    if (tipEl) {
      tipEl.textContent = hovered > 0 ? (labels[hovered - 1] || String(hovered)) : '';
      if (tipEl.dataset) tipEl.dataset.show = hovered > 0 ? 'true' : 'false';
    }
    return rows;
  }

  const state = () => ({ value, hovered, total, readOnly, reduced: reduced() });

  function commit(nextVal, focusEl = false) {
    if (readOnly) return state();
    const raw = Math.round(Number(nextVal) || 0);
    if (allowClear && raw === value && raw > 0) value = 0;
    else value = clamp(raw, 0, total);
    apply();
    if (focusEl && value > 0) list[value - 1]?.focus?.();
    else if (focusEl && value === 0) list[0]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  function preview(hoverVal) {
    hovered = readOnly ? 0 : clamp(Math.round(Number(hoverVal) || 0), 0, total);
    return apply();
  }

  const cleanups = [];
  if (!readOnly) {
    list.forEach((el, i) => {
      const onClick = () => commit(i + 1, false);
      const onEnter = (e) => { if (e?.pointerType !== 'touch') preview(i + 1); };
      const onItemKey = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault?.();
          commit(i + 1, false);
        }
      };
      el?.addEventListener?.('click', onClick);
      el?.addEventListener?.('pointerenter', onEnter);
      el?.addEventListener?.('keydown', onItemKey);
      cleanups.push(() => {
        el?.removeEventListener?.('click', onClick);
        el?.removeEventListener?.('pointerenter', onEnter);
        el?.removeEventListener?.('keydown', onItemKey);
      });
    });
    const onLeave = () => preview(0);
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault?.();
        commit(value < total ? value + 1 : total, true);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault?.();
        commit(value > (allowClear ? 0 : 1) ? value - 1 : (allowClear ? 0 : 1), true);
      } else if (e.key === 'Home') {
        e.preventDefault?.();
        commit(1, true);
      } else if (e.key === 'End') {
        e.preventDefault?.();
        commit(total, true);
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && allowClear) {
        e.preventDefault?.();
        commit(0, true);
      }
    };
    root?.addEventListener?.('pointerleave', onLeave);
    root?.addEventListener?.('keydown', onKey);
    cleanups.push(() => {
      root?.removeEventListener?.('pointerleave', onLeave);
      root?.removeEventListener?.('keydown', onKey);
    });
  }

  apply();
  return {
    commit,
    preview,
    clear: () => commit(0, false),
    wave,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
    },
  };
}

// Accessible notification bell pill toggle exposing badge count in aria-label and honoring reduced motion.
export function bellToggle(btn, {
  pressed = false,
  count = 0,
  offLabel = 'Avisarme',
  onLabel = 'Te avisaremos',
  ringMs = 820,
  motion,
  onChange,
} = {}) {
  const labelEl = btn?.querySelector ? btn.querySelector('[data-bell-label]') : null;
  const badgeEl = btn?.querySelector ? btn.querySelector('[data-bell-badge]') : null;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let active = Boolean(pressed);
  let badgeCount = Math.max(0, Math.floor(Number(count) || 0));
  let ringing = false;
  let timer = null;

  function sync() {
    const baseText = active ? onLabel : offLabel;
    const aria = badgeCount > 0
      ? `${baseText} · ${badgeCount} ${badgeCount === 1 ? 'aviso' : 'avisos'}`
      : baseText;
    btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
    btn?.setAttribute?.('aria-label', aria);
    if (btn?.dataset) {
      btn.dataset.pressed = active ? 'true' : 'false';
      btn.dataset.ringing = ringing ? 'true' : 'false';
    }
    if (labelEl) labelEl.textContent = baseText;
    if (badgeEl) {
      badgeEl.textContent = String(badgeCount);
      badgeEl.hidden = badgeCount === 0;
    }
  }

  const state = () => ({ pressed: active, count: badgeCount, ringing, reduced: reduced() });

  function setPressed(next, { silent = false } = {}) {
    active = Boolean(next);
    if (timer) { clearTimeout(timer); timer = null; }
    if (active && !silent && !reduced() && ringMs > 0) {
      ringing = true;
      timer = setTimeout(() => {
        timer = null;
        ringing = false;
        sync();
      }, ringMs);
    } else {
      ringing = false;
    }
    sync();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setCount(n) {
    badgeCount = Math.max(0, Math.floor(Number(n) || 0));
    sync();
    return state();
  }

  const onClick = () => setPressed(!active);
  btn?.addEventListener?.('click', onClick);
  sync();

  return {
    toggle: () => setPressed(!active),
    setPressed,
    setCount,
    state,
    destroy() {
      if (timer) { clearTimeout(timer); timer = null; }
      btn?.removeEventListener?.('click', onClick);
    },
  };
}
