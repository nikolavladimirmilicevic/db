import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import avgpos4 as avgpos, json, statistics as st
U='/mnt/user-data/uploads/'
IMG=[('2026-05-30','25183eb5'),('2026-05-17','6750d325'),('2026-05-13','7c442aba'),
     ('2026-05-10','66c08509'),('2026-05-06','a51ed9f1')]
L=json.load(open('/home/claude/db/tools/match_logs.json'))['enrique-433']
SQ={int(k):v for k,v in L['squad'].items()}
by={m['d']:m for m in L['matches']}
rows=[]
for d,stem in IMG:
    m=by[d]; want=set(n for line in m['xi'] for n in line)
    r=avgpos.extract(U+stem+'-image.png', want, m['xi'][0][0])
    gk=[p for p in r['dots'] if p['n']==m['xi'][0][0]]
    if not gk:
        print('%s  %-18s  GOALKEEPER NOT FOUND, dots %d'%(d,m['opp'][:18],len(r['dots']))); continue
    gk=gk[0]; down = gk['y'] < r['h']/2
    for p in r['dots']:
        if p['n'] is None: continue
        dep = (p['y']/r['h']*100) if down else (100-p['y']/r['h']*100)
        wid = (100-p['x']/r['w']*100) if down else (p['x']/r['w']*100)
        rows.append({'d':d,'n':p['n'],'name':SQ[p['n']],'dep':round(dep,1),'wid':round(wid,1)})
    print('%s  %-18s  dots %2d  read %2d  missing %s'%(d,m['opp'][:18],len(r['dots']),
          len([p for p in r['dots'] if p['n'] is not None]), [SQ[n] for n in r['missing']]))
json.dump(rows, open('/home/claude/db/tools/enrique-433_avg.json','w'), indent=0)
print()
byp={}
for r in rows: byp.setdefault(r['name'],[]).append(r)
for name,v in sorted(byp.items(), key=lambda kv:-len(kv[1])):
    print('  %-14s n=%d  depth %5.1f  width %5.1f'%(name,len(v),st.mean(x['dep'] for x in v),st.mean(x['wid'] for x in v)))
