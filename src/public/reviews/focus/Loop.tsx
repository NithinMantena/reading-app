// The chip factory as a small picture: the same film as the top of the Focus review, in its narrow
// cut, for the places where the book stands for itself (the home page, Reviews, its book page).
// Purely decorative. The film is only fetched once the picture is nearly on screen, plays only
// while it is on screen, and is never fetched when motion is turned off or a data saver is on.
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../lib/motion";
import narrowLoop from "./factory-narrow.mp4";
import narrowStill from "./factory-narrow.webp";

/** True when a still picture is kinder than a film. */
export function wantsStill(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function" || prefersReducedMotion()) return true;
  return Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
}

export function FactoryLoop() {
  const box = useRef<HTMLSpanElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || wantsStill() || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver(
      (entries) => {
        const on = entries[entries.length - 1].isIntersecting;
        if (on) setNear(true);
        const v = film.current;
        if (!v) return;
        if (on) void v.play().catch(() => {});
        else v.pause();
      },
      { rootMargin: "120px" },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const v = film.current;
    if (!near || !v) return;
    v.muted = true; // React leaves the attribute out, and iOS only plays a silent film unasked
    void v.play().catch(() => {});
  }, [near]);

  return (
    <span ref={box} className="ft-film" aria-hidden="true">
      <img src={narrowStill} alt="" width={1120} height={756} loading="lazy" decoding="async" />
      {near && <video ref={film} className={running ? "is-running" : undefined} src={narrowLoop} muted loop playsInline preload="auto" tabIndex={-1} disablePictureInPicture onPlaying={() => setRunning(true)} />}
    </span>
  );
}
