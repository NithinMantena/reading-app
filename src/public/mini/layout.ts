// Where the home page cameo happens, worked out from the measured page. Pure arithmetic on
// rectangles (viewport coordinates, as getBoundingClientRect gives them), so it can be tested.
import { SHOULDER_X, SHOULDER_Y } from "./rig";
import { TRAP_HALF, type Stage } from "./timeline";

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Measured {
  /** Width of the window, without its scrollbar, and how far the page is scrolled. */
  vw: number;
  scrollX: number;
  scrollY: number;
  /** The sticky header and, in it, the logo with the site name and the links. */
  header: Box;
  brand: Box;
  nav: Box | null;
  /** The masthead (the content column at the top of the lead) and the double rule under it. */
  mast: Box;
  rule: Box;
  /** The lead book's title text and its cover, when there is a lead book. */
  title: Box | null;
  book: Box | null;
  /** The latest review's card, and the text in it he points at. */
  card: Box;
  aim: Box | null;
  /** Above the card: where the section heading's text ends and where the "All reviews" link starts. */
  headEnd: number | null;
  moreStart: number | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const width = (b: Box | null): number => (b ? b.right - b.left : 0);

/** The stage in document pixels, and where along the card's top border he lands (a fraction of its width). */
export function planStage(m: Measured): { stage: Stage; landAt: number } {
  // He fits inside the header while he walks, and is drawn larger once he is down on the card.
  const unit = clamp((m.header.bottom - m.header.top - 5) / 100, 0.4, 0.58);
  const unitCard = clamp(0.58 + m.vw * 0.00028, 0.68, 0.92);

  // The trapdoor goes next to the lead title: just past its end on a wide page, where the header
  // above is empty; about three fifths of the way across on a narrow one. It keeps inside the
  // content column and, on a wide page, clear of the book cover below and the links above.
  const wide = m.vw >= 900;
  const half = TRAP_HALF * unit;
  const reach = (TRAP_HALF + 15) * unit;
  let trapX = wide && width(m.title) > 0 ? m.title!.right + 46 : m.vw * 0.62;
  let hi = Math.min(m.mast.right, m.vw) - half - 10;
  if (wide) {
    if (width(m.book) > 0) hi = Math.min(hi, m.book!.left - half - 24);
    if (width(m.nav) > 0) hi = Math.min(hi, m.nav!.left - half - 16);
  }
  let spawnX = Math.max(m.brand.right + 38 * unit, 26 * unit);
  trapX = clamp(trapX, Math.min(spawnX + reach + 70, hi), hi);
  // Where the menu reaches over the place he would walk, he stays out of the header altogether, and
  // hangs from the far end of the rule, where the tagline leaves him room (front-table.css).
  const dropIn = width(m.nav) > 0 && m.nav!.left < trapX + half;
  if (dropIn) trapX = hi;
  // Always leave him a few steps to walk.
  if (trapX - reach - spawnX < 60) spawnX = Math.max(26 * unit, trapX - reach - 60);

  // He lands between the section's heading and its "All reviews" link when there is room, and
  // far enough to one side of the review's title that pointing at it reads as pointing.
  const card = m.card;
  const cardWidth = width(card);
  const body = 26 * unitCard;
  // Beside the heading or the link he keeps clear of his whole figure (arms akimbo), not just
  // his body, with a little air: on a phone the heading's last letter is right next to him.
  const reachSide = 34 * unitCard + 6;
  const min = card.left + body + 8;
  const max = Math.max(min, card.right - body - 8);
  const headEnd = m.headEnd ?? card.left;
  const moreStart = m.moreStart ?? card.right;
  let from = Math.max(min, headEnd + reachSide);
  let to = Math.min(max, moreStart - reachSide);
  let clear = true;
  if (to < from) {
    // No clear stretch: split the difference if he nearly fits, otherwise anywhere on the card.
    clear = false;
    if (moreStart - headEnd > body) from = to = clamp((headEnd + moreStart) / 2, min, max);
    else {
      from = min;
      to = max;
    }
  }
  let landX = clamp(card.left + cardWidth * (clear ? 0.62 : 0.58), from, to);
  const tx = width(m.aim) > 0 ? m.aim!.left + Math.min(width(m.aim) * 0.5, 90) : card.left + cardWidth * 0.3;
  const ty = width(m.aim) > 0 ? (m.aim!.top + m.aim!.bottom) / 2 : (card.top + card.bottom) / 2;
  if (Math.abs(tx - landX) < 56) {
    // Too nearly underfoot to point at: step to one side of it, if the border allows.
    const options = [tx - 70, tx + 70].filter((x) => x >= from && x <= to).sort((a, b) => Math.abs(a - landX) - Math.abs(b - landX));
    if (options.length) landX = options[0];
  }
  const aimSide: -1 | 1 = tx >= landX ? 1 : -1;
  const dx = Math.max(8, Math.abs(tx - landX) - SHOULDER_X * unitCard);
  const dy = ty - (card.top + SHOULDER_Y * unitCard);

  return {
    stage: {
      unit,
      unitCard,
      floorY: m.scrollY + m.header.bottom,
      spawnX: m.scrollX + spawnX,
      trapX: m.scrollX + trapX,
      ruleY: m.scrollY + m.rule.top + 0.5,
      landX: m.scrollX + landX,
      landY: m.scrollY + card.top + 1.5,
      aimSide,
      aimDrop: (Math.atan2(dy, dx) * 180) / Math.PI,
      fallFrom: null,
      dropIn,
    },
    landAt: cardWidth > 0 ? (landX - card.left) / cardWidth : 0.6,
  };
}
