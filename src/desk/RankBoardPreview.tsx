// TEMPORARY layout check for the score board with made-up books (no real data, no API).
// Removed once the phone layout is checked.
import { useState } from "react";
import "../styles.css";
import { ToastProvider } from "../components/Toast";
import type { Book } from "../lib/types";
import { RankScoreBoard } from "./RankScores";

const base = { authors: ["Author"], author_unknown: false, isbn: null, edition: null, topics: [], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-11-01", library_status: "finished" as const };
const olds = [10, 9, 8.5, null, 8, 9, 8.5, 8, 7, null, 8, 8.5, 7.5, 9, 8, null, 7, 8, 5, 8.5, 8, 7, 8.5, null];
const books: Book[] = olds.map((r, i) => ({ ...base, id: `p${i}`, title: i % 5 === 2 ? `Sample book ${i + 1} with a much longer title that wraps onto two lines` : `Sample book ${i + 1}`, rating: r }));
const byId = new Map(books.map((b) => [b.id, b]));

export default function RankBoardPreview() {
  const [order, setOrder] = useState(books.map((b) => b.id));
  return (
    <ToastProvider>
      <main className="content" style={{ maxWidth: 760, margin: "0 auto", padding: "1rem" }}>
        <RankScoreBoard order={order} byId={byId} saving={false} canUndo={false} initial={null}
          onMove={(f, t) => setOrder((o) => { const n = [...o]; const [x] = n.splice(f, 1); n.splice(t, 0, x); return n; })}
          onUndo={() => {}} onApplied={() => {}} />
      </main>
    </ToastProvider>
  );
}
