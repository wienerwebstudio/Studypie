-- ═══════════════════════════════════════════════════════════════════════════
-- StudyPie – Schema (Tabellen, Indizes, Trigger)
-- Alle Tabellen gehören genau einer Nutzerin (user_id → auth.users, ON DELETE CASCADE).
-- Row Level Security folgt in 20261217000002_rls.sql.
-- ═══════════════════════════════════════════════════════════════════════════

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

-- ───────────────────────── Hilfsfunktionen ─────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ───────────────────────── Profile ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  xp integer not null default 0 check (xp >= 0),
  streak_current integer not null default 0 check (streak_current >= 0),
  streak_longest integer not null default 0 check (streak_longest >= 0),
  last_study_date date,
  daily_goal_cards integer not null default 20 check (daily_goal_cards between 1 and 500),
  timezone text not null default 'Europe/Vienna',
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  celebrations boolean not null default true,
  monthly_token_limit bigint not null default 5000000 check (monthly_token_limit >= 0),
  reminders_enabled boolean not null default false,
  reminder_hour smallint not null default 18 check (reminder_hour between 0 and 23),
  last_reminder_date date,
  pomodoro_work_minutes smallint not null default 25 check (pomodoro_work_minutes between 5 and 120),
  pomodoro_break_minutes smallint not null default 5 check (pomodoro_break_minutes between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Profil automatisch anlegen, sobald sich jemand registriert.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Fächer ─────────────────────────
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  color text not null default '#F472B6' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  emoji text not null default '📚' check (char_length(emoji) between 1 and 16),
  exam_date date,
  daily_minutes integer not null default 45 check (daily_minutes between 5 and 600),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subjects_user_idx on public.subjects (user_id, archived, created_at);
create trigger subjects_set_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

-- ───────────────────────── Unterlagen ─────────────────────────
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  file_name text not null check (char_length(file_name) between 1 and 300),
  mime_type text not null,
  kind text not null check (kind in ('pdf', 'docx', 'pptx', 'image', 'text')),
  storage_path text,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  status text not null default 'uploaded'
    check (status in ('uploaded', 'extracting', 'chunking', 'embedding', 'ready', 'failed')),
  progress smallint not null default 0 check (progress between 0 and 100),
  status_detail text,
  error text,
  page_count integer check (page_count is null or page_count >= 0),
  char_count integer check (char_count is null or char_count >= 0),
  chunk_count integer not null default 0,
  ocr_pages integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index documents_subject_idx on public.documents (subject_id, created_at desc);
create index documents_user_idx on public.documents (user_id);
create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- ───────────────────────── Abschnitte + Embeddings ─────────────────────────
create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  page_from integer,
  page_to integer,
  heading text,
  content text not null check (char_length(content) > 0),
  token_estimate integer not null default 0,
  embedding extensions.vector(1024),
  fts tsvector generated always as (
    to_tsvector('german'::regconfig, coalesce(heading, '') || ' ' || content)
  ) stored,
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index chunks_subject_idx on public.chunks (subject_id);
create index chunks_user_idx on public.chunks (user_id);
create index chunks_fts_idx on public.chunks using gin (fts);
create index chunks_embedding_idx on public.chunks
  using hnsw (embedding extensions.vector_cosine_ops);

-- ───────────────────────── Zusammenfassungen ─────────────────────────
create table public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  page_from integer,
  page_to integer,
  content text not null,
  key_terms jsonb not null default '[]'::jsonb,
  origin text not null default 'ai' check (origin in ('ai', 'manual', 'chat', 'seed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index summaries_document_idx on public.summaries (document_id, created_at desc);
create index summaries_subject_idx on public.summaries (subject_id);
create index summaries_user_idx on public.summaries (user_id);
create trigger summaries_set_updated_at
  before update on public.summaries
  for each row execute function public.set_updated_at();

-- ───────────────────────── Karteikarten (inkl. FSRS-Zustand) ─────────────────────────
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  card_type text not null default 'basic'
    check (card_type in ('basic', 'term_definition', 'theory_author', 'comparison', 'vignette')),
  front text not null check (char_length(front) between 1 and 4000),
  back text not null check (char_length(back) between 1 and 6000),
  explanation text,
  source_page integer,
  source_label text,
  origin text not null default 'manual' check (origin in ('ai', 'manual', 'chat', 'seed')),
  -- FSRS (ts-fsrs): state 0=Neu, 1=Lernen, 2=Wiederholen, 3=Neu lernen
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state smallint not null default 0 check (state between 0 and 3),
  last_review timestamptz,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index flashcards_due_idx on public.flashcards (user_id, due) where not suspended;
create index flashcards_subject_idx on public.flashcards (subject_id, created_at desc);
create index flashcards_document_idx on public.flashcards (document_id);
create trigger flashcards_set_updated_at
  before update on public.flashcards
  for each row execute function public.set_updated_at();

create table public.review_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references public.flashcards (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  rating smallint not null check (rating between 1 and 4),
  state smallint not null check (state between 0 and 3),
  due timestamptz not null,
  stability double precision not null,
  difficulty double precision not null,
  elapsed_days integer not null default 0,
  last_elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  duration_ms integer,
  reviewed_at timestamptz not null default now()
);

create index review_logs_card_idx on public.review_logs (card_id, reviewed_at desc);
create index review_logs_user_idx on public.review_logs (user_id, reviewed_at desc);
create index review_logs_subject_idx on public.review_logs (subject_id);

-- ───────────────────────── Quiz ─────────────────────────
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  question_type text not null check (question_type in ('multiple_choice', 'cloze', 'true_false')),
  -- Lückentext: die Lücke wird im Text mit ____ markiert
  question text not null check (char_length(question) between 1 and 4000),
  options jsonb not null default '[]'::jsonb,
  correct_index smallint,
  correct_bool boolean,
  correct_text text,
  accepted_answers text[] not null default '{}',
  explanation text,
  source_page integer,
  source_label text,
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  origin text not null default 'manual' check (origin in ('ai', 'manual', 'chat', 'seed')),
  times_answered integer not null default 0,
  times_correct integer not null default 0,
  last_answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quiz_questions_answer_shape check (
    (question_type = 'multiple_choice'
      and jsonb_typeof(options) = 'array'
      and jsonb_array_length(options) between 2 and 6
      and correct_index is not null
      and correct_index >= 0
      and correct_index < jsonb_array_length(options))
    or (question_type = 'true_false' and correct_bool is not null)
    or (question_type = 'cloze' and correct_text is not null and char_length(correct_text) > 0)
  )
);

create index quiz_questions_subject_idx on public.quiz_questions (subject_id, created_at desc);
create index quiz_questions_document_idx on public.quiz_questions (document_id);
create index quiz_questions_user_idx on public.quiz_questions (user_id);
create trigger quiz_questions_set_updated_at
  before update on public.quiz_questions
  for each row execute function public.set_updated_at();

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  mode text not null check (mode in ('quiz', 'exam', 'retry')),
  question_ids uuid[] not null default '{}',
  time_limit_seconds integer check (time_limit_seconds is null or time_limit_seconds > 0),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_seconds integer,
  correct_count integer not null default 0,
  total_count integer not null default 0
);

create index quiz_attempts_subject_idx on public.quiz_attempts (subject_id, started_at desc);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, started_at desc);

create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  given jsonb,
  is_correct boolean not null,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create index quiz_answers_question_idx on public.quiz_answers (question_id);
create index quiz_answers_user_idx on public.quiz_answers (user_id);

-- ───────────────────────── Chat ─────────────────────────
create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null default 'Neuer Chat' check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index chat_threads_subject_idx on public.chat_threads (subject_id, updated_at desc);
create index chat_threads_user_idx on public.chat_threads (user_id);
create trigger chat_threads_set_updated_at
  before update on public.chat_threads
  for each row execute function public.set_updated_at();

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  mode text,
  sources jsonb not null default '[]'::jsonb,
  cards jsonb,
  created_at timestamptz not null default now()
);

create index chat_messages_thread_idx on public.chat_messages (thread_id, created_at);
create index chat_messages_user_idx on public.chat_messages (user_id);

-- ───────────────────────── Lernplan ─────────────────────────
create table public.study_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  plan_date date not null,
  original_date date,
  kind text not null check (kind in ('read', 'cards', 'quiz', 'review', 'exam')),
  title text not null check (char_length(title) between 1 and 200),
  minutes integer not null default 20 check (minutes between 1 and 600),
  position integer not null default 0,
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create index study_plan_items_date_idx on public.study_plan_items (user_id, plan_date);
create index study_plan_items_subject_idx on public.study_plan_items (subject_id, plan_date);

-- ───────────────────────── Lernsitzungen (Streak, XP, Statistik) ─────────────────────────
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete set null,
  kind text not null check (kind in ('flashcards', 'quiz', 'exam', 'pomodoro', 'chat', 'reading')),
  local_date date not null,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  items_count integer not null default 0 check (items_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  xp_earned integer not null default 0 check (xp_earned >= 0),
  created_at timestamptz not null default now()
);

create index study_sessions_user_date_idx on public.study_sessions (user_id, local_date desc);
create index study_sessions_subject_idx on public.study_sessions (subject_id);

-- ───────────────────────── KI-Verbrauch ─────────────────────────
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature text not null,
  model text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_creation_tokens integer not null default 0 check (cache_creation_tokens >= 0),
  cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0),
  total_tokens integer generated always as (
    input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens
  ) stored,
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now()
);

create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);

-- ───────────────────────── Push-Abos ─────────────────────────
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ───────────────────────── Rate-Limiting (nur über Funktion erreichbar) ─────────────────────────
create table public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (user_id, bucket, window_start)
);
