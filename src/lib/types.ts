import type { HomeSectionId } from "@shared/publicTypes";
export type LibraryStatus = "want_to_read" | "reading" | "finished" | "stopped" | "unknown";
export type SessionStatus = "reading" | "finished" | "stopped" | "unknown";
export type QueueStatus = "candidate" | "saved" | "reading" | "finished" | "archived";
export type AccessClass = "free_full_text" | "open_copy" | "nyt_subscription" | "preview_only" | "paywall" | "unknown";
export type DatePrecision = "day" | "month" | "year" | "unknown";
export type Horizon = "daily" | "weekly" | "monthly" | "yearly" | "decade";

export interface ReadingSession {
  id: string;
  book_id: string;
  started_on: string | null;
  finished_on: string | null;
  finished_precision?: DatePrecision;
  status: SessionStatus;
  rating: number | null;
  notes: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Book {
  id: string;
  title: string;
  authors: string[];
  author_unknown: boolean;
  isbn: string | null;
  edition: string | null;
  topics: string[];
  cover_url: string | null;
  description: string | null;
  recommended_by: string | null;
  why_read: string | null;
  notes: string | null;
  library_status: LibraryStatus;
  archived_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  app_link?: string;
  sessions?: ReadingSession[];
  // Public site ("Nithin's Nightstand")
  public_hidden?: boolean;
  favorite?: boolean;
  review_headline?: string | null;
  review?: string | null;
  key_ideas?: string[];
  review_published_at?: string | null;
  /** True while the published review is placeholder text he hasn't replaced yet. */
  review_placeholder?: boolean;
  queue_rank?: number | null;
  // From the books_with_latest_session view
  session_id?: string | null;
  started_on?: string | null;
  finished_on?: string | null;
  finished_precision?: DatePrecision | null;
  session_status?: SessionStatus | null;
  rating?: number | null;
  session_notes?: string | null;
  session_version?: number | null;
}

export interface Reading {
  id: string;
  canonical_url: string | null;
  original_url: string | null;
  title: string;
  authors: string[];
  publisher: string | null;
  published_on: string | null;
  published_precision: DatePrecision;
  published_evidence: Record<string, unknown>;
  item_type: string;
  access_class: AccessClass;
  access_evidence: Record<string, unknown>;
  access_checked_at: string | null;
  duration_minutes: number | null;
  topics: string[];
  notes: string | null;
  description: string | null;
  queue_status: QueueStatus;
  enrichment_status: string;
  recommendation_entry_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  app_link?: string;
  existing?: boolean;
}

export interface Settings {
  time_zone: string;
  language: string;
  access_exceptions: string[];
  interests: { topic: string; weight: number }[];
  exclusions: { kind: "topic" | "author" | "publisher"; value: string }[];
  length_preferences: Record<string, number>;
  budget: { monthly_cap_usd: number; currency?: string };
  sources: { url: string; label?: string }[];
  onboarding_complete: boolean;
  version: number;
}

export interface GenerationConfig {
  provider: string | null;
  models: { ranker: string; helper: string; classifier: string; comparison: string[] };
  access: "jev" | "text-model";
  prices: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number } | null | string>;
  search: string;
  freeSources: string[];
  estimatePerRunUsd: Record<string, number>;
  monthlySpendUsd: number;
  monthlyCapUsd: number;
  scheduler: { workerRegistered?: boolean; jobs?: { name: string; schedule: string; active: boolean; lastRun: { status: string; started: string; message: string } | null }[]; error?: string };
  sources: { url: string; label?: string }[];
}

export type ModelProvider = "google" | "anthropic";
export type KeyName = ModelProvider | "typesafe";

export interface ModelSettings {
  config: { provider: ModelProvider; main: string; helper: string; compare: string[] };
  saved: boolean;
  loadError: string | null;
  keys: Record<KeyName, { set: boolean; last4: string | null; source: "settings" | "server" | null }>;
  access: "jev" | "text-model";
  defaults: { providers: Record<ModelProvider, { main: string; helper: string }>; compare: string[] };
  prices: Record<string, { input: number; output: number } | null>;
}

export interface ModelSettingsUpdate {
  provider: ModelProvider;
  main: string;
  helper: string;
  compare?: string[];
  keys?: Partial<Record<KeyName, string | null>>;
}

/** Only the parts of a job's checkpoint the comparison view reads. */
export interface JobDetail extends Job {
  checkpoint?: {
    log?: string[];
    candidates?: { id: string; url: string; title?: string; publisher?: string; status: string }[];
    comparison?: {
      model: string;
      provider?: string;
      costUsd: number;
      batchNote?: string;
      selections: { candidateId: string; rank: number; score: number; whyMatters: string; isSurprise: boolean }[];
    }[];
  };
}

export interface RecommendationEntry {
  id: string;
  slot: number;
  is_surprise: boolean;
  why_matters: string | null;
  why_fits: string | null;
  evidence_depth: string;
  previously_suggested: boolean;
  state: "active" | "dismissed" | "saved" | "read";
  reading: Reading;
}

export interface Batch {
  id: string;
  horizon: Horizon;
  period_key: string;
  window_start: string;
  window_end: string;
  window_label: string;
  time_zone: string;
  version: number;
  status: "pending" | "generating" | "published" | "partial" | "failed";
  status_reason: string | null;
  target_count: number;
  created_at: string;
  published_at: string | null;
}

export interface Shelf {
  horizon: Horizon;
  isCurrent: boolean;
  window: { periodKey: string; label: string; start: string; end: string; timeZone: string };
  targetCount: number;
  batch: Batch | null;
  entries: RecommendationEntry[];
  activeJob: { id: string; status: string; stage: string; updated_at: string } | null;
  lastJob: { id: string; status: string; stage: string; error: string | null; attempts: number; updated_at: string; created_at: string; kind: string } | null;
}

export interface Job {
  id: string;
  kind: string;
  horizon: Horizon;
  period_key: string;
  status: string;
  stage: string;
  attempts: number;
  error: string | null;
  cost: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

export interface FeedbackEvent {
  id: string;
  reading_id: string | null;
  book_id: string | null;
  action: string;
  scope: string;
  text: string | null;
  quality_rating: number | null;
  topics: string[];
  publisher: string | null;
  source: string;
  created_at: string;
}

export interface IntegrationToken {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
  token?: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  body: string;
  book_id: string | null;
  published_at: string | null;
  archived_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface AiUsage {
  day: string;
  time_zone: string;
  cap_usd: number;
  spent_usd: number;
  questions: { public: number; desk: number };
  discovery_runs?: number;
  public_enabled: boolean;
}

export interface PublicProfileSettings {
  name: string;
  tagline: string;
  ai_daily_cap_usd: number;
  ai_public_enabled: boolean;
  /** The public home page's featured book; null for automatic (best of the year). */
  home_lead_book_id?: string | null;
  /** The public home page's review spotlight; null for automatic (the latest review). */
  home_review_book_id?: string | null;
  /** The public home page's sections below the lead, in order, each shown or hidden. */
  home_sections?: { id: HomeSectionId; shown: boolean }[];
}

export interface DeskAskAnswer {
  answer: string;
  books: string[];
  book_ids: string[];
}

/** GET /v1/book-lookup: Open Library candidates and the topics already in use. */
export interface BookLookup {
  lookup: "ok" | "no_match" | "unavailable";
  candidates: Array<{
    title: string;
    subtitle: string | null;
    authors: string[];
    first_publish_year: number | null;
    isbn: string | null;
    cover_url: string | null;
    subjects: string[];
    open_library_url: string;
  }>;
  topics_in_use: { topic: string; books: number }[];
}

/** GET/PUT /v1/book-ranking: the owner's private ranking (shape in supabase/functions/_shared/ranking.ts). */
export interface BookRankingRow {
  state: unknown;
  version: number;
  started_at: string;
  completed_at: string | null;
  updated_at: string;
  /** Books the save gave a score to (once scores from the ranking are applied). */
  scored?: { id: string; score: number }[];
  /** GET only: every finished, not archived book, which the ranking should hold. */
  pool?: string[];
}

/** GET /v1/book-ranking/scores: scores on his 5 to 10 scale from the ranking. */
export interface RankScoresResponse {
  ranking_version: number | null;
  complete: boolean;
  scoring: { applied_at: string; counts: number[]; shares: number[] } | null;
  default_shares?: number[];
  proposal: {
    n: number;
    tiers: { score: number; count: number; meaning: string | null }[];
    mean: number | null;
    agreement: string;
    rho: number | null;
    books: { id: string; title: string; rank: number; rating: number | null; original_rating: number | null; proposed: number; change: number | null }[];
    discrepancies: { id: string; title: string; rank: number; original_rating: number | null; proposed: number; reason: string | null }[];
    changes: number;
  } | null;
}
