// The Chip War page's drawings: a silicon wafer whose dies are exposed one by one, a die-shot
// floorplan for the hero's backdrop, circuit traces that draw with the scroll, and three line
// drawings for the wafer → die → transistor scale. Everything here is decoration: aria-hidden,
// hand-written SVG and CSS, no libraries. The resting (reduced-motion) state is the finished one.
import type { CSSProperties } from "react";

/* ---------- Wafer geometry ---------- */

const SIZE = 600;
const CENTRE = SIZE / 2;
/** Die pitch in SVG units; the die itself is 40 with a 4-unit scribe street. */
const PITCH = 44;
/** Patterned radius: the last few millimetres of a real wafer are left bare. */
const RADIUS = 290;

interface Cell {
  x: number;
  y: number;
  /** Exposure order: the scanner steps along each row, then back along the next. */
  i: number;
  inner: boolean;
}

function buildCells(): Cell[] {
  const origin = CENTRE - PITCH / 2;
  const cells: Cell[] = [];
  let i = 0;
  let rowNo = 0;
  for (let k = -8; k <= 8; k++) {
    const y = origin + k * PITCH;
    const row: Cell[] = [];
    for (let j = -8; j <= 8; j++) {
      const x = origin + j * PITCH;
      // Nearest and farthest points of the cell from the centre decide whether it touches the disc.
      const nx = Math.max(x, Math.min(CENTRE, x + PITCH));
      const ny = Math.max(y, Math.min(CENTRE, y + PITCH));
      if (Math.hypot(nx - CENTRE, ny - CENTRE) >= RADIUS) continue;
      const fx = Math.abs(x - CENTRE) > Math.abs(x + PITCH - CENTRE) ? x : x + PITCH;
      const fy = Math.abs(y - CENTRE) > Math.abs(y + PITCH - CENTRE) ? y : y + PITCH;
      row.push({ x, y, i: 0, inner: Math.hypot(fx - CENTRE, fy - CENTRE) < RADIUS - 6 });
    }
    if (!row.length) continue;
    if (rowNo % 2 === 1) row.reverse();
    for (const c of row) c.i = i++;
    cells.push(...row);
    rowNo++;
  }
  return cells;
}

const CELLS = buildCells();
/** A handful of whole dies that glow now and then once the wafer is exposed. */
const PROBES = CELLS.filter((c) => c.inner).filter((_, n) => n % 13 === 5).slice(0, 8);

const pct = (v: number) => `${((v / SIZE) * 100).toFixed(3)}%`;

/**
 * The wafer. Underneath sits the finished disc: an iridescent thin film showing through a grid
 * of patterned dies. On top, one graphite cover per die hides it until its turn; each cover
 * flashes violet (the exposure) and fades, in the scanner's back-and-forth order.
 */
export function Wafer() {
  return (
    <div className="cw-wafer" aria-hidden="true">
      <div className="cw-wafer__halo" />
      <div className="cw-wafer__tilt" data-cw-s="">
        <div className="cw-wafer__disc">
          <div className="cw-wafer__film" />
          <svg className="cw-wafer__layer" viewBox={`0 0 ${SIZE} ${SIZE}`} focusable="false">
            <defs>
              <pattern id="cw-die" x={(CENTRE - PITCH / 2) % PITCH} y={(CENTRE - PITCH / 2) % PITCH} width={PITCH} height={PITCH} patternUnits="userSpaceOnUse">
                <rect x="2" y="2" width="40" height="40" rx="1.5" fill="rgba(233,190,110,0.17)" stroke="rgba(255,226,160,0.52)" strokeWidth="0.7" />
                <rect x="6" y="6" width="15" height="11" fill="rgba(255,224,160,0.4)" />
                <rect x="24" y="6" width="14" height="5" fill="rgba(140,235,225,0.4)" />
                <rect x="24" y="13" width="14" height="4" fill="rgba(255,224,160,0.26)" />
                <rect x="6" y="20" width="9" height="18" fill="rgba(176,150,255,0.42)" />
                <path d="M18 22H38M18 25.5H38M18 29H38M18 32.5H38M18 36H38" fill="none" stroke="rgba(255,238,200,0.45)" strokeWidth="0.8" />
              </pattern>
              <clipPath id="cw-wafer-clip">
                <circle cx={CENTRE} cy={CENTRE} r={RADIUS} />
              </clipPath>
            </defs>
            <circle cx={CENTRE} cy={CENTRE} r={RADIUS} fill="rgba(14,15,19,0.3)" />
            <circle cx={CENTRE} cy={CENTRE} r={RADIUS} fill="url(#cw-die)" />
            <circle cx={CENTRE} cy={CENTRE} r={RADIUS} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          </svg>
          <svg className="cw-wafer__layer cw-wafer__expose" viewBox={`0 0 ${SIZE} ${SIZE}`} focusable="false">
            <g clipPath="url(#cw-wafer-clip)">
              {CELLS.map((c) => (
                <g key={c.i} style={{ "--i": c.i } as CSSProperties}>
                  <rect className="cw-wafer__cover" x={c.x + 1} y={c.y + 1} width={PITCH - 2} height={PITCH - 2} />
                  <rect className="cw-wafer__flash" x={c.x + 2} y={c.y + 2} width={PITCH - 4} height={PITCH - 4} rx="1.5" />
                </g>
              ))}
            </g>
          </svg>
          {PROBES.map((c, n) => (
            <span key={c.i} className="cw-wafer__probe" style={{ left: pct(c.x + 2), top: pct(c.y + 2), "--n": n } as CSSProperties} />
          ))}
          <div className="cw-wafer__beam" />
          <div className="cw-wafer__sheen" data-cw-s="" />
          <div className="cw-wafer__notch" />
        </div>
      </div>
    </div>
  );
}

/** How many dies the wafer drawing holds (whole and partial), for the stagger maths in tests. */
export const WAFER_CELLS = CELLS.length;

/* ---------- Die shot (hero backdrop) ---------- */

interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: number;
}

/** Small deterministic generator, so the floorplan is identical on every render. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A chip floorplan by recursive subdivision: big blocks split into smaller ones, like cores, caches and I/O. */
function floorplan(seed: number, width: number, height: number): Block[] {
  const rnd = mulberry32(seed);
  const out: Block[] = [];
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const big = Math.max(w, h);
    if (depth > 6 || big < 72 || (depth > 2 && rnd() < 0.14)) {
      out.push({ x, y, w, h, kind: Math.floor(rnd() * 5) });
      return;
    }
    const f = 0.3 + rnd() * 0.4;
    if (w >= h) {
      split(x, y, w * f, h, depth + 1);
      split(x + w * f, y, w * (1 - f), h, depth + 1);
    } else {
      split(x, y, w, h * f, depth + 1);
      split(x, y + h * f, w, h * (1 - f), depth + 1);
    }
  };
  split(0, 0, width, height, 0);
  return out;
}

const SHOT_W = 1200;
const SHOT_H = 720;
const SHOT = floorplan(1947, SHOT_W, SHOT_H);
const SHOT_FILL = ["none", "url(#cw-shot-h)", "url(#cw-shot-v)", "rgba(123,92,255,0.07)", "rgba(47,211,197,0.045)"];

/** A die photographed from above, reduced to a faint floorplan. Sits behind the headline. */
export function DieShot() {
  return (
    <svg className="cw-shot" data-cw-s="" viewBox={`0 0 ${SHOT_W} ${SHOT_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="cw-shot-h" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 1.5H6M0 4.5H6" stroke="rgba(214,222,238,0.11)" strokeWidth="0.8" />
        </pattern>
        <pattern id="cw-shot-v" width="7" height="7" patternUnits="userSpaceOnUse">
          <path d="M2 0V7M5.5 0V7" stroke="rgba(214,222,238,0.09)" strokeWidth="0.8" />
        </pattern>
      </defs>
      {SHOT.map((b, i) => (
        <rect key={i} x={(b.x + 3).toFixed(1)} y={(b.y + 3).toFixed(1)} width={Math.max(1, b.w - 6).toFixed(1)} height={Math.max(1, b.h - 6).toFixed(1)} rx="2" fill={SHOT_FILL[b.kind]} stroke="rgba(214,222,238,0.13)" strokeWidth="1" />
      ))}
    </svg>
  );
}

/* ---------- Circuit traces between the hero and the review ---------- */

/** [path, how late it starts drawing (0–0.5), via x, via y] */
/** One side of the fan: [path, how late it starts drawing (0 to 0.3), via x, via y]. No two traces cross. */
const HALF: Array<[string, number, number, number]> = [
  ["M564 0V58L540 82V112", 0.05, 540, 120],
  ["M528 0V44L488 84V100", 0.1, 488, 108],
  ["M492 0V30L436 86V92", 0.15, 436, 100],
  ["M456 0V16L376 96H332", 0.2, 324, 96],
  ["M294 0V52L258 88V110", 0.1, 258, 118],
  ["M258 0V36L214 80H172", 0.16, 164, 80],
  ["M222 0V20L192 50", 0.22, 186, 56],
  ["M96 0V40L72 64", 0.26, 66, 70],
  ["M60 0V20", 0.3, 60, 28],
];
/** Mirrors a path made of M, V, L and H commands across the strip's centre line (x = 600). */
const mirror = (d: string) => d.replace(/([MLH])(\d+)/g, (_m, c: string, x: string) => `${c}${1200 - Number(x)}`);
const TRACES: Array<[string, number, number, number]> = [
  ["M600 0V82", 0, 600, 90],
  ...HALF,
  ...HALF.map(([d, late, vx, vy]): [string, number, number, number] => [mirror(d), late, 1200 - vx, vy]),
];

/**
 * Copper traces that leave the hero's lower edge and run down toward the review, drawn by the
 * scroll: the page feeds `--t` (0 to 1) and each path's dash offset follows it.
 */
export function TraceStrip() {
  return (
    <svg className="cw-traces" data-cw-t="" viewBox="0 0 1200 140" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="cw-trace-ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="140">
          <stop offset="0" stopColor="#e7bd6a" />
          <stop offset="1" stopColor="#b5683a" />
        </linearGradient>
      </defs>
      {TRACES.map(([d, late, vx, vy], i) => {
        const x = Number(/^M(\d+)/.exec(d)?.[1] ?? 0);
        return (
          <g key={i} style={{ "--o": late } as CSSProperties}>
            <rect className="cw-traces__pad" x={x - 5} y="0" width="10" height="5" />
            <path className="cw-traces__line" d={d} pathLength={1} />
            <circle className="cw-traces__via" cx={vx} cy={vy} r="5" />
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Scale drawings: wafer, die, transistor ---------- */

const rectPath = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const circlePath = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

function Draw({ d, k = 0, hot = false }: { d: string; k?: number; hot?: boolean }) {
  return <path className={`cw-draw${hot ? " cw-draw--hot" : ""}`} d={d} pathLength={1} style={{ "--k": k } as CSSProperties} />;
}

const WAFER_R = 78;
const WAFER_GRID = [40, 60, 80, 100, 120, 140, 160]
  .map((v) => {
    const half = Math.sqrt(WAFER_R * WAFER_R - (v - 100) * (v - 100));
    const a = (100 - half).toFixed(1);
    const len = (half * 2).toFixed(1);
    return `M${v} ${a}v${len}M${a} ${v}h${len}`;
  })
  .join("");

export function WaferDrawing() {
  return (
    <svg className="cw-fig" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <path className="cw-fill cw-fill--soft" d={circlePath(100, 100, WAFER_R)} />
      <Draw d={circlePath(100, 100, WAFER_R)} />
      <Draw d={WAFER_GRID} k={3} />
      <path className="cw-fill cw-fill--hot" d={rectPath(100, 80, 20, 20)} />
      <Draw d={rectPath(100, 80, 20, 20)} k={8} hot />
      <Draw d="M96 178a4 4 0 0 0 8 0" k={5} />
    </svg>
  );
}

export function DieDrawing() {
  return (
    <svg className="cw-fig" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <path className="cw-fill cw-fill--soft" d={rectPath(30, 30, 140, 140)} />
      <Draw d={rectPath(30, 30, 140, 140)} />
      <Draw d={rectPath(42, 42, 50, 36) + rectPath(100, 42, 58, 22) + rectPath(100, 70, 58, 50) + rectPath(42, 86, 50, 72) + rectPath(132, 128, 26, 30)} k={3} />
      <Draw d="M106 80h46M106 88h46M106 96h46M106 104h46M106 112h46M48 96h38M48 106h38M48 116h38M48 126h38M48 136h38M48 146h38" k={6} />
      <path className="cw-fill cw-fill--hot" d={rectPath(100, 128, 26, 30)} />
      <Draw d={rectPath(100, 128, 26, 30)} k={8} hot />
      <Draw d="M40 22v-8M60 22v-8M80 22v-8M100 22v-8M120 22v-8M140 22v-8M160 22v-8M40 178v8M60 178v8M80 178v8M100 178v8M120 178v8M140 178v8M160 178v8M22 40h-8M22 60h-8M22 80h-8M22 100h-8M22 120h-8M22 140h-8M22 160h-8M178 40h8M178 60h8M178 80h8M178 100h8M178 120h8M178 140h8M178 160h8" k={1} />
    </svg>
  );
}

/** A fin transistor in cross-section: three fins rising from the substrate, the gate wrapped over them. */
export function TransistorDrawing() {
  return (
    <svg className="cw-fig" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <path className="cw-fill cw-fill--soft" d={rectPath(24, 146, 152, 26)} />
      <Draw d={rectPath(24, 146, 152, 26)} />
      <Draw d="M24 122h30M72 122h20M110 122h20M148 122h28" k={2} />
      <Draw d={"M54 146V82h18v64" + "M92 146V82h18v64" + "M130 146V82h18v64"} k={3} />
      <path className="cw-fill cw-fill--hot" d="M38 122V70q0-10 10-10h104q10 0 10 10v52h-14V82h-18v40h-20V82H92v40H72V82H54v40z" />
      <Draw d="M38 122V70q0-10 10-10h104q10 0 10 10v52" k={7} hot />
      <Draw d="M100 60V34M92 34h16" k={9} hot />
    </svg>
  );
}
