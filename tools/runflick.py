import avgpos, io, json, statistics as st
U='/mnt/user-data/uploads/'
# avg-positions screenshot per match, newest first
IMG=[('2026-03-18','5ac7de0f'),('2026-03-15','d1b84eb0'),('2026-03-10','8686aaa0'),
     ('2026-03-07','59d61514'),('2026-03-03','73fe797a'),('2026-02-28','80977986'),
     ('2026-02-22','1f1ac743'),('2026-02-16','7e60ab2d'),('2026-02-12','0c9c4bff'),
     ('2026-02-07','d4bc90cc')]
F=eval(io.open('flick_log.js',encoding='utf-8').read()+';FLICK') if False else None
import subprocess
F=json.loads(subprocess.check_output(['node','-e',
  "const fs=require('fs');const F=eval(fs.readFileSync('flick_log.js','utf8')+';FLICK');console.log(JSON.stringify(F))"]))
SQ={int(k):v for k,v in F['squad'].items()}
by={m['d']:m for m in F['matches']}
rows=[]
for d,stem in IMG:
    m=by[d]; want=set(m['xi'][0] if False else [n for line in m['xi'] for n in line])
    r=avgpos.extract(U+stem+'-image.png', want, m['xi'][0][0])
    gk=[p for p in r['dots'] if p['n']==m['xi'][0][0]][0]
    down = gk['y'] < r['h']/2            # keeper near the top -> attacking down the screen
    for p in r['dots']:
        if p['n'] is None: continue
        dep = (p['y']/r['h']*100) if down else (100-p['y']/r['h']*100)
        wid = (100-p['x']/r['w']*100) if down else (p['x']/r['w']*100)
        rows.append({'d':d,'n':p['n'],'name':SQ[p['n']],'dep':round(dep,1),'wid':round(wid,1)})
    print('%s  %-18s  dots %2d  unread %d  attacking %s'%(d, m['opp'][:18], len(r['dots']), r['blanks'], 'down' if down else 'up'))
json.dump(rows, open('flick_avg.json','w'), indent=0)
print('\nmeasured average position per player, over the matches he started or came on in:')
byp={}
for r in rows: byp.setdefault(r['name'],[]).append(r)
for name,v in sorted(byp.items(), key=lambda kv:-len(kv[1])):
    if len(v)<3: continue
    print('  %-14s n=%2d  depth %5.1f  width %5.1f'%(name,len(v),st.mean(x['dep'] for x in v),st.mean(x['wid'] for x in v)))
