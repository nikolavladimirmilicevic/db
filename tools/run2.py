import sys, json
sys.path.insert(0,'/home/claude/db/tools')
import avgpos3 as A
XI = {
 '2008-02-20': dict(gk=1, nums=[1,3,15,5,6,11,4,18,8,7,10],
    img='/mnt/user-data/uploads/3b215069-image.png', opp='Lyon'),
 '2007-12-12': dict(gk=29, nums=[29,22,23,19,25,17,16,24,33,10,9],
    img='/mnt/user-data/uploads/19c322ce-image.png', opp='Roma'),
 '2007-11-27': dict(gk=29, nums=[29,3,5,15,22,8,16,24,17,9,7],
    img='/mnt/user-data/uploads/62d8c0f9-image.png', opp='Sporting CP'),
 '2007-11-07': dict(gk=1, nums=[1,3,15,19,25,17,24,16,7,32,10],
    img='/mnt/user-data/uploads/d01b1849-image.png', opp='Dynamo Kyiv'),
 '2007-10-23': dict(gk=1, nums=[1,22,15,5,6,11,24,8,7,32,10],
    img='/mnt/user-data/uploads/9328d544-image.png', opp='Dynamo Kyiv'),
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
json.dump(out, open('/home/claude/work/fergie/avg2.json','w'), indent=1)
