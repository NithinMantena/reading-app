import { createElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { observeReveal } from "../lib/motion";

type RevealKind = "rise" | "fade" | "unfold";

interface RevealProps {
  as?: keyof JSX.IntrinsicElements;
  kind?: RevealKind;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  [attr: `data-${string}`]: string | undefined;
  id?: string;
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

/**
 * Shows its children when they scroll into view. Elements that arrive together are staggered.
 * With reduced motion (or no IntersectionObserver) the content is simply there.
 */
export function Reveal({ as = "div", kind = "rise", className, style, children, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeReveal(el, (delay) => setShown(delay));
  }, []);

  const cls = ["nn-reveal", `nn-reveal--${kind}`, shown !== null ? "is-in" : "", className ?? ""].filter(Boolean).join(" ");
  const merged = shown ? ({ ...style, "--d": `${shown}ms` } as CSSProperties) : style;
  return createElement(as, { ...rest, ref, className: cls, style: merged }, children);
}
