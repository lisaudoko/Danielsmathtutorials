// Numbered practice tests. The same number always gives the same questions, so a family can go back to a test and compare scores.
const TESTS=5,testsOf=a=>ALLP[a].tests||TESTS;
// How many of n questions come from each topic of a paper.
const share=(x,n)=>{const w=x.w||x.t.map(()=>1),s=w.reduce((a,b)=>a+b,0);let c=0;return w.map((_,i)=>{const e=Math.round(n*w.slice(0,i+1).reduce((a,b)=>a+b,0)/s),m=e-c;c=e;return m})};
const seeded=(seed,f)=>{const old=Math.random;let a=seed;Math.random=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};try{return f()}finally{Math.random=old}};
const qKey=(k,q)=>k+q.q+q.o[q.a];
// Makes one question that is not in "avoid", and tries not to repeat anything in "soft".
const fresh=(s,avoid,soft)=>{for(let i=0;i<80;i++){let q;try{q=s.g()}catch(e){}if(!q)continue;const y=qKey(s.k,q);if(avoid.has(y)||(soft&&i<40&&soft.has(y)))continue;avoid.add(y);if(soft)soft.add(y);return{...q,k:s.k}}return null};
const byPass=qs=>{const o=[...new Set(qs.map(q=>q.pass||''))].sort((a,b)=>(a==='')-(b===''));return o.flatMap(p=>qs.filter(q=>(q.pass||'')===p))};
const isRead=id=>['sto','inf','r4','i4','r5','i5'].includes(id);
const buildAll=a=>seeded({ma:20270421,la:20270422,ab:20270423,nu:20270602,li:20270603,mf:20270616,lf:20270617}[a],()=>{const x=ALLP[a],cnt=share(x,x.q),TESTS=testsOf(a),out=Array.from({length:TESTS},()=>[]);
  x.t.forEach((id,ti)=>{const m=cnt[ti],sk=T[id].skills;
    if(sk.every(s=>s.g.rows)){ // fixed questions: deal them out so that no test repeats one
      const order=s=>s.g.rows.map((_,i)=>i).sort(()=>Math.random()-.5),ds=sk.map(s=>order(s).map(i=>[s,i])),group=isRead(id),deck=[];
      if(group)ds.forEach(d=>deck.push(...d));else while(ds.some(d=>d.length)){ds.sort((p,q)=>q.length-p.length);deck.push(ds[0].shift())}
      for(let t=0;t<TESTS;t++)out[t].push(...byPass(deck.slice(t*m,t*m+m).map(([s,i])=>({...s.g(i),k:s.k}))));
    }else{const av=new Set;for(let t=0;t<TESTS;t++){let j=t;const got=[];for(let n=0;n<40&&got.length<m;n++){const q=fresh(sk[j++%sk.length],av);if(q)got.push(q)}out[t].push(...got.sort((p,q)=>sk.findIndex(s=>s.k===p.k)-sk.findIndex(s=>s.k===q.k)))}}});
  // Share the correct answers evenly among A, B, C and D where the choices are words. Number choices stay in order of size.
  out.forEach(t=>{const w=t.filter(q=>isNaN(pv(q.o[0]))),pos=w.map((_,i)=>i%4).sort(()=>Math.random()-.5);w.forEach((q,i)=>{const o=[...q.o],k=pos[i];[o[k],o[q.a]]=[o[q.a],o[k]];q.o=o;q.a=k})});return out});
const built={};const numbered=(a,n)=>(built[a]??=buildAll(a))[n-1];
