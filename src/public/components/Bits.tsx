// Small shared pieces: tags, the hand-drawn "New" mark, section headings, skeletons, states.
import type { ReactNode } from "react";
import { libraryUrl } from "../lib/books";
import { TLink } from "./TLink";

const TAG_TONES = ["sage", "sky", "clay"] as const;

function toneFor(topic: string): (typeof TAG_TONES)[number] {
  let n = 0;
  for (let i = 0; i < topic.length; i++) n = (n + topic.charCodeAt(i)) % 997;
  return TAG_TONES[n % TAG_TONES.length];
}

/** Topic tags; each links to the shelf filtered by that topic. */
export function Topics({ topics, link = true }: { topics: readonly string[]; link?: boolean }) {
  if (!topics.length) return null;
  return (
    <ul className="nn-tags" aria-label="Topics">
      {topics.map((t) => (
        <li key={t}>
          {link ? (
            <TLink className={`nn-tag nn-tag--${toneFor(t)}`} to={`/books?topic=${encodeURIComponent(t)}`}>
              {t}
            </TLink>
          ) : (
            <span className={`nn-tag nn-tag--${toneFor(t)}`}>{t}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A quiet way to borrow the book, on a site of its own. */
export function LibraryLink({ book }: { book: { title: string; authors: readonly string[]; isbn?: string | null } }) {
  return (
    <p className="nn-borrow">
      <a href={libraryUrl(book)} target="_blank" rel="noopener noreferrer">
        Find it in a library
        <span className="nn-sr"> (opens WorldCat in a new tab)</span>
      </a>
    </p>
  );
}

/** "New", circled by hand. The loop draws itself once; reduced motion shows it already drawn. */
export function NewMark({ label = "New", className }: { label?: string; className?: string }) {
  return (
    <span className={`nn-new${className ? ` ${className}` : ""}`}>
      <svg className="nn-new__loop" viewBox="0 0 120 64" aria-hidden="true" focusable="false" preserveAspectRatio="none">
        <path pathLength={1} d="M22 14 C 50 2, 98 6, 110 26 C 120 46, 84 60, 52 58 C 22 56, 4 44, 8 28 C 12 12, 44 6, 78 10" />
      </svg>
      <span className="nn-new__text">{label}</span>
    </span>
  );
}

export function SectionHead({ id, eyebrow, title, more, children }: { id: string; eyebrow?: string; title: string; more?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="nn-head">
      <div>
        {eyebrow && <p className="nn-eyebrow">{eyebrow}</p>}
        <h2 id={id} className="nn-h2">
          {title}
        </h2>
        {children}
      </div>
      {more && (
        <TLink className="nn-more" to={more.to}>
          {more.label}
          <Arrow />
        </TLink>
      )}
    </div>
  );
}

export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg className={`nn-arrow${back ? " nn-arrow--back" : ""}`} viewBox="0 0 20 12" width="20" height="12" aria-hidden="true" focusable="false">
      <path d="M1 6h17M13 1.5 18 6l-5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Calm placeholders shown on a cold load: shapes of the page, no spinner. */
export function PageSkeleton({ variant = "home" }: { variant?: "home" | "shelf" | "book" | "text" }) {
  const covers = (n: number) => (
    <div className="nn-sk-grid" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="nn-sk-tile">
          <div className="nn-sk nn-sk--cover" />
          <div className="nn-sk nn-sk--line" />
          <div className="nn-sk nn-sk--line nn-sk--short" />
        </div>
      ))}
    </div>
  );
  return (
    <div className="nn-wrap nn-skeleton" role="status" aria-live="polite">
      <span className="nn-sr">Opening the library…</span>
      {variant === "home" && (
        <>
          <div className="nn-sk-hero" aria-hidden="true">
            <div>
              <div className="nn-sk nn-sk--title" />
              <div className="nn-sk nn-sk--title nn-sk--short" />
              <div className="nn-sk nn-sk--line" />
              <div className="nn-sk nn-sk--line nn-sk--short" />
            </div>
            <div className="nn-sk nn-sk--cover nn-sk--big" />
          </div>
          {covers(6)}
        </>
      )}
      {variant === "shelf" && (
        <>
          <div className="nn-sk nn-sk--title nn-sk--short" aria-hidden="true" />
          {covers(12)}
        </>
      )}
      {variant === "book" && (
        <div className="nn-sk-hero" aria-hidden="true">
          <div className="nn-sk nn-sk--cover nn-sk--big" />
          <div>
            <div className="nn-sk nn-sk--title" />
            <div className="nn-sk nn-sk--line" />
            <div className="nn-sk nn-sk--line nn-sk--short" />
          </div>
        </div>
      )}
      {variant === "text" && (
        <div aria-hidden="true">
          <div className="nn-sk nn-sk--title nn-sk--short" />
          <div className="nn-sk nn-sk--line" />
          <div className="nn-sk nn-sk--line" />
          <div className="nn-sk nn-sk--line nn-sk--short" />
        </div>
      )}
    </div>
  );
}

export function LoadError({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <div className="nn-wrap nn-state" role="alert">
      <p className="nn-eyebrow">A moment, please</p>
      <h1 className="nn-state__title">The library couldn't be opened just now.</h1>
      <p className="nn-state__text">It is probably a passing network hiccup. Nothing is lost; try again in a moment.</p>
      <button type="button" className="nn-btn" onClick={onRetry} disabled={busy}>
        {busy ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
