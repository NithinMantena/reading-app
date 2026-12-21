// The desk header's "More" button: a disclosure that opens a short list of links. Escape or a
// click elsewhere closes it and focus returns to the button; arrow keys move between links.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

export interface MenuLink {
  to: string;
  label: string;
  end?: boolean;
  /** A link out of the desk (opens in a new tab). */
  external?: boolean;
  /** Only listed here on narrow screens, where the header has no room for it. */
  narrowOnly?: boolean;
}

/** True when the current address is this link's page (a #fragment link matches only with it). */
export function linkIsCurrent(l: MenuLink, pathname: string, hash: string): boolean {
  if (l.external) return false;
  const [path, frag] = l.to.split("#");
  if (frag) return pathname === path && hash === `#${frag}`;
  if (l.end) return pathname === path;
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function MoreMenu({ links, label = "More", children }: { links: MenuLink[]; label?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { pathname, hash } = useLocation();

  // A link was followed: close.
  useEffect(() => setOpen(false), [pathname, hash]);

  const visibleLinks = () => Array.from(panel.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []).filter((a) => a.offsetParent !== null);

  useEffect(() => {
    if (!open) return;
    visibleLinks()[0]?.focus();
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = visibleLinks();
    if (!items.length) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLAnchorElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1
      : e.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
    items[next].focus();
  };

  const current = links.filter((l) => linkIsCurrent(l, pathname, hash));
  const active = current.some((l) => !l.narrowOnly);
  const activeNarrow = current.length > 0;

  return (
    <div className="more" onKeyDown={onKeyDown}
      // Close when focus moves to something else on the page (Tab away). Safari, on iPhone and
      // Mac, doesn't focus a link or button when it is tapped or clicked, so a tap on a link in
      // the menu blurs with nothing to go to: closing then would hide the link before its click
      // lands, and the tap would do nothing. Taps elsewhere are handled by the pointerdown above.
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null;
        if (open && to && !e.currentTarget.contains(to)) setOpen(false);
      }}>
      <button ref={btn} type="button" className={`more-btn${active ? " active" : ""}${activeNarrow ? " active-narrow" : ""}`}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {label} <span aria-hidden="true" className="more-caret">▾</span>
      </button>
      <div ref={panel} id={id} className="more-panel" hidden={!open}>
        <ul>
          {links.map((l) => (
            <li key={l.to} className={l.narrowOnly ? "narrow-only" : undefined}>
              {l.external
                ? <a href={l.to} target="_blank" rel="noreferrer">{l.label} <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>
                : <Link to={l.to} className={linkIsCurrent(l, pathname, hash) ? "active" : undefined}
                    aria-current={linkIsCurrent(l, pathname, hash) ? "page" : undefined}>{l.label}</Link>}
            </li>
          ))}
        </ul>
        {children}
      </div>
    </div>
  );
}
