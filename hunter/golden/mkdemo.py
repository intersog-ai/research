#!/usr/bin/env python3
"""Write a vanilla v1.10 demo lump from a seeded input script. Usage: mkdemo.py out.lmp map skill tics seed style [fast] [respawn] [nomonsters]"""
import random, struct, sys
out, mp, skill, tics, seed, style = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
fast = 'fast' in sys.argv[7:]; respawn = 'respawn' in sys.argv[7:]; nomon = 'nomonsters' in sys.argv[7:]
r = random.Random(seed)
b = bytearray([110, skill - 1, 1, mp, 0, respawn, fast, nomon, 0, 1, 0, 0, 0])
def s8(v): return struct.pack('b', max(-128, min(127, v)))
turn = 0; hold = 0; fwd = 50; side = 0; btn = 0
for t in range(tics):
    if style == 'random':
        fwd = r.randint(-50, 50); side = r.randint(-40, 40); turn = r.randint(-128, 127)
        btn = (1 if r.random() < 0.3 else 0) | (2 if r.random() < 0.08 else 0)
        if r.random() < 0.03: btn |= 4 | (r.randint(0, 6) << 3)
    else:  # explorer: run, sweep, fire and use in bursts
        if hold <= 0:
            hold = r.randint(5, 40)
            fwd = r.choice([50, 50, 50, 25, -25, 0])
            side = r.choice([0, 0, 0, 24, -24, 40, -40])
            turn = r.choice([0, 0, 0, 3, -3, 8, -8, 20, -20])
            btn = 0
        hold -= 1
        btn = btn & ~(4 | 0x38)
        if r.random() < 0.25: btn |= 1
        if r.random() < 0.1: btn |= 2
        if r.random() < 0.01: btn |= 4 | (r.randint(0, 6) << 3)
        if style == 'explorer-still' and t % 200 < 100: fwd = 0
    b += s8(fwd) + s8(side) + s8(turn) + bytes([btn & 0xff])
b.append(0x80)
open(out, 'wb').write(b)
