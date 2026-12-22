import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import avgpos4 as avgpos, json, statistics as st
U='/mnt/user-data/uploads/'
IMG=[('2026-11-16','25ef7304'),('2026-10-04','114dba87'),('2026-10-01','1beee65d'),
     ('2026-09-27','1af7eba0'),('2026-09-24','7afee4e8'),
     ('2026-06-05','72f7938d'),('2026-05-31','b58bca48'),('2026-03-31','8eb3e0ec'),
     ('2026-03-27','17997db1'),('2025-11-16','c4652048')]
L=json.load(open('/home/claude/db/tools/match_logs.json'))['paunovic-srb']
BASE={int(k):v for k,v in L['squad'].items()}
by={m['d']:m for m in L['matches']}
rows=[]
for d,stem in IMG:
    m=by[d]; SQ={**BASE, **{int(k):v for k,v in m.get('sq',{}).items()}}
    want=set(n for line in m['xi'] for n in line)
    r=avgpos.extract(U+stem+'-image.png', want, m['xi'][0][0])
    gk=[p for p in r['dots'] if p['n']==m['xi'][0][0]]
    if not gk:
        print('%s  %-14s  GOALKEEPER NOT FOUND, dots %d'%(d,m['opp'][:14],len(r['dots']))); continue
    gk=gk[0]; down = gk['y'] < r['h']/2
    for p in r['dots']:
        if p['n'] is None: continue
        dep = (p['y']/r['h']*100) if down else (100-p['y']/r['h']*100)
        wid = (100-p['x']/r['w']*100) if down else (p['x']/r['w']*100)
        rows.append({'d':d,'n':p['n'],'name':SQ[p['n']],'dep':round(dep,1),'wid':round(wid,1)})
    print('%s  %-14s  %-5s  dots %2d  read %2d  missing %s'%(d,m['opp'][:14],m['form'],
          len(r['dots']),len([p for p in r['dots'] if p['n'] is not None]),
          [SQ[n] for n in r['missing']]))
json.dump(rows, open('/home/claude/db/tools/paunovic-srb_avg.json','w'), indent=0)
print()
byp={}
for r in rows: byp.setdefault(r['name'],[]).append(r)
for name,v in sorted(byp.items(), key=lambda kv:-len(kv[1])):
    print('  %-20s n=%d  depth %5.1f  width %5.1f'%(name,len(v),
          st.mean(x['dep'] for x in v),st.mean(x['wid'] for x in v)))
