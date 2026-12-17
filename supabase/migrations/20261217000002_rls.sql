-- ═══════════════════════════════════════════════════════════════════════════
-- StudyPie – Row Level Security
-- Grundsatz: Jede Zeile gehört genau einer Nutzerin. Niemand sonst – auch nicht
-- mit gültigem Login – kann sie lesen oder verändern. `anon` hat keinerlei Zugriff.
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────── Besitz-Prüfungen für Fremdschlüssel ─────────────────────────
-- Verhindern, dass jemand eigene Zeilen an fremde Fächer/Dokumente/Karten hängt.
-- SECURITY INVOKER: Die Unterabfragen laufen selbst unter RLS.
create or replace function public.owns_subject(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.subjects s where s.id = p_id and s.user_id = (select auth.uid())); $$;

create or replace function public.owns_document(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.documents d where d.id = p_id and d.user_id = (select auth.uid())); $$;

create or replace function public.owns_flashcard(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.flashcards f where f.id = p_id and f.user_id = (select auth.uid())); $$;

create or replace function public.owns_question(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.quiz_questions q where q.id = p_id and q.user_id = (select auth.uid())); $$;

create or replace function public.owns_attempt(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.quiz_attempts a where a.id = p_id and a.user_id = (select auth.uid())); $$;

create or replace function public.owns_thread(p_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.chat_threads t where t.id = p_id and t.user_id = (select auth.uid())); $$;

-- ───────────────────────── RLS aktivieren (ALLE Tabellen) ─────────────────────────
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.summaries enable row level security;
alter table public.flashcards enable row level security;
alter table public.review_logs enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.study_plan_items enable row level security;
alter table public.study_sessions enable row level security;
alter table public.ai_usage enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.rate_limits enable row level security;

-- ───────────────────────── Rechte ─────────────────────────
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.subjects,
  public.documents,
  public.chunks,
  public.summaries,
  public.flashcards,
  public.review_logs,
  public.quiz_questions,
  public.quiz_attempts,
  public.quiz_answers,
  public.chat_threads,
  public.chat_messages,
  public.study_plan_items,
  public.study_sessions,
  public.push_subscriptions
to authenticated;
-- Verbrauchsprotokoll: nur lesen und anhängen – nicht ändern oder löschen (Monatslimit!).
grant select, insert on public.ai_usage to authenticated;
-- rate_limits: bewusst KEIN Grant und KEINE Policy → nur über check_rate_limit() erreichbar.

-- ───────────────────────── Policies ─────────────────────────
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy subjects_own on public.subjects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy documents_own on public.documents
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_subject(subject_id));

create policy chunks_own on public.chunks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and public.owns_document(document_id)
  );

create policy summaries_own on public.summaries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and (document_id is null or public.owns_document(document_id))
  );

create policy flashcards_own on public.flashcards
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and (document_id is null or public.owns_document(document_id))
  );

create policy review_logs_own on public.review_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and public.owns_flashcard(card_id)
  );

create policy quiz_questions_own on public.quiz_questions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and (document_id is null or public.owns_document(document_id))
  );

create policy quiz_attempts_own on public.quiz_attempts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_subject(subject_id));

create policy quiz_answers_own on public.quiz_answers
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_attempt(attempt_id)
    and public.owns_question(question_id)
  );

create policy chat_threads_own on public.chat_threads
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_subject(subject_id));

create policy chat_messages_own on public.chat_messages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_thread(thread_id));

create policy study_plan_items_own on public.study_plan_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_subject(subject_id)
    and (document_id is null or public.owns_document(document_id))
  );

create policy study_sessions_own on public.study_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (subject_id is null or public.owns_subject(subject_id))
  );

create policy ai_usage_select_own on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));
create policy ai_usage_insert_own on public.ai_usage
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
