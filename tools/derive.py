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
# the halfway line. Nobody may stand in the top 4, which the game keeps clear
# for the head above the badge.
TOP=5; TOPDEP=89.0; STEP=2.0
def to_row(dep): return min(ROWS,max(TOP,int(round(1+(TOPDEP-dep)/STEP))))
def to_col(wid): return min(COLS,max(1,int(round(1+wid*(COLS-1)/100.0))))

def lanes(n):
    """Sofascore spreads a line evenly across the width."""
    return [min(COLS,max(1,int(round((i+0.5)*COLS/n+0.5)))) for i in range(n)]
def line_rows(nlines):
    """Lines evenly spread from the back line to the front line."""
    if nlines==1: return [21]
    return [int(round(35-(35-7)*i/(nlines-1))) for i in range(nlines)]

def build(pid, LOGS, AVG):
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
    rows=line_rows(len(sizes))
    cols=[lanes(sizes[li])[i] for (li,i,_,_) in slots]
    SIDE=sides(sizes, cols)
    out=[]
    for g,(li,i,num,played) in enumerate(slots):
        n=sizes[li]
        rk=rows[li]; ck=lanes(n)[i]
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
    AVG={}
    for pid,f in (('riera-a','riera-a_avg.json'),('flick-433','flick_avg.json'),
                  ('ferguson-4231','ferguson-4231_avg.json'),
                  ('ferguson-442-2008','ferguson-442-2008_avg.json')):
        try: AVG[pid]=json.load(open(f))
        except Exception: AVG[pid]=[]
    for pid in ('flick-433','riera-a','ferguson-4231'):
        b=build(pid,LOGS,AVG)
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
    """Who takes a wide position. The back line gives one out to each flank
       once it holds four, the front line once it holds three, and midfield
       once it holds four counted across all of its lines, because a 4-2-3-1
       has its wide pair in the second of them. The one midfield that cannot
       say which two are the outer ones is the box, two high and two low, and
       there nobody goes wide."""
    nl=len(sizes); out={}
    idx=[]; o=0
    for li,n in enumerate(sizes):
        idx.append(list(range(o,o+n))); o+=n
    for li,n in enumerate(sizes):
        role=role_of(li,nl)
        for k,g in enumerate(idx[li]): out[g]=(role,'C')
        if role=='def' and n>=4:
            out[idx[li][0]]=(role,'L'); out[idx[li][-1]]=(role,'R')
        if role=='att' and n>=3:
            out[idx[li][0]]=(role,'L'); out[idx[li][-1]]=(role,'R')
    mid=[g for li in range(nl) if role_of(li,nl)=='mid' for g in idx[li]]
    midsizes=[sizes[li] for li in range(nl) if role_of(li,nl)=='mid']
    box = len(midsizes)==2 and all(x==2 for x in midsizes)
    if len(mid)>=4 and not box:
        lo=min(mid,key=lambda g:cols[g]); hi=max(mid,key=lambda g:cols[g])
        out[lo]=('mid','L'); out[hi]=('mid','R')
    return out
ALL=['CF','SS','LWF','RWF','AMF','CMF','LMF','RMF','DMF','CB','LB','RB']
def pick_label(role,side,pts):
    """The kick-off slot takes the position its line and place call for. The
       other formation keeps that same position when the measured spot still
       allows it, and otherwise takes the nearest one that does. Only the
       central midfield chooses between AMF, DMF and CMF, and it chooses by
       whether the player stays in the upper band, the lower one, or crosses."""
    order=list(PREF[(role,side)])
    if role=='mid' and side=='C':
        rows=[r for r,_ in pts]
        if all(13<=r<=20 for r in rows): order=['AMF','CMF','SS','DMF']
        elif all(21<=r<=29 for r in rows): order=['DMF','CMF','SS','AMF']
        else: order=['CMF','AMF','DMF','SS']
    order+= [p for p in ALL if p not in order]
    kick=pts[0]
    lab_k=next((p for p in order if legal(p,*kick)), None)
    out=[]
    for r,c in pts:
        if lab_k and legal(lab_k,r,c): out.append(lab_k)
        else: out.append(next((p for p in order if legal(p,r,c)), None))
    return out, len(set(out))==1

def finish(pid,LOGS,AVG):
    b=build(pid,LOGS,AVG)
    if not b: return None
    nl=len(b['sizes']); res=[]
    fluid=any(s['meas'][0] is not None and s['meas']!=s['kick'] for s in b['slots'])
    for s in b['slots']:
        role,side=s['side']
        K=s['kick']; M=s['meas']
        if M[0] is None or M==K:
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
