import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { askLibrary, PublicApiError } from "../api";
import { Arrow } from "../components/Bits";
import { Cover } from "../components/Cover";
import { TLink } from "../components/TLink";
import { AnswerText } from "../components/AnswerText";
import { lastTurns, resolveSlugs, starterQuestions } from "../lib/books";
import { prefersReducedMotion } from "../lib/motion";
import { useTitle } from "../site";
import type { PublicAskTurn, PublicSite } from "../types";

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

export default function Ask({ site }: { site: PublicSite }) {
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
      <div className="nn-wrap nn-state">
        <p className="nn-eyebrow">Ask my library</p>
        <h1 className="nn-state__title">Questions are closed for now.</h1>
        <p className="nn-state__text">The assistant is switched off at the moment. The shelf and the journal are open as always.</p>
        <TLink to="/books" className="nn-btn">
          Browse the shelf
          <Arrow />
        </TLink>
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
    <div className="nn-wrap nn-ask">
      <header className="nn-pagehead">
        <p className="nn-eyebrow nn-eyebrow--accent">Ask my library</p>
        <h1 className="nn-h1">What would you like to know?</h1>
        <p className="nn-pagehead__lede">An AI answers from the books, ratings and reviews published on this site, and nothing else. It can get things wrong, so the reviews themselves are the last word.</p>
      </header>

      {thread.length === 0 && starters.length > 0 && (
        <section className="nn-ask__starters" aria-labelledby="nn-starters-title">
          <h2 id="nn-starters-title" className="nn-eyebrow">
            Somewhere to start
          </h2>
          <ul className="nn-starters nn-starters--column">
            {starters.map((s) => (
              <li key={s}>
                <button type="button" className="nn-starter" onClick={() => send(s)} disabled={closed !== null}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="nn-thread" role="log" aria-live="polite" aria-label="Questions and answers">
        {thread.map((x) => (
          <article key={x.id} className="nn-exchange">
            <h2 className="nn-exchange__q">
              <span className="nn-exchange__mark" aria-hidden="true">
                Q
              </span>
              <span className="nn-sr">Question: </span>
              {x.question}
            </h2>
            {x.status === "pending" && (
              <p className="nn-exchange__pending">
                <span className="nn-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                Looking along the shelves…
              </p>
            )}
            {x.status === "done" && (
              <div className="nn-exchange__a">
                <div className="nn-prose nn-prose--answer">
                  <AnswerText text={x.answer} />
                </div>
                <AnswerBooks site={site} slugs={x.books} />
              </div>
            )}
            {x.status === "failed" && x.failure && (
              <div className={`nn-exchange__fail nn-exchange__fail--${x.failure}`}>
                <p className="nn-exchange__fail-title">{FAILURE_COPY[x.failure].title}</p>
                <p className="nn-exchange__fail-text">{FAILURE_COPY[x.failure].text}</p>
                {x.failure === "other" && (
                  <button type="button" className="nn-btn nn-btn--quiet" onClick={() => send(x.question, x.id)} disabled={busy}>
                    Ask again
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      <div ref={endRef} className="nn-ask__end" />

      <form className="nn-composer" onSubmit={submit}>
        <label className="nn-sr" htmlFor="nn-ask-input">
          Your question
        </label>
        <textarea
          id="nn-ask-input"
          ref={inputRef}
          className="nn-composer__input"
          rows={1}
          maxLength={MAX_QUESTION}
          placeholder={closed === "resting" ? "Resting until tomorrow" : thread.length ? "Ask a follow-up…" : "Ask about a book, a topic, a rating…"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          disabled={closed !== null}
          enterKeyHint="send"
        />
        {left <= 80 && (
          <span className="nn-composer__count" aria-live="polite">
            {left} left
          </span>
        )}
        <button type="submit" className="nn-btn nn-composer__send" disabled={busy || closed !== null || !draft.trim()}>
          {busy ? "Asking…" : "Ask"}
          {!busy && <Arrow />}
        </button>
      </form>
    </div>
  );
}

function AnswerBooks({ site, slugs }: { site: PublicSite; slugs: string[] | undefined }) {
  const books = resolveSlugs(site, slugs);
  if (!books.length) return null;
  return (
    <ul className="nn-answerbooks" aria-label="Books mentioned">
      {books.map(({ book, href }) => (
        <li key={book.slug}>
          <TLink to={href} morph className="nn-bookchip">
            <span className="nn-bookchip__cover">
              <Cover book={book} decorative tilt={false} />
            </span>
            <span className="nn-bookchip__text">
              <span className="nn-bookchip__title">{book.title}</span>
            </span>
          </TLink>
        </li>
      ))}
    </ul>
  );
}
