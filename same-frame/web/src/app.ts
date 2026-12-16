/*! Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version (TypeScript transliteration and new web front end), 2026, Intersog.
 * Free software under the GNU GPL v3 or later with additional terms per GPL Section 7: no trademark or publicity rights are granted;
 * this modified version is not the original program and has no affiliation with Electronic Arts Inc. Full notice: NOTICE.md in the source. */
// Web front end for the TypeScript sim core. The core is a transliteration of the 1989 C code (GPLv3),
// checked frame by frame against the original. This file is new code: rendering, input, panels.
import * as C from '../../ts/src/core/consts';
import { G } from '../../ts/src/core/state';
import { SimFrame } from '../../ts/src/core/sim';
import { MoveObjects } from '../../ts/src/core/sprite';
import { do_tool } from '../../ts/src/core/tool';
import { animateTiles } from '../../ts/src/core/ani';
import { initLikeOracle } from '../../ts/src/core/harness';
import { setUiHook, setSpeed } from '../../ts/src/core/stubs';
import { APP_NAME } from './brand';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const TILE = 16;
const MAPW = C.WORLD_X * TILE, MAPH = C.WORLD_Y * TILE;

// ---------- assets ----------
const tiles = new Image(); tiles.src = 'assets/tiles.png';
const objImg: HTMLImageElement[][] = [];
const OBJ_FRAMES: Record<number, number> = { 1: 5, 2: 8, 3: 11, 4: 8, 5: 16, 6: 3, 7: 6, 8: 4 };
for (const [t, n] of Object.entries(OBJ_FRAMES)) { objImg[+t] = []; for (let i = 0; i < n; i++) { const im = new Image(); im.src = `assets/obj/obj${t}-${i}.png`; objImg[+t][i] = im; } }
let messages: string[] = [];
fetch('assets/messages.json').then(r => r.json()).then(m => { messages = m; });

// ---------- tools (state numbers from sim.h; costs from w_tool.c CostOf) ----------
const TOOLS: { id: number; key: string; icon: string; name: string; cost: number; drag: boolean }[] = [
  { id: C.queryState, key: 'q', icon: 'icqry', name: 'Inspect', cost: 0, drag: false },
  { id: C.dozeState, key: 'b', icon: 'icdozr', name: 'Bulldozer', cost: 1, drag: true },
  { id: C.roadState, key: 'r', icon: 'icroad', name: 'Road', cost: 10, drag: true },
  { id: C.rrState, key: 't', icon: 'icrail', name: 'Rail', cost: 20, drag: true },
  { id: C.wireState, key: 'w', icon: 'icwire', name: 'Power line', cost: 5, drag: true },
  { id: C.parkState, key: 'k', icon: 'icpark', name: 'Park', cost: 10, drag: true },
  { id: C.residentialState, key: '1', icon: 'icres', name: 'Residential', cost: 100, drag: false },
  { id: C.commercialState, key: '2', icon: 'iccom', name: 'Commercial', cost: 100, drag: false },
  { id: C.industrialState, key: '3', icon: 'icind', name: 'Industrial', cost: 100, drag: false },
  { id: C.policeState, key: 'p', icon: 'icpol', name: 'Police', cost: 500, drag: false },
  { id: C.fireState, key: 'f', icon: 'icfire', name: 'Fire station', cost: 500, drag: false },
  { id: C.stadiumState, key: 's', icon: 'icstad', name: 'Stadium', cost: 5000, drag: false },
  { id: C.powerState, key: 'c', icon: 'iccoal', name: 'Coal plant', cost: 3000, drag: false },
  { id: C.nuclearState, key: 'n', icon: 'icnuc', name: 'Nuclear plant', cost: 5000, drag: false },
  { id: C.seaportState, key: 'o', icon: 'icseap', name: 'Seaport', cost: 3000, drag: false },
  { id: C.airportState, key: 'a', icon: 'icairp', name: 'Airport', cost: 10000, drag: false },
];
let tool = TOOLS[2];

// ---------- state ----------
let speed = 3;           // 0 pause, 1 slow, 2 normal, 3 fast, 4 turbo
let disasters = false;
let frameCount = 0;
const shown = new Int16Array(C.WORLD_X * C.WORLD_Y).fill(-1);
const world = document.createElement('canvas'); world.width = MAPW; world.height = MAPH;
const wctx = world.getContext('2d')!;
let camX = 0, camY = 0, zoom = 1;
let overlay = 'none';
let blink = false;

const view = $<HTMLCanvasElement>('view'), vctx = view.getContext('2d')!;
const mini = $<HTMLCanvasElement>('mini'), mctx = mini.getContext('2d')!;

// ---------- messages from the core (Eval hook) ----------
setUiHook((cmd: string) => {
  const m = cmd.match(/^UISetMessage \{?(.*?)\}?$/);
  if (m) {
    const txt = m[1].replace(/#301\.(\d+)/, (_s, n) => messages[+n - 1] ?? '');
    if (txt.trim()) say(txt);
  }
});
function say(t: string) { const el = $('msg'); el.textContent = t; el.classList.remove('fade'); void el.offsetWidth; el.classList.add('fade'); }

// ---------- start / load ----------
// Binary city and scenario files ship as JSON-wrapped base64 (the preview host serves text and media types only).
async function fetchBin(url: string): Promise<Uint8Array> { const j = await (await fetch(url)).json(); const s = atob(j.b64); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
async function startGen(seed: number) {
  initLikeOracle({ mode: 'gen', seed, frames: 0, disasters });
  G.CityTime = 0; afterLoad(`Seed ${seed}`);
}
async function startCity(file: string) {
  const buf = await fetchBin(`assets/cities/${file}.json`);
  initLikeOracle({ mode: 'load', city: buf, cityName: file, seed: (Math.random() * 1e9) >>> 0, frames: 0, disasters });
  afterLoad(file.replace('.cty', ''));
}
async function startScenario(n: number) {
  const files: Record<string, Uint8Array> = {};
  const fname = `snro.${String(n).repeat(3)}`;
  files[fname] = await fetchBin(`assets/res/${fname}.json`);
  initLikeOracle({ mode: 'scen', scenario: n, scenarioFile: (f: string) => files[f] ?? null, seed: (Math.random() * 1e9) >>> 0, frames: 0, disasters });
  afterLoad(['', 'Dullsville 1900', 'San Francisco 1906', 'Hamburg 1944', 'Bern 1965', 'Tokyo 1957', 'Detroit 1972', 'Boston 2010', 'Rio de Janeiro 2047'][n]);
}
function afterLoad(name: string) {
  G.NoDisasters = disasters ? 0 : 1; setSpeed(3);
  shown.fill(-1); $('cityname').textContent = name;
  centerOn(60, 50); updatePanels(); say(`Loaded ${name}. Pick a tool and build.`);
}

// ---------- rendering ----------
function drawWorld() {
  if (!tiles.complete) return;
  blink = (Math.floor(performance.now() / 500) & 1) === 1;
  for (let x = 0; x < C.WORLD_X; x++) for (let y = 0; y < C.WORLD_Y; y++) {
    const i = x * C.WORLD_Y + y; const v = G.Map[i];
    let t = v & C.LOMASK;
    if ((v & C.ZONEBIT) && !(v & C.PWRBIT) && blink) t = C.LIGHTNINGBOLT;
    if (shown[i] === t) continue;
    shown[i] = t;
    wctx.drawImage(tiles, (t & 31) * TILE, (t >> 5) * TILE, TILE, TILE, x * TILE, y * TILE, TILE, TILE);
  }
}
function drawView() {
  const w = view.width, h = view.height;
  vctx.imageSmoothingEnabled = false;
  vctx.fillStyle = '#000'; vctx.fillRect(0, 0, w, h);
  vctx.setTransform(zoom, 0, 0, zoom, -camX * zoom, -camY * zoom);
  vctx.drawImage(world, 0, 0);
  for (let s = G.spriteList; s; s = s.next) {
    if (!s.frame) continue; const im = objImg[s.type]?.[s.frame - 1];
    if (im?.complete) vctx.drawImage(im, s.x + s.x_offset, s.y + s.y_offset);
  }
  if (hover) {
    const sz = toolSize(tool.id);
    vctx.strokeStyle = '#ffd400'; vctx.lineWidth = 2 / zoom;
    vctx.strokeRect((hover.x - (sz > 1 ? 1 : 0)) * TILE, (hover.y - (sz > 1 ? 1 : 0)) * TILE, sz * TILE, sz * TILE);
  }
  vctx.setTransform(1, 0, 0, 1, 0, 0);
}
function toolSize(id: number) {
  if ([C.residentialState, C.commercialState, C.industrialState, C.policeState, C.fireState, C.seaportState].includes(id)) return 3;
  if ([C.powerState, C.nuclearState, C.stadiumState].includes(id)) return 4;
  if (id === C.airportState) return 6;
  return 1;
}
const OVL: Record<string, { arr: () => Uint8Array | Int16Array; w: number; h: number; scale: number; color: string }> = {
  pop: { arr: () => G.PopDensity, w: C.HWLDX, h: C.HWLDY, scale: 2, color: '255,170,0' },
  traffic: { arr: () => G.TrfDensity, w: C.HWLDX, h: C.HWLDY, scale: 2, color: '255,60,60' },
  pollution: { arr: () => G.PollutionMem, w: C.HWLDX, h: C.HWLDY, scale: 2, color: '170,120,40' },
  crime: { arr: () => G.CrimeMem, w: C.HWLDX, h: C.HWLDY, scale: 2, color: '220,0,90' },
  land: { arr: () => G.LandValueMem, w: C.HWLDX, h: C.HWLDY, scale: 2, color: '40,200,120' },
};
function drawMini() {
  const s = 2;
  mctx.drawImage(world, 0, 0, MAPW, MAPH, 0, 0, C.WORLD_X * s, C.WORLD_Y * s);
  const o = OVL[overlay];
  if (o) {
    const a = o.arr();
    for (let x = 0; x < o.w; x++) for (let y = 0; y < o.h; y++) {
      const v = a[x * o.h + y]; if (!v) continue;
      mctx.fillStyle = `rgba(${o.color},${Math.min(1, v / 200)})`;
      mctx.fillRect(x * o.scale * s, y * o.scale * s, o.scale * s, o.scale * s);
    }
  } else if (overlay === 'power') {
    for (let x = 0; x < C.WORLD_X; x++) for (let y = 0; y < C.WORLD_Y; y++) {
      const v = G.Map[x * C.WORLD_Y + y]; if (!(v & C.ZONEBIT)) continue;
      mctx.fillStyle = (v & C.PWRBIT) ? 'rgba(255,230,0,0.9)' : 'rgba(255,0,0,0.9)';
      mctx.fillRect((x - 1) * s, (y - 1) * s, 3 * s, 3 * s);
    }
  }
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1;
  mctx.strokeRect(camX / TILE * s, camY / TILE * s, view.width / zoom / TILE * s, view.height / zoom / TILE * s);
}

// ---------- panels ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function updatePanels() {
  const year = G.StartingYear + Math.floor(G.CityTime / 48), month = Math.floor((G.CityTime % 48) / 4);
  $('date').textContent = `${MONTHS[month]} ${year}`;
  $('funds').textContent = '$' + (G.TotalFunds | 0).toLocaleString('en-US');
  $('pop').textContent = (G.CityPop | 0).toLocaleString('en-US');
  $('score').textContent = String(G.CityScore);
  const bar = (id: string, v: number) => { const el = $(id); const p = Math.max(-1, Math.min(1, v / 2000)); el.style.height = `${Math.abs(p) * 50}%`; el.style.bottom = p >= 0 ? '50%' : `${50 - Math.abs(p) * 50}%`; el.classList.toggle('neg', p < 0); };
  bar('dr', G.RValve); bar('dc', G.CValve); bar('di', G.IValve);
  $('tax').textContent = `${G.CityTax}%`;
}

// ---------- input ----------
let hover: { x: number; y: number } | null = null;
let down = false, panning = false, last: { x: number; y: number } | null = null, panStart = { x: 0, y: 0, cx: 0, cy: 0 };
function tileAt(e: MouseEvent) { const r = view.getBoundingClientRect(); const px = (e.clientX - r.left) * (view.width / r.width) / zoom + camX; const py = (e.clientY - r.top) * (view.height / r.height) / zoom + camY; return { x: Math.floor(px / TILE), y: Math.floor(py / TILE) }; }
function apply(x: number, y: number) {
  if (x < 0 || y < 0 || x >= C.WORLD_X || y >= C.WORLD_Y) return;
  if (tool.id === C.queryState) { inspect(x, y); return; }
  const before = G.TotalFunds;
  const r = do_tool(null as never, tool.id, x << 4, y << 4, 1);
  if (r === -2 || (G.TotalFunds === before && tool.cost > G.TotalFunds)) say('Not enough funds.');
}
function line(a: { x: number; y: number }, b: { x: number; y: number }) {
  let x = a.x, y = a.y; const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
  while (x !== b.x || y !== b.y) { if (x !== b.x) x += dx; else y += dy; apply(x, y); }
}
function inspect(x: number, y: number) {
  const v = G.Map[x * C.WORLD_Y + y]; const hx = x >> 1, hy = y >> 1, i = hx * C.HWLDY + hy;
  say(`Tile ${x},${y}: id ${v & C.LOMASK}${v & C.PWRBIT ? ', powered' : ''} · density ${G.PopDensity[i]} · traffic ${G.TrfDensity[i]} · pollution ${G.PollutionMem[i]} · crime ${G.CrimeMem[i]} · land value ${G.LandValueMem[i]}`);
}
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('mousedown', e => {
  if (e.button === 2 || e.button === 1 || e.shiftKey) { panning = true; panStart = { x: e.clientX, y: e.clientY, cx: camX, cy: camY }; return; }
  down = true; const t = tileAt(e); last = t; apply(t.x, t.y);
});
window.addEventListener('mouseup', () => { down = false; panning = false; last = null; });
view.addEventListener('mousemove', e => {
  if (panning) { camX = panStart.cx - (e.clientX - panStart.x) / zoom; camY = panStart.cy - (e.clientY - panStart.y) / zoom; clampCam(); return; }
  const t = tileAt(e); hover = t;
  if (down && tool.drag && last && (t.x !== last.x || t.y !== last.y)) { line(last, t); last = t; }
});
view.addEventListener('mouseleave', () => { hover = null; });
view.addEventListener('wheel', e => { e.preventDefault(); const cx = camX + view.width / zoom / 2, cy = camY + view.height / zoom / 2; zoom = e.deltaY < 0 ? Math.min(3, zoom * 1.25) : Math.max(0.5, zoom / 1.25); camX = cx - view.width / zoom / 2; camY = cy - view.height / zoom / 2; clampCam(); }, { passive: false });
mini.addEventListener('mousedown', e => { const r = mini.getBoundingClientRect(); centerOn((e.clientX - r.left) / r.width * C.WORLD_X, (e.clientY - r.top) / r.height * C.WORLD_Y); });
window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  const step = 64 / zoom;
  if (e.key === 'ArrowLeft') camX -= step; else if (e.key === 'ArrowRight') camX += step; else if (e.key === 'ArrowUp') camY -= step; else if (e.key === 'ArrowDown') camY += step;
  else if (e.key === ' ') { setGameSpeed(speed ? 0 : 3); e.preventDefault(); }
  else { const t = TOOLS.find(t => t.key === e.key); if (t) selectTool(t); }
  clampCam();
});
function clampCam() { camX = Math.max(0, Math.min(Math.max(0, MAPW - view.width / zoom), camX)); camY = Math.max(0, Math.min(Math.max(0, MAPH - view.height / zoom), camY)); }
function centerOn(tx: number, ty: number) { camX = tx * TILE - view.width / zoom / 2; camY = ty * TILE - view.height / zoom / 2; clampCam(); }

// ---------- toolbar and controls ----------
function selectTool(t: typeof TOOLS[number]) { tool = t; document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.id === String(t.id))); $('toolname').textContent = `${t.name}${t.cost ? ' · $' + t.cost : ''}`; }
function buildToolbar() {
  const bar = $('tools');
  for (const t of TOOLS) {
    const b = document.createElement('button'); b.className = 'tool'; b.dataset.id = String(t.id); b.title = `${t.name} (${t.key})${t.cost ? ' $' + t.cost : ''}`;
    const im = document.createElement('img'); im.src = `assets/${t.icon}.png`; im.alt = t.name; b.appendChild(im);
    b.onclick = () => selectTool(t); bar.appendChild(b);
  }
  selectTool(tool);
}
function setGameSpeed(s: number) { speed = s; document.querySelectorAll('.spd').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.s === String(s))); }
document.querySelectorAll('.spd').forEach(b => (b as HTMLElement).onclick = () => setGameSpeed(+(b as HTMLElement).dataset.s!));
$<HTMLSelectElement>('overlay').onchange = e => { overlay = (e.target as HTMLSelectElement).value; };
$<HTMLSelectElement>('city').onchange = e => { const v = (e.target as HTMLSelectElement).value; if (v === 'new') startGen((Math.random() * 1e9) >>> 0); else if (v.startsWith('scen')) startScenario(+v.slice(4)); else if (v) startCity(v); };
$('newcity').onclick = () => startGen((Math.random() * 1e9) >>> 0);
$<HTMLInputElement>('dis').onchange = e => { disasters = (e.target as HTMLInputElement).checked; G.NoDisasters = disasters ? 0 : 1; };
$('taxdn').onclick = () => { G.CityTax = Math.max(0, G.CityTax - 1); updatePanels(); };
$('taxup').onclick = () => { G.CityTax = Math.min(20, G.CityTax + 1); updatePanels(); };
$('about').onclick = () => $('aboutbox').classList.toggle('open');
$('aboutclose').onclick = () => $('aboutbox').classList.remove('open');
document.title = APP_NAME; document.querySelectorAll('[data-appname]').forEach(el => el.textContent = APP_NAME);

// ---------- main loop: the C game ran one sim loop every 50 ms (sim_delay) ----------
let acc = 0, prev = performance.now(), lastPanel = 0;
function frame(now: number) {
  acc += now - prev; prev = now;
  const step = 50; let n = 0;
  while (acc >= step && n < 8) {
    acc -= step; n++;
    if (speed > 0) {
      const reps = speed === 4 ? 8 : 1;
      setSpeed(speed === 4 ? 3 : speed);
      for (let r = 0; r < reps; r++) { SimFrame(); MoveObjects(); animateTiles(); frameCount++; }
    }
  }
  if (acc > 500) acc = 0;
  drawWorld(); drawView(); drawMini(); if (now - lastPanel > 200) { lastPanel = now; updatePanels(); }
  requestAnimationFrame(frame);
}
function resize() { const r = view.parentElement!.getBoundingClientRect(); view.width = Math.floor(r.width); view.height = Math.floor(r.height); clampCam(); }
window.addEventListener('resize', resize);
buildToolbar(); resize(); setGameSpeed(3);
const q = new URLSearchParams(location.search);
if (q.get('scen')) startScenario(+q.get('scen')!); else if (q.get('city')) startCity(q.get('city')!); else startGen(q.get('seed') ? +q.get('seed')! : 1989);
requestAnimationFrame(frame);
(window as unknown as Record<string, unknown>).__sim = { G, setGameSpeed, centerOn, selectTool: (k: string) => { const t = TOOLS.find(t => t.key === k); if (t) selectTool(t); }, apply, setZoom: (z: number) => { zoom = z; clampCam(); }, setOverlay: (o: string) => { overlay = o; } };
