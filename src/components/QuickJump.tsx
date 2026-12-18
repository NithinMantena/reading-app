// Quick jump: ⌘K / Ctrl+K (or "/" when not typing) opens a search box that goes straight to any
// book, journal entry or desk page. Also opened by the search button in the header, for phones.
// Uses the lists the desk already holds in its cache, so results appear as you type.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "../lib/cache";
import { queries } from "../lib/queries";
import { rank, type Field } from "../lib/fuzzy";
import { confirmLeave } from "../lib/leaveGuard";
import { authorsText, LIBRARY_STATUS_LABEL } from "../lib/format";

export interface JumpItem {
  id: string;
  kind: "page" | "book" | "journal";
  title: string;
  sub?: string;
  to: string;
  keywords?: string;
}

/** Every desk page, with other words he might type for it. */
export const JUMP_PAGES: JumpItem[] = [
  { id: "p:today", kind: "page", title: "Today", to: "/desk", keywords: "home desk start" },
  { id: "p:library", kind: "page", title: "Library", to: "/desk/library", keywords: "books all" },
  { id: "p:add-book", kind: "page", title: "Add a book", to: "/desk/library?add=1", keywords: "new book" },
  { id: "p:wishlist", kind: "page", title: "Wishlist", to: "/desk/wishlist", keywords: "want to read next ten order up next" },
  { id: "p:wish-add", kind: "page", title: "Add a book to the wishlist", to: "/desk/wishlist?add=1", keywords: "new want to read" },
  { id: "p:articles", kind: "page", title: "Articles", to: "/desk/queue", keywords: "reading queue papers essays saved links" },
  { id: "p:article-add", kind: "page", title: "Save an article", to: "/desk/queue?add=1", keywords: "link url reading queue" },
  { id: "p:discover", kind: "page", title: "Discover", to: "/desk/discover", keywords: "recommendations shelves daily weekly" },
  { id: "p:rank", kind: "page", title: "Rank my books", to: "/desk/rank", keywords: "ranking scores ratings compare" },
  { id: "p:journal", kind: "page", title: "Journal", to: "/desk/journal", keywords: "notes essays" },
  { id: "p:journal-new", kind: "page", title: "New journal entry", to: "/desk/journal/new", keywords: "write note essay" },
  { id: "p:public", kind: "page", title: "Public site overview", to: "/desk/public", keywords: "nightstand visitors" },
  { id: "p:reviews", kind: "page", title: "Reviews", to: "/desk/public/reviews", keywords: "public write review" },
  { id: "p:featured", kind: "page", title: "Featured books", to: "/desk/public/featured", keywords: "favourites favorites public" },
  { id: "p:shows", kind: "page", title: "What shows on the public site", to: "/desk/public/shows", keywords: "hide visible public" },
  { id: "p:pub-settings", kind: "page", title: "Public site settings", to: "/desk/public/settings", keywords: "name tagline ask" },
  { id: "p:ask", kind: "page", title: "Ask", to: "/desk/ask", keywords: "chat ai question" },
  { id: "p:tidy", kind: "page", title: "Tidy details", to: "/desk/tidy", keywords: "covers topics missing" },
  { id: "p:prefs", kind: "page", title: "Preferences", to: "/desk/preferences", keywords: "settings interests time zone export import tokens" },
  { id: "p:models", kind: "page", title: "AI models", to: "/desk/preferences#ai-models", keywords: "settings keys provider" },
];

const fieldsOf = (it: JumpItem): Field[] => [
  { text: it.title, weight: 1 },
  ...(it.sub ? [{ text: it.sub, weight: it.kind === "book" ? 0.85 : 0.5 }] : []),
  ...(it.keywords ? [{ text: it.keywords, weight: 0.6 }] : []),
];

const KIND_LABEL: Record<JumpItem["kind"], string> = { page: "Page", book: "Book", journal: "Journal" };

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

export function QuickJump() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();

  // Only read the lists while open; they are normally already cached, so this is instant.
  const books = useQuery(open ? queries.books.key : null, queries.books.fetch, { revalidateOnMount: false }).data?.items;
  const journal = useQuery(open ? queries.journal.key : null, queries.journal.fetch, { revalidateOnMount: false }).data?.items;

  const items = useMemo<JumpItem[]>(() => {
    const out: JumpItem[] = [...JUMP_PAGES];
    for (const b of books ?? []) {
      out.push({ id: `b:${b.id}`, kind: "book", title: b.title, sub: `${authorsText(b.authors, b.author_unknown)} · ${LIBRARY_STATUS_LABEL[b.library_status]}`, to: `/desk/library/${b.id}` });
    }
    for (const e of journal ?? []) {
      out.push({ id: `j:${e.id}`, kind: "journal", title: e.title || "Untitled", sub: e.published_at ? "Published" : "Draft", to: `/desk/journal/${e.id}` });
    }
    return out;
  }, [books, journal]);

  const results = useMemo(() => {
    if (!q.trim()) {
      // Nothing typed: the main pages, then the books touched most recently.
      const recent = items.filter((i) => i.kind === "book").slice(0, 6);
      return [...JUMP_PAGES.filter((p) => ["p:today", "p:library", "p:wishlist", "p:articles", "p:rank", "p:journal"].includes(p.id)), ...recent];
    }
    // Author and status are matched for books, but "Draft"/"Published" only describe entries.
    return rank(q, items, (it) => (it.kind === "journal" ? [{ text: it.title }] : fieldsOf(it)), 40);
  }, [q, items]);

  useEffect(() => setActive(0), [q]);

  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    setQ("");
    setActive(0);
    setOpen(true);
  }, []);
  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) hide(); else show();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target) && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, hide]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
    }
    if (!open && d.open) {
      d.close();
      // Back to where he was (unless a jump took him to another page).
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    }
  }, [open]);

  // Keep the highlighted result in view while moving with the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (it: JumpItem | undefined) => {
    if (!it) return;
    if (!confirmLeave()) return;
    opener.current = null;
    setOpen(false);
    navigate(it.to);
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); setActive(Math.max(0, results.length - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(results[active]); }
  };

  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  return (
    <>
      <button type="button" className="btn ghost sm jump-open" onClick={show} aria-label="Jump to a book or page" aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <span className="jump-open-text">Jump to…</span>
        <kbd className="jump-open-kbd">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <dialog ref={dialog} className="jump" aria-label="Jump to" onClose={hide}
        onCancel={(e) => { e.preventDefault(); hide(); }}
        onClick={(e) => { if (e.target === dialog.current) hide(); }}>
        {open && (
          <div className="jump-box" onKeyDown={onKeyDown}>
            <div className="jump-field">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <input ref={input} type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to a book, journal entry or page…"
                role="combobox" aria-expanded="true" aria-controls="jump-list" aria-autocomplete="list" aria-label="Jump to"
                aria-activedescendant={results[active] ? `jump-opt-${active}` : undefined} autoComplete="off" spellCheck={false} enterKeyHint="go" />
              <button type="button" className="btn ghost sm jump-close" onClick={hide} aria-label="Close">Esc</button>
            </div>
            <ul id="jump-list" ref={listRef} role="listbox" aria-label="Results" className="jump-list">
              {results.length === 0 ? (
                <li className="jump-empty" role="presentation">{books ? `Nothing matches “${q}”.` : "Loading your books…"}</li>
              ) : results.map((it, i) => (
                <li key={it.id} id={`jump-opt-${i}`} data-i={i} role="option" aria-selected={i === active}
                  className={`jump-opt${i === active ? " on" : ""}`} onMouseMove={() => { if (i !== active) setActive(i); }} onClick={() => go(it)}>
                  <span className={`jump-kind ${it.kind}`}>{KIND_LABEL[it.kind]}</span>
                  <span className="jump-text">
                    <span className="jump-title">{it.title}</span>
                    {it.sub && <span className="jump-sub">{it.sub}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <p className="jump-foot" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>Esc</kbd> to close</p>
          </div>
        )}
      </dialog>
    </>
  );
}
