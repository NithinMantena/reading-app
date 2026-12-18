// The Today page's "To do" card: finished books waiting for their place in "Rank my books".
// Books are added through Claude (the MCP) or the desk; ranking them happens only here.
import { Link } from "react-router-dom";
import type { RankTodoResponse } from "../lib/api";
import { authorsText, fmtDate } from "../lib/format";
import type { DatePrecision } from "../lib/types";
import { rankItPath, todoCount } from "./rankTodo";

/** How many waiting books the card lists before "+N more". */
export const TODO_SHOWN = 4;

function finishedText(on: string | null, precision: string | null | undefined): string {
  if (!on) return "Finished, date unknown";
  return `Finished ${fmtDate(on, (precision as DatePrecision | null) ?? "day")}`;
}

export function RankTodoCard({ todo }: { todo: RankTodoResponse | undefined }) {
  const n = todoCount(todo);
  if (!todo || n === 0) return null;
  const head = (label: string) => (
    <div className="todo-head">
      <h2 id="todo-title">To do</h2>
      <span className="todo-count" aria-hidden="true">{n}</span>
      <span className="small muted">{label}</span>
    </div>
  );

  if (!todo.started) {
    return (
      <section className="card todo-card" aria-labelledby="todo-title">
        {head("Rank my books")}
        <div className="todo-item">
          <span className="todo-icon" aria-hidden="true">⇅</span>
          <div className="todo-text">
            <span className="todo-title">Start ranking your {todo.finished} finished books</span>
            <span className="small muted">Pick the one you got more out of, two at a time. Each book’s score comes from where it lands.</span>
          </div>
          <Link className="btn primary sm todo-go" to="/desk/rank">Start ranking</Link>
        </div>
      </section>
    );
  }

  const shown = todo.waiting.slice(0, TODO_SHOWN);
  const more = todo.waiting.length - shown.length;
  return (
    <section className="card todo-card" aria-labelledby="todo-title">
      {head(n === 1 ? "1 finished book to rank" : `${n} finished books to rank`)}
      <ul className="todo-list">
        {shown.map((b) => (
          <li key={b.id} className="todo-item">
            <Link to={`/desk/library/${b.id}`} tabIndex={-1} aria-hidden="true">
              {b.cover_url ? <img className="cover-sm" src={b.cover_url} alt="" loading="lazy" decoding="async" /> : <span className="cover-sm todo-nocover" />}
            </Link>
            <div className="todo-text">
              <Link to={`/desk/library/${b.id}`} className="todo-title">{b.title}</Link>
              <span className="small muted">{authorsText(b.authors)} · {finishedText(b.finished_on, b.finished_precision)}</span>
            </div>
            <Link className="btn primary sm todo-go" to={rankItPath(b.id)} aria-label={`Rank ${b.title}`}>Rank it</Link>
          </li>
        ))}
      </ul>
      <p className="small muted todo-foot">
        {more > 0 && <><Link to="/desk/rank">{more} more waiting</Link> · </>}
        A few quick choices between two books; its score comes from where it lands.
      </p>
    </section>
  );
}
