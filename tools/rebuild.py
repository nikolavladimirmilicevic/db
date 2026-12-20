import io, re, json, math
s=io.open('/home/claude/db/index.html',encoding='utf-8').read()
R={'CB':(16.28,29.92),'LB':(16.28,29.92),'RB':(16.28,29.92),'DMF':(29.92,48.1),
   'CMF':(29.92,66.28),'LMF':(29.92,66.28),'RMF':(29.92,66.28),'AMF':(48.1,66.28),
   'LWF':(66.28,98.1),'RWF':(66.28,98.1),'SS':(66.28,98.1),'CF':(75.37,98.1)}
XW={'LB':(2,20.9),'LMF':(2,20.9),'LWF':(2,20.9),'RB':(79.1,98),'RMF':(79.1,98),
    'RWF':(79.1,98),'CF':(24.8,75.2)}
WIDE=re.compile(r'^[LR](B|MF|WF)$')
PAT=re.compile(r"P\('([^']+)','([^']*)',\['(\w+)',([\w.]+),([\w.]+)\],\['(\w+)',([\w.]+),([\w.]+)\],\['(\w+)',([\w.]+),([\w.]+)\]\)")
def cl(v,lo,hi):
    # round first, then pull inside the zone on whole numbers, or the
    # rounding puts a badge just outside the range it was clamped into
    return int(min(max(round(min(max(v,lo),hi)), math.ceil(lo)), math.floor(hi)))
out=[]; report=[]
for pid in ('riera-a','flick-433','ferguson-4231','ferguson-442-2008','herrera-433'):
    i=s.index("id:'%s'"%pid); j=s.index('players:[',i); k=s.index('\natt:[',j)
    preset=re.search(r"preset:'([^']+)'", s[i:j]).group(1)
    sizes=[int(c) for c in preset.split('-')]
    P=[]
    for m in PAT.finditer(s[j:k]):
        g=m.groups()
        P.append({'m':m,'name':g[0],'style':g[1],
                  'b':[g[2],g[3],g[4]],'a':[g[5],g[6],g[7]],'d':[g[8],g[9],g[10]]})
    gk=[p for p in P if p['b'][0]=='GK']; fp=[p for p in P if p['b'][0]!='GK']
    for p in fp: p['bx']=float(p['b'][1]); p['by']=float(p['b'][2])
    fp.sort(key=lambda p:(p['by'],p['bx']))
    bands=[]; o=0
    for n in sizes: bands.append(sorted(fp[o:o+n], key=lambda p:p['bx'])); o+=n
    nb=len(bands)
    report.append('== %s  %s  bands %s'%(pid,preset,[len(b) for b in bands]))
    for bi,band in enumerate(bands):
        # one position for every central player of a line
        cen=[p for p in band if not WIDE.match(p['b'][0])]
        labs={p['b'][0] for p in cen}
        if len(labs)>1:
            new='CMF' if labs<= {'DMF','CMF'} else sorted(labs)[0]
            for p in cen:
                if p['b'][0]!=new:
                    report.append('   %-12s position %s -> %s, so the line shares one'%(p['name'],p['b'][0],new))
                    for ph in ('b','a','d'):
                        if p[ph][0]==p['b'][0] or p[ph][0]=='DMF': p[ph][0]=new
        d=20+60.0*bi/(nb-1)
        lo=max(R[p['b'][0]][0] for p in band); hi=min(R[p['b'][0]][1] for p in band)
        dd=min(max(d,lo),hi)
        if abs(dd-d)>0.01: report.append('   line %d held at %.0f instead of %.0f by the zones'%(bi+1,dd,d))
        n=len(band)
        for idx,p in enumerate(band):
            lane=(idx+0.5)/n*100.0
            xlo,xhi=XW.get(p['b'][0],(2,98))
            nbx=cl(lane,xlo,xhi); nby=cl(dd,*R[p['b'][0]])
            dx=nbx-p['bx']; dy=nby-p['by']
            for ph in ('a','d'):
                pos=p[ph][0]
                nx=cl(float(p[ph][1])+dx, *XW.get(pos,(2,98)))
                ny=cl(float(p[ph][2])+dy, *R[pos])
                p[ph][1]=str(nx); p[ph][2]=str(ny)
            p['b'][1]=str(nbx); p['b'][2]=str(nby)
    for p in gk+fp:
        new="P('%s','%s',['%s',%s,%s],['%s',%s,%s],['%s',%s,%s])"%(
            p['name'],p['style'],p['b'][0],p['b'][1],p['b'][2],
            p['a'][0],p['a'][1],p['a'][2],p['d'][0],p['d'][1],p['d'][2])
        if new!=p['m'].group(0): out.append((pid,p['m'].group(0),new))
    for p in fp:
        report.append('   %-12s %-4s kick-off %3s,%-3s  with %3s,%-3s  without %3s,%-3s'%(
            p['name'],p['b'][0],p['b'][1],p['b'][2],p['a'][1],p['a'][2],p['d'][1],p['d'][2]))
json.dump(out, open('edits_rebuild.json','w'), indent=1)
print('\n'.join(report))
print('\n%d player lines to rewrite'%len(out))
