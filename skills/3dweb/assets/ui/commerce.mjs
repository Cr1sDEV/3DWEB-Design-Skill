// Local-store pickup/consultation list with variant-aware grouping, undo, persistence & plain-text export.
import { clamp } from './shared.mjs';

export function localBag({ key = '', storage, initial = [], onChange } = {}) {
  const store = storage ?? (key && typeof globalThis !== 'undefined' ? (() => {
    try { return globalThis.localStorage || null; } catch { return null; }
  })() : null);

  const normalize = (row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    variant: row.variant ? String(row.variant) : '',
    priceCents: Math.max(0, Math.round(Number(row.priceCents) || 0)),
    qty: clamp(Math.round(Number(row.qty) || 1), 1, 99),
  });

  let rows = Array.isArray(initial) ? initial.filter((r) => r && r.id != null).map(normalize) : [];
  if (key && store?.getItem) {
    try {
      const saved = JSON.parse(store.getItem(key) || 'null');
      if (Array.isArray(saved)) rows = saved.filter((r) => r && r.id != null).map(normalize);
    } catch { /* ignore invalid stored payload */ }
  }
  let lastRemoved = null;

  const persist = () => {
    if (!key || !store?.setItem) return;
    try { store.setItem(key, JSON.stringify(rows)); } catch { /* ignore quota errors */ }
  };
  const count = () => rows.reduce((sum, r) => sum + r.qty, 0);
  const totalCents = () => rows.reduce((sum, r) => sum + r.priceCents * r.qty, 0);
  const items = () => rows.map((r) => ({ ...r }));
  const snapshot = () => ({
    items: items(),
    count: count(),
    totalCents: totalCents(),
    canUndo: lastRemoved !== null,
  });
  const notify = () => {
    persist();
    const s = snapshot();
    onChange?.(s);
    return s;
  };

  function resolveKey(idOrItem, variant) {
    if (idOrItem && typeof idOrItem === 'object') {
      return {
        id: String(idOrItem.id ?? ''),
        variant: idOrItem.variant != null ? String(idOrItem.variant) : '',
        hasVariant: true,
      };
    }
    return {
      id: String(idOrItem ?? ''),
      variant: variant != null ? String(variant) : '',
      hasVariant: variant !== undefined,
    };
  }

  function findIndex(idOrItem, variant) {
    const { id, variant: v, hasVariant } = resolveKey(idOrItem, variant);
    if (hasVariant) {
      return rows.findIndex((r) => r.id === id && r.variant === v);
    }
    const baseIdx = rows.findIndex((r) => r.id === id && r.variant === '');
    if (baseIdx >= 0) return baseIdx;
    return rows.findIndex((r) => r.id === id);
  }

  function add(item, qty = 1) {
    if (!item || item.id == null) return snapshot();
    const id = String(item.id);
    const variant = item.variant ? String(item.variant) : '';
    const delta = clamp(Math.round(Number(qty) || 1), 1, 99);
    const existing = rows.find((r) => r.id === id && r.variant === variant);
    if (existing) existing.qty = clamp(existing.qty + delta, 1, 99);
    else rows.push(normalize({ ...item, id, variant, qty: delta }));
    return notify();
  }

  function remove(idOrItem, variant) {
    const idx = findIndex(idOrItem, variant);
    if (idx < 0) return snapshot();
    const [removed] = rows.splice(idx, 1);
    lastRemoved = { item: removed, index: idx };
    return notify();
  }

  function setQty(idOrItem, qty, variant) {
    const n = Math.round(Number(qty) || 0);
    if (n <= 0) return remove(idOrItem, variant);
    const idx = findIndex(idOrItem, variant);
    if (idx < 0) return snapshot();
    rows[idx].qty = clamp(n, 1, 99);
    return notify();
  }

  function undo() {
    if (!lastRemoved) return false;
    const { item, index } = lastRemoved;
    lastRemoved = null;
    const safeIdx = clamp(index, 0, rows.length);
    rows.splice(safeIdx, 0, item);
    notify();
    return true;
  }

  function clear() {
    rows = [];
    lastRemoved = null;
    return notify();
  }

  function defaultFormatPrice(cents) {
    const amount = Number(cents) || 0;
    return amount % 100 === 0 ? `$${amount / 100}` : `$${(amount / 100).toFixed(2)}`;
  }

  function toText({ title = 'Mi lista', note = '', formatPrice } = {}) {
    const fmt = formatPrice || defaultFormatPrice;
    const lines = [title];
    if (!rows.length) {
      lines.push('(Lista vacía)');
    } else {
      for (const r of rows) {
        const tag = r.variant ? ` (${r.variant})` : '';
        lines.push(`- ${r.qty}× ${r.name}${tag} — ${fmt(r.priceCents * r.qty)}`);
      }
      lines.push(`Total referencial: ${fmt(totalCents())}`);
    }
    if (note) lines.push(note);
    return lines.join('\n');
  }

  return { add, setQty, remove, undo, clear, count, totalCents, items, snapshot, toText };
}
