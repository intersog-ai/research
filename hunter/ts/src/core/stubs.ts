// Subsystems outside the game core: sound, status bar, HUD, automap, menu, intermission, finale.
// In the oracle these only draw or play sound; none of them writes game state that the hash reads,
// except where noted. Intermission and finale are not reached by any golden run: they throw.
export class QuitSignal extends Error { constructor() { super('I_Quit'); } }
export function I_Error(msg: string, ...args: any[]): never { throw new Error('I_Error: ' + msg + (args.length ? ' ' + args.join(' ') : '')); }
export function I_Quit(): never { throw new QuitSignal(); }
// s_sound.c: S_StartSound uses M_Random (rndindex) for some pitches; rndindex is not part of the hashed state.
export const SND: { cb: null | ((origin: any, sfx_id: number) => void) } = { cb: null };   // browser sound; null in every test
export function S_StartSound(origin: any, sfx_id: number): void { if (SND.cb) SND.cb(origin, sfx_id); }
export function S_StopSound(origin: any): void {}
export function S_StartMusic(m: number): void {}
export function S_ChangeMusic(m: number, looping: number): void {}
export function S_Start(): void {}
export function S_PauseSound(): void {}
export function S_ResumeSound(): void {}
export function S_UpdateSounds(listener: any): void {}
export function ST_Ticker(): void {}
export function ST_Start(): void {}
export function HU_Ticker(): void {}
export function HU_Start(): void {}
export function AM_Ticker(): void {}
export function AM_Stop(): void {}
export function M_Ticker(): void {}
export function M_StartControlPanel(): void {}
export function WI_Start(wbstartstruct: any): void { throw new Error('WI_Start: intermission is not ported (no golden run reaches it)'); }
export function WI_Ticker(): void { throw new Error('WI_Ticker: not ported'); }
export function F_StartFinale(): void { throw new Error('F_StartFinale: not ported'); }
export function F_Ticker(): void { throw new Error('F_Ticker: not ported'); }
export function R_PrecacheLevel(): void {}
export function I_GetTime(): number { return 0; }
