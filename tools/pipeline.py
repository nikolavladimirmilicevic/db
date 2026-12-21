import json, collections, re, io, importlib, derive
importlib.reload(derive)
LOGS=json.load(open('match_logs.json'))
AVG={}
for pid,f in (('riera-a','riera-a_avg.json'),('flick-433','flick_avg.json'),
              ('ferguson-4231','ferguson-4231_avg.json'),
              ('ferguson-442-2008','ferguson-442-2008_avg.json')):
    try: AVG[pid]=json.load(open(f))
    except Exception: AVG[pid]=[]
P={pid:derive.finish(pid,LOGS,AVG) for pid in
   ('flick-433','riera-a','ferguson-4231','ferguson-442-2008','herrera-433')}
DEFP={'CB','LB','RB'}; FWD={'CF','SS','LWF','RWF'}
lane_of=lambda c:'L' if c<=17 else 'R' if c>=85 else 'C'
rep=[]
for pid,r in P.items():
    for key,lab in (('kick','kick-off'),('att','in possession'),('def','out of possession')):
        pl=r['players']
        for p in pl: p[key]=list(p[key])
        order=sorted(range(len(pl)), key=lambda i:-pl[i][key][1])
        for i in order:
            if sum(1 for p in pl if p[key][0] in DEFP)>=2: break
            p=pl[i]
            if p[key][0] in DEFP: continue
            old=tuple(p[key]); s=lane_of(p[key][2])
            p[key]=['LB' if s=='L' else 'RB' if s=='R' else 'CB', max(30,p[key][1]), p[key][2]]
            rep.append('%-18s %-16s %s %s %d -> %s %d  (two defenders needed)'%(pid,lab,p['name'],old[0],old[1],p[key][0],p[key][1]))
        if not any(p[key][0] in FWD for p in pl):
            i=min(range(len(pl)), key=lambda i:pl[i][key][1]); p=pl[i]
            old=tuple(p[key]); nr=min(12,max(5,p[key][1])); s=lane_of(p[key][2])
            p[key]=['LWF' if s=='L' else 'RWF' if s=='R' else ('CF' if nr<=7 else 'SS'), nr, p[key][2]]
            rep.append('%-18s %-16s %s %s %d -> %s %d  (a forward needed)'%(pid,lab,p['name'],old[0],old[1],p[key][0],p[key][1]))
MINROW=5; MINCOL=13
for pid,r in P.items():
    for key in ('kick','att','def'):
        for _ in range(80):
            moved=False; pl=r['players']
            for i in range(len(pl)):
                for j in range(i+1,len(pl)):
                    a,b=pl[i][key],pl[j][key]
                    if abs(a[2]-b[2])<MINCOL and abs(a[1]-b[1])<MINROW:
                        need=MINCOL-abs(a[2]-b[2]); lo,hi=(i,j) if a[2]<=b[2] else (j,i)
                        A,B=pl[lo][key],pl[hi][key]
                        na=max(1,A[2]-need//2); nb=min(101,B[2]+need-need//2)
                        if nb-na<MINCOL:
                            if na>MINCOL: na=nb-MINCOL
                            else: nb=na+MINCOL
                        pl[lo][key][2]=na; pl[hi][key][2]=nb; moved=True
            if not moved: break
bad=0
for pid,r in P.items():
    for key in ('kick','att','def'):
        pl=r['players']
        for i,p in enumerate(pl):
            if not derive.legal(p[key][0],p[key][1],p[key][2]): print('ILLEGAL',pid,key,p['name'],p[key]); bad+=1
            for j in range(i+1,len(pl)):
                if abs(p[key][2]-pl[j][key][2])<MINCOL and abs(p[key][1]-pl[j][key][1])<MINROW: bad+=1
json.dump(P, open('newplans.json','w'), indent=1)
print('\n'.join(rep)); print('problems:',bad)

tac=io.open('/home/claude/db/index.html',encoding='utf-8').read()
old={}
for m in re.finditer(r"P\('([^']+)','([^']*)'", tac): old.setdefault(m.group(1),m.group(2))
D={'GK':'Offensive Goalkeeper','CB':'Build Up','LB':'Offensive Full-back','RB':'Offensive Full-back',
   'DMF':'Anchor Man','CMF':'Box-to-Box','AMF':'Hole Player','LMF':'Roaming Flank','RMF':'Roaming Flank',
   'LWF':'Roaming Flank','RWF':'Prolific Winger','SS':'Deep-Lying Forward','CF':'Goal Poacher'}
out={}
for pid,r in P.items():
    L=LOGS[pid]; SQ={int(k):v for k,v in L['squad'].items()}; by={m['d']:m for m in L['matches']}
    cnt=collections.Counter(); last={}
    for d in r['dates']:
        g=by[d]['xi'][0][0]; cnt[g]+=1; last.setdefault(g,d)
    t=max(cnt.values()); gn=SQ[max([k for k,v in cnt.items() if v==t], key=lambda k:last[k])]
    lines=["P('%s','%s',['GK',44,51],['GK',44,51],['GK',44,51])"%(gn.replace("'","\\'"), old.get(gn,'Offensive Goalkeeper'))]
    for p in r['players']:
        lines.append("P('%s','%s',['%s',%d,%d],['%s',%d,%d],['%s',%d,%d])"%(
            p['name'].replace("'","\\'"), old.get(p['name']) or D[p['kick'][0]],
            p['kick'][0],p['kick'][1],p['kick'][2], p['att'][0],p['att'][1],p['att'][2],
            p['def'][0],p['def'][1],p['def'][2]))
    out[pid]={'players':lines}
json.dump(out, open('plan_lines.json','w'), indent=1)
