# Cost and time

Five agents, launched together at 04:20:50 UTC on Nov 29, 2026. Numbers from the tool's usage report for each agent.

| Agent | Files | Tokens | Tool calls | Wall time |
|---|---|---|---|---|
| objects | p_mobj, p_user, p_tick, p_telept, m_random | 171,464 | 19 | 4.5 min |
| geometry | p_maputl, p_map, p_sight, parts of r_main, tables, m_bbox | 185,750 | 24 | 6.8 min |
| game | g_game, p_setup, w_wad, parts of r_data, r_sky | 215,136 | 34 | 8.6 min |
| monsters | p_enemy, p_pspr, p_inter, d_items | 229,354 | 36 | 11.5 min |
| world | p_spec, p_switch, p_doors, p_floor, p_ceilng, p_plats, p_lights | 240,468 | 47 | 18.1 min |
| **Total** | 15,696 lines of C in full files, plus parts of three more | **1,042,172** | **160** | 18.1 min from launch to the last module |

Compute cost at list price for the model used (Claude Opus 5.5: $4 per million input tokens, $20 per million output tokens): between $4.17 (if every token were input) and $20.84 (if every token were output). The report does not split input and output, and agent work is mostly input, so the real figure is near the low end. This is compute cost, not a price for client work.

Orchestrator (Claude, main thread): the oracle, the golden runs and a 505-line hand-written scaffold (types, globals, fixed-point helpers, harness), plus generated constants and data tables. Nobody edited agent code after the agents finished.
