import io, re, json
s=io.open('/home/claude/db/index.html',encoding='utf-8').read()
SH=100/11.0
R={'CB':(16.28,29.92),'LB':(16.28,29.92),'RB':(16.28,29.92),'DMF':(29.92,48.1),
   'CMF':(29.92,66.28),'LMF':(29.92,66.28),'RMF':(29.92,66.28),'AMF':(48.1,66.28),
   'LWF':(66.28,98.1),'RWF':(66.28,98.1),'SS':(66.28,98.1),'CF':(75.37,98.1)}
XW={'LB':(0,20.9),'LMF':(0,20.9),'LWF':(0,20.9),'RB':(79.1,100),'RMF':(79.1,100),
    'RWF':(79.1,100),'CF':(24.8,75.2)}
PAT=re.compile(r"P\('([^']+)','([^']*)',\['(\w+)',([\d.]+),([\w.]+)\],\['(\w+)',([\d.]+),([\w.]+)\],\['(\w+)',([\d.]+),([\w.]+)\]\)")
for pid in ('riera-a','flick-433','ferguson-4231','ferguson-442-2008','herrera-433'):
    i=s.index("id:'%s'"%pid); j=s.index('players:[',i); k=s.index('\natt:[',j)
    preset=re.search(r"preset:'([^']+)'", s[i:j]).group(1)
    sizes=[int(c) for c in preset.split('-')]
    pl=[]
    for m in PAT.finditer(s[j:k]):
        g=m.groups()
        if g[2]=='GK': continue
        pl.append({'n':g[0],'pos':g[2],'x':float(g[3]),'y':float(g[4])})
    pl.sort(key=lambda p:(p['y'],p['x']))
    bands=[]; o=0
    for n in sizes:
        bands.append(sorted(pl[o:o+n], key=lambda p:p['x'])); o+=n
    nb=len(bands)
    depths=[20+ (80-20)*t/(nb-1) for t in range(nb)]
    print('== %-18s %s   bands %s'%(pid,preset,[len(b) for b in bands]))
    for bi,(band,d) in enumerate(zip(bands,depths)):
        lo=max(R[p['pos']][0] for p in band); hi=min(R[p['pos']][1] for p in band)
        dd=min(max(d,lo),hi)
        note='' if abs(dd-d)<0.01 else '   capped from %.0f by %s'%(d, ','.join(p['pos'] for p in band if R[p['pos']][1]<d-0.01 or R[p['pos']][0]>d+0.01))
        n=len(band)
        for idx,p in enumerate(band):
            lane=(idx+0.5)/n*100
            xlo,xhi=XW.get(p['pos'],(2,98))
            nx=int(round(min(max(lane,xlo),xhi)))
            ny=int(round(dd))
            flag='' if (nx==int(p['x']) and ny==int(p['y'])) else '  <-'
            print('   %-12s %-4s  x %3.0f -> %3d   y %3.0f -> %3d%s'%(p['n'],p['pos'],p['x'],nx,p['y'],ny,flag))
        if note: print('     ',note.strip())
