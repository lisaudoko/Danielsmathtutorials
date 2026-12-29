// Changes that are made by hand until online payment is added. Run these in the Replit shell.
//   node admin.js plan parent@email.com plus 1 2     Plus for 1 month, for 2 children (the oldest accounts get the places)
//   node admin.js pack CHILD_USERNAME 25             25 extra AI questions for one child
//   node admin.js tutor daniel@email.com "Daniel"    make or reset a tutor login. The password is shown once.
const {PLANS,MAXKIDS}=require('./public/plans.js'),crypto=require('node:crypto');
(async()=>{const [cmd,who,x,n,s]=process.argv.slice(2),db=await require('./db.js')(),key=String(who||'').toLowerCase();let r;
if(cmd==='plan'&&PLANS[x]){const seats=x==='free'?0:Math.min(20,Math.max(1,parseInt(s)||1));r=await db.tx(async q=>{const p=(await q("update parents set plan=$1,plan_until=case when $1='free' then null else now()+make_interval(months=>$2) end,seats=$3 where email=$4 returning id,email,plan,plan_until,seats",[x,Math.max(1,parseInt(n)||1),seats,key]))[0];if(!p)return[];await q('update kids set seat=false where parent_id=$1',[p.id]);const k=await q('update kids set seat=true where id in(select id from kids where parent_id=$1 order by created_at limit $2) returning name',[p.id,seats]);await q('update parents set seats_given=$1 where id=$2',[k.length,p.id]);return[{...p,children:k.map(z=>z.name)}]})}
else if(cmd==='pack'&&+x>0)r=await db.q('update kids set ai_extra=ai_extra+$1 where username=$2 returning username,ai_extra',[Math.floor(+x),key]);
else if(cmd==='tutor'&&/@/.test(key)&&x){const p=crypto.randomBytes(9).toString('base64url');r=await db.q('insert into tutors(email,name,pass) values($1,$2,$3) on conflict(email) do update set name=$2,pass=$3 returning email,name',[key,x,await require('./server.js').hash(p)]);r[0].password=p}
else console.log('Use: plan EMAIL free|plus|top MONTHS CHILDREN, pack CHILD_USERNAME NUMBER, or tutor EMAIL NAME');
if(r)console.log(r[0]||'No match was found.');await db.close();process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
