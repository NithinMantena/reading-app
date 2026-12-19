// /ask as letters to the library: each question set in ink, each answer set like a reply under it,
// and the writing box in the front page's black-and-yellow. The behaviour is the old page's: the
// same API call and history, the ?q= hand-over from the front page, the same failure states and
// the closed states when the day's budget is spent or the assistant is unavailable.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { askLibrary, PublicApiError } from "../api";
import { AnswerText } from "../components/AnswerText";
import { TLink } from "../components/TLink";
import { byline, lastTurns, resolveSlugs, starterQuestions } from "../lib/books";
import { prefersReducedMotion } from "../lib/motion";
import { useTitle } from "../site";
import type { PublicAskTurn, PublicSite } from "../types";
import { PageHead } from "./indexParts";
import { ArrowLink, Plate } from "./parts";
import "./dispatch-index.css";

const MAX_QUESTION = 500;

type Failure = "resting" | "busy" | "unavailable" | "other";

interface Exchange {
  id: number;
  question: string;
  status: "pending" | "done" | "failed";
  answer?: string;
  books?: string[];
  failure?: Failure;
}

const FAILURE_COPY: Record<Failure, { title: string; text: string }> = {
  resting: { title: "The library is resting for today.", text: "It has answered as many questions as it can for one day. Come back tomorrow." },
  busy: { title: "That's a lot of questions at once.", text: "Give it a few minutes, then ask again." },
  unavailable: { title: "The library assistant is unavailable right now.", text: "The books and reviews are all still here to browse. Please try again later." },
  other: { title: "That question didn't get through.", text: "Something went wrong on the way. You can ask it again." },
};

function failureOf(err: unknown): Failure {
  if (err instanceof PublicApiError) {
    if (err.status === 429 && err.code === "ai_daily_cap_reached") return "resting";
    if (err.status === 429) return "busy";
    if (err.status === 503) return "unavailable";
  }
  return "other";
}

export default function DxAsk({ site }: { site: PublicSite }) {
  useTitle("Ask my library");
  const [params, setParams] = useSearchParams();
  const [thread, setThread] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [closed, setClosed] = useState<Failure | null>(null);
  const nextId = useRef(1);
  const ctrl = useRef<AbortController | null>(null);
  const threadRef = useRef<Exchange[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  threadRef.current = thread;

  const busy = thread.some((x) => x.status === "pending");
  const starters = useMemo(() => starterQuestions(site), [site]);

  useEffect(() => () => ctrl.current?.abort(), []);

  const send = useCallback((raw: string, replaceId?: number) => {
    const question = raw.trim().slice(0, MAX_QUESTION);
    if (!question || threadRef.current.some((x) => x.status === "pending")) return;
    // History is the finished exchanges only, most recent last; the API accepts six short turns.
    const turns: PublicAskTurn[] = [];
    for (const x of threadRef.current) {
      if (x.status !== "done" || x.id === replaceId || !x.answer) continue;
      turns.push({ role: "user", content: x.question }, { role: "assistant", content: x.answer });
    }
    const id = nextId.current++;
    setThread((t) => [...t.filter((x) => x.id !== replaceId), { id, question, status: "pending" }]);
    setDraft("");
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    askLibrary({ question, history: lastTurns(turns, 6) }, c.signal)
      .then((res) => {
        if (c.signal.aborted) return;
        setThread((t) => t.map((x) => (x.id === id ? { ...x, status: "done", answer: res.answer ?? "", books: Array.isArray(res.books) ? res.books : [] } : x)));
      })
      .catch((err: unknown) => {
        if (c.signal.aborted) return;
        const failure = failureOf(err);
        // "busy" passes in a few minutes, so it marks the answer but leaves the box open.
        if (failure === "resting" || failure === "unavailable") setClosed(failure);
        setThread((t) => t.map((x) => (x.id === id ? { ...x, status: "failed", failure } : x)));
      });
  }, []);

  // A question handed over from the home page (?q=...) is asked once, then removed from the address.
  const handedOver = site.ai_enabled ? params.get("q") : null;
  useEffect(() => {
    if (!handedOver) return;
    const timer = window.setTimeout(() => {
      setParams({}, { replace: true });
      send(handedOver);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [handedOver, setParams, send]);

  useEffect(() => {
    if (!thread.length) return;
    endRef.current?.scrollIntoView({ block: "end", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [thread]);

  if (!site.ai_enabled) {
    return (
      <div className="dx-wrap dx-qa">
        <PageHead kicker="Ask the library" title="Questions are closed for now." dek="The assistant is switched off at the moment. The library and the reviews are open as always." />
        <p className="dx-ix-links">
          <ArrowLink to="/books">Browse the library</ArrowLink>
          <ArrowLink to="/reviews">Read the reviews</ArrowLink>
        </p>
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(draft);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  };
  const left = MAX_QUESTION - draft.length;

  return (
    <div className="dx-wrap dx-qa">
      <PageHead
        kicker="Ask the library"
        title="What would you like to know?"
        dek="An AI answers from the books, scores and reviews published here, and nothing else. It can get things wrong, so the reviews themselves are the last word."
      />

      <div className="dx-qa__log" role="log" aria-live="polite" aria-label="Questions and answers">
        {thread.map((x) => (
          <article key={x.id} className="dx-qa__x">
            <h2 className="dx-qa__q">
              <span className="dx-qa__who" aria-hidden="true">
                You asked
              </span>
              <span className="dx-sr">Question: </span>
              <span className="dx-qa__qtext">{x.question}</span>
            </h2>
            {x.status === "pending" && (
              <p className="dx-qa__wait">
                <span className="dx-qa__dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                Looking along the shelves…
              </p>
            )}
            {x.status === "done" && (
              <div className="dx-qa__a">
                <p className="dx-qa__from" aria-hidden="true">
                  The library replies
                </p>
                <div className="dx-qa__prose">
                  <AnswerText text={x.answer} />
                </div>
                <AnswerBooks site={site} slugs={x.books} />
              </div>
            )}
            {x.status === "failed" && x.failure && (
              <div className={`dx-qa__fail dx-qa__fail--${x.failure}`}>
                <p className="dx-qa__fail-title">{FAILURE_COPY[x.failure].title}</p>
                <p className="dx-qa__fail-text">{FAILURE_COPY[x.failure].text}</p>
                {x.failure === "other" && (
                  <button type="button" className="dx-ix-btn" onClick={() => send(x.question, x.id)} disabled={busy}>
                    Ask again
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      <div ref={endRef} className="dx-qa__end" />

      <section className={`dx-qa__box${thread.length ? " dx-qa__box--more" : ""}`} aria-label="Ask a question">
        <form className="dx-qa__form" onSubmit={submit}>
          <label className="dx-qa__label" htmlFor="dx-qa-input">
            {thread.length ? "Ask a follow-up" : "Your question"}
          </label>
          <div className="dx-qa__row">
            <textarea
              id="dx-qa-input"
              ref={inputRef}
              className="dx-qa__input"
              rows={2}
              maxLength={MAX_QUESTION}
              placeholder={closed === "resting" ? "Resting until tomorrow" : thread.length ? "Ask a follow-up…" : "Ask about a book, a topic, a score…"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              disabled={closed !== null}
              enterKeyHint="send"
            />
            <button type="submit" className="dx-qa__send" disabled={busy || closed !== null || !draft.trim()}>
              {busy ? "Asking…" : "Ask"}
              {!busy && <span aria-hidden="true"> →</span>}
            </button>
          </div>
          <p className="dx-qa__hint">
            {left <= 80 ? (
              <span className="dx-qa__count" aria-live="polite">
                {left} left
              </span>
            ) : (
              <span>Enter to send · Shift + Enter for a new line</span>
            )}
          </p>
        </form>
        {thread.length === 0 && starters.length > 0 && (
          <div className="dx-qa__starters">
            <h2 id="dx-qa-starters" className="dx-qa__starters-title">
              Somewhere to start
            </h2>
            <ul className="dx-ask__starters" aria-labelledby="dx-qa-starters">
              {starters.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => send(s)} disabled={closed !== null}>
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function AnswerBooks({ site, slugs }: { site: PublicSite; slugs: string[] | undefined }) {
  const books = resolveSlugs(site, slugs);
  if (!books.length) return null;
  return (
    <ul className="dx-qa__books" aria-label="Books mentioned">
      {books.map(({ book, href }) => (
        <li key={book.slug}>
          <TLink to={href} morph className="dx-qa__book">
            <Plate book={book} className="dx-plate--s" />
            <span>
              <span className="dx-qa__book-title">{book.title}</span>
              {book.authors.length > 0 && <span className="dx-qa__book-by">{byline(book.authors)}</span>}
            </span>
          </TLink>
        </li>
      ))}
    </ul>
  );
}
