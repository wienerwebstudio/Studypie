/** Zeilentypen passend zu supabase/migrations. Zeitstempel kommen als ISO-Strings. */

export type Theme = "system" | "light" | "dark";

export interface Profile {
  id: string;
  display_name: string | null;
  xp: number;
  streak_current: number;
  streak_longest: number;
  last_study_date: string | null;
  daily_goal_cards: number;
  timezone: string;
  theme: Theme;
  celebrations: boolean;
  monthly_token_limit: number;
  reminders_enabled: boolean;
  reminder_hour: number;
  last_reminder_date: string | null;
  pomodoro_work_minutes: number;
  pomodoro_break_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  emoji: string;
  exam_date: string | null;
  daily_minutes: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export type DocumentKind = "pdf" | "docx" | "pptx" | "image" | "text";
export type DocumentStatus = "uploaded" | "extracting" | "chunking" | "embedding" | "ready" | "failed";

export interface StudyDocument {
  id: string;
  user_id: string;
  subject_id: string;
  title: string;
  file_name: string;
  mime_type: string;
  kind: DocumentKind;
  storage_path: string | null;
  size_bytes: number;
  status: DocumentStatus;
  progress: number;
  status_detail: string | null;
  error: string | null;
  page_count: number | null;
  char_count: number | null;
  chunk_count: number;
  ocr_pages: number;
  created_at: string;
  updated_at: string;
}

export interface Chunk {
  id: string;
  user_id: string;
  subject_id: string;
  document_id: string;
  chunk_index: number;
  page_from: number | null;
  page_to: number | null;
  heading: string | null;
  content: string;
  token_estimate: number;
  created_at: string;
}

export type Origin = "ai" | "manual" | "chat" | "seed";

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface Summary {
  id: string;
  user_id: string;
  subject_id: string;
  document_id: string | null;
  title: string;
  page_from: number | null;
  page_to: number | null;
  content: string;
  key_terms: KeyTerm[];
  origin: Origin;
  created_at: string;
  updated_at: string;
}

export const CARD_TYPES = ["basic", "term_definition", "theory_author", "comparison", "vignette"] as const;
export type CardType = (typeof CARD_TYPES)[number];

export const CARD_TYPE_LABELS: Record<CardType, string> = {
  basic: "Frage & Antwort",
  term_definition: "Begriff ↔ Definition",
  theory_author: "Theorie ↔ Vertreter:in",
  comparison: "Konzeptvergleich",
  vignette: "Fallvignette",
};

export interface Flashcard {
  id: string;
  user_id: string;
  subject_id: string;
  document_id: string | null;
  card_type: CardType;
  front: string;
  back: string;
  explanation: string | null;
  source_page: number | null;
  source_label: string | null;
  origin: Origin;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
  suspended: boolean;
  created_at: string;
  updated_at: string;
}

export const QUESTION_TYPES = ["multiple_choice", "cloze", "true_false"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "Multiple Choice",
  cloze: "Lückentext",
  true_false: "Richtig / Falsch",
};

export interface QuizQuestion {
  id: string;
  user_id: string;
  subject_id: string;
  document_id: string | null;
  question_type: QuestionType;
  question: string;
  options: string[];
  correct_index: number | null;
  correct_bool: boolean | null;
  correct_text: string | null;
  accepted_answers: string[];
  explanation: string | null;
  source_page: number | null;
  source_label: string | null;
  difficulty: number;
  origin: Origin;
  times_answered: number;
  times_correct: number;
  last_answered_at: string | null;
  created_at: string;
  updated_at: string;
}

export type AttemptMode = "quiz" | "exam" | "retry";

export interface QuizAttempt {
  id: string;
  user_id: string;
  subject_id: string;
  mode: AttemptMode;
  question_ids: string[];
  time_limit_seconds: number | null;
  started_at: string;
  finished_at: string | null;
  duration_seconds: number | null;
  correct_count: number;
  total_count: number;
}

export type GivenAnswer = number | boolean | string | null;

export interface QuizAnswer {
  id: string;
  attempt_id: string;
  question_id: string;
  given: GivenAnswer;
  is_correct: boolean;
  answered_at: string;
}

export interface ChatThread {
  id: string;
  user_id: string;
  subject_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatSource {
  /** Nummer, mit der Pie im Text zitiert: [1], [2] … */
  n: number;
  document_id: string;
  title: string;
  page_from: number | null;
  page_to: number | null;
  excerpt: string;
}

export interface DraftCard {
  card_type: CardType;
  front: string;
  back: string;
  explanation?: string | null;
  source_page?: number | null;
  source_label?: string | null;
  document_id?: string | null;
  /** true, sobald die Karte ins Lernset übernommen wurde */
  saved?: boolean;
}

export interface ChatMessage {
  id: string;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  mode: string | null;
  sources: ChatSource[];
  cards: DraftCard[] | null;
  created_at: string;
}

export type PlanKind = "read" | "cards" | "quiz" | "review" | "exam";
export type PlanStatus = "planned" | "done" | "skipped";

export interface StudyPlanItem {
  id: string;
  user_id: string;
  subject_id: string;
  document_id: string | null;
  plan_date: string;
  original_date: string | null;
  kind: PlanKind;
  title: string;
  minutes: number;
  position: number;
  status: PlanStatus;
  done_at: string | null;
  created_at: string;
}

export type SessionKind = "flashcards" | "quiz" | "exam" | "pomodoro" | "chat" | "reading";

export interface StudySession {
  id: string;
  user_id: string;
  subject_id: string | null;
  kind: SessionKind;
  local_date: string;
  duration_seconds: number;
  items_count: number;
  correct_count: number;
  xp_earned: number;
  created_at: string;
}

export interface SubjectStats {
  subject_id: string;
  documents_count: number;
  cards_total: number;
  cards_new: number;
  cards_due: number;
  cards_learning: number;
  cards_known: number;
  questions_total: number;
  questions_answered: number;
  questions_correct_ratio: number | null;
}

export interface UsageRow {
  feature: string;
  model: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  cache_creation_tokens: number;
  cache_read_tokens: number;
  total_tokens: number;
  cost_usd: number;
}

/** Einheitliches Ergebnis für Server Actions. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };
