// Monsters, items, the hunters and effects: the simulation decides everything, this file only shows it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const F = 65536;
export async function loadModels(man, base, onp) {
  const gl = new GLTFLoader(), files = new Set(), M = new Map(); for (const g of [man.actors, man.items, man.weapons]) for (const k in g) files.add(g[k].glb);
  const cib = window.createImageBitmap; window.createImageBitmap = undefined;   // plain image loading: works under a strict page policy too
  let n = 0; const list = [...files]; await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) { const f = list.pop(); M.set(f, await gl.parseAsync(base(f).slice().buffer, '')); onp(++n / files.size); } })); window.createImageBitmap = cib; return M;
}
const PLAY = n => { let m; if (n === 'S_PLAY') return ['idle', null, true]; if (m = /^S_PLAY_RUN(\d)/.exec(n)) return ['walk', (m[1] - 1) * 8, true]; if (m = /^S_PLAY_ATK(\d)/.exec(n)) return ['attack', (m[1] - 1) * 8, false]; if (/PAIN/.test(n)) return ['pain', 0, false]; if (m = /^S_PLAY_DIE(\d)/.exec(n)) return ['death', (m[1] - 1) * 5, false]; if (m = /^S_PLAY_XDIE(\d)/.exec(n)) return ['xdeath', (m[1] - 1) * 5, false]; return ['idle', null, true]; };
export function makeThings(scene, man, models, core) {
  const live = new Map(), tmp = new THREE.Color();
  const glow = (c, i, d) => new THREE.PointLight(c, i, d, 1.6);
  const pool = Array.from({ length: 5 }, () => { const l = glow('#ffb070', 0, 420); scene.add(l); return l; });
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(.4, '#ffffffaa'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  // what a figure owns alone goes back to the graphics card; shapes and pictures are shared and stay
  const free = e => { scene.remove(e.g); e.g.traverse(m => { if (m.skeleton) m.skeleton.dispose(); if (m.isMesh && (e.isP || !e.o)) m.material.dispose(); if (m.isMesh && !e.o) m.geometry.dispose(); if (m.isSprite) m.material.dispose(); }); };
  function make(mo, name, me) {
    const isP = name === 'MT_PLAYER', a = isP ? man.actors.MT_SHOTGUY : man.actors[name], it = man.items[name], d = a || it, g = new THREE.Group(), e = { g, a, isP, name };
    if (d) { const gltf = models.get(d.glb), o = clone(gltf.scene); g.add(o); e.o = o; if (a) { e.mix = new THREE.AnimationMixer(o); e.act = {}; for (const c of gltf.animations) { const ac = e.mix.clipAction(c); ac.play(); ac.setEffectiveWeight(0); e.act[c.name] = ac; e.act[c.name.toLowerCase()] = ac; } e.flash = o.getObjectByName('muzzle_flash'); if (e.flash) e.flash.visible = false; }
      if (isP) { o.scale.setScalar(1.06); o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.lerp(tmp.set(me ? '#1668d8' : '#d61500'), .86); m.material.emissive = new THREE.Color(me ? '#1c62ff' : '#ff2408'); m.material.emissiveIntensity = .1; m.material.emissiveMap = null; } }); e.halo = glow(me ? '#4ea1ff' : '#ff3a1c', 320, 260); e.halo.position.y = 44; g.add(e.halo); } }
    else if (name === 'MT_PUFF' || name === 'MT_BLOOD' || name === 'MT_TFOG' || name === 'MT_IFOG') { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: name === 'MT_BLOOD' ? '#a3140c' : name === 'MT_PUFF' ? '#d8cdb8' : '#6fd0ff', transparent: true, depthWrite: false, blending: /FOG/.test(name) ? THREE.AdditiveBlending : THREE.NormalBlending })); e.fx = s; e.born = performance.now(); s.scale.setScalar(/FOG/.test(name) ? 70 : 9); s.position.y = /FOG/.test(name) ? 34 : 0; g.add(s); }
    else if (mo.flags & 0x400000 || mo.flags & 0x10000) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(Math.max(4, mo.radius / F * .7), Math.max(4, mo.height / F * .5)), new THREE.MeshStandardMaterial({ color: '#8b4a33' })); m.position.y = mo.height / F / 2; g.add(m); }
    scene.add(g); return e;
  }
  function pose(e, mo, fr) {
    const sn = core.stateName.get(mo.state) || ''; let c, t0, loop, rev, fl; if (e.isP) { [c, t0, loop] = PLAY(sn); fl = sn === 'S_PLAY_ATK2'; } else { const q = e.a.states[sn]; if (!q) return; c = q.clip; t0 = q.t0; loop = q.loop; rev = q.reverse; fl = q.flash; }
    const ac = e.act[c]; if (!ac) return; for (const k in e.act) if (e.act[k] !== ac) e.act[k].setEffectiveWeight(0); ac.setEffectiveWeight(1);
    const dur = ac.getClip().duration, el = mo.state.tics > 0 ? mo.state.tics - mo.tics + fr : 0; let t = t0 === null ? performance.now() / 1000 : (t0 + el) / 35; t = loop ? t % dur : Math.min(t, dur - 1e-3); if (rev) t = dur - t; ac.time = Math.max(0, t); e.mix.update(0); if (e.flash) e.flash.visible = !!fl;
    e.lit = fl;
  }
  return { live, update(G, fr, cam, px, py, view) {
    const seen = new Set(), lights = [];
    for (let t = G.thinkercap.next; t !== G.thinkercap; t = t.next) { if (t.function === -1 || t.info === undefined || t.x === undefined) continue; if (t === G.players[0].mo && !(view && view.me) || t.flags & 8) continue; seen.add(t);
      let e = live.get(t); const name = core.typeName[t.type]; if (!e || e.name !== name) { if (e) free(e); live.set(t, e = make(t, name, t === G.players[0].mo)); e.px = t.x; e.py = t.y; e.pz = t.z; e.pa = t.angle; e.cx = t.x; e.cy = t.y; e.cz = t.z; }
      if (Math.hypot(t.x - e.px, t.y - e.py) > 64 * F) { e.px = t.x; e.py = t.y; e.pz = t.z; }
      const x = e.px + (t.x - e.px) * fr, y = e.py + (t.y - e.py) * fr, z = e.pz + (t.z - e.pz) * fr; e.g.position.set(x / F, z / F, -y / F);
      const d = Math.hypot(x - px, y - py) / F; e.g.visible = d < 3200 && !(view && view.hide === t); if (!e.g.visible) continue;
      e.g.rotation.y = (t.angle >>> 0) / 4294967296 * 2 * Math.PI; if (e.mix) pose(e, t, fr); else if (e.o && t.flags & 1) { e.g.rotation.y = performance.now() / 1400; e.g.position.y += 3 + Math.sin(performance.now() / 420) * 2; }
      if (e.halo) e.halo.intensity = t.health > 0 ? 320 : 0; if (e.fx) { const a = (performance.now() - e.born) / (/FOG/.test(name) ? 900 : 380); e.fx.material.opacity = Math.max(0, 1 - a); if (name === 'MT_BLOOD') e.fx.scale.setScalar(6 + a * 9); }
      if (d < 1500 && (e.lit || name === 'MT_TROOPSHOT' || name === 'MT_MISC31' || name === 'MT_MISC48' || /EXP/.test(core.stateName.get(t.state) || ''))) lights.push([d, e, name]);
    }
    for (const [t, e] of live) if (!seen.has(t)) { free(e); live.delete(t); }
    lights.sort((a, b) => a[0] - b[0]); pool.forEach((l, i) => { const q = lights[i]; if (!q) { l.intensity = 0; return; } l.position.copy(q[1].g.position); l.position.y += q[2] === 'MT_TROOPSHOT' ? 4 : 46; l.color.set(q[2] === 'MT_MISC31' ? '#ffe2b0' : q[2] === 'MT_MISC48' ? '#9fd8ff' : '#ff9a4a'); l.intensity = q[2] === 'MT_MISC31' ? 9000 : 14000; });
  }, snap(G) { for (const [t, e] of live) { e.px = t.x; e.py = t.y; e.pz = t.z; } } , clear() { for (const e of live.values()) free(e); live.clear(); dotTex.dispose(); pool.forEach(l => scene.remove(l)); } };
}
export function makeWeapon(scene, man, models, core) {
  const W = {}, root = new THREE.Group(); scene.add(root); const names = ['fist', 'pistol', 'shotgun', 'chaingun', '', '', '', '', 'supershotgun'];
  for (const k in man.weapons) { const d = man.weapons[k], gltf = models.get(d.glb), o = clone(gltf.scene), mix = new THREE.AnimationMixer(o), act = {}; for (const c of gltf.animations) { const a = mix.clipAction(c); a.play(); a.setEffectiveWeight(0); act[c.name] = a; } o.visible = false; root.add(o); W[k] = { d, o, mix, act, flash: o.getObjectByName('muzzle_flash') }; }
  return { root, dispose() { root.traverse(m => { if (m.skeleton) m.skeleton.dispose(); }); }, update(p, fr) { const ps = p.psprites[0], sn = ps.state ? core.stateName.get(ps.state) : ''; let lit = false; for (const k in W) W[k].o.visible = false; let w = null; for (const k in W) if (W[k].d.states[sn]) w = W[k]; if (!w) w = W[names[p.readyweapon]]; if (!w || !ps.state) return false;
    w.o.visible = true; const q = w.d.states[sn]; if (q) { const a = w.act[q.clip]; for (const k in w.act) w.act[k].setEffectiveWeight(w.act[k] === a ? 1 : 0); const dur = a.getClip().duration, el = ps.state.tics > 0 ? ps.state.tics - ps.tics + fr : 0; let t = q.t0 === null ? (q.loop ? performance.now() / 1000 : 0) : (q.t0 + el) / 35; a.time = q.loop ? t % dur : Math.min(t, dur - 1e-3); w.mix.update(0); }
    lit = !!p.psprites[1].state; if (w.flash) w.flash.visible = lit; root.position.set((ps.sx / F - 1) * .012 * 1, -(ps.sy / F - 32) * .02, 0); return lit; } };
}
