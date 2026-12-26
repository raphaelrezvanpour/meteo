import re
src=open('/tmp/rej.py').read(); src=src.split("R=[]\n")[0]; exec(src)
def wx(z):
    r=dt.datetime.fromisoformat(str(z['run']).replace('Z','+00:00')); return [r+dt.timedelta(hours=i+1) for i in range(len(z['st_mix_t']))],[str(x) for x in z['st_id']],z['st_mix_r'].astype(float),z['st_mix_w'].astype(float),z['st_aro_t'].astype(float)
Q={}   # (matin, station) -> erreur prévue-mesurée, pluie, vent, altitude
for d in range(14,27):
    m=dt.datetime(2026,12,d,tzinfo=N.U); ls=[r for r in sorted(A) if r<=m-dt.timedelta(hours=6)]
    if not ls: continue
    TS,ids,z,T=N.lit(A[ls[-1]]); _,_,Rr,Ww,_=wx(A[ls[-1]])
    ix=[i for i,t in enumerate(TS) if m<=t<m+dt.timedelta(hours=7)]; iw=[i for i,t in enumerate(TS) if m-dt.timedelta(hours=4)<=t<m+dt.timedelta(hours=7)]
    if len(ix)<6: continue
    for j,k in enumerate(ids):
        e=[T[i,j]-obs[(k,TS[i].strftime('%Y-%m-%dT%H'))] for i in ix if (k,TS[i].strftime('%Y-%m-%dT%H')) in obs]
        if len(e)>=4: Q[(d,k)]=(np.mean(e),Rr[iw,j].sum(),Ww[iw,j].mean(),z[j])
X=[]
for (d,k),q in Q.items():
    p=Q.get((d-1,k)); 
    if p: X.append((d,k,q[3],q[0],p[0],q[1],q[2],p[1],p[2]))
E=np.array([(x[0],*x[2:]) for x in X],float); K=np.array([x[1] for x in X]); mt=E[:,1]>=500; e,p=E[:,2],E[:,3]
print(len(E),'cas, matins',sorted(set(E[:,0].astype(int))))
for V in (6,8,10):
    g=(E[:,4]<.1)&(E[:,5]<V)&(E[:,6]<.1)&(E[:,7]<V)
    for a in (.3,.5):
        c=np.clip(a*np.clip(p,-5,5),-3,3); s=lambda m:f'{m.sum():3d} : {abs(e[m]).mean():.2f}->{abs(e[m]-c[m]).mean():.2f}'
        dj=[abs(e[g&mt&(E[:,0]==d)]-c[g&mt&(E[:,0]==d)]).mean()-abs(e[g&mt&(E[:,0]==d)]).mean() for d in sorted(set(E[g&mt,0]))]
        print('vent<',V,'pente',a,'| montagne',s(g&mt),'| >800 m',s(g&(E[:,1]>=800)),'| plaine',s(g&~mt),'| SPC',s(g&(K=='38442008')),'| nuits mieux/moins bien',sum(x<0 for x in dj),'/',sum(x>0 for x in dj))
q=K=='38442008'
for x in E[q]: print('  matin',int(x[0]),'erreur %+.1f, veille %+.1f, pluie %.1f vent %.0f (veille %.1f, %.0f)'%tuple(x[2:]))
