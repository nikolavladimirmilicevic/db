# -*- coding: utf-8 -*-
"""A plan from zero. Written against the rules as stated, not reusing derive.py,
   so that agreeing with the published plan means something."""
import json, re, io, collections

import os, sys
# Beside this file, wherever it has been cloned: the three absolute paths
# this began with were the machine it was written on, and on a GitHub
# runner every one of them was a file that is not there.
HERE=os.path.dirname(os.path.abspath(__file__))
def beside(name): return os.path.join(HERE, name)
PID=sys.argv[1] if len(sys.argv)>1 else 'riera-a'
R=json.load(open(beside('match_logs.json')))[PID]
AVG=json.load(open(beside('%s_avg.json'%PID)))
BASE={int(k):v for k,v in R['squad'].items()}; MS=R['matches']
# A club keeps its numbers all season; a national side hands them out again
# every camp, so the man, not the number, is the identity. Where a match
# carries its own number-to-name map it wins over the window's standing one.
def who(d, num):
    return {**BASE, **{int(k): v for k, v in by0[d].get('sq', {}).items()}}[num]
by0={m['d']: m for m in MS}
SQ={v: v for v in BASE.values()}
for _m in MS:
    for _v in _m.get('sq', {}).values(): SQ[_v]=_v
BAND={'CF':(1,7),'SS':(1,12),'LWF':(1,12),'RWF':(1,12),'AMF':(13,20),
      'CMF':(13,29),'LMF':(13,29),'RMF':(13,29),'DMF':(21,29),
      'CB':(30,40),'LB':(30,40),'RB':(30,40)}
def lane(p):
    if p in ('LB','LMF','LWF'): return (1,17)
    if p in ('RB','RMF','RWF'): return (85,101)
    if p in ('CF','AMF','DMF'): return (18,84)
    return (1,101)
ok=lambda p,r,c:(BAND[p][0]<=r<=BAND[p][1] and lane(p)[0]<=c<=lane(p)[1])

# 1 shape
cnt=collections.Counter(m['form'] for m in MS); top=max(cnt.values())
shape=max([f for f,n in cnt.items() if n==top],
          key=lambda f:max(m['d'] for m in MS if m['form']==f))
dates=sorted([m['d'] for m in MS if m['form']==shape], reverse=True)
by={m['d']:m for m in MS}; sizes=[int(x) for x in shape.split('-')]
print('shape',shape,cnt.most_common()); print('dates',dates)

# 2 eleven
S=[(li,i) for li,n in enumerate([1]+sizes) for i in range(n)]
H={s:collections.Counter() for s in S}; LAST={s:{} for s in S}
for s in S:
    for d in dates:
        n=who(d, by[d]['xi'][s[0]][s[1]]); H[s][n]+=1; LAST[s].setdefault(n,d)
LH={}; LL={}
for li,n in enumerate([1]+sizes):
    LH[li]=collections.Counter(); LL[li]={}
    for d in dates:
        for num in by[d]['xi'][li]:
            num=who(d,num); LH[li][num]+=1; LL[li].setdefault(num,d)
asg={}; used=set()
claims=sorted(((H[s][n],LAST[s][n],s,n) for s in S for n in H[s]),
              key=lambda t:(t[0],t[1]), reverse=True)
for c,l,s,n in claims:
    if s in asg or n in used: continue
    asg[s]=n; used.add(n)
for s in S:
    if s in asg: continue
    free={k:v for k,v in LH[s[0]].items() if k not in used}
    n=max(free, key=lambda k:(free[k], LL[s[0]][k])); asg[s]=n; used.add(n)
    print('  fallback: slot',s,'->',SQ[n],'from the line')
assert len(used)==11

# 3 kick-off
nl=len(sizes)
KK=json.load(open(beside('kickoff.json')))[PID]
assert KK['shape']==shape, (KK['shape'], shape)
R=KK['raw']
# Every graphic of one shape is the same drawing, so one that could not be
# read is dropped rather than guessed at: the readings must come from the
# shape's own matches, but need not be all of them.
assert set(x['d'] for x in R) <= set(dates), (sorted(x['d'] for x in R), sorted(dates))
assert R, 'no kick-off graphic was read at all'
print('kick-off from %d of the %d %s graphics' % (len(R), len(dates), shape))
# every graphic of one formation is the same drawing: average, then fold
D=[sum(x['lines'][li+1][0][0] for x in R)/len(R) for li in range(nl)]
W=[]
for li in range(nl):
    n=sizes[li]
    w=[sum(x['lines'][li+1][i][1] for x in R)/len(R) for i in range(n)]
    W.append([(w[i]+100.0-w[n-1-i])/2.0 for i in range(n)])
# the ten in front of the keeper stretch across the grid, 35 at the back, 5 up
to_row=lambda d: min(40,max(1,round(1+(89.05625-d)/1.978125)))
_krw=[to_row(D[li]) for li in range(nl)]
def _line(rows):
    # front, left and right take the outermost man; the back takes the second
    # deepest, so a man may stand behind the kick-off's own back line
    hi=min(rows); sec=sorted(rows)[-2]
    g=0.0 if sec<=hi else 28.0/(sec-hi)
    e=lambda r: 5+(r-hi)*g
    return (lambda r: min(40,max(1,int(round(e(r)))))), e
_kl,_ke=_line([_krw[li] for li,n in enumerate(sizes) for _ in range(n)])
krow=[_kl(r) for r in _krw]
# every line between the back one and the front one is a midfield line
for _li in range(1,nl-1): krow[_li]=min(29,max(13,krow[_li]))
OUT=[(li,i) for li,n in enumerate(sizes) for i in range(n)]
kick={(li,i):(krow[li],min(101,max(1,round(1+(W[li][i]-7.5)/0.85)))) for li,i in OUT}

# 4 measurement and phases
# column 1 sits on 7.5 per cent of the width and column 101 on 92.5
to_col=lambda w: min(101,max(1,round(1+(w-7.5)/0.85)))
# A man is read against his own match's outfield mean before the matches are
# averaged, so that how high the side stood that day does not pass for where
# he stands in the shape; the window's own mean is added back afterwards.
_gk={d: who(d, by[d]['xi'][0][0]) for d in dates}
_men={d: [x for x in AVG if x['d']==d and x['name']!=_gk[d]] for d in dates}
MATCHDEP={d: sum(x['dep'] for x in v)/len(v) for d,v in _men.items()}
MATCHWID={d: sum(x['wid'] for x in v)/len(v) for d,v in _men.items()}
GLOBDEP=sum(MATCHDEP.values())/len(MATCHDEP)
GLOBWID=sum(MATCHWID.values())/len(MATCHWID)
meas={}; mdep={}; mwid={}
for li,i in OUT:
    num=asg[(li+1,i)]
    mine=[(d,num) for d in dates if who(d, by[d]['xi'][li+1][i])==num]
    src=mine if mine else [(d,who(d, by[d]['xi'][li+1][i])) for d in dates]
    a=[x for x in AVG for d,nn in src if x['d']==d and x['name']==nn]
    mdep[(li,i)]=sum(x['dep']-MATCHDEP[x['d']] for x in a)/len(a)+GLOBDEP
    mwid[(li,i)]=sum(x['wid']-MATCHWID[x['d']] for x in a)/len(a)+GLOBWID
    meas[(li,i)]=(None, to_col(sum(x['wid'] for x in a)/len(a)), len(a), bool(mine))
# The average-positions graphic covers the whole pitch, so every man goes
# exactly where it drew him, translated into the proportions of the PES
# pitch: no anchoring onto the kick-off's outermost men and no stretching
# across onto its widest. Only the kick-off itself is still pinned.
_mrw={k:to_row(mdep[k]) for k in OUT}
_mex={k: 1+(89.05625-mdep[k])/1.978125 for k in OUT}
for k in OUT:
    meas[k]=(_mrw[k], to_col(mwid[k]))+meas[k][2:]
att={}; dfn={}
for k in OUT:
    K=kick[k]; M=meas[k][:2]
    if M[0]==K[0]: att[k]=dfn[k]=K   # no gap up the pitch means no phase
    elif M[0]<K[0]: att[k],dfn[k]=M,K
    else: att[k],dfn[k]=K,M
EX={}
for _nm,_d in (('b',kick),('a',att),('d',dfn)):
    for k in OUT: EX[(_nm,k)]=(_ke(_krw[k[0]]) if _d[k]==kick[k] else _mex[k])

# 5 wide or central, by lanes
role=lambda li:'def' if li==0 else ('att' if li==nl-1 else 'mid')
side={k:'C' for k in OUT}
for r,need in (('def',4),('mid',4),('att',3)):
    grp=[k for k in OUT if role(k[0])==r]
    if grp and len(set(kick[k][1] for k in grp))>=need:
        side[min(grp,key=lambda k:kick[k][1])]='L'
        side[max(grp,key=lambda k:kick[k][1])]='R'

# 6 labels
def label(k):
    r=role(k[0]); s=side[k]; pts=[kick[k],att[k],dfn[k]]; rows=[p[0] for p in pts]
    if r=='def': order=['CB','DMF','CMF','AMF','SS','CF'] if s=='C' else (['LB','LMF','LWF','CB','CMF'] if s=='L' else ['RB','RMF','RWF','CB','CMF'])
    elif r=='mid':
        if s=='C':
            order=['AMF','CMF','SS','CF','DMF','CB'] if all(x<=20 for x in rows) else (
                   ['DMF','CMF','CB','SS','AMF'] if all(x>=21 for x in rows) else ['CMF','AMF','DMF','SS','CF','CB'])
        else: order=(['LMF','LWF','LB','CMF','AMF','DMF','SS'] if s=='L' else ['RMF','RWF','RB','CMF','AMF','DMF','SS'])
    else:
        if s=='C': order=['CF','SS','AMF','CMF','DMF','CB']
        else: order=(['LWF','LMF','SS','AMF','CMF'] if s=='L' else ['RWF','RMF','SS','AMF','CMF'])
    order=order+[p for p in BAND if p not in order]
    lk=next(p for p in order if ok(p,*kick[k]))
    out={}
    for key,P in (('b',kick[k]),('a',att[k]),('d',dfn[k])):
        out[key]=lk if ok(lk,*P) else next(p for p in order if ok(p,*P))
    return out
L={k:label(k) for k in OUT}
P={k:{'b':list(kick[k]),'a':list(att[k]),'d':list(dfn[k])} for k in OUT}

# the front line of the kick-off is named by how many stand in it: one is a
# centre-forward, two are central with the deeper of the pair the second
# striker, three are a centre-forward between two wingers
front=sorted([k for k in OUT if k[0]==nl-1], key=lambda k: kick[k][1])
nf=len(front)
if nf in (1,2,3):
    if nf==1: fl={front[0]:'CF'}
    elif nf==2:
        dp=min(front,key=lambda k: mdep[k])
        fl={k:('SS' if k==dp else 'CF') for k in front}
    else: fl={front[0]:'LWF',front[1]:'CF',front[2]:'RWF'}
    # the graphic draws any three-man line on the same three widths, so its
    # wingers land just inside the lane the game keeps for a winger; the name
    # is the measurement and the width is the schematic, so the winger moves
    # out to the edge of his lane rather than losing the name
    for k,name in fl.items():
        lo,hi=BAND[name]
        if not lo<=kick[k][0]<=hi: continue
        xl,xh=lane(name); col=min(xh,max(xl,kick[k][1])); was=list(kick[k])
        old=L[k]['b']; L[k]['b']=name
        kick[k]=(kick[k][0],col); P[k]['b']=[kick[k][0],col]
        for key in 'ad':
            if P[k][key]==was and L[k][key]==old:
                L[k][key]=name; P[k][key]=[P[k][key][0],col]
            # the other formation keeps the position the front line gave him
            # wherever the spot he was measured at still allows it
            elif ok(name,*P[k][key]): L[k][key]=name

# which halves a man stands in across the three formations decides his
# midfield position: AMF runs 13 to 20, which is the opposition half, DMF 21
# to 29, which is his own, and CMF, LMF and RMF the whole way from 13 to 29,
# saying nothing about which half. The name only changes where the game allows
# it on that spot, which keeps a wide man wide, since AMF and DMF may only
# stand between columns 18 and 84
for k in P:
    rows=[P[k][x][0] for x in 'bad']
    want='AMF' if max(rows)<=20 else 'DMF' if min(rows)>20 else 'CMF'
    src=('AMF','DMF') if want=='CMF' else ('CMF','LMF','RMF')
    for x in 'bad':
        if L[k][x] in src and ok(want,*P[k][x]): L[k][x]=want

# 7 PES minimums
DEF={'CB','LB','RB'}; FWD={'CF','SS','LWF','RWF'}
ln=lambda c:'L' if c<=17 else ('R' if c>=85 else 'C')
for key in 'bad':
    for k in sorted(OUT,key=lambda k:-EX[(key,k)]):
        if sum(1 for q in OUT if L[q][key] in DEF)>=2: break
        if L[k][key] in DEF: continue
        s=ln(P[k][key][1]); L[k][key]='LB' if s=='L' else 'RB' if s=='R' else 'CB'
        P[k][key][0]=max(BAND['CB'][0],P[k][key][0])
    if not any(L[k][key] in FWD for k in OUT):
        # the game wants at least one forward: the highest man becomes one,
        # pulled up into the band a forward is allowed to stand in
        k=min(OUT,key=lambda k:EX[(key,k)]); s=ln(P[k][key][1])
        nr=min(BAND['SS'][1],max(1,P[k][key][0])); P[k][key][0]=nr
        L[k][key]='LWF' if s=='L' else 'RWF' if s=='R' else ('CF' if nr<=7 else 'SS')
    assert any(L[k][key] in FWD for k in OUT), 'no forward in '+key
    assert any(L[k][key] not in DEF|FWD for k in OUT), 'no midfielder in '+key
    # never two men on one flank position: the higher of the pair goes up a
    # band, the deeper one down, whichever is the shorter legal move
    for chain in (('LWF','LMF','LB'), ('RWF','RMF','RB')):
        for pos in chain:
            while True:
                men=[k for k in OUT if L[k][key]==pos]
                if len(men)<2: break
                men.sort(key=lambda k:P[k][key][0])
                i=chain.index(pos); mv=[]
                if i>0:
                    k=men[0]; mv.append((abs(P[k][key][0]-BAND[chain[i-1]][1]),k,
                                         chain[i-1],BAND[chain[i-1]][1]))
                if i+1<len(chain):
                    k=men[-1]; mv.append((abs(BAND[chain[i+1]][0]-P[k][key][0]),k,
                                          chain[i+1],BAND[chain[i+1]][0]))
                mv=[m for m in mv if ok(m[2],m[3],P[m[1]][key][1])]
                # the man holding his kick-off position stays; the one who
                # arrives in this shape is the one who moves
                held={k:(key=='b' or (att[k]==kick[k] if key=='a' else dfn[k]==kick[k]))
                      for k in OUT}
                arr=[m for m in mv if not held[m[1]]]
                if arr: mv=arr
                if not mv: break
                _,k,np_,nr=min(mv); L[k][key]=np_; P[k][key][0]=nr

# 8 the man on his kick-off spot was there first and never moves; the one who
# arrives takes the nearest place the game allows, a position up the pitch
# counting as worth the thirteen columns that match the five up it
HELD={k:{'b':True,'a':att[k]==kick[k],'d':dfn[k]==kick[k]} for k in OUT}
for key in 'bad':
    done=[tuple(P[k][key]) for k in OUT if HELD[k][key]]
    free=lambda r,c: all(abs(c-pc)>=13 or abs(r-pr)>=5 for pr,pc in done)
    for k in OUT:
        if HELD[k][key]:
            continue
        r0,c0=P[k][key]
        if not free(r0,c0):
            best=None
            for dr in range(-14,15):
                r=r0+dr
                if not 1<=r<=40: continue
                for dc in range(-60,61):
                    c=c0+dc
                    if not 1<=c<=101 or not free(r,c): continue
                    if not ok(L[k][key],r,c): continue
                    d=(dr*13.0/5)**2+dc*dc
                    if best is None or d<best[0]: best=(d,r,c)
            if best: P[k][key]=[best[1],best[2]]
        done.append(tuple(P[k][key]))
for key in 'bad':
    for prio in (True,False):
        for _ in range(300):
            moved=False
            for i,a in enumerate(OUT):
                for b in OUT[i+1:]:
                    A,B=P[a][key],P[b][key]
                    if abs(A[1]-B[1])<13 and abs(A[0]-B[0])<5:
                        need=13-abs(A[1]-B[1]); lo,hi=(a,b) if A[1]<=B[1] else (b,a)
                        x,y=P[lo][key],P[hi][key]
                        hl=HELD[lo][key] and prio; hh=HELD[hi][key] and prio
                        if hl and not hh: na,nb=x[1],min(101,x[1]+13)
                        elif hh and not hl: na,nb=max(1,y[1]-13),y[1]
                        else:
                            na=max(1,x[1]-need//2); nb=min(101,y[1]+need-need//2)
                        if nb-na<13:
                            if na>13: na=nb-13
                            else: nb=na+13
                        P[lo][key][1]=na; P[hi][key][1]=nb; moved=True
            if not moved: break
        if not moved: break
for key in 'bad':
    for i,a in enumerate(OUT):
        assert ok(L[a][key],*P[a][key]), (a,key,L[a][key],P[a][key])
        for b in OUT[i+1:]:
            assert not(abs(P[a][key][1]-P[b][key][1])<13 and abs(P[a][key][0]-P[b][key][0])<5)

# keeper
gk=collections.Counter(); gl={}
for d in dates: n=who(d, by[d]['xi'][0][0]); gk[n]+=1; gl.setdefault(n,d)
t=max(gk.values()); GK=SQ[max([k for k,v in gk.items() if v==t], key=lambda k:gl[k])]
mine=[(SQ[asg[(li+1,i)]], L[(li,i)], P[(li,i)], meas[(li,i)]) for li,i in OUT]
print('\nkeeper', GK)
for n,l,p,m in mine:
    print(' %-12s %-4s %2d/%3d | %-4s %2d/%3d | %-4s %2d/%3d   meas row %2d col %3d n=%d%s'%(
      n,l['b'],p['b'][0],p['b'][1],l['a'],p['a'][0],p['a'][1],l['d'],p['d'][0],p['d'][1],
      m[0],m[1],m[2],'' if m[3] else ' (slot average)'))

# 9 compare with what is published
# The plans live in tactics.js beside the page now, not in it.
import os.path as _op
_root=_op.dirname(_op.dirname(_op.abspath(__file__)))
t=io.open(_op.join(_root,'tactics.js'),encoding='utf-8').read()
blk=re.search(r"\{id:'"+PID+r"'.*?\]\},\n", t, re.S).group(0)
pub=re.findall(r"P\('([^']+)','[^']*',\[(.*?)\]\s*,\s*\[(.*?)\],\s*\[(.*?)\]\)", blk)
pub=[(n,)+tuple(tuple(x.strip().strip("'") for x in g.split(',')) for g in (b,a,d)) for n,b,a,d in pub]
print('\npublished keeper:', pub[0][0], pub[0][1])
bad=0
if pub[0][0]!=GK: print('MISMATCH keeper', pub[0][0], GK); bad+=1
for (n,l,p,_),q in zip(mine,pub[1:]):
    want=[(l['b'],)+tuple(map(str,p['b'])),(l['a'],)+tuple(map(str,p['a'])),(l['d'],)+tuple(map(str,p['d']))]
    if n!=q[0] or [tuple(x) for x in q[1:]]!=want:
        print('MISMATCH',n,q[1:],'vs',want); bad+=1
print('\nmismatches:',bad)

# 10 the stats block
res=[m['res'] for m in MS]
print('record', collections.Counter(r[-1] for r in res).most_common(),
      'goals', sum(int(m['res'].split('-')[0]) for m in MS), 'to',
      sum(int(m['res'].split('-')[1].split()[0]) for m in MS))
avg=lambda k: (sum(m['st'][k] for m in MS)/float(len(MS))
               if all(k in m['st'] for m in MS) else None)
# 2008 Sofascore pages carry no expected goals, so those two can be absent
out=['possession %.1f'%avg('pos'), 'shots %.1f'%avg('sh'), 'against %.1f'%avg('sha')]
if avg('xg') is not None: out[1:1]=['xG %.2f'%avg('xg'), 'xGA %.2f'%avg('xga')]
print(' '.join(out))
