# -*- coding: utf-8 -*-
import sys; sys.path.insert(0,'/home/claude/work/riera2')
import json, derive, derive2
LOGS=json.load(open('match_logs.json')); AVG=json.load(open('riera-a_avg.json'))
shape,dates,lines,out,hist,SQ,by=derive2.pick_eleven(LOGS,'riera-a')
sizes=[int(x) for x in shape.split('-')]
rows=derive.line_rows(len(sizes)); cols={n:derive.lanes(n) for n in set(sizes)}
S=[]
for li,n in enumerate(sizes):
    for i in range(n):
        num,cnt,last,how=out[(li+1,i)]
        played=[d for d in dates if by[d]['xi'][li+1][i]==num]
        S.append(dict(line=li,idx=i,n=n,num=num,name=SQ[num],how=how,kick=(rows[li],cols[n][i]),played=played))
SIDE=derive.sides(sizes,[s['kick'][1] for s in S])
for g,s in enumerate(S):
    s['role'],s['side']=SIDE[g]
    a=[x for x in AVG if x['n']==s['num'] and x['d'] in s['played']]
    s['proxy']=False
    if not a:
        # Nobody measured him on this slot, because he never started there.
        # Take the slot itself instead: the average of everyone who did start
        # on it, across the matches of the shape.
        who=[(d, by[d]['xi'][s['line']+1][s['idx']]) for d in dates]
        a=[x for x in AVG for d,num in who if x['d']==d and x['n']==num]
        s['proxy']=True
    s['n']=len(a)
    s['meas']=(derive.to_row(sum(x['dep'] for x in a)/len(a)),
               derive.to_col(sum(x['wid'] for x in a)/len(a))) if a else (None,None)
    K,M=s['kick'],s['meas']
    if M[0] is None or M[0]==K[0]: s['att']=s['dfn']=K
    elif M[0]<K[0]: s['att'],s['dfn']=M,K
    else: s['att'],s['dfn']=K,M
    s['pts']=[K] if s['att']==s['dfn']==K else [K,s['att'] if s['att']!=K else s['dfn']]

SHARED={}
res=[]
for s in S:
    pts=s['pts']
    lab,_=derive.pick_label(s['role'],s['side'],pts)
    m=dict(zip(pts,lab))
    if s['line'] in SHARED and s['side']=='C':
        sh=SHARED[s['line']]; m[s['kick']]=sh
        for p in pts:
            if p!=s['kick']: m[p]= sh if derive.legal(sh,*p) else next(
                q for q in [sh]+derive.PREF[(s['role'],s['side'])]+derive.ALL if derive.legal(q,*p))
    res.append({'name':s['name'],'num':s['num'],'role':s['role'],'side':s['side'],'how':s['how'],
                'n':s['n'],'meas':list(s['meas']),
                'kick':[m[s['kick']],s['kick'][0],s['kick'][1]],
                'att':[m[s['att']],s['att'][0],s['att'][1]],
                'def':[m[s['dfn']],s['dfn'][0],s['dfn'][1]]})
print()
for p in res:
    print('%-14s kick %-4s %2d/%3d   att %-4s %2d/%3d   def %-4s %2d/%3d  (n=%d)'%(
      p['name'],p['kick'][0],p['kick'][1],p['kick'][2],p['att'][0],p['att'][1],p['att'][2],
      p['def'][0],p['def'][1],p['def'][2],p['n']))
json.dump({'shape':shape,'dates':dates,'players':res},open('plan_raw.json','w'),ensure_ascii=False,indent=1)
