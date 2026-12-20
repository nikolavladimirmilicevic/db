import io, re, json, numpy as np, math
s=io.open('/home/claude/db/index.html',encoding='utf-8').read()
SH=100/11.0; BW=15.6; BOX=(24.8,75.2)
XMAX_L=BOX[0]-BW/4; XMIN_R=BOX[1]+BW/4
S=4.0
PAT=re.compile(r"P\('([^']+)','([^']*)',\['(\w+)',([\d.]+),([\w.]+)\],\['(\w+)',([\d.]+),([\w.]+)\],\['(\w+)',([\d.]+),([\w.]+)\]\)")
def xclamp(pos,x):
    if re.match(r'^L(B|MF|WF)$',pos): x=min(x,XMAX_L)
    if re.match(r'^R(B|MF|WF)$',pos): x=max(x,XMIN_R)
    if pos=='CF': x=min(max(x,BOX[0]),BOX[1])
    return min(max(x,2.0),98.0)
edits=[]
for pid,f in (('flick-433','flick_avg.json'),('riera-a','riera-a_avg.json'),('ferguson-4231','ferguson-4231_avg.json')):
    W={}
    for r in json.load(open(f)): W.setdefault(r['name'],[]).append(r['wid'])
    i=s.index("id:'%s'"%pid); j=s.index('players:[',i); k=s.index('\natt:[',j)
    P=list(PAT.finditer(s[j:k]))
    rec=[]
    for m in P:
        g=m.groups()
        if g[2]=='GK': continue
        rec.append({'m':m,'name':g[0],'style':g[1],'bp':g[2],'bx':float(g[3]),'by':g[4],
                    'ap':g[5],'ax':float(g[6]),'ay':g[7],'dp':g[8],'dx':float(g[9]),'dy':g[10],
                    'w':float(np.mean(W[g[0]])) if len(W.get(g[0],[]))>=2 else None,
                    'n':len(W.get(g[0],[]))})
    print('==',pid)
    # 1. same kick-off position: the measured widths decide who is left and who is right
    groups={}
    for r in rec: groups.setdefault(r['bp'],[]).append(r)
    for pos,g in groups.items():
        if len(g)<2 or any(r['w'] is None for r in g): continue
        slots=sorted([(r['bx'],r['ax'],r['dx']) for r in g])
        order=sorted(g, key=lambda r:r['w'])
        for r,(bx,ax,dx) in zip(order,slots):
            if (r['bx'],r['ax'],r['dx'])!=(bx,ax,dx):
                print('   swap %-12s %s: slot x %.0f -> %.0f  (measured %.1f, n=%d)'%(r['name'],pos,r['bx'],bx,r['w'],r['n']))
            r['bx'],r['ax'],r['dx']=bx,ax,dx
    # 2. the two phases shift sideways by how far the measurement sits from the slot
    us=[r for r in rec if r['w'] is not None]
    BX=np.array([r['bx'] for r in us]); AX=np.array([r['w'] for r in us])
    beta,alpha=np.polyfit(BX,AX,1)
    res={r['name']: r['w']-(alpha+beta*r['bx']) for r in us}
    mx=max(abs(v) for v in res.values())
    for r in rec:
        rel=(res.get(r['name'],0.0)/mx)*min(1.0,r['n']/4.0) if r['w'] is not None else 0.0
        nax=int(round(xclamp(r['ap'], r['ax']+rel*S)))
        ndx=int(round(xclamp(r['dp'], r['dx']+rel*S*0.6)))
        nax=int(xclamp(r['ap'],nax)); ndx=int(xclamp(r['dp'],ndx))
        old=r['m'].group(0)
        new="P('%s','%s',['%s',%g,%s],['%s',%d,%s],['%s',%d,%s])"%(
            r['name'],r['style'],r['bp'],r['bx'],r['by'],r['ap'],nax,r['ay'],r['dp'],ndx,r['dy'])
        if old!=new:
            print('   %-12s rel %+.2f  base x %3.0f  att x %3.0f -> %2d   def x %3.0f -> %2d'%(
                r['name'],rel,r['bx'],r['ax'],nax,r['dx'],ndx))
            edits.append((pid,old,new))
json.dump(edits, open('edits_h.json','w'), indent=1)
print('\n%d lines to rewrite'%len(edits))
