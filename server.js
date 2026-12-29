// Daniel Tutorial PEP: accounts, sessions and progress
const express=require('express'),crypto=require('node:crypto'),path=require('node:path'),{promisify}=require('node:util');
const PROG=require('./public/progress.js'),openDb=require('./db.js'),{PLANS,DAILY,MAXKIDS}=require('./public/plans.js'),{REQ}=require('./public/requests.js'),{TASKS}=require('./public/tasks.js'),ASSIST=require('./public/assistant.js'),jobs=require('./jobs.js'),mailer=require('./mail.js'),fs=require('node:fs'),scrypt=promisify(crypto.scrypt);
const COST={N:32768,r:8,p:1,maxmem:64*1024*1024};
const hash=async p=>{const s=crypto.randomBytes(16);return s.toString('base64')+'.'+(await scrypt(p.normalize('NFKC'),s,32,COST)).toString('base64')};
const check=async(p,h)=>{const [s,k]=h.split('.');return crypto.timingSafeEqual(await scrypt(p.normalize('NFKC'),Buffer.from(s,'base64'),32,COST),Buffer.from(k,'base64'))};
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
class Bad extends Error{constructor(m,s=400){super(m);this.status=s}}
const str=(v,l,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw new Bad(`${l} must be ${min} to ${max} characters.`);return v.trim()};
const pass=(v,min)=>{if(typeof v!=='string'||v.length<min||v.length>200)throw new Bad(`The password must have at least ${min} characters.`);return v};
const num=(v,l,a,b,int)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<a||v>b||(int&&!Number.isInteger(v)))throw new Bad(`${l} must be from ${a} to ${b}.`);return v};
const email=v=>{const e=str(v,'Email',5,120).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw new Bad('Enter a valid email address.');return e};
const user=v=>{const u=str(v,'Username',4,20).toLowerCase();if(!/^[a-z0-9_.]+$/.test(u))throw new Bad('Use only small letters, numbers, dots and underscores in the username.');return u};
const id=v=>{if(!/^[0-9a-f-]{36}$/.test(v))throw new Bad('Not found.',404);return v};

module.exports=Object.assign(async function create(opt={}){
  const PROD=opt.prod??process.env.NODE_ENV==='production',COOKIE=PROD?'__Host-dt':'dt';
  // The address people use. Behind the website's relay it is not the address of this server.
  const APP_URL=(opt.appUrl||process.env.APP_URL||'').replace(/\/$/,''),relayKey=opt.relayKey||null;
  const db=opt.db||await openDb(),app=express(),dummy=await hash('not a real password');
  const sendMail=opt.sendMail||mailer({user:process.env.SMTP_USER,password:process.env.SMTP_PASSWORD,from:process.env.MAIL_FROM,production:PROD});
  // Sends one question to Claude. Set ANTHROPIC_API_KEY to turn the assistant on.
  const askAI=opt.askAI||(async(system,messages)=>{if(!process.env.ANTHROPIC_API_KEY)throw new Bad('The assistant is not set up yet.',503);
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(45000),headers:{'x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},body:JSON.stringify({model:process.env.AI_MODEL||'claude-haiku-5-5',max_tokens:900,system,messages})});
    if(!r.ok){console.error('assistant failed',r.status,(await r.text()).slice(0,300));throw new Error('assistant')}const t=(await r.json()).content.filter(c=>c.type==='text').map(c=>c.text).join('').trim();if(!t)throw new Error('empty answer');return t});
  const month=()=>new Date(Date.now()-5*36e5).toISOString().slice(0,7);
  const planOf=p=>PLANS[p.plan]&&(!p.plan_until||new Date(p.plan_until)>new Date())?p.plan:'free';
  // A paid plan covers a set number of children (seats). A child without a seat is on the Free plan.
  const kidPlan=(p,k)=>k.seat?planOf(p):'free';
  const aiOf=(p,k)=>{const limit=PLANS[kidPlan(p,k)].ai,used=k.ai_month===month()?k.ai_used:0;return{limit,used,extra:k.ai_extra,left:Math.max(0,limit-used)+k.ai_extra}};
  app.disable('x-powered-by');if(PROD)app.set('trust proxy',1);
  app.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'"});if(PROD)r.set('Strict-Transport-Security','max-age=31536000');n()});
  // With the shared key, believe the website about who is asking, so limits count each family and not the website.
  if(relayKey)app.use((q,r,n)=>{const ip=q.get('x-relay-ip');if(ip&&crypto.timingSafeEqual(Buffer.from(sha(q.get('x-relay-key')||'')),Buffer.from(sha(relayKey))))Object.defineProperty(q,'ip',{value:ip});n()});
  app.get('/healthz',async(q,r)=>{await db.q('select 1');r.json({ok:true})});
  app.get('/config.js',(q,r)=>r.type('js').set('Cache-Control','no-store').send("window.DT={mode:'live'};"));
  if(opt.pages!==false){
  // The offline copy is replaced whenever any page file changes.
  const pub=path.join(__dirname,'public'),files=fs.readdirSync(pub).filter(f=>/\.(js|css|html|woff2|png|webmanifest)$/.test(f)&&f!=='sw.js'),ver=crypto.createHash('sha256').update(files.map(f=>f+sha(fs.readFileSync(path.join(pub,f)))).join()).digest('hex').slice(0,12);
  app.get('/sw.js',(q,r)=>r.type('js').set('Cache-Control','no-cache').send(`const VERSION='${ver}',FILES=${JSON.stringify(['/',...files.filter(f=>f!=='index.html').map(f=>'/'+f)])};\n`+fs.readFileSync(path.join(pub,'sw.js'),'utf8')));
  app.use(express.static(path.join(__dirname,'public'),{maxAge:PROD?'10m':0}));
  }

  // ---- limits on guessing passwords, kept in the database so that a restart does not forget them.
  const limit=(k,max,mins)=>db.tx(async t=>{await t('select pg_advisory_xact_lock(hashtext($1))',[k]);
    if((await t('select count(*)::int c from hits where k=$1 and at>now()-make_interval(mins=>$2)',[k,mins]))[0].c>=max)throw new Bad('Too many tries. Please wait a few minutes and try again.',429);
    await t('insert into hits(k) values($1)',[k])});
  const chores=async()=>{await db.q('delete from sessions where expires<now()');await db.q('delete from resets where expires<now()');await db.q("delete from ai_chats where created_at<now()-interval '90 days'");await db.q("delete from hits where at<now()-interval '1 day'");await jobs(db,sendMail,new Date(),APP_URL)};
  const sweep=opt.timers===false?null:setInterval(()=>chores().catch(e=>console.error('chores:',e.message)),6e5);sweep?.unref();

  const api=express.Router();app.use('/api',api);
  api.use((q,r,n)=>{r.set('Cache-Control','no-store');if(q.method==='GET')return n();
    // Block requests sent from other websites.
    const o=q.get('origin');if(o){let h='';try{h=new URL(o).host}catch(e){}if(h!==(APP_URL?new URL(APP_URL).host:q.get('host')))return r.status(403).json({error:'This request came from another site.'})}
    if(['POST','PATCH'].includes(q.method)&&!q.is('application/json'))return r.status(415).json({error:'Send JSON.'});n()});
  api.use(express.json({limit:'150kb'}));
  const cookie=q=>(q.get('cookie')||'').split(/; */).map(z=>z.split('=')).find(z=>z[0]===COOKIE)?.[1];
  const cset=(r,t,days)=>r.cookie(COOKIE,t,{httpOnly:true,secure:PROD,sameSite:'lax',path:'/',maxAge:days*864e5});
  const start=async(r,who,uid)=>{const t=crypto.randomBytes(32).toString('base64url'),d=who==='kid'?30:14;await db.q(`insert into sessions(token,${{parent:'parent_id',kid:'kid_id',tutor:'tutor_id'}[who]},expires) values($1,$2,now()+make_interval(days=>$3))`,[sha(t),uid,d]);cset(r,t,d)};
  api.use(async(q,r,n)=>{const t=cookie(q);q.s=t?(await db.q('select token,parent_id,kid_id,tutor_id from sessions where token=$1 and expires>now()',[sha(t)]))[0]:null;n()});
  const parent=q=>{if(!q.s?.parent_id)throw new Bad('Please log in as a parent.',q.s?403:401);return q.s.parent_id};
  const tutor=q=>{if(!q.s?.tutor_id)throw new Bad('Please log in as a tutor.',q.s?403:401);return q.s.tutor_id};
  const kidOf=async q=>{const k=(await db.q('select * from kids where id=$1 and parent_id=$2',[id(q.params.id),parent(q)]))[0];if(!k)throw new Bad('Not found.',404);return k};
  const show=k=>{const {seen,...p}=k.progress;return{id:k.id,name:k.name,username:k.username,grade:k.grade,weekly:k.weekly,goal:k.goal,ai:k.ai,reward:k.reward,g4:k.g4===null?null:+k.g4,g5:k.g5===null?null:+k.g5,progress:p}};

  api.get('/me',async(q,r)=>{if(!q.s)return r.json({role:null});
    if(q.s.tutor_id)return r.json({role:'tutor',name:(await db.q('select name from tutors where id=$1',[q.s.tutor_id]))[0].name});
    if(q.s.kid_id){const row=(await db.q('select * from kids where id=$1',[q.s.kid_id]))[0],k=show(row),p=(await db.q('select * from parents where id=$1',[row.parent_id]))[0];delete k.g4;delete k.g5;return r.json({role:'child',plan:kidPlan(p,row),ai:{...aiOf(p,row),on:k.ai},child:k})}
    const p=(await db.q('select * from parents where id=$1',[q.s.parent_id]))[0];r.json({role:'parent',name:p.name,email:p.email,plan:planOf(p),seats:planOf(p)==='free'?0:p.seats,plan_until:planOf(p)==='free'?null:p.plan_until,weekly_email:p.weekly_email,remind_email:p.remind_email,kids:(await db.q('select * from kids where parent_id=$1 order by created_at',[q.s.parent_id])).map(k=>({...show(k),plan:kidPlan(p,k),use:aiOf(p,k)}))})});
  api.post('/signup',async(q,r)=>{await limit('s'+q.ip,10,60);const b=q.body||{},e=email(b.email),n=str(b.name,'Your name',1,60),p=pass(b.password,10);if(b.consent!==true)throw new Bad('A parent or guardian must agree before we can create the account.');
    const x=await db.q('insert into parents(email,name,pass,weekly_email,remind_email) values($1,$2,$3,$4,$4) on conflict do nothing returning id',[e,n,await hash(p),b.mail===true]);if(!x[0])throw new Bad('That email already has an account. Try logging in.',409);await start(r,'parent',x[0].id);r.json({ok:true})});
  api.post('/login',async(q,r)=>{const b=q.body||{},kid=b.username!==undefined,tut=b.role==='tutor',who=String((kid?b.username:b.email)||'').trim().toLowerCase().slice(0,120);if(typeof b.password!=='string'||b.password.length>200)throw new Bad('Enter your password.');
    await limit('i'+q.ip,60,15);await limit('u'+(tut?'t:':'')+who,10,15);
    const u=(await db.q(kid?'select id,pass from kids where username=$1':tut?'select id,pass from tutors where email=$1':'select id,pass from parents where email=$1',[who]))[0],ok=await check(b.password,u?u.pass:dummy);
    if(!u||!ok)throw new Bad(kid?'That username and password do not match.':'That email and password do not match.',401);await db.q('delete from hits where k=$1',['u'+(tut?'t:':'')+who]);if(q.s)await db.q('delete from sessions where token=$1',[q.s.token]);// One device at a time for each child: a new login ends the old one.
    if(kid)await db.q('delete from sessions where kid_id=$1',[u.id]);await start(r,kid?'kid':tut?'tutor':'parent',u.id);r.json({ok:true})});
  api.post('/logout',async(q,r)=>{if(q.s)await db.q('delete from sessions where token=$1',[q.s.token]);r.clearCookie(COOKIE,{path:'/',secure:PROD,httpOnly:true,sameSite:'lax'});r.json({ok:true})});
  api.post('/forgot',async(q,r)=>{await limit('f'+q.ip,8,60);const e=email(q.body?.email);await limit('g'+e,3,60);const u=(await db.q('select id from parents where email=$1',[e]))[0];r.json({ok:true});
    if(u){const t=crypto.randomBytes(32).toString('base64url');await db.q("insert into resets values($1,$2,now()+interval '1 hour')",[sha(t),u.id]);const base=APP_URL||(PROD?'':'http://localhost:'+(process.env.PORT||3000));if(!base){console.error('APP_URL is not set, so a reset link was not sent.');return}Promise.resolve(sendMail(e,'Reset your Daniel Tutorial PEP password',`Open this link to choose a new password. It works for one hour.\n\n${base}/#/reset/${t}\n\nIf you did not ask for this, you can ignore it.`)).catch(x=>console.error('mail failed',x.message))}});
  api.post('/reset',async(q,r)=>{await limit('r'+q.ip,10,60);const h=await hash(pass(q.body?.password,10)),x=(await db.q('delete from resets where token=$1 and expires>now() returning parent_id',[sha(String(q.body?.token||''))]))[0];if(!x)throw new Bad('This link has expired. Ask for a new one.');await db.q('update parents set pass=$1 where id=$2',[h,x.parent_id]);await db.q('delete from sessions where parent_id=$1',[x.parent_id]);await db.q('delete from resets where parent_id=$1',[x.parent_id]);r.json({ok:true})});

  const confirm=async q=>{const p=parent(q);await limit('c'+p,10,15);const u=(await db.q('select pass from parents where id=$1',[p]))[0];return u};
  api.post('/password',async(q,r)=>{const u=await confirm(q);if(!await check(String(q.body?.current||'').slice(0,200),u.pass))throw new Bad('Your current password is not right.');await db.q('update parents set pass=$1 where id=$2',[await hash(pass(q.body.password,10)),q.s.parent_id]);await db.q('delete from sessions where parent_id=$1 and token<>$2',[q.s.parent_id,q.s.token]);r.json({ok:true})});
  api.post('/delete-account',async(q,r)=>{const u=await confirm(q);if(!await check(String(q.body?.password||'').slice(0,200),u.pass))throw new Bad('That password is not right.');await db.q('delete from parents where id=$1',[q.s.parent_id]);r.clearCookie(COOKIE,{path:'/',secure:PROD,httpOnly:true,sameSite:'lax'});r.json({ok:true})});
  api.get('/export',async(q,r)=>{const p=parent(q),u=(await db.q('select name,email,consent_at,created_at from parents where id=$1',[p]))[0];r.json({parent:u,children:(await db.q('select * from kids where parent_id=$1',[p])).map(show),assistant_chats:await db.q('select k.name child,c.ask,c.answer,c.created_at from ai_chats c join kids k on k.id=c.kid_id where k.parent_id=$1 order by c.id',[p]),requests_to_daniel:await db.q('select k.name child,m.kind,m.topic,m.note,m.task,m.answers,m.starts,m.fee,m.paid,m.status,m.reply,m.marks,m.created_at from requests m join kids k on k.id=m.kid_id where k.parent_id=$1 order by m.id',[p])})});

  api.post('/kids',async(q,r)=>{const p=parent(q),b=q.body||{},n=str(b.name,'Name',1,30),u=user(b.username),g=num(b.grade,'Grade',4,6,1),h=await hash(pass(b.password,8));
    if((await db.q('select count(*)::int c from kids where parent_id=$1',[p]))[0].c>=MAXKIDS)throw new Bad(`An account can have up to ${MAXKIDS} children. If you are raising more, please contact Daniel Tutorial.`);
    const x=await db.q('insert into kids(parent_id,name,username,pass,grade,progress) values($1,$2,$3,$4,$5,$6) on conflict(username) do nothing returning id',[p,n,u,h,g,JSON.stringify(PROG.blank())]);if(!x[0])throw new Bad('That username is taken. Try another.',409);
    // Give the new child a paid place if one is left. A place that was used is not given out again until the plan is renewed.
    const s=await db.q("update parents set seats_given=seats_given+1 where id=$1 and plan<>'free' and (plan_until is null or plan_until>now()) and seats_given<seats returning id",[p]);if(s[0])await db.q('update kids set seat=true where id=$1',[x[0].id]);r.json({id:x[0].id,seat:!!s[0]})});
  api.patch('/kids/:id',async(q,r)=>{const k=await kidOf(q),b=q.body||{},has=f=>Object.hasOwn(b,f),pt=(f,m)=>has(f)?b[f]===null?null:num(b[f],'Points',0,m):k[f];
    const nm=has('name')?str(b.name,'Name',1,30):k.name;if(nm!==k.name&&k.seat&&Date.now()-new Date(k.created_at)>14*864e5)throw new Bad('A name can be changed in the first 14 days only. Please contact Daniel Tutorial if it is wrong.');
    const v=[nm,has('grade')?num(b.grade,'Grade',4,6,1):k.grade,has('weekly')?num(b.weekly,'Questions each week',20,700,1):k.weekly,has('goal')?num(b.goal,'Goal',100,400,1):k.goal,pt('g4',40),pt('g5',80),has('ai')?b.ai===true:k.ai,has('reward')?String(b.reward).trim().slice(0,60):k.reward];
    const h=has('password')?await hash(pass(b.password,8)):null;await db.q('update kids set name=$1,grade=$2,weekly=$3,goal=$4,g4=$5,g5=$6,ai=$7,reward=$8 where id=$9',[...v,k.id]);
    if(h){await db.q('update kids set pass=$1 where id=$2',[h,k.id]);await db.q('delete from sessions where kid_id=$1',[k.id])}r.json({ok:true})});
  api.delete('/kids/:id',async(q,r)=>{const k=await kidOf(q);await db.q('delete from kids where id=$1',[k.id]);r.json({ok:true})});

  api.patch('/mail',async(q,r)=>{const p=parent(q),b=q.body||{};await db.q('update parents set weekly_email=$1,remind_email=$2 where id=$3',[b.weekly_email===true,b.remind_email===true,p]);r.json({ok:true})});
  api.get('/kids/:id/asks',async(q,r)=>{const k=await kidOf(q);r.json({asks:(await db.q("select ask q,answer a,to_char(created_at at time zone 'America/Jamaica','YYYY-MM-DD') d from ai_chats where kid_id=$1 order by id desc limit 50",[k.id]))})});

  // Daniel's AI assistant. One question is taken from the family's plan before the call, and given back if the call fails.
  api.post('/ask',async(q,r)=>{if(!q.s?.kid_id)throw new Bad('Please log in as a student.',q.s?403:401);const kid=q.s.kid_id,b=q.body||{},text=str(b.text,'Your question',1,400),ctx=typeof b.ctx==='string'?b.ctx.slice(0,4000):'';if(typeof b.thread!=='string'||!/^[a-z0-9]{8,40}$/.test(b.thread))throw new Bad('Please close the assistant and open it again.');
    await limit('a'+kid,6,1);
    const took=await db.tx(async t=>{const k=(await t('select * from kids where id=$1 for update',[kid]))[0],p=(await t('select * from parents where id=$1',[k.parent_id]))[0];if(!k.ai)throw new Bad('A parent has not turned on the assistant.',403);
      if((await t("select count(*)::int c from ai_chats where kid_id=$1 and created_at>now()-interval '1 day'",[kid]))[0].c>=DAILY)throw new Bad('That is enough questions for one day. Try again tomorrow.',429);
      const a=aiOf(p,k),m=month();if(a.used<a.limit){await t('update kids set ai_month=$1,ai_used=$2 where id=$3',[m,a.used+1,kid]);return{m}}if(a.extra>0){await t('update kids set ai_extra=ai_extra-1 where id=$1',[kid]);return{}}throw new Bad('You have used all of your questions for now.',402)});
    let answer;try{const old=(await db.q('select ask,answer from ai_chats where kid_id=$1 and thread=$2 order by id desc limit 3',[kid,b.thread])).reverse();answer=await askAI(ASSIST.system(ctx),[...old.flatMap(z=>[{role:'user',content:z.ask},{role:'assistant',content:z.answer}]),{role:'user',content:text}])}
    catch(e){await db.q(took.m?'update kids set ai_used=greatest(0,ai_used-1) where id=$1 and ai_month=$2':'update kids set ai_extra=ai_extra+1 where id=$1',took.m?[kid,took.m]:[kid]);if(e instanceof Bad)throw e;console.error('assistant:',e.message);throw new Bad('The assistant is busy. Please try again in a minute. This question was not counted.',503)}
    await db.q('insert into ai_chats(kid_id,thread,ask,answer) values($1,$2,$3,$4)',[kid,b.thread,text,answer]);const k=(await db.q('select * from kids where id=$1',[kid]))[0];r.json({text:answer,ai:aiOf((await db.q('select * from parents where id=$1',[k.parent_id]))[0],k)})});

  // ---- Requests to Daniel. Only a parent can make, pay for or cancel one. A child can read the answers.
  const https=v=>{const l=str(v,'The link',10,300);let ok=false;try{ok=new URL(l).protocol==='https:'}catch(e){}if(!ok)throw new Bad('The link must begin with https://');return l};
  const seen=(r,kid)=>{const day=t=>t?REQ.jam(t):null,x={id:Number(r.id),kid:r.kid_id,name:r.name,grade:r.grade,kind:r.kind,topic:r.topic,task:r.task,answers:r.answers,starts:r.starts,status:REQ.lapsed(r,new Date())?'late':r.status,reply:r.reply,marks:r.marks,link:r.link,sent:day(r.created_at),done:day(r.done_at)};return kid?x:{...x,note:r.note,fee:r.fee,paid:r.paid,refund:r.refund,due:r.open_at?new Date(+new Date(r.open_at)+REQ.NOTICE*36e5):null}};
  const REQS='select r.*,k.name,k.grade from requests r join kids k on k.id=r.kid_id ';
  const usedIn=async(t,kid,per)=>(await t("select coalesce(sum(units),0)::int c from requests where kid_id=$1 and period=$2 and status<>'off'",[kid,per]))[0].c;
  const booked=async t=>(await t("select starts,status,kind,created_at from requests where kind='live' and status in('pay','open','set') and starts>now()")).filter(r=>!REQ.lapsed(r,new Date())).map(r=>r.starts);
  const daysOff=async t=>(await t('select day from days_off')).map(d=>d.day);
  const tellTutors=async(subject,text)=>{for(const t of await db.q('select email from tutors'))await sendMail(t.email,subject,text+'\n'+APP_URL)};
  const quiet=p=>Promise.resolve(p).catch(e=>console.error('mail failed',e.message));
  const what=r=>r.kind==='ask'?`a question about ${r.topic}`:r.kind==='task'?`the written task “${r.topic}”`:`a live session on ${r.topic}`;
  api.get('/requests',async(q,r)=>{if(q.s?.kid_id)return r.json({requests:(await db.q(REQS+"where r.kid_id=$1 and r.status in('open','set','done') order by r.id desc limit 60",[q.s.kid_id])).map(z=>seen(z,1))});
    const p=parent(q),u=(await db.q('select * from parents where id=$1',[p]))[0],left={};for(const k of await db.q('select * from kids where parent_id=$1',[p])){const plan=PLANS[kidPlan(u,k)];left[k.id]=Math.max(0,plan.help-await usedIn(db.q,k.id,REQ.period(plan.per,new Date())))}
    r.json({requests:(await db.q(REQS+'where k.parent_id=$1 order by r.id desc limit 100',[p])).map(z=>seen(z)),left,slots:REQ.slots(new Date(),await booked(db.q),await daysOff(db.q))})});
  api.post('/kids/:id/requests',async(q,r)=>{const k=await kidOf(q),u=(await db.q('select * from parents where id=$1',[k.parent_id]))[0],plan=PLANS[kidPlan(u,k)],b=q.body||{},kind=b.kind;await limit('q'+k.parent_id,20,60);if(!['ask','task','live'].includes(kind))throw new Bad('Choose what you need.');
    let topic,answers=null,starts=null;const note=kind==='ask'?str(b.note,'The question',10,800):String(b.note||'').trim().slice(0,800),weak=(Array.isArray(b.weak)?b.weak:[]).filter(z=>typeof z==='string').slice(0,5).join(', ').slice(0,300),t=TASKS.find(z=>z.id===b.task);
    if(kind==='task'){if(!t||t.g!==k.grade)throw new Bad('Choose a written task.');const a=k.progress.tw?.[t.id]?.a||[];if(!a.some(z=>String(z||'').trim()))throw new Bad(`${k.name} has not written any answers for this task yet.`);topic=t.n;answers=t.parts.map((_,i)=>String(a[i]||''))}else topic=str(b.topic,'The topic',3,80);
    const made=await db.tx(async x=>{await x('select pg_advisory_xact_lock(4711)');
      if((await x("select created_at,kind,starts,status from requests where kid_id=$1 and status='pay'",[k.id])).filter(z=>!REQ.lapsed(z,new Date())).length>=3)throw new Bad('Three requests for this child are waiting for payment. Please pay for one or cancel one first.',409);
      if(kind==='task'&&(await x("select 1 from requests where kid_id=$1 and task=$2 and status in('pay','open')",[k.id,t.id]))[0])throw new Bad('You have already sent this task.',409);
      if(kind==='live'){const w=new Date(b.starts);if(isNaN(w)||!REQ.slots(new Date(),await booked(x),await daysOff(x)).includes(w.toISOString()))throw new Bad('That time is no longer open. Please choose another.',409);starts=w.toISOString()}
      const per=REQ.period(plan.per,new Date()),c=REQ.quote(plan,kind,await usedIn(x,k.id,per));
      // The parent saw a price before sending. If it changed in the meantime, ask again instead of charging a different amount.
      if(b.fee!==c.fee)throw new Bad('The price has changed. Please check it and send again.',409);
      return(await x("insert into requests(kid_id,kind,topic,note,weak,task,answers,starts,period,units,fee,status,open_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,case when $12='open' then now() end) returning *",[k.id,kind,topic,note,weak,kind==='task'?t.id:null,answers&&JSON.stringify(answers),starts,per,c.units,c.fee,c.fee?'pay':'open']))[0]});
    r.json({id:Number(made.id),fee:made.fee});quiet(tellTutors(made.fee?'A new request is waiting for payment':'A new request for you',`${k.name}, Grade ${k.grade}: ${what(made)}.`))});
  api.delete('/requests/:id',async(q,r)=>{const p=parent(q);const out=await db.tx(async t=>{const z=(await t('select r.*,k.name from requests r join kids k on k.id=r.kid_id where r.id=$1 and k.parent_id=$2 for update of r',[num(+q.params.id,'Id',1,1e12,1),p]))[0];if(!z)throw new Bad('Not found.',404);
      if(!(z.status==='pay'||z.kind==='live'&&['open','set'].includes(z.status)&&new Date(z.starts)>new Date()))throw new Bad('This request can no longer be cancelled.',409);const back=z.status!=='pay'&&REQ.refundable(z,new Date());await t("update requests set status='off',refund=$1,done_at=now() where id=$2",[back?'due':'',z.id]);return{z,back}});
    r.json({ok:true,refund:out.back});if(out.z.status!=='pay')quiet(tellTutors('A session was cancelled',`${out.z.name}: ${what(out.z)}. ${out.back?'Please refund the family.':'It was cancelled late, so no refund is due.'}`))});
  api.get('/tutor/requests',async(q,r)=>{tutor(q);const all=(await db.q(REQS+"where r.status in('pay','open') or(r.status='set' and r.starts>now()-interval '1 day') or r.refund='due' order by r.id limit 300"));r.json({requests:all.map(z=>({...seen(z),weak:z.weak})).filter(z=>z.status!=='late'),off:(await daysOff(db.q)).filter(d=>d>=REQ.jam(new Date())).sort()})});
  api.post('/tutor/requests/:id',async(q,r)=>{tutor(q);const b=q.body||{},rid=num(+q.params.id,'Id',1,1e12,1);const mail=await db.tx(async t=>{await t('select pg_advisory_xact_lock(4711)');const z=(await t('select r.*,k.name,p.email from requests r join kids k on k.id=r.kid_id join parents p on p.id=k.parent_id where r.id=$1 for update of r',[rid]))[0],no=()=>{throw new Bad('This request has changed. Please open the page again.',409)};if(!z)throw new Bad('Not found.',404);
      if(b.do==='paid'){if(z.status!=='pay')no();if(REQ.lapsed(z,new Date())){if(new Date(z.starts)<new Date()||(await booked(t)).some(s=>+new Date(s)===+new Date(z.starts)))throw new Bad('That time is gone. Ask the family to choose another.',409)}await t("update requests set status='open',paid=true,open_at=now() where id=$1",[rid]);return[z,'Your payment has been received',`We have your payment of J$${z.fee.toLocaleString('en-US')} for ${what(z)} for ${z.name}. Daniel ${z.kind==='live'?'will confirm the time':'will reply within 48 hours'}.`]}
      if(b.do==='refunded'){if(z.refund!=='due')no();await t("update requests set refund='done' where id=$1",[rid]);return[z,'Your refund has been sent',`We have refunded J$${z.fee.toLocaleString('en-US')} for ${what(z)} for ${z.name}.`]}
      if(b.do==='decline'){if(!(z.status==='open'||z.status==='set'))no();const c=str(b.reply,'The message',5,1500);await t("update requests set status='off',reply=$1,refund=$2,done_at=now() where id=$3",[c,z.paid?'due':'',rid]);return[z,'Daniel cannot do this request',`${what(z)[0].toUpperCase()+what(z).slice(1)} for ${z.name} will not go ahead.${z.paid?' You will get a full refund.':''} Message: ${c}`]}
      if(b.do==='confirm'){if(z.kind!=='live'||!['open','set'].includes(z.status))no();const l=https(b.link);await t("update requests set status='set',link=$1 where id=$2",[l,rid]);return[z,'Your session with Daniel is confirmed',`${z.name}: ${z.topic}, ${new Date(z.starts).toLocaleString('en-GB',{timeZone:'America/Jamaica',weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit',hour12:true})}, Jamaica time. Log in for the link.`]}
      if(b.do==='reply'){if(z.kind==='live'||z.status!=='open')no();const c=str(b.reply,'Your reply',5,3000),l=b.link?https(b.link):'';let m=null;if(z.kind==='task'){const k=TASKS.find(y=>y.id===z.task);if(!Array.isArray(b.marks)||b.marks.length!==k.parts.length||!b.marks.every((y,i)=>Number.isInteger(y)&&y>=0&&y<=k.parts[i].m))throw new Bad('Give a mark for every part.');m=JSON.stringify(b.marks)}
        await t("update requests set status='done',reply=$1,link=$2,marks=$3,done_at=now() where id=$4",[c,l,m,rid]);return[z,z.kind==='task'?'Daniel has marked some work':'Daniel has answered',`Daniel has replied about ${what(z)} for ${z.name}. Log in to read it.`]}
      throw new Bad('Unknown action.')});r.json({ok:true});quiet(sendMail(mail[0].email,mail[1],mail[2]+'\n'+APP_URL))});
  api.post('/tutor/days',async(q,r)=>{tutor(q);const d=String(q.body?.day||'');if(!/^\d{4}-\d\d-\d\d$/.test(d)||isNaN(Date.parse(d)))throw new Bad('Choose a date.');if(q.body.off===true)await db.q('insert into days_off(day) values($1) on conflict do nothing',[d]);else await db.q('delete from days_off where day=$1',[d]);r.json({ok:true})});

  // A child's app sends small batches of results. A batch that is sent twice only counts once.
  api.post('/progress',async(q,r)=>{if(!q.s?.kid_id)throw new Bad('Please log in as a student.',q.s?403:401);const b=q.body||{};if(typeof b.batch!=='string'||!/^[a-z0-9]{8,40}$/.test(b.batch)||!Array.isArray(b.ops)||!b.ops.length||b.ops.length>300||!b.ops.every(PROG.valid))throw new Bad('Those results could not be read.');
    await db.tx(async t=>{const p={...PROG.blank(),...(await t('select progress from kids where id=$1 for update',[q.s.kid_id]))[0].progress};if(p.seen.includes(b.batch))return;b.ops.forEach(o=>PROG.apply(p,o));p.seen=[...p.seen,b.batch].slice(-40);await t('update kids set progress=$1 where id=$2',[JSON.stringify(p),q.s.kid_id])});r.json({ok:true})});
  api.use((q,r)=>r.status(404).json({error:'Not found.'}));
  app.use((e,q,r,n)=>{const s=e.status||500;if(s>=500)console.error(e);if(r.headersSent)return;r.status(s).json({error:e instanceof Bad?e.message:s<500?'That request could not be read.':'Something went wrong. Please try again.'})});
  return {app,db,chores,stop:()=>clearInterval(sweep)};
},{hash});
if(require.main===module)module.exports().then(({app})=>{const p=process.env.PORT||3000;app.listen(p,'0.0.0.0',()=>console.log('Daniel Tutorial PEP is running on port '+p))}).catch(e=>{console.error(e.message);process.exit(1)});
