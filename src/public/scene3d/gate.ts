// Whether a review's 3D scene is shown. This small file stays with the review page; the scene
// and the 3D library are only fetched when this says yes.

/**
 * Flip to true to show scenes to every visitor. While false a scene appears only when the address
 * asks for it: ?scene=1, or ?scene-t=<seconds> to hold it at one moment.
 */
export const SCENES_PUBLIC = false;

export interface SceneRequest {
  /** ?scene-t=<seconds>: show the scene frozen at that moment. */
  seek: number | null;
}

/** What the address asks for, or null when the scene should not appear. ?scene=0 always turns it off. */
export function sceneRequest(search: string = typeof window === "undefined" ? "" : window.location.search): SceneRequest | null {
  const query = new URLSearchParams(search);
  const flag = query.get("scene");
  if (flag === "0" || flag === "off") return null;
  const raw = query.get("scene-t");
  const at = raw === null || raw.trim() === "" ? NaN : Number(raw);
  const seek = Number.isFinite(at) ? Math.max(0, at) : null;
  if (!SCENES_PUBLIC && flag === null && seek === null) return null;
  return { seek };
}
