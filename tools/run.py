import sys, json
sys.path.insert(0,'/home/claude/db/tools')
import avgpos3 as A
XI = {
 '2008-04-29': dict(gk=1, nums=[1,3,6,5,4,17,16,18,13,32,7],
    img='/mnt/user-data/uploads/be6bafb0-image.png', opp='Barcelona'),
 '2008-04-23': dict(gk=1, nums=[1,3,5,6,4,13,18,16,10,32,7],
    img='/mnt/user-data/uploads/ad7f7ed9-image.png', opp='Barcelona'),
 '2008-04-09': dict(gk=1, nums=[1,27,19,5,6,4,11,8,16,13,32],
    img='/mnt/user-data/uploads/c9f7e6d4-image.png', opp='Roma'),
 '2008-04-01': dict(gk=1, nums=[1,3,15,5,6,8,18,16,13,7,10],
    img='/mnt/user-data/uploads/592ce503-image.png', opp='Roma'),
 '2008-03-04': dict(gk=1, nums=[1,3,15,5,6,8,16,24,17,10,7],
    img='/mnt/user-data/uploads/1e8ec29c-image.png', opp='Lyon'),
}
out={}
for d,m in XI.items():
    r = A.best_match(m['img'], {d:set(m['nums'])}, full=True)
    if r is None: print(d,m['opp'],'NO PITCH', flush=True); continue
    _,dots,w,h,hits = r
    miss = sorted(set(m['nums']) - {p['n'] for p in dots if p['n']})
    res = A.to_plan(dots,w,h,m['gk'])
    if res is None: print(d,m['opp'],'no gk dot, hits',hits,'miss',miss, flush=True); continue
    rows,down = res
    out[d]={'opp':m['opp'],'down':bool(down),'hits':hits,'miss':miss,
            'rows':sorted(rows,key=lambda r:r['dep'])}
    print(d, m['opp'], 'hits',hits,'miss',miss,'down',down, flush=True)
json.dump(out, open('/home/claude/work/fergie/avg.json','w'), indent=1)
print(json.dumps(out,indent=0))
