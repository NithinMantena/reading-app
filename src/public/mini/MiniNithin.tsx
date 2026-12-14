import { forwardRef, useImperativeHandle, useMemo, useRef, type CSSProperties } from "react";
import { pose as makePose, solve, type Attrs, type Pose, type Solved } from "./rig";

/**
 * Mini Nithin: a small cartoon of the site's owner, drawn as one inline SVG.
 * Short wavy black hair, dark blue rectangular glasses, a mustard T-shirt, jeans and sneakers.
 *
 * Every moving part is its own group or path, keyed with `data-k`, and all of them are placed by
 * one `Pose` (see rig.ts). Give a `pose` to draw him still; an animation takes the ref and calls
 * `set(pose)` each frame, which writes straight to the SVG without re-rendering React.
 *
 * He is decoration: hidden from assistive technology unless a `title` is given.
 */

export const MINI_VIEW = { x: -45, y: -118, w: 90, h: 126 };

const INK = "#26211d";
const SKIN = "#b9794c";
const SKIN_DEEP = "#8d5430";
const HAIR = "#1c191b";
const HAIR_LIGHT = "#4a4350";
const FRAME = "#1d3a94";
const SHIRT = "#e9ae37";
const SHIRT_SHADE = "#cf9226";
const DENIM = "#4a6eb0";
const DENIM_LIGHT = "#8eabd9";
const SHOE = "#fffdf8";
const SOLE = "#a4432a";
const PAPER = "#fffdf8";

const STAR = "M0 -4.6L1.35 -1.5L4.6 -1.3L2.1 0.9L2.9 4.2L0 2.4L-2.9 4.2L-2.1 0.9L-4.6 -1.3L-1.35 -1.5Z";
const DROP = "M0 -3.6Q2.7 0.5 0 2.5Q-2.7 0.5 0 -3.6Z";

export interface MiniHandle {
  /** Re-pose him in place. */
  set(pose: Pose): void;
  readonly svg: SVGSVGElement | null;
}

export interface MiniNithinProps {
  /** Any part of a pose; the rest stands at ease. */
  pose?: Partial<Pose>;
  /** Height of the standing figure in CSS pixels. The SVG box is a little taller, to leave room for his arms. */
  size?: number;
  /** Accessible name. Leave out when he is decoration. */
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export const MiniNithin = forwardRef<MiniHandle, MiniNithinProps>(function MiniNithin({ pose, size = 96, title, className, style }, ref) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const parts = useRef<Map<string, Element> | null>(null);
  const last = useRef<Map<string, string>>(new Map());
  const solved = useMemo<Solved>(() => solve(makePose(pose ?? {})), [pose]);
  const a = (key: string): Attrs & { "data-k": string } => ({ ...(solved[key] ?? {}), "data-k": key });

  useImperativeHandle(
    ref,
    () => ({
      get svg() {
        return svgRef.current;
      },
      set(next: Pose) {
        const svg = svgRef.current;
        if (!svg) return;
        if (!parts.current) {
          parts.current = new Map();
          svg.querySelectorAll("[data-k]").forEach((el) => parts.current!.set(el.getAttribute("data-k")!, el));
        }
        const out = solve(next);
        for (const key in out) {
          const el = parts.current.get(key);
          if (!el) continue;
          const attrs = out[key];
          for (const name in attrs) {
            const id = `${key}/${name}`;
            const value = attrs[name];
            if (last.current.get(id) === value) continue;
            last.current.set(id, value);
            el.setAttribute(name, value);
          }
        }
      },
    }),
    [],
  );

  const unit = size / 100;
  const limbInk = { fill: "none", stroke: INK, strokeLinecap: "round" as const };
  const arm = (k: "armL" | "armR") => (
    <>
      <path {...a(`${k}.ink`)} {...limbInk} strokeWidth={10} />
      <path {...a(`${k}.skin`)} fill="none" stroke={SKIN} strokeWidth={6.8} strokeLinecap="round" />
    </>
  );
  const hand = (k: "armL" | "armR") => (
    <g {...a(`${k}.hand`)}>
      <g {...a(`${k}.finger`)}>
        <path d="M2 0H10" {...limbInk} strokeWidth={5.4} />
        <path d="M2 0H10" fill="none" stroke={SKIN} strokeWidth={2.4} strokeLinecap="round" />
      </g>
      <circle r={4.5} fill={SKIN} stroke={INK} strokeWidth={1.6} />
    </g>
  );
  const shoe = (k: "legL" | "legR") => (
    <g {...a(`${k}.shoe`)}>
      <path d="M-4.8 -1.6Q-5.6 3 -4 3.1L7.4 3.1Q9.4 2.7 8.6 0.3Q6.8 -2.6 2.3 -2.9Q-1.6 -3.7 -4.8 -1.6Z" fill={SHOE} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M-4.6 1.5L8.6 1.5Q8.9 2.8 7.4 3.1L-4 3.1Q-5 3 -4.6 1.5Z" fill={SOLE} />
      <path d="M2.2 -1.7L4.6 -0.5" stroke={INK} strokeWidth={0.9} strokeLinecap="round" />
    </g>
  );

  return (
    <svg
      ref={svgRef}
      className={className ? `nn-mini ${className}` : "nn-mini"}
      style={{ overflow: "visible", display: "block", ...style }}
      viewBox={`${MINI_VIEW.x} ${MINI_VIEW.y} ${MINI_VIEW.w} ${MINI_VIEW.h}`}
      width={MINI_VIEW.w * unit}
      height={MINI_VIEW.h * unit}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {/* Dust kicked up by a landing, behind him. */}
      <g {...a("dust")} fill="#f3ebde" stroke="rgba(38,33,29,0.4)" strokeWidth={0.9}>
        <circle {...a("dustL2")} r={5} />
        <circle {...a("dustR2")} r={5} />
        <circle {...a("dustL")} r={5} />
        <circle {...a("dustR")} r={5} />
      </g>

      <g {...a("root")}>
        {/* Legs and hips share one outline: all the ink first, then the denim. */}
        <g data-part="legs">
          <path {...a("legL.ink")} {...limbInk} strokeWidth={13} />
          <path {...a("legR.ink")} {...limbInk} strokeWidth={13} />
          <g {...a("hips")} data-part="hips">
            <path d="M-13.8 -26L13.8 -26L13.2 -18.4Q6.6 -15.6 0 -18.8Q-6.6 -15.6 -13.2 -18.4Z" fill={DENIM} stroke={INK} strokeWidth={1.7} strokeLinejoin="round" />
          </g>
          <g data-part="leg-left">
            <path {...a("legL.denim")} fill="none" stroke={DENIM} strokeWidth={9.6} strokeLinecap="round" />
            <path {...a("legL.cuff")} fill="none" stroke={DENIM_LIGHT} strokeWidth={9.6} />
            {shoe("legL")}
          </g>
          <g data-part="leg-right">
            <path {...a("legR.denim")} fill="none" stroke={DENIM} strokeWidth={9.6} strokeLinecap="round" />
            <path {...a("legR.cuff")} fill="none" stroke={DENIM_LIGHT} strokeWidth={9.6} />
            {shoe("legR")}
          </g>
        </g>

        <g {...a("body")} data-part="body">
          <g {...a("torso")} data-part="torso">
            {/* Sleeves join the shirt: their ink sits behind it, their colour over it. */}
            <path {...a("armL.sleeveInk")} {...limbInk} strokeWidth={12.4} />
            <path {...a("armR.sleeveInk")} {...limbInk} strokeWidth={12.4} />
            <rect x={-4.5} y={-51} width={9} height={7} fill={SKIN_DEEP} />
            <path d="M-14.5 -44.5Q-15 -47.6 -10.5 -47.8L10.5 -47.8Q15 -47.6 14.5 -44.5L13.6 -24Q0 -21.2 -13.6 -24Z" fill={SHIRT} stroke={INK} strokeWidth={1.7} strokeLinejoin="round" />
            <path d="M8.8 -46.9L10.5 -47Q14.2 -46.8 13.7 -44.4L12.8 -24.6Q10.6 -24 8.4 -23.7Q10.4 -35 8.8 -46.9Z" fill={SHIRT_SHADE} />
            {/* A small open book on the chest. */}
            <path d="M-5.2 -37.4L-0.5 -36L-0.5 -30.6L-5.2 -32ZM5.2 -37.4L0.5 -36L0.5 -30.6L5.2 -32Z" fill={PAPER} stroke={INK} strokeWidth={0.8} strokeLinejoin="round" />
            <g data-part="arm-left">
              {arm("armL")}
              <path {...a("armL.sleeve")} fill="none" stroke={SHIRT} strokeWidth={9.1} strokeLinecap="round" />
              {hand("armL")}
            </g>
            <g data-part="arm-right">
              {arm("armR")}
              <path {...a("armR.sleeve")} fill="none" stroke={SHIRT} strokeWidth={9.1} strokeLinecap="round" />
              {hand("armR")}
            </g>

            <g {...a("head")} data-part="head">
              <ellipse cx={-24.4} cy={3} rx={4.3} ry={5.7} fill={SKIN} stroke={INK} strokeWidth={1.7} />
              <ellipse cx={24.4} cy={3} rx={4.3} ry={5.7} fill={SKIN} stroke={INK} strokeWidth={1.7} />
              <path d="M-25 -2C-25 -18 -15 -23 0 -23C15 -23 25 -18 25 -2C25 13 16 23 0 23C-16 23 -25 13 -25 -2Z" fill={SKIN} stroke={INK} strokeWidth={1.7} />
              {/* Short, wavy, with some height on top. */}
              <path
                d="M-25.6 -1.5Q-29.6 -9 -25.6 -15.5Q-27.6 -24 -19.5 -26Q-17.5 -32.6 -9.5 -30.4Q-4 -35.4 3 -31.4Q10.4 -34.4 15.4 -28.6Q23.6 -27.6 24.6 -19Q29.6 -12 25.6 -1.5L22.6 -2.5Q23.4 -10.6 18 -14Q13.2 -11.4 8 -14.4Q2 -11.8 -4 -15Q-10 -12.2 -15 -14.4Q-21.6 -13 -22.6 -2.5Z"
                fill={HAIR}
                stroke={INK}
                strokeWidth={1.2}
                strokeLinejoin="round"
              />
              <path d="M-14 -21.5q3.2 -4.4 7.4 -1.2M0.5 -24.6q4.2 -3.4 7.6 0.6M12.6 -20q3.4 -2 5.4 1.8M-20.6 -16.5q1 -3.4 4 -3.6" fill="none" stroke={HAIR_LIGHT} strokeWidth={1.3} strokeLinecap="round" />

              <g {...a("face")} data-part="face">
                <circle cx={-17.6} cy={11} r={3.7} fill="#d7603f" opacity={0.26} />
                <circle cx={17.6} cy={11} r={3.7} fill="#d7603f" opacity={0.26} />
                <g fill="#fff" opacity={0.3}>
                  <rect x={-19.4} y={-4.4} width={15.6} height={12.6} rx={3.3} />
                  <rect x={3.8} y={-4.4} width={15.6} height={12.6} rx={3.3} />
                </g>
                <g {...a("eyesOpen")}>
                  <g {...a("eyeL")}>
                    <ellipse rx={2.5} ry={3.2} fill={INK} />
                    <circle cx={0.9} cy={-1.2} r={0.95} fill="#fff" />
                  </g>
                  <g {...a("eyeR")}>
                    <ellipse rx={2.5} ry={3.2} fill={INK} />
                    <circle cx={0.9} cy={-1.2} r={0.95} fill="#fff" />
                  </g>
                </g>
                <path {...a("eyesShut")} d="M-14.3 2.2Q-11.3 4.8 -8.3 2.2M8.3 2.2Q11.3 4.8 14.3 2.2" fill="none" stroke={INK} strokeWidth={1.7} strokeLinecap="round" />
                <path {...a("eyesSqueeze")} d="M-14 -0.4L-9 2.4L-14 5.2M14 -0.4L9 2.4L14 5.2" fill="none" stroke={INK} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
                {/* Dark blue rectangular glasses, over the eyes. */}
                <g fill="none" stroke={FRAME} strokeWidth={2.3}>
                  <rect x={-19.4} y={-4.4} width={15.6} height={12.6} rx={3.3} />
                  <rect x={3.8} y={-4.4} width={15.6} height={12.6} rx={3.3} />
                </g>
                <path d="M-3.9 0.6Q0 -1.9 3.9 0.6M-19.4 0.2L-24.2 -0.9M19.4 0.2L24.2 -0.9" fill="none" stroke={FRAME} strokeWidth={2} strokeLinecap="round" />
                <path {...a("browL")} d="M-5.4 0.9Q-0.4 -2.3 5.4 0" fill="none" stroke={HAIR} strokeWidth={2.4} strokeLinecap="round" />
                <path {...a("browR")} d="M-5.4 0Q0.4 -2.3 5.4 0.9" fill="none" stroke={HAIR} strokeWidth={2.4} strokeLinecap="round" />
                <path d="M-1.4 8.3Q0 10.9 2.2 9.6" fill="none" stroke={SKIN_DEEP} strokeWidth={1.5} strokeLinecap="round" />
                <path {...a("mouthSmile")} d="M-7 13Q0 19.6 7 13" fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
                <g {...a("mouthGrin")}>
                  <path d="M-8.4 12.4Q0 14.4 8.4 12.4Q7.4 20.6 0 20.6Q-7.4 20.6 -8.4 12.4Z" fill="#8a2a22" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
                  <path d="M-7.3 13.3Q0 15 7.3 13.3Q6.6 16.7 0 16.9Q-6.6 16.7 -7.3 13.3Z" fill="#fffdf8" />
                  <ellipse cx={0} cy={19.2} rx={3.1} ry={1.2} fill="#e17462" />
                </g>
                <g {...a("mouthOh")}>
                  <ellipse cx={0} cy={15.6} rx={4} ry={5} fill="#7a241d" stroke={INK} strokeWidth={1.5} />
                  <ellipse cx={0} cy={18.4} rx={2.2} ry={1.4} fill="#e17462" />
                </g>
                <g {...a("mouthGrit")}>
                  <rect x={-7.2} y={12.2} width={14.4} height={6} rx={2.6} fill="#fffdf8" stroke={INK} strokeWidth={1.5} />
                  <path d="M-2.4 12.2V18.2M2.4 12.2V18.2M-7.2 15.2H7.2" fill="none" stroke={INK} strokeWidth={0.8} />
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>

      {/* Things that go on around him: a pop when he appears, sweat when he strains, stars when he lands. */}
      <g {...a("poof")} fill="none" stroke={SOLE} strokeWidth={2.6} strokeLinecap="round">
        <path d="M0 -30V-42M0 30V42M-30 0H-42M30 0H42" />
        <path d="M21 -21L29 -29M-21 -21L-29 -29M21 21L29 29M-21 21L-29 29" stroke={SHIRT} />
      </g>
      <g {...a("sweat")} fill="#9ccdee" stroke={INK} strokeWidth={0.8}>
        <path {...a("sweatL")} d={DROP} />
        <path {...a("sweatR")} d={DROP} />
      </g>
      <g {...a("stars")} fill="#f2c230" stroke={INK} strokeWidth={0.9} strokeLinejoin="round">
        <path {...a("star0")} d={STAR} />
        <path {...a("star1")} d={STAR} />
        <path {...a("star2")} d={STAR} />
      </g>
    </svg>
  );
});

export default MiniNithin;
