import avgpos2, json, subprocess, glob, os, sys
LOGS=json.load(open('match_logs.json'))
plan=sys.argv[1]
L=LOGS[plan]
xis={m['d']:set(n for line in m['xi'] for n in line) for m in L['matches']}
gk={m['d']:m['xi'][0][0] for m in L['matches']}
SQ={int(k):v for k,v in L['squad'].items()}
files=sorted(glob.glob('/mnt/user-data/uploads/*.png'), key=os.path.getmtime)
rows=[]; seen={}
for f in files:
    try: r=avgpos2.best_match(f, xis)
    except Exception: r=None
    if not r or r[4]<10: continue
    d,dd,w,h,hits=r
    if hits<11:
        r2=avgpos2.best_match(f, {d:xis[d]}, full=True)
        if r2 and r2[4]>hits: d,dd,w,h,hits=r2
    if hits<11: 
        print('  %s -> %s only %d/11, skipped'%(os.path.basename(f)[:8], d, hits)); continue
    if d in seen: continue
    conv=avgpos2.to_plan(dd,w,h,gk[d])
    if not conv: continue
    pts,down=conv; seen[d]=os.path.basename(f)[:8]
    for p in pts: rows.append({'d':d,'n':p['n'],'name':SQ[p['n']],'dep':p['dep'],'wid':p['wid']})
    print('  %s  %-8s  11/11  attacking %s'%(d, os.path.basename(f)[:8], 'down' if down else 'up'))
missing=[m['d'] for m in L['matches'] if m['d'] not in seen]
print('%s: %d of %d matches have an average-positions graphic. Missing: %s'%(plan,len(seen),len(L['matches']),missing or 'none'))
json.dump(rows, open(plan+'_avg.json','w'), indent=0)
