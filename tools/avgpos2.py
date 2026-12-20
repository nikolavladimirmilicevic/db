import cv2, numpy as np, pytesseract

def pitches(img):
    """Every plausible pitch rectangle: a pair of long bright vertical lines
       200-400px apart, sharing a long vertical run."""
    g=cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); bw=(g>105).astype(np.uint8)
    H,W=bw.shape; cs=bw.sum(axis=0)
    xs=[x for x in range(W) if cs[x]>200]
    if not xs: return []
    groups=[];cur=[xs[0]]
    for x in xs[1:]:
        if x-cur[-1]<=3: cur.append(x)
        else: groups.append(cur); cur=[x]
    groups.append(cur)
    edges=[int(np.mean(q)) for q in groups]
    def run(x):
        col=np.where(bw[:,x]>0)[0]
        if len(col)==0: return (0,0)
        runs=[];s=col[0];p=col[0]
        for v in col[1:]:
            if v<=p+2: p=v
            else: runs.append((s,p)); s=v; p=v
        runs.append((s,p)); return max(runs,key=lambda r:r[1]-r[0])
    out=[]
    for i in range(len(edges)):
        for j in range(i+1,len(edges)):
            x0,x1=edges[i],edges[j]
            if not (200 < x1-x0 < 400): continue
            a0,a1=run(x0); b0,b1=run(x1)
            if a1-a0<250 or b1-b0<250: continue
            y0,y1=max(a0,b0),min(a1,b1)
            if y1-y0<250: continue
            out.append((x0,y0,x1,y1))
    # A football pitch drawn to scale is 68 by 105, so width over height is
    # about 0.648. Several pairs of bright verticals can bracket a region of
    # the right height, including one that spans from one pitch to the next,
    # so the shape is what tells the real pitch from the accident. Rank by how
    # close the aspect is and only then drop overlapping duplicates.
    out.sort(key=lambda r: abs((r[2]-r[0])/float(r[3]-r[1]) - 0.648))
    keep=[]
    for r in out:
        if all(abs(r[0]-k[0])>40 and abs(r[2]-k[2])>40 for k in keep): keep.append(r)
    return keep

def _circles(g):
    for p2 in (16,14,18,12,20,22):
        c=cv2.HoughCircles(g, cv2.HOUGH_GRADIENT, dp=1, minDist=14, param1=90,
                           param2=p2, minRadius=9, maxRadius=17)
        if c is not None and len(c[0])==11: return c
    return None

def _flat(P, c):
    """Average-position dots are one flat colour with a number on them;
       lineup graphics use player photographs, which are not flat."""
    sc=[]
    for x,y,r in np.round(c[0]).astype(int)[:5]:
        q=P[max(0,y-r+3):y+r-3, max(0,x-r+3):x+r-3]
        if q.size==0: continue
        v=q.reshape(-1,3).astype(int)
        md=np.median(v,axis=0)
        sc.append(float((np.abs(v-md).max(axis=1)<=14).mean()))
    return bool(sc) and float(np.mean(sc))>0.55

def dots(img, rect, full=False):
    x0,y0,x1,y1=rect
    P=img[y0:y1, x0:x1]
    g=cv2.cvtColor(P, cv2.COLOR_BGR2GRAY)
    c=_circles(g)
    if c is None or not _flat(P,c): return None,(x1-x0,y1-y0)
    pads=(-1,-2,-3,-4) if full else (-1,-2,-3)
    scales=(5,7,9) if full else (6,8)
    psms=('7','8','10','13') if full else ('7','10')
    res=[]
    for x,y,r in np.round(c[0]).astype(int):
        votes={}
        for dp in pads:
            pad=max(4,r+dp)
            crop=g[max(0,y-pad):y+pad, max(0,x-pad):x+pad]
            if crop.size==0: continue
            for sc in scales:
                c2=cv2.resize(crop,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)
                if c2.mean()<128: c2=255-c2
                c2=cv2.threshold(c2,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)[1]
                c2=cv2.copyMakeBorder(c2,30,30,30,30,cv2.BORDER_CONSTANT,value=255)
                for psm in psms:
                    t=pytesseract.image_to_string(c2, config='--psm '+psm+' -c tessedit_char_whitelist=0123456789').strip()
                    if t.isdigit(): votes[int(t)]=votes.get(int(t),0)+1
        res.append({'n':None,'x':int(x),'y':int(y),'votes':votes})
    return res,(x1-x0,y1-y0)

def assign(dd, want):
    for p in dd: p['n']=None
    pairs=sorted(((v,k,i) for i,p in enumerate(dd) for k,v in p['votes'].items() if k in want), reverse=True)
    used=set(); taken=set()
    for v,k,i in pairs:
        if k in used or i in taken: continue
        dd[i]['n']=k; used.add(k); taken.add(i)
    miss=sorted(set(want)-used); blanks=[p for p in dd if p['n'] is None]
    if len(miss)==1 and len(blanks)==1: blanks[0]['n']=miss[0]; miss=[]; used.add(blanks[0]['n'])
    return len(used), miss

def best_match(path, xis, full=False):
    """xis: {match_date: set(shirt numbers)}. Returns (date, dots, w, h, hits)."""
    img=cv2.imread(path)
    if img is None: return None
    best=None
    for rect in pitches(img):
        dd,(w,h)=dots(img,rect,full=full)
        if dd is None: continue
        for d,want in xis.items():
            cand=[dict(p) for p in dd]
            hits,_=assign(cand,want)
            if best is None or hits>best[4]: best=(d,cand,w,h,hits)
    return best

def to_plan(dd, w, h, gknum):
    gk=[p for p in dd if p['n']==gknum]
    if not gk: return None
    down = gk[0]['y'] < h/2
    out=[]
    for p in dd:
        if p['n'] is None: continue
        dep=(p['y']/h*100) if down else (100-p['y']/h*100)
        wid=(100-p['x']/w*100) if down else (p['x']/w*100)
        out.append({'n':p['n'],'dep':round(dep,1),'wid':round(wid,1)})
    return out, down
