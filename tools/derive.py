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
# The grid does not run the length of the pitch. It is measured on the online
# meta's own Game Plan screen: its forwards stand on position 3, which is
# 14.90 per cent of the pitch from the far goal line, and its back four on
# position 35, which is 78.20. One position is therefore 1.978 per cent of the
# pitch, position 1 lies 89.06 from your own goal and position 40 lies 11.91,
# and the halfway line falls between the twentieth and the twenty-first.
TOP=1; TOPDEP=89.05625; STEP=1.978125
def to_row(dep): return min(ROWS,max(TOP,int(round(1+(TOPDEP-dep)/STEP))))
# Across, the grid stops short of both touchlines in the same way. Two Edit
# Position screens, one of them with a man at each end of the grid, put column
# 1 on 7.5 per cent of the width and column 101 on 92.5, so a column is worth
# 0.85 per cent of it.
LEFTW=7.5; COLW=0.85
def to_col(wid): return min(COLS,max(1,int(round(1+(wid-LEFTW)/COLW))))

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
# Two formations are laid on the grid, each on its own reading and each the
# same way: the man furthest forward stands on 5 and the second deepest on 33,
# which is where the game's own formations put their front man and their back
# line, and everyone else falls between the two in the proportions the graphic
# drew. A single man deeper than that second one keeps his proportion as well
# and so lands below 33. The first of the two is the kick-off, off the
# formation graphic. The second is the real shape, off the average positions,
# and across the width it is stretched so that its widest man on each side
# stands exactly where the widest man on that side stands at kick-off.
# The two fluid formations are then not laid out at all. Every man is compared
# with himself: where his real height is above his kick-off slot the ball-side
# formation takes his real spot, where it is below the off-the-ball one does,
# and the other keeps his kick-off spot.
TOPAT, BACKAT = 5, 33
def anchor_on(rows):
    """The straight line that the kick-off formation fixes.

       Nikola's rule, edge by edge. In front, and on the left and the right,
       the outermost man goes where the kick-off's outermost man stands. At
       the back he does not: there the SECOND deepest goes on the kick-off's
       back line, 33, so one man may stand behind it. A side that leaves a
       sweeper behind its line really does that, and pinning the deepest man
       to the line would hide it; the second deepest is the one that says
       where the line itself is. Everyone else falls in proportion between
       the two ends. Across the width `real_cols` takes the outermost on each
       side, as the rule says.

       It hands back both the position a reading lands on and the exact place
       it fell before rounding. Two men can round to the same position while
       one of them is really the deeper, and where the game's minimums have to
       choose between them it is the deeper one that must give way, not
       whichever happens to come first in the list."""
    hi = min(rows)
    lo = sorted(rows)[-2]
    k = 0.0 if lo <= hi else float(BACKAT - TOPAT) / (lo - hi)
    exact = lambda r: TOPAT + (r - hi) * k
    return (lambda r: min(40, max(1, int(round(exact(r)))))), exact

MFZONE = (13, 29)
def kick_rows(dep, lay=None):
    """The kick-off lines. Every line the drawing puts between the back one
       and the front one belongs to the midfield, so where the proportions
       land one of them outside the green zone it is held at the edge of it."""
    rows = [to_row(d) for d in dep]
    if lay is None:
        return rows
    out = [lay(r) for r in rows]
    for li in range(1, len(out) - 1):
        out[li] = min(MFZONE[1], max(MFZONE[0], out[li]))
    return out
def kick_cols(wid): return [to_col(w) for w in wid]

def real_cols(wid, kcols):
    """The real shape across the width: its widest man on each side is put
       where the widest man on that side stands at kick-off."""
    lo, hi = min(wid), max(wid)
    a, b = min(kcols), max(kcols)
    if hi <= lo:
        return [int(round((a + b) / 2.0)) for _ in wid]
    g = float(b - a) / (hi - lo)
    return [min(COLS, max(1, int(round(a + (w - lo) * g)))) for w in wid]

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

# A man who stands wide stays wide and a man who stands central stays
# central. Where the position his line calls for is not legal where he has
# moved to, the next one tried is the other position on his own side, and only
# once his side is exhausted does he cross into the middle. The same holds the
# other way: a central man works down the central positions and never takes a
# flank.
PREF={('att','L'):['LWF','LMF','SS','AMF','CMF'],
      ('att','C'):['CF','SS','AMF','CMF','DMF','CB'],
      ('att','R'):['RWF','RMF','SS','AMF','CMF'],
      ('mid','L'):['LMF','LWF','LB','CMF','AMF','DMF','SS'],
      ('mid','C'):['AMF','DMF','CMF','SS','CF','CB'],
      ('mid','R'):['RMF','RWF','RB','CMF','AMF','DMF','SS'],
      ('def','L'):['LB','LMF','LWF','CB','CMF'],
      ('def','C'):['CB','DMF','CMF','AMF','SS','CF'],
      ('def','R'):['RB','RMF','RWF','CB','CMF']}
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
        if all(r<=20 for r in rows): order=['AMF','CMF','SS','CF','DMF','CB']
        elif all(r>=21 for r in rows): order=['DMF','CMF','CB','SS','AMF']
        else: order=['CMF','AMF','DMF','SS','CF','CB']
    # A centre-forward is a CF only where every formation leaves him inside
    # the 1 to 7 the game allows one; anywhere lower and he is an SS.
    if role=='att' and side=='C' and not all(r<=BAND['CF'][1] for r,_ in pts):
        order=['SS','CF','AMF','CMF','DMF','CB']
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
