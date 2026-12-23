# Hashed state, per tic

After every `G_Ticker()` the oracle (`oracle/oracle.c`) and the TypeScript harness (`ts/src/core/harness.ts`) feed the same sequence of 32-bit integers into FNV-1a (bytes little-endian) and print `<gametic> <hash>`.

Order: gametic, gamestate, gameaction, leveltime, prndindex (the game RNG index), gameepisode, gamemap. If the game is in a level, then:
1. Each player in game: mobj index, playerstate, view height and bob, health and armor, powers, cards, backpack, weapons (ready, pending, owned), ammo and max ammo, attack and use latches, refire, kill/item/secret counts, damage and bonus counters, attacker index, extralight, fixedcolormap, and both weapon sprites (state index, tics, sx, sy).
2. Every thinker in list order, with its kind (0 removed, 1 mobj, 2 ceiling, 3 door, 4 floor, 5 plat, 6 light flash, 7 strobe, 8 glow, 9 fire flicker, 10 in stasis) and its fields. Mobjs: position, angle, sprite and frame, floor and ceiling z, size, momentum, type, tics, state, flags, health, move dir and count, target, reaction time, threshold, player, lastlook, tracer, sector. Pointers to mobjs are hashed as thinker-list indexes (-1 null, -2 a pointer to a freed mobj).
3. The number of thinkers.
4. Every sector: floor and ceiling height and texture, light, special, tag, soundtraversed, soundtarget, and whether specialdata is set.
5. Every line: special and flags. Every side: x and y texture offset, top, bottom and middle texture.

Not hashed: the menu RNG index (`rndindex`, used by sound pitch and the status bar face), screen and sound state.
