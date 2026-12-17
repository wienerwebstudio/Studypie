-- ═══════════════════════════════════════════════════════════════════════════
-- StudyPie – Datenbankfunktionen (RPC)
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────── Hybride Suche (Vektor + deutsche Volltextsuche) ─────────────────────────
-- Reciprocal Rank Fusion. Funktioniert auch ohne Embeddings (dann nur Volltext).
-- SECURITY INVOKER → RLS gilt: Es werden nur eigene Abschnitte gefunden.
create or replace function public.match_chunks(
  p_subject_id uuid,
  p_query_text text,
  p_query_embedding extensions.vector(1024) default null,
  p_match_count integer default 8,
  p_document_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  chunk_index integer,
  page_from integer,
  page_to integer,
  heading text,
  content text,
  score double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with params as (
    select
      least(greatest(coalesce(p_match_count, 8), 1), 50) as k,
      nullif(
        replace(plainto_tsquery('german'::regconfig, coalesce(p_query_text, ''))::text, '&', '|'),
        ''
      )::tsquery as query
  ),
  vec as (
    select c.id, row_number() over (order by c.embedding <=> p_query_embedding) as rn
    from public.chunks c, params
    where p_query_embedding is not null
      and c.subject_id = p_subject_id
      and c.embedding is not null
      and (p_document_id is null or c.document_id = p_document_id)
    order by c.embedding <=> p_query_embedding
    limit (select k * 3 from params)
  ),
  kw as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, params.query) desc, c.chunk_index) as rn
    from public.chunks c, params
    where params.query is not null
      and c.subject_id = p_subject_id
      and c.fts @@ params.query
      and (p_document_id is null or c.document_id = p_document_id)
    order by ts_rank_cd(c.fts, params.query) desc, c.chunk_index
    limit (select k * 3 from params)
  ),
  merged as (
    select
      coalesce(vec.id, kw.id) as id,
      coalesce(1.0 / (60 + vec.rn), 0) + coalesce(1.0 / (60 + kw.rn), 0) as score
    from vec
    full outer join kw on kw.id = vec.id
  )
  select c.id, c.document_id, c.chunk_index, c.page_from, c.page_to, c.heading, c.content,
         merged.score::double precision
  from merged
  join public.chunks c on c.id = merged.id
  order by merged.score desc, c.chunk_index
  limit (select k from params);
$$;

-- ───────────────────────── Aktivität verbuchen: Sitzung + XP + Streak (atomar) ─────────────────────────
create or replace function public.record_study_activity(
  p_kind text,
  p_subject_id uuid,
  p_items integer,
  p_correct integer,
  p_duration_seconds integer,
  p_xp integer,
  p_local_date date
)
returns public.profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_streak integer;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if p_xp < 0 or p_xp > 2000 then
    raise exception 'Ungültiger XP-Wert' using errcode = '22023';
  end if;
  if abs(p_local_date - current_date) > 1 then
    raise exception 'Ungültiges Datum' using errcode = '22023';
  end if;

  insert into public.study_sessions
    (user_id, subject_id, kind, local_date, duration_seconds, items_count, correct_count, xp_earned)
  values
    (v_uid, p_subject_id, p_kind, p_local_date,
     greatest(coalesce(p_duration_seconds, 0), 0),
     greatest(coalesce(p_items, 0), 0),
     greatest(coalesce(p_correct, 0), 0),
     p_xp);

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    insert into public.profiles (id) values (v_uid) returning * into v_profile;
  end if;

  if v_profile.last_study_date is null or p_local_date > v_profile.last_study_date then
    if v_profile.last_study_date = p_local_date - 1 then
      v_streak := v_profile.streak_current + 1;
    else
      v_streak := 1;
    end if;
    update public.profiles
      set xp = xp + p_xp,
          streak_current = v_streak,
          streak_longest = greatest(streak_longest, v_streak),
          last_study_date = p_local_date
      where id = v_uid
      returning * into v_profile;
  else
    update public.profiles
      set xp = xp + p_xp
      where id = v_uid
      returning * into v_profile;
  end if;

  return v_profile;
end;
$$;

-- ───────────────────────── Rate-Limiting (festes Zeitfenster) ─────────────────────────
-- SECURITY DEFINER, weil rate_limits für niemanden direkt zugänglich ist.
-- Gibt true zurück, solange das Limit im aktuellen Fenster nicht überschritten ist.
create or replace function public.check_rate_limit(
  p_bucket text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_window timestamptz;
  v_hits integer;
begin
  if v_uid is null then
    return false;
  end if;
  if p_max < 1 or p_window_seconds < 1 or char_length(p_bucket) not between 1 and 64 then
    raise exception 'Ungültige Rate-Limit-Parameter' using errcode = '22023';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (user_id, bucket, window_start, hits)
  values (v_uid, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start)
  do update set hits = r.hits + 1
  returning r.hits into v_hits;

  delete from public.rate_limits
  where user_id = v_uid and window_start < now() - interval '1 day';

  return v_hits <= p_max;
end;
$$;

-- ───────────────────────── Kennzahlen pro Fach (Dashboard) ─────────────────────────
create or replace function public.get_subject_stats()
returns table (
  subject_id uuid,
  documents_count integer,
  cards_total integer,
  cards_new integer,
  cards_due integer,
  cards_learning integer,
  cards_known integer,
  questions_total integer,
  questions_answered integer,
  questions_correct_ratio double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    s.id,
    (select count(*) from public.documents d where d.subject_id = s.id)::integer,
    (select count(*) from public.flashcards f where f.subject_id = s.id and not f.suspended)::integer,
    (select count(*) from public.flashcards f where f.subject_id = s.id and not f.suspended and f.state = 0)::integer,
    (select count(*) from public.flashcards f
      where f.subject_id = s.id and not f.suspended and f.state <> 0 and f.due <= now())::integer,
    (select count(*) from public.flashcards f
      where f.subject_id = s.id and not f.suspended and f.state in (1, 3))::integer,
    (select count(*) from public.flashcards f
      where f.subject_id = s.id and not f.suspended and f.state = 2)::integer,
    (select count(*) from public.quiz_questions q where q.subject_id = s.id)::integer,
    (select count(*) from public.quiz_questions q where q.subject_id = s.id and q.times_answered > 0)::integer,
    (select case when coalesce(sum(q.times_answered), 0) = 0 then null
                 else sum(q.times_correct)::double precision / sum(q.times_answered) end
       from public.quiz_questions q where q.subject_id = s.id)
  from public.subjects s
  where s.user_id = (select auth.uid());
$$;

-- ───────────────────────── KI-Verbrauch (Einstellungen, Monatslimit) ─────────────────────────
create or replace function public.get_usage_summary(p_since timestamptz)
returns table (
  feature text,
  model text,
  requests integer,
  input_tokens bigint,
  output_tokens bigint,
  cache_creation_tokens bigint,
  cache_read_tokens bigint,
  total_tokens bigint,
  cost_usd numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    u.feature,
    u.model,
    count(*)::integer,
    coalesce(sum(u.input_tokens), 0)::bigint,
    coalesce(sum(u.output_tokens), 0)::bigint,
    coalesce(sum(u.cache_creation_tokens), 0)::bigint,
    coalesce(sum(u.cache_read_tokens), 0)::bigint,
    coalesce(sum(u.total_tokens), 0)::bigint,
    coalesce(sum(u.cost_usd), 0)::numeric
  from public.ai_usage u
  where u.user_id = (select auth.uid())
    and u.created_at >= p_since
  group by u.feature, u.model
  order by sum(u.total_tokens) desc;
$$;

-- ───────────────────────── Ausführungsrechte ─────────────────────────
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;

grant execute on function
  public.owns_subject(uuid),
  public.owns_document(uuid),
  public.owns_flashcard(uuid),
  public.owns_question(uuid),
  public.owns_attempt(uuid),
  public.owns_thread(uuid),
  public.match_chunks(uuid, text, extensions.vector, integer, uuid),
  public.record_study_activity(text, uuid, integer, integer, integer, integer, date),
  public.check_rate_limit(text, integer, integer),
  public.get_subject_stats(),
  public.get_usage_summary(timestamptz)
to authenticated, service_role;
