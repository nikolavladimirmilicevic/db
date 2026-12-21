import json, collections, sys

# ---- the PES grid, exactly as Nikola read it off the game -------------------
ROWS=40                       # 1 = the attacking edge, 40 = the defensive edge
COLS=101                      # 1 = left touchline, 51 = middle, 101 = right
BAND={'CF':(1,7),'SS':(1,12),'LWF':(1,12),'RWF':(1,12),
      'AMF':(13,20),'CMF':(13,29),'LMF':(13,29),'RMF':(13,29),'DMF':(21,29),
      'CB':(30,40),'LB':(30,40),'RB':(30,40)}
SIDE_L=(1,17); CENTRE=(18,84); SIDE_R=(85,101)
def hzone(pos):
    if pos[0]=='L' and pos!='LWF' or pos in ('LWF','LMF','LB'): return SIDE_L
    if pos in ('RWF','RMF','RB'): return SIDE_R
    if pos in ('CF','AMF','DMF'): return CENTRE
    return (1,COLS)                      # SS, CMF, CB go anywhere
def legal(pos,r,c):
    lo,hi=BAND[pos]; xl,xh=hzone(pos)
    return lo<=r<=hi and xl<=c<=xh

# Sofascore depth 0..100 (own goal to opponent goal) onto the 40 positions.
# The grid does not run the length of the pitch. Read off the stripes, the
# first position sits just inside the second one and the fortieth about the
# middle of the tenth, and the halfway line falls exactly between the
# twentieth and the twenty-first. That makes one position two per cent of the
# pitch: the first is 89 from your own goal and the fortieth 11, with 20.5 on
# the halfway line. Position 1 is as high as a badge goes, and the game does
# let a forward be pushed all the way to it.
TOP=1; TOPDEP=89.0; STEP=2.0
def to_row(dep): return min(ROWS,max(TOP,int(round(1+(TOPDEP-dep)/STEP))))
def to_col(wid): return min(COLS,max(1,int(round(1+wid*(COLS-1)/100.0))))

# Both Sofascore graphics, the formation and the average positions, lay the
# eleven out on the team's own half, so a player drawn a given fraction of the
# way up that half stands the same fraction of the way up the whole pitch here.
# That reading is kept whole: the only thing done to it is to slide the set up
# or down the grid, which moves everybody by the same amount and so leaves
# every gap between them exactly as the drawing had it. The slide is the
# smallest one that lands the reading in the zones the game shows beside the
# pitch. At kick-off the line at the back belongs in the blue, the line in
# front in the red and everything between in the green. Among the average
# positions the two deepest men belong in the blue and the highest in the red.
FW=(1,12); MF=(13,29); DF=(30,40)
def fit(rows, want):
    """Move a reading onto the grid without disturbing what it says.

       The whole set is slid up or down by one amount, which leaves every gap
       between the eleven exactly as the drawing had it. Where no slide can
       reach the zones, because the drawing is packed into a shorter span than
       they allow, the set is also stretched about itself by the smallest
       factor that will do, which keeps every gap in proportion."""
    step = 0.0
    while step < 1.0:
        for a in ((1.0,) if step == 0 else (1.0 + step, 1.0 - step)):
            lo = max(l - a * rows[i] for i, (l, h) in want)
            hi = min(h - a * rows[i] for i, (l, h) in want)
            if lo > hi:
                continue
            # the least movement that works: the shift nearest to none at all
            cands = sorted({int(lo + 0.999), int(hi), 0, round(lo), round(hi)},
                           key=abs)
            for b in cands:
                if not lo - 1e-9 <= b <= hi + 1e-9:
                    continue
                out = [int(round(a * r + b)) for r in rows]
                if all(l <= out[i] <= h for i, (l, h) in want):
                    return [min(40, max(1, r)) for r in out], a, b
        step += 0.005
    return None, None, None

def kick_rows(dep):
    rows = [to_row(d) for d in dep]
    n = len(rows)
    want = [(0, DF), (n - 1, FW)] + [(i, MF) for i in range(1, n - 1)]
    out, a, b = fit(rows, want)
    if out is None:
        raise RuntimeError('nothing puts %s in its zones' % rows)
    return out

def meas_rows(rows):
    """The average positions: the two deepest belong in the blue zone and the
       highest in the red."""
    order = sorted(range(len(rows)), key=lambda i: rows[i])
    want = [(order[-1], DF), (order[-2], DF), (order[0], FW)]
    out, a, b = fit(rows, want)
    if out is None:
        raise RuntimeError('nothing puts %s in its zones' % rows)
    return out, (a, b)
def kick_cols(wid): return [to_col(w) for w in wid]

def build(pid, LOGS, AVG, KICK=None):
    L=LOGS[pid]; ms=L['matches']
    SQ={int(k):v for k,v in L['squad'].items()}
    forms={}
    for m in ms:
        f=m.get('form') or '-'.join(str(len(l)) for l in m['xi'][1:])
        forms[m['d']]=f
    c=collections.Counter(f for f in forms.values() if f)
    if not c: return None
    best=max(c.values()); tied=[f for f,n in c.items() if n==best]
    shape=max(tied, key=lambda f: max(d for d,ff in forms.items() if ff==f))
    dates=sorted([d for d,f in forms.items() if f==shape], reverse=True)
    sizes=[int(x) for x in shape.split('-')]
    by={m['d']:m for m in ms}
    # the player who started most often in each slot, ties to the more recent
    slots=[]
    for li,n in enumerate(sizes):
        for i in range(n):
            cnt=collections.Counter(); last={}
            for d in dates:
                xi=by[d]['xi']
                if len(xi)-1!=len(sizes) or len(xi[li+1])!=n: continue
                num=xi[li+1][i]; cnt[num]+=1; last.setdefault(num,d)
            if not cnt: slots.append((li,i,None,[])); continue
            top=max(cnt.values()); cand=[k for k,v in cnt.items() if v==top]
            pick=max(cand, key=lambda k: last[k])
            played=[d for d in dates if len(by[d]['xi'])-1==len(sizes)
                    and len(by[d]['xi'][li+1])==n and by[d]['xi'][li+1][i]==pick]
            slots.append((li,i,pick,played))
    K=(KICK or {}).get(pid)
    if not K or K['shape']!=shape:
        raise RuntimeError('no kick-off reading for %s in %s'%(pid,shape))
    rows=kick_rows(K['dep'])
    lanes=[kick_cols(w) for w in K['wid']]
    cols=[lanes[li][i] for (li,i,_,_) in slots]
    SIDE=sides(sizes, cols)
    out=[]
    for g,(li,i,num,played) in enumerate(slots):
        n=sizes[li]
        rk=rows[li]; ck=lanes[li][i]
        avg=[a for a in AVG.get(pid,[]) if a['n']==num and a['d'] in played]
        if avg:
            dep=sum(a['dep'] for a in avg)/len(avg); wid=sum(a['wid'] for a in avg)/len(avg)
            rm,cm=to_row(dep),to_col(wid)
        else:
            rm=cm=None
        out.append({'line':li,'idx':i,'n':n,'num':num,'name':SQ.get(num,'?'),
                    'side':SIDE[g],'kick':(rk,ck),'meas':(rm,cm),'nmatch':len(avg),'played':played})
    return {'shape':shape,'dates':dates,'slots':out,'sizes':sizes}

if __name__=='__main__':
    LOGS=json.load(open('match_logs.json'))
    KICK=json.load(open('kickoff.json'))
    AVG={}
    for pid,f in (('riera-a','riera-a_avg.json'),('flick-433','flick_avg.json'),
                  ('ferguson-4231','ferguson-4231_avg.json'),
                  ('ferguson-442-2008','ferguson-442-2008_avg.json')):
        try: AVG[pid]=json.load(open(f))
        except Exception: AVG[pid]=[]
    for pid in ('flick-433','riera-a','ferguson-4231'):
        b=build(pid,LOGS,AVG,KICK)
        print('== %s   %s   from %d matches'%(pid,b['shape'],len(b['dates'])))
        for s in b['slots']:
            k='row %2d col %3d'%s['kick']
            m='no graphic' if s['meas'][0] is None else 'row %2d col %3d  (n=%d)'%(s['meas'][0],s['meas'][1],s['nmatch'])
            print('   line%d.%d  %-13s kick-off %s   measured %s'%(s['line'],s['idx'],s['name'],k,m))
        print()

PREF={('att','L'):['LWF','SS','AMF','CMF','LMF'],
      ('att','C'):['CF','SS','AMF','CMF'],
      ('att','R'):['RWF','SS','AMF','CMF','RMF'],
      ('mid','L'):['LMF','CMF','AMF','DMF','SS'],
      ('mid','C'):['AMF','DMF','CMF','SS'],
      ('mid','R'):['RMF','CMF','AMF','DMF','SS'],
      ('def','L'):['LB','CB','LMF','CMF'],
      ('def','C'):['CB','DMF','CMF'],
      ('def','R'):['RB','CB','RMF','CMF']}
def role_of(li,nlines): return 'def' if li==0 else ('att' if li==nlines-1 else 'mid')
def sides(sizes, cols):
    """Who takes a wide position, decided by lanes across the width rather
       than by how many players a line holds, counting every line of the unit
       together. Defence and midfield: four or more lanes and the outermost
       two go wide, three or fewer and everything is central. Attack: three or
       more lanes and the outermost two are wingers, two or fewer and they are
       central. A box midfield, two high and two low, sits on two lanes and so
       stays central without a rule of its own."""
    nl=len(sizes); out={}
    idx=[]; o=0
    for li,n in enumerate(sizes):
        idx.append(list(range(o,o+n))); o+=n
    for li,n in enumerate(sizes):
        for g in idx[li]: out[g]=(role_of(li,nl),'C')
    for role,need in (('def',4),('mid',4),('att',3)):
        grp=[g for li in range(nl) if role_of(li,nl)==role for g in idx[li]]
        if not grp or len(set(cols[g] for g in grp))<need: continue
        lo=min(grp,key=lambda g:cols[g]); hi=max(grp,key=lambda g:cols[g])
        out[lo]=(role,'L'); out[hi]=(role,'R')
    return out
ALL=['CF','SS','LWF','RWF','AMF','CMF','LMF','RMF','DMF','CB','LB','RB']
def pick_label(role,side,pts):
    """The kick-off slot takes the position its line and place call for. The
       other formation keeps that same position when the measured spot still
       allows it, and otherwise takes the nearest one that does. Only the
       central midfield chooses between AMF, DMF and CMF, and it chooses by
       whether the player stays in the upper band, the lower one, or crosses."""
    order=list(PREF[(role,side)])
    # The halfway line sits between 20 and 21, so the upper half is 1 to 20
    # and the lower 21 to 40. That is the test, not the AMF or DMF band: a
    # player can be in the upper half and still too high to be an AMF, and he
    # then takes the nearest position that is legal where he stands.
    if role=='mid' and side=='C':
        rows=[r for r,_ in pts]
        if all(r<=20 for r in rows): order=['AMF','CMF','SS','DMF']
        elif all(r>=21 for r in rows): order=['DMF','CMF','SS','AMF']
        else: order=['CMF','AMF','DMF','SS']
    # A centre-forward is a CF only where every formation leaves him inside
    # the 1 to 7 the game allows one; anywhere lower and he is an SS.
    if role=='att' and side=='C' and not all(r<=BAND['CF'][1] for r,_ in pts):
        order=['SS','CF','AMF','CMF']
    order+= [p for p in ALL if p not in order]
    kick=pts[0]
    lab_k=next((p for p in order if legal(p,*kick)), None)
    out=[]
    for r,c in pts:
        if lab_k and legal(lab_k,r,c): out.append(lab_k)
        else: out.append(next((p for p in order if legal(p,r,c)), None))
    return out, len(set(out))==1

def finish(pid,LOGS,AVG,KICK=None):
    b=build(pid,LOGS,AVG,KICK)
    if not b: return None
    nl=len(b['sizes']); res=[]
    fluid=any(s['meas'][0] is not None and s['meas']!=s['kick'] for s in b['slots'])
    for s in b['slots']:
        role,side=s['side']
        K=s['kick']; M=s['meas']
        # The gap up the pitch is what says which phase a measurement belongs
        # to, so when there is no gap there is no phase: he keeps his kick-off
        # spot in both, and the sideways reading is dropped.
        if M[0] is None or M[0]==K[0]:
            att=dfn=K; pts=[K]
        elif M[0]<K[0]:            # measured further forward -> that is the on-ball shape
            att,dfn=M,K; pts=[K,M]
        else:
            att,dfn=K,M; pts=[K,M]
        lab,same=pick_label(role,side,pts)
        m={p:l for p,l in zip(pts,lab)}
        lk=m[K]; la=m[att]; ld=m[dfn]
        res.append({'name':s['name'],'num':s['num'],'role':role,'side':side,'n':s['nmatch'],
                    'kick':(lk,)+K,'att':(la,)+att,'def':(ld,)+dfn,'moves':pts!=[K]})
    return {'shape':b['shape'],'dates':b['dates'],'fluid':fluid,'players':res}
