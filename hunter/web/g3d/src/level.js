// Level geometry from the live 1993 map data. Static parts are built once; anything that can move, flicker or switch is rebuilt when it changes.
import * as THREE from 'three';
const F = 65536;
export function makeMaterials(tex, base) {
  const loader = new THREE.TextureLoader(), cache = new Map(), missing = new Set();
  let pending = 0, waiters = []; const done = () => { if (--pending <= 0) { for (const w of waiters) w(); waiters = []; } };
  const load = (f, srgb) => { pending++; const t = loader.load(base(f), done, undefined, done); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { missing, get pending() { return pending; }, ready(ms) { return pending > 0 ? Promise.race([new Promise(r => waiters.push(r)), new Promise(r => setTimeout(r, ms))]) : Promise.resolve(); }, keep(set) { for (const [k, m] of cache) { const q = k.startsWith('m:') ? 't:' + k.slice(2) : k; if (!set.has(q)) { for (const f of ['map', 'normalMap', 'emissiveMap']) if (m[f]) m[f].dispose(); m.dispose(); cache.delete(k); } } }, get(key) {
    let m = cache.get(key); if (m) return m;
    const masked = key.startsWith('m:'), k = (masked ? 't:' + key.slice(2) : key).replace(/^t:SKY\d/, 't:SKY1'), d = tex[k];
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .06 });
    if (d) { m.map = load(d.a, true); if (d.n) { m.normalMap = load(d.n); m.normalScale.set(.9, .9); } if (d.e) { m.emissiveMap = load(d.e, true); m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = .8; } m.userData = { w: d.w, h: d.h }; }
    else { missing.add(k); m.color.set('#6b6459'); m.userData = { w: 64, h: 64 }; }
    if (/^f:F?WATER/.test(k)) { m.roughness = .12; m.metalness = .35; }
    if (masked) { m.alphaTest = .5; m.side = THREE.DoubleSide; }
    cache.set(key, m); return m; } };
}
export function makeLevel(G, mats, flatName) {
  const group = new THREE.Group(), sky = n => n === G.skyflatnum, tn = n => G.textures[G.texturetranslation[n]].name;
  const lum = s => { const l = Math.max(0, Math.min(255, s.lightlevel)) / 255; return .2 + .95 * Math.pow(l, 1.3); };
  // convex floor polygons: clip a big square down the BSP tree, then by the subsector's own walls
  const clip = (p, x, y, dx, dy, right) => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], sa = (a[0] - x) * dy - (a[1] - y) * dx, sb = (b[0] - x) * dy - (b[1] - y) * dx, A = right ? sa : -sa, B = right ? sb : -sb; if (A >= -1e-6) o.push(a); if (A > 1e-6 && B < -1e-6 || A < -1e-6 && B > 1e-6) { const t = A / (A - B); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  const polys = [];
  (function walk(n, p) { if (p.length < 3) return;
    if (n & 0x8000) { const ss = G.subsectors[n & 0x7fff]; for (let i = 0; i < ss.numlines; i++) { const g = G.segs[ss.firstline + i]; p = clip(p, g.v1.x / F, g.v1.y / F, (g.v2.x - g.v1.x) / F, (g.v2.y - g.v1.y) / F, true); } if (p.length > 2) polys.push({ s: ss.sector, p }); return; }
    const d = G.nodes[n]; walk(d.children[0], clip(p, d.x / F, d.y / F, d.dx / F, d.dy / F, true)); walk(d.children[1], clip(p, d.x / F, d.y / F, d.dx / F, d.dy / F, false));
  })(G.numnodes - 1, [[-9000, -9000], [-9000, 9000], [9000, 9000], [9000, -9000]].reverse());
  const dyn = new Set(); for (let i = 0; i < G.numsectors; i++) { const s = G.sectors[i]; if (s.tag || s.special) dyn.add(s); }
  const lines = []; for (let i = 0; i < G.numlines; i++) { const l = G.lines[i]; if (l.special && l.backsector) dyn.add(l.backsector); lines.push(l); }
  const isDyn = l => !!l.special || dyn.has(l.frontsector) || dyn.has(l.backsector);
  function build(ls, ps) {
    const B = new Map(), bin = k => { let b = B.get(k); if (!b) B.set(k, b = { p: [], u: [], c: [], n: [], i: [], m: mats.get(k) }); return b; };
    const quad = (key, x1, y1, x2, y2, bot, top, u0, len, tTop, L) => { if (top <= bot) return; const b = bin(key), { w, h } = b.m.userData, k = b.p.length / 3, nx = (y2 - y1) / len, ny = -(x2 - x1) / len, dk = Math.abs(nx) > Math.abs(ny) ? 1 : .88;
      b.p.push(x1, top, -y1, x2, top, -y2, x2, bot, -y2, x1, bot, -y1); const ua = u0 / w, ub = (u0 + len) / w, va = -tTop / h, vb = -(tTop + top - bot) / h; b.u.push(ua, va, ub, va, ub, vb, ua, vb);
      for (let i = 0; i < 4; i++) { b.n.push(nx, 0, -ny); b.c.push(L * dk, L * dk, L * dk); } b.i.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    for (const l of ls) for (let side = 0; side < 2; side++) {
      const si = l.sidenum[side]; if (si < 0) continue; const sd = G.sides[si], fs = sd.sector, bs = side ? l.frontsector : l.backsector, a = side ? l.v2 : l.v1, b = side ? l.v1 : l.v2;
      const x1 = a.x / F, y1 = a.y / F, x2 = b.x / F, y2 = b.y / F, len = Math.hypot(x2 - x1, y2 - y1); if (len < .01) continue;
      const fc = fs.ceilingheight / F, ff = fs.floorheight / F, u = sd.textureoffset / F, ro = sd.rowoffset / F, L = lum(fs), H = n => G.textureheight[n] / F;
      if (!bs || l.sidenum[1] < 0) { if (sd.midtexture) quad('t:' + tn(sd.midtexture), x1, y1, x2, y2, ff, fc, u, len, l.flags & 16 ? H(sd.midtexture) - (fc - ff) + ro : ro, L); continue; }
      const bc = bs.ceilingheight / F, bf = bs.floorheight / F;
      if (bc < fc && sd.toptexture && !(sky(fs.ceilingpic) && sky(bs.ceilingpic))) quad('t:' + tn(sd.toptexture), x1, y1, x2, y2, Math.max(bc, ff), fc, u, len, l.flags & 8 ? ro : H(sd.toptexture) - (fc - bc) + ro, L);
      if (bf > ff && sd.bottomtexture) quad('t:' + tn(sd.bottomtexture), x1, y1, x2, y2, ff, Math.min(bf, fc), u, len, l.flags & 16 ? fc - bf + ro : ro, L);
      if (sd.midtexture) { const h = H(sd.midtexture), ot = Math.min(fc, bc), ob = Math.max(ff, bf), t = l.flags & 16 ? ob + h + ro : ot + ro, top = Math.min(t, ot), bot = Math.max(t - h, ob); quad('m:' + tn(sd.midtexture), x1, y1, x2, y2, bot, top, u, len, t - top, L); }
    }
    for (const { s, p } of ps) for (const up of [0, 1]) { const pic = up ? s.ceilingpic : s.floorpic; if (sky(pic)) continue; const b = bin('f:' + flatName(pic)), y = (up ? s.ceilingheight : s.floorheight) / F, k = b.p.length / 3, L = lum(s) * (up ? .9 : 1);
      for (const [px, py] of p) { b.p.push(px, y, -py); b.u.push(px / 64, py / 64); b.n.push(0, up ? -1 : 1, 0); b.c.push(L, L, L); }
      for (let i = 1; i + 1 < p.length; i++) { const ar = (p[i][0] - p[0][0]) * (p[i + 1][1] - p[0][1]) - (p[i][1] - p[0][1]) * (p[i + 1][0] - p[0][0]); if (ar > 0 === !up) b.i.push(k, k + i, k + i + 1); else b.i.push(k, k + i + 1, k + i); } }
    const g = new THREE.Group(); for (const b of B.values()) { if (!b.i.length) continue; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); q.setIndex(b.i); g.add(new THREE.Mesh(q, b.m)); }
    return g;
  }
  group.add(build(lines.filter(l => !isDyn(l)), polys.filter(q => !dyn.has(q.s))));
  const dl = lines.filter(isDyn), dp = polys.filter(q => dyn.has(q.s)), ds = [...new Set([...dyn, ...dl.flatMap(l => [l.frontsector, l.backsector]).filter(Boolean)])];
  let cur = null, h0 = '';
  const update = () => { let h = ''; for (const s of ds) h += s.floorheight + ',' + s.ceilingheight + ',' + (s.lightlevel >> 3) + ',' + s.floorpic + ';'; for (const l of dl) for (const i of l.sidenum) if (i >= 0) { const d = G.sides[i]; h += d.toptexture + '.' + d.midtexture + '.' + d.bottomtexture; }
    if (h === h0) return; h0 = h; if (cur) { group.remove(cur); cur.children.forEach(m => m.geometry.dispose()); } group.add(cur = build(dl, dp)); };
  update(); return { group, update, polys, dispose() { group.traverse(o => o.geometry && o.geometry.dispose()); } };
}
