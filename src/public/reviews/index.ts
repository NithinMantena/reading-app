// The review design registry: which books have a review page designed just for them.
//
// HOW TO ADD THE NEXT BESPOKE REVIEW DESIGN
//   1. Make a folder next to this file named after the book's slug, e.g. reviews/the-outsiders/.
//   2. In its index.tsx, default-export a component that takes ReviewDesignProps ({ book, site })
//      and renders the whole page: its own hero, palette and animation. Import its stylesheet
//      there so the CSS ships only with that page. Use the shared pieces from ./parts
//      (ReviewEssay, ReviewStatus, ReviewLinks) so the review's words, the placeholder label and
//      the links back behave the same everywhere. chip-war/ is the worked example.
//   3. Optionally export `LeadFlourish` from the same module: a small, quick, decorative motif
//      the home page shows beside the book when it is the lead story.
//   4. Add one line to DESIGNS below: "the-slug": () => import("./the-slug").
// Books that are not listed get GenericReview, coloured from their cover. Every word of a review
// comes from the payload; a design never writes review text, quotes or opinions of its own.
import { useEffect, useState, type ComponentType } from "react";
import { reloadForNewDeploy } from "../../lib/staleDeploy";
import type { PublicBook, PublicSite } from "../types";

export interface ReviewDesignProps {
  book: PublicBook;
  site: PublicSite;
}

export interface LeadFlourishProps {
  book: PublicBook;
}

export interface ReviewDesignModule {
  /** The whole review page for one book. */
  default: ComponentType<ReviewDesignProps>;
  /** A small decorative motif for the home page's lead story. Must be aria-hidden and light. */
  LeadFlourish?: ComponentType<LeadFlourishProps>;
}

/** slug → lazy module, so one book's animation code never weighs on the rest of the site. */
const DESIGNS: Record<string, () => Promise<ReviewDesignModule>> = {
  "chip-war": () => import("./chip-war"),
  focus: () => import("./focus"),
};

const loaded = new Map<string, ReviewDesignModule | null>();
const loading = new Map<string, Promise<ReviewDesignModule | null>>();

export function hasReviewDesign(slug: string | null | undefined): boolean {
  return Boolean(slug && Object.prototype.hasOwnProperty.call(DESIGNS, slug));
}

/** Slugs with a bespoke design, for tests and tooling. */
export function reviewDesignSlugs(): string[] {
  return Object.keys(DESIGNS);
}

/** The design if it is already in memory; null when the book has none (or it failed to load); undefined while unknown. */
export function loadedReviewDesign(slug: string | null | undefined): ReviewDesignModule | null | undefined {
  if (!slug || !hasReviewDesign(slug)) return null;
  return loaded.get(slug);
}

/** Loads a book's design once. Resolves null when there is none or the chunk cannot be fetched: the generic page is used. */
export function loadReviewDesign(slug: string | null | undefined): Promise<ReviewDesignModule | null> {
  if (!slug || !hasReviewDesign(slug)) return Promise.resolve(null);
  const known = loaded.get(slug);
  if (known !== undefined) return Promise.resolve(known);
  let job = loading.get(slug);
  if (!job) {
    job = DESIGNS[slug]().then(
      (mod) => {
        loaded.set(slug, mod);
        return mod;
      },
      () => {
        // Usually a stale build after a deploy: the chunk's old file name is gone. Reload once to
        // get the new build (keeping the skeleton up meanwhile) rather than settle for the plain page.
        loading.delete(slug);
        if (reloadForNewDeploy()) return new Promise<ReviewDesignModule | null>(() => {});
        return null;
      },
    );
    loading.set(slug, job);
  }
  return job;
}

/**
 * The design for a slug, loading it on demand. `pending` is true only while a bespoke design
 * that exists is still on its way; books without one answer straight away.
 */
export function useReviewDesign(slug: string | null | undefined): { design: ReviewDesignModule | null; pending: boolean } {
  const [state, setState] = useState<{ slug: string | null; design: ReviewDesignModule | null | undefined }>(() => ({ slug: slug ?? null, design: loadedReviewDesign(slug) }));
  const key = slug ?? null;
  const current = state.slug === key ? state.design : loadedReviewDesign(slug);

  useEffect(() => {
    let live = true;
    const known = loadedReviewDesign(key);
    if (known !== undefined) {
      setState({ slug: key, design: known });
      return;
    }
    void loadReviewDesign(key).then((design) => {
      if (live) setState({ slug: key, design });
    });
    return () => {
      live = false;
    };
  }, [key]);

  return { design: current ?? null, pending: current === undefined };
}
