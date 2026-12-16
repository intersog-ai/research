# Equivalence report

Every run executes the C oracle and the TypeScript core with the same inputs. After every frame, both print one JSON line with these values:

- scalars: date, cycle counters, funds, population, zone counts, demand valves, score, class, random-generator state;
- FNV-1a hashes of the tile map, the five half-resolution maps, the terrain map, six rate and coverage maps, the six history arrays and the sprite list.

A run matches only when every line is byte-for-byte identical. `ts/src/compare.ts <id>` reports the first frame and field that differ.

| Run | Inputs | Frames | Oracle output MD5 | Result |
|---|---|---|---|---|
| g01 | Load shipped city: kyoto.cty 1 | 4,801 | `68031ccd56eceee91d3f664a5ef31772` | match |
| g02 | Load shipped city: haight.cty 1 | 4,801 | `7bb97aa85b0b772c05847729454b6707` | match |
| g03 | Load shipped city: kobe.cty 1 | 4,801 | `2edb918d0ffaee7cee5cc355ffd5406e` | match |
| g04 | Load shipped city: joffburg.cty 1 | 4,801 | `5706e82fa57b3c8f1baaafb959985ba2` | match |
| g05 | Load shipped city: badnews.cty 1 | 4,801 | `822cc30e9718ac091ad74b183ad0899b` | match |
| g06 | Load shipped city: happisle.cty 1 | 4,801 | `00fec1149345367b249cbb7f1895d2c4` | match |
| g07 | Load shipped city: yokohama.cty 1 | 4,801 | `13124aed7e2093d494a63c2389c3b1e2` | match |
| g08 | Load shipped city: radial.cty 1 | 4,801 | `838a8b96eb050ebb07b40e2710baa14e` | match |
| g09 | Generate terrain: seed 1 | 801 | `e7ea3b92c7fc89c97c02ea71edbdc35a` | match |
| g10 | Generate terrain: seed 2 | 801 | `604a9dfd1c331f0768844c845ff140f3` | match |
| g11 | Generate terrain: seed 3 | 801 | `26bf9e3e7041ed7249b83ff899608cf1` | match |
| g12 | Generate terrain, then 413 scripted tool actions: 7 | 9,601 | `48ea3fd99ad6735726635a607f89f2ae` | match |
| g13 | Load city, disasters on: haight.cty 5 | 4,801 | `66a5d871983e74d65e149e1f2a7982d4` | match |
| g14 | Build script, disasters on: 7 | 9,601 | `9a3a643f1bb1dfd0e1e28384d16a2710` | match |
| g15 | Load city, disasters on, tile animation on: badnews.cty 1 | 4,801 | `1fb1cd9f220c66d98d8f5ac8fbc508c9` | match |
| g16 | Load city, disasters on, tile animation on: kyoto.cty 1 | 4,801 | `7649d60181e378916327ca8f91c34fb9` | match |
| g17 | Generate terrain, 500 random tool actions, disasters on: 11 | 8,001 | `659f827eb2384792a7e50d264b1273f7` | match |
| g18 | Generate terrain, 500 random tool actions, disasters on: 12 | 8,001 | `5e6d3eec55e2b497e544fa8d7e22f1a5` | match |
| g19 | Load city, 500 random tool actions, disasters on: haight.cty 3 | 8,001 | `f2e5a42013c3d455c2cdd8d3f7b15bd0` | match |
| g20 | Load city, 500 random tool actions, disasters and animation on: kobe.cty 4 | 8,001 | `bb48ac553dda467243ea3d92e90203cf` | match |
| g21 | Generate terrain, 500 random tool actions, disasters on: 15 | 8,001 | `40d8cfae32d0bb1eddbe626bff2a25c4` | match |
| g22 | Load shipped city: yokohama.cty 9 | 48,001 | `a897093e866f9f66a7ceababdefe3aeb` | match |
| g23 | Scenario 1, seed 1 | 4,801 | `8717f9dd36d3ac8748e22f04a8beaf35` | match |
| g24 | Scenario 2, seed 1 | 4,801 | `a4c02e6aeae0d50cbacecb25e36b34e6` | match |
| g25 | Scenario 3, seed 1 | 4,801 | `d27daeaa8115fe6ff98b7bf21e965b56` | match |
| g26 | Scenario 4, seed 1 | 4,801 | `94be175e0576fd4dafc032e36f7a6962` | match |
| g27 | Scenario 5, seed 1 | 4,801 | `af7f23163c73704776396bf05aad8279` | match |
| g28 | Scenario 6, seed 1 | 4,801 | `7f7672bf5230d50220c6210445666411` | match |
| g29 | Scenario 7, seed 1 | 4,801 | `c7326b0d35ea1e6869fd33aae64fec70` | match |
| g30 | Scenario 8, seed 1 | 4,801 | `6b67215aab396cd1af7f3c9aaf15b3be` | match |

Total: 30 runs, 200,830 frames, 0 divergent frames. Checked Nov 28, 2026 (UTC), with the TypeScript core at the commit that holds this file.

How to repeat: `./golden/make_golden.sh` rebuilds the oracle outputs, then run `cd ts && for g in $(cut -d" " -f1 ../golden/runs.txt); do npx tsx src/compare.ts $g; done`. Use one process per run (see finding F9).
