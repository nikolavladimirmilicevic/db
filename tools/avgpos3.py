"""Average positions off the light Sofascore layout: a solid green card with a
   white pitch drawn inside it and large flat dots. The dark layout that
   avgpos2 reads has an outlined pitch on a dark page, so the two need
   different eyes; everything after the dots is shared."""
import cv2, numpy as np, pytesseract
from avgpos2 import assign, to_plan

def pitches(img):
    hsv=cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    green=cv2.inRange(hsv,(35,30,30),(100,255,175))
    white=cv2.inRange(hsv,(0,0,170),(179,70,255))
    n,lab,st,ce=cv2.connectedComponentsWithStats(
        cv2.morphologyEx(green,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)),8)
    out=[]
    for i in range(1,n):
        x,y,w,h,a=st[i]
        if a<60000 or w<150 or h<150: continue
        if not 0.35<w/float(h)<0.95: continue
        sub=white[y:y+h, x:x+w]
        rs=sub.sum(axis=1)//255; cs=sub.sum(axis=0)//255
        rows=[i2 for i2,v in enumerate(rs) if v>w*0.6]
        cols=[i2 for i2,v in enumerate(cs) if v>h*0.6]
        if len(rows)<2 or len(cols)<2: continue
        r=(x+cols[0], y+rows[0], x+cols[-1], y+rows[-1])
        pw,ph=r[2]-r[0], r[3]-r[1]
        if pw<120 or ph<120 or abs(pw/float(ph)-0.648)>0.12: continue
        out.append(r)
    out.sort(key=lambda r: abs((r[2]-r[0])/float(r[3]-r[1])-0.648))
    keep=[]
    for r in out:
        if all(abs(r[0]-k[0])>40 for k in keep): keep.append(r)
    return keep

def _find(P, rad):
    """The dots are flat discs the colour of a kit, sometimes only a shade off
       the grass. Measure every pixel against the pitch's own colour, walk a
       ladder of thresholds, and take the first that leaves exactly eleven
       peaks in the distance transform. Peaks, not blobs, so that two dots
       drawn on top of each other still count as two."""
    med=np.median(P.reshape(-1,3),axis=0)
    diff=np.abs(P.astype(int)-med).max(axis=2)
    for th in (24,20,16,12,10,8,28,32,36):
        m=((diff>th)*255).astype(np.uint8)
        m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
        dt=cv2.distanceTransform(m,cv2.DIST_L2,5)
        out=[]
        for _ in range(40):
            _,mx,_,loc=cv2.minMaxLoc(dt)
            if mx<rad*0.70: break
            out.append((int(loc[0]),int(loc[1])))
            cv2.circle(dt,loc,int(rad*1.15),0,-1)
        if len(out)==11: return out
    return None

def dots(img, rect, full=False):
    x0,y0,x1,y1=rect
    P=img[y0:y1, x0:x1]
    rad=max(8,int(round((x1-x0)*0.0615)))        # the dots scale with the pitch
    cs=_find(P,rad)
    if cs is None: return None,(x1-x0,y1-y0)
    g=cv2.cvtColor(P, cv2.COLOR_BGR2GRAY)
    pads=(0,-4,-8,-12) if full else (-2,-6,-10)
    scales=(2,3,4) if full else (2,3)
    psms=('7','8','10','13') if full else ('7','10')
    res=[]
    for x,y in cs:
        votes={}
        for dp in pads:
            pad=max(6,rad+dp)
            crop=g[max(0,y-pad):y+pad, max(0,x-pad):x+pad]
            if crop.size==0: continue
            for sc in scales:
                c2=cv2.resize(crop,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)
                if c2.mean()<128: c2=255-c2
                c2=cv2.threshold(c2,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)[1]
                c2=cv2.copyMakeBorder(c2,30,30,30,30,cv2.BORDER_CONSTANT,value=255)
                for psm in psms:
                    t=pytesseract.image_to_string(c2, config='--psm '+psm+
                        ' -c tessedit_char_whitelist=0123456789').strip()
                    if t.isdigit(): votes[int(t)]=votes.get(int(t),0)+1
        res.append({'n':None,'x':x,'y':y,'votes':votes})
    return res,(x1-x0,y1-y0)

def best_match(path, xis, full=False):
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
