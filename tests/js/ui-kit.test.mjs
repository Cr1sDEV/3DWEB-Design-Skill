import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as barrel from '../../skills/3dweb/assets/ui-kit.mjs';
import { circularCarousel } from '../../skills/3dweb/assets/ui/galleries.mjs';
import { tearTicket } from '../../skills/3dweb/assets/ui/inputs.mjs';
import { autoTabs, staggeredDrawer } from '../../skills/3dweb/assets/ui/navigation.mjs';
import { localBag } from '../../skills/3dweb/assets/ui/commerce.mjs';

function mkEl(extra = {}) {
  const attrs = {};
  const vars = {};
  const listeners = new Map();
  return {
    dataset: {},
    attrs,
    vars,
    hidden: false,
    inert: false,
    tabIndex: 0,
    focused: false,
    style: { transform: '', opacity: '1', setProperty: (k, v) => { vars[k] = v; } },
    setAttribute: (k, v) => { attrs[k] = v; },
    addEventListener(t, fn) {
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
    emit(t, ev = {}) {
      for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, preventDefault() {}, ...ev });
    },
    listenerCount(t) { return listeners.get(t)?.size || 0; },
    focus() { this.focused = true; },
    ...extra,
  };
}

describe('ui-kit modular architecture & bug fixes', () => {
  it('ui-kit.mjs barrel re-exports all 28 primitives', () => {
    const expected = [
      'circularCarousel', 'codeSlots', 'rubberSegment', 'spotlightGrid', 'scrollStack',
      'foldSend', 'tearTicket', 'signalOrb', 'targetReticle', 'localBag', 'viewFilter',
      'optionWheel', 'edgeGlow', 'autoTabs', 'accordionGallery', 'peekRating',
      'bellToggle', 'staggeredDrawer', 'tiltedCard', 'magnetPull', 'dialogLightDismiss',
      'inViewPause', 'beforeAfter', 'billingSwitch', 'roiCalculator', 'stickyDock',
      'slotPicker', 'scrollHeader',
    ];
    assert.equal(Object.keys(barrel).length, expected.length);
    for (const name of expected) {
      assert.equal(typeof barrel[name], 'function', `missing export ${name}`);
    }
  });

  it('autoTabs stops rAF loop when paused, hidden, or in reduced motion, and resumes cleanly', () => {
    const rafs = new Map();
    let seq = 0;
    const raf = (cb) => { const id = ++seq; rafs.set(id, cb); return id; };
    const caf = (id) => { rafs.delete(id); };
    const doc = mkEl({ hidden: false, visibilityState: 'visible' });
    const motion = mkEl({ matches: false });
    const tabs = [mkEl(), mkEl(), mkEl()];
    const panels = [mkEl(), mkEl(), mkEl()];
    const root = mkEl();

    const ctrl = autoTabs(root, { tabs, panels, duration: 1000, raf, caf, doc, motion });
    assert.equal(rafs.size, 1);

    // Pause cancels rAF -> zero idle CPU
    ctrl.pause(true);
    assert.equal(rafs.size, 0);

    // Resume reschedules
    ctrl.pause(false);
    assert.equal(rafs.size, 1);

    // Hidden tab stops loop
    doc.hidden = true;
    doc.visibilityState = 'hidden';
    doc.emit('visibilitychange');
    assert.equal(rafs.size, 0);

    // Visible tab resumes loop
    doc.hidden = false;
    doc.visibilityState = 'visible';
    doc.emit('visibilitychange');
    assert.equal(rafs.size, 1);

    // Reduced motion stops loop
    motion.matches = true;
    motion.emit('change');
    assert.equal(rafs.size, 0);

    ctrl.destroy();
    assert.equal(doc.listenerCount('visibilitychange'), 0);
    assert.equal(motion.listenerCount('change'), 0);
  });

  it('localBag groups by (id, variant) and preserves decimal cents in toText()', () => {
    const bag = localBag();
    bag.add({ id: 'taza', name: 'Taza Gres', variant: 'Arena', priceCents: 1250 }, 1);
    bag.add({ id: 'taza', name: 'Taza Gres', variant: 'Basalto', priceCents: 1490 }, 2);
    bag.add({ id: 'taza', name: 'Taza Gres', variant: 'Arena', priceCents: 1250 }, 1);

    assert.equal(bag.items().length, 2);
    assert.equal(bag.count(), 4);
    assert.equal(bag.totalCents(), 2 * 1250 + 2 * 1490);

    const text = bag.toText({ title: 'Pedido' });
    assert.ok(text.includes('$25'), `integer price expected in: ${text}`);
    assert.ok(text.includes('$29.80'), `decimal price expected in: ${text}`);
    assert.ok(text.includes('$54.80'), `decimal total expected in: ${text}`);

    // Remove only the Basalto variant
    bag.remove('taza', 'Basalto');
    assert.equal(bag.items().length, 1);
    assert.equal(bag.items()[0].variant, 'Arena');
  });

  it('circularCarousel supports interactive pointer drag and yields vertical touch scroll', () => {
    const items = [mkEl(), mkEl(), mkEl(), mkEl()];
    const root = mkEl({ querySelectorAll: () => items });
    const changes = [];
    const car = circularCarousel(root, { count: 4, dragFactor: 1, onChange: (s) => changes.push(s.index) });

    // Horizontal mouse drag rotates and snaps on release
    root.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 100 });
    root.emit('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 110, clientY: 100 });
    root.emit('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 110, clientY: 100 });
    assert.equal(car.state().index, 1);
    assert.deepEqual(changes, [1]);

    // Vertical touch swipe yields to page scroll (does not rotate)
    const before = car.state().angle;
    root.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, pointerType: 'touch', clientX: 150, clientY: 100 });
    root.emit('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 152, clientY: 160 });
    root.emit('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 152, clientY: 160 });
    assert.equal(car.state().angle, before);

    car.destroy();
    assert.equal(root.listenerCount('pointerdown'), 0);
  });

  it('tearTicket supports pointer drag pull, snap-back on abort without click tear, and drag-to-tear', () => {
    const stub = mkEl();
    const root = mkEl({ querySelector: () => stub });
    let tears = 0;
    const ticket = tearTicket(root, { threshold: 0.7, pullDistance: 100, onTear: () => tears++ });

    // Partial pull aborted -> snaps back to 0 and ignores trailing synthetic click
    stub.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    stub.emit('pointermove', { pointerId: 1, clientX: 50, clientY: 10 });
    assert.equal(ticket.state().torn, false);
    assert.ok(ticket.state().ratio > 0.3);
    stub.emit('pointerup', { pointerId: 1, clientX: 50, clientY: 10 });
    assert.equal(ticket.state().ratio, 0);
    stub.emit('click');
    assert.equal(ticket.state().torn, false);

    // Full drag past threshold -> tears
    stub.emit('pointerdown', { isPrimary: true, button: 0, pointerId: 2, clientX: 10, clientY: 10 });
    stub.emit('pointermove', { pointerId: 2, clientX: 90, clientY: 10 });
    stub.emit('pointerup', { pointerId: 2, clientX: 90, clientY: 10 });
    assert.equal(ticket.state().torn, true);
    assert.equal(tears, 1);

    ticket.destroy();
    assert.equal(stub.listenerCount('pointerdown'), 0);
  });

  it('staggeredDrawer keeps panel visible during closing transition while setting inert, then hides on transitionend', () => {
    const trig = mkEl();
    const pan = mkEl();
    const cls = mkEl();
    const doc = mkEl();
    const root = mkEl({ contains: () => true });
    const motion = { matches: false };

    const drawer = staggeredDrawer(root, { trigger: trig, panel: pan, closeBtn: cls, doc, motion, closeMs: 400 });
    assert.equal(pan.hidden, true);
    assert.equal(pan.inert, true);

    drawer.open();
    assert.equal(pan.hidden, false);
    assert.equal(pan.inert, false);

    // Closing keeps pan.hidden === false for exit animation while marking inert & aria-hidden
    doc.emit('keydown', { key: 'Escape' });
    assert.equal(drawer.state().open, false);
    assert.equal(pan.inert, true);
    assert.equal(pan.attrs['aria-hidden'], 'true');
    assert.equal(pan.hidden, false);

    // Finishing CSS transition hides the panel
    pan.emit('transitionend', { target: pan });
    assert.equal(pan.hidden, true);

    // Under reduced motion, close hides immediately
    motion.matches = true;
    drawer.open();
    drawer.close();
    assert.equal(pan.hidden, true);
    drawer.destroy();
  });

  it('motion.css keeps [data-accordion-label] visible without JS', async () => {
    const css = await readFile(new URL('../../skills/3dweb/assets/motion.css', import.meta.url), 'utf8');
    assert.match(css, /\[data-accordion-label\]\s*\{[^}]*opacity:\s*1/);
    assert.match(css, /\[data-accordion-panel\]\[data-active="false"\]\s*\[data-accordion-label\]\s*\{[^}]*opacity:\s*0/);
  });
});
