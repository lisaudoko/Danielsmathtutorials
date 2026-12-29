// Shared by the browser and the server. Every change to a child's record is one of these small operations.
(function(root){
const PAPER=/^(ma|la|ab|nu|li|mf|lf)$/,KEY=/^[a-z0-9]{1,8}(\.[a-z0-9]{1,8})?$/,DAY=/^20\d\d-\d\d-\d\d$/,int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const blank=()=>({sk:{},days:{},dr:{},mk:[],ls:{},fix:{},plan:null,qz:{},nt:{},of:[],tw:{},seen:[]});
// Returns true if the operation is well formed. The server rejects anything else.
function valid(o){
  if(!o||typeof o!=='object'||!DAY.test(o.d||''))return false;
  if(o.t==='a')return KEY.test(o.k||'')&&(o.r===0||o.r===1);
  if(o.t==='l'||o.t==='s')return KEY.test(o.id||'');
  if(o.t==='p')return Array.isArray(o.ids)&&o.ids.length<=6&&o.ids.every(z=>typeof z==='string'&&KEY.test(z));
  if(o.t==='m')return PAPER.test(o.p||'')&&int(o.q,1,100)&&int(o.r,0,o.q)&&int(o.s,0,20000)&&(o.n===undefined||int(o.n,1,20))&&o.by&&typeof o.by==='object'&&Object.keys(o.by).length<=20&&Object.entries(o.by).every(([k,v])=>KEY.test(k)&&Array.isArray(v)&&v.length===2&&int(v[1],1,100)&&int(v[0],0,v[1]));
  if(o.t==='z')return KEY.test(o.id||'')&&int(o.r,0,10);
  if(o.t==='n')return KEY.test(o.id||'')&&typeof o.x==='string'&&o.x.length<=800;
  if(o.t==='o')return PAPER.test(o.p||'')&&int(o.y,2015,2040)&&int(o.i,0,40)&&int(o.q,1,200)&&int(o.r,0,o.q);
  if(o.t==='w')return KEY.test(o.id||'')&&Array.isArray(o.a)&&o.a.length<=8&&o.a.every(z=>typeof z==='string'&&z.length<=3000);
  if(o.t==='k')return KEY.test(o.id||'')&&Array.isArray(o.m)&&o.m.length<=8&&o.m.every(z=>int(z,0,20));
  return false;
}
function apply(p,o){
  if(o.t==='a'){const s=p.sk[o.k]||[0,0,'',''];p.sk[o.k]=[s[0]+o.r,s[1]+1,(s[2]+o.r).slice(-8),o.d];p.days[o.d]=(p.days[o.d]||0)+1;p.dr=p.dr||{};p.dr[o.d]=(p.dr[o.d]||0)+o.r;
    if(!o.r)p.fix[o.k]=2;else if(p.fix[o.k]&&--p.fix[o.k]<=0)delete p.fix[o.k];
    const ds=Object.keys(p.days).sort();while(ds.length>400){delete p.dr[ds[0]];delete p.days[ds.shift()]}}
  if(o.t==='l')p.ls[o.id]=o.d;
  if(o.t==='p')p.plan={d:o.d,ids:o.ids.slice(),done:[]};
  if(o.t==='s'&&p.plan&&p.plan.d===o.d&&p.plan.ids.includes(o.id)&&!p.plan.done.includes(o.id))p.plan.done.push(o.id);
  if(o.t==='m'){p.mk.push({p:o.p,d:o.d,r:o.r,q:o.q,s:o.s,by:o.by,...(o.n?{n:o.n}:{})});p.mk=p.mk.slice(-60);}
  if(o.t==='z'){p.qz=p.qz||{};p.qz[o.id]=Math.max(p.qz[o.id]||0,o.r);}
  if(o.t==='n'){p.nt=p.nt||{};if(o.x.trim())p.nt[o.id]=o.x;else delete p.nt[o.id];}
  if(o.t==='o'){p.of=(p.of||[]).filter(z=>!(z.p===o.p&&z.y===o.y&&z.i===o.i)).concat({p:o.p,y:o.y,i:o.i,r:o.r,q:o.q,d:o.d}).slice(-60);}
  if(o.t==='w'){p.tw=p.tw||{};p.tw[o.id]={...p.tw[o.id],a:o.a.slice(),d:o.d};}
  if(o.t==='k'){p.tw=p.tw||{};p.tw[o.id]={...p.tw[o.id],m:o.m.slice(),d:o.d};}
  return p;
}
const api={blank,valid,apply};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PROG=api;
})(typeof window!=='undefined'?window:globalThis);
