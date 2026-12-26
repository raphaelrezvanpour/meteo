import sys,glob,json,numpy as np,datetime as dt,csv
sys.path.insert(0,'/home/claude/wt-site/outils'); import nuit as N
A={dt.datetime.strptime(f[-14:-4],'%Y%m%d%H').replace(tzinfo=N.U):np.load(f) for f in glob.glob('/tmp/hist/prev/2*.npz')}
A={r:z for r,z in A.items() if 'st_id' in z.files and 'st_mix_t' in z.files}; print(len(A),min(A))
obs=N.releves([open(f,'rb').read() for f in glob.glob('/tmp/hist/obs/2*.json.gz')])
S={r['Id_station']:(float(r['Latitude']),float(r['Longitude']),float(r['Altitude'])) for r in csv.DictReader(open('/tmp/dd/stations.csv'),delimiter=';') if r['Altitude']}
R=[]
for d in range(14,26):
    now=dt.datetime(2026,12,d,17,30,tzinfo=N.U); W,G=N.pentes('/tmp/hist/appr',{k:v[2] for k,v in S.items()},fin=int(f'202612{d-1:02d}'))
    m,ids,Z,C,D=N.calcule(now,A,obs,W,G)
    ls=[r for r in sorted(A) if r<=now]
    TS,ii,z,T=N.lit(A[ls[-1]])
    for k,zz,c,dd in zip(ids,Z,C,D):
        j=ii.index(k); e=[T[i,j]-obs[(k,t.strftime('%Y-%m-%dT%H'))] for i,t in enumerate(TS) if m<=t<m+dt.timedelta(hours=7) and (k,t.strftime('%Y-%m-%dT%H')) in obs]
        if len(e)>=4: R.append((d+1,k,zz,np.mean(e),c,*dd,*S.get(k,(0,0,0))[:2]))
E=np.array([(r[0],r[2],r[3],r[4],r[8],r[9]) for r in R]); K=np.array([r[1] for r in R]); print('pentes',G,'SPC',W.get('38442008'))
def s(t,m): print(f'{t:30s} n {m.sum():4d} biais {E[m,2].mean():+.2f} -> {(E[m,2]+E[m,3]).mean():+.2f} ; erreur {abs(E[m,2]).mean():.2f} -> {abs(E[m,2]+E[m,3]).mean():.2f}')
mt=E[:,1]>=500; a=abs(E[:,3])>=.3
s('toutes',E[:,0]>0); s('montagne',mt); s('montagne corrigées',mt&a); s('plaine corrigées',~mt&a); s('SPC',K=='38442008')
for r in R:
    if r[1]=='38442008': print('  matin du',r[0],'erreur %+.1f correction %+.1f -> %+.1f (nuit passée %+.1f, refroid. %.1f / %.1f)'%(r[3],r[4],r[3]+r[4],r[5],r[6],r[7]))
# station cachée : correction tirée des voisines seulement
for ray,dh,dz,ret in ((25,10,150,.3),(15,6,150,.5),(10,4,150,.5),(25,10,250,.3)):
    c2=np.zeros(len(E))
    for d in set(E[:,0]):
        q=np.where(E[:,0]==d)[0]; x=E[q,4]*111.2; y=E[q,5]*111.2*.69; h=np.hypot(x[:,None]-x,y[:,None]-y); w=np.where((h<ray)&(h>0),np.exp(-h/dh)*np.exp(-abs(E[q,1][:,None]-E[q,1])/dz),0); c2[q]=(w@E[q,3])/(w.sum(1)+ret)
    b=abs(c2)>=.15; print('voisines seules rayon',ray,'n',b.sum(),'erreur %.2f -> %.2f'%(abs(E[b,2]).mean(),abs(E[b,2]+c2[b]).mean()),'montagne n',(b&mt).sum(),'%.2f -> %.2f'%(abs(E[b&mt,2]).mean(),abs(E[b&mt,2]+c2[b&mt]).mean()))
