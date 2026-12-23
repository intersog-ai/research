import { roundPoints, total } from './score.js';
import * as THREE from 'three';
import { makeLevel, makeMaterials } from './level.js';
import { loadModels, makeThings, makeWeapon } from './things.js';
import { planFrom, checkPlan, api, online, live as steer, liveReset } from './plan.js';
import { setupEnd, showBoard } from './share.js';
const $ = i => document.getElementById(i), F = 65536, TAU = Math.PI * 2, A = 'assets/', keys = new Set();
// the other monsters: which of the original's three sets (1 fewest, 3 most), and its "fast monsters" switch
const MOBS = { easy: [2, 0], fair: [2, 1], hard: [3, 1] };
const LEVELS = { easy: [32, 28, 2, .4, 30, .6], fair: [22, 22, 3, .5, 40, .65], hard: [10, 7, 3, .6, 25, 1] };       // hunter reaction time in tics, aim error in degrees, downs to win a round, share of his damage that counts
const cv = $('v'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__shots });
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.autoClear = false;
let scale = Math.min(devicePixelRatio || 1, 1.5);
const cam = new THREE.PerspectiveCamera(68, 1, 2, 9000), gun = new THREE.PerspectiveCamera(58, 1, .5, 400);
const gs = new THREE.Scene(); gs.add(new THREE.HemisphereLight('#dfe9ff', '#4a3a2a', 1.6)); const gl = new THREE.DirectionalLight('#fff2dc', 2.2); gl.position.set(-30, 60, 40); gs.add(gl); const gf = new THREE.PointLight('#ffb060', 0, 120, 1.4); gf.position.set(4, -4, -44); gs.add(gf);
let tex, man, models, mats, wad, sounds, sky, core, game, G, scene, level, things, weapon, muzzle, on = false, paused = false, yaw = 0, pitch = 0, simYaw = 0, fire = false, wsel = 0, acc = 0, last = 0, php = 100, hurt = 0, pick = 0, bob = 0, pv = null, mv = null, camy = 0, kills = 0, over = '';
let sens = +(ls('sens') || 1), vol = +(ls('vol') || .6), diff = ls('diff') || 'fair', plan = null, run = null;
function ls(k, v) { try { if (v === undefined) return localStorage.getItem('hunt.' + k); localStorage.setItem('hunt.' + k, v); } catch { return null; } }
// ---- sound: the free Freedoom effects, placed in the world
let au, master; const live = [];
function audio() { if (au) { au.resume(); return; } try { au = new AudioContext(); master = au.createGain(); master.gain.value = vol; const c = au.createDynamicsCompressor(); master.connect(c).connect(au.destination); } catch {} }
const bufs = new Map();
function sbuf(n) { if (bufs.has(n)) return bufs.get(n); const e = sounds.idx['DS' + n]; let b = null; if (e) { b = au.createBuffer(1, e[2], e[1]); const d = b.getChannelData(0); for (let i = 0; i < e[2]; i++) d[i] = (sounds.data[e[0] + i] - 128) / 128; } bufs.set(n, b); return b; }
function play(o, id) { if (!au || !sounds || !on) return; const b = sbuf(core.sfxName[id] || ''); if (!b) return; const me = G.players[0].mo; let g = 1, pan = 0;
  if (o && me && o !== me) { let x = o.x, y = o.y; if (x === undefined && o.soundorg) { x = o.soundorg.x; y = o.soundorg.y; } if (x !== undefined) { const dx = (x - me.x) / F, dy = (y - me.y) / F, d = Math.hypot(dx, dy); if (d > 1300) return; g = d < 180 ? 1 : Math.pow(1 - (d - 180) / 1120, 1.4); pan = Math.sin(yaw - Math.atan2(dy, dx)) * .75; } }
  for (let i = live.length - 1; i >= 0; i--) if (live[i].o === o && o && live[i].end > au.currentTime) { try { live[i].s.stop(); } catch {} live.splice(i, 1); } while (live.length > 20) { try { live.shift().s.stop(); } catch {} }
  const s = au.createBufferSource(), a = au.createGain(), p = au.createStereoPanner(); s.buffer = b; a.gain.value = g * .8; p.pan.value = pan; s.connect(a).connect(p).connect(master); s.start(); live.push({ o, s, end: au.currentTime + b.duration }); }
// ---- loading
const bar = (t, f) => { $('lt').textContent = t; $('lb').style.width = Math.round(f * 100) + '%'; };
let urls = {};
async function load() { if (models) return; bar('Loading the level', .02);
  const gz = async b => b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
  // one file: 4 bytes index length, JSON index {name: [offset, size]}, then the files
  const r = await fetch(A + 'pack.bin?v=' + (window.PACK_ID || '')); if (!r.ok) throw new Error('the game files did not load (' + r.status + ')'); const total = window.PACK_SIZE, rd = r.body.getReader(), buf = new Uint8Array(total); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > total) throw new Error('the game files have the wrong size'); buf.set(value, n); n += value.length; bar('Loading the game, ' + (n / 1e6).toFixed(0) + ' of ' + (total / 1e6).toFixed(0) + ' MB', .02 + .8 * n / total); } if (n !== total) throw new Error('the download was cut off');
  const il = new DataView(buf.buffer).getUint32(0, true), idx = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + il))), file = f => { const e = idx[f]; return buf.subarray(4 + il + e[0], 4 + il + e[0] + e[1]); }, js = f => JSON.parse(new TextDecoder().decode(file(f)));
  for (const f in idx) if (f.endsWith('.webp')) urls[f] = URL.createObjectURL(new Blob([file(f)], { type: 'image/webp' }));
  tex = js('webp/tex.json').t; man = js('models/manifest.json'); wad = await gz(file('level.bin')); sounds = { idx: js('sounds.json'), data: await gz(file('sounds.bin')) };
  mats = makeMaterials(tex, f => urls['webp/' + f]); models = await loadModels(man, f => file('models/' + f), f => bar('Waking the monsters', .82 + f * .18)); bar('Ready', 1); }
// ---- a round
let roundDiff = diff, GOAL = LEVELS[diff][2];
function build() {
  if (things) things.clear(); if (level) level.dispose();
  roundDiff = diff; const o = LEVELS[diff]; GOAL = o[2] + (run.round >= 4 ? 1 : 0); over = ''; core = window.makeCore();
  game = core.create(wad, { map: 1, skill: (window.__mob || MOBS)[diff][0], fast: !!(window.__mob || MOBS)[diff][1], seed: run.seed + run.round, hunters: run.round >= 4 ? 2 : 1, react: o[0], aim: o[1], goal: GOAL, soft: o[3], heal: o[4], duel: o[5], vary: window.__vary !== false, classic: !!window.__classic, even: window.__even !== false, plan, maxTics: 35 * 60 * 6 }); G = game.G; game.SND.cb = play;
  for (let i = 0; i < 3; i++) game.step([0, 0, 0, 0]);
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#0a0d12', .00042); scene.add(new THREE.HemisphereLight('#d6e0f2', '#8a7358', 5.2)); const s = new THREE.DirectionalLight('#ffe9c8', 2.4); s.position.set(-.5, .8, .35); scene.add(s);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 24), new THREE.MeshBasicMaterial({ map: sky || (sky = Object.assign(new THREE.TextureLoader().load(urls['webp/sky.webp']), { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping })), side: THREE.BackSide, fog: false, depthWrite: false })); sky.repeat.set(4, 2); sky.wrapT = THREE.MirroredRepeatWrapping; dome.renderOrder = -1; scene.add(dome); scene.userData.dome = dome;
  level = makeLevel(G, mats, core.flatName); scene.add(level.group); things = makeThings(scene, man, models, core); if (weapon) gs.remove(weapon.root); weapon = makeWeapon(gs, man, models, core);
  muzzle = new THREE.PointLight('#ffb765', 0, 700, 1.5); scene.add(muzzle);
  const mo = G.players[0].mo; yaw = simYaw = (mo.angle >>> 0) / 4294967296 * TAU; pitch = 0; pv = [mo.x, mo.y, G.players[0].viewz]; php = 100; kills = 0; wsel = 0; clickT = useT = 0; hurt = pick = 0; acc = 0; last = 0; R.compile(scene, cam);
}
const want = [];
let clickT = 0, useT = 0;   // a click or a tap shorter than one tic (29 ms), or just before the gun is ready, still counts
let hk = 0;
const slotOf = w => [1, 2, 3, 4, 5, 6, 7, 1, 3][w];
function nextGun(d) { const p = G.players[0], own = [...new Set(p.weaponowned.map((v, i) => v ? slotOf(i) : 0).filter(v => v > 1))].sort(), i = own.indexOf(slotOf(p.readyweapon)); if (own.length) wsel = own[(i + d + own.length) % own.length]; }
function cmd() { let hw = 0; const mo = G.players[0].mo; if (!mo) return [0, 0, 0, 0]; const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0, slow = k('ShiftLeft', 'ShiftRight');
  let f = (k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')) * (slow ? 25 : 50), s = (k('KeyD') - k('KeyA')) * (slow ? 24 : 40); if (touch.m) { f = Math.round(-touch.m[1] * 50); s = Math.round(touch.m[0] * 40); }
  const kt = k('ArrowLeft') - k('ArrowRight'); if (kt) yaw += kt * .075;
  const a = (mo.angle >>> 0) / 4294967296 * TAU; let e = yaw - a; e = Math.atan2(Math.sin(e), Math.cos(e)); const t = Math.max(-127, Math.min(127, Math.round(e / TAU * 256)));
  let b = fire || game.n < clickT || keys.has('ControlLeft') ? 1 : 0; if ((keys.has('KeyE') || keys.has('Space') || touch.use || game.n < useT)) b |= 2; for (let w = 1; w <= 7; w++) if (keys.has('Digit' + w)) { if (hk !== w) wsel = w; hw = w; } hk = hw;  if (wsel) { b |= 4 | (wsel - 1) << 3; wsel = 0; }
  return [f, s, t, b]; }
let exitsSeen = 0, ftimer = 0;
function tick() { if (game.exits !== exitsSeen) { if (game.exits > exitsSeen) note('The exit is locked. Put the hunter down first.', 1); exitsSeen = game.exits; } const p = G.players[0], mo = p.mo; pv = [mo.x, mo.y, p.viewz]; things.snap(G); const o = game.step(cmd(), [Math.round(((yaw % TAU) + TAU) % TAU / TAU * 65536) & 65535, Math.max(-12000, Math.min(12000, Math.round(Math.tan(pitch) * 4096)))]); if (Math.hypot(p.mo.x - pv[0], p.mo.y - pv[1]) > 64 * F) pv = [p.mo.x, p.mo.y, p.viewz];
  if (p.health < php) { hurt = Math.min(1, hurt + (php - p.health) / 40 + .15); } php = p.health; if (p.bonuscount > pick) pick = p.bonuscount; else pick = p.bonuscount;
  if (game.kills > kills) { kills = game.kills; const pt = roundPoints(roundDiff, run.round, 1, 0, 9).down; pnow += pt; set('pt', fmt(pnow)); note(kills >= GOAL ? 'Round won' : 'Hunter down, +' + pt + '. ' + (GOAL - kills) + ' to go.'); } if (p.message) { note(p.message, 1); p.message = null; }
  steer(game, run, (t, off) => { const e = $('say'); if (off !== undefined) { e.textContent = 'Claude is off the line. Built-in rules only.'; } else if (t) e.textContent = 'Claude: ' + t; else return; e.style.opacity = 1; clearTimeout(sayT); sayT = setTimeout(() => { e.style.opacity = 0; }, 4500); });
  if (o && !over) { over = o; ftimer = setTimeout(finish, o === 'dead' ? 1500 : 900); } }
let sayT = 0, pnow = 0; const fmt = v => Math.round(v).toLocaleString('en-US');
let nt = 0; function note(t, small) { $('note').textContent = t; $('note').className = small ? 's' : ''; $('note').style.opacity = 1; clearTimeout(nt); nt = setTimeout(() => $('note').style.opacity = 0, small ? 1600 : 2600); }
function render(fr) { const p = G.players[0], mo = p.mo; if (!mo) return; const lx = pv[0] + (mo.x - pv[0]) * fr, ly = pv[1] + (mo.y - pv[1]) * fr, lz = pv[2] + (p.viewz - pv[2]) * fr;
  const dead = p.playerstate === 1; if (dead) { yaw = (mo.angle >>> 0) / 4294967296 * TAU; pitch *= .95; }
  cam.position.set(lx / F, lz / F, -ly / F); cam.rotation.order = 'YXZ'; cam.rotation.set(pitch, yaw - Math.PI / 2, dead ? .35 : 0); scene.userData.dome.position.copy(cam.position);
  level.update(); things.update(G, fr, cam, lx, ly); if (window.__cam) { window.__cam(cam); scene.userData.dome.position.copy(cam.position); } const lit = weapon.update(p, fr); muzzle.position.set(cam.position.x + Math.cos(yaw) * 24, cam.position.y, cam.position.z - Math.sin(yaw) * 24); muzzle.intensity = lit ? 9000 : 0; gf.intensity = lit ? 700 : 0;
  const lx2 = mo.subsector.sector.lightlevel / 255, gi = .35 + lx2 * .9; gs.children[0].intensity = 1.6 * gi; gl.intensity = 2.2 * gi; weapon.root.visible = !dead && !window.__cam;
  R.clear(); R.render(scene, cam); R.clearDepth(); R.render(gs, gun); hud(p); }
function hud(p) { const w = p.readyweapon; set('hp', Math.max(0, p.health)); set('ar', p.armorpoints); set('am', p.ammo[[0, 0, 1, 0, 3, 2, 2, 0, 1][w]] ?? ''); set('wn', ['Fist', 'Pistol', 'Shotgun', 'Chaingun', 'Rockets', 'Plasma', 'BFG', 'Chainsaw', 'Super shotgun'][w]); { const c = slotOf(w), k = p.weaponowned.join('') + c; if (k !== guns) { guns = k; $('gl').innerHTML = [...new Set(p.weaponowned.map((v, i) => v ? slotOf(i) : 0).filter(v => v > 1))].sort().map(v => `<i class="${v === c ? 'c' : ''}">${v} ${['', '', 'Pistol', 'Shotgun', 'Chaingun', 'Rockets', 'Plasma', 'BFG'][v]}</i>`).join(''); } } set('kd', kills + ' / ' + GOAL); set('rd', run.round);
  hurt = Math.max(0, hurt - .02); $('red').style.opacity = hurt * .75; $('gold').style.opacity = Math.min(.25, pick / 24);
  let seen = 0; for (const k of game.slots) { const m = G.players[k].mo; if (m && m.health > 0 && game.n % 5 === 0 && game.sight(m)) seen = 1; } if (seen) $('eye').style.opacity = 1; else if (game.n % 5 === 0) $('eye').style.opacity = 0; }
let guns = ''; const cache = {}; function set(i, v) { if (cache[i] !== v) { cache[i] = v; $(i).textContent = v; } }
function size() { const w = innerWidth, h = innerHeight; R.setPixelRatio(scale); R.setSize(w, h, false); for (const c of [cam, gun]) { c.aspect = w / h; c.updateProjectionMatrix(); } } addEventListener('resize', size); size();
let ft = 16, fc = 0;
let faults = 0;
function fault(e) { console.error(e); on = false; const p = G && G.players[0], m = p && p.mo; window.dispatchEvent(new CustomEvent('hunt-error', { detail: { what: String(e && e.stack || e).slice(0, 1500), round: run && run.round, tic: game && game.n, x: m && m.x / F, y: m && m.y / F, weapon: p && p.readyweapon, state: p && p.psprites[0].state && core.stateName.get(p.psprites[0].state), seed: run && run.seed } }));
  if (++faults > 3) { show('load'); $('lt').textContent = 'The game stopped. Please reload the page.'; return; } try { build(); on = true; last = 0; note('The game tripped. Same round, from the start.', 1); } catch (x) { console.error(x); } }
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (on) pause(true); note('The graphics card paused the game', 1); }); cv.addEventListener('webglcontextrestored', () => { if (on) pause(false); });
window.addEventListener('error', e => window.dispatchEvent(new CustomEvent('hunt-error', { detail: { what: String(e.error && e.error.stack || e.message).slice(0, 1500) } })));
function frame(ts) { if (on && !paused) { const dt = last ? ts - last : 16; last = ts; ft += (dt - ft) * .04; if (++fc % 90 === 0 && ft > 26 && scale > .6) { scale = Math.max(.6, scale * .85); size(); } acc = Math.min(acc + dt * .035, 5); try { while (acc >= 1) { tick(); acc--; } render(Math.min(1, acc)); } catch (e) { fault(e); } } if (!window.__stop) requestAnimationFrame(frame); }
// ---- the run: rounds, Claude's plan between them, the result
const show = id => { for (const s of document.querySelectorAll('.pn')) s.hidden = s.id !== id; $('hud').hidden = id !== null; document.body.classList.toggle('play', id === null); };
async function begin() { audio(); show('load'); await load(); run = { round: 1, seed: 1 + Math.floor(Math.random() * 1e6), downs: 0, log: [], proof: [], t0: Date.now(), diff }; if (online) try { const r = await api('/run', { level: diff, test: window.__shots ? 1 : 0 }); run.id = r.run; run.seed = r.seed; } catch (e) { console.warn(e); } plan = null; go(); }
function go() { liveReset(); $('say').style.opacity = 0; pnow = run.points || 0; set('pt', fmt(pnow)); show(null); build(); on = true; paused = false; lock(); note('Round ' + run.round + (run.round >= 4 ? '. Two hunters.' : ''), 0); }
async function finish() { on = false; document.exitPointerLock && document.exitPointerLock(); const r = { ...game.result(), round: run.round, plan, level: roundDiff }; run.log.push(r); run.proof.push({ seed: run.seed + run.round, level: roundDiff, hunters: run.round >= 4 ? 2 : 1, plan, inputs: game.inputs, orders: game.orders }); run.downs += r.hunterKills; const pts = roundPoints(roundDiff, run.round, r.hunterKills, r.secs, GOAL); run.points = total(roundDiff, run.log); if (online && run.id) { const { track, plan: _, ...q } = r; api('/round', { run: run.id, r: q }).catch(() => {}); }
  if (r.end === 'won') { window.dispatchEvent(new CustomEvent('hunt-round', { detail: { t0: run.t0, diff: roundDiff, downs: run.downs, points: run.points, round: run.round, seed: run.seed, log: run.log } })); show('next'); $('nh').textContent = 'Round ' + run.round + ' won'; $('np').textContent = 'You put the hunter down ' + (GOAL === 2 ? 'twice' : GOAL + ' times') + ' in ' + Math.round(r.secs) + ' seconds. The hunter did ' + r.hunterDmg + ' of the ' + r.taken + ' damage you took.'; $('pl').textContent = `${fmt(pts.down)} for the downs, ${fmt(pts.win)} for the round, ${fmt(pts.fast)} for speed. Score: ${fmt(run.points)}`; $('rep').textContent = 'Claude is reading how you moved.'; $('src').textContent = ''; $('ng').disabled = true;
    const q = await planFrom(run.log, core.learnRules, run.id); plan = checkPlan(q.plan); $('rep').textContent = q.report; $('src').textContent = q.by; $('ng').disabled = false; run.round++; $('ng').textContent = 'Start round ' + run.round; $('ng').focus(); }
  else { show('end'); $('eh').textContent = r.end === 'dead' ? 'The hunter won' : r.end === 'left' ? 'You left the building' : 'Time is up'; const best = Math.max(+(ls('bestp') || 0), run.points); ls('bestp', best); $('ed').textContent = fmt(run.points); $('er').textContent = run.round; $('eb').textContent = fmt(best); $('ep').textContent = run.log.filter(x => x.plan).length ? $('rep').textContent : 'You lasted ' + Math.round(r.secs) + ' seconds. Win a round and Claude starts planning against you.'; $('again').focus(); setupEnd($('extra'), run, run.log.filter(x => x.plan).length ? $('rep').textContent : ''); window.dispatchEvent(new CustomEvent('hunt-end', { detail: { ...run, proof: undefined } })); } }
let mlast = 0;   // browsers sometimes report one huge mouse jump: such a jump is dropped
const lock = () => { if (!touch.on && cv.requestPointerLock) { try { const q = cv.requestPointerLock({ unadjustedMovement: true }); q && q.catch && q.catch(e => { if (e && e.name === 'NotSupportedError') try { const z = cv.requestPointerLock(); z && z.catch && z.catch(() => {}); } catch {} else relock(); }); } catch {} } };
// after Esc the browser refuses the mouse for about a second: try again, and say what to do
let rl = 0; function relock() { if (!on || paused || over || window.__shots) return; note('Click the game to aim with the mouse', 1); clearTimeout(rl); rl = setTimeout(() => { if (on && !paused && !document.pointerLockElement && navigator.userActivation && navigator.userActivation.isActive) try { const z = cv.requestPointerLock(); z && z.catch && z.catch(() => {}); } catch {} }, 1400); }
document.addEventListener('pointerlockchange', () => { if (on && !document.pointerLockElement && !touch.on && !over && !window.__shots) pause(true); });
function pause(v) { if (!on) return; paused = v; keys.clear(); fire = false; if (v) { show('pause'); $('hud').hidden = false; document.pointerLockElement && document.exitPointerLock(); } else { show(null); last = 0; lock(); } }
addEventListener('keydown', e => { if (on && paused && e.code === 'KeyP' && !e.repeat) return pause(false); if (!on || paused) return; if (e.code === 'KeyP') return pause(true); if (e.code === 'KeyQ' && !e.repeat) nextGun(1); if ((e.code === 'KeyE' || e.code === 'Space') && !e.repeat) useT = game.n + 6; keys.add(e.code); if (/Arrow|Space|Control|Digit|Tab/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); fire = false; });
document.addEventListener('mousemove', e => { if (!on || paused) return; if (document.pointerLockElement === cv || fire && !touch.on) { const mx = e.movementX, my = e.movementY; if (Math.hypot(mx, my) > 60 + 8 * mlast + innerWidth * .12) { mlast = Math.max(mlast, 12); return; } mlast = Math.hypot(mx, my); yaw -= mx * .0022 * sens; pitch = Math.max(-1.2, Math.min(1.2, pitch - my * .0022 * sens)); } });
cv.addEventListener('mousedown', e => { if (!on || paused || touch.on) return; if (document.pointerLockElement !== cv) lock(); if (e.button === 0) { fire = true; clickT = game.n + 4; } }); addEventListener('mouseup', () => { if (!touch.on) fire = false; }); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (!on || paused) return; e.preventDefault(); const t = performance.now(); if (t - wt < 180) return; wt = t; nextGun(e.deltaY > 0 ? 1 : -1); }, { passive: false }); let wt = 0;
// touch: left half moves, right half looks, buttons fire and open doors
const touch = { on: false, m: null, use: false, ids: {} };
if (matchMedia('(pointer:coarse)').matches) { touch.on = true; document.body.classList.add('touch');
  cv.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) touch.ids[t.identifier] = { l: t.clientX < innerWidth / 2, x: t.clientX, y: t.clientY }; }, { passive: false });
  cv.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const q = touch.ids[t.identifier]; if (!q) continue; if (q.l) { const c = v => Math.max(-1, Math.min(1, v / 46)); touch.m = [c(t.clientX - q.x), c(t.clientY - q.y)]; } else { yaw -= (t.clientX - q.x) * .006 * sens; pitch = Math.max(-.6, Math.min(.6, pitch - (t.clientY - q.y) * .004 * sens)); q.x = t.clientX; q.y = t.clientY; } } }, { passive: false });
  const up = e => { for (const t of e.changedTouches) { if (touch.ids[t.identifier]?.l) touch.m = null; delete touch.ids[t.identifier]; } }; cv.addEventListener('touchend', up); cv.addEventListener('touchcancel', up);
  const hold = (b, f) => { $(b).addEventListener('touchstart', e => { e.preventDefault(); f(true); }, { passive: false }); $(b).addEventListener('touchend', () => f(false)); }; hold('tf', v => fire = v); hold('tu', v => touch.use = v); $('tw').addEventListener('touchstart', e => { e.preventDefault(); nextGun(1); }, { passive: false }); }
for (const b of document.querySelectorAll('[data-d]')) { const f = () => { for (const q of document.querySelectorAll('[data-d]')) q.setAttribute('aria-pressed', q.dataset.d === diff); }; b.onclick = () => { ls('diff', diff = b.dataset.d); f(); }; f(); }
$('sens').value = sens; $('sens').oninput = e => ls('sens', sens = +e.target.value); $('vol').value = vol; $('vol').oninput = e => { ls('vol', vol = +e.target.value); if (master) master.gain.value = vol; };
const err = e => { show('load'); $('lt').textContent = 'The game could not start: ' + (e && e.message || e); console.error(e); };
$('start').onclick = () => begin().catch(err); $('again').onclick = () => begin().catch(err); $('ng').onclick = () => { audio(); try { go(); } catch (e) { err(e); } }; $('res').onclick = () => pause(false); $('quit').onclick = () => { on = false; show('home'); };
requestAnimationFrame(frame); window.__g = { MOBS, LEVELS, reseed(s, r = 1) { clearTimeout(ftimer); run.seed = s; run.round = r; plan = null; build(); }, get G() { return G; }, get game() { return game; }, get mats() { return mats; }, get R() { return R; }, tick, render, get run() { return run; }, begin, get things() { return things; }, get core() { return core; }, look(y, p) { yaw = y; pitch = p; }, setFire(v) { fire = v; }, keys, finish, get over() { return over; }, set on(v) { on = v; }, get on() { return on; }, get fps() { return Math.round(1000 / ft) + " fps, scale " + scale.toFixed(2); } };
showBoard($('hb'));
