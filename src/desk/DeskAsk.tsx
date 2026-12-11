// Ask: a private chat about your own library (all books, notes and queue), plus the controls
// for the public Ask box and the daily spending cap. The server enforces the cap; this page shows it.
import { useEffect, useRef, useState } from "react";
import { AnswerText } from "../public/components/AnswerText";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { PublicProfileSettings } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { useToast } from "../components/Toast";

type Msg = { role: "user" | "assistant"; content: string; bookIds?: string[] };

const SUGGESTIONS = [
  "What should I read next from my wishlist, and why?",
  "Which finished books haven't I reviewed yet?",
  "What themes keep coming up in the books I rate highest?",
  "Which wishlist books did friends recommend?",
];

const money = (n: number) => `$${n.toFixed(2)}`;

export function DeskAsk() {
  const toast = useToast();
  const usage = useQuery("ai:usage", () => api.ai.usage());
  const profile = useQuery("ai:profile", () => api.publicProfile.get());
  const books = useQuery(queries.books.key, queries.books.fetch).data?.items ?? [];
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  const u = usage.data;
  const left = u ? Math.max(0, u.cap_usd - u.spent_usd) : null;
  const capped = u ? u.spent_usd >= u.cap_usd : false;

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    const history = msgs.slice(-8).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: text }]);
    setQ("");
    setBusy(true);
    try {
      const res = await api.ai.ask(text, history);
      setMsgs((m) => [...m, { role: "assistant", content: res.answer, bookIds: res.book_ids }]);
    } catch (e) {
      const status = (e as { status?: number }).status;
      const msg = status === 429 ? "Today's AI budget is used up. It resets at midnight." : e instanceof Error ? e.message : "Something went wrong.";
      setMsgs((m) => [...m, { role: "assistant", content: msg }]);
    } finally {
      setBusy(false);
      invalidate("ai:usage");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ask</h1>
          <p>Ask about your own library, including private notes and the full wishlist. Nothing here is shown publicly.</p>
        </div>
      </div>

      <div className="ask-layout">
        <section className="card ask-chat" aria-label="Chat">
          <div className="ask-log" aria-live="polite">
            {msgs.length === 0 && (
              <div className="ask-empty">
                <p className="muted">Try one of these:</p>
                <div className="ask-suggest">
                  {SUGGESTIONS.map((s) => <button key={s} className="btn sm" onClick={() => void ask(s)} disabled={busy || capped}>{s}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`ask-msg ${m.role}`}>
                <div className="ask-bubble">{m.role === "assistant" ? <AnswerText text={m.content} /> : <p>{m.content}</p>}</div>
                {m.bookIds && m.bookIds.length > 0 && (
                  <div className="ask-books">
                    {m.bookIds.map((id) => {
                      const b = books.find((x) => x.id === id);
                      return b ? <Link key={id} to={`/desk/library/${id}`} className="ask-book">{b.title}</Link> : null;
                    })}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="ask-msg assistant"><div className="ask-bubble muted">Thinking…</div></div>}
            <div ref={endRef} />
          </div>
          <form className="ask-form" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
            <label htmlFor="desk-ask" className="sr-only">Your question</label>
            <textarea id="desk-ask" rows={2} value={q} maxLength={1000} placeholder={capped ? "Today's budget is used up" : "Ask about your books…"}
              disabled={capped}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(q); } }} />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="small muted">Enter to send, Shift+Enter for a new line.</span>
              <div className="row">
                {msgs.length > 0 && <button type="button" className="btn ghost sm" onClick={() => setMsgs([])}>Clear</button>}
                <button className="btn primary" disabled={busy || capped || !q.trim()}>Ask</button>
              </div>
            </div>
          </form>
        </section>

        <aside className="stack">
          <section className="card">
            <h3>Today's AI spending</h3>
            {!u ? <p className="muted small">Loading…</p> : (
              <>
                <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={u.cap_usd} aria-valuenow={u.spent_usd} aria-label="Spent today">
                  <span style={{ width: `${Math.min(100, u.cap_usd ? (u.spent_usd / u.cap_usd) * 100 : 100)}%` }} />
                </div>
                <p className="small">{money(u.spent_usd)} of {money(u.cap_usd)} used{left !== null && ` · ${money(left)} left`}</p>
                <p className="small muted">{u.questions.desk} questions here, {u.questions.public} from visitors and {u.discovery_runs ?? 0} article searches today. They share this budget, which resets at midnight ({u.time_zone}).</p>
              </>
            )}
          </section>
          {profile.data && <PublicSettings initial={profile.data} onSaved={() => { void profile.refresh(); invalidate("ai:usage"); toast.notify("Saved"); }} />}
        </aside>
      </div>
    </>
  );
}

function PublicSettings({ initial, onSaved }: { initial: PublicProfileSettings; onSaved: () => void }) {
  const toast = useToast();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setS(initial), [initial]);
  const dirty = JSON.stringify(s) !== JSON.stringify(initial);
  const save = async () => {
    setBusy(true);
    try {
      await api.publicProfile.patch({ name: s.name.trim(), tagline: s.tagline.trim(), ai_daily_cap_usd: s.ai_daily_cap_usd, ai_public_enabled: s.ai_public_enabled });
      onSaved();
    } catch (e) { toast.fail(e); } finally { setBusy(false); }
  };
  return (
    <section className="card stack">
      <h3>Public site</h3>
      <div className="field">
        <label htmlFor="pp-name">Site name</label>
        <input id="pp-name" value={s.name} maxLength={80} onChange={(e) => setS({ ...s, name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="pp-tag">Tagline</label>
        <input id="pp-tag" value={s.tagline} maxLength={200} onChange={(e) => setS({ ...s, tagline: e.target.value })} />
      </div>
      <label className="row small">
        <input type="checkbox" checked={s.ai_public_enabled} onChange={(e) => setS({ ...s, ai_public_enabled: e.target.checked })} />
        Let visitors use Ask (answers come only from published books)
      </label>
      <div className="field">
        <label htmlFor="pp-cap">Daily AI budget: {money(s.ai_daily_cap_usd)}</label>
        <input id="pp-cap" type="range" min={0} max={5} step={0.5} aria-valuetext={money(s.ai_daily_cap_usd) + " a day"} value={s.ai_daily_cap_usd} onChange={(e) => setS({ ...s, ai_daily_cap_usd: Number(e.target.value) })} />
        <span className="hint">Covers all AI in the app: your questions, visitors' questions and article searches. It can't go above $5 a day.</span>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!dirty || busy} onClick={() => void save()}>Save</button>
      </div>
    </section>
  );
}
