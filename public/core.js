// Light or dark, as chosen on this device. With no choice, the device's own setting is used.
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
// The button shows what you will get: a sun for light, a moon for dark.
const themeIcon=()=>isDark()?'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>':'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const themeName=()=>isDark()?'Switch to light mode':'Switch to dark mode';
const flipTheme=()=>{const t=isDark()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('dt-theme',t)}catch(e){}};
if(typeof document!=='undefined')try{const t=localStorage.getItem('dt-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}
// Helpers that build questions. Numbers change every time.
const R=(a,b)=>a+Math.floor(Math.random()*(b-a+1)), P=a=>a[R(0,a.length-1)], NZ=(a,b)=>{let x;do x=R(a,b);while(!x);return x};
const gcd=(a,b)=>b?gcd(b,a%b):Math.abs(a);
const N=x=>typeof x==='number'?String(+x.toFixed(6)).replace('-','−'):String(x).replace(/(^|[\s(=,;×>])-(?=[\d.x])/g,'$1−');
const r2=x=>Math.round(x*100)/100;const $m=x=>(x=r2(x),x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(x)?0:2,maximumFractionDigits:2});
const sup=x=>`<sup>${N(x)}</sup>`, sub=x=>`<sub>${N(x)}</sub>`;
const frh=(a,b)=>`<span class="fr"><span>${a}</span><span>${b}</span></span>`;
const fr=(a,b)=>{const g=gcd(a,b)||1;a/=g;b/=g;if(b<0){a=-a;b=-b}return b===1?N(a):(a<0?'−':'')+frh(Math.abs(a),b)};
const co=(a,v)=>a===1?v:a===-1?'−'+v:N(a)+v;
const pl=(b,v='')=>b===0?'':b>0?' + '+(v&&b===1?v:N(b)+v):' − '+(v&&b===-1?v:N(-b)+v);
const lin=(a,b,v='x')=>a===0?N(b):co(a,v)+pl(b);
// Builds one item. Numeric options are printed in ascending order, with distractors chosen so that the key is not always in the middle.
const NUMOPT=/^(US)?\$?−?[\d,]*\.?\d+( ?[a-zA-ZΩ°%/²³]*)?( [a-z]+)?$/,pv=z=>NUMOPT.test(z)?+(z.match(/−?[\d,]*\.?\d+/)[0].replace(/,/g,'').replace('−','-')):NaN,unit=z=>z.replace(/[−\d.,]/g,'');
const Q=(q,c,w,sol,x={})=>{c=N(c);const cand=[...new Set(w.map(N))].filter(z=>z!==c&&!/NaN|undefined|Infinity/.test(z)).sort(()=>Math.random()-.5);if(cand.length<3)return null;
  const v=pv(c),num=!isNaN(v)?cand.filter(z=>!isNaN(pv(z))&&unit(z)===unit(c)&&pv(z)!==v):[];
  if(num.length>=3){const lo=num.filter(z=>pv(z)<v),hi=num.filter(z=>pv(z)>v),ok=[0,1,2,3].filter(a=>lo.length>=a&&hi.length>=3-a),wt=ok.flatMap(a=>a%3?[a]:[a,a]),a=P(wt),o=[...lo.slice(0,a),c,...hi.slice(0,3-a)].sort((p,r)=>pv(p)-pv(r));return{q,o,a:o.indexOf(c),sol,...x}}
  const o=cand.slice(0,3),a=R(0,3);o.splice(a,0,c);return{q,o,a,sol,...x}};
const U=(v,u)=>N(v)+' '+u;

// ---------- figures ----------
const svg=(w,h,b)=>`<svg class="fig" viewBox="0 0 ${w} ${h}" role="img" aria-label="Diagram for the question">${b}</svg>`;
const tx=(x,y,t,a='middle')=>`<text x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
const venn=(l,m,r,o,A='A',B='B')=>svg(300,170,`<rect x="4" y="4" width="292" height="162" rx="4"/><circle cx="115" cy="90" r="58"/><circle cx="185" cy="90" r="58"/>${tx(80,28,A)}${tx(220,28,B)}${tx(20,24,'U')}${tx(88,96,l)}${tx(150,96,m)}${tx(212,96,r)}${tx(276,154,o)}`);
const rtri=(base,ht,hyp,ang='')=>svg(280,170,`<path d="M30 140H240V25Z"/><path d="M226 140v-14h14"/>${tx(135,160,base)}${tx(247,88,ht,'start')}${tx(118,76,hyp)}${ang?`<path d="M72 140a42 42 0 0 0-5.200-20"/>`+tx(84,133,ang,'start'):''}`);


const T={},theme=(id,name,les,skills)=>T[id]={id,name,les,skills:skills.map(([k,n,l,g,h])=>({k:id+'.'+k,n,l,g,h}))};
// rows: [question, correct, wrong, wrong, wrong, 'step|step', extra?]
const pool=(rows,x={})=>{const f=i=>{const r=i===undefined?P(rows):rows[i];return Q(r[0],r[1],r.slice(2,5),r[5].split('|'),{...x,...r[6]})};f.rows=rows;return f};
const tb=(...r)=>`<div class="tw"><table class="ft">${r.map((a,i)=>`<tr>${a.map(z=>i?`<td>${z}</td>`:`<th>${z}</th>`).join('')}</tr>`).join('')}</table></div>`;
const mx=(w,a,b)=>{const g=gcd(a,b);a/=g;b/=g;w+=Math.floor(a/b);a%=b;return a?(w?w:'')+frh(a,b):String(w)};
const lcm=(a,b)=>a*b/gcd(a,b),pct=a=>a+'%',hm=(m)=>{m=((m%1440)+1440)%1440;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')},ap=m=>{m=((m%1440)+1440)%1440;const h=m/60|0;return (h%12||12)+':'+String(m%60).padStart(2,'0')+(h<12?' a.m.':' p.m.')},dur=m=>[m>=60?`${m/60|0} h`:'',m%60?`${m%60} min`:''].filter(Boolean).join(' ');
const bars=(lab,val,yl,step)=>{const mxv=Math.max(...val),n=Math.ceil(mxv/step),H=130,w=240/lab.length;return svg(300,195,Array.from({length:n+1},(_,i)=>`<path class="gr" d="M44 ${155-H*i/n}H290"/>${tx(38,159-H*i/n,i*step,'end')}`).join('')+val.map((v,i)=>`<rect class="bar" x="${50+i*w+w*.15}" y="${155-H*v/(n*step)}" width="${w*.7}" height="${H*v/(n*step)}"/>${tx(50+i*w+w/2,172,lab[i])}`).join('')+tx(167,190,yl))};
const pie=(parts)=>{let a=-90;return svg(300,180,parts.map(([l,p],i)=>{const b=a+p*3.6,r=z=>z*Math.PI/180,q=(z,d)=>[105+d*Math.cos(r(z)),90+d*Math.sin(r(z))].map(z=>z.toFixed(1)).join(' '),s=`<path class="pc p${i}" d="M105 90L${q(a,75)}A75 75 0 ${p>50?1:0} 1 ${q(b,75)}Z"/>`,m=(a+b)/2,k=q(m,48).split(' ');a=b;return s+tx(k[0],+k[1]+5,p?p+'%':'')+`<rect class="pc p${i}" x="200" y="${24+i*30}" width="16" height="16"/>${tx(224,37+i*30,l,'start')}`}).join(''))};
const grid=(pts,extra='',n=8)=>{const X=v=>30+v*18,Y=v=>175-v*18;return svg(200,195,Array.from({length:n+1},(_,i)=>`<path class="gr" d="M${X(i)} ${Y(0)}V${Y(n)}M${X(0)} ${Y(i)}H${X(n)}"/>${tx(X(i),190,i)}${i?tx(22,Y(i)+5,i,'end'):''}`).join('')+extra.replace(/@([\d.]+),([\d.]+)/g,(_,a,b)=>X(+a)+' '+Y(+b))+pts.map(([a,b,l])=>`<circle class="dot" cx="${X(a)}" cy="${Y(b)}" r="4"/>${tx(X(a)+9,Y(b)-6,l)}`).join(''))};
const box=(l,w,h,u='cm')=>svg(260,150,`<path d="M40 60H170V130H40ZM40 60L80 25H210L170 60M210 25V95L170 130"/>${tx(105,146,l+' '+u)}${tx(200,122,w+' '+u,'start')}${tx(34,99,h+' '+u,'end')}`);
const rect=(l,w,u='cm')=>svg(240,130,`<rect x="40" y="15" width="170" height="85"/>${tx(125,120,l+' '+u)}${tx(34,62,w+' '+u,'end')}`);
const stem=(m,u)=>`<div class="tw"><table class="ft"><tr><th>Stem</th><th>Leaf</th></tr>${Object.entries(m).map(([k,v])=>`<tr><td>${k}</td><td>${v.join(' &nbsp;')}</td></tr>`).join('')}</table><p class="mut sm">Key: ${u}</p></div>`;
