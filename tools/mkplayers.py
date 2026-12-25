import openpyxl, unicodedata, re, io, json
from collections import defaultdict, Counter
# The PES 2021 database export Nikola supplies, which stays out of the repo.
# Pass its path as the first argument; it writes pes-players.txt beside this file.
import sys, os
SRC = sys.argv[1] if len(sys.argv)>1 else os.environ.get('PES_DB','')
if not SRC: raise SystemExit('give the path to the PES database export')
POSN=["GK","CB","LB","RB","DMF","CMF","LMF","RMF","AMF","LWF","RWF","SS","CF"]
IDX={p:i for i,p in enumerate(POSN)}
CH="0123456789ABC"
def norm(s):
    s=unicodedata.normalize('NFD',str(s or '')).encode('ascii','ignore').decode().upper()
    return re.sub(r'\s+',' ', re.sub(r"[^A-Z0-9 ]",' ', s)).strip()
DROP={'FC','CF','AC','SC','CD','UD','SD','RC','AS','SS','US','SV','BK','IF','NK','HNK','FK','CA','AD',
      'DE','THE','CLUB','DEPORTIVO','ATLETICO','REAL','OLYMPIQUE','STADE','SPORTING'}
def club(s):
    t=[w for w in norm(s).split() if w not in DROP and not w.isdigit()]
    return ' '.join(t)
wb=openpyxl.load_workbook(SRC, read_only=True, data_only=True)
ws=wb['Tabelle1']; rows=ws.iter_rows(values_only=True); hdr=list(next(rows))
assert hdr[3]=='Position' and hdr[4]=='Player Name' and hdr[62:75]==POSN, hdr[62:75]
seen=set(); people=[]
for r in rows:
    nm=norm(r[4])
    if not nm: continue
    pos=str(r[3]).strip()
    if pos not in IDX: continue
    sec=0
    for k,v in enumerate(r[62:75]):
        if str(v).strip().upper()=='B': sec |= 1<<k
    cl=club(r[7])
    key=(nm,pos,sec,cl)
    if key in seen: continue
    seen.add(key); people.append(key)
cnt=Counter(p[0] for p in people)
out=[]
for nm,pos,sec,cl in people:
    s = format(sec,'x') if sec else ''
    c = cl if cnt[nm]>1 else ''
    row = nm+'|'+CH[IDX[pos]]+'|'+s+('|'+c if c else '')
    out.append(row)
txt='\n'.join(out)
io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','pes-players.txt'),'w',encoding='utf-8').write(txt)
print('players', len(out), '| names shared', sum(1 for v in cnt.values() if v>1),
      '| raw', round(len(txt.encode())/1024,1), 'KB')
import gzip
print('gzipped', round(len(gzip.compress(txt.encode(),9))/1024,1), 'KB')
for q in ['L MARTINEZ','D SANCHEZ','J HENDERSON','L SUAREZ','DAVID LUIZ','CUCURELLA','V VAN DIJK','J KOUNDE']:
    print(' ', q, [r for r in out if r.split('|')[0]==q][:4])
