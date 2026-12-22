// The site editor: one page for everything visitors see on Nithin's Nightstand, with the real
// public site beside it, updated the moment anything changes. Every button saves at once; the
// preview shows the change straight away (the desk works out the site itself, with the server's
// own shaping), and the public site catches up within a few minutes.
//
// Reviews stay his own words: this page only links to the review editor and never writes text.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { HOME_SECTION_IDS, type HomeSectionId } from "@shared/publicTypes";
import { api, isConflict } from "../lib/api";
import type { Book, PublicProfileSettings } from "../lib/types";
import { invalidate } from "../lib/cache";
import { useToast } from "../components/Toast";
import { authorsText } from "../lib/format";
import { homeReviews } from "../public/lib/books";
import { homePickState } from "./homePickState";
import { publicHome } from "./publicLinks";
import { publicView, reviewQueue, reviewState } from "./publicView";
import { usePublicView } from "./usePublicView";
import { LiveFrame, type Device, type LiveFrameHandle } from "./LiveFrame";

type Section = { id: HomeSectionId; shown: boolean };

const SECTION_LABEL: Record<HomeSectionId, string> = {
  reviews: "Reviews and ratings",
  year: "The whole table (all books)",
  alltime: "Favourites of all time",
  nightstand: "Reading now and up next",
  recent: "Recently finished",
  journal: "From the journal",
  stats: "The shelf in numbers",
  ask: "Ask my library box",
};
/** Where each part sits on the public home page, for "Show me" in the preview. */
const SECTION_ANCHOR: Record<HomeSectionId, string> = {
  reviews: "nn-reviews", year: "nn-year", alltime: "nn-alltime", nightstand: "nn-nightstand",
  recent: "nn-recent", journal: "nn-journal", stats: "nn-stats", ask: "nn-ask",
};
const DEFAULT_SECTIONS: Section[] = HOME_SECTION_IDS.map((id) => ({ id, shown: true }));
const PAGES: { path: string; label: string }[] = [
  { path: "/", label: "Home" },
  { path: "/books", label: "Books" },
  { path: "/reviews", label: "Reviews" },
  { path: "/up-next", label: "Up next" },
  { path: "/journal", label: "Journal" },
];
const MAX = Number.MAX_SAFE_INTEGER;
const AUTO = "";

/** The wishlist in reading order, as the Wishlist page and the server order it. */
function wishlistOrder(books: Book[]): Book[] {
  return books
    .filter((b) => b.library_status === "want_to_read" && !b.archived_at)
    .sort((a, b) => (a.queue_rank ?? MAX) - (b.queue_rank ?? MAX) || a.created_at.localeCompare(b.created_at));
}

/** Swap two shown books in the full wishlist, leaving hidden books where they were. */
export function swapInWishlist(full: Book[], a: string, b: string): Book[] {
  const ia = full.findIndex((x) => x.id === a);
  const ib = full.findIndex((x) => x.id === b);
  if (ia < 0 || ib < 0) return full;
  const next = full.slice();
  [next[ia], next[ib]] = [next[ib], next[ia]];
  return next;
}

function useNarrow(): boolean {
  const query = "(max-width: 960px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia?.(query).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

/** One card of controls, with a button that scrolls the preview to the part it changes. */
function Panel({ id, title, hint, onShow, children }: { id: string; title: string; hint?: ReactNode; onShow?: () => void; children: ReactNode }) {
  return (
    <section className="card se-panel" aria-labelledby={`${id}-h`} id={id}>
      <div className="se-panel-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {onShow && <button type="button" className="btn sm ghost se-show" onClick={onShow}>Show in preview</button>}
      </div>
      {hint && <p className="small muted se-hint">{hint}</p>}
      {children}
    </section>
  );
}

function Cover({ book }: { book: Book }) {
  return book.cover_url ? <img className="cover-sm" src={book.cover_url} alt="" loading="lazy" /> : <span className="cover-sm" aria-hidden />;
}

export function SiteEditor() {
  const toast = useToast();
  const { books, journal, profile } = usePublicView({ journal: true, profile: true });
  const frame = useRef<LiveFrameHandle>(null);
  const [device, setDevice] = useState<Device>(() => (typeof window !== "undefined" && window.innerWidth < 1100 ? "phone" : "computer"));
  const [page, setPage] = useState("/");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  // On a phone the preview is always phone-sized (the size buttons are hidden there).
  const narrow = useNarrow();
  const topBar = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);

  // Changes not yet back from the server, laid over the desk's data so the preview moves at once.
  const [bookEdits, setBookEdits] = useState<Record<string, Partial<Book>>>({});
  const [profileEdits, setProfileEdits] = useState<Partial<PublicProfileSettings>>({});
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => (books.data?.items ?? []).map((b) => (bookEdits[b.id] ? { ...b, ...bookEdits[b.id] } : b)), [books.data, bookEdits]);
  const prof = useMemo(() => (profile.data ? { ...profile.data, ...profileEdits } : null), [profile.data, profileEdits]);
  const view = useMemo(() => (books.data ? publicView(all, journal.data?.items ?? [], prof) : null), [books.data, all, journal.data, prof]);
  const site = view?.site ?? null;
  const loaded = site !== null;

  // On a phone the title bar (with Edit / Preview) stays under the desk header, and the preview
  // fills the rest of the screen, brought into view whenever Preview is chosen.
  useLayoutEffect(() => {
    const bar = topBar.current;
    const el = pane.current;
    if (!narrow || !bar) return;
    const fit = () => {
      const header = (document.querySelector(".app-header") as HTMLElement | null)?.offsetHeight ?? 0;
      bar.style.top = `${header}px`;
      if (mode !== "preview" || !el) return;
      el.style.height = `${Math.max(360, window.innerHeight - header - bar.offsetHeight - 8)}px`;
    };
    fit();
    if (mode === "preview" && el) {
      const header = (document.querySelector(".app-header") as HTMLElement | null)?.offsetHeight ?? 0;
      const y = el.getBoundingClientRect().top + window.scrollY - header - bar.offsetHeight - 4;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: Math.max(0, y) });
    }
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      bar.style.top = "";
      if (el) el.style.height = "";
    };
  }, [narrow, mode, loaded]);

  const show = useCallback((path: string, anchor?: string) => {
    setMode("preview");
    if (page !== path) frame.current?.go(path);
    if (anchor) window.setTimeout(() => frame.current?.scrollTo(anchor), page !== path ? 450 : 0);
  }, [page]);

  // ------------------------------------------------------------ saving

  /** Save fields on several books; the preview shows them straight away. */
  const saveBooks = async (changes: { book: Book; patch: Partial<Book> }[], done: string) => {
    const ids = changes.map((c) => c.book.id);
    setBookEdits((m) => {
      const n = { ...m };
      for (const c of changes) n[c.book.id] = { ...n[c.book.id], ...c.patch };
      return n;
    });
    setBusy(true);
    try {
      for (const c of changes) {
        const live = books.data?.items.find((b) => b.id === c.book.id) ?? c.book;
        await api.books.patch(c.book.id, { ...c.patch, version: live.version });
      }
      invalidate("books");
      await books.refresh();
      toast.notify(done);
    } catch (e) {
      toast.fail(e);
      if (isConflict(e)) invalidate("books");
      await books.refresh();
    } finally {
      setBookEdits((m) => {
        const n = { ...m };
        for (const id of ids) delete n[id];
        return n;
      });
      setBusy(false);
    }
  };

  const saveProfile = async (patch: Partial<PublicProfileSettings>, done: string) => {
    setProfileEdits((p) => ({ ...p, ...patch }));
    setBusy(true);
    try {
      await api.publicProfile.patch(patch);
      invalidate("ai:profile");
      await profile.refresh();
      toast.notify(done);
    } catch (e) {
      toast.fail(e);
    } finally {
      setProfileEdits((p) => {
        const n = { ...p };
        for (const k of Object.keys(patch) as (keyof PublicProfileSettings)[]) delete n[k];
        return n;
      });
      setBusy(false);
    }
  };

  const saveWishlist = async (next: Book[], done: string) => {
    setBookEdits((m) => {
      const n = { ...m };
      next.forEach((b, i) => { n[b.id] = { ...n[b.id], queue_rank: i + 1 }; });
      return n;
    });
    setBusy(true);
    try {
      await api.books.queueOrder(next.map((b) => b.id));
      invalidate("books");
      await books.refresh();
      toast.notify(done);
    } catch (e) {
      toast.fail(e);
      await books.refresh();
    } finally {
      setBookEdits((m) => {
        const n = { ...m };
        for (const b of next) delete n[b.id];
        return n;
      });
      setBusy(false);
    }
  };

  if (books.error) return <p className="muted">Couldn't load your books. Reload to try again.</p>;
  if (!site || !view || !prof) {
    return profile.error ? <p className="muted">Couldn't load the site settings. Reload to try again.</p> : <p className="muted">Loading the editor…</p>;
  }

  return (
    <div className={`site-editor se-mode-${mode}`}>
      <div className="se-top" ref={topBar}>
        <div>
          <h1>Edit the public site</h1>
          <p className="small muted" style={{ margin: 0 }}>Every button saves straight away. The preview changes at once; visitors see it within a few minutes.</p>
        </div>
        <div className="se-switch btn-group" role="group" aria-label="Show">
          <button type="button" className={`btn sm ${mode === "edit" ? "on" : ""}`} aria-pressed={mode === "edit"} onClick={() => setMode("edit")}>Edit</button>
          <button type="button" className={`btn sm ${mode === "preview" ? "on" : ""}`} aria-pressed={mode === "preview"} onClick={() => setMode("preview")}>Preview</button>
        </div>
      </div>

      <div className="se-grid">
        <div className="se-controls stack">
          <TopPicks site={site} view={view} prof={prof} busy={busy} onSave={saveProfile} onShow={() => show("/", "nn-lead-title")} />
          <SectionOrder site={site} prof={prof} busy={busy} onSave={saveProfile} onShow={(id) => show("/", SECTION_ANCHOR[id])} />
          <Favourites all={all} busy={busy} onSave={saveBooks} onShow={() => show("/", "nn-alltime")} />
          <UpNext all={all} busy={busy} onOrder={saveWishlist} onSave={saveBooks} onShow={() => show("/", "nn-nightstand")} />
          <ReadingNow all={all} view={view} busy={busy} onSave={saveBooks} onShow={() => show("/", "nn-nightstand")} />
          <Reviews all={all} busy={busy} onSave={saveBooks} onShow={() => show("/reviews")} />
          <HiddenBooks all={all} busy={busy} onSave={saveBooks} />
          <NameAndAsk prof={prof} saved={profile.data!} busy={busy} onDraft={setProfileEdits} onSave={saveProfile} onShow={() => show("/", "nn-lead-title")} />
          <JournalPanel entries={journal.data?.items ?? []} onShow={() => show("/journal")} />
        </div>

        <div className="se-preview" ref={pane}>
          <div className="se-preview-bar">
            <div className="se-pages" role="group" aria-label="Page shown in the preview">
              {PAGES.map((p) => {
                const on = p.path === "/" ? page === "/" : page.startsWith(p.path);
                return <button key={p.path} type="button" className={`btn sm ${on ? "on" : ""}`} aria-pressed={on} onClick={() => frame.current?.go(p.path)}>{p.label}</button>;
              })}
            </div>
            <div className="row">
              <div className="btn-group se-device" role="group" aria-label="Preview size">
                <button type="button" className={`btn sm ${device === "phone" ? "on" : ""}`} aria-pressed={device === "phone"} onClick={() => setDevice("phone")}>Phone</button>
                <button type="button" className={`btn sm ${device === "computer" ? "on" : ""}`} aria-pressed={device === "computer"} onClick={() => setDevice("computer")}>Computer</button>
              </div>
              <a className="small" href={publicHome} target="_blank" rel="noreferrer">Open site ↗</a>
            </div>
          </div>
          <LiveFrame ref={frame} site={site} device={narrow ? "phone" : device} onPage={(p) => setPage(p.split("?")[0] || "/")} />
        </div>
      </div>
    </div>
  );
}

type View = NonNullable<ReturnType<typeof publicView>>;
type SaveBooks = (changes: { book: Book; patch: Partial<Book> }[], done: string) => Promise<void>;
type SaveProfile = (patch: Partial<PublicProfileSettings>, done: string) => Promise<void>;

// ------------------------------------------------------------ Top of the home page

function TopPicks({ site, view, prof, busy, onSave, onShow }: { site: View["site"]; view: View; prof: PublicProfileSettings; busy: boolean; onSave: SaveProfile; onShow: () => void }) {
  const state = useMemo(() => {
    const idBySlug = new Map<string, string>();
    for (const [id, place] of view.books) if (place.section === "books") idBySlug.set(place.slug, id);
    return homePickState(site, idBySlug, prof);
  }, [site, view, prof]);
  const { options, autoLead, autoReview, lead, review } = state;
  return (
    <Panel id="se-top" title="Top of the home page" onShow={onShow}>
      <div className="field">
        <label htmlFor="se-lead">Featured book</label>
        <select id="se-lead" value={lead.id ?? AUTO} disabled={busy} onChange={(e) => void onSave({ home_lead_book_id: e.target.value || null }, e.target.value ? "Featured book changed" : "Featured book back to automatic")}>
          <option value={AUTO}>{autoLead ? `Automatic: ${autoLead.book.title}${autoLead.reason === "best" && autoLead.year ? ` (best of ${autoLead.year})` : ""}` : "Automatic"}</option>
          {options.reading.length > 0 && <optgroup label="Reading now">{options.reading.map(({ id, book }) => <option key={id} value={id}>{book.title}</option>)}</optgroup>}
          <optgroup label="Finished">{options.finished.map(({ id, book }) => <option key={id} value={id}>{book.title}{book.rating !== null ? ` (${book.rating})` : ""}</option>)}</optgroup>
        </select>
        {lead.id && !lead.shows && <span className="hint warn">That book isn't on the public site now, so the automatic pick shows.</span>}
      </div>
      <div className="field">
        <label htmlFor="se-review">Review shown first</label>
        {options.reviews.length === 0 ? <p className="small muted" style={{ margin: 0 }}>No written reviews are published yet, so the reviews part is hidden.</p> : (
          <select id="se-review" value={review.id ?? AUTO} disabled={busy} onChange={(e) => void onSave({ home_review_book_id: e.target.value || null }, e.target.value ? "Review shown first changed" : "Back to the latest review")}>
            <option value={AUTO}>{autoReview ? `Automatic: latest (${autoReview.title})` : "Automatic: latest"}</option>
            {options.reviews.map(({ id, book }) => <option key={id} value={id}>{book.title}</option>)}
          </select>
        )}
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------ Home page order

function SectionOrder({ site, prof, busy, onSave, onShow }: { site: View["site"]; prof: PublicProfileSettings; busy: boolean; onSave: SaveProfile; onShow: (id: HomeSectionId) => void }) {
  const list: Section[] = prof.home_sections?.length ? prof.home_sections : DEFAULT_SECTIONS;
  const isDefault = list.every((s, i) => s.shown && s.id === HOME_SECTION_IDS[i]);
  const empty: Partial<Record<HomeSectionId, string>> = {
    reviews: homeReviews(site).books.length ? undefined : "nothing to show yet",
    journal: site.journal.length ? undefined : "nothing published yet",
    nightstand: site.reading_now.length || site.up_next.length ? undefined : "nothing to show yet",
    ask: site.ai_enabled ? undefined : "visitor Ask is off",
  };
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    void onSave({ home_sections: next }, `${SECTION_LABEL[list[i].id]} moved ${by < 0 ? "up" : "down"}`);
  };
  const toggle = (i: number) => {
    const next = list.map((s, k) => (k === i ? { ...s, shown: !s.shown } : s));
    void onSave({ home_sections: next }, `${SECTION_LABEL[list[i].id]} ${next[i].shown ? "shown" : "hidden"}`);
  };
  return (
    <Panel id="se-order" title="Home page order" hint="The favourites of the year always come first, with the featured book largest. Everything below it shows in this order, top to bottom.">
      <ol className="se-order">
        {list.map((s, i) => (
          <li key={s.id} className={s.shown ? "" : "is-off"}>
            <span className="se-order-n" aria-hidden>{i + 1}</span>
            <span className="se-order-name">
              <button type="button" className="linklike" onClick={() => onShow(s.id)} title="Show in preview">{SECTION_LABEL[s.id]}</button>
              {!s.shown ? <span className="small muted"> · hidden</span> : empty[s.id] ? <span className="small muted"> · {empty[s.id]}</span> : null}
            </span>
            <span className="se-order-btns">
              <button type="button" className="btn sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${SECTION_LABEL[s.id]} up`}>↑</button>
              <button type="button" className="btn sm" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${SECTION_LABEL[s.id]} down`}>↓</button>
              <button type="button" className={`btn sm se-onoff ${s.shown ? "" : "off"}`} disabled={busy} onClick={() => toggle(i)} aria-pressed={s.shown} aria-label={`${SECTION_LABEL[s.id]}: ${s.shown ? "shown, press to hide" : "hidden, press to show"}`}>
                {s.shown ? "Shown" : "Hidden"}
              </button>
            </span>
          </li>
        ))}
      </ol>
      {!isDefault && <button type="button" className="btn sm ghost" disabled={busy} onClick={() => void onSave({ home_sections: DEFAULT_SECTIONS }, "Home page back to the usual order")}>Reset to the usual order</button>}
    </Panel>
  );
}

// ------------------------------------------------------------ Favourites

function Favourites({ all, busy, onSave, onShow }: { all: Book[]; busy: boolean; onSave: SaveBooks; onShow: () => void }) {
  const finished = all.filter((b) => b.library_status === "finished" && !b.archived_at);
  const favs = finished.filter((b) => b.favorite).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title));
  const rest = finished.filter((b) => !b.favorite).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <Panel id="se-favs" title={`Favourites (${favs.length})`} onShow={onShow}
      hint="“Favourites of all time” shows these plus any book you rated 9 or 10, five at most, best first.">
      {favs.length === 0 ? <p className="small muted">No favourites yet.</p> : (
        <ul className="se-books">
          {favs.map((b) => (
            <li key={b.id}>
              <Cover book={b} />
              <span className="se-book-name"><Link to={`/desk/library/${b.id}`}>{b.title}</Link>{b.public_hidden && <span className="badge amber">Hidden</span>}</span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => void onSave([{ book: b, patch: { favorite: false } }], `${b.title} is no longer a favourite`)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="field">
        <label htmlFor="se-add-fav">Add a favourite</label>
        <select id="se-add-fav" value="" disabled={busy || rest.length === 0} onChange={(e) => {
          const b = rest.find((x) => x.id === e.target.value);
          if (b) void onSave([{ book: b, patch: { favorite: true } }], `${b.title} is now a favourite`);
        }}>
          <option value="">Choose a finished book…</option>
          {rest.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------ Up next

function UpNext({ all, busy, onOrder, onSave, onShow }: { all: Book[]; busy: boolean; onOrder: (next: Book[], done: string) => Promise<void>; onSave: SaveBooks; onShow: () => void }) {
  const full = wishlistOrder(all);
  const shown = full.filter((b) => !b.public_hidden);
  const top = shown.slice(0, 10);
  const move = (i: number, by: number) => {
    const other = shown[i + by];
    if (!other) return;
    void onOrder(swapInWishlist(full, shown[i].id, other.id), `${shown[i].title} moved ${by < 0 ? "up" : "down"}`);
  };
  return (
    <Panel id="se-next" title="The next ten" onShow={onShow}
      hint={<>The first ten books on your wishlist that aren't hidden. <Link to="/desk/wishlist">Full wishlist</Link></>}>
      {top.length === 0 ? <p className="small muted">Your wishlist is empty.</p> : (
        <ol className="se-books">
          {top.map((b, i) => (
            <li key={b.id}>
              <span className="se-order-n" aria-hidden>{i + 1}</span>
              <Cover book={b} />
              <span className="se-book-name"><Link to={`/desk/library/${b.id}`}>{b.title}</Link><span className="small muted">{authorsText(b.authors, b.author_unknown)}</span></span>
              <span className="se-order-btns">
                <button type="button" className="btn sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${b.title} up`}>↑</button>
                <button type="button" className="btn sm" disabled={busy || i === shown.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${b.title} down`}>↓</button>
                <button type="button" className="btn sm" disabled={busy} onClick={() => void onSave([{ book: b, patch: { public_hidden: true } }], `${b.title} is hidden from visitors`)}>Hide</button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------ Reading now

function ReadingNow({ all, view, busy, onSave, onShow }: { all: Book[]; view: View; busy: boolean; onSave: SaveBooks; onShow: () => void }) {
  const reading = all.filter((b) => b.library_status === "reading" && !b.archived_at && !b.public_hidden && view.books.has(b.id));
  return (
    <Panel id="se-reading" title="Reading now" onShow={onShow}>
      {reading.length === 0 ? <p className="small muted">Nothing shows as reading now.</p> : (
        <ul className="se-books">
          {reading.map((b) => (
            <li key={b.id}>
              <Cover book={b} />
              <span className="se-book-name"><Link to={`/desk/library/${b.id}`}>{b.title}</Link></span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => void onSave([{ book: b, patch: { public_hidden: true } }], `${b.title} is hidden from visitors`)}>Hide</button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------ Reviews

function Reviews({ all, busy, onSave, onShow }: { all: Book[]; busy: boolean; onSave: SaveBooks; onShow: () => void }) {
  const queue = reviewQueue(all);
  const published = queue.filter((b) => reviewState(b) === "published").length;
  const toWrite = queue.filter((b) => reviewState(b) !== "published" && !b.public_hidden && !b.review_placeholder);
  const coming = all.filter((b) => b.review_placeholder && !b.archived_at && (b.library_status === "finished" || b.library_status === "reading"));
  const [more, setMore] = useState(false);
  const list = more ? toWrite : toWrite.slice(0, 5);
  return (
    <Panel id="se-reviews" title="Reviews" onShow={onShow}
      hint={<>{published} published. You write every review yourself in the review editor. <Link to="/desk/public/reviews">All reviews</Link></>}>
      {coming.length > 0 && (
        <>
          <h3 className="se-sub">Marked “review coming”</h3>
          <ul className="se-books">
            {coming.map((b) => (
              <li key={b.id}>
                <Cover book={b} />
                <span className="se-book-name"><Link to={`/desk/library/${b.id}?review=1`}>{b.title}</Link></span>
                <button type="button" className="btn sm" disabled={busy} onClick={() => void onSave([{ book: b, patch: { review_placeholder: false } }], `Review coming turned off for ${b.title}`)}>Turn off</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="se-sub">Still to write ({toWrite.length})</h3>
      {toWrite.length === 0 ? <p className="small muted">Every finished book shown has a review.</p> : (
        <ul className="se-books">
          {list.map((b) => (
            <li key={b.id}>
              <Cover book={b} />
              <span className="se-book-name">{b.title}{reviewState(b) === "draft" && <span className="badge accent">Draft</span>}</span>
              <span className="se-order-btns">
                <button type="button" className="btn sm ghost" disabled={busy} title="Shows on the public site that your review is on its way" onClick={() => void onSave([{ book: b, patch: { review_placeholder: true } }], `${b.title} now says its review is coming`)}>Review coming</button>
                <Link className="btn sm" to={`/desk/library/${b.id}?review=1`}>{reviewState(b) === "draft" ? "Continue" : "Write"}</Link>
              </span>
            </li>
          ))}
        </ul>
      )}
      {toWrite.length > 5 && <button type="button" className="btn sm ghost" onClick={() => setMore((m) => !m)}>{more ? "Show fewer" : `Show all ${toWrite.length}`}</button>}
    </Panel>
  );
}

// ------------------------------------------------------------ Hide or show any book

function HiddenBooks({ all, busy, onSave }: { all: Book[]; busy: boolean; onSave: SaveBooks }) {
  const [q, setQ] = useState("");
  const onSite = (b: Book) => !b.archived_at && ["finished", "reading", "want_to_read"].includes(b.library_status);
  const hidden = all.filter((b) => b.public_hidden && onSite(b)).sort((a, b) => a.title.localeCompare(b.title));
  const needle = q.trim().toLowerCase();
  const found = needle ? all.filter((b) => onSite(b) && !b.public_hidden && (b.title.toLowerCase().includes(needle) || b.authors.some((a) => a.toLowerCase().includes(needle)))).slice(0, 8) : [];
  const STATUS: Record<string, string> = { finished: "Finished", reading: "Reading", want_to_read: "Wishlist" };
  return (
    <Panel id="se-hidden" title={`Hidden books (${hidden.length})`} hint="Hiding takes a book off the public site. Nothing is deleted.">
      {hidden.length > 0 && (
        <ul className="se-books">
          {hidden.map((b) => (
            <li key={b.id}>
              <Cover book={b} />
              <span className="se-book-name"><Link to={`/desk/library/${b.id}`}>{b.title}</Link><span className="small muted">{STATUS[b.library_status]}</span></span>
              <button type="button" className="btn sm primary" disabled={busy} onClick={() => void onSave([{ book: b, patch: { public_hidden: false } }], `${b.title} shows on the public site again`)}>Show</button>
            </li>
          ))}
        </ul>
      )}
      <div className="field">
        <label htmlFor="se-find">Hide another book</label>
        <input id="se-find" type="search" placeholder="Type a title or author" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {needle && (found.length === 0 ? <p className="small muted">No shown book matches.</p> : (
        <ul className="se-books">
          {found.map((b) => (
            <li key={b.id}>
              <Cover book={b} />
              <span className="se-book-name">{b.title}<span className="small muted">{STATUS[b.library_status]}</span></span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => void onSave([{ book: b, patch: { public_hidden: true } }], `${b.title} is hidden from visitors`)}>Hide</button>
            </li>
          ))}
        </ul>
      ))}
    </Panel>
  );
}

// ------------------------------------------------------------ Name, tagline, Ask

function NameAndAsk({ prof, saved, busy, onDraft, onSave, onShow }: {
  prof: PublicProfileSettings; saved: PublicProfileSettings; busy: boolean; onShow: () => void; onSave: SaveProfile;
  onDraft: (fn: (p: Partial<PublicProfileSettings>) => Partial<PublicProfileSettings>) => void;
}) {
  // Typing shows in the preview at once; Save makes it public.
  const [name, setName] = useState(saved.name);
  const [tagline, setTagline] = useState(saved.tagline);
  const [cap, setCap] = useState(saved.ai_daily_cap_usd);
  useEffect(() => setCap(saved.ai_daily_cap_usd), [saved.ai_daily_cap_usd]);
  const dirty = name.trim() !== saved.name || tagline.trim() !== saved.tagline;
  const saveCap = () => { if (!busy && cap !== saved.ai_daily_cap_usd) void onSave({ ai_daily_cap_usd: cap }, "Daily AI budget saved"); };
  const draft = (patch: { name?: string; tagline?: string }) => onDraft((p) => ({ ...p, ...patch }));
  const money = (n: number) => `$${n.toFixed(2)}`;
  return (
    <Panel id="se-name" title="Site name, tagline and Ask" onShow={onShow}>
      <div className="field">
        <label htmlFor="se-site-name">Site name</label>
        <input id="se-site-name" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); draft({ name: e.target.value }); }} />
      </div>
      <div className="field">
        <label htmlFor="se-tagline">Tagline (the line under the title on the home page)</label>
        <textarea id="se-tagline" rows={2} value={tagline} maxLength={200} onChange={(e) => { setTagline(e.target.value); draft({ tagline: e.target.value }); }} />
      </div>
      <div className="row">
        <button type="button" className="btn primary" disabled={busy || !dirty || !name.trim()} onClick={() => void onSave({ name: name.trim(), tagline: tagline.trim() }, "Name and tagline saved")}>Save name and tagline</button>
        {dirty && (
          <button type="button" className="btn ghost" disabled={busy} onClick={() => {
            setName(saved.name);
            setTagline(saved.tagline);
            onDraft((p) => { const n = { ...p }; delete n.name; delete n.tagline; return n; });
          }}>Undo</button>
        )}
        {dirty && <span className="small muted">Showing in the preview only until you save.</span>}
      </div>
      <label className="row se-check">
        <input type="checkbox" checked={prof.ai_public_enabled} disabled={busy}
          onChange={(e) => void onSave({ ai_public_enabled: e.target.checked }, e.target.checked ? "Visitors can use Ask" : "Ask is off for visitors")} />
        Let visitors ask questions about my books (the Ask page and box)
      </label>
      <div className="field">
        <label htmlFor="se-cap">Daily AI budget: {money(cap)}</label>
        <input id="se-cap" type="range" min={0} max={5} step={0.5} disabled={busy} value={cap} aria-valuetext={`${money(cap)} a day`}
          onChange={(e) => setCap(Number(e.target.value))} onPointerUp={saveCap} onKeyUp={saveCap} onBlur={saveCap} />
        <span className="hint">Shared by your questions, visitors' questions and article searches. At most $5 a day.</span>
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------ Journal

function JournalPanel({ entries, onShow }: { entries: { published_at: string | null; archived_at?: string | null }[]; onShow: () => void }) {
  const live = entries.filter((e) => !e.archived_at);
  const published = live.filter((e) => e.published_at).length;
  const drafts = live.length - published;
  return (
    <Panel id="se-journal" title="Journal" onShow={onShow}>
      <p className="small" style={{ marginTop: 0 }}>{published} published{drafts ? `, ${drafts} ${drafts === 1 ? "draft" : "drafts"}` : ""}.</p>
      <div className="row">
        <Link className="btn sm primary" to="/desk/journal/new">New entry</Link>
        <Link className="btn sm" to="/desk/journal">Open journal</Link>
      </div>
    </Panel>
  );
}
