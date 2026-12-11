// Public site settings: name, tagline, the visitor Ask switch and the shared daily AI budget.
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { PublicProfileSettings } from "../lib/types";
import { useToast } from "../components/Toast";

const money = (n: number) => `$${n.toFixed(2)}`;

export function PublicSettings({ initial, onSaved }: { initial: PublicProfileSettings; onSaved: () => void }) {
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
      <h3>Site name and visitor Ask</h3>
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
