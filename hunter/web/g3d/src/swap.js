// The simulation always plays "MAP01": another level is put in its place. b = ten lengths, then the ten map lumps.
export function swapMap(wad, b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n0 = wad.length, out = new Uint8Array(n0 + b.length - 40); out.set(wad); out.set(b.subarray(40), n0); const o = new DataView(out.buffer), n = o.getInt32(4, true), d = o.getInt32(8, true); let i = 0, p = n0;
  for (; i < n; i++) if (String.fromCharCode(...out.subarray(d + 16 * i + 8, d + 16 * i + 13)) === 'MAP01') break;
  for (let k = 0; k < 10; k++) { const s = v.getInt32(4 * k, true); o.setInt32(d + 16 * (i + 1 + k), p, true); o.setInt32(d + 16 * (i + 1 + k) + 4, s, true); p += s; } return out; }
