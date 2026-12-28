import json,struct,glob,os
# replay-data/: the level lumps out of the packs, without pictures and sound
def pick(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[:4])[0]; o,s=json.loads(b[4:4+n])['level.bin']; return b[4+n+o:4+n+o+s]
open('dist/replay-data/base.bin','wb').write(pick('dist/assets/pack.bin'))
for p in glob.glob('assets/levels/m*.bin'): open('dist/replay-data/'+os.path.basename(p),'wb').write(pick(p))
