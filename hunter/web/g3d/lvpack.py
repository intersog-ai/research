# One file per extra level: index + level.bin + tex.json + the pictures level 1 does not have. python3 lvpack.py PICDIR OUTDIR
import json,struct,sys,os,hashlib;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import levels
P,O=sys.argv[1:3];H=os.path.dirname(os.path.abspath(__file__));os.makedirs(O,exist_ok=True)
own=json.load(open(P+'/tex.json'));T,need=own['t'],own['need'];one=json.load(open(H+'/assets/webp/tex.json'))['t'];keep=json.load(open(H+'/levels.json'));L=levels.maps();order=json.load(open(H+'/order.json'));tot=0;hh=hashlib.sha256()
for m in order:
    if m==1: continue
    t={};fs=[('level.bin',levels.pack(L,m,keep[str(m)]['keep']))]
    for k in need[str(m)]:
        if k in one: t[k]=one[k];continue
        d=dict(T[k],own=1);t[k]=d
        for f in ('a','n','e'):
            if d.get(f): fs.append((d[f],open(P+'/out/'+d[f],'rb').read()))
    fs.insert(1,('tex.json',json.dumps(t,separators=(',',':')).encode()));ix={};o=0
    for f,b in fs: ix[f]=[o,len(b)];o+=len(b)
    j=json.dumps(ix,separators=(',',':')).encode();j+=b' '*(-len(j)%4);b=struct.pack('<I',len(j))+j+b''.join(b for _,b in fs);open(f'{O}/m{m:02d}.bin','wb').write(b);hh.update(b);tot+=len(b);print(m,len(b)//1024,'KB',end='; ')
print('total MB',round(tot/1e6,1),'id',hh.hexdigest()[:10]);open(O+'/ID','w').write(hh.hexdigest()[:10])
