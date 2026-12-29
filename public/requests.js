// Requests to Daniel. Only a parent can make one. Shared by the browser and the server, so both use the same limits, prices and hours.
(function(root){
const NOTICE=48,REFUND=24,HOLD=24,AHEAD=28,MINUTES=30; // hours, hours, hours, days, minutes
const HELP=600; // Jamaican dollars for each extra help request. Live session prices are in plans.js.
const UNITS={ask:1,task:2}; // a written task takes Daniel longer, so it counts as two help requests
// Daniel's hours in Jamaica time. The last session starts half an hour before he stops.
const HOURS=wd=>wd===0?null:wd===6?[9,15]:[15,21]; // no Sundays
const jam=t=>new Date(+new Date(t)-5*36e5).toISOString().slice(0,10); // the date in Jamaica
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const period=(per,now)=>{const d=jam(now);if(per==='month')return d.slice(0,7);const w=(new Date(d+'T12:00:00Z').getUTCDay()+6)%7;return'w'+plus(d,-w)}; // weeks begin on Monday
// used = units already taken in this period
const quote=(plan,kind,used)=>{if(kind==='live')return{units:0,fee:plan.live};const left=Math.max(0,plan.help-used),n=UNITS[kind],take=Math.min(left,n);return{units:take,fee:(n-take)*HELP}};
const slots=(now,taken,off)=>{const min=+new Date(now)+NOTICE*36e5,busy=new Set(taken.map(t=>+new Date(t))),no=new Set(off),out=[],d0=jam(now);for(let i=1;i<=AHEAD;i++){const d=plus(d0,i);if(no.has(d))continue;const h=HOURS(new Date(d+'T12:00:00Z').getUTCDay());if(!h)continue;const [a,b]=h;for(let m=a*60;m+MINUTES<=b*60;m+=MINUTES){const t=Date.parse(`${d}T${String(m/60|0).padStart(2,'0')}:${String(m%60).padStart(2,'0')}:00-05:00`);if(t>=min&&!busy.has(t))out.push(new Date(t).toISOString())}}return out};
// A live time that is not paid for is held for a day, then it opens again.
const lapsed=(r,now)=>r.status==='pay'&&r.kind==='live'&&(+new Date(now)-+new Date(r.created_at)>HOLD*36e5||+new Date(r.starts)<+new Date(now));
const refundable=(r,now)=>r.paid&&r.fee>0&&(r.status==='open'||+new Date(r.starts)-+new Date(now)>=REFUND*36e5);
const x={REQ:{NOTICE,REFUND,HOLD,AHEAD,MINUTES,HELP,UNITS,HOURS,jam,plus,period,quote,slots,lapsed,refundable}};if(typeof module!=='undefined'&&module.exports)module.exports=x;else Object.assign(root,x);
})(typeof window!=='undefined'?window:globalThis);
