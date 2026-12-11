import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatRating } from "../lib/books";
import { observeReveal } from "../lib/motion";

/**
 * The big rating: the numeral fills with ink from the baseline up and an ink stroke runs along
 * a ten-point scale. Both are plain transforms; with reduced motion they are simply filled.
 */
export function Rating({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inked, setInked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeReveal(el, () => setInked(true));
  }, []);

  const text = formatRating(value);
  const fill = Math.max(0, Math.min(1, value / 10));
  return (
    <div ref={ref} className={`nn-rating${inked ? " is-inked" : ""}`} role="img" aria-label={`Rated ${text} out of 10`} style={{ "--fill": fill } as CSSProperties}>
      <span className="nn-rating__num" aria-hidden="true">
        <span className="nn-rating__ghost">{text}</span>
        <span className="nn-rating__ink">
          <span>{text}</span>
        </span>
      </span>
      <span className="nn-rating__side" aria-hidden="true">
        <span className="nn-rating__of">out of 10</span>
        <span className="nn-rating__scale">
          <span className="nn-rating__stroke-wrap">
            <span className="nn-rating__stroke" />
          </span>
        </span>
      </span>
    </div>
  );
}

/** A small rating for cards and lists: numeral only. */
export function RatingMark({ value, className }: { value: number; className?: string }) {
  const text = formatRating(value);
  return (
    <span className={`nn-mark${className ? ` ${className}` : ""}`}>
      <span className="nn-sr">Rated </span>
      <span className="nn-mark__num">{text}</span>
      <span className="nn-sr"> out of 10</span>
    </span>
  );
}

/**
 * A rating with a little ceremony: the numeral, then ten ink dots that fill one after another
 * when it scrolls into view. A half point leaves its dot half inked. Still when motion is reduced.
 */
export function RatingPips({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [inked, setInked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeReveal(el, () => setInked(true));
  }, []);
  const text = formatRating(value);
  const v = Math.max(0, Math.min(10, value));
  return (
    <span ref={ref} className={`nn-pips${inked ? " is-inked" : ""}${className ? ` ${className}` : ""}`} role="img" aria-label={`Rated ${text} out of 10`}>
      <span className="nn-pips__num" aria-hidden="true">
        {text}
      </span>
      <span className="nn-pips__dots" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => {
          const part = Math.max(0, Math.min(1, v - i));
          return (
            <span key={i} className="nn-pips__dot" style={{ "--i": i } as CSSProperties}>
              {part > 0 && <span className={`nn-pips__ink${part < 0.75 ? " nn-pips__ink--half" : ""}`} />}
            </span>
          );
        })}
      </span>
    </span>
  );
}
