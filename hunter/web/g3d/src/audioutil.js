export function ls(k, v) { try { if (v === undefined) return localStorage.getItem('hunt.' + k); localStorage.setItem('hunt.' + k, v); } catch { return null; } }
export const dist = d => d < 180 ? 1 : Math.pow(1 - (d - 180) / 1120, 1.4);
export const pick = (a, i) => a[Math.abs(i) % a.length];
