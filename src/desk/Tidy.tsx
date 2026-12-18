// "Tidy details": books that are missing a cover or topics, with Open Library suggestions the
// owner picks from. Nothing changes until the owner presses Save on a book.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { Book, BookLookup } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { useToast } from "../components/Toast";
import { Badge, Empty, LoadError } from "../components/ui";
import { authorsText } from "../lib/format";
import type { PublicPlace } from "./publicView";
import { BookPublicLink, usePublicView } from "./usePublicView";
import { isbnCover, suggestTopics, tidyCandidates, tidyCounts, type TidyFilter } from "./tidy";

const PAGE = 12;
const STATUS: Record<string, string> = { finished: "Finished", reading: "Reading", want_to_read: "Wishlist" };

function coverToSave(url: string): string {
  return url.replace(/\?default=false$/, "");
}

function TidyRow({ book, place, onSaved }: { book: Book; place?: PublicPlace; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [found, setFound] = useState<BookLookup | null>(null);
  const [looking, setLooking] = useState(false);
  const [cover, setCover] = useState<string | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [topics, setTopics] = useState<string[]>(book.topics ?? []);
  const [extra, setExtra] = useState("");
  const [saving, setSaving] = useState(false);

  const find = async () => {
    setLooking(true);
    try {
      const title = book.title.split(":")[0].trim();
      setFound(await api.books.lookup({ title, author: book.authors[0], isbn: book.isbn ?? undefined }));
    } catch (e) {
      toast.fail(e);
    } finally {
      setLooking(false);
    }
  };

  const covers = useMemo(() => {
    const list: string[] = [];
    const add = (u: string | null | undefined) => {
      if (u && !list.includes(u) && u !== book.cover_url) list.push(u);
    };
    add(isbnCover(book.isbn));
    for (const c of found?.candidates ?? []) add(c.cover_url);
    return list.filter((u) => !broken.has(u)).slice(0, 6);
  }, [found, book.isbn, book.cover_url, broken]);

  const offered = useMemo(() => {
    if (!found) return [];
    const subjects = found.candidates.flatMap((c) => c.subjects);
    return suggestTopics(subjects, found.topics_in_use.map((t) => t.topic), topics);
  }, [found, topics]);

  const changed = cover !== null || topics.join("|") !== (book.topics ?? []).join("|");

  const toggle = (t: string) => setTopics((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  const addExtra = () => {
    const t = extra.trim();
    if (t && !topics.some((x) => x.toLowerCase() === t.toLowerCase())) setTopics([...topics, t]);
    setExtra("");
  };

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = { version: book.version };
      if (cover !== null) body.cover_url = coverToSave(cover);
      if (topics.join("|") !== (book.topics ?? []).join("|")) body.topics = topics;
      await api.books.patch(book.id, body);
      toast.notify(`Saved ${book.title}`);
      invalidate("books");
      await onSaved();
    } catch (e) {
      toast.fail(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="tidy-row">
      <span className="tidy-cover">{book.cover_url ? <img src={book.cover_url} alt="" loading="lazy" /> : <span className="tidy-nocover">No cover</span>}</span>
      <div className="tidy-main">
        <div className="tidy-head">
          <Link to={`/desk/library/${book.id}`} className="tidy-title">{book.title}</Link>
          <Badge>{STATUS[book.library_status] ?? book.library_status}</Badge>
          <BookPublicLink place={place} />
        </div>
        <p className="small muted">{authorsText(book.authors, book.author_unknown)}{book.isbn ? ` · ISBN ${book.isbn}` : ""}</p>
        {(book.topics ?? []).length > 0 && !found && <p className="small">Topics: {book.topics.join(", ")}</p>}

        {!found ? (
          <button className="btn ghost sm" onClick={() => void find()} disabled={looking}>{looking ? "Looking…" : "Find on Open Library"}</button>
        ) : (
          <div className="tidy-found">
            {found.lookup === "unavailable" && <p className="small muted">Open Library didn't answer. Try again in a minute.</p>}
            <fieldset className="tidy-covers">
              <legend className="small">Cover</legend>
              {covers.length === 0 ? <p className="small muted">No other covers found.</p> : (
                <div className="tidy-cover-list">
                  {covers.map((u, i) => (
                    <label key={u} className={`tidy-cover-pick ${cover === u ? "picked" : ""}`}>
                      <input type="radio" name={`cover-${book.id}`} checked={cover === u} onChange={() => setCover(u)} />
                      <img src={u} alt={`Cover option ${i + 1}`} loading="lazy"
                        onLoad={(e) => { if (e.currentTarget.naturalWidth < 8) setBroken((s) => new Set(s).add(u)); }}
                        onError={() => setBroken((s) => new Set(s).add(u))} />
                    </label>
                  ))}
                  {cover !== null && <button type="button" className="btn ghost sm" onClick={() => setCover(null)}>Keep current</button>}
                </div>
              )}
            </fieldset>
            <fieldset className="tidy-topics">
              <legend className="small">Topics</legend>
              <div className="tidy-chips">
                {topics.map((t) => (
                  <button key={t} type="button" className="chip on" aria-pressed="true" onClick={() => toggle(t)}>{t} ×</button>
                ))}
                {offered.map((t) => (
                  <button key={t} type="button" className="chip" aria-pressed="false" onClick={() => toggle(t)}>+ {t}</button>
                ))}
              </div>
              <div className="row tidy-extra">
                <label className="sr-only" htmlFor={`topic-${book.id}`}>Add your own topic</label>
                <input id={`topic-${book.id}`} value={extra} placeholder="Your own topic" onChange={(e) => setExtra(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
                <button type="button" className="btn ghost sm" onClick={addExtra} disabled={!extra.trim()}>Add</button>
              </div>
            </fieldset>
            <div className="row">
              <button className="btn sm" onClick={() => void save()} disabled={!changed || saving}>{saving ? "Saving…" : "Save"}</button>
              <button className="btn ghost sm" onClick={() => { setFound(null); setCover(null); setTopics(book.topics ?? []); }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

export function Tidy() {
  const { data, error, refresh } = useQuery(queries.books.key, queries.books.fetch);
  const { view: pub } = usePublicView();
  const books = useMemo(() => data?.items ?? [], [data]);
  const [filter, setFilter] = useState<TidyFilter>("cover");
  const [limit, setLimit] = useState(PAGE);
  const counts = useMemo(() => tidyCounts(books), [books]);
  const list = useMemo(() => tidyCandidates(books, filter), [books, filter]);
  const refreshAll = async () => { await refresh(); };

  const tabs: { key: TidyFilter; label: string; n: number }[] = [
    { key: "cover", label: "No cover", n: counts.cover },
    { key: "topics", label: "No topics", n: counts.topics },
    { key: "all", label: "All books", n: counts.all },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tidy details</h1>
          <p>Fill in covers and topics from Open Library. You pick what to keep; nothing changes until you press Save. Use “All books” to replace a wrong cover.</p>
        </div>
      </div>
      <div className="row tidy-tabs" role="group" aria-label="Which books">
        {tabs.map((t) => (
          <button key={t.key} className={`btn sm ${filter === t.key ? "" : "ghost"}`} aria-pressed={filter === t.key}
            onClick={() => { setFilter(t.key); setLimit(PAGE); }}>
            {t.label} ({t.n})
          </button>
        ))}
      </div>
      {!data ? (error ? <LoadError what="your books" error={error} onRetry={refresh} /> : <p className="muted">Loading…</p>) : list.length === 0 ? (
        <Empty title="Nothing to tidy here">Every book in this list has what it needs.</Empty>
      ) : (
        <>
          <ul className="tidy-list">
            {list.slice(0, limit).map((b) => <TidyRow key={`${b.id}-${b.version}`} book={b} place={pub?.books.get(b.id)} onSaved={refreshAll} />)}
          </ul>
          {list.length > limit && <button className="btn ghost" onClick={() => setLimit(limit + PAGE)}>Show more ({list.length - limit} left)</button>}
        </>
      )}
    </>
  );
}
