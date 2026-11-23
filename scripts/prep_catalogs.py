import de421, json, math, re, base64, struct, collections
import numpy as np
from jplephem import Ephemeris
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from parse_cel import entries, sub
e=Ephemeris(de421)
eps=math.radians(84381.448/3600); ce,se=math.cos(eps),math.sin(eps)
R=np.array([[1,0,0],[0,ce,se],[0,-se,ce]])       # equatorial ICRF -> ecliptic J2000
def state(jd):
    out=[]
    pb,vb=e.position_and_velocity('earthmoon',jd); pm,vm=e.position_and_velocity('moon',jd)
    bodies=[e.position_and_velocity('sun',jd),(pb-pm*e.earth_share,vb-vm*e.earth_share),(pb+pm*e.moon_share,vb+vm*e.moon_share)]
    bodies+=[e.position_and_velocity(n,jd) for n in ('mercury','venus','mars','jupiter','saturn','uranus','neptune','pluto')]
    for p,v in bodies:
        p=R@p[:,0]; v=R@v[:,0]/86400
        out+=[round(float(x),4) for x in p]+[round(float(x),10) for x in v]
    return out
def jd_jan1(y):
    a=(14-1)//12; yy=y+4800-a; m=1+12*a-3
    return 1+(153*m+2)//5+365*yy+yy//4-yy//100+yy//400-32045-0.5
cp=[[jd_jan1(y)]+state(jd_jan1(y)) for y in range(1900,2101)]
open('src/data.js','w').write('const EPHEM_CHECKPOINTS='+json.dumps(cp,separators=(',',':'))+';\nif(typeof module!=="undefined")module.exports=EPHEM_CHECKPOINTS;\n')
t0=jd_jan1(2026); json.dump([[t0+k*0.25]+state(t0+k*0.25) for k in range(0,4*365*5)],open('tests/truth.json','w'))
b64=lambda arr,fmt: base64.b64encode(struct.pack('<%d%s'%(len(arr),fmt),*arr)).decode()

# ---------------- satellites (KeepTrack catalogue; CelesTrak / Space-Track GP data) ----------------
D=json.load(open('raw/kt_tle.json')); J2=1.08262668e-3; RE=6378.137; MU=398600.4418
def tle_epoch_jd(s):
    yy=int(s[:2]); doy=float(s[2:]); y=2000+yy if yy<57 else 1900+yy
    return jd_jan1(y)+doy-1
rows=[]
for x in D:
    l1,l2=x['tle1'],x['tle2']
    try:
        ep=tle_epoch_jd(l1[18:32]); inc=math.radians(float(l2[8:16])); O=math.radians(float(l2[17:25])); ecc=float('0.'+l2[26:33].strip())
        w=math.radians(float(l2[34:42])); M=math.radians(float(l2[43:51])); n=float(l2[52:63])*2*math.pi/86400
    except Exception: continue
    if ep<jd_jan1(2026) or n<=0 or ecc>=0.95: continue
    a1=(MU/n**2)**(1/3); k2=J2/2*RE**2; c=math.cos(inc); b=(1-ecc*ecc)**1.5
    d1=1.5*k2*(3*c*c-1)/(a1*a1*b); a0=a1*(1-d1/3-d1*d1-134/81*d1**3); d0=1.5*k2*(3*c*c-1)/(a0*a0*b); n0=n/(1+d0); a=a0/(1-d0)
    if a*(1-ecc)<RE+90: continue
    nm=(x.get('name') or '').strip(); ty=str(x.get('type'))
    cls=0 if nm.upper().startswith('STARLINK') else 1 if ty=='1' else 2 if ty=='2' else 3 if ty=='3' else 4
    rows.append((ep,a,ecc,inc,O,w,M,n,n0,cls,nm))
T0=float(np.median([r[0] for r in rows])); sat=[]; cls=[]; names=[]
for ep,a,ecc,inc,O,w,M,n,n0,c,nm in rows:
    dt=(T0-ep)*86400; p=a*(1-ecc*ecc); f=J2*(RE/p)**2*n0
    O2=(O-1.5*f*math.cos(inc)*dt)%(2*math.pi); w2=(w+0.75*f*(5*math.cos(inc)**2-1)*dt)%(2*math.pi); M2=(M+n*dt)%(2*math.pi)
    sat+=[a,ecc,inc,O2,w2,M2,n]; cls.append(c); names.append(nm)
print('sats',len(cls),collections.Counter(cls),'T0',T0)

# ---------------- small bodies (KStars data files = JPL Small-Body Database) ----------------
K=0.01720209895; sm=[]; scl=[]; snm=[]
A=json.load(open('raw/ks_ast.dat')); F=A['fields']; ix={k:i for i,k in enumerate(F)}
amap={'MBA':0,'IMB':0,'OMB':0,'MCA':0,'TJN':1,'CEN':2,'TNO':3,'AMO':4,'APO':4,'ATE':4,'AST':0,'HYA':6}
for r in A['data']:
    if any(r[ix[k]] is None for k in ('e','q','epoch_mjd','ma','i','om','w')): continue
    ecc=float(r[ix['e']]); q=float(r[ix['q']]); ep=float(r[ix['epoch_mjd']])+2400000.5; M=math.radians(float(r[ix['ma']]))
    if ecc<1:
        a=q/(1-ecc); n=K/a**1.5; M=(M+math.pi)%(2*math.pi)-math.pi; tp=ep-M/n
    else:
        a=q/(ecc-1); n=K/a**1.5; tp=ep-M/n
    sm+=[q,ecc,math.radians(float(r[ix['i']])),math.radians(float(r[ix['om']])),math.radians(float(r[ix['w']])),tp-2451545.0]
    scl.append(amap.get(r[ix['class']],0)); snm.append(re.sub(r'\s*\(.*\)\s*$','',r[ix['full_name']].strip()) or r[ix['full_name']].strip())
Cm=json.load(open('raw/ks_com.dat')); F=Cm['fields']; ix={k:i for i,k in enumerate(F)}
for r in Cm['data']:
    if any(r[ix[k]] is None for k in ('e','q','tp','i','om','w')): continue
    ecc=float(r[ix['e']]); q=float(r[ix['q']]); tp=float(r[ix['tp']])
    if q<0.05: continue   # sungrazers: destroyed at perihelion
    sm+=[q,ecc,math.radians(float(r[ix['i']])),math.radians(float(r[ix['om']])),math.radians(float(r[ix['w']])),tp-2451545.0]
    scl.append(5 if ecc<0.999 else 6); snm.append(r[ix['full_name']].strip())
print('small',len(scl),collections.Counter(scl))

# ---------------- moons (Celestia catalogue: JPL mean elements) ----------------
POLE={'Mars':(317.681,52.887),'Jupiter':(268.057,64.495),'Saturn':(40.589,83.537),'Uranus':(257.311,-15.175),'Neptune':(299.36,43.46),'Pluto':(132.993,-6.163)}
PIDX={'Mars':5,'Jupiter':6,'Saturn':7,'Uranus':8,'Neptune':9,'Pluto':10}
def unit(v): v=np.array(v,float); return v/np.linalg.norm(v)
def num(blk,k):
    m=re.search(r'^\s*'+k+r'\s+(-?[\d.eE+-]+)',blk,re.M); return float(m.group(1)) if m else None
moons=[]
for fn,major in (('raw/cel_solarsys.ssc',1),('raw/cel_mm.ssc',0),('raw/cel_dwarfplanets.ssc',1)):
    for name,par,blk in entries(fn):
        p=par.replace('Sol/','')
        if p not in PIDX: continue
        eo=sub(blk,'EllipticalOrbit'); of=sub(blk,'OrbitFrame')
        if eo is None: continue
        if of and 'EclipticJ2000' in of: Fm=np.eye(3)
        elif of and 'TwoVector' in of:
            vs=re.findall(r'Vector\s*\[\s*([-\d.eE]+)\s+([-\d.eE]+)\s+([-\d.eE]+)\s*\]',of); x=unit([float(t) for t in vs[0]]); z=unit([float(t) for t in vs[1]])
            x=unit(x-z*np.dot(x,z)); y=np.cross(z,x); Fm=R@np.column_stack([x,y,z])
        elif of and 'EquatorJ2000' in of: Fm=R
        else:
            ra,de=[math.radians(t) for t in POLE[p]]; z=np.array([math.cos(de)*math.cos(ra),math.cos(de)*math.sin(ra),math.sin(de)]); x=unit(np.cross([0,0,1],z)); y=np.cross(z,x); Fm=R@np.column_stack([x,y,z])
        P=num(eo,'Period'); ecc=num(eo,'Eccentricity') or 0; a=num(eo,'SemiMajorAxis'); q=num(eo,'PericenterDistance')
        if a is None and q is not None: a=q/(1-ecc)
        if a is None or P is None: continue
        inc=math.radians(num(eo,'Inclination') or 0); O=math.radians(num(eo,'AscendingNode') or 0)
        w=num(eo,'ArgOfPericenter'); lp=num(eo,'LongOfPericenter'); M=num(eo,'MeanAnomaly'); ml=num(eo,'MeanLongitude')
        w=math.radians(w) if w is not None else (math.radians(lp)-O if lp is not None else 0)
        M=math.radians(M) if M is not None else (math.radians(ml)-w-O if ml is not None else 0)
        ep=num(eo,'Epoch') or 2451545.0
        cO,sO,ci,si,cw,sw=math.cos(O),math.sin(O),math.cos(inc),math.sin(inc),math.cos(w),math.sin(w)
        Pv=Fm@np.array([cO*cw-sO*sw*ci, sO*cw+cO*sw*ci, sw*si]); Qv=Fm@np.array([-cO*sw-sO*cw*ci, -sO*sw+cO*cw*ci, cw*si])
        rad=num(blk,'Radius'); sa=re.search(r'SemiAxes\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)',blk)
        if rad is None and sa: rad=(float(sa.group(1))*float(sa.group(2))*float(sa.group(3)))**(1/3)
        A_=Pv*a; B_=Qv*a*math.sqrt(1-ecc*ecc)
        moons.append([name.split(':')[0],PIDX[p],major,round(rad or 1,1),round(P,9),round(ecc,6),round(M%(2*math.pi),6),ep]+[round(float(t),1) for t in list(A_)+list(B_)])
print('moons',len(moons),collections.Counter(m[1] for m in moons)); print([m[0] for m in moons if m[2]])
js='const CATALOG='+json.dumps({'sat':{'jd':T0,'n':len(cls),'el':b64(sat,'f'),'cls':base64.b64encode(bytes(cls)).decode(),'names':'\n'.join(names)},
  'small':{'n':len(scl),'el':b64(sm,'f'),'cls':base64.b64encode(bytes(scl)).decode(),'names':'\n'.join(snm)},'moons':moons},separators=(',',':'),ensure_ascii=False)+';\n'
open('src/catalog.js','w').write(js); print(len(js))
