// Ask: a private chat about your own library (all books, notes and queue), plus the controls
// daily spending meter. The server enforces the cap; the public Ask switch lives under Public site.
import { useEffect, useRef, useState } from "react";
import { AnswerText } from "../public/components/AnswerText";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";

type Msg = { role: "user" | "assistant"; content: string; bookIds?: string[] };

const SUGGESTIONS = [
  "What should I read next from my wishlist, and why?",
  "Which finished books haven't I reviewed yet?",
  "What themes keep coming up in the books I rate highest?",
  "Which wishlist books did friends recommend?",
];

const money = (n: number) => `$${n.toFixed(2)}`;

export function DeskAsk() {
  const usage = useQuery("ai:usage", () => api.ai.usage());
  const profile = useQuery(queries.publicProfile.key, queries.publicProfile.fetch);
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
          <section className="card public-tint">
            <h3>Visitor Ask</h3>
            <p className="small" style={{ marginTop: 0 }}>
              {profile.data ? (profile.data.ai_public_enabled ? "On: visitors can ask about your published books." : "Off: visitors don't see the Ask box.") : "…"}
            </p>
            <p className="small muted" style={{ marginBottom: 0 }}>The public Ask switch, the site name and the daily budget are under <Link to="/desk/public/settings">Public site → Settings</Link>.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
