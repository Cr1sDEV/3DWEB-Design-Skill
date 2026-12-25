// Shared environment & math helpers for modular 3DWEB UI primitives.
export const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isFinePointer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
