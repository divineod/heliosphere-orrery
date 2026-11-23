import json, csv, math, collections, os
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
OUT='earth/'
RAW='raw/'
# ---------- imagery ----------
def save(im,name,q=86): im.convert('RGB').save(OUT+name,quality=q,optimize=True,progressive=True)
bm=Image.open(RAW+'bmng.jpg'); save(bm,'day.jpg',90); save(bm.resize((4096,2048),Image.LANCZOS),'day4k.jpg',88)
sr=Image.open(RAW+'shadedrelief.jpg'); save(sr.crop((0,0,5400,5400)),'terrW.jpg',86); save(sr.crop((5400,0,10800,5400)),'terrE.jpg',86); save(sr.resize((4096,2048),Image.LANCZOS),'terr4k.jpg',86)
save(Image.open(RAW+'tg_night.jpg'),'night.jpg',85); save(Image.open(RAW+'th_brc.jpg'),'brc.jpg',88); save(Image.open(RAW+'cel_earth-normal.png'),'normal.jpg',88)
save(Image.open(RAW+'cel_moon.jpg'),'moon.jpg',88)
for p in ['mercury','venus','mars','jupiter','saturn','uranus','neptune','pluto']: save(Image.open(RAW+'cel_%s.jpg'%p).resize((2048,1024),Image.LANCZOS),p+'.jpg',86)
# ---------- vectors ----------
q=lambda v: int(round(v*100))
def enc(line):            # delta-encoded [lon*100, lat*100,...]
    out=[]; px=py=0
    for lon,lat in line:
        x,y=q(lon),q(lat)
        if out and x==px and y==py: continue
        out+= [x-px,y-py]; px,py=x,y
    return out
def lines_of(geom):
    t=geom['type']; c=geom['coordinates']
    if t=='LineString': return [c]
    if t=='MultiLineString': return c
    if t=='Polygon': return c
    if t=='MultiPolygon': return [r for p in c for r in p]
    return []
G={}
cj=json.load(open(RAW+'ne_50m_admin_0_countries.geojson')); countries=[]
for f in cj['features']:
    p=f['properties']; rings=[r for r in lines_of(f['geometry']) if len(r)>=4]
    countries.append([p.get('NAME_LONG') or p['NAME'], round(p.get('LABEL_X') or 0,2), round(p.get('LABEL_Y') or 0,2), int(p.get('POP_EST') or 0), p.get('CONTINENT',''), p.get('SUBREGION',''), int(p.get('LABELRANK') or 5), [enc(r) for r in rings]])
G['countries']=countries
def layer(fn,minpts=2,filt=None):
    out=[]
    for f in json.load(open(fn))['features']:
        if filt and not filt(f['properties']): continue
        if not f['geometry']: continue
        for l in lines_of(f['geometry']):
            if len(l)>=minpts: out.append(enc([c[:2] for c in l]))
    return out
G['states']=layer(RAW+'ne_50m_admin_1_states_provinces_lines.geojson')
G['rivers']=layer(RAW+'ne_50m_rivers_lake_centerlines.geojson')+layer(RAW+'ne_50m_lakes.geojson')
G['plates']=layer(RAW+'plates.json')
cities=[]
for f in json.load(open(RAW+'ne_10m_populated_places_simple.geojson'))['features']:
    p=f['properties']; cities.append([p['name'], round(p['longitude'],3), round(p['latitude'],3), int(p.get('pop_max') or 0), int(p.get('scalerank') or 10), p.get('adm0name') or '', 1 if 'capital' in (p.get('featurecla') or '').lower() and 'Admin-0' in p.get('featurecla','') else 0])
cities.sort(key=lambda c:(c[4],-c[3])); G['cities']=cities
seas=[]
for f in json.load(open(RAW+'ne_50m_geography_marine_polys.geojson'))['features']:
    p=f['properties']; rs=lines_of(f['geometry']); r=max(rs,key=len)
    if not p.get('name'): continue
    xs=[c[0] for c in r]; ys=[c[1] for c in r]
    lon=(min(xs)+max(xs))/2 if max(xs)-min(xs)<300 else 180.0
    seas.append([p['name'], round(lon,1), round(sum(ys)/len(ys),1), int(p.get('scalerank') or 5)])
G['seas']=seas
G['peaks']=[[f['properties'].get('name') or '', round(f['geometry']['coordinates'][0],3), round(f['geometry']['coordinates'][1],3), int(f['properties'].get('elevation') or 0)] for f in json.load(open(RAW+'ne_10m_geography_regions_elevation_points.geojson'))['features'] if f['properties'].get('name')]
ap=[]; idx={}
for r in csv.reader(open(RAW+'airports.dat',encoding='utf-8')):
    if len(r)<9 or len(r[4])!=3: continue
    idx[r[4]]=len(ap); ap.append([r[4], r[1], r[2], r[3], round(float(r[7]),3), round(float(r[6]),3), int(float(r[8]))])
pairs=set()
for r in csv.reader(open(RAW+'routes.dat',encoding='utf-8')):
    if len(r)>4 and r[2] in idx and r[4] in idx and r[2]!=r[4]: a,b=idx[r[2]],idx[r[4]]; pairs.add((min(a,b),max(a,b)))
deg=collections.Counter(); 
for a,b in pairs: deg[a]+=1; deg[b]+=1
for i,a in enumerate(ap): a.append(deg[i])
G['airports']=ap; G['routes']=[v for pr in sorted(pairs) for v in pr]
G['volcanoes']=[[r['Volcano Name'], r['Country'], r['Type'], round(float(r['Longitude']),3), round(float(r['Latitude']),3), int(float(r['Elev'] or 0)), r['Last Known']] for r in csv.DictReader(open(RAW+'volc.csv',encoding='latin-1')) if r['Latitude'] and r['Longitude']]
qk=[]
for r in csv.DictReader(open(RAW+'quakes.csv')):
    try: qk+= [q(float(r['Longitude'])), q(float(r['Latitude'])), int(round(float(r['Magnitude'])*10)), int(r['Date'][-4:])]
    except Exception: pass
G['quakes']=qk
js='window.GEO='+json.dumps(G,separators=(',',':'),ensure_ascii=False)+';'
open(OUT+'geo.js','w').write(js)
print({k:len(v) for k,v in G.items()}, 'routes pairs',len(pairs), 'geo.js MB',len(js.encode())/1e6)
tot=0
for f in sorted(os.listdir(OUT)): s=os.path.getsize(OUT+f); tot+=s; print(f, s//1024,'KB')
print('total MB',tot/1e6)
