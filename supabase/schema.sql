-- Database setup for Daniel's Math Tutorials. Safe to run more than once.
-- Lesson content is added separately from the private folder, never from here.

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
  on public.lessons for select to authenticated using (true);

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
grant select, insert, update, delete on public.students to authenticated;
drop policy if exists "People manage their own students" on public.students;
create policy "People manage their own students"
  on public.students for all to authenticated
  using ((select auth.uid()) = account_id)
  with check ((select auth.uid()) = account_id);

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
