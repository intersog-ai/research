// Challenge levels (Dec 21 2026, first offline tuning against the scripted test player, MAP12 seeds 301-320).
// Scripted player death rate within 2 minutes: no hunter, local rule 75/100; 1 hunter react 20 / aim 16: 19/20; react 14 / aim 10: 18/20.
// The scripted player is weaker than a person: final values come from human playtests.
export const LEVELS = {
  1: { hunters: 0, brain: 'claude', skill: null },
  2: { hunters: 1, brain: 'claude', skill: { reactTics: 20, aimErr: 16, strafeSwitch: 0.05, prefDist: 260, respawns: 2 } },
  3: { hunters: 2, brain: 'claude', skill: { reactTics: 14, aimErr: 10, strafeSwitch: 0.06, prefDist: 240, respawns: 3 } },
} as const;
