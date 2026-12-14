// Whether the home page cameo (Mini Nithin's entrance) runs. This small file stays in the main
// bundle; the cameo itself is only fetched when this says yes.

/**
 * Flip to true to show the cameo to every visitor of the home page.
 * While false it appears only when the address asks for it: ?mini=1 or ?mini-t=<seconds>.
 * Now true: every home page visit gets it (once per session; ?mini=0 turns it off).
 */
export const CAMEO_PUBLIC = true;

export interface CameoRequest {
  /** ?mini-t=<seconds>: show the sequence frozen at that moment. */
  seek: number | null;
  /** ?mini=1: play the whole sequence even if it has already played this session. */
  replay: boolean;
  /** ?mini=seen: show him as on a later visit, already on the card. */
  seen: boolean;
}

/** What the address asks for, or null when the cameo should not appear. ?mini=0 always turns it off. */
export function cameoRequest(search: string = typeof window === "undefined" ? "" : window.location.search): CameoRequest | null {
  const query = new URLSearchParams(search);
  const flag = query.get("mini");
  if (flag === "0" || flag === "off") return null;
  const raw = query.get("mini-t");
  const at = raw === null || raw.trim() === "" ? NaN : Number(raw);
  const seek = Number.isFinite(at) ? Math.max(0, at) : null;
  if (!CAMEO_PUBLIC && flag === null && seek === null) return null;
  return { seek, replay: flag !== null && flag !== "seen", seen: flag === "seen" };
}
