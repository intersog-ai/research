// What both sides must agree on: the page plays by it, the server replays by it. No page or window in here.
import ORDER from '../order.json';
export const LEVELS = { easy: [32, 28, 2, .4, 30, .6], fair: [22, 22, 3, .5, 40, .65], hard: [10, 15, 3, .6, 25, 1] };       // hunter reaction time in tics, aim error in degrees, downs to win a round, share of his damage that counts
// the other monsters: which of the original's three sets (1 fewest, 3 most), and its "fast monsters" switch
export const MOBS = { easy: [2, 0], fair: [2, 1], hard: [3, 1] };
export const STAY = 3, MAX = 35 * 60 * 6, mapFor = r => ORDER[Math.floor((r - 1) / STAY) % ORDER.length], placeNo = r => Math.floor((r - 1) / STAY) + 1;
export const setup = (level, round, seed, plan, tac) => { const o = LEVELS[level]; return { map: 1, skill: MOBS[level][0], fast: !!MOBS[level][1], seed, hunters: round >= 4 ? 2 : 1, react: o[0], aim: o[1], goal: o[2] + (round >= 4 ? 1 : 0), soft: o[3], heal: o[4], duel: o[5], vary: true, level, round, plan, tac, maxTics: MAX }; };
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
export function checkPlan(p) { p = p || {}; const xy = a => Array.isArray(a) && a.length === 2 && a.every(v => Number.isFinite(+v)) ? a.map(v => Math.round(num(v, -8000, 8000, 0))) : null;
  return { rules: (Array.isArray(p.rules) ? p.rules : []).slice(0, 14).map(r => ({ near: xy(r && r.near), wait: xy(r && r.wait) })).filter(r => r.near && r.wait), dist: num(p.dist, 120, 600, 250), side: p.side === 'left' ? 'left' : 'right', pace: ['press', 'patient'].includes(p.pace) ? p.pace : 'normal', retreat_hp: num(p.retreat_hp, 0, 60, 20), weapon: ['shotgun', 'chaingun'].includes(p.weapon) ? p.weapon : 'shotgun' }; }
// The simple rule: reads the same numbers Claude gets and answers with the obvious counter.
export function simple(rounds, learn) { const q = rounds.slice(-3), t = k => q.reduce((a, r) => a + (r[k] || 0), 0), s = Math.max(1, t('seen')), still = t('still') / s, fwd = t('fwd') / s, l = t('left'), r = t('right'), pc = v => Math.round(100 * v) + '%', p = { rules: learn(rounds.map(x => x.track)), side: l > r ? 'left' : 'right', dist: 330, pace: 'normal' }; let say = 'He will wait where you were most often six seconds later.';
  if (still > .4) { p.pace = 'press'; p.dist = 280; say = `You stood still ${pc(still)} of the time he saw you. He will stay on you longer and come from more sides.`; } else if (fwd > .45) { p.pace = 'patient'; p.dist = 440; say = `You ran at him ${pc(fwd)} of the time. He will keep his distance and let you come.`; } else if (Math.max(l, r) / s > .4) say = `You mostly dodged ${l > r ? 'left' : 'right'}. He will circle to meet that side.`;
  return { plan: p, report: say }; }
