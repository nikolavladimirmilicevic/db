import cv2, numpy as np, pytesseract, json, sys

def pitches(img):
    g=cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); bw=(g>110).astype(np.uint8)
    H,W=bw.shape; cs=bw.sum(axis=0)
    xs=[x for x in range(W) if cs[x]>250]
    groups=[];cur=[xs[0]]
    for x in xs[1:]:
        if x-cur[-1]<=3: cur.append(x)
        else: groups.append(cur); cur=[x]
    groups.append(cur)
    edges=[int(np.mean(g_)) for g_ in groups]
    out=[]
    for i in range(0,len(edges)-1):
        x0,x1=edges[i],edges[i+1]
        if not (200 < x1-x0 < 400): continue
        col=np.where(bw[:,x0]>0)[0]
        runs=[];s=col[0];p=col[0]
        for v in col[1:]:
            if v==p+1: p=v
            else: runs.append((s,p)); s=v; p=v
        runs.append((s,p)); y0,y1=max(runs,key=lambda r:r[1]-r[0])
        if y1-y0>250: out.append((x0,y0,x1,y1))
    return out

def dots(img, rect):
    x0,y0,x1,y1=rect
    P=img[y0:y1, x0:x1]; g=cv2.cvtColor(P, cv2.COLOR_BGR2GRAY)
    best=None
    for p2 in (16,14,18,12,20):
        c=cv2.HoughCircles(g, cv2.HOUGH_GRADIENT, dp=1, minDist=14, param1=90,
                           param2=p2, minRadius=9, maxRadius=17)
        n=0 if c is None else len(c[0])
        if n==11: best=c; break
        if c is not None and (best is None or abs(n-11)<abs(len(best[0])-11)): best=c
    res=[]
    for x,y,r in np.round(best[0]).astype(int):
        votes={}
        for pad in (r-1,r-2,r-3,r-4):
            for sc in (5,7,9):
                crop=g[max(0,y-pad):y+pad, max(0,x-pad):x+pad]
                if crop.size==0: continue
                c2=cv2.resize(crop,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)
                if c2.mean()<128: c2=255-c2
                c2=cv2.threshold(c2,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)[1]
                c2=cv2.copyMakeBorder(c2,30,30,30,30,cv2.BORDER_CONSTANT,value=255)
                for psm in ('7','8','10','13'):
                    t=pytesseract.image_to_string(c2, config='--psm '+psm+' -c tessedit_char_whitelist=0123456789').strip()
                    if t.isdigit(): votes[int(t)]=votes.get(int(t),0)+1
        res.append({'n':None,'x':int(x),'y':int(y),'votes':votes})
    return res, (x1-x0, y1-y0)

def extract(path, want, gk):
    """want = set of shirt numbers in the XI; gk = keeper's number"""
    img=cv2.imread(path)
    cands=[]
    for rect in pitches(img):
        d,(w,h)=dots(img,rect)
        sc=sum(max([v for k,v in p['votes'].items() if k in want], default=0) for p in d)
        cands.append((sc, rect, d, w, h))
    cands.sort(key=lambda z:-z[0])
    _,rect,d,w,h=cands[0]
    # assign greedily: strongest (dot, number) vote first, each number used once
    pairs=sorted(((v,k,i) for i,p in enumerate(d) for k,v in p['votes'].items() if k in want), reverse=True)
    used=set(); taken=set()
    for v,k,i in pairs:
        if k in used or i in taken: continue
        d[i]['n']=k; used.add(k); taken.add(i)
    missing=sorted(want-used)
    blanks=[p for p in d if p['n'] is None]
    if len(missing)==1 and len(blanks)==1: blanks[0]['n']=missing[0]; missing=[]
    for p in d: p.pop('votes',None)
    return {'rect':rect,'w':w,'h':h,'dots':d,'missing':missing,'blanks':len([p for p in d if p['n'] is None])}

if __name__=='__main__':
    import io
    log=io.open('flick_log.js',encoding='utf-8').read()
    print('module ready')
