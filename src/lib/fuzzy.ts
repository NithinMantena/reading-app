// Forgiving search for the quick-jump palette: "snowbal", "tsb" (initials), "garcia" for
// "García Márquez" and "chip miller" (title word + author) all find their book. Pure, so it
// can be unit tested; fast enough to run over a few thousand items on every keystroke.

/** Lower case, accents removed, curly quotes straightened. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .toLowerCase();
}

const isBoundary = (text: string, i: number) => i === 0 || /[\s\-_:;,./()'"!?&]/.test(text[i - 1]);

/**
 * How well one search word matches a text (both already normalized): higher is better, null is
 * no match. A whole-word or word-start substring beats a substring inside a word, which beats
 * letters found in order (best when they start words: "tsb" for "the snowball").
 */
export function scoreWord(word: string, text: string): number | null {
  if (!word) return 0;
  const at = text.indexOf(word);
  if (at >= 0) {
    // Prefer the earliest match that starts a word.
    let best = at;
    for (let i = at; i >= 0 && i < text.length; i = text.indexOf(word, i + 1)) {
      if (isBoundary(text, i)) { best = i; break; }
    }
    const startsWord = isBoundary(text, best);
    const endsWord = best + word.length === text.length || isBoundary(text, best + word.length);
    return 100 + (startsWord ? 40 : 0) + (startsWord && endsWord ? 20 : 0) + (best === 0 ? 15 : 0) - Math.min(best, 30) * 0.5 + word.length;
  }
  // Letters in order. Each letter at a word start or right after the previous one scores well;
  // gaps cost a little. Very scattered matches are rejected.
  let score = 0;
  let prev = -1;
  let gaps = 0;
  for (const ch of word) {
    // Prefer the next occurrence that starts a word, if there is one before the text ends.
    let i = text.indexOf(ch, prev + 1);
    if (i < 0) return null;
    if (i !== prev + 1 && !isBoundary(text, i)) {
      for (let j = text.indexOf(ch, i + 1); j >= 0; j = text.indexOf(ch, j + 1)) {
        if (isBoundary(text, j)) { i = j; break; }
      }
    }
    if (isBoundary(text, i)) score += 8;
    else if (i === prev + 1) score += 5;
    else { score += 1; gaps += 1; }
    prev = i;
  }
  if (gaps > Math.max(1, Math.floor(word.length / 2))) return null;
  return score;
}

export interface Field {
  text: string;
  /** Weight for matches in this field (title 1, author 0.8, …). */
  weight?: number;
}

/**
 * Score an item with several fields against a query of one or more words. Every word must
 * match some field; the item's score is the sum of each word's best field score.
 */
export function scoreItem(query: string, fields: Field[]): number | null {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const texts = fields.map((f) => ({ text: normalize(f.text), weight: f.weight ?? 1 }));
  let total = 0;
  for (const w of words) {
    let best: number | null = null;
    for (const f of texts) {
      const s = scoreWord(w, f.text);
      if (s !== null && (best === null || s * f.weight > best)) best = s * f.weight;
    }
    if (best === null) return null;
    total += best;
  }
  // The whole query found as written in one field (a phrase) is the strongest signal.
  const phrase = normalize(query).trim();
  if (words.length > 1 && texts.some((f) => f.text.includes(phrase))) total += 60;
  return total;
}

/** The best matches first, at most `limit`. Ties keep the input order. */
export function rank<T>(query: string, items: T[], fields: (item: T) => Field[], limit = 50): T[] {
  const scored: { item: T; score: number; i: number }[] = [];
  items.forEach((item, i) => {
    const score = scoreItem(query, fields(item));
    if (score !== null) scored.push({ item, score, i });
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, limit).map((s) => s.item);
}
