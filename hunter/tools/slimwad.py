#!/usr/bin/env python3
"""Make a slim copy of an IWAD for the browser: same lump directory and order, data kept only for lumps the game core reads
(map lumps, TEXTURE1/2, PNAMES, the F_ and S_ marker lumps); every other lump becomes empty. Lump numbers are unchanged."""
import struct, sys, re
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
ident, n, off = struct.unpack('<4sii', d[:12])
ents = [struct.unpack('<ii8s', d[off+16*i:off+16*i+16]) for i in range(n)]
MAPL = {'THINGS','LINEDEFS','SIDEDEFS','VERTEXES','SEGS','SSECTORS','NODES','SECTORS','REJECT','BLOCKMAP'}
keep = lambda nm: nm in MAPL or nm in ('TEXTURE1','TEXTURE2','PNAMES') or re.match(r'^(MAP\d\d|E\dM\d)$', nm)
out = bytearray(b'\0'*12); dirs = []
for pos, size, nm8 in ents:
    nm = nm8.rstrip(b'\0').decode('latin-1')
    data = d[pos:pos+size] if keep(nm) else b''
    dirs.append((len(out), len(data), nm8)); out += data
diroff = len(out)
for p, s, nm8 in dirs: out += struct.pack('<ii8s', p, s, nm8)
out[0:12] = struct.pack('<4sii', ident, n, diroff)
open(dst, 'wb').write(out)
print(n, 'lumps,', len(d), '->', len(out), 'bytes')
