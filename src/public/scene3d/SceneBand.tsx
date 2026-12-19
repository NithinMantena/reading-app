import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../lib/motion";
import type { Show } from "./kit/stage";
import "./scene.css";

export interface SceneModule {
  /** Builds the scene. */
  make: () => Show;
  /** Scene time at the first frame. */
  startAt: number;
}

interface SceneBandProps {
  /** Fetches the scene (and with it the 3D library). */
  load: () => Promise<SceneModule>;
  /** Hold the scene at this moment, in seconds. */
  seek?: number | null;
  className?: string;
}

/**
 * A strip across the top of a review with a 3D scene playing in it, purely as a backdrop: hidden
 * from assistive technology, never interactive. Until the scene has loaded, and wherever 3D is
 * not available, the strip shows its plain background. Readers who prefer no motion get one
 * still frame.
 */
export default function SceneBand({ load, seek = null, className }: SceneBandProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let alive = true;
    let stop: (() => void) | null = null;
    void Promise.all([load(), import("./kit/stage")]).then(
      ([mod, { mountStage }]) => {
        if (!alive) return;
        try {
          const stage = mountStage(host, mod.make, { still: prefersReducedMotion() || seek !== null, startAt: seek ?? mod.startAt });
          if (!stage) return;
          stop = () => stage.dispose();
          // For checking a moment by hand, and for recording: only when the address asked to hold one.
          if (seek !== null) (window as unknown as { nnScene?: unknown }).nnScene = stage;
          setReady(true);
        } catch {
          /* The scene could not be built: the plain strip stays. */
        }
      },
      () => undefined,
    );
    return () => {
      alive = false;
      stop?.();
    };
  }, [load, seek]);

  return <div ref={ref} className={`nn-scene${ready ? " is-ready" : ""}${className ? ` ${className}` : ""}`} aria-hidden="true" />;
}
