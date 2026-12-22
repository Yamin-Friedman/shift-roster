"""Assign people to a run of multi-person shifts (e.g. 8-hour patrols) with an exact solver.

Usage:
  python ilp_patrols.py <liveDir> <shiftIdPrefix> <baseload.json> <out.json>
         [--short 150] [--nights 1500] [--leavemorning 100] [--spread 20] [--keep 0] [--exclude "name1,name2"]

- baseload.json: whole-rotation load per worker id BEFORE these shifts (run load_core.js with the
  shifts' slots emptied).
- Hard rules: qualifications per slot (leader/driver/plain), no overlap, no rest shorter than 8h
  between two of these shifts, leave plan (no shift on leave days, nothing past 06:00 on the morning
  someone leaves, nothing before 10:00 on the day someone returns), worker 'unavail' periods, and rest
  after the person's other shifts (kitchen 8h, של"ז 12h, otherwise 2x the shift length).
- Soft (weights): --short   each pair of shifts less than 16h apart
                  --nights  3 night shifts (20:00 start) in a row
                  --leavemorning  a night shift ending on a leave morning (allowed if before 06:00)
                  --spread  max-min of final loads (plus 5x the sum of deviations from the mean)
                  --keep    each assignment changed from the current one (stability)
Needs: pip install pulp highspy   (pulp 2.x)
"""
import json,glob,sys,argparse,datetime as dt,pulp
from zoneinfo import ZoneInfo
ap=argparse.ArgumentParser();ap.add_argument('live');ap.add_argument('prefix');ap.add_argument('base');ap.add_argument('out')
for k,v in [('short',150),('nights',1500),('leavemorning',100),('spread',20),('keep',0)]: ap.add_argument('--'+k,type=float,default=v)
ap.add_argument('--exclude',default='');ap.add_argument('--tz',default='Asia/Jerusalem');a=ap.parse_args()
Z=ZoneInfo(a.tz);H=36e5;D=a.live
rd=lambda c:{f.split('/')[-1][:-5]:json.load(open(f)) for f in glob.glob(f'{D}/{c}/*.json')}
W,TT,SH=rd('workers'),rd('tasktypes'),rd('shifts');T={k:v['name'] for k,v in TT.items()}
plans=[p for p in rd('leaveplans').values() if p.get('status')=='approved'];p=plans[-1] if plans else {'off':{}}
base=json.load(open(a.base));excl=set(x.strip() for x in a.exclude.split(',') if x.strip())
PK=sorted([k for k in SH if k.startswith(a.prefix)],key=lambda k:SH[k]['start']);P=[SH[k] for k in PK]
rot=[w for w,v in W.items() if v.get('active')!=False and not v.get('noShifts') and not v.get('end') and v['name'] not in excl]
def ok(w,s):
    off=set(p['off'].get(w,[]));st=dt.datetime.fromtimestamp(s['start']/1000,Z);en=dt.datetime.fromtimestamp(s['end']/1000,Z)
    for d in {st.date(),en.date()}:
        k=d.isoformat();pv=(d-dt.timedelta(1)).isoformat()
        if k in off and pv in off: return False
        if k in off and pv not in off and ((en.date()==d and en.hour*60+en.minute>360) or (st.date()==d and st.hour>=6)): return False
        if k not in off and pv in off and ((st.date()==d and st.hour<10) or (en.date()==d and st.date()<d)): return False
    if any(u['s']<s['end'] and u['e']>s['start'] for u in W[w].get('unavail',[])): return False
    for k2,x in SH.items():
        if k2.startswith(a.prefix) or not any(z.get('w')==w for z in x['slots']): continue
        if x['start']<s['end'] and x['end']>s['start']: return False
        need={'תורנות מטבח':8,'של"ז':12}.get(T.get(x['typeId']),2*(x['end']-x['start'])/H)
        if x['end']<=s['start'] and s['start']-x['end']<need*H: return False
    return True
QK={'leader':'L','driver':'D','':'N'}
q=lambda w,r: r=='N' or (r=='L' and 'leader' in W[w].get('quals',[])) or (r=='D' and 'driver' in W[w].get('quals',[]))
need=[{r:sum(1 for sl in s['slots'] if QK.get(sl['q'],'N')==r) for r in 'LDN'} for s in P]
m=pulp.LpProblem('roster',pulp.LpMinimize)
x={(w,i,r):pulp.LpVariable(f'x_{w}_{i}_{r}',cat='Binary') for w in rot for i in range(len(P)) for r in 'LDN' if need[i][r] and q(w,r) and ok(w,P[i])}
z={(w,i):pulp.lpSum(x[w,i,r] for r in 'LDN' if (w,i,r) in x) for w in rot for i in range(len(P))}
for i in range(len(P)):
    for r in 'LDN': m+=pulp.lpSum(x[w,i,r] for w in rot if (w,i,r) in x)==need[i][r]
    for w in rot: m+=z[w,i]<=1
short=[];pen=[];lmv=[];chg=[]
for w in rot:
    off=set(p['off'].get(w,[]))
    for i in range(len(P)):
        for j in range(i+1,len(P)):
            g=(P[j]['start']-P[i]['end'])/H
            if g<8: m+=z[w,i]+z[w,j]<=1
            elif g<16: v=pulp.LpVariable(f's_{w}_{i}_{j}',lowBound=0);m+=v>=z[w,i]+z[w,j]-1;short.append(v)
        en=dt.datetime.fromtimestamp(P[i]['end']/1000,Z).date()
        if en.isoformat() in off and (en-dt.timedelta(1)).isoformat() not in off and dt.datetime.fromtimestamp(P[i]['start']/1000,Z).date()<en: lmv.append(z[w,i])
        if any(sl.get('w')==w for sl in P[i]['slots']): chg.append(1-z[w,i])
    ni=[i for i in range(len(P)) if dt.datetime.fromtimestamp(P[i]['start']/1000,Z).hour>=19]
    for k in range(len(ni)-2): v=pulp.LpVariable(f't_{w}_{k}',lowBound=0);m+=v>=z[w,ni[k]]+z[w,ni[k+1]]+z[w,ni[k+2]]-2;pen.append(v)
L={w:base.get(w,0)+pulp.lpSum(z[w,i]*(P[i]['end']-P[i]['start'])/H for i in range(len(P))) for w in rot}
mean=(sum(base.get(w,0) for w in rot)+sum(len(s['slots'])*(s['end']-s['start'])/H for s in P))/len(rot)
dev={w:pulp.LpVariable(f'd_{w}',lowBound=0) for w in rot}
for w in rot: m+=dev[w]>=L[w]-mean; m+=dev[w]>=mean-L[w]
Lmax=pulp.LpVariable('Lmax');Lmin=pulp.LpVariable('Lmin')
for w in rot: m+=Lmax>=L[w]; m+=Lmin<=L[w]
m+=a.short*pulp.lpSum(short)+a.nights*pulp.lpSum(pen)+a.leavemorning*pulp.lpSum(lmv)+5*pulp.lpSum(dev.values())+a.spread*(Lmax-Lmin)+a.keep*pulp.lpSum(chg)
solver=pulp.HiGHS(msg=False,timeLimit=240) if 'HiGHS' in pulp.listSolvers(onlyAvailable=True) else pulp.PULP_CBC_CMD(msg=False,timeLimit=240)
m.solve(solver);print(pulp.LpStatus[m.status],'| short gaps',round(sum(v.value() for v in short)),'| 3 nights',round(sum(v.value() for v in pen)),'| leave-morning nights',round(sum(pulp.value(v) for v in lmv)) if lmv else 0,'| spread',round(Lmax.value()-Lmin.value(),1))
out={}
for i,k in enumerate(PK):
    s=json.loads(json.dumps(SH[k]));used=set()
    for sl in s['slots']:
        r=QK.get(sl['q'],'N')
        for w in rot:
            if (w,i,r) in x and x[w,i,r].value()>0.5 and w not in used: sl['w']=w;used.add(w);break
    out[k]=s
json.dump(out,open(a.out,'w'),ensure_ascii=False)
for w in sorted(rot,key=lambda w:-L[w].value()): print(f"  {W[w]['name']}: {L[w].value():.1f} (+{L[w].value()-base.get(w,0):.0f}h)")
