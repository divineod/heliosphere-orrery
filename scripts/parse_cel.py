import re,collections,json,math
KEYS=r'(OrbitFrame|EllipticalOrbit|\{|\}|Epoch|Period|SemiMajorAxis|Eccentricity|Inclination|AscendingNode|ArgOfPericenter|MeanAnomaly|EclipticJ2000|PericenterDistance|MeanLongitude|LongOfPericenter)'
def entries(fn):
    s=open(fn).read(); out=[]
    for m in re.finditer(r'^(?:Modify\s+|Replace\s+)?"([^"]+)"\s+"([^"]+)"\s*\n\{',s,re.M):
        i=m.end(); d=1
        while d and i<len(s):
            c=s[i]
            if c=='#':
                j=s.find('\n',i); line=s[i:j]
                if re.match(r'#\s*'+KEYS,line):
                    i+=1; continue
                i=j; continue
            if c=='{': d+=1
            elif c=='}': d-=1
            i+=1
        blk=s[m.end():i]
        blk='\n'.join(re.sub(r'^(\s*)#\s*(?='+KEYS+')',r'\1',l) for l in blk.split('\n'))
        out.append((m.group(1),m.group(2),blk))
    return out
def sub(blk,key):
    m=re.search(key+r'\s*\{',blk)
    if not m: return None
    i=m.end(); d=1
    while d: 
        if blk[i]=='{': d+=1
        elif blk[i]=='}': d-=1
        i+=1
    return blk[m.end():i-1]
if __name__=='__main__':
    for fn in ['cel_solarsys.ssc','cel_mm.ssc','cel_outersys.ssc','cel_dwarfplanets.ssc']:
        es=entries(fn); c=collections.Counter(); par=collections.Counter()
        for n,p,b in es:
            eo=sub(b,'EllipticalOrbit'); of=sub(b,'OrbitFrame')
            k='noorbit' if eo is None else ('ecl' if of and 'EclipticJ2000' in of else 'two' if of and 'TwoVector' in of else 'eq' if of and 'EquatorJ2000' in of else 'meaneq' if of else 'default')
            c[k]+=1; par[p]+=1
        print(fn,len(es),dict(c)); print('  ',dict(par))
    es=entries('cel_mm.ssc'); n,p,b=es[0]; print(n,p); print(sub(b,'OrbitFrame')); print(sub(b,'EllipticalOrbit'))
    for n,p,b in entries('cel_outersys.ssc')[:40]:
        print(n,'|',p,'|', (re.search(r'Class\s+"(\w+)"',b) or [0,''])[1], end=' ; ')
