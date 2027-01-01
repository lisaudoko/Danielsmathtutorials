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
-- People can read progress. Only finish_quiz below writes it, so scores are real.
grant select on public.progress to authenticated;
drop policy if exists "People manage their own students' progress" on public.progress;
drop policy if exists "People see their own students' progress" on public.progress;
create policy "People see their own students' progress"
  on public.progress for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.account_id = (select auth.uid())));

-- Paid plans: one row for each account on Pro or Premium. No row means Free. An
-- empty end date means the plan does not end. The website can only read it.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null check (plan in ('pro', 'premium')),
  ends_at timestamptz,
  updated_at timestamptz not null default now()
);
-- Filled in only for plans paid through Stripe. Plans given by hand leave them empty.
alter table public.subscriptions add column if not exists stripe_subscription text;
alter table public.subscriptions add column if not exists paid_until timestamptz;
alter table public.subscriptions add column if not exists cancels boolean not null default false;
alter table public.subscriptions add column if not exists past_due boolean not null default false;
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;

-- Which Stripe customer each account is. Card details are never stored here.
create table if not exists public.stripe_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  customer text not null unique,
  -- When Stripe was last asked, so an older answer never replaces a newer one.
  asked_at timestamptz not null default '-infinity'
);
alter table public.stripe_customers enable row level security;
revoke all on public.stripe_customers from anon, authenticated;

create or replace function public.my_plan()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select plan from public.subscriptions where user_id = (select auth.uid()) and (ends_at is null or ends_at > now())),
    'free'
  );
$$;

-- Unit worksheets. Pro and Premium read all of them. Free accounts read only Unit 1
-- of the courses in the grade their learner registered for.
create table if not exists public.worksheets (
  course text not null,
  unit text not null,
  grade text not null,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (course, unit)
);
alter table public.worksheets enable row level security;
revoke all on public.worksheets from anon, authenticated;
grant select on public.worksheets to authenticated;
drop policy if exists "People read the worksheets their plan includes" on public.worksheets;
create policy "People read the worksheets their plan includes"
  on public.worksheets for select to authenticated
  using (
    (select public.account_is_open())
    and (
      (select public.my_plan()) <> 'free'
      or (
        unit = '1'
        and grade = (select s.grade from public.students s where s.account_id = (select auth.uid()) order by s.created_at limit 1)
      )
    )
  );

-- What My account and Plans show about the plan.
create or replace function public.my_billing()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'plan', public.my_plan(),
    'stripe', coalesce(s.stripe_subscription is not null, false),
    'until', s.paid_until,
    'cancels', coalesce(s.cancels, false),
    'past_due', coalesce(s.past_due, false)
  )
  from (select 1) one
  left join public.subscriptions s on s.user_id = (select auth.uid()) and (s.ends_at is null or s.ends_at > now());
$$;

-- The next three are for the payment service in supabase/functions/stripe only.
create or replace function public.stripe_person(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'customer', (select customer from public.stripe_customers where user_id = p_user),
    'closed', exists (select 1 from public.account_deletions where user_id = p_user)
  );
$$;

create or replace function public.save_stripe_customer(p_user uuid, p_customer text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.stripe_customers (user_id, customer) values (p_user, p_customer)
  on conflict (user_id) do update set customer = excluded.customer, asked_at = '-infinity'
  where public.stripe_customers.customer <> excluded.customer;
$$;

-- Saves what Stripe says now. No plan removes a plan that came from Stripe, but
-- leaves one the owner gave by hand.
create or replace function public.save_stripe_plan(
  p_customer text, p_asked timestamptz, p_plan text, p_subscription text default null, p_paid_until timestamptz default null,
  p_ends_at timestamptz default null, p_cancels boolean default false, p_past_due boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner public.stripe_customers;
begin
  select * into owner from public.stripe_customers where customer = p_customer for update;
  -- Not found: the account was deleted, or the customer is not from this website.
  if not found or owner.asked_at > p_asked then
    return;
  end if;
  update public.stripe_customers set asked_at = p_asked where user_id = owner.user_id;
  if p_plan is null then
    delete from public.subscriptions where user_id = owner.user_id and stripe_subscription is not null;
    return;
  end if;
  insert into public.subscriptions (user_id, plan, ends_at, stripe_subscription, paid_until, cancels, past_due)
  values (owner.user_id, p_plan, p_ends_at, p_subscription, p_paid_until, p_cancels, p_past_due)
  on conflict (user_id) do update set
    plan = excluded.plan, ends_at = excluded.ends_at, stripe_subscription = excluded.stripe_subscription,
    paid_until = excluded.paid_until, cancels = excluded.cancels, past_due = excluded.past_due, updated_at = now();
end;
$$;
revoke all on function public.my_billing(), public.stripe_person(uuid), public.save_stripe_customer(uuid, text),
  public.save_stripe_plan(text, timestamptz, text, text, timestamptz, timestamptz, boolean, boolean) from public, anon, authenticated;
grant execute on function public.my_billing() to authenticated;
grant execute on function public.stripe_person(uuid), public.save_stripe_customer(uuid, text),
  public.save_stripe_plan(text, timestamptz, text, text, timestamptz, timestamptz, boolean, boolean) to service_role;

-- For the owner, in the SQL editor only. The website cannot run it. For example:
-- select public.set_plan('person@example.com', 'pro');
create or replace function public.set_plan(p_email text, p_plan text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  member uuid;
begin
  if p_plan is null or p_plan not in ('free', 'pro', 'premium') then
    raise exception 'The plan must be free, pro or premium.';
  end if;
  select id into member from auth.users where lower(email) = lower(trim(p_email));
  if member is null then
    raise exception 'No account uses the email %. Check the spelling, or sign up with it first.', p_email;
  end if;
  if exists (select 1 from public.subscriptions where user_id = member and stripe_subscription is not null and ends_at > now()) then
    raise exception '% pays through Stripe. Change or cancel the plan in Stripe, and this updates by itself.', p_email;
  end if;
  if p_plan = 'free' then
    delete from public.subscriptions where user_id = member;
  else
    insert into public.subscriptions (user_id, plan) values (member, p_plan)
    on conflict (user_id) do update set
      plan = excluded.plan, ends_at = null, stripe_subscription = null, paid_until = null, cancels = false, past_due = false, updated_at = now();
  end if;
  return trim(p_email) || ' is now on ' || p_plan;
end;
$$;
revoke all on function public.my_plan(), public.set_plan(text, text) from public, anon, authenticated;
grant execute on function public.my_plan() to authenticated;

-- Lesson videos are on Bunny Stream. The website cannot read this table. The
-- functions below say whether a lesson has a video, and give people on a paid
-- plan a link that expires.
create table if not exists public.videos (
  grade text not null,
  lesson text not null,
  library bigint not null,
  video uuid not null,
  primary key (grade, lesson),
  foreign key (grade, lesson) references public.lessons (grade, id)
);
alter table public.videos enable row level security;
revoke all on public.videos from anon, authenticated;

create or replace function public.has_video(p_grade text, p_lesson text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.videos where grade = p_grade and lesson = p_lesson);
$$;

-- Pro opens a course's videos in order: each one once every earlier lesson in that
-- course is finished. Premium opens them in any order. This gives the first lesson
-- still to finish, or nothing when the video is open. Lesson ids sort in course
-- order: 1-1 up to 9-6, then the extension, e-1.
create or replace function public.video_lock(p_grade text, p_lesson text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  learner uuid;
begin
  if public.my_plan() <> 'pro' then
    return null;
  end if;
  learner := public.my_learner();
  return (
    select l.id from public.lessons l
    where l.grade = p_grade and l.id collate "C" < p_lesson collate "C"
      and not exists (select 1 from public.progress p where p.student_id = learner and p.grade = l.grade and p.lesson = l.id)
    order by l.id collate "C"
    limit 1
  );
end;
$$;

-- Bunny checks the token: the key, the video and the end time, hashed together.
-- The link opens the player for 4 hours, long enough to pause and come back.
create or replace function public.watch_video(p_grade text, p_lesson text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted public.videos;
  key text;
  ends bigint := floor(extract(epoch from now()))::bigint + 4 * 3600;
begin
  if not public.account_is_open() then
    raise exception 'account_closed';
  end if;
  if public.my_plan() = 'free' then
    raise exception 'needs_plan';
  end if;
  if public.video_lock(p_grade, p_lesson) is not null then
    raise exception 'finish_earlier_lessons';
  end if;
  select * into wanted from public.videos where grade = p_grade and lesson = p_lesson;
  if not found then
    raise exception 'no_video';
  end if;
  select decrypted_secret into key from vault.decrypted_secrets where name = 'bunny_token_key';
  if key is null then
    raise exception 'video_key_missing';
  end if;
  return format(
    'https://player.mediadelivery.net/embed/%s/%s?token=%s&expires=%s&autoplay=true',
    wanted.library, wanted.video, encode(sha256(convert_to(key || wanted.video || ends, 'UTF8')), 'hex'), ends
  );
end;
$$;

-- For the owner, in the SQL editor only. Keeps Bunny's token authentication key
-- encrypted in Supabase. Running it again replaces the key.
create or replace function public.set_video_key(p_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved uuid;
begin
  if coalesce(trim(p_key), '') = '' then
    raise exception 'The key is empty.';
  end if;
  select id into saved from vault.secrets where name = 'bunny_token_key';
  if saved is null then
    perform vault.create_secret(trim(p_key), 'bunny_token_key');
  else
    perform vault.update_secret(saved, trim(p_key));
  end if;
  return 'The video key is saved';
end;
$$;
revoke all on function public.has_video(text, text), public.watch_video(text, text), public.video_lock(text, text), public.set_video_key(text) from public, anon, authenticated;
grant execute on function public.has_video(text, text), public.watch_video(text, text), public.video_lock(text, text) to authenticated;

-- Shards limit quizzes on the Free plan only. A student holds up to 10, loses 1 for
-- each question missed, and gets 3 back every hour. A unit with every quiz perfect
-- earns 1, once. Only the functions below can read or change these three tables.
create table if not exists public.shards (
  student_id uuid primary key references public.students (id) on delete cascade,
  amount smallint not null default 10 check (amount between 0 and 10),
  -- The hourly refill is counted from here.
  counted_from timestamptz not null default now()
);
create table if not exists public.quiz_answers (
  student_id uuid not null references public.students (id) on delete cascade,
  grade text not null,
  lesson text not null,
  question smallint not null,
  first_right boolean not null,
  done boolean not null,
  primary key (student_id, grade, lesson, question),
  foreign key (grade, lesson) references public.lessons (grade, id)
);
create table if not exists public.perfect_units (
  student_id uuid not null references public.students (id) on delete cascade,
  grade text not null,
  unit text not null,
  earned_at timestamptz not null default now(),
  primary key (student_id, grade, unit)
);
alter table public.shards enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.perfect_units enable row level security;
revoke all on public.shards, public.quiz_answers, public.perfect_units from anon, authenticated;

create or replace function public.my_learner()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  learner uuid;
begin
  select id into learner from public.students
  where account_id = auth.uid() and public.account_is_open()
  order by created_at limit 1;
  if learner is null then
    raise exception 'no_learner';
  end if;
  return learner;
end;
$$;

-- Adds the shards due since the last count. Also locks the row, so two answers
-- sent at once are handled one after the other.
create or replace function public.count_shards(p_student uuid)
returns public.shards
language plpgsql
security definer
set search_path = ''
as $$
declare
  mine public.shards;
  hours int;
begin
  insert into public.shards (student_id) values (p_student) on conflict (student_id) do nothing;
  select * into mine from public.shards where student_id = p_student for update;
  hours := floor(extract(epoch from now() - mine.counted_from) / 3600);
  if hours > 0 then
    update public.shards
    set amount = least(10, mine.amount + 3 * hours), counted_from = mine.counted_from + make_interval(hours => hours)
    where student_id = p_student
    returning * into mine;
  end if;
  return mine;
end;
$$;

-- What the website shows: the amount, the seconds until more arrive, and whether
-- the person's plan has no limit.
create or replace function public.shard_report(mine public.shards)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'amount', mine.amount,
    'next_in', case when mine.amount < 10 then ceil(extract(epoch from mine.counted_from + interval '1 hour' - now())) end,
    'unlimited', public.my_plan() <> 'free'
  );
$$;

create or replace function public.my_shards()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.shard_report(public.count_shards(public.my_learner()));
$$;

-- Marks one quiz answer. The first miss on a question costs a shard and allows a
-- second try, which costs nothing. After that the question is done, and answering
-- it again starts it over. With no shards left, no new question can be answered.
-- Paid plans never use shards.
create or replace function public.answer_question(p_grade text, p_lesson text, p_question int, p_choice int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  learner uuid := public.my_learner();
  mine public.shards := public.count_shards(learner);
  paid boolean := public.my_plan() <> 'free';
  correct int;
  second_try boolean;
  is_right boolean;
begin
  select (content -> 'checks' -> p_question ->> 'answer')::int into correct
  from public.lessons where grade = p_grade and id = p_lesson;
  if correct is null or p_question < 0 or p_choice is null then
    raise exception 'no_such_question';
  end if;
  second_try := exists (
    select 1 from public.quiz_answers a
    where a.student_id = learner and a.grade = p_grade and a.lesson = p_lesson and a.question = p_question and not a.done
  );
  if mine.amount = 0 and not second_try and not paid then
    return jsonb_build_object('out', true, 'shards', public.shard_report(mine));
  end if;
  is_right := p_choice = correct;
  if not is_right and not second_try and not paid then
    update public.shards
    -- The hour starts when a full set is first broken into.
    set amount = mine.amount - 1, counted_from = case when mine.amount = 10 then now() else mine.counted_from end
    where student_id = learner
    returning * into mine;
  end if;
  insert into public.quiz_answers as a (student_id, grade, lesson, question, first_right, done)
  values (learner, p_grade, p_lesson, p_question, is_right and not second_try, is_right or second_try)
  on conflict (student_id, grade, lesson, question) do update
  set first_right = excluded.first_right, done = excluded.done;
  return jsonb_build_object(
    'out', false, 'right', is_right, 'done', is_right or second_try,
    'first_try', is_right and not second_try, 'shards', public.shard_report(mine)
  );
end;
$$;

-- Saves a finished quiz, scored from the answers above. Doing it again keeps the
-- better score and the first date. The unit is the part of the lesson's id before
-- the dash, so 4-2 is in unit 4 and e-1 is in the extension.
drop function if exists public.finish_lesson(uuid, text, text, int, int);
create or replace function public.finish_quiz(p_grade text, p_lesson text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  learner uuid := public.my_learner();
  mine public.shards := public.count_shards(learner);
  this_unit text := split_part(p_lesson, '-', 1);
  questions int;
  answered int;
  points int;
  earned boolean := false;
  tokens int;
begin
  select jsonb_array_length(content -> 'checks') into questions
  from public.lessons where grade = p_grade and id = p_lesson;
  select count(*) filter (where a.done), count(*) filter (where a.first_right) into answered, points
  from public.quiz_answers a
  where a.student_id = learner and a.grade = p_grade and a.lesson = p_lesson and a.question < questions;
  if questions is null or answered < questions then
    raise exception 'not_finished';
  end if;

  insert into public.progress (student_id, grade, lesson, score, total)
  values (learner, p_grade, p_lesson, points, questions)
  on conflict (student_id, grade, lesson) do update
  set score = least(greatest(public.progress.score, excluded.score), excluded.total), total = excluded.total;

  if not exists (
    select 1 from public.lessons l
    left join public.progress p on p.student_id = learner and p.grade = l.grade and p.lesson = l.id
    where l.grade = p_grade and split_part(l.id, '-', 1) = this_unit and (p.score is null or p.score < p.total)
  ) then
    insert into public.perfect_units (student_id, grade, unit) values (learner, p_grade, this_unit)
    on conflict (student_id, grade, unit) do nothing;
    earned := found;
  end if;
  if earned then
    update public.shards set amount = least(10, mine.amount + 1) where student_id = learner returning * into mine;
  end if;
  tokens := public.award_tokens(auth.uid(), learner, p_grade, this_unit);
  return jsonb_build_object('score', points, 'total', questions, 'perfect_unit', earned, 'tokens', tokens, 'shards', public.shard_report(mine));
end;
$$;
revoke all on function public.my_learner(), public.count_shards(uuid), public.shard_report(public.shards), public.my_shards(),
  public.answer_question(text, text, int, int), public.finish_quiz(text, text) from public, anon, authenticated;
grant execute on function public.my_shards(), public.answer_question(text, text, int, int), public.finish_quiz(text, text) to authenticated;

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

-- The lesson assistant, for Pro and Premium. Questions are paid for with tokens, and a
-- longer answer uses more. One token is about a tenth of a cent of the owner's
-- cost. Premium gets 2,000 each month and Pro 1,000. With Premium, finishing every
-- lesson of a unit in the registered grade earns 50 more, once. Earned tokens do
-- not run out. Only
-- counts are kept, never the questions or the answers.
drop function if exists public.assistant_give_back(uuid);
drop function if exists public.assistant_day() cascade;
drop table if exists public.assistant_usage;
create table if not exists public.assistant_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The month the allowance below was last used in.
  month date not null,
  used int not null default 0 check (used >= 0),
  earned int not null default 0 check (earned >= 0)
);
create table if not exists public.token_units (
  user_id uuid not null references auth.users (id) on delete cascade,
  grade text not null,
  unit text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, grade, unit)
);
alter table public.assistant_tokens enable row level security;
alter table public.token_units enable row level security;
revoke all on public.assistant_tokens, public.token_units from anon, authenticated;

-- The first day of this month, in US Eastern time, which the owner chose.
create or replace function public.assistant_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'America/New_York')::date;
$$;

-- The tokens a month that come with this person's plan now.
create or replace function public.assistant_allowance(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case plan when 'premium' then 2000 when 'pro' then 1000 else 0 end
      from public.subscriptions where user_id = p_user and (ends_at is null or ends_at > now())),
    0
  );
$$;

-- This person's row, started if needed, with the allowance renewed in a new
-- month. It stays locked, so two questions at once are handled in turn.
create or replace function public.assistant_row(p_user uuid)
returns public.assistant_tokens
language plpgsql
security definer
set search_path = ''
as $$
declare
  mine public.assistant_tokens;
begin
  insert into public.assistant_tokens (user_id, month) values (p_user, public.assistant_month()) on conflict (user_id) do nothing;
  select * into mine from public.assistant_tokens where user_id = p_user for update;
  if mine.month <> public.assistant_month() then
    update public.assistant_tokens set month = public.assistant_month(), used = 0 where user_id = p_user returning * into mine;
  end if;
  return mine;
end;
$$;

-- Pays out for a finished unit and returns the tokens earned, usually 0. A lesson
-- course belongs to a grade, as in site/src/data/courses.ts.
create or replace function public.award_tokens(p_user uuid, p_student uuid, p_grade text, p_unit text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  belongs text := case when p_grade like 'calculus-%' then 'college' else p_grade end;
begin
  if not exists (select 1 from public.subscriptions where user_id = p_user and plan = 'premium' and (ends_at is null or ends_at > now()))
    or not exists (select 1 from public.students where id = p_student and grade = belongs)
    or exists (
      select 1 from public.lessons l
      left join public.progress p on p.student_id = p_student and p.grade = l.grade and p.lesson = l.id
      where l.grade = p_grade and split_part(l.id, '-', 1) = p_unit and p.lesson is null
    )
  then
    return 0;
  end if;
  insert into public.token_units (user_id, grade, unit) values (p_user, p_grade, p_unit) on conflict do nothing;
  if not found then
    return 0;
  end if;
  perform public.assistant_row(p_user);
  update public.assistant_tokens set earned = earned + 50 where user_id = p_user;
  return 50;
end;
$$;

-- Before Claude is called: checks the plan and sets aside up to 40 tokens,
-- because the real cost is only known afterward. Returns the lesson too.
create or replace function public.assistant_take(p_user uuid, p_grade text, p_lesson text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted jsonb;
  mine public.assistant_tokens;
  allowance int := public.assistant_allowance(p_user);
  hold int;
  from_month int;
begin
  if exists (select 1 from public.account_deletions where user_id = p_user) then
    raise exception 'account_closed';
  end if;
  if allowance = 0 then
    raise exception 'needs_plan';
  end if;
  select content into wanted from public.lessons where grade = p_grade and id = p_lesson;
  if not found then
    raise exception 'no_lesson';
  end if;
  mine := public.assistant_row(p_user);
  hold := least(40, greatest(0, allowance - mine.used) + mine.earned);
  if hold = 0 then
    raise exception 'out_of_tokens';
  end if;
  -- This month's allowance is used first, so earned tokens are kept longest.
  from_month := least(hold, greatest(0, allowance - mine.used));
  update public.assistant_tokens set used = used + from_month, earned = earned - (hold - from_month) where user_id = p_user;
  return jsonb_build_object('lesson', wanted, 'month', mine.month, 'from_month', from_month, 'from_earned', hold - from_month);
end;
$$;

-- After the answer: returns what was set aside, charges the real cost and returns
-- the tokens left. A cost of 0 is for a question that could not be answered.
create or replace function public.assistant_settle(p_user uuid, p_month date, p_from_month int, p_from_earned int, p_cost int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  mine public.assistant_tokens := public.assistant_row(p_user);
  allowance int := public.assistant_allowance(p_user);
  spent int;
  extra int;
  from_month int;
begin
  spent := greatest(0, mine.used - case when mine.month = p_month then p_from_month else 0 end);
  extra := mine.earned + p_from_earned;
  from_month := least(p_cost, greatest(0, allowance - spent));
  spent := spent + from_month;
  extra := greatest(0, extra - (p_cost - from_month));
  update public.assistant_tokens set used = spent, earned = extra where user_id = p_user;
  return greatest(0, allowance - spent) + extra;
end;
$$;

-- How many tokens the person using the site has.
create or replace function public.assistant_left()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, public.assistant_allowance((select auth.uid()))
      - coalesce((select case when month = public.assistant_month() then used else 0 end
          from public.assistant_tokens where user_id = (select auth.uid())), 0))
    + coalesce((select earned from public.assistant_tokens where user_id = (select auth.uid())), 0);
$$;
revoke all on function public.assistant_month(), public.assistant_allowance(uuid), public.assistant_row(uuid), public.award_tokens(uuid, uuid, text, text),
  public.assistant_take(uuid, text, text), public.assistant_settle(uuid, date, int, int, int), public.assistant_left() from public, anon, authenticated;
grant execute on function public.assistant_take(uuid, text, text), public.assistant_settle(uuid, date, int, int, int) to service_role;
grant execute on function public.assistant_left() to authenticated;

-- Tutoring bookings. The family pays through Stripe, then the owner is emailed.
-- Each account can book once every 15 minutes. Only times and Stripe's payment
-- form number are kept. What they typed is emailed, not stored here.
drop function if exists public.tutoring_take(uuid);
drop function if exists public.tutoring_give_back(uuid);
create table if not exists public.tutoring_sent (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sent_at timestamptz not null
);
create table if not exists public.tutoring_paid (
  session text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.tutoring_sent enable row level security;
alter table public.tutoring_paid enable row level security;
revoke all on public.tutoring_sent, public.tutoring_paid from anon, authenticated;

-- What the payment service needs before someone books: their plan, which sets the
-- price, and the seconds they still have to wait.
create or replace function public.tutoring_check(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'closed', exists (select 1 from public.account_deletions where user_id = p_user),
    'plan', coalesce((select plan from public.subscriptions where user_id = p_user and (ends_at is null or ends_at > now())), 'free'),
    'wait', coalesce((select greatest(0, ceil(extract(epoch from sent_at + interval '15 minutes' - now())))::int from public.tutoring_sent where user_id = p_user), 0)
  );
$$;

-- Makes sure each payment is emailed once, although Stripe and the website both
-- report it. Returns 'send', 'sent' or 'busy'.
create or replace function public.tutoring_claim(p_session text, p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tutoring_paid as p (session, user_id) values (p_session, p_user)
  on conflict (session) do update set claimed_at = now()
    where p.sent_at is null and p.claimed_at < now() - interval '2 minutes';
  if found then
    return 'send';
  end if;
  return (select case when sent_at is null then 'busy' else 'sent' end from public.tutoring_paid where session = p_session);
end;
$$;

-- Records that the email went, or lets go so it can be tried again.
create or replace function public.tutoring_finish(p_session text, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person uuid;
begin
  if not p_ok then
    delete from public.tutoring_paid where session = p_session and sent_at is null;
    return;
  end if;
  update public.tutoring_paid set sent_at = now() where session = p_session returning user_id into person;
  insert into public.tutoring_sent (user_id, sent_at) values (person, now())
  on conflict (user_id) do update set sent_at = now();
end;
$$;
revoke all on function public.tutoring_check(uuid), public.tutoring_claim(text, uuid), public.tutoring_finish(text, boolean) from public, anon, authenticated;
grant execute on function public.tutoring_check(uuid), public.tutoring_claim(text, uuid), public.tutoring_finish(text, boolean) to service_role;
