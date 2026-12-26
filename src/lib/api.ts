// Typed client for the /v1 API. All writes go through here so the website and the
// OpenClaw bot share one set of business rules.
import { API_BASE, SUPABASE_URL, supabase } from "./supabase";
import { fetchAllPages } from "./paging";
import type { RankTodo, WaitingBook } from "@shared/ranking";
import type {
  AiUsage, Book, BookRankingRow, RankScoresResponse, DeskAskAnswer, FeedbackEvent, JournalEntry, PublicProfileSettings, GenerationConfig, IntegrationToken, Job, JobDetail, ModelSettings, ModelSettingsUpdate, Paged, Reading, ReadingSession, Settings, Shelf, Batch, BookLookup,
} from "./types";

/** GET /v1/book-ranking/waiting: each waiting book also carries its "Rank it" link. */
export type RankTodoResponse = Omit<RankTodo, "waiting"> & { waiting: (WaitingBook & { rank_link?: string })[] };

export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** The record changed elsewhere since it was loaded (409): reload it before trying again. */
export const isConflict = (e: unknown): boolean => e instanceof ApiClientError && e.status === 409;

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiClientError(401, "unauthenticated", "Please sign in");
  return { authorization: `Bearer ${token}` };
}

function idempotencyKey(): string {
  return crypto.randomUUID();
}

/** Reads a JSON answer, turning a failure (even one that isn't JSON, like a gateway's error page) into a readable error. */
export function readAnswer(res: Pick<Response, "ok" | "status" | "statusText">, text: string, fallbackCode = "request_failed"): unknown {
  let json: { error?: { code?: string; message?: string; details?: unknown } } | null = null;
  let readable = true;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    readable = false;
  }
  if (res.ok && readable) return json;
  const e = json?.error ?? {};
  throw new ApiClientError(res.status, e.code ?? fallbackCode, e.message || (res.ok ? "" : res.statusText) || "The server gave an unexpected answer. Please try again.", e.details);
}

async function call<T>(method: string, path: string, body?: unknown, opts: { idempotent?: boolean; raw?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(await authHeader()) };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (opts.idempotent) headers["idempotency-key"] = idempotencyKey();
  const res = await fetch(`${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (opts.raw && res.ok) return text as unknown as T;
  return readAnswer(res, text) as T;
}

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

const journalPage = (archived = false, page: { limit?: number; offset?: number } = {}) =>
  call<Paged<JournalEntry>>("GET", `/journal${qs({ archived: archived || undefined, limit: page.limit, offset: page.offset })}`);

export const api = {
  me: () => call<{ timeZone: string; onboardingComplete: boolean; windows: Record<string, { periodKey: string; label: string }> }>("GET", "/me"),

  books: {
    list: (params: Record<string, string | number | boolean | undefined> = {}) => call<Paged<Book>>("GET", `/books${qs(params)}`),
    get: (id: string) => call<Book>("GET", `/books/${id}`),
    create: (body: Record<string, unknown>) => call<Book & { existing?: boolean }>("POST", "/books", body, { idempotent: true }),
    patch: (id: string, body: Record<string, unknown>) => call<Book>("PATCH", `/books/${id}`, body),
    remove: (id: string) => call<{ deleted: boolean }>("DELETE", `/books/${id}`),
    lookup: (params: { title?: string; author?: string; isbn?: string; q?: string }) => call<BookLookup>("GET", `/book-lookup${qs(params)}`),
    createSession: (id: string, body: Record<string, unknown>) =>
      call<{ session: ReadingSession; book: Book }>("POST", `/books/${id}/sessions`, body, { idempotent: true }),
    patchSession: (id: string, body: Record<string, unknown>) =>
      call<{ session: ReadingSession; book: Book }>("PATCH", `/reading-sessions/${id}`, body),
    /** Set the wishlist order: ids in reading order, first = next up. */
    queueOrder: (ids: string[]) => call<{ ok: boolean; count: number }>("PUT", "/books/queue-order", { ids }),
  },

  /** "Rank my books": the private head-to-head ranking of finished books. */
  ranking: {
    get: () => call<BookRankingRow | { state: null; version: null; pool?: string[] }>("GET", "/book-ranking"),
    put: (body: { state: unknown; version?: number | null }) =>
      call<BookRankingRow>("PUT", "/book-ranking", { state: body.state, version: body.version ?? undefined }),
    /** Finished books with no place in the ranking yet: the desk's "To do" list. */
    waiting: () => call<RankTodoResponse>("GET", "/book-ranking/waiting"),
    scores: () => call<RankScoresResponse>("GET", "/book-ranking/scores"),
    applyScores: (body: { counts: number[]; ranking_version: number }) =>
      call<{ changed: number; applied_at: string; batch_id: string }>("POST", "/book-ranking/scores/apply", body),
  },

  journal: {
    list: journalPage,
    /** Every entry, past the API's page size. */
    listAll: (archived = false) => fetchAllPages((offset, limit) => journalPage(archived, { offset, limit })),
    get: (id: string) => call<JournalEntry>("GET", `/journal/${id}`),
    create: (body: Record<string, unknown>) => call<JournalEntry>("POST", "/journal", body, { idempotent: true }),
    patch: (id: string, body: Record<string, unknown>) => call<JournalEntry>("PATCH", `/journal/${id}`, body),
    remove: (id: string) => call<{ deleted: boolean }>("DELETE", `/journal/${id}`),
  },

  ai: {
    ask: (question: string, history: { role: "user" | "assistant"; content: string }[] = []) =>
      call<DeskAskAnswer>("POST", "/ask", { question, history }),
    usage: () => call<AiUsage>("GET", "/ai-usage"),
  },

  publicProfile: {
    get: () => call<PublicProfileSettings>("GET", "/public-profile"),
    patch: (body: Partial<PublicProfileSettings>) => call<PublicProfileSettings>("PATCH", "/public-profile", body),
  },

  readings: {
    list: (params: Record<string, string | number | boolean | undefined> = {}) => call<Paged<Reading>>("GET", `/readings${qs(params)}`),
    get: (id: string) => call<Reading>("GET", `/readings/${id}`),
    create: (body: Record<string, unknown>) => call<Reading>("POST", "/readings", body, { idempotent: true }),
    patch: (id: string, body: Record<string, unknown>) => call<Reading>("PATCH", `/readings/${id}`, body),
    remove: (id: string) => call<{ deleted: boolean }>("DELETE", `/readings/${id}`),
  },

  recommendations: {
    all: () => call<{ shelves: Shelf[] }>("GET", "/recommendations"),
    shelf: (horizon: string, period?: string, version?: number) =>
      call<Shelf>("GET", `/recommendations${qs({ horizon, period, version })}`),
    archive: (horizon?: string) => call<Paged<Batch>>("GET", `/recommendations/archive${qs({ horizon })}`),
    patchEntry: (id: string, state: string) => call<unknown>("PATCH", `/recommendation-entries/${id}`, { state }),
  },

  feedback: {
    list: (params: Record<string, string | undefined> = {}) => call<Paged<FeedbackEvent>>("GET", `/feedback${qs(params)}`),
    create: (body: Record<string, unknown>) => call<FeedbackEvent>("POST", "/feedback", body, { idempotent: true }),
    patch: (id: string, body: Record<string, unknown>) => call<FeedbackEvent>("PATCH", `/feedback/${id}`, body),
    remove: (id: string) => call<{ deleted: boolean }>("DELETE", `/feedback/${id}`),
  },

  preferences: {
    get: () => call<Settings>("GET", "/preferences"),
    patch: (body: Partial<Settings> & { version?: number }) => call<Settings>("PATCH", "/preferences", body),
    summary: () => call<{ explicit: unknown; derived: unknown; activeFeedbackCount: number; note?: string }>("GET", "/preference-summary"),
  },

  jobs: {
    create: (body: { kind: string; horizon?: string }) => call<{ jobs: Job[]; warnings: string[] }>("POST", "/recommendation-jobs", body, { idempotent: true }),
    list: () => call<Paged<Job>>("GET", "/jobs"),
    get: (id: string) => call<JobDetail>("GET", `/jobs/${id}`),
  },

  models: {
    get: () => call<ModelSettings>("GET", "/model-settings"),
    put: (body: ModelSettingsUpdate) => call<ModelSettings>("PUT", "/model-settings", body),
  },

  generation: {
    config: () => call<GenerationConfig>("GET", "/generation-config"),
    /** Drive the worker directly from the browser so queued jobs start now rather than at the next cron tick. */
    step: async (): Promise<{ processed: { jobId: string; status: string; stage: string; message: string }[] }> => {
      const headers = await authHeader();
      const res = await fetch(`${SUPABASE_URL}/functions/v1/worker?task=step`, { method: "POST", headers });
      return readAnswer(res, await res.text(), "worker_failed") as { processed: { jobId: string; status: string; stage: string; message: string }[] };
    },
  },

  tokens: {
    list: () => call<{ items: IntegrationToken[] }>("GET", "/integration-tokens"),
    create: (body: { name: string; scopes?: string[]; expires_in_days?: number }) => call<IntegrationToken>("POST", "/integration-tokens", body),
    revoke: (id: string) => call<{ revoked: boolean }>("DELETE", `/integration-tokens/${id}`),
  },

  transfer: {
    exportJson: () => call<Record<string, unknown>>("GET", "/export"),
    exportBooksCsv: () => call<string>("GET", "/export/books.csv", undefined, { raw: true }),
    importPreview: (data: unknown) => call<ImportReport>("POST", "/import", { mode: "preview", data }),
    importCommit: (data: unknown) => call<ImportReport>("POST", "/import", { mode: "commit", data }),
    csvPreview: (csv: string) => call<CsvImportReport>("POST", "/import/books-csv", { mode: "preview", csv }),
    csvCommit: (csv: string) => call<CsvImportReport>("POST", "/import/books-csv", { mode: "commit", csv }),
  },
};

export interface ImportReport {
  mode: string;
  books: { create: number; skipDuplicate: number; skipExistingId: number };
  reading_sessions: { create: number; skipExistingId: number; skipMissingBook: number };
  readings: { create: number; skipDuplicate: number; skipExistingId: number };
  feedback: { create: number; skipExistingId: number };
  preferences: string;
  problems: string[];
}

export interface CsvImportReport {
  mode: "preview" | "commit";
  rows: number;
  updates: { row: number; id: string; title: string; changes: { field: string; from: unknown; to: unknown }[]; staleWarning?: boolean }[];
  creates: { row: number; title: string }[];
  unchanged: number;
  problems: string[];
  applied?: { updated: number; created: number; duplicates: number; failed: number };
}
