-- Database setup for Daniel's Math Tutorials. Safe to run more than once.
-- Lesson content is added separately from the private folder, never from here.

-- Closing an account locks it at once. It can be reopened for 14 days, then it is
-- deleted for good by the hourly job at the end of this script.
create table if not exists public.account_deletions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now(),
  delete_after timestamptz not null default now() + interval '14 days'
);
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;
grant select on public.account_deletions to authenticated;
drop policy if exists "People can see their own account is closed" on public.account_deletions;
create policy "People can see their own account is closed"
  on public.account_deletions for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.account_is_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.account_deletions where user_id = (select auth.uid()));
$$;

-- Asking again does not restart the 14 days.
create or replace function public.close_account()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_logged_in';
  end if;
  insert into public.account_deletions (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  return (select delete_after from public.account_deletions where user_id = auth.uid());
end;
$$;

-- Knowing the password is not enough to reopen an account. The person must have
-- logged in with a code or link from their email after the account was closed.
create or replace function public.reopen_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  closing public.account_deletions;
begin
  select * into closing from public.account_deletions where user_id = auth.uid();
  if not found then
    return;
  end if;
  if closing.delete_after <= now() then
    raise exception 'too_late';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as login
    where login ->> 'method' in ('otp', 'magiclink')
      and to_timestamp((login ->> 'timestamp')::double precision) > closing.requested_at
  ) then
    raise exception 'email_check_needed';
  end if;
  delete from public.account_deletions where user_id = auth.uid();
end;
$$;

-- Deleting the login also deletes its students and their progress.
create or replace function public.delete_closed_accounts()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users u using public.account_deletions d
  where d.user_id = u.id and d.delete_after <= now();
$$;
revoke all on function public.account_is_open(), public.close_account(), public.reopen_account(), public.delete_closed_accounts() from public, anon, authenticated;
grant execute on function public.account_is_open(), public.close_account(), public.reopen_account() to authenticated;

-- Lessons: any logged-in person can read. Nobody can change them from the website.
create table if not exists public.lessons (
  grade text not null,
  id text not null,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (grade, id)
);
alter table public.lessons enable row level security;
revoke all on public.lessons from anon, authenticated;
grant select on public.lessons to authenticated;
drop policy if exists "Logged-in people can read lessons" on public.lessons;
create policy "Logged-in people can read lessons"
  on public.lessons for select to authenticated using ((select public.account_is_open()));

-- Students: the account holder, or children on a parent's account.
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  is_owner boolean not null,
  nickname text check (char_length(nickname) <= 30),
  age smallint not null check (age between 4 and 25),
  age_recorded_on date not null default current_date,
  grade text not null check (char_length(grade) <= 30),
  course text check (char_length(course) <= 40),
  goal text check (char_length(goal) <= 40),
  confidence text check (char_length(confidence) <= 40),
  styles text[] not null default '{}' check (cardinality(styles) <= 10),
  weekly_time text check (char_length(weekly_time) <= 40),
  created_at timestamptz not null default now(),
  -- Children under 13 cannot hold their own account.
  constraint owner_is_old_enough check (not is_owner or age >= 13)
);
create index if not exists students_account_id on public.students (account_id);
alter table public.students enable row level security;
revoke all on public.students from anon, authenticated;
-- People can change their details, but adding or deleting a student is off until
-- the site offers it. Otherwise it would be a way around the 30-day grade rule.
grant select, update on public.students to authenticated;
drop policy if exists "People manage their own students" on public.students;
create policy "People manage their own students"
  on public.students for all to authenticated
  using ((select auth.uid()) = account_id and (select public.account_is_open()))
  with check ((select auth.uid()) = account_id and (select public.account_is_open()));

-- A chosen grade stays for 30 days. The column is empty for accounts made before
-- this rule, so they can change once straight away.
alter table public.students add column if not exists grade_chosen_at timestamptz;
alter table public.students alter column grade_chosen_at set default now();
create or replace function public.keep_grade_30_days()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.grade is distinct from old.grade then
    if old.grade_chosen_at > now() - interval '30 days' then
      raise exception 'grade_locked';
    end if;
    new.grade_chosen_at := now();
  else
    new.grade_chosen_at := old.grade_chosen_at;
  end if;
  return new;
end;
$$;
drop trigger if exists keep_grade_30_days on public.students;
create trigger keep_grade_30_days
  before update on public.students
  for each row execute function public.keep_grade_30_days();

-- Progress: one row for each lesson a student has finished, with their best score.
create table if not exists public.progress (
  student_id uuid not null references public.students (id) on delete cascade,
  grade text not null,
  lesson text not null,
  score smallint not null,
  total smallint not null check (total between 1 and 50),
  completed_at timestamptz not null default now(),
  primary key (student_id, grade, lesson),
  foreign key (grade, lesson) references public.lessons (grade, id),
  constraint score_fits check (score between 0 and total)
);
alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select, insert, update, delete on public.progress to authenticated;
drop policy if exists "People manage their own students' progress" on public.progress;
create policy "People manage their own students' progress"
  on public.progress for all to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.account_id = (select auth.uid())))
  with check (exists (select 1 from public.students s where s.id = student_id and s.account_id = (select auth.uid())));

-- Saves a finished lesson. Doing it again keeps the better score and the first
-- date. It runs as the person calling it, so the rule above still applies.
create or replace function public.finish_lesson(p_student uuid, p_grade text, p_lesson text, p_score int, p_total int)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.progress (student_id, grade, lesson, score, total)
  values (p_student, p_grade, p_lesson, p_score, p_total)
  on conflict (student_id, grade, lesson) do update
  set score = least(greatest(public.progress.score, excluded.score), excluded.total), total = excluded.total;
$$;
revoke all on function public.finish_lesson(uuid, text, text, int, int) from public, anon;
grant execute on function public.finish_lesson(uuid, text, text, int, int) to authenticated;

-- Saves the sign-up answers with the new account, then removes the copy that
-- arrived with the sign-up so a child's details are stored in one place only.
create or replace function public.save_first_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  answers jsonb := new.raw_user_meta_data -> 'student';
begin
  if answers is null then
    return new;
  end if;
  insert into public.students
    (account_id, is_owner, nickname, age, grade, course, goal, confidence, styles, weekly_time)
  values (
    new.id,
    (answers ->> 'is_owner')::boolean,
    nullif(answers ->> 'nickname', ''),
    (answers ->> 'age')::smallint,
    answers ->> 'grade',
    nullif(answers ->> 'course', ''),
    nullif(answers ->> 'goal', ''),
    nullif(answers ->> 'confidence', ''),
    array(select jsonb_array_elements_text(coalesce(answers -> 'styles', '[]'::jsonb))),
    nullif(answers ->> 'weekly_time', '')
  );
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'student' where id = new.id;
  return new;
end;
$$;
-- Accounts made before this script was first run: move their answers across too.
insert into public.students
  (account_id, is_owner, nickname, age, grade, course, goal, confidence, styles, weekly_time)
select
  u.id,
  (s ->> 'is_owner')::boolean,
  nullif(s ->> 'nickname', ''),
  (s ->> 'age')::smallint,
  s ->> 'grade',
  nullif(s ->> 'course', ''),
  nullif(s ->> 'goal', ''),
  nullif(s ->> 'confidence', ''),
  array(select jsonb_array_elements_text(coalesce(s -> 'styles', '[]'::jsonb))),
  nullif(s ->> 'weekly_time', '')
from auth.users u
cross join lateral (select u.raw_user_meta_data -> 'student' as s) answers
where s is not null
  and not exists (select 1 from public.students where account_id = u.id);
update auth.users set raw_user_meta_data = raw_user_meta_data - 'student'
where raw_user_meta_data ? 'student';

revoke all on function public.save_first_student() from public, anon, authenticated;
drop trigger if exists save_first_student on auth.users;
create trigger save_first_student
  after insert on auth.users
  for each row execute function public.save_first_student();

-- Every hour, delete closed accounts whose 14 days are over. Running this script
-- again replaces the job instead of adding a second one.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('delete-closed-accounts', '17 * * * *', 'select public.delete_closed_accounts()');
