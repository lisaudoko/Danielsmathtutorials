import json,re,math,collections
from fractions import Fraction as F
from itertools import product
D=json.load(open('dump.json'))
SUP=str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹⁻','0123456789-')
def norm(s):
    # rebuild unicode powers split by the dump
    s=s.replace('**2⁰','²⁰')
    s=re.sub(r'10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*)\*\*(\d)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)(?!\()',lambda m:'10^('+(m[1].translate(SUP)+m[2]+m[3].translate(SUP))+')',s)
    s=re.sub(r'10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)',lambda m:'10^('+m[1].translate(SUP)+')',s)
    return re.sub(r'10\*\*\((-?\d+)\)',r'10^(\1)',s)
def val(s):
    s=norm(s).replace(',','').replace('$','').replace('×1','1') if not re.match(r'^×',s) else s[1:]
    m=re.match(r'^(-?[\d.]+) × 10\^\((-?\d+)\)',s)
    if m:return float(m[1])*10**int(m[2])
    m=re.match(r'^10\^\((-?\d+)\)',s)
    if m:return 10.0**int(m[1])
    m=re.match(r'^\(\((-?[\d.]+)\)/\((-?[\d.]+)\)\)',s)
    if m:return float(m[1])/float(m[2])
    m=re.match(r'^([+-]?[\d.]+)',s);return float(m[1]) if m else None
def n(q):
    q=norm(q).replace(',','');out=[]
    for m in re.finditer(r'(?<![\w.^(])(-?\d+(?:\.\d+)?)(?: × 10\^\((-?\d+)\))?',q):out.append(float(m[1])*10**int(m[2] or 0))
    return out
def near(o,r,tol=.007):
    e=[i for i,z in enumerate(o) if val(z) is not None and abs(val(z)-r)<=max(abs(r)*tol,1e-12)]
    if len(e)>1:e=[min(e,key=lambda i:abs(val(o[i])-r))]if len({val(o[i]) for i in e})>1 else e
    return e
def txt(o,s):return [i for i,z in enumerate(o) if z==s]
V={}
def num(k,f):V[k]=lambda q,o:near(o,f(q,n(q)))
g=9.81;pi=math.pi
num('sda.str',lambda q,a:a[0]*a[2]/(a[0]+a[1]))
def var(q,a):
    m=re.search(r'For (\d+) values, Σx = (\d+) and Σx\*\*2 = (\d+)',q);N,x,y=map(int,m.groups());v=y/N-(x/N)**2;return v if 'variance' in q else v**.5
num('sdb.var',var)
num('sdb.trm',lambda q,a:sum(sorted(a[-10:])[1:9])/8)
num('sdb.box',lambda q,a:a[4]-a[0] if 'the range' in q else (a[3]-a[1])/(2 if 'semi' in q else 1))
def ctg(q,o):
    m=re.search(r'Male (\d+) (\d+) Female (\d+) (\d+)',q);a,b,c,d=map(int,m.groups());return near(o,a/(a+c) if 'student is male' in q else c/(c+d),1e-9)
V['sdc.ctg']=ctg
num('sdc.vrx',lambda q,a:float(re.search(r'\*\*2\) = (\d+(?:\.\d+)?)',q)[1])-float(re.search(r'E\(X\) = (\d+(?:\.\d+)?)',q)[1])**2)
def cdf(q,a):
    f=[0]+list(map(float,re.search(r'F\(x\) ([\d. ]+?) *What',q)[1].split()));i=int(re.search(r'P\(X = (\d)',q)[1]);return f[i]-f[i-1]
num('sdc.cdf',cdf)
def cnd(q,a):
    m=re.search(r'P\(A\) = (\d+(?:\.\d+)?), P\(B\) = (\d+(?:\.\d+)?) and P\(A ∩ B\) = (\d+(?:\.\d+)?)',q);A,B,C=map(float,m.groups());return C/B if 'A | B' in q else C/A
num('sdc.cnd',cnd)
def uni(q,a):
    A,B=float(re.search(r'P\(A\) = (\d+(?:\.\d+)?)',q)[1]),float(re.search(r'P\(B\) = (\d+(?:\.\d+)?)',q)[1]);t=0 if 'exclusive' in q else A*B;return A+B-t
num('sdc.uni',uni)
def tbl(q,a):
    if 'What is k' in q:return 1-sum(float(z) for z in re.findall(r'0\.\d+',q))
    m=re.search(r'x ([\d ]+?) *P\(X = x\) ([\d. ]+?) *What is (.*)\?',q);x=list(map(int,m[1].split()));p=list(map(float,m[2].split()));E=sum(i*j for i,j in zip(x,p))
    return E if m[3]=='E(X)' else sum(i*i*j for i,j in zip(x,p))-E*E
num('sdc.tbl',tbl)
def lin(q,a):
    e,v=float(re.search(r'E\(X\) = (-?\d+)',q)[1]),float(re.search(r'Var\(X\) = (\d+)',q)[1]);m=re.search(r'What is (E|Var)\((\d+)X ([+-]) (\d+)',q);A=int(m[2]);b=int(m[3]+m[4]);return A*A*v if m[1]=='Var' else A*e+b
num('sdc.lin',lin)
def B(q):m=re.search(r'B\((\d+), ([\d.]+)\)',q);return int(m[1]),float(m[2])
def bn(q,a):
    N,p=B(q);m=re.search(r'P\(X (=|≤|≥|<|>) (\d+)\)',q);r=int(m[2]);P=lambda i:math.comb(N,i)*p**i*(1-p)**(N-i);f={'=':[r],'≤':range(r+1),'≥':range(r,N+1),'<':range(r),'>':range(r+1,N+1)}[m[1]];return sum(map(P,f))
V['sdd.bin']=lambda q,o:[i for i,z in enumerate(o) if abs(val(z)-bn(q,0))<.000501]
num('sdd.mev',lambda q,a:(lambda N,p:N*p if 'mean' in q or 'E(X)' in q else N*p*(1-p)**(1) if 'variance' in q or 'Var' in q else (N*p*(1-p))**.5)(*B(q)))
V['sdd.apx']=lambda q,o:(lambda N,p:[i for i,z in enumerate(o) if (lambda t:abs(t[0]-N*p)<1e-6 and abs(t[1]-N*p*(1-p))<.006)([float(w) for w in re.findall(r'[\d.]+',z)])])(*B(q))
Phi=lambda z:.5*(1+math.erf(z/2**.5))
def nor(q,a):
    m=re.search(r'N\((\d+), (\d+)\)',q);mu,s=int(m[1]),int(m[2])**.5;t=re.search(r'find P\((.*?)\)',q)[1]
    k=re.match(r'^X ([<>]) (\d+)',t)
    if k:z=(int(k[2])-mu)/s;return Phi(z) if k[1]=='<' else 1-Phi(z)
    k=re.match(r'^(\d+) < X < (\d+)',t);return Phi((int(k[2])-mu)/s)-Phi((int(k[1])-mu)/s)
V['sdd.nor']=lambda q,o:[i for i,z in enumerate(o) if abs(val(z)-nor(q,0))<.0003]
def ccr(q,o):
    m=re.search(r'P\(X (≤|≥|<|>|=) (\d+)\)',q);r=int(m[2]);h=lambda v:f'{v:g}'
    return txt(o,{'≤':f'P(Y < {h(r+.5)})','<':f'P(Y < {h(r-.5)})','≥':f'P(Y > {h(r-.5)})','>':f'P(Y > {h(r+.5)})','=':f'P({h(r-.5)} < Y < {h(r+.5)})'}[m[1]])
V['sdd.ccr']=ccr
num('sde.se',lambda q,a:a[1]/a[0]**.5)
def ci(q,o):
    m=re.search(r'sample of (\d+) has mean (\d+).*?is ([\d.]+)\. .*?z = ([\d.]+)',q);N,mu,s,z=map(float,m.groups());w=z*s/N**.5
    return [i for i,t in enumerate(o) if (lambda p:abs(float(p[0])-(mu-w))<.006 and abs(float(p[1])-(mu+w))<.006)(re.findall(r'-?[\d.]+',t))]
V['sde.ci']=ci
def zst(q,o):
    m=re.search(r'μ = (\d+)\. A sample of (\d+) has mean ([\d.]+) and σ = (\d+)',q);M,N,x,s=map(float,m.groups());r=(x-M)/(s/N**.5);return [i for i,t in enumerate(o) if abs(val(t)-r)<.0051]
V['sde.zst']=zst
num('sdf.exp',lambda q,a:a[1]*a[2]/a[0])
def df(q,a):m=re.search(r'(\d) × (\d)',q);return (int(m[1])-1)*(int(m[2])-1)
num('sdf.df',df)
def reg(q,o):
    m=re.search(r'gradient (-?\d+).*point \((\d+), (\d+)\)',q)
    if m:r=int(m[3])-int(m[1])*int(m[2])
    else:
        m=re.search(r'y = (\d+) ([+-]) (\d*)x\. .*x = (\d+)',q);r=int(m[1])+int(m[2]+(m[3] or '1'))*int(m[4])
    return [i for i,t in enumerate(o) if val(t)==r]
V['sdf.reg']=reg
def prj(q,a):
    v,h=a[0],a[1];return v/g if 'time to' in q else v*v/2/g if 'maximum height' in q else 2*v*h/g
num('fya.prj',prj)
def imp(q,a):
    if 'rebounds' in q:return a[0]*(a[1]+a[2])
    if 'stick' in q:return (a[0]*a[1]-a[2]*a[3])/(a[0]+a[2])
    raise Exception(q)
V['fya.imp']=lambda q,o:near(o,imp(q,n(q)),1e-3)
num('fya.eng',lambda q,a:.5*a[0]*a[1]**2/a[2])
num('fyb.cir',lambda q,a:2*pi/a[0] if 'disc' in q else a[0]*a[1]**2/a[2] if 'force' in q else a[0]**2/a[1])
def grv(q,o):
    k=int(re.search(r'made (\d)|of (\d) Earth',q)[1] or re.search(r'of (\d) Earth',q)[1]);return txt(o,f'g/{k*k}' if 'Earth’s' in q else f'It is divided by {k*k}')
V['fyb.grv']=grv
def shm(q,o):
    a=n(q)
    if 'pendulum' in q:return txt(o,f'becomes {int(a[0]**.5)} times as great')
    return near(o,a[0]*a[1] if 'amplitude' in q else 2*pi*(a[0]/a[1])**.5)
V['fyc.shm']=shm
num('fyc.two',lambda q,a:a[0]*1e-9*a[2]/(a[1]*1e-3)*1e3)
num('fyd.pow',lambda q,a:(-1 if 'diverging' in q else 1)*100/a[0])
num('fyd.db',lambda q,a:10**(a[0]/10) if 'Machine' in q else 10*math.log10(a[0]/1e-12))
num('fyd.len',lambda q,a:a[1]/a[0] if 'magnification' in q else 1/(1/a[1]-1/a[0]))
num('fye.fst',lambda q,a:a[0]-a[1] if 'done by' in q else a[0]+a[1])
num('fye.ide',lambda q,a:a[0]*8.31*(a[1]+273)/a[2]/1000)
num('fye.cnd',lambda q,a:(lambda m:float(m[1])*float(m[2])*float(m[4])/float(m[3]))(re.search(r'k = (\d+) .*section ([\d.]+) .*length ([\d.]+) m.*by (\d+)',q)))
def yng(q,a):
    m=re.search(r'length (\d+) m and cross-section (\d+) .*stretches by ([\d.]+) mm under a load of (\d+)',q);l,A,e,f=map(float,m.groups());st,sn=f/(A*1e-6),e*1e-3/l;return st if 'the stress' in q else sn if 'the strain' in q else st/sn
num('fyf.yng',yng)
num('fyf.est',lambda q,a:.5*a[1]*a[0]/100 if 'spring' in q else a[0]*a[1]*g/1000)
num('fza.emf',lambda q,a:a[0]/(a[1]+a[2]) if 'current' in q else a[0]-a[1]*a[2])
num('fza.cap',lambda q,a:(a[0]+a[1] if 'parallel' in q else a[0]*a[1]/(a[0]+a[1])) if 'combined' in q else .5*a[0]*a[1]**2/1000 if 'energy' in q else a[0]*a[1]/1000)
num('fza.fld',lambda q,a:a[1]/a[0])
num('fzb.bil',lambda q,a:a[0]*a[1]*a[2]/1000)
num('fzb.far',lambda q,a:a[0]*a[1]/1000/a[2])
num('fzc.rms',lambda q,a:a[0]**2/2/a[1] if 'power' in q else a[0]/2**.5 if 'What is its r.m.s' in q else a[0]*2**.5)
num('fzc.trf',lambda q,a:a[2]*a[1]/a[0])
num('fzd.gan',lambda q,a:-a[0]/a[1] if q.startswith('An inverting') else 1+a[0]/a[1])
G={'AND':lambda a,b:a&b,'OR':lambda a,b:a|b,'NAND':lambda a,b:1-(a&b),'NOR':lambda a,b:1-(a|b)}
def two(q,o):
    m=re.search(r'A = (\d) and B = (\d) go into an? (\w+) gate.*C = (\d) go into an? (\w+) gate',q);x=G[m[3]](int(m[1]),int(m[2]));return txt(o,f'First gate {x}, final output {G[m[5]](x,int(m[4]))}')
V['fzd.two']=two
def pho(q,o):
    a=n(q);r=a[1]-a[0] if q.startswith('Photoelectrons') else a[0]-a[1];return [i for i,t in enumerate(o) if abs(val(t)-r)<.006]
V['fze.pho']=pho
num('fze.eph',lambda q,a:6.63e-34*a[0])
num('fzf.dcy',lambda q,a:math.log(2)/(a[0]*60) if 'half-life' in q else a[0]*a[1])
num('fzf.mev',lambda q,a:931*a[0])
def hlf(q,a):
    if 'falls from' in q:return a[2]/math.log2(a[0]/a[1])
    return a[1]*.5**(a[2]/a[0])
V['fzf.hlf']=lambda q,o:[i for i,t in enumerate(o) if abs(val(t)-hlf(q,n(q)))<1e-6]
num('kab.bnd',lambda q,a:a[0]-a[1])
def hes(q,a):x,y,z=[float(re.search(k+r' = (-?\d+)',q)[1]) for k in 'XYZ'];return y+z-x
num('kab.hes',hes)
AR=dict(H=1,C=12,N=14,O=16,S=32)
def form(s):
    s=s.translate(str.maketrans('₀₁₂₃₄₅₆₇₈₉','0123456789'));c=collections.Counter()
    for e,k in re.findall(r'([A-Z])(\d*)',s):c[e]+=int(k or 1)
    return c
def emp(q,o):
    P={e:float(p) for p,e in re.findall(r'([\d.]+)% ([A-Z])',q)};r=[]
    for i,z in enumerate(o):
        c=form(z);M=sum(AR[e]*k for e,k in c.items());G_=math.gcd(*c.values())
        if set(c)==set(P) and G_==1 and all(abs(100*AR[e]*c[e]/M-P[e])<.6 for e in P):r.append(i)
    return r
V['kab.emp']=emp
def ord_(q,o):
    m=re.search(r'Rate 0.1 0.1 (\d+) 0.2 0.1 (\d+) 0.1 0.2 (\d+)',q);r,a,b=map(int,m.groups());return txt(o,f'A: {int(math.log2(a/r))}, B: {int(math.log2(b/r))}')
V['kac.ord']=ord_
def rte(q,a):m=re.search(r'k = ([\d.]+) .*A\] = ([\d.]+) and \[B\] = ([\d.]+)',q);k,A,B_=map(float,m.groups());return k*A*B_**2
num('kac.rte',rte)
def ph(q,o):
    a=n(q)
    if 'hydrochloric' in q:r=-math.log10(a[0])
    elif 'hydroxide' in q:r=14+math.log10(a[0])
    else:r=-math.log10((a[0]*float(re.search(r'of a ([\d.]+)',q)[1]))**.5)
    return [i for i,t in enumerate(o) if abs(val(t)-r)<.0501]
V['kad.ph']=ph
def cel(q,a):x=re.findall(r'= ([+-]?[\d.]+) V',q);return abs(float(x[0])-float(x[1]))
num('kad.cel',cel)
num('kad.ksp',lambda q,a:4*a[0]**3 if 'MX₂' in q else a[0]**2)
num('kbc.unc',lambda q,a:float(re.search(r'±([\d.]+)',q)[1])/a[0]*100)
def rdx(q,a):m=re.search(r'^(\d+) \S+ of ([\d.]+) .*?with (\d+)',q);v,c,w=map(float,m.groups());return 5*c*v/w
num('kbc.rdx',rdx)
num('kbc.grv',lambda q,a:a[0]/233*(96 if 'grams' in q else 1))
def bl(q,a):e=float(re.search(r'ε = (\d+)',q)[1]);m=re.search(r'absorbance ([\d.]+)',q);return float(m[1])/e if m else e*float(re.search(r'of a ([\d.]+)',q)[1])
num('kbd.bl',bl);num('kbd.rf',lambda q,a:a[0]/a[1])
def mag(q,a):
    if q.startswith('A photo'):m=re.search(r'×(\d+)\. A cell measures ([\d.]+)',q);return float(m[2])*1000/float(m[1])
    return a[1]*1000/a[0]
V['lbb.mag']=lambda q,o:[i for i,z in enumerate(o) if abs(float(re.search(r'[\d.]+',z)[0])-mag(q,n(q)))<1e-6]
D_=lambda q:[float(x.replace(',','')) for x in re.findall(r'\$([\d,]+(?:\.\d+)?)',q)]
def dtr(q,a):c,x,y=D_(q);p=[float(z) for z in re.findall(r'an? ([\d.]+) chance',q)];return p[0]*x+p[1]*y-c
num('nbb.dtr',dtr)
def wcp(q,a):d=D_(q);return d[0]-sum(d[1:])
num('nbe.wcp',wcp)
def rat(q,a):
    d=D_(q)
    return d[0]/d[1] if 'current ratio' in q or 'turnover' in q else (d[0]-d[1])/d[2] if 'acid' in q else d[1]/d[0]*100
num('nbf.rat',rat)
def inv(q,a):
    d=D_(q)
    return d[0]/d[1] if 'payback' in q else (d[1]-d[0])/int(re.search(r'over (\d)',q)[1])/d[0]*100
num('nbf.inv',inv)
num('nca.cap',lambda q,a:a[1]/a[0]*100 if 'plant' in q else sum(a[:3])/3)
def bep(q,a):
    d=D_(q);m=re.search(r'when (\d+) units',q);return int(m[1])*(d[1]-d[2])-d[0] if m else d[0]/(d[1]-d[2])
num('ncb.bep',bep)
def eoq(q,a):
    if 'Annual' in q:
        c=[(2*a[0]*D_(q)[0]/D_(q)[1])**.5][0];return c
    return a[0]*a[1]+a[2]
num('ncb.eoq',eoq)
def prd(q,o):
    m=re.search(r'made (\d+) units last week.*made (\d+) units',q);return txt(o,f'It rose by {(int(m[2])/int(m[1])-1)*100:g}%')
V['ncb.prd']=prd
def ped(q,o):
    p=[float(x) for x in re.findall(r'([\d.]+)%',q)]
    if 'Total revenue' in q:return txt(o,'fall' if float(re.search(r'is -(\d+(?:\.\d+)?)',q)[1])>1 else 'rise')
    r=p[1]/p[0]
    if 'cross' in q:return txt(o,f'-{r:g}, so X and Y are complements')
    return [i for i,t in enumerate(o) if abs(val(t)-(r if 'income' in q.lower() else -r))<1e-9]
V['oba.ped']=ped
def cst(q,a):f,v=D_(q);u=int(re.search(r'output of (\d+)',q)[1]);return (f+v if 'total cost?' in q else f if 'fixed cost?' in q else v)/u
V['obb.cst']=lambda q,o:[i for i,z in enumerate(o) if abs(val(z)-cst(q,0))<.0051]
def mgn(q,a):
    d=D_(q)
    if d:return d[1]-d[0]
    m=re.search(r'grows (\d+) .*grows (\d+)',q);return int(m[2])-int(m[1])
num('obb.mgn',mgn)
num('obe.mrp',lambda q,a:a[0]*D_(q)[0] if 'extra worker' in q else D_(q)[0]-D_(q)[1])
num('obf.gin',lambda q,a:a[0]/(a[0]+a[1]))
def gdp(q,a):
    if 'Nominal' in q:return D_(q)[0]/float(re.search(r'index is (\d+)',q)[1])*100
    f=lambda w:int(re.search(w+r' (\d+)',q)[1]);return f('consumption is')+f('investment')+f('spending')+f('exports')-f('imports')
num('oca.gdp',gdp)
def mul(q,a):
    if 'function' in q:m=re.search(r'C = (\d+) \+ ([\d.]+)Y.*is (\d+)\?',q);return int(m[1])+float(m[2])*int(m[3])
    if 'to save, tax' in q:return 1/sum(float(x) for x in re.findall(r'0\.\d+',q))
    return D_(q)[0]/(1-float(re.search(r'consume is ([\d.]+)\.',q)[1]))
num('ocb.mul',mul)
def rte2(q,a):
    if 'index' in q:return (a[1]-a[0])/a[0]*100
    return a[1]/(a[0]+a[1])*100
num('occ.rte',rte2)
num('ocd.crd',lambda q,a:D_(q)[0]/(a[0]/100))
num('ocf.tot',lambda q,a:a[0]/a[1]*100)
num('qag.pct',lambda q,a:a[0]*3.6 if 'angle' in q else a[0]/a[1]*100)
C=collections.defaultdict(collections.Counter);ex={};dup=collections.Counter()
for d in D:
    k=d['k']
    vs=[val(z) for z in d['o']]
    if k in V and None not in vs and len({(round(x,9) if abs(x)>1e-6 else x) for x in vs})<4 and not any(c.isalpha() for c in d['o'][0] if False):dup[k]+=1;ex.setdefault('dup'+k,d)
    if k not in V:continue
    try:r=V[k](d['q'],d['o'])
    except Exception as e:C[k]['ERR']+=1;ex.setdefault(k,(repr(e)[:150],d['q'],d['o']));continue
    s='ok' if r==[d['a']] else 'MULTI' if d['a'] in r else 'BAD';C[k][s]+=1
    if s!='ok':ex.setdefault(k,(s,r,d))
print('new skills',len(C),'agreed',sum(c['ok'] for c in C.values()),'of',sum(sum(c.values()) for c in C.values()))
for a in C:
    if set(C[a])!={'ok'}:print(a,dict(C[a]),ex[a])
print('same value twice',dict(dup))
print({k:v for k,v in ex.items() if k.startswith('dup')});print('missing',set(V)-set(C))
