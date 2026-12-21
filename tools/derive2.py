# -*- coding: utf-8 -*-
import sys; sys.path.insert(0,'/home/claude/work/riera2')
import json, collections, derive

def pick_eleven(LOGS, pid, shape=None):
    L=LOGS[pid]; ms=L['matches']; SQ={int(k):v for k,v in L['squad'].items()}
    forms={m['d']: m['form'] for m in ms}
    c=collections.Counter(forms.values())
    best=max(c.values()); tied=[f for f,n in c.items() if n==best]
    shape=shape or max(tied, key=lambda f: max(d for d,ff in forms.items() if ff==f))
    dates=sorted([d for d,f in forms.items() if f==shape], reverse=True)
    by={m['d']:m for m in ms}; sizes=[int(x) for x in shape.split('-')]
    lines=[1]+sizes
    slots=[]   # (li, i)  li 0 = keeper
    for li,n in enumerate(lines):
        for i in range(n): slots.append((li,i))
    hist={}    # slot -> {num: (count, lastdate)}
    for s in slots:
        li,i=s; c2=collections.Counter(); last={}
        for d in dates:
            num=by[d]['xi'][li][i]; c2[num]+=1; last.setdefault(num,d)
        hist[s]={k:(v,last[k]) for k,v in c2.items()}
    linehist={}  # li -> {num:(count,lastdate)} across the whole line
    for li,n in enumerate(lines):
        c2=collections.Counter(); last={}
        for d in dates:
            for num in by[d]['xi'][li]:
                c2[num]+=1; last.setdefault(num,d)
        linehist[li]={k:(v,last[k]) for k,v in c2.items()}
    # Nikola's rule: a player goes to the slot where he started more often,
    # ties to the more recent. Assign the strongest claim first.
    claims=[]
    for s,h in hist.items():
        for num,(cnt,last) in h.items(): claims.append((cnt,last,s,num))
    claims.sort(key=lambda t:(-t[0], t[1]), reverse=False)
    claims.sort(key=lambda t:(t[0], t[1]), reverse=True)
    out={}; taken=set(); notes=[]
    for cnt,last,s,num in claims:
        if s in out or num in taken: continue
        out[s]=(num,cnt,last,'slot'); taken.add(num)
    for s in slots:
        if s in out: continue
        li,i=s
        cand={k:v for k,v in linehist[li].items() if k not in taken}
        if not cand: notes.append('slot %s has no candidate at all'%(s,)); continue
        num=max(cand, key=lambda k:(cand[k][0], cand[k][1]))
        out[s]=(num,cand[num][0],cand[num][1],'line'); taken.add(num)
        notes.append('%s took %s from the line, nobody left who started that exact slot'%(str(s),SQ[num]))
    return shape, dates, lines, out, hist, SQ, by

if __name__=='__main__':
    LOGS=json.load(open('match_logs.json'))
    shape,dates,lines,out,hist,SQ,by=pick_eleven(LOGS,'riera-a')
    print('shape',shape,'dates',dates)
    for li,n in enumerate(lines):
        for i in range(n):
            num,cnt,last,how=out[(li,i)]
            print(' L%d.%d %-16s %d start(s), last %s  [%s]'%(li,i,SQ[num],cnt,last,how))
