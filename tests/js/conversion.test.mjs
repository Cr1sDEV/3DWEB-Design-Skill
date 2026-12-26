import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  beforeAfter,
  billingSwitch,
  roiCalculator,
  stickyDock,
  slotPicker,
  scrollHeader,
} from '../../skills/3dweb/assets/ui/conversion.mjs';

function mkEl(extra = {}) {
  const attrs = { ...(extra.attrs || {}) };
  const vars = {};
  const listeners = new Map();
  const captured = new Set();
  const el = {
    dataset: { ...(extra.dataset || {}) },
    attrs,
    vars,
    hidden: false,
    inert: false,
    tabIndex: 0,
    focused: false,
    value: '',
    textContent: '',
    captured,
    style: { setProperty: (k, v) => { vars[k] = v; } },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    addEventListener(t, fn, opts) {
      if (!listeners.has(t)) listeners.set(t, new Map());
      listeners.get(t).set(fn, opts);
    },
    removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
    emit(t, ev = {}) {
      let prevented = false;
      const event = {
        type: t,
        target: el,
        currentTarget: el,
        preventDefault() { prevented = true; },
        ...ev,
      };
      for (const fn of [...(listeners.get(t)?.keys() || [])]) fn(event);
      return { event, prevented };
    },
    listenerCount(t) {
      if (t !== undefined) return listeners.get(t)?.size || 0;
      let total = 0;
      for (const map of listeners.values()) total += map.size;
      return total;
    },
    listenerOpts(t) { return [...(listeners.get(t)?.values() || [])]; },
    setPointerCapture(id) { captured.add(id); },
    releasePointerCapture(id) { captured.delete(id); },
    focus() { this.focused = true; },
    ...extra,
  };
  if (extra.dataset) el.dataset = { ...extra.dataset };
  if (extra.attrs) el.attrs = attrs;
  return el;
}

function makeObserverHarness() {
  const instances = [];
  class FakeObserver {
    constructor(cb, opts) {
      this.cb = cb;
      this.opts = opts;
      this.observed = [];
      this.disconnected = false;
      instances.push(this);
    }
    observe(target) { this.observed.push(target); }
    disconnect() { this.disconnected = true; }
    trigger(entries) { this.cb(entries, this); }
  }
  return { FakeObserver, instances };
}

describe('conversion.mjs primitives & motion.css parity', () => {
  it('beforeAfter handles pointer drag, vertical touch yield, keyboard, tabs, edge cases, and destroy()', () => {
    // Null safety
    const empty = beforeAfter(null);
    assert.equal(empty.state().pos, 50);
    assert.equal(empty.set(70).pos, 70);
    empty.destroy();

    const range = mkEl({ value: '50' });
    const handle = mkEl();
    const tabA = mkEl({ dataset: { baTab: 'facial' } });
    const tabB = mkEl({ dataset: { baTab: 'capilar' } });
    const panelA = mkEl({ dataset: { baPanel: 'facial' } });
    const panelB = mkEl({ dataset: { baPanel: 'capilar' } });
    const root = mkEl({
      getBoundingClientRect: () => ({ left: 100, width: 200 }),
      querySelector: (sel) => ({ '[data-ba-range]': range, '[data-ba-handle]': handle }[sel] || null),
      querySelectorAll: (sel) => ({
        '[data-ba-tab]': [tabA, tabB],
        '[data-ba-panel]': [panelA, panelB],
      }[sel] || []),
    });

    const changes = [];
    const ba = beforeAfter(root, { initial: 40, step: 5, onChange: (s) => changes.push(s) });

    assert.equal(ba.state().pos, 40);
    assert.equal(root.vars['--ba-pos'], '40%');
    assert.equal(root.dataset.baPos, '40');
    assert.equal(handle.attrs['aria-valuemin'], '0');
    assert.equal(handle.attrs['aria-valuemax'], '100');
    assert.equal(handle.attrs['aria-valuenow'], '40');
    assert.equal(range.value, '40');
    assert.equal(tabA.attrs['aria-selected'], 'true');
    assert.equal(tabA.tabIndex, 0);
    assert.equal(tabB.tabIndex, -1);
    assert.equal(panelA.hidden, false);
    assert.equal(panelB.hidden, true);

    // Native range input syncs state
    range.value = '65';
    range.emit('input', { target: range });
    assert.equal(ba.state().pos, 65);
    assert.equal(root.vars['--ba-pos'], '65%');

    // Mouse pointer drag captures and updates pos; bubbling same event to root deduplicates
    const downEv = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 150, clientY: 50, target: handle };
    handle.emit('pointerdown', downEv);
    root.emit('pointerdown', downEv);
    assert.equal(ba.state().pos, 25);
    assert.ok(handle.captured.has(1));

    handle.emit('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 250, clientY: 50 });
    assert.equal(ba.state().pos, 75);
    // pointerleave while captured does not abort drag
    handle.emit('pointerleave', { pointerId: 1 });
    handle.emit('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 280, clientY: 50 });
    assert.equal(ba.state().pos, 90);
    handle.emit('pointerup', { pointerId: 1 });
    assert.equal(handle.captured.size, 0);

    // Right-click or non-primary pointer ignored
    root.emit('pointerdown', { isPrimary: true, button: 2, pointerId: 9, pointerType: 'mouse', clientX: 100, clientY: 50 });
    assert.equal(ba.state().pos, 90);

    // Vertical touch swipe yields to page scroll (pan-y safe)
    root.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 });
    root.emit('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 202, clientY: 150 });
    root.emit('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 120, clientY: 150 });
    root.emit('pointerup', { pointerId: 2 });
    assert.equal(ba.state().pos, 90);

    // Horizontal touch swipe locks into drag and moves slider
    root.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 3, pointerType: 'touch', clientX: 200, clientY: 100 });
    root.emit('pointermove', { pointerId: 3, pointerType: 'touch', clientX: 160, clientY: 102 });
    root.emit('pointerup', { pointerId: 3 });
    assert.equal(ba.state().pos, 30);

    // Keyboard navigation on handle (regular, Shift 2x, Home, End) + skips range & tabs
    handle.emit('keydown', { key: 'ArrowRight', target: handle });
    assert.equal(ba.state().pos, 35);
    handle.emit('keydown', { key: 'ArrowLeft', shiftKey: true, target: handle });
    assert.equal(ba.state().pos, 25);
    handle.emit('keydown', { key: 'Home', target: handle });
    assert.equal(ba.state().pos, 0);
    handle.emit('keydown', { key: 'End', target: handle });
    assert.equal(ba.state().pos, 100);
    root.emit('keydown', { key: 'ArrowLeft', target: range });
    assert.equal(ba.state().pos, 100);
    root.emit('keydown', { key: 'ArrowLeft', target: tabA });
    assert.equal(ba.state().pos, 100);

    // Tab switching by keyboard & API
    tabA.emit('keydown', { key: 'ArrowRight', target: tabA });
    assert.equal(ba.state().tab, 'capilar');
    assert.equal(tabB.focused, true);
    assert.equal(panelA.hidden, true);
    assert.equal(panelB.hidden, false);
    assert.equal(ba.selectTab('facial').tab, 'facial');
    assert.equal(ba.selectTab('missing-key').tab, 'facial');

    // Clamp & NaN guards
    assert.equal(ba.set(-50).pos, 0);
    assert.equal(ba.set(999).pos, 100);
    assert.equal(ba.set('not-a-number').pos, 100);
    assert.ok(changes.length >= 6);

    ba.destroy();
    assert.equal(root.listenerCount(), 0);
    assert.equal(handle.listenerCount(), 0);
    assert.equal(range.listenerCount(), 0);
    assert.equal(tabA.listenerCount(), 0);
    assert.equal(tabB.listenerCount(), 0);
  });

  it('billingSwitch toggles periods, updates prices/badges/live region, guards root keydown, and cleans up', () => {
    const empty = billingSwitch(null);
    assert.equal(empty.state().period, 'monthly');
    empty.destroy();

    const optMonthly = mkEl({ dataset: { billingOption: 'monthly' }, textContent: 'Mensual' });
    const optAnnual = mkEl({ dataset: { billingOption: 'annual' }, textContent: 'Anual' });
    const optQuarter = mkEl({ dataset: { billingOption: 'quarterly' }, textContent: 'Trimestral' });
    const priceA = mkEl({ dataset: { priceMonthly: '49 €', priceAnnual: '39 €', priceQuarterly: '44 €' } });
    const priceB = mkEl({ dataset: { priceMonthly: '99 €', priceAnnual: '79 €', priceQuarterly: '89 €' } });
    const badge = mkEl({ dataset: { saveAnnual: 'Ahorra 20%', saveQuarterly: 'Ahorra 10%' } });
    const live = mkEl({ dataset: { liveMonthly: 'Precios mensuales', liveAnnual: 'Precios anuales', liveTemplate: 'Plan {period}' } });
    const unrelatedCta = mkEl({ textContent: 'Elegir plan' });

    const root = mkEl({
      querySelector: (sel) => ({ '[data-billing-live]': live }[sel] || null),
      querySelectorAll: (sel) => ({
        '[data-billing-option]': [optMonthly, optAnnual, optQuarter],
        '[data-billing-save]': [badge],
        '[data-price-monthly], [data-price-annual], [data-price-quarterly]': [priceA, priceB],
      }[sel] || []),
    });

    const events = [];
    const sw = billingSwitch(root, { initial: 'monthly', onChange: (s) => events.push(s.period) });
    assert.equal(root.dataset.billing, 'monthly');
    assert.equal(priceA.textContent, '49 €');
    assert.equal(badge.hidden, true);
    assert.equal(live.textContent, 'Precios mensuales');
    assert.equal(optMonthly.attrs['aria-pressed'], 'true');
    assert.equal(optMonthly.tabIndex, 0);
    assert.equal(optAnnual.tabIndex, -1);

    // Click option -> annual
    optAnnual.emit('click');
    assert.equal(sw.state().period, 'annual');
    assert.equal(sw.state().discounted, true);
    assert.equal(priceA.textContent, '39 €');
    assert.equal(priceB.textContent, '79 €');
    assert.equal(badge.hidden, false);
    assert.equal(badge.textContent, 'Ahorra 20%');
    assert.equal(live.textContent, 'Precios anuales');

    // Keyboard navigation on option -> quarterly -> wraps to monthly
    optAnnual.emit('keydown', { key: 'ArrowRight', target: optAnnual });
    assert.equal(sw.state().period, 'quarterly');
    assert.equal(optQuarter.focused, true);
    assert.equal(priceA.textContent, '44 €');
    assert.equal(badge.textContent, 'Ahorra 10%');
    assert.equal(live.textContent, 'Plan quarterly');

    optQuarter.emit('keydown', { key: 'Home', target: optQuarter });
    assert.equal(sw.state().period, 'monthly');
    optMonthly.emit('keydown', { key: 'End', target: optMonthly });
    assert.equal(sw.state().period, 'quarterly');

    // Regression: keydown bubbling from unrelated descendant inside root must NOT hijack period or focus
    optMonthly.focused = false;
    optAnnual.focused = false;
    const beforeHijack = sw.state().period;
    const { prevented } = root.emit('keydown', { key: 'ArrowDown', target: unrelatedCta });
    assert.equal(sw.state().period, beforeHijack);
    assert.equal(prevented, false);
    assert.equal(optMonthly.focused, false);

    // Unknown period ignored; unchanged period does not re-emit
    const countBefore = events.length;
    sw.set('nonexistent');
    sw.set('quarterly');
    assert.equal(events.length, countBefore);

    sw.destroy();
    assert.equal(root.listenerCount(), 0);
    assert.equal(optMonthly.listenerCount(), 0);
    assert.equal(optAnnual.listenerCount(), 0);
    assert.equal(optQuarter.listenerCount(), 0);

    // Single toggle mode ([data-billing-toggle])
    const toggleBtn = mkEl({ dataset: { billingOff: 'monthly', billingOn: 'quarterly' } });
    const gymPrice = mkEl({ dataset: { priceMonthly: '65 €', priceQuarterly: '55 €' } });
    const gymBadge = mkEl();
    const toggleRoot = mkEl({
      querySelector: (sel) => ({ '[data-billing-toggle]': toggleBtn }[sel] || null),
      querySelectorAll: (sel) => ({
        '[data-billing-save]': [gymBadge],
        '[data-price-monthly], [data-price-annual], [data-price-quarterly]': [gymPrice],
      }[sel] || []),
    });
    const tsw = billingSwitch(toggleRoot);
    assert.equal(toggleBtn.attrs['aria-pressed'], 'false');
    assert.equal(gymPrice.textContent, '65 €');
    assert.equal(gymBadge.hidden, true);
    toggleBtn.emit('click');
    assert.equal(tsw.state().period, 'quarterly');
    assert.equal(toggleBtn.attrs['aria-pressed'], 'true');
    assert.equal(gymPrice.textContent, '55 €');
    assert.equal(gymBadge.hidden, false);
    tsw.destroy();
    assert.equal(toggleBtn.listenerCount(), 0);
  });

  it('roiCalculator syncs presets, range slider, term pills, outputs, reverse-budget filtering, and destroy()', () => {
    const empty = roiCalculator(null);
    assert.equal(empty.state().value, 3000);
    empty.destroy();

    const p1 = mkEl({ dataset: { calcPreset: '250' } });
    const p2 = mkEl({ dataset: { calcPreset: '400' } });
    const p3 = mkEl({ dataset: { calcPreset: '600' } });
    const range = mkEl({ value: '400' });
    const t48 = mkEl({ dataset: { calcTerm: '48' } });
    const t72 = mkEl({ dataset: { calcTerm: '72', active: 'true' } });
    const outBudget = mkEl({ dataset: { calcOut: 'budgetLabel' } });
    const outFit = mkEl({ dataset: { calcOut: 'fitCount' } });
    const cardA = mkEl({ dataset: { calcMax: '18000' } });
    const cardB = mkEl({ dataset: { calcMax: '28000' } });
    const cardC = mkEl({ dataset: { calcMax: '40000' } });

    const root = mkEl({
      querySelector: (sel) => (sel === '[data-calc-range]' ? range : null),
      querySelectorAll: (sel) => ({
        '[data-calc-preset]': [p1, p2, p3],
        '[data-calc-term]': [t48, t72],
        '[data-calc-out]': [outBudget, outFit],
        '[data-calc-max]': [cardA, cardB, cardC],
      }[sel] || []),
    });

    const updates = [];
    const calc = roiCalculator(root, {
      min: 100,
      max: 900,
      step: 50,
      initial: 400,
      filterHidden: true,
      compute: ({ value, term }) => ({
        maxBudget: value * term,
        budgetLabel: `${value * term} €`,
      }),
      onChange: (s) => updates.push(s),
    });

    // Initial sync: 400 * 72 = 28800 -> fits cardA (18000) & cardB (28000), hides cardC (40000)
    assert.equal(calc.state().term, 72);
    assert.equal(calc.state().ratio, 0.375);
    assert.equal(root.vars['--calc-ratio'], '0.375');
    assert.equal(range.vars['--calc-ratio'], '0.375');
    assert.equal(p2.attrs['aria-pressed'], 'true');
    assert.equal(p1.attrs['aria-pressed'], 'false');
    assert.equal(t72.attrs['aria-pressed'], 'true');
    assert.equal(outBudget.textContent, '28800 €');
    assert.equal(outFit.textContent, '2');
    assert.equal(cardA.dataset.fit, 'true');
    assert.equal(cardA.hidden, false);
    assert.equal(cardB.dataset.fit, 'true');
    assert.equal(cardC.dataset.fit, 'false');
    assert.equal(cardC.hidden, true);

    // Click preset 600 -> 600 * 72 = 43200 -> fits all 3 cards
    p3.emit('click');
    assert.equal(calc.state().value, 600);
    assert.equal(calc.state().fitCount, 3);
    assert.equal(outFit.textContent, '3');
    assert.equal(cardC.hidden, false);

    // Switch term to 48 -> 600 * 48 = 28800 -> 2 cards fit
    t48.emit('click');
    assert.equal(calc.state().term, 48);
    assert.equal(calc.state().fitCount, 2);
    assert.equal(t48.attrs['aria-pressed'], 'true');
    assert.equal(t72.attrs['aria-pressed'], 'false');

    // Drag range slider to 300 -> 300 * 48 = 14400 -> 0 cards fit
    range.value = '300';
    range.emit('input', { target: range });
    assert.equal(calc.state().value, 300);
    assert.equal(calc.state().fitCount, 0);
    assert.equal(p1.attrs['aria-pressed'], 'false');
    assert.equal(p2.attrs['aria-pressed'], 'false');
    assert.equal(p3.attrs['aria-pressed'], 'false');

    // Clamping & NaN guard
    assert.equal(calc.setValue(5000).value, 900);
    assert.equal(calc.setValue(-10).value, 100);
    assert.equal(calc.setValue('bad').value, 100);
    assert.ok(updates.length >= 4);

    calc.destroy();
    assert.equal(p1.listenerCount(), 0);
    assert.equal(t48.listenerCount(), 0);
    assert.equal(range.listenerCount(), 0);
  });

  it('stickyDock tracks multi-target intersection, toggles inert/aria-hidden, and disconnects on destroy()', () => {
    const empty = stickyDock(null);
    assert.equal(empty.visible(), true);
    empty.destroy();

    const { FakeObserver, instances } = makeObserverHarness();
    const dock = mkEl();
    const footer = mkEl();
    const form = mkEl();
    const doc = {
      querySelectorAll: (sel) => (sel === '#booking' ? [form] : []),
    };

    const transitions = [];
    const ctl = stickyDock(dock, {
      hideNear: [footer, '#booking'],
      threshold: 0.1,
      Observer: FakeObserver,
      doc,
      onVisibility: (visible, info) => transitions.push({ visible, ...info }),
    });

    assert.equal(instances.length, 1);
    assert.deepEqual(instances[0].observed, [footer, form]);
    assert.equal(ctl.visible(), true);
    assert.equal(dock.dataset.dockHidden, 'false');
    assert.equal(dock.attrs['aria-hidden'], 'false');
    assert.equal(dock.inert, false);

    // Footer enters -> hides dock
    instances[0].trigger([{ target: footer, isIntersecting: true }]);
    assert.equal(ctl.visible(), false);
    assert.equal(dock.dataset.dockHidden, 'true');
    assert.equal(dock.attrs['aria-hidden'], 'true');
    assert.equal(dock.inert, true);
    assert.equal(transitions.length, 1);

    // Form also enters -> stays hidden, no duplicate transition
    instances[0].trigger([{ target: form, intersectionRatio: 0.2 }]);
    assert.equal(ctl.visible(), false);
    assert.equal(transitions.length, 1);

    // Footer leaves while form is still intersecting -> MUST stay hidden
    instances[0].trigger([{ target: footer, isIntersecting: false }]);
    assert.equal(ctl.visible(), false);
    assert.equal(dock.inert, true);

    // Form leaves -> dock becomes visible again
    instances[0].trigger([{ target: form, isIntersecting: false }]);
    assert.equal(ctl.visible(), true);
    assert.equal(dock.dataset.dockHidden, 'false');
    assert.equal(dock.inert, false);
    assert.equal(transitions.length, 2);

    // Destroy disconnects observer and ignores subsequent entries
    ctl.destroy();
    assert.equal(instances[0].disconnected, true);
    instances[0].trigger([{ target: footer, isIntersecting: true }]);
    assert.equal(ctl.visible(), true);
  });

  it('slotPicker handles days, open/full waitlist slots, CTA template sync, flat markup, and keyboard guards', () => {
    const empty = slotPicker(null);
    assert.equal(empty.state().slot, null);
    empty.destroy();

    const dayM = mkEl({ dataset: { slotDay: 'Mañana' }, textContent: 'Mañana' });
    const dayT = mkEl({ dataset: { slotDay: 'Tarde' }, textContent: 'Tarde' });
    const panelM = mkEl({ dataset: { slotPanel: 'Mañana' } });
    const panelT = mkEl({ dataset: { slotPanel: 'Tarde' } });
    const slot09 = mkEl({ dataset: { slotTime: '09:30' } });
    const slot11Full = mkEl({ dataset: { slotTime: '11:00', slotStatus: 'full' } });
    const slot16 = mkEl({ dataset: { slotTime: '16:00', slotDay: 'Tarde' } });
    const input = mkEl();
    const summary = mkEl({ dataset: { summaryTemplate: 'Cita: {day} a las {time}' } });
    const cta = mkEl({ dataset: { ctaTemplate: 'Reservar {slot} ({time})' }, textContent: 'Reservar' });
    const otherField = mkEl();

    panelM.contains = (node) => node === slot09 || node === slot11Full;
    panelT.contains = (node) => node === slot16;

    const root = mkEl({
      querySelector: (sel) => ({
        '[data-slot-input]': input,
        '[data-slot-summary]': summary,
        '[data-slot-cta]': cta,
      }[sel] || null),
      querySelectorAll: (sel) => ({
        '[data-slot-day]': [dayM, dayT, slot16], // Real DOM returns slot16 too because it has data-slot-day
        '[data-slot-panel]': [panelM, panelT],
        '[data-slot-time]': [slot09, slot11Full, slot16],
      }[sel] || []),
    });

    const selectedLog = [];
    const waitlistLog = [];
    const sp = slotPicker(root, {
      initialDay: 0,
      onSelect: (s) => selectedLog.push(s),
      onWaitlist: (w) => waitlistLog.push(w),
    });

    // Regression: slot16 (which has both data-slot-time and data-slot-day) must NOT be treated as a day tab
    assert.equal(slot16.attrs['aria-selected'], undefined);
    assert.equal(dayM.attrs['aria-selected'], 'true');
    assert.equal(dayT.attrs['aria-selected'], 'false');
    assert.equal(panelM.hidden, false);
    assert.equal(panelT.hidden, true);

    // Select open slot -> updates input, summary, CTA template
    slot09.emit('click');
    assert.equal(sp.state().slot, '09:30');
    assert.equal(sp.state().value, 'Mañana · 09:30');
    assert.equal(slot09.attrs['aria-pressed'], 'true');
    assert.equal(slot09.dataset.selected, 'true');
    assert.equal(input.value, 'Mañana · 09:30');
    assert.equal(summary.textContent, 'Cita: Mañana a las 09:30');
    assert.equal(cta.textContent, 'Reservar Mañana · 09:30 (09:30)');
    assert.equal(selectedLog.length, 1);

    // Full slot toggles waitlist without losing open slot selection
    slot11Full.emit('click');
    assert.equal(slot11Full.attrs['aria-pressed'], 'true');
    assert.equal(slot11Full.dataset.waitlisted, 'true');
    assert.deepEqual(sp.state().waitlisted, ['11:00']);
    assert.equal(waitlistLog.at(-1).waitlisted, true);
    assert.equal(sp.state().slot, '09:30');
    assert.equal(cta.textContent, 'Reservar Mañana · 09:30 (09:30)');

    // Clicking full slot again leaves waitlist
    slot11Full.emit('click');
    assert.equal(slot11Full.attrs['aria-pressed'], 'false');
    assert.deepEqual(sp.state().waitlisted, []);
    assert.equal(waitlistLog.at(-1).waitlisted, false);

    // Keyboard navigation on day tabs wraps only between real day tabs (Mañana <-> Tarde)
    dayM.emit('keydown', { key: 'ArrowRight', target: dayM });
    assert.equal(sp.state().day, 'Tarde');
    assert.equal(dayT.focused, true);
    assert.equal(panelM.hidden, true);
    assert.equal(panelT.hidden, false);

    dayT.emit('keydown', { key: 'ArrowRight', target: dayT });
    assert.equal(sp.state().day, 'Mañana');

    // Regression: keydown on unrelated form input inside root must NOT switch day tabs or steal focus
    dayT.focused = false;
    const { prevented } = root.emit('keydown', { key: 'ArrowRight', target: otherField });
    assert.equal(sp.state().day, 'Mañana');
    assert.equal(prevented, false);
    assert.equal(dayT.focused, false);

    // Select Afternoon slot via click -> clears previous open slot selection
    dayT.emit('click');
    slot16.emit('click');
    assert.equal(slot09.attrs['aria-pressed'], 'false');
    assert.equal(slot09.dataset.selected, 'false');
    assert.equal(slot16.attrs['aria-pressed'], 'true');
    assert.equal(input.value, 'Tarde · 16:00');

    sp.destroy();
    assert.equal(root.listenerCount(), 0);
    assert.equal(dayM.listenerCount(), 0);
    assert.equal(slot09.listenerCount(), 0);
    assert.equal(slot16.listenerCount(), 0);

    // Panel-less flat markup where time buttons carry data-slot-day
    const fDay1 = mkEl({ dataset: { slotDay: 'lun' } });
    const fDay2 = mkEl({ dataset: { slotDay: 'mar' } });
    const fSlot1 = mkEl({ dataset: { slotTime: '10:00', slotDay: 'lun' } });
    const fSlot2 = mkEl({ dataset: { slotTime: '12:00', slotDay: 'mar' } });
    const flatRoot = mkEl({
      querySelector: () => null,
      querySelectorAll: (sel) => ({
        '[data-slot-day]': [fDay1, fDay2, fSlot1, fSlot2],
        '[data-slot-panel]': [],
        '[data-slot-time]': [fSlot1, fSlot2],
      }[sel] || []),
    });
    const flatSp = slotPicker(flatRoot);
    assert.equal(fSlot1.hidden, false);
    assert.equal(fSlot2.hidden, true);
    fDay2.emit('click');
    assert.equal(fSlot1.hidden, true);
    assert.equal(fSlot2.hidden, false);
    fSlot2.emit('click');
    assert.equal(flatSp.state().day, 'mar');
    assert.equal(flatSp.state().slot, '12:00');
    flatSp.destroy();
  });

  it('scrollHeader handles scroll offset, sentinel (element & selector), theme flipping, and destroy()', () => {
    const empty = scrollHeader(null);
    assert.equal(empty.state().scrolled, false);
    empty.destroy();

    // 1. Scroll threshold + rect-based theme flipping (no Observer)
    const header = mkEl({
      dataset: { headerTheme: 'dark' },
      getBoundingClientRect: () => ({ top: 0, height: 64 }),
    });
    let secLightTop = 400;
    const secLight = mkEl({
      dataset: { headerTheme: 'light' },
      getBoundingClientRect: () => ({ top: secLightTop, bottom: secLightTop + 600 }),
    });
    const win = mkEl({ scrollY: 0 });
    const changes = [];
    const sh = scrollHeader(header, {
      offset: 24,
      themeSections: [secLight],
      win,
      Observer: null,
      onChange: (s) => changes.push(s),
    });

    assert.equal(header.dataset.scrolled, 'false');
    assert.equal(header.dataset.headerTheme, 'dark');
    assert.deepEqual(win.listenerOpts('scroll'), [{ passive: true }]);

    win.scrollY = 30;
    win.emit('scroll');
    assert.equal(header.dataset.scrolled, 'true');
    assert.equal(header.dataset.headerTheme, 'dark');

    // Light section moves under header center (y=32)
    secLightTop = 0;
    win.emit('scroll');
    assert.equal(header.dataset.headerTheme, 'light');

    // Scroll back to top -> unscrolled & restores initialTheme
    win.scrollY = 0;
    secLightTop = 400;
    win.emit('scroll');
    assert.equal(header.dataset.scrolled, 'false');
    assert.equal(header.dataset.headerTheme, 'dark');
    assert.equal(changes.length, 3);

    sh.destroy();
    assert.equal(win.listenerCount('scroll'), 0);

    // 2. Sentinel (selector string) + IntersectionObserver theme sections
    const { FakeObserver, instances } = makeObserverHarness();
    const header2 = mkEl({ dataset: { headerTheme: 'dark' } });
    const sentinelEl = mkEl();
    const lightBand = mkEl({ dataset: { headerTheme: 'light' } });
    const doc2 = {
      querySelector: (sel) => (sel === '[data-header-sentinel]' ? sentinelEl : null),
      querySelectorAll: (sel) => (sel === '[data-header-theme]' ? [lightBand] : []),
    };
    const win2 = mkEl({ scrollY: 0 });
    const sh2 = scrollHeader(header2, {
      sentinel: '[data-header-sentinel]',
      themeSections: '[data-header-theme]',
      win: win2,
      doc: doc2,
      Observer: FakeObserver,
    });

    assert.equal(instances.length, 2);
    assert.deepEqual(instances[0].observed, [sentinelEl]);
    assert.deepEqual(instances[1].observed, [lightBand]);
    assert.equal(win2.listenerCount('scroll'), 0);

    // Sentinel leaves viewport -> scrolled="true"
    instances[0].trigger([{ target: sentinelEl, isIntersecting: false }]);
    assert.equal(header2.dataset.scrolled, 'true');

    // Theme band enters -> theme flips to light
    instances[1].trigger([{ target: lightBand, isIntersecting: true }]);
    assert.equal(header2.dataset.headerTheme, 'light');

    // Theme band leaves -> restores initial theme
    instances[1].trigger([{ target: lightBand, isIntersecting: false }]);
    assert.equal(header2.dataset.headerTheme, 'dark');

    sh2.destroy();
    assert.equal(instances[0].disconnected, true);
    assert.equal(instances[1].disconnected, true);
    instances[0].trigger([{ target: sentinelEl, isIntersecting: true }]);
    assert.equal(header2.dataset.scrolled, 'true');
  });

  it('motion.css defines all conversion selectors, zero cursor:none, and reduced-motion overrides', async () => {
    const css = await readFile(new URL('../../skills/3dweb/assets/motion.css', import.meta.url), 'utf8');

    // Zero cursor: none invariant
    assert.doesNotMatch(css, /cursor\s*:\s*none/i);

    // New Wave 2 selectors & safety rules
    const requiredPatterns = [
      /\[data-scroll-header\]\[data-scrolled="true"\]/,
      /\[data-scroll-header\]\[data-header-theme="dark"\]/,
      /\[data-scroll-header\]\[data-header-theme="light"\]/,
      /\[data-depth-stage\][\s\S]*?isolation:\s*isolate/,
      /\[data-depth-mid\][\s\S]*?pointer-events:\s*none/,
      /\[data-before-after\][\s\S]*?touch-action:\s*pan-y/,
      /\[data-ba-after\][\s\S]*?clip-path:\s*inset\(/,
      /\[data-ba-handle\]/,
      /\[data-sticky-dock\][\s\S]*?env\(safe-area-inset-bottom\)/,
      /\[data-sticky-dock\]\[data-dock-hidden="true"\][\s\S]*?pointer-events:\s*none/,
      /details\[data-faq-item\]\s*>\s*summary/,
      /\[data-faq-icon\]/,
      /\[data-fanned-deck\]/,
      /\[data-fanned-card\]/,
      /\[data-compare-col="best"\]/,
      /\[data-marquee\]:is\(:hover,\s*:focus-within\)[\s\S]*?animation-play-state:\s*paused/,
    ];
    for (const pattern of requiredPatterns) {
      assert.match(css, pattern, `expected motion.css to match ${pattern}`);
    }

    // Reduced-motion block covers every new animated/transitioned primitive
    const rmStart = css.lastIndexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(rmStart >= 0, 'missing prefers-reduced-motion block');
    const rmBlock = css.slice(rmStart);
    for (const selector of [
      '[data-scroll-header]',
      '[data-sticky-dock]',
      '[data-sticky-dock][data-dock-hidden="true"]',
      '[data-faq-icon]',
      'details[data-faq-item][open] > :not(summary)',
      '[data-fanned-deck]',
      '[data-fanned-card]',
      '[data-marquee]',
    ]) {
      assert.ok(rmBlock.includes(selector), `reduced-motion block missing ${selector}`);
    }
  });
});
