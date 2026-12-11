import { useState } from "react";
import { deskHref, hasDeskSession, type DeskTarget } from "../lib/owner";

/**
 * A small "Edit in desk" link that only the owner ever sees: it renders nothing unless this
 * browser holds a desk session. A plain link, so the desk loads as its own page.
 */
export function OwnerLink({ target, label = "Edit in desk", className }: { target: DeskTarget; label?: string; className?: string }) {
  const [owner] = useState(() => hasDeskSession());
  if (!owner) return null;
  return (
    <a className={`nn-owner${className ? ` ${className}` : ""}`} href={deskHref(target)}>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M2.5 13.5l.8-3.2 7.4-7.4 2.4 2.4-7.4 7.4-3.2.8zM9.6 4l2.4 2.4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </a>
  );
}
