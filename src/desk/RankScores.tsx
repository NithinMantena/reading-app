// Scores on his new scale (Dec 11, 2026): the forced ranking becomes the rating, 5 to 10 in
// half points centred on 7.5. This panel previews the scores, lets him move the cut points,
// and writes them only when he presses Apply. The server recomputes from the saved ranking,
// saves every rating it replaces, and refuses if the ranking changed since the preview.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiClientError } from "../lib/api";
import type { RankScoresResponse } from "../lib/types";
import { useToast } from "../components/Toast";
import {
  checkCounts, countsFromShares, DEFAULT_SHARES, meanScore, nudgeCount, scoreAt, SCORE_TIERS, TIER_MEANING,
} from "@shared/rankScores";
import { fmt } from "./rankConsistency";

export interface RankScoresProps {
  /** The ranked book ids, best first, as the desk shows them now. */
  order: string[];
  /** True while a ranking change is still being saved. */
  saving: boolean;
  /** Called after scores are written, so the page can reload ratings. */
  onApplied: () => void;
}

const signed = (x: number) => (x > 0 ? `+${fmt(x)}` : fmt(x));

export function RankScores({ order, saving, onApplied }: RankScoresProps) {
  const toast = useToast();
  const [data, setData] = useState<RankScoresResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const orderKey = order.join(",");

  const load = useCallback(async () => {
    try {
      const d = await api.ranking.scores();
      setData(d);
      setError(null);
      const n = d.proposal?.n ?? 0;
      const applied = d.scoring && !checkCounts(d.scoring.counts, n) ? d.scoring.counts : null;
      setCounts((prev) => (prev && !checkCounts(prev, n) ? prev : applied ?? countsFromShares(n, d.scoring?.shares ?? DEFAULT_SHARES)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the scores");
    }
  }, []);

  // Reload once each ranking change has been saved.
  useEffect(() => {
    if (saving) return;
    const t = window.setTimeout(() => void load(), 300);
    return () => window.clearTimeout(t);
  }, [orderKey, saving, load]);

  const proposal = data?.proposal ?? null;
  const n = proposal?.n ?? 0;
  const valid = counts !== null && !checkCounts(counts, n);
  const rows = useMemo(() => {
    if (!proposal || !counts || !valid) return [];
    return proposal.books.map((b) => ({ ...b, proposed: scoreAt(b.rank - 1, counts) }));
  }, [proposal, counts, valid]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const changes = rows.filter((r) => r.rating !== r.proposed).length;
  const unrated = rows.filter((r) => r.original_rating === null).length;

  if (error) return <section className="card"><h2>Scores on your new scale</h2><p className="small">Couldn’t load the scores: {error}</p></section>;
  if (!data || !proposal || !counts) return null;
  if (!data.complete) return null;

  const suggested = countsFromShares(n, data.scoring?.shares ?? DEFAULT_SHARES);
  const isSuggested = counts.every((c, k) => c === suggested[k]);

  const apply = async () => {
    if (!valid || data.ranking_version === null) return;
    const msg = `Set ${changes} ${changes === 1 ? "rating" : "ratings"} from your ranking? Your public site will show the new scores. Every rating that changes is saved first, so the originals are kept.`;
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      const res = await api.ranking.applyScores({ counts, ranking_version: data.ranking_version });
      toast.notify(`${res.changed} ${res.changed === 1 ? "rating" : "ratings"} set from your ranking`);
      onApplied();
      await load();
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 409) {
        toast.notify("Your ranking changed since this preview, so the scores were refreshed. Check them and apply again.");
        await load();
      } else toast.fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card rank-scores" aria-labelledby="rank-scores">
      <h2 id="rank-scores">Scores on your new scale</h2>
      <p className="small muted">
        Your ranking sets each book’s score, from 10 down to 5 in half points, centred on 7.5. The table says how many books land at each score;
        move a cut point with − and +. Nothing changes until you press Apply.
      </p>
      {data.scoring && (
        <p className="small rank-note">
          Scores applied {new Date(data.scoring.applied_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.
          A book you place in your ranking from now on gets its score from where it lands.
        </p>
      )}

      <table className="rank-tiers">
        <thead><tr><th scope="col">Score</th><th scope="col">Books</th><th scope="col"><span className="sr-only">Change</span></th><th scope="col">Meaning</th></tr></thead>
        <tbody>
          {SCORE_TIERS.map((score, k) => (
            <tr key={score}>
              <td className="rank-tier-score">{fmt(score)}</td>
              <td className="rank-tier-count">{counts[k]}</td>
              <td className="rank-tier-btns">
                <button type="button" className="btn ghost sm" aria-label={`One fewer book at ${fmt(score)}`} disabled={counts[k] === 0 || busy} onClick={() => setCounts(nudgeCount(counts, k, -1))}>−</button>
                <button type="button" className="btn ghost sm" aria-label={`One more book at ${fmt(score)}`} disabled={busy} onClick={() => setCounts(nudgeCount(counts, k, 1))}>+</button>
              </td>
              <td className="small muted">{TIER_MEANING[score] ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">
        Average score <strong>{fmt(Math.round((meanScore(counts) ?? 0) * 100) / 100)}</strong> across {n} books.
        {!isSuggested && <> <button type="button" className="btn ghost sm" onClick={() => setCounts(suggested)}>Reset cut points</button></>}
      </p>

      <h3>Biggest disagreements with your old ratings</h3>
      <p className="small muted">Books whose old rating is furthest from where you ranked them, measured against your own old ratings so the change of scale doesn’t count.</p>
      {proposal.discrepancies.length === 0 ? <p className="small muted">None: your old ratings follow your ranking.</p> : (
        <ul className="rank-flags">
          {proposal.discrepancies.map((d) => (
            <li key={d.id} className="rank-flag">
              <div className="spread">
                <span><span className="rank-num">#{d.rank}</span> <Link to={`/desk/library/${d.id}`}>{d.title}</Link></span>
                <span className="small">Old rating <strong>{d.original_rating === null ? "none" : fmt(d.original_rating)}</strong> · new score <strong>{fmt(byId.get(d.id)?.proposed ?? d.proposed)}</strong></span>
              </div>
              {d.reason && <p className="small muted" style={{ margin: "0.2rem 0" }}>{d.reason}.</p>}
            </li>
          ))}
        </ul>
      )}

      <details className="rank-score-list">
        <summary>Every book’s new score ({changes} {changes === 1 ? "change" : "changes"}{unrated ? `, ${unrated} not rated before` : ""})</summary>
        <ol className="rank-list">
          {rows.map((r) => (
            <li key={r.id} className="rank-row">
              <span className="rank-num">{r.rank}</span>
              <span className="rank-row-main"><Link to={`/desk/library/${r.id}`} className="rank-row-title">{r.title}</Link></span>
              <span className="small rank-row-rating">
                {r.original_rating === null ? "No old rating" : `Old ${fmt(r.original_rating)}`}
                {r.rating !== null && r.rating !== r.original_rating ? ` · now ${fmt(r.rating)}` : ""}
                {" → "}<strong>{fmt(r.proposed)}</strong>
                {r.rating !== null && r.rating !== r.proposed ? <span className="muted"> ({signed(r.proposed - r.rating)})</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </details>

      <div className="row" style={{ marginTop: "0.75rem" }}>
        <button type="button" className="btn primary" disabled={!valid || changes === 0 || busy || saving} onClick={() => void apply()}>
          {busy ? "Applying…" : changes === 0 ? "Scores match your ranking" : data.scoring ? `Re-score ${changes} ${changes === 1 ? "book" : "books"} from my ranking` : `Apply ${changes} ${changes === 1 ? "score" : "scores"}`}
        </button>
      </div>
    </section>
  );
}
