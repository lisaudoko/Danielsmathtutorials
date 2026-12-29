// PostgreSQL when DATABASE_URL is set (Replit does this for you). Otherwise a small local database in ./data for testing.
const SCHEMA=[`create table if not exists parents(id uuid primary key default gen_random_uuid(),email text unique not null,name text not null,pass text not null,consent_at timestamptz not null default now(),created_at timestamptz not null default now())`,
`create table if not exists kids(id uuid primary key default gen_random_uuid(),parent_id uuid not null references parents(id) on delete cascade,name text not null,username text unique not null,pass text not null,grade int not null check(grade in(5,6)),weekly int not null default 150,goal int not null default 380,g4 numeric,g5 numeric,progress jsonb not null,created_at timestamptz not null default now())`,
`create index if not exists kids_parent on kids(parent_id)`,
`create table if not exists sessions(token text primary key,parent_id uuid references parents(id) on delete cascade,kid_id uuid references kids(id) on delete cascade,expires timestamptz not null,check((parent_id is null)<>(kid_id is null)))`,
`create table if not exists resets(token text primary key,parent_id uuid not null references parents(id) on delete cascade,expires timestamptz not null)`,
`alter table parents add column if not exists plan text not null default 'free',add column if not exists plan_until timestamptz,add column if not exists ai_month text not null default '',add column if not exists ai_used int not null default 0,add column if not exists ai_extra int not null default 0,add column if not exists weekly_email boolean not null default false,add column if not exists remind_email boolean not null default false,add column if not exists last_weekly text not null default '',add column if not exists last_remind text not null default ''`,
`alter table kids add column if not exists ai boolean not null default false,add column if not exists reward text not null default ''`,
`create table if not exists ai_chats(id bigint generated always as identity primary key,kid_id uuid not null references kids(id) on delete cascade,thread text not null,ask text not null,answer text not null,created_at timestamptz not null default now())`,
`create index if not exists ai_chats_kid on ai_chats(kid_id,created_at)`,
`alter table kids drop constraint if exists kids_grade_check`,
`alter table kids add column if not exists seat boolean not null default false,add column if not exists ai_month text not null default '',add column if not exists ai_used int not null default 0,add column if not exists ai_extra int not null default 0`,
`alter table parents add column if not exists seats int not null default 0,add column if not exists seats_given int not null default 0`,
`create table if not exists tutors(id uuid primary key default gen_random_uuid(),email text unique not null,name text not null,pass text not null)`,
`alter table sessions add column if not exists tutor_id uuid references tutors(id) on delete cascade`,
`alter table sessions drop constraint if exists sessions_check`,
`create table if not exists requests(id bigint generated always as identity primary key,kid_id uuid not null references kids(id) on delete cascade,kind text not null check(kind in('ask','task','live')),topic text not null,note text not null default '',weak text not null default '',task text,answers jsonb,starts timestamptz,period text not null,units int not null,fee int not null,paid boolean not null default false,refund text not null default '',status text not null,reply text not null default '',marks jsonb,link text not null default '',created_at timestamptz not null default now(),open_at timestamptz,done_at timestamptz)`,
`create index if not exists requests_kid on requests(kid_id)`,
`create table if not exists days_off(day text primary key)`];
// Its own schema, because the database is shared with Daniel's website and Ackee Prep.
const NS='pep';
SCHEMA.push('create table if not exists hits(k text not null,at timestamptz not null default now())','create index if not exists hits_k on hits(k,at)');
// Set up the tables only when the list above has changed, so a restart does not lock them.
const setup=async q=>{
  if(!(await q('select 1 from pg_namespace where nspname=$1',[NS])).length)await q('create schema '+NS);
  await q('create table if not exists meta(version text primary key)');
  const version=require('node:crypto').createHash('sha256').update(SCHEMA.join(';')).digest('hex');
  if((await q('select 1 from meta where version=$1',[version])).length)return;
  for(const x of SCHEMA)await q(x);
  for(const t of await q('select tablename from pg_tables where schemaname=$1',[NS]))await q(`alter table ${NS}."${t.tablename}" enable row level security`);
  await q('insert into meta values($1) on conflict do nothing',[version]);
};

module.exports=async(dir=process.env.DATA_DIR||'./data',{url=process.env.DATABASE_URL,max=10,prod=process.env.NODE_ENV==='production'}={})=>{
  let q,tx,close;
  if(url){if(new URL(url).port==='6543')throw Error('Use the Session pooler string (port 5432), not port 6543.');
    const {Pool}=require('pg');const pool=new Pool({connectionString:url,max,verify:(c,done)=>c.query('set search_path to '+NS).then(()=>done(),done)});pool.on('error',e=>console.error('database:',e.message));
    q=async(s,a=[])=>(await pool.query(s,a)).rows;close=()=>pool.end();
    tx=async f=>{const c=await pool.connect();try{await c.query('begin');const r=await f(async(s,a=[])=>(await c.query(s,a)).rows);await c.query('commit');return r}catch(e){await c.query('rollback').catch(()=>{});throw e}finally{c.release()}};
  }else{if(prod)throw Error('DATABASE_URL is not set. Add a PostgreSQL database first.');
    const {PGlite}=require('@electric-sql/pglite');const d=dir==='memory'?new PGlite():new PGlite(dir);await d.waitReady;await d.exec('set search_path to '+NS);q=async(s,a=[])=>(await d.query(s,a)).rows;tx=f=>d.transaction(t=>f(async(s,a=[])=>(await t.query(s,a)).rows));close=()=>d.close()}
  await setup(q);
  return {q,tx,close};
};
