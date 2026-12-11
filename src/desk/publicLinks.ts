// Links from the desk to the public site. Full page loads, so the desk's styles never leak
// into the public pages. The slug mirrors the server's; if two books share a title the public
// page for the second one gets "-2", so this is a best guess for the rare duplicate.
import { slugify, splitTitle } from "@shared/publicSite";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export const publicHome = `${BASE}/`;
export const publicBookUrl = (title: string, upNext = false) =>
  `${BASE}/${upNext ? "up-next" : "books"}/${slugify(splitTitle(title).title)}`;
export const publicJournalUrl = `${BASE}/journal`;

/** A published journal entry's public page (same slug rule as the public payload). */
export function publicJournalEntryUrl(title: string): string {
  return `${BASE}/journal/${slugify(title)}`;
}
