# Coverage

TypeScript core (src/core, excluding the generated consts.ts and data.ts), all 44 golden runs, c8: **80.09% of lines, 84.66% of branches, 72.83% of functions.**

Lowest: p_floor, g_game, p_switch, p_spec. No run reaches the intermission or the finale (both throw: not ported), save games are not ported, and deathmatch is not exercised. Code that no run reaches is ported but not proven.

| Module | Lines | Branches |
|---|---|---|
| p_floor.ts | 52.91% | 74.28% |
| g_game.ts | 55.56% | 69.3% |
| p_switch.ts | 56.25% | 77% |
| p_spec.ts | 58.88% | 82.23% |
| r_main.ts | 66.51% | 88.88% |
| p_ceilng.ts | 71.53% | 61.9% |
| p_enemy.ts | 74.6% | 89.48% |
| p_doors.ts | 76.12% | 73.04% |
| p_lights.ts | 76.19% | 92.15% |
| w_wad.ts | 79.16% | 74.19% |
| p_plats.ts | 81.92% | 76.27% |
| p_inter.ts | 85.31% | 76.61% |
| m_random.ts | 90.47% | 84.61% |
| p_pspr.ts | 91.63% | 86.36% |
| p_mobj.ts | 93.49% | 89.18% |
| tables.ts | 93.75% | 70.58% |
| r_data.ts | 94.18% | 81.66% |
| p_user.ts | 95.26% | 85.29% |
| p_setup.ts | 95.34% | 87.95% |
| p_tick.ts | 96.29% | 75.86% |
| stubs.ts | 96.55% | 94.11% |
| p_maputl.ts | 97.74% | 89.77% |
| d_items.ts | 97.91% | 71.42% |
| state.ts | 98.71% | 81.81% |
| p_map.ts | 98.91% | 94.73% |
| harness.ts | 99.35% | 90% |
| p_sight.ts | 99.64% | 93.18% |
| actions.ts | 100% | 71.42% |
| cint.ts | 100% | 90% |
| defs.ts | 100% | 96.36% |
| m_bbox.ts | 100% | 81.81% |
| p_telept.ts | 100% | 85.29% |
| r_sky.ts | 100% | 69.23% |
| run.ts | 100% | 60% |
