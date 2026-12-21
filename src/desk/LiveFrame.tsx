// The live preview in the site editor: the real public site in a frame, fed the site the desk
// works out from its own data (see public/live.ts), so every change shows at once. "Phone" draws
// it at phone width; "Computer" draws a desktop-width page scaled down to fit the pane.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { LiveMessage } from "../public/live";
import type { PublicSite } from "../public/types";
import { publicHome } from "./publicLinks";

export type Device = "phone" | "computer";

export interface LiveFrameHandle {
  /** Open a page of the public site in the preview (a path like "/books"). */
  go: (path: string) => void;
  /** Scroll the preview to an element on the page it shows. */
  scrollTo: (id: string) => void;
}

const WIDTH: Record<Device, number> = { phone: 390, computer: 1280 };

export const LiveFrame = forwardRef<LiveFrameHandle, { site: PublicSite | null; device: Device; onPage?: (path: string) => void }>(
  function LiveFrame({ site, device, onPage }, ref) {
    const frame = useRef<HTMLIFrameElement>(null);
    const box = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [ready, setReady] = useState(false);
    const siteRef = useRef(site);
    siteRef.current = site;
    const onPageRef = useRef(onPage);
    onPageRef.current = onPage;

    const post = useCallback((msg: LiveMessage) => {
      frame.current?.contentWindow?.postMessage(msg, window.location.origin);
    }, []);

    useImperativeHandle(ref, () => ({
      go: (path) => post({ type: "nn-live-nav", path }),
      scrollTo: (id) => post({ type: "nn-live-scroll", id }),
    }), [post]);

    // The frame says when it is listening and which page it shows.
    useEffect(() => {
      const onMessage = (e: MessageEvent) => {
        if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
        const d = e.data as LiveMessage | null;
        if (!d || typeof d !== "object") return;
        if (d.type === "nn-live-ready") {
          setReady(true);
          if (siteRef.current) post({ type: "nn-live-site", site: siteRef.current });
        } else if (d.type === "nn-live-at" && typeof d.path === "string") {
          onPageRef.current?.(d.path);
        }
      };
      window.addEventListener("message", onMessage);
      return () => window.removeEventListener("message", onMessage);
    }, [post]);

    // Every change to the site goes straight to the frame.
    useEffect(() => {
      if (ready && site) post({ type: "nn-live-site", site });
    }, [ready, site, post]);

    useLayoutEffect(() => {
      const el = box.current;
      if (!el) return;
      const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // Fit the chosen width into the pane: a phone is never enlarged, a desktop page is shrunk.
    // A phone narrower than the usual 390px just uses its own width.
    const want = device === "phone" && size.w > 0 && size.w < WIDTH.phone ? size.w : WIDTH[device];
    const scale = size.w > 0 ? Math.min(1, size.w / want) : 1;
    const width = want;
    const height = size.h > 0 ? size.h / scale : 700;

    return (
      <div ref={box} className={`live-box live-${device}`}>
        <iframe
          ref={frame}
          title="Live preview of the public site"
          src={`${publicHome}?live=1`}
          className="live-frame"
          style={{ width, height, transform: scale < 1 ? `scale(${scale})` : undefined }}
        />
        {!ready && <p className="live-loading small muted">Loading the preview…</p>}
      </div>
    );
  },
);
