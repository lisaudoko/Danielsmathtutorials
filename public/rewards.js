// Points, parishes on the journey, and badges. Everything is worked out from the child's own results, so nothing extra is stored.
// The journey goes right round the island. [parish, points needed, place on the map (longitude, latitude)]
const STOPS=[['Kingston',0,-76.8,17.99],['St Andrew',200,-76.78,18.09],['St Thomas',500,-76.42,17.95],['Portland',900,-76.5,18.11],['St Mary',1500,-76.92,18.27],['St Ann',2200,-77.27,18.32],['Trelawny',3000,-77.6,18.38],['St James',3900,-77.86,18.4],['Hanover',5000,-78.12,18.4],['Westmoreland',6200,-78.14,18.26],['St Elizabeth',7600,-77.74,18.07],['Manchester',9200,-77.5,18.03],['Clarendon',11000,-77.26,17.96],['St Catherine',13000,-77.02,18.05]];
const SHORE='-78.36,18.3 -78.17,18.45 -77.9,18.52 -77.65,18.5 -77.41,18.47 -77.2,18.44 -77.1,18.41 -76.89,18.37 -76.77,18.28 -76.66,18.24 -76.45,18.18 -76.28,18.04 -76.19,17.92 -76.41,17.88 -76.56,17.87 -76.72,17.93 -76.86,17.96 -76.9,17.86 -77.1,17.91 -77.16,17.71 -77.35,17.83 -77.57,17.87 -77.76,17.89 -77.86,18.02 -78.03,18.17 -78.13,18.21 -78.34,18.2';
const at=(x,y)=>[((x+78.42)*130).toFixed(1),((18.58-y)*137).toFixed(1)];
const island=i=>`<svg viewBox="0 0 300 125" role="img" aria-label="Map of Jamaica. Stop ${i+1} of ${STOPS.length}: ${STOPS[i][0]}"><polygon points="${SHORE.split(' ').map(z=>at(...z.split(',').map(Number)).join()).join(' ')}" fill="var(--greens)" stroke="var(--green)" stroke-width="1.5" stroke-linejoin="round"/><polyline points="${STOPS.map(z=>at(z[2],z[3]).join()).join(' ')}" fill="none" stroke="var(--mut)" stroke-width="1.5" stroke-dasharray="3 4"/>${STOPS.map((z,k)=>{const [x,y]=at(z[2],z[3]);return`<circle cx="${x}" cy="${y}" r="${k===i?7:4}" fill="${k<=i?'var(--mango)':'var(--card)'}" stroke="var(--ink)" stroke-width="1.5"/>`}).join('')}</svg>`;
const totals=p=>Object.values(p.sk).reduce((a,s)=>[a[0]+s[0],a[1]+s[1]],[0,0]);
const passed=p=>Object.values(p.qz||{}).filter(z=>z>=8).length;
const points=p=>{const [r,n]=totals(p);return n*5+r*5+p.mk.length*50+Object.keys(p.ls).length*20+passed(p)*30+Object.values(p.tw||{}).filter(z=>z.m).length*60};
const stopOf=x=>{let i=STOPS.length-1;while(STOPS[i][1]>x)i--;return i};
// A run of days may have one rest day in any seven.
const runFrom=(days,d)=>{let n=0,rest=9;for(let i=0;i<400;i++){if(days[d]){n++;rest++}else if(rest>=6&&n)rest=0;else break;d=dayAdd(d,-1)}return n};
const streak=p=>{const t=today();return p.days[t]?runFrom(p.days,t):p.days[dayAdd(t,-1)]?runFrom(p.days,dayAdd(t,-1)):0};
const bestRun=p=>Object.keys(p.days).reduce((b,d)=>Math.max(b,p.days[dayAdd(d,1)]?0:runFrom(p.days,d)),0);
const strongN=p=>topicIds().filter(id=>topic(p,id).st==='top').length;
const BADGES=[
 ['First steps','Answer 10 questions',p=>totals(p)[1]>=10],['Century','Answer 100 questions',p=>totals(p)[1]>=100],['Five hundred','Answer 500 questions',p=>totals(p)[1]>=500],['Thousand club','Answer 1000 questions',p=>totals(p)[1]>=1000],['Marathon','Answer 3000 questions',p=>totals(p)[1]>=3000],
 ['Three-day run','Practise for 3 days in a run',p=>bestRun(p)>=3],['Week run','Practise for 7 days in a run',p=>bestRun(p)>=7],['Three-week run','Practise for 21 days in a run',p=>bestRun(p)>=21],
 ['Reader','Read 5 lessons',p=>Object.keys(p.ls).length>=5],['Scholar','Read every lesson for your grade',p=>topicIds().every(id=>p.ls[id])],['Quiz whiz','Pass 5 topic quizzes',p=>passed(p)>=5],['Quiz master','Pass every topic quiz for your grade',p=>topicIds().every(id=>(p.qz||{})[id]>=8)],
 ['First strong topic','Make 1 topic strong',p=>strongN(p)>=1],['Halfway there','Make a third of your topics strong',p=>strongN(p)>=topicIds().length/3],['All-rounder','Make three quarters of your topics strong',p=>strongN(p)>=topicIds().length*.75],
 ['Test ready','Finish a mock exam',p=>p.mk.length>=1],['Every paper','Finish a mock in every paper',p=>Object.keys(PAPERS).every(a=>p.mk.some(m=>m.p===a))],['Full set','Finish every numbered test for your grade',p=>Object.keys(PAPERS).every(a=>new Set(p.mk.filter(m=>m.n&&m.p===a).map(m=>m.n)).size>=testsOf(a))],['Clear writer','Finish 2 written tasks',p=>Object.values(p.tw||{}).filter(z=>z.m).length>=2],['High flyer','Score 80% in a full mock',p=>p.mk.some(m=>m.n&&m.r/m.q>=.8)],['Peak form','Score 95% in a full mock',p=>p.mk.some(m=>m.n&&m.r/m.q>=.95)]];
const earned=p=>BADGES.filter(b=>b[2](p)).map(b=>b[0]);
const snap=p=>({pt:points(p),b:earned(p)});
