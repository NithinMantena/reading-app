import { draftTime } from "../lib/drafts";
import type { DraftOffer } from "../lib/drafts";

/**
 * "Restore unsaved draft from today at 3:42 PM?" shown above an editor that has one. `floating`
 * pins it to the bottom of the screen, for an editor far down a long page (the review panel).
 */
export function DraftRestore<T>({ offer, onRestore, onDiscard, what = "draft", floating = false }: {
  offer: DraftOffer<T> | null;
  onRestore: () => void;
  onDiscard: () => void;
  what?: string;
  floating?: boolean;
}) {
  if (!offer) return null;
  return (
    <div className={`notice info draft-restore${floating ? " floating" : ""}`} role="region" aria-label="Unsaved draft">
      <span>Restore unsaved {what} from {draftTime(offer.at)}?</span>
      <span className="row">
        <button type="button" className="btn sm primary" onClick={onRestore}>Restore</button>
        <button type="button" className="btn sm ghost" onClick={onDiscard}>Discard</button>
      </span>
    </div>
  );
}
