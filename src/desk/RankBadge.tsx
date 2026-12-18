// The count on the "Rank my books" nav item: how many finished books wait for a place.
// Rendered once in the desk header, so it also keeps the to-do list fresh: on load, when the
// tab comes back into view (a book finished through Claude meanwhile) and every few minutes.
import { useEffect } from "react";
import { todoCount, useRankTodo } from "./rankTodo";

const POLL_MS = 5 * 60 * 1000;

export function RankBadge() {
  const { data, refresh } = useRankTodo();
  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    const onVisible = () => { if (visible()) void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [refresh]);
  const n = todoCount(data);
  if (!n) return null;
  const label = data?.started === false ? "ranking not started" : `${n} ${n === 1 ? "book" : "books"} to rank`;
  return (
    <span className="nav-badge" title={label}>
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">, {label}</span>
    </span>
  );
}
