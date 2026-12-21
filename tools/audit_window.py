# -*- coding: utf-8 -*-
import json, re, io, collections
R=json.load(open('/home/claude/db/tools/match_logs.json'))['riera-a']
AVG=json.load(open('/home/claude/db/tools/riera-a_avg.json'))
SQ={int(k):v for k,v in R['squad'].items()}; MS=R['matches']; bad=0
seen=collections.Counter()
for m in MS:
    xi=m['xi']; flat=[n for l in xi for n in l]
    if '-'.join(str(len(l)) for l in xi[1:])!=m['form']:
        print('FORM mismatch',m['d'],m['form'],[len(l) for l in xi]); bad+=1
    if len(flat)!=11 or len(set(flat))!=11: print('XI not 11 unique',m['d']); bad+=1
    for n in flat:
        if n not in SQ: print('unknown shirt',m['d'],n); bad+=1
    a={x['n'] for x in AVG if x['d']==m['d']}
    if a!=set(flat): print('AVG set differs',m['d'],sorted(set(flat)-a),sorted(a-set(flat))); bad+=1
    for x in AVG:
        if x['d']==m['d'] and not (0<=x['dep']<=100 and 0<=x['wid']<=100):
            print('out of range',m['d'],x); bad+=1
    gk=xi[0][0]
    g=[x for x in AVG if x['d']==m['d'] and x['n']==gk][0]
    if g['dep']>20: print('keeper too high',m['d'],g); bad+=1
    for n in flat: seen[n]+=1
    on=[SQ[n] for n in flat]
    for s in sorted(m['subs'], key=lambda s:int(s.split()[0].split('+')[0])):
        who,nm=s.split(' ',1)[1].split(' for ')
        if nm not in on: print('sub replaces nobody on the pitch',m['d'],s); bad+=1
        else: on.remove(nm); on.append(who)
d=[m['d'] for m in MS]
if d!=sorted(d,reverse=True): print('matches not newest first'); bad+=1
if len(set(d))!=10: print('not ten distinct dates'); bad+=1
t=io.open('/home/claude/db/index.html',encoding='utf-8').read()
blk=re.search(r"\{id:'riera-a'.*?\]\},\n", t, re.S).group(0)
for want in ("preset:'3-4-2-1'","fluid:true","author:'Mili'","coach:'Riera'",
             "25 Oct to 17 Dec 2026","ten matches"):
    if want not in blk: print('plan text missing:',want); bad+=1
names=set(re.findall(r"P\('([^']+)'", blk))
for b in re.findall(r"\['[^']+','[^']*','([^']*)'\]", blk):
    for n in names:
        pass
print('shirt numbers used:', dict(sorted(seen.items())))
print('problems:', bad)
