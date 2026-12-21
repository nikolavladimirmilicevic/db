# -*- coding: utf-8 -*-
import json
SQ={1:"van der Sar",2:"G. Neville",3:"Evra",4:"Hargreaves",5:"Ferdinand",6:"Brown",
 7:"Ronaldo",8:"Anderson",9:"Saha",10:"Rooney",11:"Giggs",13:"Park",15:"Vidić",
 16:"Carrick",17:"Nani",18:"Scholes",19:"Piqué",22:"O'Shea",23:"Evans",24:"Fletcher",
 25:"Simpson",26:"Dong",27:"Silvestre",29:"Kuszczak",32:"Tévez",33:"Eagles"}
S=lambda **k:k
M=[
 dict(d="2008-04-29",opp="FC Barcelona",ha="H",comp="UCL, Semifinal, second leg",res="1-0 W",
   form="4-4-2", xi=[[1],[3,6,5,4],[17,16,18,13],[32,7]],
   goals=["14 Scholes"],
   subs=["77 Fletcher for Scholes","77 Giggs for Nani","90+3 Silvestre for Evra"],
   st=S(pos=39,sh=8,sha=14,sot=2,sota=3,pas=350,pasa=572,acc=248,f3=51,f3a=84,f3p=65,
     lb="12/43",crs="8/22",tck=32,itc=25,rec=51,clr=53,box=22,cor=5,cora=4,yel=2,yela=3),
   note="Scholes from outside the box on 14 and then eighty minutes of defending. Thirty-nine per cent of the ball and eight shots, and a place in the final in Moscow."),
 dict(d="2008-04-23",opp="FC Barcelona",ha="A",comp="UCL, Semifinal, first leg",res="0-0 D",
   form="4-4-2", xi=[[1],[3,5,6,4],[13,18,16,10],[32,7]],
   goals=[],
   subs=["76 Nani for Rooney","85 Giggs for Tévez"],
   st=S(pos=29,sh=7,sha=20,sot=1,sota=6,pas=271,pasa=692,acc=193,f3=44,f3a=92,f3p=47,
     lb="18/58",crs="3/11",tck=35,itc=21,rec=49,clr=31,box=8,cor=3,cora=7,yel=1,yela=1),
   note="Twenty-nine per cent of the ball at the Camp Nou and seven shots. Van der Sar kept the goalless draw that made Old Trafford decisive."),
 dict(d="2008-04-09",opp="AS Roma",ha="H",comp="UCL, Quarterfinal, second leg",res="1-0 W",
   form="4-1-4-1", xi=[[1],[27,19,5,6],[4],[11,8,16,13],[32]],
   goals=["70 Tévez (Hargreaves)"],
   subs=["74 O'Shea for Carrick","74 Rooney for Giggs","81 Neville for Anderson"],
   st=S(pos=49,sh=13,sha=16,sot=5,sota=5,pas=410,pasa=430,acc=321,f3=63,f3a=84,f3p=59,
     lb="27/66",crs="8/30",tck=26,itc=26,rec=60,clr=34,box=20,cor=13,cora=8,yel=0,yela=1),
   note="Hargreaves alone in front of the back four and Tévez alone up top. Three nil on aggregate and van der Sar the best man on the pitch again."),
 dict(d="2008-04-01",opp="AS Roma",ha="A",comp="UCL, Quarterfinal, first leg",res="2-0 W",
   form="4-3-2-1", xi=[[1],[3,15,5,6],[8,18,16],[13,7],[10]],
   goals=["39 Ronaldo (Scholes)","66 Rooney"],
   subs=["34 O'Shea for Vidić","56 Hargreaves for Anderson","84 Tévez for Rooney"],
   st=S(pos=47,sh=12,sha=15,sot=4,sota=1,pas=452,pasa=495,acc=349,f3=69,f3a=81,f3p=54,
     lb="25/82",crs="8/10",tck=20,itc=11,rec=66,clr=38,box=13,cor=1,cora=11,yel=1,yela=2),
   note="Ronaldo's header from Scholes and Rooney late. Eighty-two long balls, eight crosses of which eight found a man, and two away goals in Rome."),
 dict(d="2008-03-04",opp="Olympique Lyonnais",ha="H",comp="UCL, Round of 16, second leg",res="1-0 W",
   form="4-3-3", xi=[[1],[3,15,5,6],[8,16,24],[17,10,7]],
   goals=["41 Ronaldo"],
   subs=["70 Tévez for Anderson","90+2 Hargreaves for Ronaldo"],
   st=S(pos=54,sh=13,sha=14,sot=2,sota=1,pas=434,pasa=361,acc=340,f3=80,f3a=61,f3p=67,
     lb="43/65",crs="0/21",tck=25,itc=19,rec=60,clr=34,box=21,cor=7,cora=3,yel=3,yela=2),
   note="Twenty-one crosses and not one of them found a man, and it still finished one nil. Ferdinand the best man on the pitch."),
 dict(d="2008-02-20",opp="Olympique Lyonnais",ha="A",comp="UCL, Round of 16, first leg",res="1-1 D",
   form="4-5-1", xi=[[1],[3,15,5,6],[11,4,18,8,7],[10]],
   goals=["87 Tévez"],
   subs=["65 Nani for Giggs","65 Tévez for Scholes","78 Carrick for Hargreaves"],
   st=S(pos=59,sh=16,sha=13,sot=3,sota=3,pas=513,pasa=355,acc=414,f3=86,f3a=58,f3p=0,
     lb="36/70",crs="4/21",tck=22,itc=12,rec=57,clr=38,box=0,cor=9,cora=4,yel=1,yela=3),
   note="Five across the middle and Rooney alone. A goal down on 54 and rescued by Tévez three minutes from the end, three minutes after coming on he was not: he had been on since 65."),
 dict(d="2007-12-12",opp="AS Roma",ha="A",comp="UCL, Group F, Round 6",res="1-1 D",
   form="4-4-2", xi=[[29],[22,23,19,25],[17,16,24,33],[10,9]],
   goals=["34 Piqué (Nani)"],
   subs=["54 Brown for O'Shea","72 Dong for Rooney"],
   st=S(pos=45,sh=15,sha=22,sot=4,sota=5,pas=370,pasa=450,acc=278,f3=80,f3a=71,f3p=0,
     lb="29/68",crs="5/27",tck=18,itc=13,rec=75,clr=59,box=0,cor=12,cora=7,yel=0,yela=1),
   note="A reserve side with the group already won: Kuszczak, Evans, Eagles and Dong all on the pitch. Piqué scored and Mancini equalised."),
 dict(d="2007-11-27",opp="Sporting CP",ha="H",comp="UCL, Group F, Round 5",res="2-1 W",
   form="4-3-3", xi=[[29],[3,5,15,22],[8,16,24],[17,9,7]],
   goals=["61 Tévez (Ronaldo)","90+2 Ronaldo"],
   subs=["46 Tévez for Fletcher","46 Giggs for Nani","79 Hargreaves for Saha"],
   st=S(pos=56,sh=20,sha=9,sot=6,sota=2,pas=441,pasa=360,acc=341,f3=76,f3a=69,f3p=72,
     lb="49/75",crs="8/34",tck=23,itc=20,rec=75,clr=55,box=31,cor=7,cora=3,yel=2,yela=2),
   note="A goal down at the break to the club he left, and Ronaldo won it in added time. Twenty shots to nine and 8.7, the highest rating of the window."),
 dict(d="2007-11-07",opp="Dynamo Kyiv",ha="H",comp="UCL, Group F, Round 4",res="4-0 W",
   form="4-4-2", xi=[[1],[3,15,19,25],[17,24,16,7],[32,10]],
   goals=["31 Piqué (Tévez)","37 Tévez (Rooney)","76 Rooney (Nani)","88 Ronaldo (Evra)"],
   subs=["46 Kuszczak for van der Sar","68 Saha for Tévez","73 Evans for Piqué"],
   st=S(pos=59,sh=23,sha=8,sot=10,sota=2,pas=571,pasa=407,acc=495,f3=73,f3a=59,f3p=67,
     lb="35/55",crs="9/34",tck=23,itc=11,rec=78,clr=37,box=37,cor=13,cora=4,yel=1,yela=2),
   note="The most complete night of the window: 23 shots, ten on target, four goals and a clean sheet, with Piqué and Simpson in the back four."),
 dict(d="2007-10-23",opp="Dynamo Kyiv",ha="A",comp="UCL, Group F, Round 3",res="4-2 W",
   form="4-4-2", xi=[[1],[22,15,5,6],[11,24,8,7],[32,10]],
   goals=["10 Ferdinand (Giggs)","18 Rooney (Brown)","41 Ronaldo (Giggs)","68 Ronaldo (penalty)"],
   subs=["73 Nani for Tévez","80 Kuszczak for van der Sar","80 Simpson for Giggs"],
   st=S(pos=47,sh=18,sha=19,sot=10,sota=5,pas=402,pasa=444,acc=320,f3=64,f3a=70,f3p=69,
     lb="36/68",crs="7/21",tck=20,itc=11,rec=64,clr=42,box=34,cor=4,cora=5,yel=0,yela=1),
   note="Three up inside forty-one minutes away from home, two of them made by Giggs. Ronaldo scored twice and was the best man on the pitch."),
]
M.sort(key=lambda m:m['d'], reverse=True)
LOGS={"ferguson-2008":{"club":"Manchester United","window":"23 Oct 2007 to 29 Apr 2008",
  "squad":{str(k):v for k,v in SQ.items()},"matches":M}}
json.dump(LOGS,open('match_logs.json','w'),ensure_ascii=False,indent=1)
rows=[]
for f in ('avg.json','avg2.json'):
    for d,v in json.load(open(f)).items():
        for r in v['rows']:
            rows.append({'d':d,'n':r['n'],'name':SQ.get(r['n'],'?'),'dep':r['dep'],'wid':r['wid']})
json.dump(rows,open('ferguson-2008_avg.json','w'),ensure_ascii=False,indent=1)
import collections
print('matches',len(M),'avg rows',len(rows))
print(collections.Counter(m['form'] for m in M).most_common())
