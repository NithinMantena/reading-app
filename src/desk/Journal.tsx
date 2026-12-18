// Journal: short notes and essays. Drafts stay private; a published entry appears on the public journal.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import type { JournalEntry } from "../lib/types";
import { useQuery, invalidate, setCached } from "../lib/cache";
import { queries } from "../lib/queries";
import { useToast } from "../components/Toast";
import { Badge, Empty, LoadError } from "../components/ui";
import { fmtDate } from "../lib/format";
import { openJournalPreview, publicJournalEntryUrl, publicJournalSlugUrl } from "./publicLinks";
import { publicView } from "./publicView";
import { JournalPublicLink } from "./usePublicView";
import { useDraftBackup } from "../lib/useDraftBackup";
import { useLeaveGuard } from "../lib/leaveGuard";
import { DraftRestore } from "../components/DraftRestore";

type EntryDraft = { title: string; body: string; bookId: string };
const sameEntry = (a: EntryDraft, b: EntryDraft) => a.title === b.title && a.body === b.body && a.bookId === b.bookId;
const EMPTY_ENTRY: EntryDraft = { title: "", body: "", bookId: "" };

const listKey = (archived: boolean) => (archived ? "journal:archived" : queries.journal.key);

export function JournalList() {
  const [archived, setArchived] = useState(false);
  const { data, error, refresh } = useQuery(listKey(archived), () => api.journal.listAll(archived));
  const books = useQuery(queries.books.key, queries.books.fetch).data?.items ?? [];
  const titleOf = (id: string | null) => (id ? books.find((b) => b.id === id)?.title : undefined);
  // Exact public slugs for published entries (archived entries are never public).
  const slugs = useMemo(() => (data && !archived ? publicView([], data.items).journal : new Map<string, string>()), [data, archived]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Journal</h1>
          <p>Notes and short essays for the public journal. Drafts stay private until you publish them.</p>
        </div>
        <div className="row">
          <button className="btn ghost sm" onClick={() => setArchived((a) => !a)}>{archived ? "Show current" : "Show archived"}</button>
          <Link className="btn primary" to="/desk/journal/new">New entry</Link>
        </div>
      </div>
      {!data ? (error ? <LoadError what="the journal" error={error} onRetry={refresh} /> : <p className="muted">Loading…</p>) : data.items.length === 0 ? (
        <Empty title={archived ? "No archived entries" : "No journal entries yet"}>
          {archived ? null : <>Write about a book, an idea, or what you're reading this month.</>}
        </Empty>
      ) : (
        <ul className="journal-list">
          {data.items.map((e) => (
            <li key={e.id} className="card journal-item">
              <Link to={`/desk/journal/${e.id}`} className="journal-item-title">{e.title || "Untitled"}</Link>
              <div className="row small muted">
                <span>{fmtDate(e.published_at ?? e.created_at)}</span>
                {e.published_at ? <Badge tone="green">Published</Badge> : <Badge>Draft</Badge>}
                {titleOf(e.book_id) && <span>· {titleOf(e.book_id)}</span>}
                <JournalPublicLink slug={slugs.get(e.id)} />
              </div>
              {e.body && <p className="journal-item-excerpt">{e.body.slice(0, 220)}{e.body.length > 220 ? "…" : ""}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** One editor per entry: moving from one entry straight to another starts afresh. */
export function JournalEditor() {
  const { id } = useParams();
  return <EntryEditor key={id ?? "new"} id={id} />;
}

function EntryEditor({ id }: { id: string | undefined }) {
  const isNew = !id || id === "new";
  const nav = useNavigate();
  const toast = useToast();
  const { data: entry, error, refresh } = useQuery(isNew ? null : `journal:entry:${id}`, () => api.journal.get(id!));
  const books = useQuery(queries.books.key, queries.books.fetch).data?.items ?? [];
  const active = useQuery(queries.journal.key, queries.journal.fetch).data?.items;
  const publicSlug = useMemo(() => (active && id ? publicView([], active).journal.get(id) : undefined), [active, id]);
  const bookOptions = useMemo(() => books.filter((b) => !b.archived_at).sort((a, b) => a.title.localeCompare(b.title)), [books]);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [bookId, setBookId] = useState<string>("");
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (entry && entry.version !== loadedVersion) {
      setTitle(entry.title);
      setBody(entry.body ?? "");
      setBookId(entry.book_id ?? "");
      setLoadedVersion(entry.version);
    }
  }, [entry, loadedVersion]);

  const dirty = isNew ? title.trim() !== "" || body.trim() !== "" : !!entry && (title !== entry.title || body !== (entry.body ?? "") || bookId !== (entry.book_id ?? ""));
  // Unsaved text survives a closed tab or a wrong tap, and leaving asks first. A new entry's
  // draft is kept under "new" until its first save.
  const savedEntry: EntryDraft | null = isNew ? EMPTY_ENTRY : entry ? { title: entry.title, body: entry.body ?? "", bookId: entry.book_id ?? "" } : null;
  const backup = useDraftBackup({
    kind: "journal", id: isNew ? "new" : entry && entry.version === loadedVersion ? entry.id : null,
    value: { title, body, bookId }, saved: savedEntry, dirty, equals: sameEntry,
  });
  useLeaveGuard(dirty);
  const restore = () => {
    const v = backup.accept();
    if (!v) return;
    setTitle(v.title);
    setBody(v.body);
    setBookId(v.bookId);
  };
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  const save = async (extra: Record<string, unknown> = {}, done?: string) => {
    if (!title.trim()) { toast.notify("Give the entry a title first."); return; }
    setBusy(true);
    const sentTitle = title;
    const sentBody = body;
    try {
      const fields = { title: title.trim(), body, book_id: bookId || null, ...extra };
      let saved: JournalEntry;
      if (isNew) {
        saved = await api.journal.create(fields);
        backup.clear();
        invalidate("journal");
        // The entry's own page opens with the saved copy at once, not "Loading…".
        setCached(`journal:entry:${saved.id}`, saved);
        nav(`/desk/journal/${saved.id}`, { replace: true });
      } else {
        saved = await api.journal.patch(entry!.id, { ...fields, version: entry!.version });
        // Anything typed while the save was on its way stays: only text that is exactly what
        // was sent takes the saved (trimmed) version, and the reload below won't overwrite it.
        setTitle((t) => (t === sentTitle ? saved.title : t));
        setBody((b) => (b === sentBody ? saved.body ?? "" : b));
        setLoadedVersion(saved.version);
        backup.clear();
        invalidate("journal");
        await refresh();
      }
      if (done) toast.notify(done);
    } catch (e) {
      toast.fail(e);
    } finally {
      setBusy(false);
    }
  };

  const archive = async (on: boolean) => {
    if (!entry) return;
    setBusy(true);
    try {
      await api.journal.patch(entry.id, { archived: on, version: entry.version });
      invalidate("journal");
      if (on) nav("/desk/journal"); else await refresh();
    } catch (e) { toast.fail(e); } finally { setBusy(false); }
  };

  if (!isNew && !entry) {
    return error ? (
      <>
        <p className="small"><Link to="/desk/journal">← Journal</Link></p>
        <LoadError what="this journal entry" error={error} onRetry={refresh} />
      </>
    ) : <p className="muted">Loading…</p>;
  }
  const published = !!entry?.published_at;

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/desk/journal" className="small">← Journal</Link>
          <h1>{isNew ? "New entry" : "Edit entry"}</h1>
        </div>
        <div className="row">
          {published ? <Badge tone="green">Published {fmtDate(entry!.published_at)}</Badge> : !isNew && <Badge>Draft</Badge>}
          {published && !entry!.archived_at && <a className="btn ghost sm" href={publicSlug ? publicJournalSlugUrl(publicSlug) : publicJournalEntryUrl(entry!.title)} target="_blank" rel="noreferrer">View on public site ↗</a>}
        </div>
      </div>
      <div className="card journal-editor">
        <DraftRestore offer={backup.offer} what="entry" onRestore={restore} onDiscard={backup.dismiss} />
        <div className="field">
          <label htmlFor="j-title">Title</label>
          <input id="j-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} placeholder="What's this about?" />
        </div>
        <div className="field">
          <label htmlFor="j-book">About a book (optional)</label>
          <select id="j-book" value={bookId} onChange={(e) => setBookId(e.target.value)}>
            <option value="">No book</option>
            {bookOptions.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="j-body">Entry <span className="muted small">({words} words)</span></label>
          <textarea id="j-body" className="journal-body" value={body} onChange={(e) => setBody(e.target.value)} rows={16} maxLength={40000} placeholder="Write in your own words. Blank lines start a new paragraph." />
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="row">
            <button className="btn" disabled={busy || (!dirty && !isNew)} onClick={() => void save({}, isNew ? "Draft saved" : "Saved")}>{isNew ? "Save draft" : "Save changes"}</button>
            {!published ? (
              <button className="btn primary" disabled={busy} onClick={() => void save({ published: true }, "Published to your public journal")}>Publish</button>
            ) : (
              <button className="btn" disabled={busy} onClick={() => void save({ published: false }, "Unpublished; it's a draft again")}>Unpublish</button>
            )}
            <button className="btn ghost" disabled={!title.trim()} title="Opens the public page in a new tab with this text. Nothing is saved or published."
              onClick={() => openJournalPreview({ title, body, published_at: entry?.published_at ?? null }, books.find((b) => b.id === bookId) ?? null)}>
              Preview ↗
            </button>
          </div>
          {!isNew && (entry!.archived_at
            ? <button className="btn ghost sm" disabled={busy} onClick={() => void archive(false)}>Restore</button>
            : <button className="btn ghost sm" disabled={busy} onClick={() => void archive(true)}>Archive</button>)}
        </div>
      </div>
    </>
  );
}
