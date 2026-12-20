import avgpos2, cv2, json, numpy as np
L=json.load(open('match_logs.json'))
JOB={'riera-a':[('2026-12-10','24bc21df'),('2026-11-26','85ec4bc7'),('2026-11-21','b0824cef'),
                ('2026-11-05','4adbd21b'),('2026-10-31','4094cfe6'),('2026-12-17','c27626b2')],
     'ferguson-4231':[('2012-11-20','107d93ce'),('2012-11-07','7c5acfd6'),('2013-02-13','8b544329'),
                ('2013-03-05','fa41fdbd'),('2012-10-02','650a40e0'),('2012-10-23','76d97666'),
                ('2012-09-19','c9512067')]}
for pid,jobs in JOB.items():
    SQ={int(k):v for k,v in L[pid]['squad'].items()}
    by={m['d']:m for m in L[pid]['matches']}
    old={ (r['d'],r['n']):r for r in json.load(open(pid+'_avg.json')) }
    keep=[r for r in json.load(open(pid+'_avg.json'))]
    rows=[]; print('==',pid)
    for d,stem in jobs:
        m=by[d]; want=set(n for line in m['xi'] for n in line); gkn=m['xi'][0][0]
        img=cv2.imread('/mnt/user-data/uploads/%s-image.png'%stem)
        cands=[r for r in avgpos2.pitches(img) if 0.60 <= (r[2]-r[0])/float(r[3]-r[1]) <= 0.70]
        best=None
        for rect in cands:
            dd,(w,h)=avgpos2.dots(img,rect)
            if dd is None: continue
            hits,_=avgpos2.assign(dd,want)
            if best is None or hits>best[0]: best=(hits,dd,w,h,rect)
        if not best or best[0]<11:
            print('   %s  only %s/11, left as is'%(d, best[0] if best else 0)); continue
        hits,dd,w,h,rect=best
        pts,down=avgpos2.to_plan(dd,w,h,gkn)
        dmax=max([abs(p['dep']-old[(d,p['n'])]['dep']) for p in pts if (d,p['n']) in old], default=-1)
        print('   %s  %dx%d aspect %.3f  11/11  depth check %s'%(d,w,h,w/float(h), 'no earlier rows' if dmax<0 else 'unchanged within %.1f'%dmax))
        for p in pts: rows.append({'d':d,'n':p['n'],'name':SQ[p['n']],'dep':p['dep'],'wid':p['wid']})
    json.dump(rows, open(pid+'_avg.json','w'), indent=0)
