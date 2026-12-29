// Two stores with the same methods. "live" talks to the server. "preview" keeps a sample family in this browser.
const today=()=>new Date(Date.now()-5*36e5).toISOString().slice(0,10); // Jamaica date
const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const live=()=>{
  const call=async(m,u,b)=>{let r;try{r=await fetch('/api'+u,{method:m,credentials:'same-origin',headers:b?{'content-type':'application/json'}:{},body:b?JSON.stringify(b):undefined})}catch(e){throw Error('No connection. Check your internet and try again.')}
    const j=await r.json().catch(()=>({}));if(!r.ok){const e=Error(j.error||'Something went wrong. Please try again.');e.status=r.status;throw e}return j};
  const pend=[];let busy=0,timer;
  const LS='dt-pend';let who='';
  const keep=()=>{try{pend.length?localStorage.setItem(LS,JSON.stringify({who,b:pend})):localStorage.removeItem(LS)}catch(e){}};
  const flush=async()=>{if(busy||!pend.length)return;busy=1;try{while(pend.length){await call('POST','/progress',pend[0]);pend.shift();keep()}}catch(e){if(e.status===401){busy=0;S.kicked&&S.kicked();return}if(e.status===400||e.status===403){pend.shift();keep()}clearTimeout(timer);timer=setTimeout(flush,8000)}busy=0};
  let buf=[];
  // Plus and Top Score children can study without internet. Their own record is kept on this device until they log out.
  const OFF='dt-me',keepMe=m=>{try{m&&m.role==='child'&&m.plan!=='free'?localStorage.setItem(OFF,JSON.stringify({at:m.at||Date.now(),m})):localStorage.removeItem(OFF)}catch(e){}};
  let meNow=null;
  return {mode:'live',offline:()=>!!(meNow&&meNow.off),
    me:async()=>{let m;try{m=await call('GET','/me')}catch(e){if(e.status)throw e;let x=null;try{x=JSON.parse(localStorage.getItem(OFF)||'null')}catch(z){}if(!x)throw Error('You are not connected to the internet. Offline study works on the Plus and Top Score plans after a child has logged in once on this device.');
        if(Date.now()-x.at>OFFLINE_DAYS*864e5)throw Error('It has been over '+OFFLINE_DAYS+' days since this device was online. Connect once to keep studying offline.');who=x.m.child.id;if(!pend.length)try{const b=JSON.parse(localStorage.getItem(LS)||'null');if(b&&b.who===who)pend.push(...b.b)}catch(z){}meNow=x.m;meNow.at=x.at;meNow.off=true;return meNow}
      if(m.role===null)keepMe(null);if(m.role==='child'){who=m.child.id;if(!pend.length)try{const x=JSON.parse(localStorage.getItem(LS)||'null');if(x&&x.who===who){pend.push(...x.b);await flush();m=await call('GET','/me')}}catch(e){}m.at=Date.now();meNow=m;keepMe(m)}return m},
    signup:b=>call('POST','/signup',b),login:b=>call('POST','/login',b),forgot:b=>call('POST','/forgot',b),reset:b=>call('POST','/reset',b),
    logout:async()=>{S.sync();await flush();if(meNow&&meNow.off)throw Error('Connect to the internet before you log out, so that your work is saved.');await call('POST','/logout',{});keepMe(null);meNow=null},
    addKid:b=>call('POST','/kids',b),editKid:(id,b)=>call('PATCH','/kids/'+id,b),delKid:id=>call('DELETE','/kids/'+id),
    password:b=>call('POST','/password',b),delAccount:b=>call('POST','/delete-account',b),ask:b=>call('POST','/ask',b),asks:async id=>(await call('GET','/kids/'+id+'/asks')).asks,mailPrefs:b=>call('PATCH','/mail',b),exportData:()=>call('GET','/export'),
    requests:()=>call('GET','/requests'),request:(k,b)=>call('POST','/kids/'+k+'/requests',b),cancelRequest:id=>call('DELETE','/requests/'+id),tutorRequests:()=>call('GET','/tutor/requests'),tutorDo:(id,b)=>call('POST','/tutor/requests/'+id,b),dayOff:(day,off)=>call('POST','/tutor/days',{day,off}),
    op:o=>{if(meNow)keepMe(meNow);buf.push(o);if(buf.length>=5||o.t!=='a')S.sync();else{clearTimeout(timer);timer=setTimeout(()=>S.sync(),4000)}},
    sync:()=>{if(buf.length){pend.push({batch:Math.random().toString(36).slice(2)+Date.now().toString(36),ops:buf});buf=[];keep()}return flush()}};
};
const preview=()=>{
  const LS='dt-preview-1';let fam,cur=null;
  const sample=(seed,str,days)=>{let s=seed;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,p=PROG.blank(),t=today();
    const ks=Object.keys(PAPERS).flatMap(a=>PAPERS[a].t.flatMap(id=>T[id].skills.map(k=>[a,id,k])));
    for(let d=days;d>0;d--){if(d%7===3||d%7===6)continue;const dt=dayAdd(t,-d);for(let i=0;i<20+rnd()*15;i++){const [a,id,k]=ks[Math.floor(rnd()*ks.length*.8)],q=(str[id]??str[a])-(k.l-1)*.08;PROG.apply(p,{t:'a',k:k.k,r:rnd()<q?1:0,d:dt})}}
    const A=Object.keys(PAPERS);[[A[0],18,.57],[A[1],12,.63],[A[A.length-1],7,.6],[A[0],4,.73]].filter(z=>z[1]<=days+6).forEach(([a,d,f],i)=>{const x=PAPERS[a],q=x.q/2,c=share(x,q),by={};let r=0;x.t.forEach((id,j)=>{if(!c[j])return;const g=Math.min(c[j],Math.round(c[j]*(f+(j%3-1)*.2)));by[id]=[g,c[j]];r+=g});PROG.apply(p,{t:'m',p:a,r,q,s:Math.round(x.min*27),d:dayAdd(t,-d),by})});return p};
  const kid=(id,name,grade,x)=>({id,name,grade,username:name.toLowerCase(),weekly:150,goal:380,g4:null,g5:null,ai:true,reward:'',progress:PROG.blank(),...x});
  const make=()=>{const f={name:'Sample parent',email:'sample family',plan:'top',v:3};useGrade(6);const a=kid('k1','Alia',6,{g4:37,g5:73,reward:'Movie night on Saturday',progress:sample(4321,{ma:.74,la:.82,ab:.7,frc:.45,rat:.5,pun:.55,sqn:.95,set:.97,voc:.95},24)});useGrade(4);const m=kid('k2','Malik',4,{weekly:100,goal:340,progress:sample(77,{nu:.72,li:.8,n4fr:.4,n4md:.55,r4:.9,n4pv:.96},10)});useGrade(5);const z=kid('k3','Zuri',5,{weekly:120,g4:34,progress:sample(990,{mf:.7,lf:.76,n5frc:.45,l5gra:.92},8)});f.kids=[a,m,z];
    const now=Date.now(),open=REQ.slots(now,[],[]),far=n=>open.filter(z=>+new Date(z)>now+n*864e5)[2],r=(id,kid,kind,x)=>({id,kid,kind,topic:'',note:'',weak:'',task:null,answers:null,starts:null,fee:0,units:0,paid:false,refund:'',status:'open',reply:'',marks:null,link:'',created_at:new Date(now-864e5).toISOString(),period:'sample',...x}),ago=n=>new Date(now-n*864e5).toISOString();
    PROG.apply(z.progress,{t:'w',id:'l5b',d:today(),a:['60 out of 120 want swings and slides.','The reading corner, because it costs $95,000 and swings cost $180,000.']});
    f.requests=[r(1,'k3','task',{topic:'The Class Trip',task:'m5b',answers:['9/30 = 3/10','100 + 8 = 108. 108 ÷ 24 = 4.5 so 5 buses. 5 x 17000 = 85000','30000 + 4000 = $34 000','85000 + 34000 = 119000. Each pays $1190','They get back at 3:30 so yes they are on time.'],status:'done',created_at:ago(6),done_at:ago(5),marks:[2,4,3,3,2],reply:'Very clear working, Zuri. In the last part, show the time that you arrive at the beach. That step has a mark of its own.'}),
      r(2,'k1','task',{topic:'Painting the Community Centre',task:'m6a',weak:'Fractions, Ratio, rate and best buys',answers:['2 x 15 x 4 = 120\n2 x 10 x 4 = 80\n120 + 80 = 200\n200 - 24 = 176 m²','352','2 buckets is $38 000. 1 bucket and 4 tins is $37 000 so that is cheaper.','15% = 5550 so $31 450','Yes because double the height is double the wall.'],open_at:ago(1)}),
      r(3,'k2','ask',{topic:'Fractions',note:'Malik mixes up which fraction is bigger when the top numbers are the same, like 1/4 and 1/6. How can I explain it?',weak:'Fractions, Multiplying and dividing',open_at:ago(.5),created_at:ago(.5)}),
      r(4,'k1','live',{topic:'Ratio, rate and best buys',note:'She needs help with sharing in a ratio.',weak:'Fractions, Ratio, rate and best buys',starts:far(3),fee:2000,paid:true,status:'set',link:'https://example.com/daniel-room'}),
      r(5,'k3','live',{topic:'Fractions',weak:'Fractions',starts:far(6),fee:2000,status:'pay',created_at:ago(.2)})];f.off=[];return f};
  try{fam=JSON.parse(localStorage.getItem(LS))}catch(e){}if(!fam||!fam.kids)fam=make();
  // A family saved by an earlier version keeps its children and results, and gets the new sample children and requests.
  if(fam.v!==3){const n=make();n.kids.filter(k=>!fam.kids.some(z=>z.id===k.id)).forEach(k=>fam.kids.length<MAXKIDS&&fam.kids.push(k));delete fam.work;delete fam.classes;fam.requests=n.requests.filter(w=>fam.kids.some(k=>k.id===w.kid));fam.off=[];fam.plan=fam.plan||'plus';fam.v=3}
  useGrade(6);
  const aiState=k=>{const month=today().slice(0,7),limit=PLANS[fam.plan].ai,used=k.used&&k.used.m===month?k.used.n:0,extra=k.extra||0;return{month,limit,used,extra,left:Math.max(0,limit-used)+extra}};
  const save=()=>{try{localStorage.setItem(LS,JSON.stringify(fam))}catch(e){}},cp=x=>JSON.parse(JSON.stringify(x));
  return {mode:'preview',kids:()=>fam.kids,as:r=>{cur=r},again:()=>{fam=make();save()},
    me:async()=>{if(cur===null)return{role:null};if(cur==='tutor')return{role:'tutor',name:'Tutor view'};if(cur==='parent')return cp({role:'parent',...fam,seats:fam.plan==='free'?0:fam.kids.length,kids:fam.kids.map(k=>({...k,plan:fam.plan,use:aiState(k)}))});const k=fam.kids.find(z=>z.id===cur);return cp({role:'child',plan:fam.plan,ai:{...aiState(k),on:k.ai!==false},child:k})},
    setPlan:async p=>{fam.plan=p;save()},addPack:async(id,n)=>{const k=fam.kids.find(z=>z.id===id);k.extra=(k.extra||0)+n;save()},asks:async id=>cp((fam.log||[]).filter(z=>z.kid===id).reverse()),mailPrefs:async()=>{},
    ...(()=>{const all=()=>fam.requests,kidOf=r=>fam.kids.find(z=>z.id===r.kid)||{name:'Student',grade:6},now=()=>new Date().toISOString(),late=r=>REQ.lapsed(r,Date.now()),plan=()=>PLANS[fam.plan],per=()=>REQ.period(plan().per,Date.now()),
      used=k=>all().filter(r=>r.kid===k&&r.period===per()&&r.status!=='off').reduce((a,r)=>a+r.units,0),taken=()=>all().filter(r=>r.kind==='live'&&['pay','open','set'].includes(r.status)&&!late(r)).map(r=>r.starts),
      see=r=>({...r,name:kidOf(r).name,grade:kidOf(r).grade,status:late(r)?'late':r.status,sent:REQ.jam(r.created_at),done:r.done_at?REQ.jam(r.done_at):null,due:r.open_at?new Date(+new Date(r.open_at)+REQ.NOTICE*36e5).toISOString():null}),one=id=>all().find(r=>r.id===id);
      return{requests:async()=>cp(cur==='parent'?{requests:all().map(see).reverse(),left:Object.fromEntries(fam.kids.map(k=>[k.id,Math.max(0,plan().help-used(k.id))])),slots:REQ.slots(Date.now(),taken(),fam.off)}:{requests:all().filter(r=>r.kid===cur&&['open','set','done'].includes(r.status)).map(see).reverse()}),
      request:async(kid,b)=>{const k=fam.kids.find(z=>z.id===kid),c=REQ.quote(plan(),b.kind,used(kid)),t=TASKS.find(z=>z.id===b.task);if(b.kind==='ask'&&b.note.trim().length<10)throw Error('The question must be 10 to 800 characters.');let answers=null;if(b.kind==='task'){const a=((k.progress.tw||{})[t.id]||{}).a||[];if(!a.some(z=>z))throw Error(k.name+' has not written any answers for this task yet.');if(all().some(r=>r.kid===kid&&r.task===t.id&&['pay','open'].includes(r.status)))throw Error('You have already sent this task.');answers=t.parts.map((_,i)=>a[i]||'')}
        if(b.kind==='live'&&!REQ.slots(Date.now(),taken(),fam.off).includes(b.starts))throw Error('That time is no longer open. Please choose another.');
        all().push({id:Date.now(),kid,kind:b.kind,topic:t?t.n:b.topic,note:b.note||'',weak:(b.weak||[]).join(', '),task:t?t.id:null,answers,starts:b.starts||null,period:per(),units:c.units,fee:c.fee,paid:false,refund:'',status:c.fee?'pay':'open',reply:'',marks:null,link:'',created_at:now(),open_at:c.fee?null:now()});save();return{fee:c.fee}},
      cancelRequest:async id=>{const r=one(id),back=r.status!=='pay'&&REQ.refundable(r,Date.now());r.status='off';r.refund=back?'due':'';r.done_at=now();save();return{refund:back}},
      tutorRequests:async()=>cp({requests:all().map(see).filter(r=>['pay','open','set'].includes(r.status)||r.refund==='due'),off:[...fam.off].sort()}),
      tutorDo:async(id,b)=>{const r=one(id);if(b.do==='paid')Object.assign(r,{status:'open',paid:true,open_at:now()});if(b.do==='refunded')r.refund='done';if(b.do==='decline')Object.assign(r,{status:'off',reply:b.reply,refund:r.paid?'due':'',done_at:now()});if(b.do==='confirm')Object.assign(r,{status:'set',link:b.link});if(b.do==='reply')Object.assign(r,{status:'done',reply:b.reply,link:b.link||'',marks:b.marks||null,done_at:now()});save()},
      dayOff:async(d,on)=>{fam.off=fam.off.filter(z=>z!==d);if(on)fam.off.push(d);save()}}})(),
    ask:async b=>{const me_=fam.kids.find(z=>z.id===cur),a=aiState(me_);if(a.left<1)throw Object.assign(Error('You have used all of your questions for now.'),{status:402});
      const smp=window.claude&&window.claude.use?await window.claude.use('sample'):null;if(!smp)throw Error('The assistant can only answer here when this preview is open in Claude. It will work for everyone in the live version.');
      const old=(fam.log||[]).filter(z=>z.th===b.thread).slice(-3),turns=old.flatMap(z=>[{role:'user',content:z.q},{role:'assistant',content:z.a}]);
      let r;try{r=await smp([{role:'user',content:ASSIST.system(b.ctx)+'\n\nReply to the child. '+(turns.length?'The talk so far and the new message follow.':'The first message follows.')+'\n\n'+(turns.length?turns[0].content:b.text)},...(turns.length?[...turns.slice(1),{role:'user',content:b.text}]:[])],{modelTier:'default',cache:false})}catch(e){throw Error(e&&e.code==='not_granted'?'Claude needs your permission to answer in this preview.':'The assistant is busy. Please try again in a minute.')}
      const n=aiState(me_);if(n.used<n.limit)me_.used={m:n.month,n:n.used+1};else me_.extra--;fam.log=[...(fam.log||[]),{kid:cur,th:b.thread,q:b.text,a:r.text,d:today()}].slice(-60);save();return{text:r.text,ai:aiState(me_)}},
    logout:async()=>{cur=null},
    addKid:async b=>{if(fam.kids.length>=MAXKIDS)throw Error('An account can have up to '+MAXKIDS+' children. If you are raising more, please contact Daniel Tutorial.');fam.kids.push({id:'k'+Date.now(),name:b.name,grade:b.grade,username:b.name.toLowerCase().replace(/[^a-z]/g,''),weekly:200,goal:380,g4:null,g5:null,ai:false,reward:'',progress:PROG.blank()});save()},
    editKid:async(id,b)=>{Object.assign(fam.kids.find(k=>k.id===id),b);save()},delKid:async id=>{fam.kids=fam.kids.filter(k=>k.id!==id);save()},
    op:o=>{const k=fam.kids.find(z=>z.id===cur);if(k){PROG.apply(k.progress,o);save()}},sync:async()=>{}};
};
const S=(window.DT&&window.DT.mode==='live')?live():preview();
