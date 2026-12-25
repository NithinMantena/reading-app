// Business, investing and the people who did it.
import { cloud, cross, fall, o, R, rnd, tide, type SceneArt } from "../kit";

/** A person at a desk's height: shoulders, head and hair. `face` is drawn on top, about the head's centre. */
const bust = (x: number, y: number, s: number, coat: string, skin: string, hair: string, face: string): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-104 210q0-126 104-126t104 126z" fill="${coat}"/><path d="M-24 82h48l-24 44z" fill="#fff"/><path d="M-9 98h18l8 74-17 20-17-20z" fill="#231c12"/><circle r="70" cy="20" fill="${skin}"/><path d="${hair}" fill="#231c12"/>${face}</g>`;
const eyes = `<circle cx="-24" cy="20" r="7" fill="#231c12"/><circle cx="24" cy="20" r="7" fill="#231c12"/><path d="M-22 48q22 20 44 0" fill="none" stroke="#231c12" stroke-width="7" stroke-linecap="round"/>`;

const envelope = (c: string, line: string): string => `<path d="M-62-42H62V42H-62z" fill="${c}"/><path d="M-62-42L0 12 62-42" fill="none" stroke="${line}" stroke-width="8" stroke-linejoin="round"/>`;

const yacht = (hull: string, sail: string): string =>
  `<path d="M-6-210h12V0H-6z" fill="#231c12"/><path d="M14-200Q120-110 128-20H14z" fill="${sail}"/><path d="M-14-170Q-90-90-98-20h84z" fill="#fff"/><path d="M-130 0h270l-44 62H-96z" fill="${hull}"/><path d="M-120 14h250l-6 9h-238z" fill="#fff"/>`;

const domino = (n: number): string =>
  `<rect x="-38" y="-190" width="76" height="190" rx="12" fill="#fff"/><path d="M-26-95h52" stroke="#231c12" stroke-width="6"/>${[[0, -142], [-16, -160], [16, -124], [0, -48], [-16, -66], [16, -30]].filter((_, i) => (n >> i) & 1).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#231c12"/>`).join("")}`;

export const BUSINESS: Record<string, SceneArt> = {
  // The Farmer from Merna: a car going past the corn
  "the-farmer-from-merna": {
    bg: "#ffd45e",
    art: `<circle cx="600" cy="140" r="74" fill="#ff7a3c"/><path d="M0 300Q220 220 460 290T800 250V600H0z" fill="#8cc152"/>
<path d="M150 292V176l70-56 70 56v116z" fill="#c22f27"/><path d="M136 184l84-68 84 68" fill="none" stroke="#7b1712" stroke-width="13"/><path d="M190 292v-74h60v74zM190 218l60 74M250 218l-60 74" fill="none" stroke="#fff" stroke-width="7"/><path d="M320 292V150q28-44 56 0v142z" fill="#fff"/><path d="M320 176h56M320 214h56M320 252h56" stroke="#d9cfb8" stroke-width="6"/>
<path d="M0 440h800v160H0z" fill="#4b4a52"/><g class="a-go" style="--x0:0px;--x:-160px;--d:.9s"><path d="M0 524h1000" stroke="#fff" stroke-width="10" stroke-dasharray="90 70"/></g>
<g class="a-go" style="--x0:0px;--x:-200px;--d:2.4s">${R(21, (i) => `<g transform="translate(${i * 50} 446)"><path d="M0 0v-104" stroke="#2f7d32" stroke-width="10"/><path d="M0-14q-32-14-34-50 30 8 34 40 4-32 34-40-2 36-34 50" fill="#2f7d32"/><ellipse cy="-104" rx="11" ry="25" fill="#ffb400"/></g>`)}</g>
<g class="a-bob" style="--y:7px;--d:.28s"><path d="M250 470q0-34 36-36l34-62q8-14 26-14h112q18 0 28 14l42 60q58 4 62 38v32H250z" fill="#1f49c9"/><path d="M340 384h52v46h-78zM410 384h50l32 46h-82z" fill="#d7ecf7"/><circle cx="576" cy="466" r="12" fill="#ffe28a"/></g>
${[330, 510].map((x) => `<g class="a-spin" style="${o(x, 508)};--d:.7s"><circle cx="${x}" cy="508" r="38" fill="#231c12"/><circle cx="${x}" cy="508" r="17" fill="#fff"/><path d="M${x - 17} 508h34M${x} 491v34" stroke="#231c12" stroke-width="6"/></g>`).join("")}`,
  },
  // Zero to One: rows of noughts, and the one that isn't
  "zero-to-one": {
    bg: "#2f6fed",
    art: `${R(35, (i) => {
      const x = 40 + (i % 7) * 120, y = 60 + Math.floor(i / 7) * 120;
      return i === 17 ? "" : `<ellipse class="a-pulse" style="--lo:.5;--d:${(1.6 + rnd(i) * 2).toFixed(2)}s" cx="${x}" cy="${y}" rx="27" ry="38" fill="none" stroke="#8fb4ff" stroke-width="16"/>`;
    })}
<g class="a-bob" style="--y:-46px;--d:1.2s"><path d="M412 180v240h-54V256l-48 26v-56l66-46z" fill="#ffd43b"/><path class="a-pulse" style="--lo:.2;--d:.25s" d="M350 436q-6 70 34 124 40-54 34-124z" fill="#ff6a3c"/><path d="M366 436q-2 44 18 78 20-34 18-78z" fill="#fff"/></g>`,
  },
  // Inside the Investments of Warren Buffett: pins dropping onto a town map
  "inside-the-investments-of-warren-buffett": {
    bg: "#f3e3c2",
    art: `<g transform="rotate(-8 400 300)">${R(48, (i) => {
      const x = -90 + (i % 8) * 124, y = -70 + Math.floor(i / 8) * 124;
      return `<rect x="${x}" y="${y}" width="${rnd(i) > 0.4 ? 98 : 58}" height="98" fill="${["#f7a8b8", "#ffd45e", "#a9cfe8", "#fff", "#f7a8b8", "#c9dfa6"][Math.floor(rnd(i + 9) * 6)]}"/>${rnd(i) > 0.4 ? "" : `<path d="M${x + 68} ${y}h30v44h-30zM${x + 68} ${y + 54}h30v44h-30z" fill="#ffd45e"/>`}`;
    })}<path d="M-100 440Q200 380 420 210T920 60" fill="none" stroke="#5fa8d8" stroke-width="34"/></g>
${[[400, 330, "#c22f27", 1.5], [236, 220, "#0e6b4a", 1], [560, 210, "#1f49c9", 1.05], [560, 470, "#231c12", 0.95], [210, 480, "#e8482c", 0.9]].map(([x, y, c, s], i) => `<ellipse cx="${x}" cy="${y}" rx="${26 * (s as number)}" ry="${9 * (s as number)}" fill="#231c12" opacity=".25"/><g class="a-bob" style="--y:-34px;--d:${(0.9 + i * 0.17).toFixed(2)}s"><g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-14-42-48-60-48-98a48 48 0 0 1 96 0C48-60 14-42 0 0z" fill="${c}"/><circle cy="-98" r="19" fill="#fff"/></g></g>`).join("")}`,
  },
  // The Warren Buffett CEO: a row of very different bosses
  "the-warren-buffett-ceo": {
    bg: "#0e6b4a",
    art: `<path d="M0 70h800v14H0zM0 100h800v5H0z" fill="#2c9d6b"/>
${([[130, 250, 1.05, "#ffc845", "#f7c9a3", "M-72 20q-6-84 72-84t72 84q-26-44-72-44t-72 44z", 1.2], [300, 220, 1.15, "#e8482c", "#8a5232", "M-74 30q-10-100 74-100t74 100l-4 66h-20l-4-88q-46 4-66-24-14 26-30 28l-4 84h-20z", 0.9], [494, 250, 1.1, "#1f49c9", "#ffe0c2", "M-70 4q-16 8-12 34h14zM70 4q16 8 12 34H68z", 1.5], [670, 226, 1.1, "#fff", "#d9a06f", "M-72 14q0-80 72-80t72 80l-30-30H-20z", 1.05]] as [number, number, number, string, string, string, number][]).map(([x, y, s, c, skin, hair, d], i) => `<g class="a-bob" style="--y:${-22 - i * 4}px;--d:${d}s">${bust(x, y, s, c, skin, hair, eyes + (i === 2 ? `<g fill="none" stroke="#231c12" stroke-width="6"><circle cx="-26" cy="20" r="20"/><circle cx="26" cy="20" r="20"/><path d="M-6 20H6"/></g>` : ""))}</g>`).join("")}
<path d="M0 440h800v160H0z" fill="#7a3f1d"/><path d="M0 440h800v18H0z" fill="#a85c2e"/>${R(4, (i) => `<path d="M${84 + i * 182} 496h100v56H${84 + i * 182}z" fill="#ffc845"/>`)}`,
  },
  // Hired: boxes that never stop coming
  "hired": {
    bg: "#ff9a3d",
    art: `<g fill="#e07a1d"><path d="M0 40h800v16H0zM0 190h800v16H0z"/>${R(6, (i) => `<path d="M${60 + i * 150} 0h14v340h-14z"/>`)}${R(16, (i) => `<rect x="${20 + i * 52}" y="${i % 2 ? 126 : 140}" width="38" height="${i % 2 ? 64 : 50}"/>`)}</g>
<g transform="translate(400 150)"><circle r="92" fill="#fff" stroke="#231c12" stroke-width="16"/>${R(12, (i) => `<path d="M0-74v14" stroke="#231c12" stroke-width="8" transform="rotate(${i * 30})"/>`)}<g class="a-spin" style="--d:24s"><path d="M0 0v-42" stroke="#231c12" stroke-width="13" stroke-linecap="round"/></g><g class="a-spin" style="--d:2s"><path d="M0 0v-62" stroke="#d6342a" stroke-width="8" stroke-linecap="round"/></g></g>
${R(5, (i) => cross(`<g transform="translate(0 ${[0, 22, -14, 14, 0][i]})"><path d="M-62 ${[340, 340, 340, 340, 340][i]}h124v${[98, 76, 112, 84, 98][i]}H-62z" fill="#d9a066"/><path d="M-14 340h28v34h-28z" fill="#fff"/><path d="M-62 340h124v10H-62z" fill="#b97f45"/><path d="M20 400h28v18H20z" fill="#231c12"/></g>`, 7, i / 5))}
<path d="M0 438h800v44H0z" fill="#231c12"/><g class="a-go" style="--x0:0px;--x:80px;--d:.5s"><path d="M-80 460H900" stroke="#6b5a45" stroke-width="8" stroke-dasharray="46 34"/></g>${R(9, (i) => `<g class="a-spin" style="${o(20 + i * 95, 512)};--d:1s"><circle cx="${20 + i * 95}" cy="512" r="27" fill="#5d513b"/><path d="M${20 + i * 95} 488v48" stroke="#ff9a3d" stroke-width="7"/></g>`)}`,
  },
  // Investing: a lattice of ideas, lighting up where they meet
  "investing": {
    bg: "#143d59",
    art: `<g fill="none" stroke="#3a7ca5" stroke-width="13">${R(11, (i) => `<path d="M${-300 + i * 120} 640L${100 + i * 120}-40M${-300 + i * 120}-40L${100 + i * 120} 640"/>`)}</g>
<g fill="none" stroke="#f4b41a" stroke-width="13" stroke-linecap="round">${R(6, (i) => `<path class="a-dash" style="--d:${(2.4 + rnd(i) * 2).toFixed(2)}s;--o:${i % 2 ? 789 : -789}" stroke-dasharray="110 679" d="M${-180 + i * 180} ${i % 2 ? -40 : 640}L${220 + i * 180} ${i % 2 ? 640 : -40}"/>`)}</g>
${R(35, (i) => {
      const row = Math.floor(i / 7), x = (row % 2 ? 80 : 20) + (i % 7) * 120, y = 96 + row * 102;
      return `<circle cx="${x}" cy="${y}" r="21" fill="#143d59" stroke="#3a7ca5" stroke-width="9"/><circle class="a-pulse" style="--lo:0;--d:${(0.8 + rnd(i) * 2).toFixed(2)}s" cx="${x}" cy="${y}" r="22" fill="${["#f4b41a", "#fff", "#ff6a5a"][i % 3]}"/>`;
    })}`,
  },
  // Principles: loop after loop, each a little higher
  "principles": {
    bg: "#d7262b",
    art: `<path d="M0 600V520L800 210V600z" fill="#a8151b"/><path d="M-60 520C80 500 250 430 250 320S90 210 110 320 330 460 450 340 380 120 300 210 480 380 620 230 560 20 480 100 700 210 860 40" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/>
<path class="a-dash" style="--d:4s;--o:-1" pathLength="1" stroke-dasharray=".07 .93" d="M-60 520C80 500 250 430 250 320S90 210 110 320 330 460 450 340 380 120 300 210 480 380 620 230 560 20 480 100 700 210 860 40" fill="none" stroke="#231c12" stroke-width="42" stroke-linecap="round"/>
${R(5, (i) => `<g class="a-pulse" style="--lo:.35;--d:${1 + i * 0.2}s"><circle cx="${150 + i * 125}" cy="${540 - i * 46}" r="19" fill="#ffd43b"/></g>`)}`,
  },
  // Buffett and Munger Unscripted: two microphones, left on
  "buffett-and-munger-unscripted": {
    bg: "#7b1e3a",
    art: `<path d="M0 0h800v600H0z" fill="#7b1e3a"/>${R(9, (i) => `<path d="M${i * 100 - 10} 0q34 240 0 480h50q34-240 0-480z" fill="#95294a"/>`)}<path d="M0 470h800v130H0z" fill="#f3d9a4"/><path d="M0 470h800v16H0z" fill="#d9b36c"/>
${([[270, -10, 0], [530, 10, -0.7]] as [number, number, number][]).map(([x, r, w]) => `<g class="a-swing" style="${o(x, 520)};--a:${r - 3}deg;--b:${r + 3}deg;--d:1.4s;--w:${w}s"><path d="M${x} 520V300" stroke="#231c12" stroke-width="16"/><path d="M${x - 58} 210v24a58 58 0 0 0 116 0v-24" fill="none" stroke="#231c12" stroke-width="12"/><rect x="${x - 42}" y="110" width="84" height="150" rx="42" fill="#e9e4da"/><path d="M${x - 42} 150h84M${x - 42} 178h84M${x - 42} 206h84" stroke="#231c12" stroke-width="6"/></g><ellipse cx="${x}" cy="522" rx="72" ry="17" fill="#231c12"/>
${R(3, (k) => `<path class="a-pulse" style="--lo:0;--d:.9s;--w:${w + k * 0.25}s" d="M${x + (x < 400 ? -1 : 1) * (76 + k * 34)} ${140 - k * 20}q${(x < 400 ? -1 : 1) * (30 + k * 10)} ${46 + k * 20} 0 ${92 + k * 40}" fill="none" stroke="#ffc845" stroke-width="13" stroke-linecap="round"/>`)}`).join("")}
<g transform="translate(400 470)"><path d="M-26 40v-92q0-16 14-30v-26h24v26q14 14 14 30v92z" fill="#5d1a0c"/><path d="M-26-34h52v40h-52z" fill="#fff"/><path d="M-14-118h28v14h-28z" fill="#ffc845"/></g>`,
  },
  // Memos from Howard Marks: the post arriving
  "memos-from-howard-marks": {
    bg: "#bcd9ee",
    art: `${cloud(150, 130, 1.1, "#fff")}${cloud(650, 90, 0.9, "#fff")}
${R(12, (i) => fall(`<g transform="translate(${40 + ((i * 310) % 760)} 0)"><g class="a-swing" style="--a:-24deg;--b:24deg;--d:${(1.1 + rnd(i + 2)).toFixed(2)}s">${envelope(["#fff", "#ffc845", "#fff", "#f7a8b8"][i % 4], "#143d59")}</g></g>`, 5 + rnd(i) * 4, rnd(i + 5)))}
${R(13, (i) => `<g transform="translate(${20 + i * 66} ${560 - (i % 3) * 22 - (i > 3 && i < 9 ? 34 : 0)}) rotate(${rnd(i) * 50 - 25}) scale(1.2)">${envelope(["#fff", "#ffc845", "#f7a8b8", "#fff"][i % 4], "#143d59")}</g>`)}`,
  },
  // Where Are the Customers' Yachts?: the harbour is full, and one small boat rows by
  "where-are-the-customers-yachts-or-a-good-hard-look-at-wall-street": {
    bg: "#ffb7a1",
    art: `<circle cx="400" cy="250" r="150" fill="#ffe28a"/><path d="M0 350h60V210h70v90h50V170h60v130h40v-60h70v110h110V230h60v70h50V150h70v130h60v-70h60v140h40v60H0z" fill="#f28b7d"/>
${tide(396, "#2b8fb3", 6)}
${([[190, 390, 0.95, "#fff", "#e8482c", 1.6], [400, 404, 1.2, "#143d59", "#ffc845", 1.9], [630, 392, 1, "#c22f27", "#fff", 1.4]] as [number, number, number, string, string, number][]).map(([x, y, s, h, c, d]) => `<g class="a-bob" style="--y:12px;--d:${d}s"><g transform="translate(${x} ${y}) scale(${s})"><g class="a-swing" style="--a:-3deg;--b:3deg;--d:${d * 1.3}s">${yacht(h, c)}</g></g></g>`).join("")}
${tide(462, "#1d6f91", 4, true)}
${cross(`<g class="a-swing" style="${o(0, 520)};--a:-4deg;--b:4deg;--d:.8s"><path d="M-60 498H60l-18 34H-42z" fill="#7a3f1d"/><circle cx="-4" cy="448" r="17" fill="#f7c9a3"/><path d="M-22 498q0-34 18-34t18 34z" fill="#231c12"/><path d="M-4 482l46 56" stroke="#ffe28a" stroke-width="8" stroke-linecap="round"/></g>`, 19, 0.45)}${tide(540, "#134f6b", 3)}`,
  },
  // Limping on Water: a television set afloat
  "limping-on-water": {
    bg: "#ffe08a",
    art: `${R(4, (i) => `<circle class="a-pulse" style="--lo:0;--d:1.4s;--w:${-1.4 + i * 0.35}s" cx="400" cy="150" r="${60 + i * 62}" fill="none" stroke="#ff8a5c" stroke-width="13"/>`)}
${tide(400, "#5bc0be", 5)}
<g class="a-bob" style="--y:22px;--d:1.5s"><g class="a-swing" style="${o(400, 480)};--a:-7deg;--b:7deg;--d:2.1s"><path d="M400 220L330 90M400 220l78-116" stroke="#231c12" stroke-width="11" stroke-linecap="round"/><circle cx="330" cy="88" r="13" fill="#e8482c"/><circle cx="480" cy="102" r="13" fill="#e8482c"/>
<rect x="238" y="210" width="324" height="240" rx="34" fill="#7a3f1d"/><rect x="264" y="236" width="212" height="184" rx="26" fill="#0b3c49"/>${R(5, (i) => `<path class="a-pulse" style="--lo:.2;--d:${(0.4 + rnd(i) * 0.7).toFixed(2)}s" d="M280 ${262 + i * 32}h180" stroke="${["#fff", "#5bc0be", "#ffd43b", "#ff8a5c", "#fff"][i]}" stroke-width="15" stroke-linecap="round"/>`)}<circle cx="518" cy="272" r="21" fill="#ffe08a"/><circle cx="518" cy="328" r="21" fill="#ffe08a"/><path d="M496 374h44M496 392h44" stroke="#ffe08a" stroke-width="7"/></g></g>
${tide(446, "#2a9d9b", 3.6, true)}${tide(520, "#0b6e70", 2.8)}`,
  },
  // Lessons from the Titans: a crane setting the next beam
  "lessons-from-the-titans": {
    bg: "#f6c08a",
    art: `<path d="M0 600V360h70V250h26v110h44V210h30v150h60v240zM800 600V340h-90V230h-28v110h-50V270h-26v330z" fill="#e39a5a"/>
${[[84, 230, 0], [156, 190, -1.6], [696, 210, -0.8]].map(([x, y, w]) => `<g class="a-go" style="--y0:0px;--y:-150px;--x:70px;--d:3.4s;--w:${w}s"><circle class="a-pulse" style="--lo:0;--d:1.7s;--dir:alternate-reverse;--w:${w}s" cx="${x}" cy="${y}" r="32" fill="#fff"/></g>`).join("")}
<path d="M250 600V330h24v270zM400 600V330h24v270zM550 600V330h24v270z" fill="#8d1f1f"/><path d="M230 440h364v24H230zM230 326h200v24H230z" fill="#c22f27"/>
<path d="M620 600L640 60h22l20 540z" fill="#231c12"/><path d="M190 74h560v20H190z" fill="#231c12"/><path d="M650 20L200 78M650 20l96 56" stroke="#231c12" stroke-width="8"/><rect x="694" y="94" width="58" height="50" fill="#231c12"/><rect x="630" y="100" width="42" height="48" fill="#ffd43b"/>
<g class="a-bob" style="--x:180px;--y:0px;--d:4.2s"><g class="a-swing" style="${o(300, 90)};--a:-5deg;--b:5deg;--d:1.7s"><path d="M300 90v130M300 220l-84 34M300 220l84 34" stroke="#231c12" stroke-width="7"/><path d="M196 254h208v26H196z" fill="#ffd43b"/></g></g>`,
  },
  // Mastering the Market Cycle: one wheel, riding the ups and downs
  "mastering-the-market-cycle": {
    bg: "#ff7d5a",
    art: `<circle cx="620" cy="130" r="64" fill="#ffd9a0"/><g class="a-go" style="--x0:0px;--x:-800px;--d:7s;transform:translateX(-200px)"><path d="M-200 480C-60 480-140 320 0 320S60 480 200 480 260 320 400 320 460 480 600 480 660 320 800 320 860 480 1000 480 1060 320 1200 320 1260 480 1400 480 1460 320 1600 320 1660 480 1800 480V700H-200z" fill="#5b1a3a"/><path d="M-200 540C-60 540-140 380 0 380S60 540 200 540 260 380 400 380 460 540 600 540 660 380 800 380 860 540 1000 540 1060 380 1200 380 1260 540 1400 540 1460 380 1600 380 1660 540 1800 540V700H-200z" fill="#7d2750"/></g>
<g class="a-bob" style="--y:160px;transform:translateY(160px);--d:1.75s;--e:cubic-bezier(.4,0,.6,1)"><g transform="translate(400 230)"><path d="M0 4L0-108M-34-110H36" stroke="#231c12" stroke-width="14" stroke-linecap="round"/><g class="a-swing" style="--a:-8deg;--b:8deg;--d:.9s"><path d="M-4-112l34 44-26 46M-4-112l-30 52 26 34" fill="none" stroke="#143d59" stroke-width="20" stroke-linejoin="round" stroke-linecap="round"/><path d="M-28-108q-4-90 28-90t30 90z" fill="#ffd43b"/><path d="M-20-172l-72-14M22-172l72-20" stroke="#ffd43b" stroke-width="15" stroke-linecap="round"/><circle cy="-226" r="30" fill="#ffe0c2"/><path d="M-32-230q2-36 32-36t32 36z" fill="#143d59"/></g><g class="a-spin" style="--d:1.4s"><circle cy="0" r="66" fill="none" stroke="#231c12" stroke-width="15"/>${R(6, (i) => `<path d="M0 0v-62" stroke="#fff" stroke-width="5" transform="rotate(${i * 60})"/>`)}<circle r="13" fill="#231c12"/></g></g></g>`,
  },
  // Capital Returns: money going round, and buildings going up and down with it
  "capital-returns": {
    bg: "#d9e8c5",
    art: `<path d="M0 470h800v130H0z" fill="#5b8c5a"/>
${R(5, (i) => `<g class="a-grow" style="${o(0, 470)};--d:8s;--w:${-i * 1.6}s"><path d="M${212 + i * 78} 470v-${200 + (i % 2) * 50}h60v${200 + (i % 2) * 50}z" fill="${["#143d59", "#c22f27", "#1f6f8b", "#e8862c", "#143d59"][i]}"/>${R(4, (k) => `<path d="M${224 + i * 78} ${440 - k * 44}h14v-20h-14zM${246 + i * 78} ${440 - k * 44}h14v-20h-14z" fill="#ffe28a"/>`)}</g>`)}
<g transform="translate(400 330)"><g class="a-spin" style="--d:16s">${R(12, (i) => `<g transform="rotate(${i * 30}) translate(0 -262)"><circle r="33" fill="#f4b41a"/><circle r="23" fill="none" stroke="#fff" stroke-width="6"/><path d="M0-11v22" stroke="#fff" stroke-width="8" stroke-linecap="round"/></g>`)}</g></g>`,
  },
  // Daring to Succeed: the corner shop that stays open
  "daring-to-succeed": {
    bg: "#3b3f8f",
    art: `<circle cx="630" cy="112" r="56" fill="#ffe28a"/><circle cx="656" cy="96" r="50" fill="#3b3f8f"/>${R(14, (i) => `<circle class="a-pulse" style="--d:${(1 + rnd(i) * 2).toFixed(2)}s" cx="${(rnd(i + 3) * 560).toFixed(0)}" cy="${(rnd(i + 40) * 130).toFixed(0)}" r="4" fill="#fff"/>`)}
${([[70, 0.52, "#ff8a5c"], [730, 0.52, "#5bc0be"]] as [number, number, string][]).map(([x, s, c]) => `<g transform="translate(${x} 480) scale(${s})"><path d="M-150-210h300V0h-300z" fill="#26295f"/><path d="M-160-210h320l20 60h-360z" fill="${c}"/><path class="a-pulse" style="--lo:.5;--d:${1 + s}s" d="M-126-130h150V-30h-150zM50-130h76V0H50z" fill="#ffe28a"/></g>`).join("")}
<path d="M0 480h800v120H0z" fill="#1d1f4d"/><g transform="translate(400 480)"><path d="M-190-250h380V0h-380z" fill="#fff"/><path d="M-160-160h200V-36h-200zM70-160h92V0H70z" fill="#ffd43b"/><path d="M-160-100h200M-160-64h200" stroke="#e8862c" stroke-width="7"/>${R(8, (i) => `<rect x="${-150 + i * 24}" y="${-128 - (i % 3) * 5}" width="15" height="${28 + (i % 3) * 5}" fill="${["#c22f27", "#1f6f8b", "#0e6b4a"][i % 3]}"/>`)}${R(7, (i) => `<path d="M${-210 + i * 60}-250h60v58q-30 34-60 0z" fill="${i % 2 ? "#fff" : "#d6342a"}"/>`)}<g class="a-pulse" style="--lo:.35;--d:.6s"><rect x="-110" y="-330" width="220" height="62" rx="12" fill="#d6342a"/>${R(5, (i) => `<circle cx="${-76 + i * 38}" cy="-299" r="11" fill="#ffe28a"/>`)}</g><circle cx="146" cy="-78" r="7" fill="#231c12"/></g>
${cross(`<path d="M-60 560h120v-28l-26-6-18-30h-50l-20 34z" fill="#ff8a5c"/><circle cx="-32" cy="562" r="15" fill="#fff"/><circle cx="34" cy="562" r="15" fill="#fff"/><path d="M60 540l90 22H60z" fill="#ffe28a" opacity=".6"/>`, 6)}`,
  },
  // Sam Walton: the old pickup, and the dog
  "sam-walton": {
    bg: "#8fd0ef",
    art: `<circle cx="140" cy="120" r="56" fill="#ffe28a"/><g class="a-go" style="--x0:0px;--x:-800px;--d:22s">${cloud(300, 130, 0.9, "#fff")}${cloud(700, 90, 0.7, "#fff")}${cloud(1100, 130, 0.9, "#fff")}${cloud(1500, 90, 0.7, "#fff")}</g>
<g class="a-go" style="--x0:0px;--x:-400px;--d:5s">${R(4, (i) => `<g transform="translate(${i * 400} 0)"><path d="M0 420Q100 290 200 330T400 420z" fill="#6fae5c"/><path d="M296 420v-60" stroke="#7a3f1d" stroke-width="13"/><circle cx="296" cy="330" r="46" fill="#3c7d3c"/></g>`)}</g><path d="M0 416h800v184H0z" fill="#d9b36c"/><g class="a-go" style="--x0:0px;--x:-160px;--d:1s"><path d="M0 548h1000" stroke="#fff" stroke-width="11" stroke-dasharray="90 70"/></g>
<g class="a-bob" style="--y:8px;--d:.3s"><g class="a-swing" style="${o(270, 350)};--a:-4deg;--b:4deg;--d:.5s"><path d="M214 400q-6-86 44-92h34v92z" fill="#fff"/><path d="M262 312q-6-56 46-60 30 0 34 22l36 12q6 24-18 28l-40 2z" fill="#fff"/><path d="M284 262q-34 12-26 66 26 2 34-52z" fill="#7a3f1d"/><circle cx="326" cy="278" r="6" fill="#231c12"/><circle cx="376" cy="288" r="9" fill="#231c12"/></g>
<path d="M170 376h240V286q0-22 22-22h84q18 0 28 16l36 72 60 14q18 6 18 24v82H170z" fill="#d6342a"/><path d="M432 290h70l34 66H432z" fill="#d7ecf7"/><path d="M170 376h240v18H170z" fill="#8d1f1f"/><circle cx="640" cy="410" r="14" fill="#ffe28a"/><path d="M160 458h508v20H160z" fill="#e9e4da"/></g>
${[260, 566].map((x) => `<g class="a-spin" style="${o(x, 480)};--d:.8s"><circle cx="${x}" cy="480" r="47" fill="#231c12"/><circle cx="${x}" cy="480" r="22" fill="#e9e4da"/><path d="M${x} 458v44M${x - 22} 480h44" stroke="#231c12" stroke-width="6"/></g>`).join("")}`,
  },
  // Sohra Peak: the flag at the top
  "sohra-peak-capital-partners-investor-letters": {
    bg: "#ffb03b",
    art: `<g class="a-spin" style="${o(400, 210)};--d:60s">${R(12, (i) => `<path d="M400 210L362-460h76z" fill="#ffc870" transform="rotate(${i * 30} 400 210)"/>`)}</g><path d="M-40 600L170 290 330 520 470 330 640 520 760 390 860 600z" fill="#e8713c"/>
<path d="M110 600L400 150 690 600z" fill="#5b1a3a"/><path d="M400 150L310 290l40-14 34 34 32-36 32 30 42-14z" fill="#fff"/><path d="M400 150L690 600H470z" fill="#3f0f28" opacity=".55"/>
<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:9s" d="M200 590L330 520 270 440 430 390 350 320 430 260 400 166" fill="none" stroke="#ffe28a" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>
<path d="M400 160V52" stroke="#231c12" stroke-width="9"/><g class="a-swing" style="${o(400, 80)};--a:-6deg;--b:10deg;--d:.6s"><path d="M400 54l92 26-92 30z" fill="#d6342a"/></g>
<g class="a-bob" style="--x:90px;--y:0px;--d:7s">${cloud(170, 400, 1.2, "#fff")}</g><g class="a-bob" style="--x:-80px;--y:0px;--d:6s">${cloud(640, 460, 1.3, "#fff")}</g>`,
  },
  // Nomad: a tent on the dunes, and the long walk
  "nomad-investment-partnership-letters-to-partners": {
    bg: "#f08a4b",
    art: `<circle cx="400" cy="230" r="118" fill="#ffd98a"/><path d="M0 380Q180 270 400 350T800 300V600H0z" fill="#d9652b"/>
${cross(R(3, (i) => `<g transform="translate(${-i * 120} 0)"><g class="a-bob" style="--y:7px;--d:${0.5 + i * 0.07}s"><path d="M-44 330q2-34 24-34 12 0 18-26 20 0 24 28 20 2 22 26l18-46q4-14 26-12l10 10q-2 10-20 10l-22 60q-8 14-26 14h-46q-24 0-28-30z" fill="#5b1a1a"/></g><g class="a-swing" style="${o(-30, 350)};--a:-14deg;--b:14deg;--d:.6s"><path d="M-34 346h11v58h-11z" fill="#5b1a1a"/></g><g class="a-swing" style="${o(28, 350)};--a:14deg;--b:-14deg;--d:.6s"><path d="M22 346h11v58H22z" fill="#5b1a1a"/></g></g>`), 26, 0.62)}
<path d="M0 440Q220 350 460 430T800 400V600H0z" fill="#b8481c"/><g transform="translate(400 540)"><path d="M0-190L170 0h-340z" fill="#fff"/><path d="M0-190L60 0h-120z" fill="#d6342a"/><path d="M0-150L30 0h-60z" fill="#5b1a1a"/><path d="M0-190v-34" stroke="#5b1a1a" stroke-width="9"/><g class="a-swing" style="${o(0, -214)};--a:-8deg;--b:12deg;--d:.7s"><path d="M0-226l54 14-54 16z" fill="#ffd98a"/></g></g><path d="M0 550Q260 500 520 550T800 530V600H0z" fill="#93360f"/>`,
  },
  // Beating the Street: a drum, a street, and no rest
  "beating-the-street": {
    bg: "#5fc3a5",
    art: `<path d="M0 600V190h90v-60h70v80h60V90h80v130h50v380zM800 600V160h-80v-60h-74v130h-56V110h-80v110h-50v380z" fill="#37957a"/>${R(24, (i) => `<rect class="a-pulse" style="--lo:.2;--d:${(1 + rnd(i) * 2).toFixed(2)}s" x="${(i % 2 ? 640 : 20) + (Math.floor(i / 2) % 4) * 36}" y="${250 + Math.floor(i / 8) * 60}" width="18" height="28" fill="#ffe28a"/>`)}
<path d="M0 520h800v80H0z" fill="#1d4d40"/>${R(2, (i) => `<ellipse class="a-pulse" style="--lo:0;--d:.3s;--w:${-i * 0.3}s" cx="400" cy="318" rx="${230 + i * 50}" ry="${70 + i * 18}" fill="none" stroke="#fff" stroke-width="10"/>`)}
<g class="a-bob" style="--y:7px;--d:.15s"><path d="M220 320v160q0 58 180 58t180-58V320z" fill="#d6342a"/><path d="M220 332l45 176 45-150 45 176 45-160 45 160 45-176 45 150 45-176" fill="none" stroke="#ffe28a" stroke-width="10" stroke-linejoin="round"/><ellipse cx="400" cy="320" rx="180" ry="56" fill="#fff"/><path d="M220 320a180 56 0 0 0 360 0v26a180 56 0 0 1-360 0z" fill="#231c12"/></g>
<g class="a-swing" style="${o(170, 130)};--a:-20deg;--b:4deg;--d:.3s"><path d="M170 130L356 300" stroke="#7a3f1d" stroke-width="18" stroke-linecap="round"/><circle cx="358" cy="302" r="19" fill="#ffe0c2"/></g><g class="a-swing" style="${o(630, 130)};--a:20deg;--b:-4deg;--d:.3s;--w:-.3s"><path d="M630 130L444 300" stroke="#7a3f1d" stroke-width="18" stroke-linecap="round"/><circle cx="442" cy="302" r="19" fill="#ffe0c2"/></g>`,
  },
  // MegaThreats: a line of dominoes leaning in
  "megathreats": {
    bg: "#d6342a",
    art: `<circle cx="400" cy="300" r="250" fill="#e85a3c"/><circle cx="400" cy="300" r="160" fill="#f4845a"/><path d="M0 500h800v100H0z" fill="#5b0f12"/>
${R(9, (i) => `<g transform="translate(${20 + i * 82} 500)"><g class="a-swing" style="${o(38, 0)};--a:0deg;--b:${20 + (i % 2)}deg;--d:1.3s;--w:${(i * 0.13 - 2.6).toFixed(2)}s">${domino([9, 27, 31, 11, 63, 18, 54, 41, 22][i])}</g></g>`)}
<g transform="translate(740 500)"><path d="M-42 0v-60l42-38 42 38V0z" fill="#ffd43b"/><path d="M-12 0v-36h24V0z" fill="#5b0f12"/></g>
<g class="a-pulse" style="--lo:0;--d:.65s"><path d="M400 60l64 112H336z" fill="#ffd43b"/><path d="M400 98v36M400 150v4" stroke="#5b0f12" stroke-width="13" stroke-linecap="round"/></g>`,
  },
  // Apple in China: telephones down the line, hands of steel
  "apple-in-china": {
    bg: "#e23a2e",
    art: `${R(5, (i) => `<g transform="translate(${80 + i * 160} 0)"><path d="M-3 0h6v70h-6z" fill="#8d1717"/><path d="M-50 70H50l22 36H-72z" fill="#ffd43b"/></g>`)}
${R(6, (i) => cross(`<rect x="-34" y="306" width="68" height="126" rx="13" fill="#231c12"/><rect x="-26" y="320" width="52" height="98" rx="4" fill="${i % 2 ? "#8fd0ef" : "#fff"}"/>${R(6, (k) => `<rect x="${-19 + (k % 2) * 22}" y="${328 + Math.floor(k / 2) * 28}" width="16" height="18" rx="4" fill="${["#5fc3a5", "#ffb03b", "#e8482c", "#3b3f8f", "#f7a8b8", "#5b8c5a"][k]}"/>`)}`, 9, i / 6))}
<path d="M0 432h800v36H0z" fill="#5b0f12"/><g class="a-go" style="--x0:0px;--x:80px;--d:.65s"><path d="M-80 450H900" stroke="#c98d2b" stroke-width="7" stroke-dasharray="46 34"/></g><path d="M60 468h30v132H60zM385 468h30v132h-30zM710 468h30v132h-30z" fill="#5b0f12"/>
${[230, 570].map((x, i) => `<g class="a-swing" style="${o(x, 120)};--a:${i ? 12 : -12}deg;--b:${i ? -10 : 10}deg;--d:1.1s"><path d="M${x} 110v110" stroke="#ffd43b" stroke-width="32" stroke-linecap="round"/><g class="a-swing" style="${o(x, 220)};--a:${i ? -20 : 20}deg;--b:${i ? 14 : -14}deg;--d:1.1s"><path d="M${x} 220v56" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M${x - 24} 306v-28h48v28" fill="none" stroke="#231c12" stroke-width="12"/></g><circle cx="${x}" cy="220" r="21" fill="#231c12"/></g><circle cx="${x}" cy="112" r="28" fill="#231c12"/>`).join("")}
<g class="a-bob" style="--y:10px;--d:1.2s"><path d="M400 206c44-30 96 4 88 66-8 56-48 86-88 66-40 20-80-10-88-66-8-62 44-96 88-66z" fill="#5fae3c"/><path d="M400 206q4-30 26-42" fill="none" stroke="#5b0f12" stroke-width="10" stroke-linecap="round"/><path d="M412 190q34-38 66-14-24 32-66 14z" fill="#2f7d32"/></g>`,
  },
  // Against the Gods: dice in the air
  "against-the-gods": {
    bg: "#4a2c82",
    art: `${R(10, (i) => `<g class="a-spin" style="${o(400, 300)};--d:90s"><path d="M400 300L350-420h100z" fill="#5a3a97" transform="rotate(${i * 36} 400 300)"/></g>`)}
${([[400, 270, 1.5, "#fff", "#d6342a", 5, 9, -44], [190, 190, 0.9, "#ffd43b", "#231c12", 3, -7, 36], [610, 170, 0.85, "#5fc3a5", "#231c12", 6, 8, 30], [600, 450, 1, "#ff7d5a", "#fff", 2, -10, -30], [200, 460, 1, "#fff", "#231c12", 4, 11, -34]] as [number, number, number, string, string, number, number, number][]).map(([x, y, s, c, p, n, d, up]) => `<g class="a-bob" style="--y:${up}px;--d:${Math.abs(d) / 5}s"><g transform="translate(${x} ${y}) scale(${s})"><g class="a-spin" style="--d:${Math.abs(d)}s;--r:${d < 0 ? -360 : 360}deg"><rect x="-66" y="-66" width="132" height="132" rx="24" fill="${c}"/>${([[0, 0], [-34, -34], [34, 34], [34, -34], [-34, 34], [-34, 0], [34, 0]] as [number, number][]).filter((_, i) => (n % 2 && i === 0) || (n > 1 && (i === 1 || i === 2)) || (n > 3 && (i === 3 || i === 4)) || (n === 6 && i > 4)).map(([a, b]) => `<circle cx="${a}" cy="${b}" r="13" fill="${p}"/>`).join("")}</g></g></g>`).join("")}`,
  },
  // Poor Richard's Almanack: a key, a kite and some weather
  "poor-richards-almanack": {
    bg: "#5b7fa6",
    art: `<g class="a-pulse" style="--lo:0;--d:2.6s;--e:cubic-bezier(.9,0,1,.3)"><path d="M470 120l-70 120h48l-52 120 130-150h-54l52-90z" fill="#ffe14a"/></g>
<g class="a-bob" style="--x:40px;--y:0px;--d:5s">${cloud(180, 110, 1.7, "#34516f")}${cloud(560, 90, 2, "#34516f")}</g>${R(22, (i) => `${fall(`<path d="M${(rnd(i + 8) * 900).toFixed(0)} 0l-7 40" stroke="#a9cfe8" stroke-width="6" stroke-linecap="round"/>`, 1 + rnd(i) * 0.7, rnd(i + 3), false, -90)}`)}
<path d="M0 520Q240 450 470 510T800 490V600H0z" fill="#2f5d3a"/>
<g class="a-swing" style="${o(560, 560)};--a:-5deg;--b:5deg;--d:1.5s"><path d="M306 210Q360 420 560 540" fill="none" stroke="#fff" stroke-width="5"/><path d="M306 80l84 120-84 150-84-150z" fill="#d6342a"/><path d="M306 80l84 120-84 0zM306 200v150l-84-150z" fill="#ffd43b"/><path d="M306 350q-34 34 0 62t0 62" fill="none" stroke="#ffd43b" stroke-width="8"/><path d="M296 404l-26-12v26zM296 404l26-12v26zM310 470l-26-12v26zM310 470l26-12v26z" fill="#d6342a"/><g class="a-swing" style="${o(470, 480)};--a:-24deg;--b:24deg;--d:.6s"><circle cx="470" cy="496" r="16" fill="none" stroke="#ffd43b" stroke-width="9"/><path d="M470 512v46M470 540h17M470 555h17" stroke="#ffd43b" stroke-width="9"/></g></g>`,
  },
  // The Autobiography of Benjamin Franklin: the press, all day
  "the-autobiography-of-benjamin-franklin": {
    bg: "#e9c46a",
    art: `<path d="M0 510h800v90H0z" fill="#8a4b22"/><path d="M190 520V80h46v440zM564 520V80h46v440z" fill="#5b2c12"/><path d="M160 60h480v50H160zM180 250h440v26H180z" fill="#7a3f1d"/>
<g class="a-bob" style="--y:62px;--d:1.1s;--e:cubic-bezier(.6,0,.3,1)"><path d="M384 130h32v170h-32z" fill="#d9d4c8"/><path d="M384 156l32 14M384 186l32 14M384 216l32 14M384 246l32 14" stroke="#8c8574" stroke-width="8"/><path d="M270 300h260v40H270z" fill="#231c12"/></g><g class="a-swing" style="${o(400, 230)};--a:-14deg;--b:16deg;--d:1.1s"><path d="M400 230l210-26" stroke="#c22f27" stroke-width="17" stroke-linecap="round"/><circle cx="612" cy="204" r="18" fill="#c22f27"/></g>
<path d="M236 430h328v34H236z" fill="#5b2c12"/><path d="M270 408h260v22H270z" fill="#fff"/>
${R(4, (i) => `<g class="a-go" style="--x0:0px;--x:${i % 2 ? 460 : -460}px;--y:${i % 2 ? 90 : 60}px;--d:4.4s;--w:${-i * 1.1}s;--e:cubic-bezier(.4,0,.8,.6)"><g transform="translate(400 430)"><path d="M-54-30H54V44H-54z" fill="#fff"/><path d="M-40-14h80M-40 2h80M-40 18h50" stroke="#231c12" stroke-width="6"/></g></g>`)}
<path d="M236 464h328v20H236z" fill="#7a3f1d"/>`,
  },
  // How to Win Friends in the Digital Age: two telephones getting along
  "how-to-win-friends-and-influence-people-in-the-digital-age": {
    bg: "#6fd3e8",
    art: `${([[250, "#ff5f7e", -9, 0], [550, "#1f49c9", 9, -0.7]] as [number, string, number, number][]).map(([x, c, r, w]) => `<g class="a-swing" style="${o(x, 600)};--a:${r - 3}deg;--b:${r + 4}deg;--d:1.2s;--w:${w}s"><rect x="${x - 98}" y="210" width="196" height="356" rx="34" fill="#231c12"/><rect x="${x - 80}" y="234" width="160" height="308" rx="16" fill="${c}"/><circle cx="${x - 32}" cy="350" r="12" fill="#fff"/><circle cx="${x + 32}" cy="350" r="12" fill="#fff"/><path d="M${x - 44} 400q44 56 88 0z" fill="#fff"/><circle cx="${x - 56}" cy="394" r="13" fill="#fff" opacity=".35"/><circle cx="${x + 56}" cy="394" r="13" fill="#fff" opacity=".35"/></g>`).join("")}
${R(6, (i) => `<g class="a-go" style="--y0:60px;--y:-460px;--x:${i % 2 ? 40 : -40}px;--d:4.2s;--w:${-i * 0.7}s"><g class="a-pulse" style="--lo:0;--d:2.1s;--w:${-i * 0.7}s"><g transform="translate(${[250, 550, 330, 470, 210, 590][i]} 260) scale(${i % 3 ? 1 : 1.3})">${i % 2 ? `<path d="M0 34C-56-4-36-44-12-38Q-2-36 0-24 2-36 12-38C36-44 56-4 0 34z" fill="#ff5f7e"/>` : `<path d="M-44-34h88q12 0 12 12v32q0 12-12 12H2l-22 22v-22h-24q-12 0-12-12v-32q0-12 12-12z" fill="#fff"/><path d="M-30-6h60" stroke="#1f49c9" stroke-width="8" stroke-dasharray="1 22" stroke-linecap="round"/>`}</g></g></g>`)}`,
  },
  // Influence: a magnet, and everybody going along
  "influence": {
    bg: "#f9d423",
    art: `${R(4, (i) => `<path class="a-pulse" style="--lo:0;--d:.8s;--w:${-i * 0.2}s" d="M${400 - 70 - i * 46} ${300 + i * 22}q${70 + i * 46} ${60 + i * 26} ${140 + i * 92} 0" fill="none" stroke="#e8862c" stroke-width="13" stroke-linecap="round"/>`)}
<g class="a-swing" style="${o(400, 60)};--a:-7deg;--b:7deg;--d:1.4s"><path d="M262 270V160a138 138 0 0 1 276 0v110h-84V160a54 54 0 0 0-108 0v110z" fill="#d6342a"/><path d="M262 214h84v56h-84zM454 214h84v56h-84z" fill="#fff"/></g>
${R(11, (i) => {
      const x = 60 + i * 68;
      return `<g class="a-bob" style="--y:${-70 + Math.abs(i - 5) * 12}px;--x:${(5 - i) * 9}px;--d:${(0.45 + rnd(i) * 0.4).toFixed(2)}s"><g transform="translate(${x} ${540 - (i % 2) * 24})"><circle cy="-74" r="23" fill="${["#ffe0c2", "#8a5232", "#d9a06f"][i % 3]}"/><path d="M-26 6q0-54 26-54T26 6z" fill="${["#143d59", "#0e6b4a", "#7b1e3a", "#1f49c9"][i % 4]}"/><path d="M-20-36l-16-44M20-36l16-44" stroke="${["#143d59", "#0e6b4a", "#7b1e3a", "#1f49c9"][i % 4]}" stroke-width="11" stroke-linecap="round"/></g></g>`;
    })}`,
  },
};
