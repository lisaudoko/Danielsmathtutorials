import json,re,math,collections
from fractions import Fraction as F
import sympy as S
from sympy.parsing.sympy_parser import parse_expr,standard_transformations,implicit_multiplication_application,convert_xor
x,y,k,n,t=S.symbols('x y k n t')
TR=standard_transformations+(implicit_multiplication_application,)
def E(s):return parse_expr(s.replace('×','*').replace('·','*'),transformations=TR,local_dict=dict(x=x,y=y,k=k,n=n,t=t))
D=json.load(open('dump.json'))
for d in D:
    cl=lambda s:re.sub(r'(cm|dm|m)\*\*[23]',r'\1',s)
    d['q']=cl(d['q']);d['o']=[cl(z) for z in d['o']]
nums=lambda s:[float(v.replace(',','')) for v in re.findall(r'(?<![\w.])-?\d[\d,]*\.?\d*',s)]
def num(s):
    s=re.sub(r'US\$|J\$|\$|,|°|%','',s).strip();m=re.match(r'^(-?)\(\((-?[\d.]+)\)/\((-?[\d.]+)\)\)(π?)',s)
    if m:return (-1 if m[1] else 1)*float(m[2])/float(m[3])*(math.pi if m[4] else 1)
    m=re.match(r'^-?[\d.]+(π?)',s);return float(m[0].rstrip('π'))*(math.pi if m[1] else 1) if m else None
V={};
def v(key):
    def d(f):V[key]=f;return f
    return d
def eqv(f):  # numeric answer, unique among options
    def g(q,o):
        r=f(q,o);ex_=[i for i,z in enumerate(o) if num(z) is not None and abs(num(z)-r)<=max(1e-9,abs(r)*1e-6)];return ex_ or [i for i,z in enumerate(o) if num(z) is not None and abs(num(z)-r)<=max(.006,abs(r)*.006)]
    return g
def sy(f):   # symbolic equality
    def g(q,o):
        r=f(q,o);out=[]
        for i,z in enumerate(o):
            try:
                if S.simplify(E(z)-r)==0:out.append(i)
            except Exception:pass
        return out
    return g
def sols(f):
    def g(q,o):
        r=sorted(map(float,f(q,o)));return [i for i,z in enumerate(o) if 'only' not in z and sorted(nums(z.replace('x =',' ')))==r or('only' in z and nums(z)==r)]
    return g
N=nums
def lhs(q,a='Solve ',b=' ='):return q.split(a)[1].split(b)[0]
V['num.hcf']=eqv(lambda q,o:(math.gcd if 'highest' in q else math.lcm)(*map(int,N(q)[-2:])))
V['num.std']=lambda q,o:[i for i,z in enumerate(o) if (m:=re.match(r'([\d.]+) × 10\*\*\((-?\d+)\)',z)) and 1<=float(m[1])<10 and abs(float(m[1])*10**int(m[2])-N(q)[0])<1e-9]
V['num.sf']=lambda q,o:[i for i,z in enumerate(o) if z.rstrip('0')==('%.3g'%float(q.split()[0])).rstrip('0') and len(z.lstrip('0.'))==3]
V['num.base']=eqv(lambda q,o:int(re.search(r'is (\d+)_(\d)',q)[1],int(re.search(r'_(\d)',q)[1])))
V['num.seq']=sy(lambda q,o:(lambda a:a[0]+(n-1)*(a[1]-a[0]))([int(z) for z in N(q)[:4]]))
V['num.ratio']=eqv(lambda q,o:(lambda a:a[0]*a[2]/(a[1]+a[2]))(N(q)))
V['con.prof']=eqv(lambda q,o:(N(q)[1]-N(q)[0])/N(q)[0]*100)
V['con.ci']=eqv(lambda q,o:N(q)[0]*((1+N(q)[1]/100)**2-1))
V['con.hp']=eqv(lambda q,o:(lambda a:a[1]+a[2]*a[3]-a[0])(N(q)))
V['con.tax']=eqv(lambda q,o:N(q)[0]*(1+N(q)[1]/100))
V['con.fx']=eqv(lambda q,o:N(q)[2]/N(q)[1] if len(N(q))>2 else float(re.search(r'for J\$([\d,]+)',q)[1].replace(',',''))/float(re.search(r'J\$([\d.]+)',q)[1]))
V['con.rev']=eqv(lambda q,o:N(q)[1]/(1+(-1 if 'discount' in q else 1)*N(q)[0]/100))
V['set.sub']=eqv(lambda q,o:2**N(q)[0])
def ven(q,o):
    f=re.search(r'FIG\[(.*?)\]',q)[1].split('|');l,m,r,u=map(int,f[3:7]);w=re.search(r'n\((.*?)\)\?',q)[1];r_={'A ∪ B':l+m+r,'A ∩ B':m,'A′':r+u,'A':l+m}[w];return [i for i,z in enumerate(o) if int(z)==r_]
V['set.ven']=ven
V['set.both']=eqv(lambda q,o:(lambda a:a[1]+a[2]+a[3]-a[0])(N(q)))
V['mea.spd']=eqv(lambda q,o:N(q)[0]/(N(q)[1]/60))
V['mea.cyl']=eqv(lambda q,o:22/7*N(q)[0]**2*N(q)[1])
V['mea.sec']=eqv(lambda q,o:(lambda r,a:a/360*22/7*(r*r if 'area' in q else 2*r))(*N(q)[:2]))
V['mea.map']=eqv(lambda q,o:N(q)[1]*N(q)[2]/1e5)
V['mea.err']=eqv(lambda q,o:N(q)[0]+(.5 if 'upper' in q else -.5))
V['mea.sur']=eqv(lambda q,o:(lambda a,b,c:2*(a*b+b*c+a*c))(*N(q)[:3]))
V['al1.exp']=sy(lambda q,o:S.expand(E(q.split('Simplify ')[1].rstrip('.'))))
V['al1.ind']=sy(lambda q,o:S.simplify(E(q.split('Simplify ')[1].rstrip('.'))))
def linq(q,o):
    a,b=q.split('Solve ')[1].rstrip('.').split(' = ');r=S.solve(E(a)-E(b),x)[0];return [i for i,z in enumerate(o) if S.simplify(E(z.split('= ')[1])-r)==0]
V['al1.lin']=V['al1.frac']=linq
V['al2.fac']=lambda q,o:[i for i,z in enumerate(o) if S.expand(E(z)-E(q.split('Factorise ')[1].rstrip('.')))==0]
V['al2.slv']=sols(lambda q,o:S.solve(E(lhs(q)),x))
def sim(q,o):
    a=q.split('Solve ')[1].rstrip('.');e=[(lambda p:E(p[0])-E(p[1]))(z.split(' = ')) for z in a.split(' and ')];r=S.solve(e,[x,y]);return [i for i,z in enumerate(o) if N(z)==[float(r[x]),float(r[y])]]
V['al2.sim']=sim
V['al2.var']=eqv(lambda q,o:(lambda a:a[1]*a[2]/a[0] if 'directly' in q else a[0]*a[1]/a[2])(N(q)))
V['al2.csq']=lambda q,o:[i for i,z in enumerate(o) if S.expand(E(z)-E(re.search(r'Write (.*?) in the',q)[1]))==0]
V['al1.ineq']=lambda q,o:(lambda r:[i for i,z in enumerate(o) if ('>' in z)==True and '>' in z and N(z)[0]==r])(float(S.solve(E(q.split('Solve ')[1].split(' <')[0])-E(q.split('< ')[1].rstrip('.')),x)[0]))
V['fun.ev']=eqv(lambda q,o:float(E(re.search(r'= (.*?)\. What',q)[1]).subs(x,int(re.search(r'f\((-?\d+)\)\?',q)[1]))))
def cmpf(q,o):
    f=E(re.search(r'f\(x\) = (.*?) and',q)[1]);g=x**2;w,a=re.search(r'is (fg|gf)\((\d+)\)',q).groups();a=int(a);r=f.subs(x,a**2) if w=='fg' else f.subs(x,a)**2;return [i for i,z in enumerate(o) if num(z)==float(r)]
V['fun.cmp']=cmpf
def invf(q,o):
    f=E(re.search(r'f\(x\) = (.*?)(?:, x ≠.*?)?\. What',q)[1]);return [i for i,z in enumerate(o) if S.simplify(f.subs(x,E(z))-x)==0]
V['fun.inv']=V['afn.inv']=invf
V['fun.grd']=eqv(lambda q,o:(lambda a:(a[3]-a[1])/(a[2]-a[0]))(N(q)))
def prp(q,o):
    m=float(S.diff(E(q.split('y = ')[1].rstrip('?')),x));r=m if 'parallel' in q else -1/m;return [i for i,z in enumerate(o) if abs(num(z)-r)<1e-6]
V['fun.prp']=prp
def mins(q,o):
    f=E(q.split('y = ')[1].rstrip('?'));h=S.solve(S.diff(f,x),x)[0];return [i for i,z in enumerate(o) if N(z)==[float(h),float(f.subs(x,h))]]
V['fun.min']=mins
def stat(q,o):
    d=sorted(N(q.split(' of ')[1]));r=sum(d)/5 if 'mean' in q else d[2] if 'median' in q else d[-1]-d[0];return [i for i,z in enumerate(o) if num(z)==r]
V['st1.mm']=stat
V['st1.prb']=eqv(lambda q,o:(lambda a:(a[1]+a[2])/sum(a[:3]))(N(q)))
V['st1.pie']=eqv(lambda q,o:N(q)[1]*360/N(q)[0])
V['st1.ftb']=eqv(lambda q,o:(lambda f:sum((i+1)*z for i,z in enumerate(f))/sum(f))(N(q.split('Matches ')[1])[:4]))
V['st1.iqr']=eqv(lambda q,o:(lambda d:d[5]-d[1])(sorted(N(q))))
V['st2.est']=eqv(lambda q,o:(lambda f:(5*f[0]+15*f[1]+25*f[2])/sum(f))(N(q.split('f ')[-1])[:3]))
V['st2.two']=eqv(lambda q,o:(lambda a,b:a*(a-1)/((a+b)*(a+b-1)))(*N(q)[:2]))
V['ge1.pol']=eqv(lambda q,o:180-360/int(re.search(r'(\d+)-sided',q)[1]))
V['ge1.sml']=eqv(lambda q,o:(lambda a:a[1]*a[2]/a[0])(N(q)))
def pyt(q,o):
    f=re.search(r'FIG\[(.*?)\]',q)[1].split('|');b,h,c=f;g=lambda s:float(s.split()[0]);r=math.hypot(g(b),g(h)) if c=='x' else math.sqrt(g(c)**2-g(b)**2);return [i for i,z in enumerate(o) if abs(num(z)-r)<1e-6]
V['ge1.pyt']=pyt
def trg(q,o):
    b,h,c,a=re.search(r'FIG\[(.*?)\]',q)[1].split('|');g=lambda s:float(s.split()[0]);T=math.radians(float(a[:-1]));r=g(c)*math.sin(T) if h=='x' and 'cm' in c else g(c)*math.cos(T) if b=='x' else g(b)*math.tan(T);out=[]
    for i,z in enumerate(o):
        m=re.match(r'(\d+) (÷ )?(sin|cos|tan) (\d+)',z);w=getattr(math,m[3])(math.radians(int(m[4])));w=int(m[1])/w if m[2] else int(m[1])*w
        if abs(w-r)<1e-6:out.append(i)
    return out
V['ge1.trg']=trg
def dst(q,o):
    f=re.search(r'FIG\[(.*?)\]',q)[1].split('|');v0,_,a,b,c=map(float,f[:5]);r=.5*v0*a+v0*(b-a)+.5*v0*(c-b) if 'distance' in q else v0/a;return [i for i,z in enumerate(o) if abs(num(z)-r)<.006]
V['gr2.dst']=V['gr2.acc']=dst
def lp(q,o):
    P=[tuple(map(int,z)) for z in re.findall(r'\((\d+), (\d+)\)',q)];a,b=map(int,re.search(r'P = (\d+)x \+ (\d+)y',q).groups())
    cr=[(P[(i+1)%4][0]-P[i][0])*(P[(i+2)%4][1]-P[(i+1)%4][1])-(P[(i+1)%4][1]-P[i][1])*(P[(i+2)%4][0]-P[(i+1)%4][0]) for i in range(4)];assert all(c>0 for c in cr),'nonconvex'
    r=max(a*p+b*s for p,s in P);return [i for i,z in enumerate(o) if num(z)==r]
V['gr2.lp']=lp
V['gr2.reg']=lambda q,o:[i for i,z in enumerate(o) if E(q.split('satisfies ')[1].split(' <')[0]).subs({x:N(z)[0],y:N(z)[1]})<N(q)[-1]]
V['ge2.cyc']=eqv(lambda q,o:180-N(q.split('FIG')[1].replace('|',' '))[0])
V['ge2.are']=eqv(lambda q,o:.25*N(q)[0]*N(q)[1])
V['ge2.brg']=eqv(lambda q,o:(N(q)[0]+180)%360)
V['ge2.enl']=eqv(lambda q,o:N(q)[0]*N(q)[1]**2)
def sinr(q,o):
    a,A,B=N(q)[:3];r=a*math.sin(math.radians(B))/math.sin(math.radians(A));out=[]
    for i,z in enumerate(o):
        w=eval(re.sub(r'(\d+) sin','\\1*sin',re.sub(r'° sin','°*sin',z)).replace('sin ','s(').replace('°',')'),{'s':lambda d:math.sin(math.radians(d))})
        if abs(w-r)<1e-6:out.append(i)
    return out
V['ge2.sin']=sinr
MX=lambda s:[[float(v) for v in m.split(',')] for m in re.findall(r'\[([-\d,.]+)\]',s)]
V['vm1.mul']=lambda q,o:(lambda m,w:[i for i,z in enumerate(o) if MX(z)[0]==[m[0]*w[0]+m[1]*w[1],m[2]*w[0]+m[3]*w[1]]])(*MX(q))
V['vm1.add']=lambda q,o:(lambda a,b,c:[i for i,z in enumerate(o) if MX(z)[0]==[c*a[0]-b[0],c*a[1]-b[1]]])(*MX(q),float(re.search(r'is (\d)a',q)[1]))
V['vm2.det']=eqv(lambda q,o:(lambda m:m[0]*m[3]-m[1]*m[2])(MX(q)[0]))
def minv(q,o):
    m=MX(q)[0];M=S.Matrix(2,2,m);out=[]
    for i,z in enumerate(o):
        w=S.Matrix(2,2,MX(z)[0]);p=re.match(r'^(.*?)\[',z)[1];c=E(p) if p else 1
        P_=c*w*M
        if all(abs(float(P_[a,b])-(a==b))<1e-6 for a in (0,1) for b in (0,1)):out.append(i)
    return out
V['vm2.inv']=minv
V['vm2.sng']=lambda q,o:(lambda b,c,d:[i for i,z in enumerate(o) if abs(num(z)*d-b*c)<1e-9])(*[float(z) for z in re.search(r'\[x,(-?\d+),(-?\d+),(-?\d+)\]',q).groups()])
V['vm2.par']=lambda q,o:(lambda a:[i for i,z in enumerate(o) if a[0]*MX(z)[0][1]==a[1]*MX(z)[0][0]])(MX(q)[0])
def trn(q,o):
    m=tuple(MX(q)[0]);d={(1,0,0,-1):'x-axis',(-1,0,0,1):'y-axis',(0,1,1,0):'y = x',(-1,0,0,-1):'180',(0,-1,1,0):'90° anti',(2,0,0,2):'enlargement'};return [i for i,z in enumerate(o) if d[m] in z]
V['vm2.trn']=trn
V['log.eq']=lambda q,o:(lambda a,b,c:[i for i,z in enumerate(o) if N(z)[0]+b==a**c])(int(re.search(r'log_(\d)',q)[1]),float(re.search(r'\(x ([+-]) (\d+)\)',q)[1]+re.search(r'\(x [+-] (\d+)\)',q)[1]),int(re.search(r'= (\d)',q)[1]))
def srd(q,o):
    f=lambda s:float(S.N(E(re.sub(r'√(\d+)',r'sqrt(\1)',s))));r=f(q.split('Rationalise ')[1].rstrip('.'));return [i for i,z in enumerate(o) if abs(f(z)-r)<1e-6]
V['log.srd']=srd
def qex(q,o):
    s,p=map(int,re.search(r'- (\d+)\(2.*?\+ (\d+) =',q).groups());return [i for i,z in enumerate(o) if len(N(z))==2 and all(abs(4**w-s*2**w+p)<1e-9 for w in N(z))]
V['log.qex']=qex
V['pol.rem']=eqv(lambda q,o:float(S.rem(E(re.search(r'when (.*?) is',q)[1]),E(re.search(r'by (.*?)\?',q)[1]),x)))
V['pol.fct']=eqv(lambda q,o:float(S.solve(S.rem(E(re.search(r'factor of (.*?)\. What',q)[1]),E(re.match(r'(\(.*?\))',q)[1]),x),k)[0]))
V['pol.rts']=eqv(lambda q,o:float(S.simplify(sum(r**2*m for r,m in S.roots(E(re.search(r'of (.*?) = 0',q)[1]),x).items()))))
def cub(q,o):
    r=S.Poly(E(re.search(r'of (.*?) = 0',q)[1]),x).nroots(n=15,maxsteps=500);v_=sum(r) if 'α + β + γ' in q else r[0]*r[1]+r[1]*r[2]+r[0]*r[2] if '+' in q.split('What is')[1] else r[0]*r[1]*r[2];return [i for i,z in enumerate(o) if abs(num(z)-complex(v_).real)<1e-6]
V['pol.cub']=cub
def rng(q,o):
    f=E(re.search(r'= (.*?), x ∈',q)[1]);h=S.solve(S.diff(f,x),x)[0];r=float(f.subs(x,h));return [i for i,z in enumerate(o) if '≥' in z and N(z)[0]==r]
V['afn.rng']=rng
V['afn.com']=sy(lambda q,o:S.expand(E(re.search(r'g\(x\) = (.*?)\. What',q)[1])**2))
V['mod.abs']=sols(lambda q,o:(lambda a,b:(a+b,a-b))(-float(E(re.search(r'\|(.*?)\|',q)[1]).subs(x,0)),N(q)[-1]))
V['mod.abi']=lambda q,o:(lambda a,b:[i for i,z in enumerate(o) if re.match(r'^-?\d+ < x < -?\d+$',z) and N(z)==[a-b,a+b]])(-float(E(re.search(r'\|(.*?)\|',q)[1]).subs(x,0)),N(q)[-1])
V['cpd.rfm']=eqv(lambda q,o:math.hypot(*N(q)[:2]))
def dbl(q,o):
    A=math.asin(eval(re.search(r'sin A = (\(\(.*?\)\))',q)[1]));r=math.sin(2*A) if 'sin 2A' in q else math.cos(2*A);return [i for i,z in enumerate(o) if abs(num(z)-r)<1e-9]
V['cpd.dbl']=dbl
def cpdd(q,o):
    A=math.asin(eval(re.search(r'sin A = (\(\(.*?\)\))',q)[1]));B=math.asin(eval(re.search(r'sin B = (\(\(.*?\)\))',q)[1]));r=math.sin(A+B) if 'sin(A' in q else math.cos(A+B);return [i for i,z in enumerate(o) if abs(num(z)-r)<1e-9]
V['cpd.cpd']=cpdd
def cen(q,o):
    e=E(re.search(r'radius of (.*?) = 0',q)[1]);p=S.Poly(e,x,y);a=-p.coeff_monomial(x)/2;b=-p.coeff_monomial(y)/2;r=S.sqrt(a*a+b*b-p.coeff_monomial(1));return [i for i,z in enumerate(o) if N(z)==[float(a),float(b),float(r)]]
V['crd.cen']=cen
V['crd.tan']=eqv(lambda q,o:-N(q.split(' at ')[1])[0]/N(q.split(' at ')[1])[1])
V['crd.bis']=eqv(lambda q,o:(lambda a:-(a[2]-a[0])/(a[3]-a[1]))(N(q)))
V['v3d.dot']=lambda q,o:(lambda a,b:[i for i,z in enumerate(o) if not z.startswith('[') and num(z)==sum(p*r for p,r in zip(a,b))])(*MX(q))
V['v3d.prp']=eqv(lambda q,o:(lambda a,b:-(a[0]*b[0]+a[2]*b[1])/a[1])(MX(q)[0],[float(z) for z in re.search(r'\[(-?\d+),k,(-?\d+)\]',q).groups()]))
def limf(q,o):
    f=E(re.search(r'limit of (.*?) as',q)[1]);a=int(re.search(r'→ (-?\d+)',q)[1]);r=float(S.limit(f,x,a));return [i for i,z in enumerate(o) if num(z) is not None and abs(num(z)-r)<1e-6]
V['lim.fac']=limf
V['lim.sin']=eqv(lambda q,o:(lambda m:int(m[1])/int(m[2]))(re.search(r'sin (\d+)x\)/\((\d+)x',q)))
V['lim.con']=eqv(lambda q,o:(lambda f,a:float(f.subs(x,a)/a))(E(re.search(r'f\(x\) = (.*?) for',q)[1]),int(re.search(r'x ≤ (\d+)',q)[1])))
V['dif.pow']=sy(lambda q,o:S.diff(E(re.search(r'y = (.*?)\. What',q)[1]),x))
V['dif.chn']=lambda q,o:[i for i,z in enumerate(o) if S.expand(E(z)-S.diff(E(q.split('Differentiate ')[1].rstrip('.')),x))==0]
V['dif.grd']=eqv(lambda q,o:float(S.diff(E(re.search(r'y = (.*?) at x',q)[1]),x).subs(x,int(re.search(r'at x = (-?\d+)',q)[1]))))
V['dif.sta']=sols(lambda q,o:S.solve(S.diff(E(q.split('y = ')[1].rstrip('.')),x),x))
def prod(q,o):
    f=lambda s:E(re.sub(r'(sin|cos) x',r'\1(x)',s));d=S.diff(f(q.split('Differentiate ')[1].rstrip('.')),x);return [i for i,z in enumerate(o) if S.simplify(f(z)-d)==0]
V['dfx.prd']=prod
V['dfx.quo']=sy(lambda q,o:S.diff(E(q.split('Differentiate ')[1].rstrip('.')),x))
V['int.def']=eqv(lambda q,o:float(S.integrate(E(re.search(r'∫\((.*?)\) dx',q)[1]),(x,int(re.search(r'from x = (\d)',q)[1]),int(re.search(r'to x = (\d)',q)[1])))))
V['int.rev']=lambda q,o:[i for i,z in enumerate(o) if S.expand(S.diff(E(z.replace(' + c','')),x)-E(re.search(r'∫(.*?) dx',q)[1]))==0]
V['int.ara']=eqv(lambda q,o:int(re.search(r'x\((\d)',q)[1])**3/6)
V['int.vol']=eqv(lambda q,o:float(S.N(S.pi*S.integrate(E(re.search(r'y = (.*?) from',q)[1])**2,(x,0,int(re.search(r'to x = (\d)',q)[1]))))))
def dis(q,o):
    d=S.discriminant(E(re.search(r'about (.*?) = 0',q)[1]),x);w='two distinct' if d>0 else 'two equal' if d==0 else 'no real';return [i for i,z in enumerate(o) if w in z]
V['qdr.dis']=dis
V['qdr.eqr']=lambda q,o:(lambda e:[i for i,z in enumerate(o) if ('±' in z) and abs(float(S.discriminant(e.subs(k,int(N(z.replace('±',' '))[0])),x)))<1e-9])(E(re.search(r'which (.*?) = 0',q)[1].replace('kx','k*x')))
def inq(q,o):
    e=E(q.split('Solve ')[1].split(' >')[0]);r=sorted(map(float,S.solve(e,x)));return [i for i,z in enumerate(o) if z==f'x < {int(r[0])} or x > {int(r[1])}']
V['qdr.inq']=inq
V['cir.arc']=eqv(lambda q,o:(lambda r,a:r*a if 'arc length' in q else .5*r*r*a if 'its area' in q else r*a+2*r)(*N(q)[:2]))
V['cir.cnv']=lambda q,o:[i for i,z in enumerate(o) if abs(eval(re.sub(r'(\d+)π',r'\1*π',z).replace('π','180'))-N(q)[0])<1e-6]
V['ser.ap']=eqv(lambda q,o:(lambda a,d,m:sum(a+i*d for i in range(m)) if 'sum' in q else a+(m-1)*d)(N(q)[0],N(q)[1],int(re.search(r'(\d+)(?:th| terms)',q)[1])))
V['ser.inf']=eqv(lambda q,o:(lambda r:N(q)[0]/(1-r))(eval(re.search(r'(\(\(\d+\)/\(\d+\)\))',q)[1])))
V['ser.bin']=eqv(lambda q,o:float(S.expand(E(re.search(r'of (\(1.*?\)\*\*\(\d\))',q)[1])).coeff(x,2)))
# sciences
W={'H':1,'C':12,'N':14,'O':16,'Na':23,'Mg':24,'S':32,'Ca':40,'Fe':56}
def rfm(q,o):
    f=re.search(r'mass of (\S+?)\? ',q)[1].replace('_','')
    def go(s):
        t=0;i=0
        while i<len(s):
            if s[i]=='(':j=s.index(')',i);m=re.match(r'\d*',s[j+1:])[0];t+=go(s[i+1:j])*int(m or 1);i=j+1+len(m)
            else:m=re.match(r'([A-Z][a-z]?)(\d*)',s[i:]);t+=W[m[1]]*int(m[2] or 1);i+=len(m[0])
        return t
    return [i for i,z in enumerate(o) if num(z)==go(f)]
V['cmo.mm']=rfm
V['cmo.mol']=eqv(lambda q,o:(lambda g,m:g/m if 'How many' in q else g*m)(float(re.search(r'(?:in|of) ([\d.]+) (?:g|mol)',q)[1]),float(re.search(r'molar mass (\d+)',q)[1])))
V['cmo.gas']=eqv(lambda q,o:N(q)[0]*float(re.search(r'volume ([\d.]+) dm',q)[1]))
V['cmo.con']=eqv(lambda q,o:(lambda a:a[0]*a[1]*(2 if '2NaOH' in q else 1)/float(re.search(r'neutralises (\d+)',q)[1]))(N(q)))
def rm(q,o):
    g=float(re.search(r'from ([\d.]+) g',q)[1]);a,b=map(float,re.findall(r'= (\d+)',q.split('(')[-1]));eq=q.split('. What')[0];pr=re.search(r'mass of (\S+) forms',q)[1];rc=re.search(r'g of (\S+?)\?',q)[1];c=lambda s:int(re.search(r'(?:^|\s)(\d*)'+re.escape(s)+r'(?:\s|$)',eq)[1] or 1);r=g/a*c(pr)/c(rc)*b;return [i for i,z in enumerate(o) if abs(num(z)-r)<.06]
V['cmo.rat']=rm
def far(q,o):
    I=float(re.search(r'of ([\d.]+) A',q)[1]);m=int(re.search(r'(\d+) minutes',q)[1]);s=re.search(r'(\d+) seconds',q);T_=m*60+(int(s[1]) if s else 0);z_={'Cu':2,'Ag':1,'Al':3,'Zn':2}[re.search(r'containing (\w\w)',q)[1]];A=float(re.search(r'mass (\d+)',q)[1]);r=I*T_/96500/z_*A;return [i for i,w in enumerate(o) if abs(num(w)-r)<=r*.006]
V['cel.far']=far
V['cel.q']=eqv(lambda q,o:N(q)[0]*N(q)[1]*60)
V['crt.q']=eqv(lambda q,o:4.2*N(q)[0]*N(q)[1])
def cnt(q,o):
    Z,A=map(int,re.search(r'number (\d+), mass number (\d+)',q).groups())
    if 'neutrons' in q:r=A-Z
    elif 'electrons' in q:
        m=re.search(r'ion \w+?(\*\*2|\*\*3|2|3|²|³)?([⁺⁻])',q);c=int(re.sub(r'\D','',(m[1] or '1'))[-1]);r=Z-c if m[2]=='⁺' else Z+c
    else:r=Z
    return [i for i,z in enumerate(o) if num(z)==r]
V['cat.num']=cnt
V['pme.res']=lambda q,o:(lambda a,b:[i for i,z in enumerate(o) if (num(z)==math.hypot(a,b) if 'right angles' in q else z==f'{int(a-b)} N to the right')])(*N(q)[:2])
V['pme.den']=eqv(lambda q,o:N(q)[0]/N(q)[1] if 'its density' in q else N(q)[0]*N(q)[1])
V['pfo.mom']=eqv(lambda q,o:N(q)[0]*N(q)[1]/N(q)[2])
V['pfo.hok']=eqv(lambda q,o:(lambda a:a[0]*a[2]/a[1])(N(q)) if 'stretches' in q and 'How far' in q else N(q)[0]/N(q)[1])
V['pmo.acc']=eqv(lambda q,o:(lambda a:(a[1]-a[0])/a[2] if 'its acceleration' in q else a[0]*a[1])(N(q)))
V['pmo.mtm']=eqv(lambda q,o:(lambda a:a[0]*a[1]/(a[0]+a[2]))(N(q)))
V['pen.kep']=eqv(lambda q,o:(lambda a:.5*a[0]*a[1]**2 if 'kinetic' in q else a[0]*a[1]*10)(N(q)))
V['pen.pow']=eqv(lambda q,o:(lambda a:a[0]*a[1]/a[2] if 'motor' in q else a[1]/a[0]*100)(N(q)))
V['pen.prs']=eqv(lambda q,o:(lambda a:a[0]*1e4 if 'water' in q else a[0]/a[1])(N(q)))
V['pth.shc']=eqv(lambda q,o:(lambda a:a[0]*a[1]*a[2])(N(q)))
def gas(q,o):
    a=N(q)
    r=a[0]*a[1]/a[2] if 'squeezed' in q else 100*(a[2]+273)/(a[0]+273);return [i for i,z in enumerate(o) if abs(num(z)-r)<.05]
V['pth.gas']=gas
V['pth.lat']=eqv(lambda q,o:N(q)[0]*(2.3e6 if 'vapor' in q else 3.3e5))
V['pwa.vfl']=eqv(lambda q,o:(lambda a:a[0]*a[1] if 'its speed' in q else a[0]/a[1] if 'its frequency' in q else a[1]/a[0])(N(q)))
V['pwa.ech']=eqv(lambda q,o:N(q)[0]*N(q)[1]/2)
V['pli.len']=eqv(lambda q,o:(lambda a:1/(1/a[1]-1/a[0]) if 'How far' in q else a[1]/a[0])(N(q)))
V['pel.ohm']=eqv(lambda q,o:(lambda a:a[0]*a[1] if 'voltage across' in q else a[0]/a[1])(N(q)))
V['pel.net']=eqv(lambda q,o:(lambda a,b:a*b/(a+b) if 'parallel' in q else a+b)(*N(q)[:2]))
V['pel.pwr']=eqv(lambda q,o:N(q)[0]*N(q)[1])
V['pma.trf']=eqv(lambda q,o:(lambda a:a[2]*a[1]/a[0] if 'primary turns' in q else a[2]*a[1]/a[0])(N(q)))
V['pat.hlf']=eqv(lambda q,o:(lambda a:a[1]*.5**(a[2]/a[0]) if 'What will it be' in q else a[2]/math.log2(a[0]/a[1]))(N(q)))
def dec(q,o):
    A=int(re.search(r'-(\d+) \(',q)[1]);Z=int(re.search(r'number (\d+)\)',q)[1]);r=[A-4,Z-2] if 'alpha' in q else [A,Z+1];return [i for i,z in enumerate(o) if N(z)==r]
V['pat.dec']=dec
def gate(q,o):
    G={'AND':lambda a,b:a&b,'OR':lambda a,b:a|b,'NAND':lambda a,b:1-(a&b),'NOR':lambda a,b:1-(a|b)}
    if 'Which inputs' in q:
        w=int(re.search(r'output of (\d)',q)[1]);g=re.search(r'(NAND|NOR|AND|OR) gate',q)[1];return [i for i,z in enumerate(o) if G[g](*map(int,N(z)))==w]
    a,b,c=[int(re.search(l+r' = (\d)',q)[1]) for l in 'ABC'];g,h=re.findall(r'(NAND|NOR|AND|OR) gate',q);p=G[g](a,b);return [i for i,z in enumerate(o) if N(z)==[p,G[h](p,c)]]
V['pex.gat']=V['pex.two']=gate
g3=lambda f:f
V['gr1.yi']=lambda q,o:(lambda c:[i for i,z in enumerate(o) if N(z)==[0,c]])(float(E(re.search(r'y = (.*?) cut',q)[1]).subs(x,0)))
V['gr1.xi']=lambda q,o:(lambda c:[i for i,z in enumerate(o) if N(z)==[c,0]])(float(S.solve(E(re.search(r'y = (.*?) cut',q)[1]),x)[0]))
V['gr1.on']=lambda q,o:[i for i,z in enumerate(o) if float(E(q.split('y = ')[1].split('?')[0]).subs(x,int(N(z)[0])))==N(z)[1]]
def sym(q,o):
    e=E(re.search(r'y = (.*?)(\?| cuts)',q)[1]);r=sorted(map(float,S.solve(e,x)));return [i for i,z in enumerate(o) if (sorted(N(z))==r and '(' not in z if 'roots' in q else z.startswith('x') and N(z)[0]==sum(r)/2)]
V['gr2.sym']=sym
def sg(q,o):
    p=[N(z)[0] for z in re.findall(r'\((-?\d+, -?\d+)\)',q)];return [i for i,z in enumerate(o) if z.startswith('x') and N(z)==p]
V['gr2.sg']=sg
def rat(q,o):
    a,b=[float(S.solve(E(z),x)[0]) for z in re.search(r'\(\((.*?)\)/\((.*?)\)\)',q).groups()];out=[]
    f=lambda v:v!=b and (v-a)/(v-b)<=0
    pts=[a-1,a,(a+b)/2,b,b+1]
    for i,z in enumerate(o):
        s=z.replace('≤','<=');s=re.sub(r'(-?\d+) (<=|<) x (<=|<) (-?\d+)',r'(\1 \2 x and x \3 \4)',s)
        if all(bool(eval(s,{'x':v}))==f(v) for v in pts):out.append(i)
    return out
V['mod.rat']=rat
def sett(q,o):
    n_=int(re.search(r'…, (\d+)',q)[1]);m=int(re.search(r'multiples of (\d)',q)[1]);U=set(range(1,n_+1));A={u for u in U if u%m==0};B={u for u in U if u%2};r=U-(A|B) if '∪' in q.split('What')[1] else U-A;return [i for i,z in enumerate(o) if set(map(int,N(z)))==r]
V['set.not']=sett
def svx(q,o):
    u,a,b,c=map(int,N(q)[:4]);xv=a+b+c-u;out=[]
    for i,z in enumerate(o):
        l,r=[e.replace('2x','2*x') for e in z.split(' = ')]
        if eval(l,{'x':xv})==eval(r,{'x':xv}):out.append(i)
    return out if xv>0 else []
V['set.vx']=svx
V['st2.bnd']=eqv(lambda q,o:(lambda a,b:a-.5 if 'lower class' in q else b+.5 if 'upper class' in q else b-a+1)(*map(int,re.search(r'(\d+)–(\d+)',q).groups())))
V['st2.cf']=eqv(lambda q,o:N(q)[0]*(.25 if 'lower' in q else .5 if 'median' in q else .75))
V['mea.cmp']=eqv(lambda q,o:(lambda f:float(f[0].split()[0])*float(f[1].split()[0])-.5*22/7*7**2)(re.search(r'FIG\[(.*?)\]',q)[1].split('|')))
def cen2(q,o):
    f=re.search(r'FIG\[(.*?)\]',q)[1].split('|')[-2:];r=float(f[1][:-1])/2 if 'ACB' in q else float(f[0][:-1])*2;return [i for i,z in enumerate(o) if num(z)==r]
V['ge2.cen']=cen2
V['ge2.tan']=eqv(lambda q,o:(lambda a:a if 'alternate' in q else 90-a)(N(q)[0]))
def cosr(q,o):
    c,b,A=N(q)[:3];r=b*b+c*c-2*b*c*math.cos(math.radians(A));return [i for i,z in enumerate(o) if abs(eval(re.sub(r'\) (cos|sin) (\d+)°',r')*math.\1(math.radians(\2))',z.replace(')(',')*(')).replace(' 2(',' 2*('),{'math':math})-r)<1e-6]
V['ge2.cos']=cosr
V['vm1.ord']=lambda q,o:(lambda a:[i for i,z in enumerate(o) if z==f'{a[0]} × {a[3]}'])(re.search(r'(\d) × (\d) matrix and B is a (\d) × (\d)',q).groups())
def mag(q,o):
    if 'magnitude' in q:r=math.hypot(*MX(q)[0]);return [i for i,z in enumerate(o) if num(z)==r]
    a=N(q);return [i for i,z in enumerate(o) if MX(z)[0]==[a[2]-a[0],a[3]-a[1]]]
V['vm2.mag']=mag
def tsol(q,o):
    f,v_=re.search(r'Solve (\w+) x = (\S+) for',q).groups();val={'½':.5,'-½':-.5,'1':1,'√3':3**.5}[v_];r=[d for d in range(0,361) if abs((getattr(math,f)(math.radians(d)) if not(f=='tan' and d%180==90) else 9e9)-val)<1e-9];return [i for i,z in enumerate(o) if N(z.replace('°',''))==r]
V['tri.sol']=tsol
def gph(q,o):
    a,b,c=map(int,re.search(r'y = (\d) sin (\d)x \+ (\d)',q).groups());r=360/b if 'period' in q else max(a*math.sin(math.radians(b*d/4))+c for d in range(1441));return [i for i,z in enumerate(o) if abs(num(z)-r)<1e-6]
V['tri.gph']=gph
def prm(q,o):
    xs,ys=re.search(r'x = (.*?), y = (.*?)\. What',q).groups();P=lambda s:re.sub(r'(cos|sin) t',r'\1(t)',s);a,b=E(P(xs)),E(P(ys));out=[]
    for i,z in enumerate(o):
        l,r=z.split(' = ');e=E(l)-E(r)
        if all(abs(float(e.subs({x:a,y:b}).subs(t,w)))<1e-6 for w in (.3,1.1,2.5)):out.append(i)
    return out
V['crd.prm']=prm
V['v3d.pln']=lambda q,o:(lambda e:[i for i,z in enumerate(o) if MX(z)[0]==[float(e.coeff(s)) for s in S.symbols('x y z')]])(parse_expr(re.search(r'plane (.*?) =',q)[1],transformations=TR))
def tv(q,o):
    p='p is true' in q;q_='q is true' in q;w='is true?' in q.split('Which')[1];T_={'p ∧ q':p and q_,'p ∨ q':p or q_,'p → q':(not p) or q_,'~p ∨ q':(not p) or q_,'p ∧ ~q':p and not q_};return [i for i,z in enumerate(o) if T_[z]==w]
V['lgc.tv']=tv
V['ge1.elv']=lambda q,o:(lambda d,a:[i for i,z in enumerate(o) if z==f'{int(d)} tan {int(a)}°'])(*N(q)[:2])
V['cir.seg']=lambda q,o:(lambda a,r:[i for i,z in enumerate(o) if abs(eval(re.sub(r'(\d+)\(',r'\1*(',z).replace('sin ','S*').replace('cos ','C*').replace('S*'+('%g'%a),'math.sin(%g)'%a).replace('C*'+('%g'%a),'math.cos(%g)'%a),{'math':math})-(.5*r*r*a-.5*r*r*math.sin(a)))<1e-9])(*N(q)[:2])
def snl(q,o):
    out=[]
    if 'critical' in q:
        r=1/N(q)[0]
        for i,z in enumerate(o):
            if abs(eval(z.replace('× sin 90°','*1'))-r)<1e-9:out.append(i)
        return out
    a,b=N(q)[:2];r=math.sin(math.radians(a))/math.sin(math.radians(b))
    for i,z in enumerate(o):
        if abs(eval(re.sub(r'(\d+)°',r'\1',re.sub(r'sin (\d+)°',r'math.sin(math.radians(\1))',z)),{'math':math})-r)<1e-9:out.append(i)
    return out
V['pli.snl']=snl
A_,B_,z_=S.symbols('A B z')
def G(s,**k_):return parse_expr(re.sub(r'\bln\b','log',re.sub(r'(\w+)⁻¹',lambda m:'a'+m[1],s)).replace('×','*').replace('½','(1/2)').replace('√','sqrt'),transformations=TR,local_dict=dict(x=x,y=y,t=t,n=n,k=k,r=S.Symbol('r'),e=S.E,i=S.I,A=A_,B=B_,z=z_,atan=S.atan,asin=S.asin,atan2=None,**k_))
def fx(s):return re.sub(r'(sin|cos|tan⁻¹|sin⁻¹) ?(\d*x)',r'\1(\2)',re.sub(r'(tan⁻¹|sin⁻¹)(\(\()',r'\1 \2',s))
def G2(s):
    s=fx(s);s=s.replace('tan⁻¹','atan').replace('sin⁻¹','asin').replace('ln','log').replace('√','sqrt').replace('½','(1/2)');s=re.sub(r'(atan|asin) \(\(',r'\1((',s)
    return parse_expr(s,transformations=TR,local_dict=dict(x=x,y=y,t=t,e=S.E,A=A_,B=B_,atan=S.atan,asin=S.asin,log=S.log))
def cz(s):
    s=s.replace('i','j') ;m=re.sub(r'(?<![\d])j','1j',s.replace(' ',''));m=re.sub(r'√3j','1.7320508075688772j',m).replace('√3','1.7320508075688772').replace('1.73205080756887721j','1.7320508075688772j');return complex(eval(m))
def same(f,r,pts=(.37,.81,1.3)):
    return all(abs(complex(S.N(f.subs(x,p)))-complex(S.N(r.subs(x,p))))<1e-7 for p in pts)
def pick(o,p):
    out=[]
    for i,w in enumerate(o):
        try:
            if p(w):out.append(i)
        except Exception:pass
    return out
V['cpx.div']=lambda q,o:(lambda m:pick(o,lambda w:abs(cz(w)-cz(m[1])/cz(m[2]))<1e-9))(re.search(r'\(\((.*?)\)/\((.*?)\)\)',q))
def carg(q,o):
    if '|' in q:r=abs(cz(re.search(r'\|(.*?)\|',q)[1]));return pick(o,lambda w:abs(float(w)-r)<1e-9)
    w0=cz(re.search(r'argument of (.*?)\?',q)[1]);import cmath;r=cmath.phase(w0);return pick(o,lambda w:abs(eval(re.sub(r'(\d)π',r'\1*π',w).replace('π','math.pi'))-r)<1e-6)
V['cpx.arg']=carg
V['cpx.cnj']=lambda q,o:(lambda w0:pick(o,lambda w:abs((lambda c:c[0]*w0*w0+c[1]*w0+c[2])([float(c) for c in S.Poly(E(w.split(' =')[0]),x).all_coeffs()]))<1e-9))(cz(re.search(r'has (.*?) as',q)[1]))
V['cpx.dem']=lambda q,o:(lambda m:pick(o,lambda w:abs(cz(w)-cz(m[1])**int(m[2]))<1e-6))(re.search(r'\((.*?)\)\*\*\((\d)\)',q))
V['cpx.sqr']=lambda q,o:(lambda r:pick(o,lambda w:abs(cz(w[2:-1])**2-r)<1e-9))(cz(re.search(r'of (.*?)\?',q)[1]))
V['cpx.loc']=lambda q,o:(lambda c,r:pick(o,lambda w:N(w.replace('(',' ( '))==[c.real,c.imag,r]))(cz(re.search(r'\((.*?)\)\|',q)[1]),N(q)[-1])
V['df2.exp']=V['df2.inv']=lambda q,o:(lambda d:pick(o,lambda w:same(G2(w),d,(.11,.05,.13))))(S.diff(G2(re.search(r'Differentiate (.*)\.$',q)[1]),x))
def imp(q,o):
    a,b=N(q)[:2];f=x**2+x*y+y**2;r=float((-S.diff(f,x)/S.diff(f,y)).subs({x:int(a),y:int(b)}));assert float(f.subs({x:int(a),y:int(b)}))==N(q)[-1];return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['df2.imp']=imp
def par(q,o):
    m=re.search(r'x = (.*?) and y = (.*?)\. Find.*t = (\d)',q);r=float((S.diff(G(m[2]),t)/S.diff(G(m[1]),t)).subs(t,int(m[3])));return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['df2.par']=par
def ptl(q,o):
    f=G(re.search(r'\) = (.*?)\. Find',q)[1]);w_=x if '∂x' in q else y;a,b=map(int,re.search(r'at \((\d), (\d)\)',q).groups());r=S.diff(f,w_).subs({x:a,y:b});return pick(o,lambda w:num(w)==float(r))
V['df2.ptl']=ptl
V['in2.pfr']=lambda q,o:(lambda f:pick(o,lambda w:same(G2(w),f,(.37,.81,5.3))))(G2(re.search(r'Express (.*) in partial',q)[1]))
V['in2.log']=V['in2.pts']=V['in2.itr']=lambda q,o:(lambda f:pick(o,lambda w:same(S.diff(G2(w.replace(' + c','')),x),f)))(G2(re.search(r'∫(.*) dx',q)[1]))
def trp(q,o):
    s=int(N(q)[0]);f=G2(re.search(r'∫\((.*?)\) dx',q)[1]);a,b=map(int,re.search(r'x = (\d) to x = (\d)',q).groups());h=(b-a)/s;ys=[float(f.subs(x,a+j*h)) for j in range(s+1)];r=h/2*(ys[0]+ys[-1]+2*sum(ys[1:-1]));return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['in2.trp']=trp
def rec(q,o):
    m=re.search(r'u₁ = (\d) and uₙ₊₁ = (\d)uₙ ([+-]) (\d)',q);u=int(m[1])
    for _ in range(3):u=int(m[2])*u+int(m[3]+m[4])
    return pick(o,lambda w:num(w)==u)
V['sq2.rec']=rec
V['sq2.lim']=lambda q,o:(lambda r:pick(o,lambda w:abs(num(w)-r)<1e-9))(float(S.limit(E(re.search(r'limit of (.*) as',q)[1]),n,S.oo)))
V['sq2.sig']=lambda q,o:(lambda m:pick(o,lambda w:num(w)==sum(int(m[1])*j+int(m[2]+m[3]) for j in range(1,int(m[4])+1))))(re.search(r'\((\d)r ([+-]) (\d)\) from r = 1 to r = (\d+)',q))
def mod_(q,o):
    if 'infinity' in q:r=1.5
    else:m=re.search(r'\(\((\d)\)/.*to r = (\d+)',q);r=sum(int(m[1])/(j*(j+1)) for j in range(1,int(m[2])+1))
    return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['sq2.mod']=mod_
def gin(q,o):
    m=re.search(r'sum of (\d*)\(+(\d)\)/\((\d)\)\)\)\*\*\(r\) from r = (\d)',q);r=sum(int(m[1] or 1)*(int(m[2])/int(m[3]))**j for j in range(int(m[4]),400));return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['sq2.gin']=gin
def frc(q,o):
    m=re.search(r'\(1 ([+-]) (\d)x\)\*\*\((.*?)\)',q);p=S.Rational({'½':'1/2','-½':'-1/2'}.get(m[3],m[3]));r=float(S.series((1+int(m[1]+m[2])*x)**p,x,0,3).removeO().coeff(x,2));return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['mbi.frc']=frc
def val(q,o):
    m=re.search(r'\((\d) \+ (\d)x\)',q);r=int(m[1])/int(m[2]);return pick(o,lambda w:'<' in w and abs(num(w.split('< ')[1])-r)<1e-9)
V['mbi.val']=val
def mac(q,o):
    p=int(re.search(r'x\*\*\((\d)\) in',q)[1]);f=G2(re.search(r'series of (.*)\?',q)[1]);r=float(S.series(f,x,0,p+1).removeO().coeff(x,p));return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['mbi.mac']=mac
def tay(q,o):
    a=int(re.search(r'f\((\d)\)',q)[1]);c=[float(w) for w in re.findall(r'\) = (-?\d+)',q)];return pick(o,lambda w:(lambda f:[float(S.diff(f,x,j).subs(x,a)) for j in range(3)]==c)(E(w)))
V['mbi.tay']=tay
V['mbi.cst']=lambda q,o:(lambda f:pick(o,lambda w:num(w)==float(S.expand(f).coeff(x,0))))(E(re.search(r'expansion of (.*)\?',q)[1]))
def ivt(q,o):
    f=E(re.search(r'does (.*?) = 0',q)[1]);r=[float(w) for w in S.Poly(f,x).nroots() if w.is_real];return pick(o,lambda w:any(N(w)[0]<z0<N(w)[1] for z0 in r))
V['rts.ivt']=ivt
def nr(q,o):
    f=E(re.search(r'f\(x\) = (.*?)\. What',q)[1]);a=int(re.search(r'x₀ = (\d)',q)[1]);r=float(a-f.subs(x,a)/S.diff(f,x).subs(x,a));return pick(o,lambda w:abs(float(w)-r)<=.00051)
V['rts.nr']=nr
def itp(q,o):
    a,fa,b,fb=[float(w) for w in re.search(r'f\((\d)\) = (-\d) and f\((\d)\) = (\d)',q).groups()];r=(a*fb-b*fa)/(fb-fa);return pick(o,lambda w:abs(float(w)-r)<=.00051)
V['rts.int']=itp
def bis(q,o):
    if 'fails' in q:return [i for i,w in enumerate(o) if 'stationary' in w]
    r=N(q)[0]/2**int(re.search(r'After (\d)',q)[1]);return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['rts.bis']=bis
def wrd(q,o):
    w0=re.search(r'letters of (\w+)',q)[1];r=math.factorial(len(w0))
    for c in collections.Counter(w0).values():r//=math.factorial(c)
    return pick(o,lambda w:num(w)==r)
V['cnt.wrd']=wrd
V['cnt.com']=lambda q,o:(lambda a:pick(o,lambda w:num(w)==math.comb(a[2],a[0])*math.comb(a[3],a[1])))([int(w) for w in N(q)])
def blk(q,o):
    import itertools
    m=int(N(q)[0]);t_=sum(1 for p in itertools.permutations(range(m)) if abs(p[0]-p[1])==1);r=math.factorial(m)-t_ if 'not' in q else t_;return pick(o,lambda w:num(w)==r)
V['cnt.blk']=blk
V['cnt.cnd']=lambda q,o:(lambda a:pick(o,lambda w:abs(num(w)-a[2]/a[1])<1e-9))(N(q))
V['cnt.uni']=lambda q,o:(lambda a:pick(o,lambda w:abs(num(w)-(a[0]+a[1]-(a[0]*a[1] if 'independent' in q else 0)))<1e-9))(N(q))
V['mt3.det']=lambda q,o:(lambda r:pick(o,lambda w:num(w)==float(r)))(S.Matrix(3,3,[int(w) for w in MX(q)[0]]).det())
def prpm(q,o):
    if '|A| =' in q and '|B|' not in q:
        d=float(re.search(r'\|A\| = (-?\d+)',q)[1]);s=int(re.search(r'\|(\d)A\|',q)[1]);r=float((s*S.diag(d,1,1)).det());return pick(o,lambda w:abs(num(w)-r)<1e-9)
    if '|B|' in q:
        a,b=[float(re.search(r'\|%s\| = (\d)'%c,q)[1]) for c in 'AB'];r=a*b if '|AB|' in q else b/a;return pick(o,lambda w:abs(num(w)-r)<1e-9)
    X_=S.Matrix([[1,2],[3,5]]);Y_=S.Matrix([[2,1],[7,4]]);t0=X_.inv()*Y_ if 'AX' in q else (X_*Y_).T if 'transposed' in q else (X_*Y_).inv()
    ev=lambda w:eval(re.sub(r'(?<=[\)\w]) ?\*(?=\*)','*',re.sub(r'\(([AB]+)\)⁻¹',lambda m:'('+'*'.join(m[1])+').inv()',w).replace('A⁻¹','A.inv()*').replace('B⁻¹','B.inv()*').replace('A**(T)','A.T*').replace('B**(T)','B.T*').replace('AB','A*B').replace('BA','B*A').replace('* +',' +')).rstrip('*'),{'A':X_,'B':Y_})
    return pick(o,lambda w:ev(w)==t0)
V['mt3.prp']=prpm
def ech(q,o):
    m=re.search(r'gives (.*?), (.*?) and (.*?)\. What',q);eq=[(lambda p:G(p[0])-G(p[1]))(w.split(' = ')) for w in m.groups()];r=S.solve(eq,[x,y,z_]);return pick(o,lambda w:N(w)==[float(r[x]),float(r[y]),float(r[z_])])
V['mt3.ech']=ech
V['mt3.cns']=lambda q,o:(lambda s:pick(o,lambda w:{'z':'exactly one','0 = 0':'infinitely','0':'no sol'}['0 = 0' if s=='0 = 0' else 'z' if 'z' in s else '0'] in w))(re.search(r'and ([^,]*?)\. The system',q)[1])
def cra(q,o):
    m=re.match(r'(.*?) and (.*?)\. By',q);eq=[(lambda p:E(p[0])-E(p[1]))(w.split(' = ')) for w in m.groups()];r=float(S.solve(eq,[x,y])[x]);C_=[[float(e.coeff(s)) for s in (x,y)] for e in eq]
    dt=lambda l:l[0]*l[3]-l[1]*l[2]
    return pick(o,lambda w:(lambda a,b:b==[*C_[0],*C_[1]] and abs(dt(a)/dt(b)-r)<1e-9)(*MX(w)))
V['mt3.cra']=cra
V['deq.ifa']=lambda q,o:(lambda c:pick(o,lambda w:same(G2(w),S.exp(c*x)) ))(E(re.search(r'\)\) (.*?) = x',q)[1]).coeff(y))
def ode(lhs_,rhs,w):
    f=G2(w.split('y = ')[-1]);return all(abs(complex(S.N((lhs_(f)-rhs).subs({x:p,A_:1.7,B_:-.6}))))<1e-6 for p in (.2,.7))
def fst(q,o):
    k_,c,y0=[float(w) for w in re.search(r'\+ (\d+)y = (\d+), given that y = (-?\d+)',q).groups()];return pick(o,lambda w:ode(lambda f:S.diff(f,x)+k_*f,c,w) and abs(float(G2(w.split('= ')[1]).subs(x,0))-y0)<1e-9)
V['deq.fst']=fst
def so(q):
    s=re.search(r'(?:of|integral of) (y″.*?)(?:\.$)',q)[1];l,r=s.split(' = ');l=l.replace('y″','p').replace('y′','q');e=parse_expr(l,transformations=TR);p_,q_=S.symbols('p q');return [float(e.coeff(p_)),float(e.coeff(q_)),float(e.coeff(y))],r
V['deq.aux']=lambda q,o:(lambda c:pick(o,lambda w:ode(lambda f:c[0]*S.diff(f,x,2)+c[1]*S.diff(f,x)+c[2]*f,0,w)))(so(q)[0])
V['deq.pin']=lambda q,o:(lambda c,r:pick(o,lambda w:ode(lambda f:c[0]*S.diff(f,x,2)+c[1]*S.diff(f,x)+c[2]*f,G2(r),w)))(*so(q))
def opt(q,o):
    P_=[tuple(map(int,w)) for w in re.findall(r'\((\d+), (\d+)\)',q)];a,b=map(int,re.search(r'P = (\d)x \+ (\d)y',q).groups());m=max(P_,key=lambda p:a*p[0]+b*p[1]);return pick(o,lambda w:tuple(N(w))==m)
V['dlp.opt']=opt
def frm(q,o):
    a,b,t_=N(q);s='≤' if 'At most' in q else '≥';return pick(o,lambda w:w==f'{int(a)}x + {int(b)}y {s} {int(t_)}')
V['dlp.frm']=frm
def hun(q,o):
    import itertools
    m=MX(q)[0];r=1000*min(sum(m[3*i+p[i]] for i in range(3)) for p in itertools.permutations(range(3)));return pick(o,lambda w:num(w)==r)
V['dlp.hun']=hun
V['dcp.deg']=eqv(lambda q,o:sum(N(q))/2)
V['dcp.dur']=lambda q,o:(lambda d:pick(o,lambda w:num(w)==max(d['A']+d['C'],d['B']+d['D'])+d['E']))({c:float(re.search(r'%s (\d) '%c,q)[1]) for c in 'ABCDE'})
def flt(q,o):
    d,es,lf=N(q)[:3];r=lf-d-es if 'float' in q else lf-d;return pick(o,lambda w:N(w)[0]==r)
V['dcp.flt']=flt
V['dlg.row']=eqv(lambda q,o:2**N(q)[0])
def ev(s,e_):
    s=s.replace('~','not ').replace('∧','and').replace('∨','or')
    if '→' in s:
        m=re.match(r'^\((.*?) → (.*?)\)(.*)$',s)
        if m:s=f'((not ({m[1]})) or ({m[2]})){m[3]}'
        else:a,b=s.split(' → ');s=f'(not ({a})) or ({b})'
    return bool(eval(s,e_))
def tv3(q,o):
    e_={c:f'{c} is true' in q for c in 'pqr'};w0='is true?' in q.split('Which')[1];return pick(o,lambda w:ev(w,e_)==w0)
V['dlg.val']=tv3
def smp(q,o):
    W_=[dict(p=a,q=b) for a in (True,False) for b in (True,False)]
    if 'tautology' in q:return pick(o,lambda w:all(ev(w,e_) for e_ in W_))
    if 'contradiction' in q:return pick(o,lambda w:not any(ev(w,e_) for e_ in W_))
    s=re.search(r'(?:Simplify|equivalent to) (.*?)[.?]$',q)[1]
    f=(lambda e_:not ev(s[2:-1],e_)) if s.startswith('~(') else (lambda e_:ev(s,e_));return pick(o,lambda w:all(ev(w,e_)==f(e_) for e_ in W_))
V['dlg.smp']=smp
def binp(q,o):
    n_,p,r=re.search(r'B\((\d), ([\d.]+)\).*X = (\d)',q).groups();n_,r,p=int(n_),int(r),float(p);g=math.comb(n_,r)*p**r*(1-p)**(n_-r);return pick(o,lambda w:abs(float(w)-g)<=.00051)
V['drv.bin']=binp
V['drv.mev']=lambda q,o:(lambda a:pick(o,lambda w:abs(float(w)-(a[0]*a[1]*(1-a[1]) if 'variance' in q else a[0]*a[1]))<.0051))([float(w) for w in re.search(r'B\((\d+), ([\d.]+)\)',q).groups()])
def geo(q,o):
    if 'Geo(' in q:r=1/{'¼':.25,'⅕':.2,'⅓':1/3,'½':.5,'⅛':.125}[re.search(r'Geo\((.)\)',q)[1]];return pick(o,lambda w:abs(float(w)-r)<1e-6)
    p=float(re.search(r'probability ([\d.]+)\.',q)[1]);r=int(re.search(r'throw (\d)',q)[1]);return pick(o,lambda w:abs(float(w)-(1-p)**(r-1)*p)<=.00051)
V['drv.geo']=geo
def poi(q,o):
    l=float(re.search(r'average of ([\d.]+)',q)[1]);r=int(re.search(r'exactly (\d)',q)[1]);return pick(o,lambda w:abs(float(w)-math.exp(-l)*l**r/math.factorial(r))<=.00051)
V['drv.poi']=poi
def linv(q,o):
    m,s=N(q)[:2];a,b=re.search(r'\((\d)X ([+-] \d)\)',q).groups();r=int(a)**2*s if 'Var(%sX'%a in q else int(a)*m+int(b.replace(' ',''));return pick(o,lambda w:num(w)==r)
V['drv.lin']=linv
def tbl(q,o):
    s=q.split('P(X = x) ')[1].split('What')[0].split();r=1-sum(float(w) for w in s if w!='k') if 'k' in s else sum(i*float(w) for i,w in enumerate(s));return pick(o,lambda w:abs(float(w)-r)<1e-9)
V['drv.tbl']=tbl
def pdf(q,o):
    b=int(re.search(r'≤ x ≤ (\d)',q)[1])
    if 'E(X)' in q:f=E(re.search(r'f\(x\) = (.*?) for',q)[1]);assert S.integrate(f,(x,0,b))==1;r=float(S.integrate(x*f,(x,0,b)))
    else:r=float(1/S.integrate(x**2 if 'kx**2' in q else x,(x,0,b)))
    return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['crv.pdf']=pdf
def nor(q,o):
    m,va=map(float,re.search(r'N\((\d+), (\d+)\)',q).groups());s_,a=re.search(r'P\(X ([<>]) (-?[\d.]+)\)',q).groups();z0=(float(a)-m)/va**.5;c=.5*(1+math.erf(z0/2**.5));r=c if s_=='<' else 1-c;return pick(o,lambda w:abs(float(w)-r)<.0002)
V['crv.nor']=nor
def ccr(q,o):
    c,a=re.search(r'P\(X ([≥>≤<]) (\d+)\)',q).groups();a=int(a);inc={v_ for v_ in range(a-3,a+4) if {'≥':v_>=a,'>':v_>a,'≤':v_<=a,'<':v_<a}[c]}
    def g(w):
        s_,b=re.search(r'Y ([<>]) ([\d.]+)',w).groups();b=float(b);return b%1==.5 and {v_ for v_ in range(a-3,a+4) if (v_>b if s_=='>' else v_<b)}==inc
    return pick(o,g)
V['crv.ccr']=ccr
V['crv.chi']=lambda q,o:(lambda a:(lambda e_:pick(o,lambda w:abs(float(w)-sum((v_-e_)**2 for v_ in a)/e_)<.0051))(sum(a)/4))(N(q)[:4])
V['crv.ddf']=lambda q,o:pick(o,lambda w:float(w)==N(q)[0]-1-(2 if 'normal' in q else 1 if 'Poisson' in q else 0))
tr=lambda s:eval(re.sub(r'(sin|cos|tan) (\d+)°',r'math.\1(math.radians(\2))',re.sub(r'(\d) (sin|cos|tan)',r'\1*\2',s.replace(' N','').replace('÷','/'))),{'math':math})
def resf(q,o):
    F_,a=N(q)[:2];r=F_*(math.cos if 'horizontal component' in q else math.sin)(math.radians(a));return pick(o,lambda w:abs(tr(w)-r)<1e-9)
V['mfe.res']=resf
def fri(q,o):
    m=float(re.search(r'A (\d+) kg',q)[1]);u=float(re.search(r'μ = ([\d.]+\d)',q)[1]);a=re.search(r'acceleration (\d)',q);r=u*m*10+(m*float(a[1]) if a else 0);return pick(o,lambda w:abs(num(w)-r)<.0051)
V['mfe.fri']=fri
def incl(q,o):
    a=math.radians(float(re.search(r'at (\d+)°',q)[1]));m=re.search(r'A (\d+) kg',q);r=math.tan(a) if not m else 10*float(m[1])*(math.cos(a) if 'normal' in q else math.sin(a));return pick(o,lambda w:abs(tr(w)-r)<1e-9)
V['mfe.inc']=incl
V['mfe.lam']=lambda q,o:(lambda p,a,b:pick(o,lambda w:abs(tr(w)-p*math.sin(math.radians(b))/math.sin(math.radians(a)))<1e-9))(float(re.search(r'of (\d+) N,',q)[1]),*[float(w) for w in re.findall(r'(\d+)°',q)])
def suv(q,o):
    a=N(q.replace('m/s**2','ms'));o=[w.replace('m/s**2','') for w in o];r=(a[1]**2-a[0]**2)/2/a[2] if 'speeds up' in q else a[0]*a[2]+.5*a[1]*a[2]**2 if 'How far' in q else a[0]+a[1]*a[2];return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['mkd.suv']=suv
def var(q,o):
    f=G(re.search(r'v = (.*?) m/s',q)[1]);a=int(re.search(r'at t = (\d)',q)[1]);r=float(S.integrate(f,(t,0,a)) if 'displacement' in q else S.diff(f,t).subs(t,a));return pick(o,lambda w:num(w)==r)
V['mkd.var']=var
def pul(q,o):
    M_,m_=N(q)[:2];T_,a_=S.symbols('T a');r=S.solve([M_*10-T_-M_*a_,T_-m_*10-m_*a_],[T_,a_]);r=float(r[T_] if 'tension' in q else r[a_]);return pick(o,lambda w:abs(num(w)-r)<1e-6)
V['mkd.pul']=pul
def impu(q,o):
    a=N(q);r=a[0]*(a[1]+a[2]) if 'rebounds' in q else (a[0]*a[1]-a[2]*a[3])/(a[0]+a[2]);return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['mkd.imp']=impu
def prj(q,o):
    u=float(re.search(r'at (\d+) m/s',q)[1]);s_,c_=[eval(w) for w in re.findall(r'(\(\(\d\)/\(\d\)\))',q)];T_=2*u*s_/10;r=(u*s_)*(T_/2)-5*(T_/2)**2 if 'height' in q else T_ if 'time' in q else u*c_*T_;return pick(o,lambda w:abs(num(w)-r)<.0051)
V['mpr.cal']=prj
V['mpr.max']=lambda q,o:pick(o,lambda w:abs(num(w)-max(N(q)[0]**2*math.sin(2*math.radians(d))/10 for d in range(91)))<1e-6)
V['mpr.hor']=lambda q,o:(lambda v_,h:pick(o,lambda w:abs(num(w)-(math.sqrt(h/5)*(v_ if 'How far' in q else 1)))<1e-6))(*N(q)[:2])
def wrk(q,o):
    a=N(q)
    if '60°' in q:r=a[0]*float(re.search(r'box (\d+) m',q)[1])*.5
    else:r=float(S.integrate(E(re.search(r'F = (.*?) newtons',q)[1]),(x,0,int(re.search(r'to x = (\d)',q)[1]))))
    return pick(o,lambda w:abs(num(w)-r)<1e-9)
V['mwe.wrk']=wrk
V['mwe.wep']=lambda q,o:(lambda a:pick(o,lambda w:abs(num(w)-.5*a[0]*a[1]**2/a[2])<1e-9))(N(q))
def pwr(q,o):
    a=N(q);r=a[0]*1000/a[1] if 'greatest speed' in q else (a[2]+a[0]*a[3])*a[1]/1000;return pick(o,lambda w:abs(num(w)-r)<1e-6)
V['mwe.pwr']=pwr
C=collections.defaultdict(collections.Counter);ex={}
for d in D:
    if d['k'] not in V:continue
    try:r=V[d['k']](d['q'],d['o'])
    except Exception as e:C[d['k']]['ERR']+=1;ex.setdefault(d['k'],(repr(e)[:120],d['q'][:200],d['o']));continue
    s='ok' if r==[d['a']] else 'MULTI' if d['a'] in r else 'BAD';C[d['k']][s]+=1
    if s!='ok':ex.setdefault(d['k'],(s,r,d))
tot=sum(c['ok'] for c in C.values());print('skills checked',len(C),'of',len({d['k'] for d in D}),'questions agreed',tot,'of',sum(sum(c.values()) for c in C.values()))
for a in C:
    if set(C[a])!={'ok'}:print(a,dict(C[a]),ex[a])
print('unchecked:',sorted({d['k'] for d in D}-set(V)))
