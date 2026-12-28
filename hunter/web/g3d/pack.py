import struct,gzip,json,os,hashlib
S='../dist/freedoom2-slim.wad';W='../../oracle/wad/doom2.wad'   # Freedoom Phase 2 (freedoom2.wad), see README
HAVE=os.path.exists(S) and os.path.exists(W)   # without them the level and sound files in assets/ are used as they are
def lumps(p):
    b=open(p,'rb').read();n,o=struct.unpack('<ii',b[4:12]);return [(b[o+16*i+8:o+16*i+16].rstrip(b'\0').decode(),b[struct.unpack('<i',b[o+16*i:o+16*i+4])[0]:][:struct.unpack('<i',b[o+16*i+4:o+16*i+8])[0]]) for i in range(n)]
if HAVE:
    # level data: empty every map except MAP01, keep the directory order
    out=[];cur=None;maps={'THINGS','LINEDEFS','SIDEDEFS','VERTEXES','SEGS','SSECTORS','NODES','SECTORS','REJECT','BLOCKMAP'}
    for n,d in lumps(S):
        if n.startswith('MAP') and len(n)==5 and n[3:].isdigit(): cur=n
        out.append((n,b'' if n in maps and cur!='MAP01' else d))
    blob=b'';dr=b''
    for n,d in out: dr+=struct.pack('<ii8s',12+len(blob),len(d),n.encode());blob+=d
    w=b'PWAD'.replace(b'P',b'I')+struct.pack('<ii',len(out),12+len(blob))+blob+dr
    open('assets/level.bin','wb').write(gzip.compress(w,9,mtime=0))
    idx={};s=b''
    for n,d in lumps(W):
        if n.startswith('DS') and len(d)>40:
            f,r,c=struct.unpack('<HHI',d[:8]);x=d[8+16:8+c-16]
            if f==3: idx[n]=[len(s),r,len(x)];s+=x
    json.dump(idx,open('assets/sounds.json','w'));open('assets/sounds.bin','wb').write(gzip.compress(s,9,mtime=0));print(len(idx),'sounds')

A='assets/';fs=['level.bin','sounds.bin','sounds.json','fx.bin','fx.json','beat_calm.mp3','beat_full.mp3','models/manifest.json']+['models/'+f for f in sorted(os.listdir(A+'models')) if f.endswith('.glb')]+['webp/'+f for f in sorted(os.listdir(A+'webp'))]
ix={};o=0;parts=[]
for f in fs: b=open(A+f,'rb').read();ix[f]=[o,len(b)];o+=len(b);parts.append(b)
j=json.dumps(ix,separators=(',',':')).encode();j+=b' '*(-len(j)%4);d=struct.pack('<I',len(j))+j+b''.join(parts)
open('dist/assets/pack.bin','wb').write(d);h=open('dist/index.html').read().replace('<script src="core.js">','<script>window.PACK_SIZE=%d;window.PACK_ID="%s"</script><script src="core.js">'%(len(d),hashlib.sha256(d).hexdigest()[:10]));open('dist/index.html','w').write(h);print('pack',len(d))
