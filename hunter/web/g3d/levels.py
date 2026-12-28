# Extra levels from Freedoom: the ten map lumps of each, with monsters and objects we have no 3D model for replaced or left out.
# python3 levels.py OUTDIR [MAP KEEP] ; KEEP = share of monsters kept (levels.json), so a round stays a duel with the hunter and not with a crowd.
import struct,json,sys,os,random,gzip
LU=['THINGS','LINEDEFS','SIDEDEFS','VERTEXES','SEGS','SSECTORS','NODES','SECTORS','REJECT','BLOCKMAP']
H=os.path.dirname(os.path.abspath(__file__));W=H+'/../../oracle/wad/doom2.wad';N=json.load(open(H+'/nums.json')) if os.path.exists(H+'/nums.json') else {}
man=json.load(open(H+'/assets/models/manifest.json'));ok=set(man['actors'])|set(man['items'])
MON={3003:3002,69:3002,3005:3001,71:3001,3006:3004,66:65,67:65,68:65,64:65,16:65,7:65,84:3004};OWN={3004,9,65,3001,3002,58};SUB={8:2049,2006:2004,83:2013,2022:0,2024:0,2025:0,2026:0,2045:0,2023:2012,72:0,88:0,89:0,87:0}
def maps():
    b=open(W,'rb').read();n,o=struct.unpack('<ii',b[4:12]);cur=None;M={}
    for i in range(n):
        p,s,nm=struct.unpack('<ii8s',b[o+16*i:o+16*i+16]);nm=nm.rstrip(b'\0').decode()
        if nm.startswith('MAP') and len(nm)==5 and nm[3:].isdigit(): cur=int(nm[3:]);M[cur]={}
        elif cur and nm in LU and nm not in M[cur]: M[cur][nm]=b[p:p+s]
    return M
def things(t,m,keep):
    r=random.Random(m);out=[];st=None;mon=[]
    T=[list(struct.unpack('<hhhhh',t[i:i+10])) for i in range(0,len(t),10)];st=next(q for q in T if q[3]==1)
    for q in T:
        k=q[3]
        if k in SUB: k=SUB[k]
        if not k: continue
        if k in MON or k in OWN: q[3]=MON.get(k,k);mon.append(q);continue
        if k in(1,2,3,4,11,14) or k not in range(1,9999): q[3]=k;out.append(q);continue
        nm,fl=N.get(str(k),['',0])
        if nm in ok: q[3]=k
        elif fl&2: q[3]=48                        # a solid object without a model becomes a tech pillar, never an invisible wall
        else: continue
        out.append(q)
    mon.sort(key=lambda q:-min(2600,((q[0]-st[0])**2+(q[1]-st[1])**2)**.5)-r.random()*900);mon=mon[:max(8,round(len(mon)*keep))]
    return b''.join(struct.pack('<hhhhh',*q) for q in out+mon)
def pack(L,m,keep):
    d=dict(L[m]);d['THINGS']=things(d['THINGS'],m,keep);h=b''.join(struct.pack('<i',len(d[k])) for k in LU);return gzip.compress(h+b''.join(d[k] for k in LU),9,mtime=0)
if __name__=='__main__':
    L=maps();o=sys.argv[1];os.makedirs(o,exist_ok=True)
    if len(sys.argv)>3: open(f'{o}/m{int(sys.argv[2]):02d}.bin','wb').write(pack(L,int(sys.argv[2]),float(sys.argv[3])))
    else:
        for m in range(1,33): open(f'{o}/m{m:02d}.bin','wb').write(pack(L,m,1))
