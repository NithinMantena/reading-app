import type { CSSProperties } from "react";

/**
 * The Nithin's Nightstand mark: three books on a shelf that spell an N.
 * Two upright spines are the stems, the book leaning between them is the diagonal.
 *
 * Drawn on a 64 x 64 grid. Stems and shelf take `currentColor`; the leaning book takes
 * `--nn-logo-accent`, then the page's `--accent`, then the brand terracotta.
 * Under about 40px the spine bands blur, so the plain variant (heavier strokes, no bands) is used.
 * The same artwork lives in public/favicon.svg and docs/logo/.
 */

const DETAILED = {
  left: "M7.5 12.85Q7.5 13 7.65 13L17.35 13Q17.5 13 17.5 12.85L17.5 8.9Q17.5 8 16.6 8L8.4 8Q7.5 8 7.5 8.9ZM7.5 15.45Q7.5 15.6 7.65 15.6L17.35 15.6Q17.5 15.6 17.5 15.45L17.5 14.15Q17.5 14 17.35 14L7.65 14Q7.5 14 7.5 14.15ZM7.5 44.85Q7.5 45 7.65 45L17.35 45Q17.5 45 17.5 44.85L17.5 16.75Q17.5 16.6 17.35 16.6L7.65 16.6Q7.5 16.6 7.5 16.75ZM7.5 51.1Q7.5 52 8.4 52L16.6 52Q17.5 52 17.5 51.1L17.5 46.15Q17.5 46 17.35 46L7.65 46Q7.5 46 7.5 46.15Z",
  right: "M46.5 16.85Q46.5 17 46.65 17L56.35 17Q56.5 17 56.5 16.85L56.5 8.9Q56.5 8 55.6 8L47.4 8Q46.5 8 46.5 8.9ZM46.5 42.25Q46.5 42.4 46.65 42.4L56.35 42.4Q56.5 42.4 56.5 42.25L56.5 18.15Q56.5 18 56.35 18L46.65 18Q46.5 18 46.5 18.15ZM46.5 44.85Q46.5 45 46.65 45L56.35 45Q56.5 45 56.5 44.85L56.5 43.55Q56.5 43.4 56.35 43.4L46.65 43.4Q46.5 43.4 46.5 43.55ZM46.5 51.1Q46.5 52 47.4 52L55.6 52Q56.5 52 56.5 51.1L56.5 46.15Q56.5 46 56.35 46L46.65 46Q46.5 46 46.5 46.15Z",
  shelf: "M3 53.6Q3 52 4.6 52L59.4 52Q61 52 61 53.6L61 55.4Q61 57 59.4 57L4.6 57Q3 57 3 55.4Z",
  lean: "M20.38 17.64Q20.45 17.78 20.58 17.71L28.27 13.64Q28.4 13.57 28.33 13.44L25.88 8.8Q25.46 8 24.66 8.42L18.3 11.79Q17.5 12.21 17.92 13ZM33.85 43.12Q33.92 43.25 34.05 43.18L41.74 39.11Q41.87 39.04 41.8 38.91L28.94 14.59Q28.87 14.45 28.74 14.52L21.05 18.59Q20.91 18.66 20.98 18.79ZM35.06 45.41Q35.13 45.55 35.26 45.48L42.95 41.41Q43.09 41.34 43.02 41.21L42.41 40.06Q42.34 39.92 42.21 40L34.52 44.06Q34.38 44.13 34.45 44.27ZM38.12 51.2Q38.54 52 39.34 51.58L45.7 48.21Q46.5 47.79 46.08 47L43.62 42.36Q43.55 42.22 43.42 42.29L35.73 46.36Q35.6 46.43 35.67 46.56Z",
};

const PLAIN = {
  left: "M6.5 51.4Q6.5 52 7.1 52L16.4 52Q17 52 17 51.4L17 8.6Q17 8 16.4 8L7.1 8Q6.5 8 6.5 8.6Z",
  right: "M47 51.4Q47 52 47.6 52L56.9 52Q57.5 52 57.5 51.4L57.5 8.6Q57.5 8 56.9 8L47.6 8Q47 8 47 8.6Z",
  shelf: "M2 53.6Q2 52 3.6 52L60.4 52Q62 52 62 53.6L62 56.4Q62 58 60.4 58L3.6 58Q2 58 2 56.4Z",
  lean: "M38.39 51.47Q38.68 52 39.2 51.71L46.47 47.71Q47 47.42 46.71 46.9L25.61 8.53Q25.32 8 24.8 8.29L17.53 12.29Q17 12.58 17.29 13.1Z",
};

const ACCENT = "var(--nn-logo-accent, var(--accent, #a4432a))";

export function Logo({
  size = 24,
  detailed = size >= 40,
  title,
  className,
  style,
}: {
  /** Rendered width and height in CSS pixels. */
  size?: number;
  /** Spine bands on the books. Defaults to on from 40px up. */
  detailed?: boolean;
  /** Accessible name. Leave out when the mark sits next to the written name. */
  title?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const d = detailed ? DETAILED : PLAIN;
  return (
    <svg
      className={className ? `nn-logo ${className}` : "nn-logo"}
      style={style}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path fill="currentColor" d={d.left + d.right + d.shelf} />
      <path className="nn-logo__lean" fill={ACCENT} d={d.lean} />
    </svg>
  );
}
