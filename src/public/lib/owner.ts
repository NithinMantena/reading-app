// Owner shortcuts. When the owner has signed in to the desk in this browser, Supabase leaves a
// session key in localStorage; its presence (never its contents) is the only thing read here.
// Seeing an "Edit in desk" link grants nothing: the desk itself still checks the session.

const SESSION_KEY = /^sb-.+-auth-token$/;

/** True when a desk session key exists in the given storage. Never throws. */
export function hasDeskSession(storage?: Pick<Storage, "length" | "key"> | null): boolean {
  try {
    const store = storage === undefined ? (typeof localStorage === "undefined" ? null : localStorage) : storage;
    if (!store) return false;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key && SESSION_KEY.test(key)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export type DeskTarget = { kind: "books" | "up-next" | "journal"; slug: string } | { kind: "public" };

/** The desk address for a public page. Always a full page load; the desk has its own styles. */
export function deskHref(target: DeskTarget, base: string = import.meta.env.BASE_URL): string {
  const root = base.endsWith("/") ? base : `${base}/`;
  if (target.kind === "public") return `${root}desk/public`;
  return `${root}desk/find/${target.kind}/${encodeURIComponent(target.slug)}`;
}
