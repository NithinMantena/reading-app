// Science, history, ideas and stories.
import { cloud, cross, fall, fish, o, R, rnd, stars, tide, type SceneArt } from "../kit";

const turtle = (shell: string, skin: string): string =>
  `<ellipse cx="92" cy="10" rx="30" ry="22" fill="${skin}"/><circle cx="100" cy="4" r="5" fill="#231c12"/><path d="M-66 20h30v24h-30zM36 20h30v24H36z" fill="${skin}"/><path d="M-90 26q0-76 90-76T90 26z" fill="${shell}"/><path d="M-90 26H90v11H-90z" fill="${skin}"/><path d="M-26-10h52l14 34H-40z" fill="${skin}" opacity=".55"/>`;

const duckling = (c: string, beak: string): string =>
  `<path d="M-52-26q-20-22-22-40 26 4 40 18 20-8 40-2v-22a27 27 0 1 1 52 10q-2 12-10 18 4 60-52 60-44 0-48-42z" fill="${c}"/><path d="M56-84l28 10-28 10z" fill="${beak}"/><circle cx="38" cy="-82" r="5" fill="#231c12"/>`;

const quill = (c: string): string =>
  `<path d="M0 0C10-90 40-190 120-260 130-160 90-60 20-24z" fill="${c}"/><path d="M0 0C30-90 66-180 120-260" fill="none" stroke="#fff" stroke-width="5"/><path d="M0 0l10-34 12 10z" fill="#231c12"/>`;

const page = (w: number, h: number, c: string, ink: string): string =>
  `<path d="M${-w / 2} ${-h / 2}h${w}v${h}h${-w}z" fill="${c}"/>${R(Math.floor(h / 24) - 1, (i) => `<path d="M${-w / 2 + 14} ${-h / 2 + 24 + i * 22}h${i % 3 === 2 ? w * 0.5 : w - 28}" stroke="${ink}" stroke-width="6"/>`)}`;

export const IDEAS: Record<string, SceneArt> = {
  // The Sixth Extinction: a golden frog, and the ones that are going
  "the-sixth-extinction": {
    bg: "#1f7a5c",
    art: `${R(7, (i) => `<path d="M${i * 140 - 60} -20q90 150 10 330-90-170-10-330z" fill="${i % 2 ? "#2c9d6b" : "#186349"}"/>`)}
${([[130, 420, 0.55, 0], [670, 420, 0.55, -1.6], [210, 250, 0.4, -0.8], [600, 240, 0.4, -2.2]] as [number, number, number, number][]).map(([x, y, s, w]) => `<g class="a-pulse" style="--lo:.04;--d:2.8s;--w:${w}s"><g transform="translate(${x} ${y}) scale(${s})"><path d="M-130 80q-40-110 60-120 0-60 40-60t30 34q30-34 60-10t-6 70q90 10 76 86z" fill="#0f4a37"/></g></g>`).join("")}
<path d="M-20 520Q400 420 820 520V620H-20z" fill="#7ed36f"/><path d="M0 552Q400 452 800 552" fill="none" stroke="#2f8f4e" stroke-width="9"/>
<g class="a-bob" style="--y:-20px;--d:.9s"><path d="M300 480q-64 6-92-28 66-60 100-26zM500 480q64 6 92-28-66-60-100-26z" fill="#e09a00"/><path d="M280 470q-20-150 120-150t120 150z" fill="#ffc400"/><ellipse cx="400" cy="316" rx="112" ry="76" fill="#ffc400"/><circle cx="326" cy="258" r="38" fill="#ffc400"/><circle cx="474" cy="258" r="38" fill="#ffc400"/><circle cx="326" cy="256" r="23" fill="#231c12"/><circle cx="474" cy="256" r="23" fill="#231c12"/><circle cx="334" cy="248" r="7" fill="#fff"/><circle cx="482" cy="248" r="7" fill="#fff"/><path d="M322 338q78 44 156 0" fill="none" stroke="#231c12" stroke-width="8" stroke-linecap="round"/><g fill="#231c12"><circle cx="360" cy="424" r="13"/><circle cx="426" cy="444" r="17"/><circle cx="456" cy="404" r="9"/></g></g><path d="M318 490l-34 14M482 490l34 14" stroke="#ffc400" stroke-width="24" stroke-linecap="round"/>`,
  },
  // The Constitution of the United States: the house, and the flag over it
  "the-constitution-of-the-united-states": {
    bg: "#f3e6cf",
    art: `<g class="a-go" style="--x0:0px;--x:-800px;--d:38s">${R(4, (i) => cloud(140 + i * 400, 120 + (i % 2) * 40, 1.1, "#fff"))}</g><path d="M0 510h800v90H0z" fill="#5b8c5a"/>
<path d="M394 30h12v160h-12z" fill="#231c12"/><g class="a-swing" style="${o(406, 70)};--a:-3deg;--b:5deg;--d:.7s"><path d="M406 34h176v98H406z" fill="#fff"/>${R(4, (i) => `<path d="M406 ${34 + i * 28}h176v14H406z" fill="#c22f27"/>`)}<path d="M406 34h74v56h-74z" fill="#1c3f94"/>${R(6, (i) => `<circle cx="${420 + (i % 3) * 23}" cy="${50 + Math.floor(i / 3) * 24}" r="5" fill="#fff"/>`)}</g>
<path d="M180 270L400 170l220 100z" fill="#c22f27"/><path d="M250 260l150-66 150 66z" fill="#fff"/><circle cx="400" cy="234" r="17" fill="#1c3f94"/><path d="M180 270h440v30H180z" fill="#fff"/><path d="M200 300h400v180H200z" fill="#1c3f94"/>
${R(6, (i) => `<path d="M${212 + i * 70} 300h28v180h-28z" fill="#fff"/><path d="M${206 + i * 70} 300h40v12h-40zM${206 + i * 70} 468h40v12h-40z" fill="#e3d2a8"/>`)}<path d="M176 480h448v18H176zM152 498h496v18H152zM128 516h544v18H128z" fill="#fff"/><path d="M176 494h448v5H176zM152 512h496v5H152zM128 530h544v6H128z" fill="#d9c79c"/>
${R(3, (i) => `<g class="a-pulse" style="--lo:.25;--d:1.2s;--w:${-i * 0.8}s"><path d="M${316 + i * 70} 360h20v108h-20z" fill="#ffc845"/></g>`)}`,
  },
  // Noise: the same target, and nobody hitting the same spot
  "noise": {
    bg: "#0b7285",
    art: `${([[400, 300, 1.35, 0], [90, 130, 0.62, 20], [710, 470, 0.62, 40]] as [number, number, number, number][]).map(([x, y, s, k]) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="172" fill="#fff"/><circle r="136" fill="#e8482c"/><circle r="100" fill="#fff"/><circle r="64" fill="#e8482c"/><circle r="28" fill="#fff"/>${R(13, (i) => {
      const a = rnd(i + k) * 6.28, d = 24 + rnd(i + k + 50) * 150;
      return `<g class="a-pulse" style="--lo:0;--d:${(0.8 + rnd(i + k + 9) * 1.4).toFixed(2)}s;--w:${(-rnd(i + k + 4) * 2).toFixed(2)}s"><circle cx="${(Math.cos(a) * d).toFixed(0)}" cy="${(Math.sin(a) * d).toFixed(0)}" r="14" fill="#231c12"/></g>`;
    })}</g>`).join("")}
${R(2, (i) => `<g class="a-go" style="--x0:0px;--x:-160px;--d:${1.4 + i * 0.5}s"><path d="M-10 ${i ? 560 : 44}${R(24, (k) => `l20 ${(k % 2 ? 1 : -1) * [22, 44, 14, 34][k % 4]}l20 ${(k % 2 ? -1 : 1) * [22, 44, 14, 34][k % 4]}`)}" fill="none" stroke="#ffd43b" stroke-width="9" stroke-linejoin="round"/></g>`)}`,
  },
  // A Brief History of Time: turtles, all the way down
  "a-brief-history-of-time": {
    bg: "#231a4d",
    art: `${stars(34, 600, "#fff")}<g class="a-spin" style="${o(400, 300)};--d:80s"><ellipse cx="400" cy="300" rx="360" ry="120" fill="none" stroke="#4b3a94" stroke-width="16" stroke-dasharray="120 60"/><ellipse cx="400" cy="300" rx="280" ry="250" fill="none" stroke="#3a2c78" stroke-width="16" stroke-dasharray="60 90"/></g>
${R(6, (i) => {
      const s = 0.72 + i * 0.17, y = [142, 206, 284, 376, 482, 606][i];
      return `<g class="a-swing" style="${o(400, 640)};--a:${-2.4 + i * 0.4}deg;--b:${2.4 - i * 0.4}deg;--d:1.6s;--w:${i * 0.12}s"><g transform="translate(400 ${y}) scale(${i % 2 ? -s : s} ${s})">${turtle(["#ff8a5c", "#5fd3a8", "#ffd43b", "#ff6fa3", "#5fb8ee", "#ffb03b"][i], ["#ffd9a0", "#c9f2df", "#fff3c4", "#ffd0e0", "#d7ecf7", "#ffe28a"][i])}</g></g>`;
    })}
<g class="a-swing" style="${o(400, 640)};--a:-2.4deg;--b:2.4deg;--d:1.6s"><ellipse cx="400" cy="100" rx="98" ry="22" fill="#5fb8ee"/><path d="M330 92q24-14 60-6t30 14-64 8zM430 86q30-6 46 8t-34 6z" fill="#5fae3c"/></g>`,
  },
  // Harry Potter and the Sorcerer's Stone: the post comes by owl
  "harry-potter-and-the-sorcerers-stone": {
    bg: "#27306b",
    art: `${stars(30, 380, "#ffe9b8")}<circle cx="400" cy="230" r="170" fill="#ffe28a"/><circle cx="340" cy="180" r="24" fill="#f5cf62"/><circle cx="470" cy="290" r="34" fill="#f5cf62"/>
<path d="M0 600V500l80-40 70 30V380l34-60 34 60v80h50V340l44-84 44 84v110h80V390l36-64 36 64v70h60V360l40-70 40 70v120l90-20 62 40v100z" fill="#141a42"/>${R(12, (i) => `<rect class="a-pulse" style="--lo:.3;--d:${(1 + rnd(i) * 2).toFixed(2)}s" x="${[176, 304, 304, 474, 640, 176, 340, 420, 540, 700, 250, 600][i]}" y="${[400, 360, 420, 410, 380, 450, 500, 510, 500, 510, 510, 470][i]}" width="16" height="26" rx="8" fill="#ffb03b"/>`)}
<g class="a-bob" style="--y:34px;--x:26px;--d:1.8s"><g transform="translate(400 220)"><g class="a-swing" style="${o(-30, -10)};--a:-26deg;--b:22deg;--d:.42s"><path d="M-30-30Q-150-110-236-40q34 4 40 24 26-4 36 20 26-6 40 18 30-8 50 14z" fill="#fff"/></g><g class="a-swing" style="${o(30, -10)};--a:26deg;--b:-22deg;--d:.42s"><path d="M30-30Q150-110 236-40q-34 4-40 24-26-4-36 20-26-6-40 18-30-8-50 14z" fill="#fff"/></g><path d="M-56-30q0-64 56-64t56 64q0 100-56 124-56-24-56-124z" fill="#f3ead3"/><path d="M-52-86l30 14M52-86l-30 14" stroke="#f3ead3" stroke-width="20" stroke-linecap="round"/><circle cx="-23" cy="-38" r="23" fill="#ffb03b"/><circle cx="23" cy="-38" r="23" fill="#ffb03b"/><circle cx="-23" cy="-38" r="11" fill="#141a42"/><circle cx="23" cy="-38" r="11" fill="#141a42"/><path d="M-9-22h18L0-2z" fill="#e8862c"/><path d="M-26 22l10 10 10-10M6 22l10 10 10-10M-10 46l10 10 10-10" fill="none" stroke="#c9b98c" stroke-width="6"/>
<g class="a-swing" style="${o(0, 90)};--a:-9deg;--b:9deg;--d:.8s"><path d="M-58 100H58v76H-58z" fill="#fff6d8"/><path d="M-58 100L0 146l58-46" fill="none" stroke="#c9a55a" stroke-width="7"/><circle cy="146" r="16" fill="#d6342a"/></g></g></g>`,
  },
  // Harry Potter and the Chamber of Secrets: something in the pipes
  "harry-potter-and-the-chamber-of-secrets": {
    bg: "#0e4d45",
    art: `<g fill="none" stroke="#0a3a34" stroke-width="6">${R(9, (i) => `<path d="M0 ${i * 75}h800"/>`)}${R(36, (i) => `<path d="M${(i % 6) * 150 + (Math.floor(i / 6) % 2 ? 75 : 0)} ${Math.floor(i / 6) * 75 * 1.5}v75"/>`)}</g>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-60 520H620q90 0 90-85t-90-85H200q-90 0-90-85t90-85H480" stroke="#1c8a5a" stroke-width="84"/><path class="a-dash" style="--d:2.4s;--o:-88" stroke-dasharray="44 44" d="M-60 520H620q90 0 90-85t-90-85H200q-90 0-90-85t90-85H480" stroke="#7ed957" stroke-width="54" stroke-linecap="butt"/></g>
<g class="a-swing" style="${o(470, 180)};--a:-5deg;--b:7deg;--d:1.3s"><path d="M460 122q110-20 170 34 14 20 0 40-60 56-170 40z" fill="#1c8a5a"/><circle cx="560" cy="156" r="19" fill="#ffd43b"/><path d="M560 140v32" stroke="#231c12" stroke-width="8" stroke-linecap="round"/><path d="M520 206q60 14 116-20" fill="none" stroke="#0a3a34" stroke-width="7"/><path d="M548 208l8 26 10-28zM600 198l10 24 8-32z" fill="#fff"/><g class="a-pulse" style="--lo:0;--d:.35s"><path d="M640 178h54l22-15M694 178l22 15" fill="none" stroke="#ff5a45" stroke-width="8" stroke-linecap="round"/></g></g>
${R(5, (i) => `<g class="a-go" style="--y0:0px;--y:220px;--d:${1.6 + rnd(i)}s;--w:${-i * 0.6}s;--e:cubic-bezier(.6,0,1,.6)"><path d="M${120 + i * 145} ${-30 + (i % 2) * 330}q15 24 0 34-15-10 0-34z" fill="#9fe3ea"/></g>`)}`,
  },
  // A City on Mars: domes, a rover and two moons
  "a-city-on-mars": {
    bg: "#f2a07b",
    art: `<circle cx="180" cy="110" r="34" fill="#ffe0c2"/><g class="a-bob" style="--x:-160px;--y:26px;--d:9s"><circle cx="650" cy="80" r="19" fill="#ffe0c2"/></g><path d="M0 330L120 250 230 330 380 220 540 330 660 260 800 330V600H0z" fill="#d96a45"/><path d="M0 400Q300 350 800 400V600H0z" fill="#b5452a"/>
${([[400, 430, 1.25, "#5fae3c"], [214, 440, 0.8, "#ffd43b"], [590, 440, 0.85, "#5fb8ee"]] as [number, number, number, string][]).map(([x, y, s, c], i) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-112 0a112 112 0 0 1 224 0z" fill="#d7ecf7"/><path d="M-84 0v-40h34v-26h34V0zM8 0v-62h30v22h34V0z" fill="${c}"/>${R(5, (k) => `<rect class="a-pulse" style="--lo:.2;--d:${(0.8 + rnd(i * 5 + k) * 1.6).toFixed(2)}s" x="${[-74, -40, -40, 16, 50][k]}" y="${[-28, -50, -26, -46, -26][k]}" width="13" height="15" fill="#fff"/>`)}<path d="M-112 0a112 112 0 0 1 224 0M0-112V0M-60-94Q-84-40-78 0M60-94Q84-40 78 0" fill="none" stroke="#fff" stroke-width="7"/><path d="M-122 0h244v15h-244z" fill="#5b1a1a"/></g>`).join("")}
<path d="M0 520Q400 480 800 530V600H0z" fill="#8d2f1c"/>${cross(`<g class="a-bob" style="--y:6px;--d:.3s"><path d="M-54 500H54v-28h-20l-12-24h-46v24h-30z" fill="#fff"/><path d="M-18 456h32l8 16h-40z" fill="#143d59"/><path d="M-44 472v-46M-58 422h28" stroke="#231c12" stroke-width="7"/></g>${[-36, 0, 36].map((x) => `<g class="a-spin" style="${o(x, 510)};--d:1s"><circle cx="${x}" cy="510" r="16" fill="#231c12"/><path d="M${x} 498v24" stroke="#fff" stroke-width="4"/></g>`).join("")}`, 13, 0.3)}`,
  },
  // Discourse on the Sciences and Arts: garlands of flowers over the iron chains
  "discourse-on-the-sciences-and-arts-first-discourse": {
    bg: "#b9a4e0",
    art: `<path d="M50 0h90v600H50zM660 0h90v600h-90z" fill="#fff"/>${R(6, (i) => `<path d="M${62 + (i % 3) * 26 + (i > 2 ? 610 : 0)} 40v520" stroke="#d9cdf0" stroke-width="8"/>`)}<path d="M30 0h130v40H30zM30 560h130v40H30zM640 0h130v40H640zM640 560h130v40H640z" fill="#efe8fb"/>
${([[130, 0, 1.9], [310, 1, 2.3], [480, 2, 1.7]] as [number, number, number][]).map(([y, k, d]) => `<g class="a-swing" style="${o(400, y - 260)};--a:-3deg;--b:3deg;--d:${d}s">${R(13, (i) => {
      const t = i / 12, x = 130 + t * 540, yy = y + Math.sin(t * Math.PI) * 90, a = Math.cos(t * Math.PI) * 28;
      return `<g transform="translate(${x.toFixed(0)} ${yy.toFixed(0)}) rotate(${a.toFixed(0)})"><ellipse rx="30" ry="${i % 2 ? 6 : 17}" fill="none" stroke="#3a3350" stroke-width="11"/></g>`;
    })}${R(7, (i) => {
      const t = (i + 0.5) / 7, x = 130 + t * 540, yy = y + Math.sin(t * Math.PI) * 90;
      return `<g transform="translate(${x.toFixed(0)} ${yy.toFixed(0)})"><path d="M-44 14q20-26 40-4-20 24-40 4zM44 10q-20-26-40-4 20 24 40 4z" fill="#2f8f4e"/><g class="a-swing" style="--a:-20deg;--b:20deg;--d:${(1 + rnd(i + k) * 0.8).toFixed(2)}s">${R(5, (p) => `<circle cy="-18" r="15" fill="${["#ff5f7e", "#ffd43b", "#fff"][(i + k) % 3]}" transform="rotate(${p * 72})"/>`)}<circle r="10" fill="${(i + k) % 3 === 1 ? "#e8482c" : "#ffb03b"}"/></g></g>`;
    })}</g>`).join("")}`,
  },
  // The Hobbit: a round door in a hill, with the kettle on
  "the-hobbit-or-there-and-back-again": {
    bg: "#a7dcf0",
    art: `<circle cx="640" cy="110" r="60" fill="#ffe28a"/><path d="M420 330L560 120l70 90 50-60 160 190z" fill="#7fa7c9"/><path d="M560 120l-40 60 34-8 26 20 18-26z" fill="#fff"/>
<path d="M270 190h44v-90h-44z" fill="#a8582e"/>${R(4, (i) => `<g class="a-go" style="--y0:0px;--y:-170px;--x:70px;--d:5s;--w:${-i * 1.25}s"><g class="a-pulse" style="--lo:0;--d:2.5s;--dir:alternate-reverse;--w:${-i * 1.25}s"><ellipse cx="292" cy="88" rx="30" ry="15" fill="none" stroke="#fff" stroke-width="11"/></g></g>`)}
<path d="M-60 600Q20 150 390 150T860 600z" fill="#5fae3c"/><path d="M330 600q20-60 70-80 60 20 80 80z" fill="#e9c98f"/>
<circle cx="400" cy="386" r="142" fill="#7a3f1d"/><circle cx="400" cy="386" r="116" fill="#1c7a4a"/>${R(5, (i) => `<path d="M${330 + i * 35} ${386 - [93, 111, 116, 111, 93][i]}v${2 * [93, 111, 116, 111, 93][i]}" stroke="#14593a" stroke-width="6"/>`)}<circle cx="400" cy="386" r="13" fill="#ffd43b"/>
${[166, 634].map((x, i) => `<circle cx="${x}" cy="400" r="44" fill="#7a3f1d"/><circle class="a-pulse" style="--lo:.55;--d:${0.8 + i * 0.3}s" cx="${x}" cy="400" r="32" fill="#ffd43b"/><path d="M${x - 32} 400h64M${x} 368v64" stroke="#7a3f1d" stroke-width="7"/>`).join("")}
${R(12, (i) => `<g transform="translate(${[40, 90, 150, 220, 250, 560, 600, 660, 710, 760, 120, 690][i]} ${[540, 500, 560, 510, 570, 560, 510, 560, 510, 550, 460, 460][i]})"><g class="a-swing" style="--a:-12deg;--b:12deg;--d:${(1 + rnd(i)).toFixed(2)}s"><path d="M0 0v-30" stroke="#2f7d32" stroke-width="6"/><circle cy="-36" r="12" fill="${["#ff5f7e", "#ffd43b", "#fff"][i % 3]}"/></g></g>`)}`,
  },
  // The Nurture Assumption: following each other, not mother
  "the-nurture-assumption": {
    bg: "#79c7f2",
    art: `<path d="M0 0h800v190H0z" fill="#cdebfa"/><path d="M0 200Q200 150 420 196T800 180V260H0z" fill="#7cc36a"/>${tide(236, "#4fb0e6", 9)}
${cross(`<g transform="translate(0 270) scale(1.25)"><g class="a-swing" style="--a:-3deg;--b:3deg;--d:.9s">${duckling("#fff", "#ff8a1f")}</g></g>`, 17, 0.35, false)}
${tide(318, "#2f94d1", 6, true)}
<g class="a-go" style="--x0:0px;--x:-160px;--d:3.2s">${R(7, (i) => `<g transform="translate(${i * 160 + 30} ${400 + (i % 2) * 0})"><g class="a-bob" style="--y:-16px;--d:.4s;--w:${-(i % 2) * 0.4}s"><g transform="scale(-1.15 1.15)">${duckling("#ffd43b", "#ff7a1f")}<path d="M20-92h34v13q-8 10-17 0-9 10-17 0z" fill="#231c12"/></g></g></g>`)}</g>
${tide(436, "#1d78b5", 4)}${tide(520, "#125a8c", 3, true)}`,
  },
  // Gilgamesh: the great walls of Uruk
  "gilgamesh": {
    bg: "#f4a63a",
    art: `<g class="a-spin" style="${o(400, 200)};--d:50s">${R(16, (i) => `<path d="M400 200l-14-250h28z" fill="${i % 2 ? "#ffc96b" : "#ffe28a"}" transform="rotate(${i * 22.5} 400 200)"/>`)}</g><circle cx="400" cy="200" r="98" fill="#fff3c4"/>
<path d="M70 480l30-96h600l30 96zM170 384l26-88h408l26 88zM280 296l22-80h196l22 80z" fill="#b5521f"/><path d="M100 384h600v14H100zM196 296h408v14H196zM302 216h196v14H302z" fill="#e07a35"/><path d="M356 480l26-264h36l26 264z" fill="#7b2f12"/>${R(13, (i) => `<path d="M${380 - i * 1.9} ${236 + i * 19}h${40 + i * 3.8}" stroke="#e07a35" stroke-width="6"/>`)}
${R(14, (i) => `<path d="M${120 + i * 42 + (i > 5 ? 20 : 0)} 474v-46q12-22 24 0v46z" fill="${i > 4 && i < 8 ? "none" : "#7b2f12"}"/>`)}
<path d="M0 476h800v124H0z" fill="#1f7a8c"/>${tide(500, "#2a9fb0", 5, false, 22)}${tide(550, "#17616f", 4, true, 22)}
${R(10, (i) => `<g class="a-swing" style="${o(i < 5 ? 20 + i * 24 : 680 + (i - 5) * 24, 600)};--a:-4deg;--b:6deg;--d:${(1.2 + rnd(i)).toFixed(2)}s"><path d="M${i < 5 ? 20 + i * 24 : 680 + (i - 5) * 24} 610V${370 + rnd(i) * 90}" stroke="#2f5d3a" stroke-width="8"/><ellipse cx="${i < 5 ? 20 + i * 24 : 680 + (i - 5) * 24}" cy="${(360 + rnd(i) * 90).toFixed(0)}" rx="9" ry="30" fill="#5b1a1a"/></g>`)}`,
  },
  // Speed Reading: lines going by at a gallop
  "speed-reading": {
    bg: "#ff5c8a",
    art: `${R(14, (i) => `<g class="a-go" style="--x0:900px;--x:-400px;--d:${(0.7 + rnd(i) * 0.8).toFixed(2)}s;--w:${(-rnd(i + 6) * 2).toFixed(2)}s;transform:translateX(${(rnd(i + 6) * 760).toFixed(0)}px)"><path d="M0 ${30 + i * 42}h${(90 + rnd(i) * 190).toFixed(0)}" stroke="${i % 3 ? "#ff8fb0" : "#fff"}" stroke-width="11" stroke-linecap="round"/></g>`)}
<g class="a-bob" style="--y:10px;--d:.3s"><path d="M400 180Q280 120 130 160v290q150-40 270 20 120-60 270-20V160q-150-40-270 20z" fill="#231c12"/><path d="M400 172Q286 116 150 148v276q140-32 250 24z" fill="#fff"/><path d="M400 172Q514 116 650 148v276q-140-32-250 24z" fill="#fff3f7"/>
${R(8, (i) => `<path d="M182 ${188 + i * 28}q100-18 188 16" fill="none" stroke="#e3d9de" stroke-width="11"/><path d="M430 ${204 + i * 28}q88-34 188-16" fill="none" stroke="#e3d9de" stroke-width="11"/><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:1.9s;--w:${(i * 0.11 - 1.9).toFixed(2)}s" d="M182 ${188 + i * 28}q100-18 188 16" fill="none" stroke="#231c12" stroke-width="11"/><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:1.9s;--w:${(i * 0.11 - 0.95).toFixed(2)}s" d="M430 ${204 + i * 28}q88-34 188-16" fill="none" stroke="#231c12" stroke-width="11"/>`)}</g>`,
  },
  // Foundation: the galaxy, worked out in advance
  "foundation": {
    bg: "#3a1c71",
    art: `${stars(30, 600, "#fff")}<g transform="translate(400 300) scale(1 .78)"><g class="a-spin" style="--d:46s">${R(130, (i) => {
      const arm = i % 3, t = Math.floor(i / 3) / 43, a = arm * 2.094 + t * 3.6 + (rnd(i) - 0.5) * 0.34, r = 40 + t * 330;
      return `<circle cx="${(Math.cos(a) * r).toFixed(0)}" cy="${(Math.sin(a) * r).toFixed(0)}" r="${(7 + rnd(i + 3) * 12 * (1.15 - t)).toFixed(1)}" fill="${["#ffd43b", "#ff8a5c", "#fff", "#ff6fa3"][Math.floor(rnd(i + 8) * 4)]}"/>`;
    })}<circle r="62" fill="#ffe28a"/><circle r="36" fill="#fff"/></g></g>
<g fill="none" stroke="#5fd3e8" stroke-width="5"><circle cx="400" cy="300" r="150" stroke-dasharray="6 16"/><circle cx="400" cy="300" r="250" stroke-dasharray="6 16"/></g><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:7s" d="M130 480Q250 470 300 380T440 330 540 180 690 110" fill="none" stroke="#5fd3e8" stroke-width="12" stroke-linecap="round"/>
${[[300, 380], [440, 330], [540, 180]].map(([x, y], i) => `<circle class="a-pulse" style="--lo:.2;--d:${0.9 + i * 0.2}s" cx="${x}" cy="${y}" r="19" fill="none" stroke="#fff" stroke-width="8"/>`).join("")}`,
  },
  // Quantum Supremacy: here, there and both
  "quantum-supremacy": {
    bg: "#0a3d62",
    art: `${R(48, (i) => `<rect class="a-pulse" style="--lo:.12;--d:${(0.7 + rnd(i) * 2).toFixed(2)}s" x="${20 + (i % 8) * 98}" y="${20 + Math.floor(i / 8) * 98}" width="74" height="74" rx="16" fill="${rnd(i + 5) > 0.7 ? "#1f7fa8" : "#0f5079"}"/>`)}
${([[0, "#ffd43b", 5], [60, "#ff6fa3", 7], [120, "#5fd3e8", 6]] as [number, string, number][]).map(([r, c, d]) => `<g transform="translate(400 300) rotate(${r})"><ellipse rx="270" ry="92" fill="none" stroke="${c}" stroke-width="11"/><g transform="scale(1 .34)"><g class="a-spin" style="--d:${d}s"><g transform="translate(270 0)"><g class="a-spin" style="--d:${d}s;--r:-360deg"><ellipse rx="24" ry="70" fill="${c}"/></g></g></g></g></g>`).join("")}
<g class="a-pulse" style="--lo:0;--d:1.1s"><circle cx="372" cy="300" r="62" fill="#fff"/></g><g class="a-pulse" style="--lo:0;--d:1.1s;--dir:alternate-reverse"><circle cx="428" cy="300" r="62" fill="#ff8a5c"/></g>`,
  },
  // Fairy Tale: a light under the shed door
  "fairy-tale": {
    bg: "#5a3d8a",
    art: `${stars(22, 260, "#fff")}<circle cx="230" cy="110" r="52" fill="#ffe9b8"/><g class="a-bob" style="--x:36px;--y:-8px;--d:6s"><circle cx="306" cy="80" r="28" fill="#ffb7c9"/></g>
<path d="M0 470Q200 420 420 460T800 440V600H0z" fill="#2d4a3a"/>${R(5, (i) => `<path d="M${[30, 110, 640, 710, 780][i]} 470l-54-150 34 14-26-90 34 12 12-66 12 66 34-12-26 90 34-14z" fill="#1f362b"/>`)}
<path d="M250 480V260l150-100 150 100v220z" fill="#8a4b22"/><path d="M220 276l180-126 180 126" fill="none" stroke="#3d1f0d" stroke-width="24" stroke-linejoin="round"/>${R(6, (i) => `<path d="M${276 + i * 50} 262v216" stroke="#6e3817" stroke-width="6"/>`)}
<path d="M326 480V292h148v188z" fill="#ffd43b"/><path class="a-pulse" style="--lo:.3;--d:.9s" d="M346 480V312h108v168z" fill="#fff3c4"/><path d="M326 480V292l-62 26v176z" fill="#3d1f0d"/><path class="a-pulse" style="--lo:.25;--d:.9s" d="M326 480h148l110 120H216z" fill="#ffd43b"/>
${R(9, (i) => `<g class="a-go" style="--y0:0px;--y:-300px;--x:${((rnd(i) - 0.5) * 160).toFixed(0)}px;--d:${(3 + rnd(i) * 2).toFixed(1)}s;--w:${(-rnd(i + 2) * 5).toFixed(1)}s"><circle cx="${345 + i * 14}" cy="460" r="${(4 + rnd(i) * 5).toFixed(1)}" fill="#fff3c4"/></g>`)}
<g class="a-swing" style="${o(452, 566)};--a:-8deg;--b:40deg;--d:.25s"><path d="M440 566q46 10 60-40" fill="none" stroke="#231c12" stroke-width="16" stroke-linecap="round"/></g><path d="M344 576q-8-96 56-104 64 8 56 104z" fill="#231c12"/><g class="a-swing" style="${o(400, 480)};--a:-5deg;--b:6deg;--d:1.4s"><circle cx="400" cy="442" r="42" fill="#231c12"/><path d="M364 430l-8-56 36 28zM436 430l8-56-36 28z" fill="#231c12"/></g>`,
  },
  // Billy Summers: a typewriter, and somebody watching it
  "billy-summers": {
    bg: "#f26b4e",
    art: `<path d="M0 480h800v120H0z" fill="#7b1e2b"/><path d="M0 60h800M0 140h800M0 220h800M0 300h800M0 380h800" stroke="#e35536" stroke-width="16"/>
<g class="a-bob" style="--x:-70px;--y:0px;--d:2.4s;--e:steps(9)"><path d="M300 60h240v220H300z" fill="#fff"/>${R(6, (i) => `<path d="M326 ${92 + i * 28}h${i === 5 ? 90 : 188 - (i % 3) * 20}" stroke="#231c12" stroke-width="8"/>`)}<path d="M236 262h368v36H236z" fill="#231c12"/><circle cx="226" cy="280" r="25" fill="#6b5a45"/><circle cx="614" cy="280" r="25" fill="#6b5a45"/></g>
<path d="M226 296h348l50 190q4 34-30 34H206q-34 0-30-34z" fill="#143d59"/><path d="M270 316h260l10 44H260z" fill="#0b2536"/>${R(27, (i) => {
      const row = Math.floor(i / 9), x = 232 + (i % 9) * 42 - row * 8 + (row ? 0 : 8), y = 388 + row * 38;
      return `<circle cx="${x}" cy="${y + 5}" r="15" fill="#0b2536"/><g class="a-bob" style="--y:${rnd(i) > 0.6 ? 7 : 0}px;--d:${(0.18 + rnd(i + 3) * 0.3).toFixed(2)}s"><circle cx="${x}" cy="${y}" r="15" fill="#ffe0c2"/></g>`;
    })}
<g class="a-bob" style="--x:210px;--y:-40px;--d:4.1s"><g class="a-bob" style="--x:0px;--y:150px;--d:2.9s"><g fill="none" stroke="#231c12" stroke-width="9"><circle cx="290" cy="220" r="74"/><path d="M290 120v72M290 248v72M190 220h72M318 220h72"/></g><circle cx="290" cy="220" r="8" fill="#231c12"/></g></g>`,
  },
  // The Coming Wave: it is already higher than the boat
  "the-coming-wave": {
    bg: "#ffd9b0",
    art: `<circle cx="180" cy="150" r="72" fill="#ff7a59"/>${tide(430, "#5fb8c9", 7)}
<g class="a-bob" style="--x:-34px;--y:-20px;--d:2.6s"><path d="M860 620V120Q700 20 540 70 400 120 380 240q60-60 124-50-70 50-60 150 20 150-164 200L240 620z" fill="#12527a"/><path d="M860 620V210Q720 110 610 160q-90 50-80 170 10 170-190 290z" fill="#1c7aa8"/><path d="M380 240q20-120 160-170 160-50 320 50" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/>${R(8, (i) => `<circle cx="${[372, 398, 432, 470, 350, 414, 512, 330][i]}" cy="${[254, 214, 182, 196, 290, 250, 178, 268][i]}" r="${[24, 27, 23, 19, 15, 16, 21, 12][i]}" fill="#fff"/>`)}
<g fill="none" stroke="#7fe0f0" stroke-width="7">${R(5, (i) => `<path d="M${560 + i * 56} 620V${330 - i * 34}l34-34v-60"/>`)}</g>${R(5, (i) => `<circle class="a-pulse" style="--lo:.2;--d:${(0.6 + rnd(i)).toFixed(2)}s" cx="${594 + i * 56}" cy="${226 - i * 34}" r="14" fill="#ffd43b"/>`)}</g>
<g class="a-swing" style="${o(230, 480)};--a:-9deg;--b:13deg;--d:1.3s"><path d="M150 446h160l-26 44H176z" fill="#d6342a"/><path d="M226 446V330l66 100h-66z" fill="#fff"/><path d="M218 446V350l-46 80h46z" fill="#ffd43b"/></g>${tide(484, "#1c7aa8", 4)}${tide(548, "#0c3d5e", 3, true)}`,
  },
  // The Federalist Papers: three writers, one name
  "the-federalist-papers": {
    bg: "#b8322c",
    art: `${R(10, (i) => `${fall(`<g transform="translate(${40 + ((i * 230) % 740)} 0)"><g class="a-swing" style="--a:-18deg;--b:18deg;--d:${(1.3 + rnd(i)).toFixed(2)}s">${page(92, 118, "#e9a08f", "#b8322c")}</g></g>`, 8 + rnd(i) * 5, rnd(i + 4), true)}`)}
<path d="M0 500h800v100H0z" fill="#5b1410"/>
${([[180, "#fff", 0.42, 0], [400, "#ffd43b", 0.36, -0.3], [620, "#5fb8ee", 0.47, -0.6]] as [number, string, number, number][]).map(([x, c, d, w]) => `<g transform="translate(${x} 440) rotate(${(x - 400) / 60})"><path d="M-86-150H86V84H-86z" fill="#fff6d8"/>${R(7, (i) => `<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:9s;--w:${(i * 0.7 - 9 + w).toFixed(2)}s" d="M-64 ${-118 + i * 27}h${i === 6 ? 60 : 128}" stroke="#231c12" stroke-width="8"/>`)}</g><g class="a-bob" style="--x:56px;--y:34px;--d:${d * 4}s"><g transform="translate(${x - 20} 400)"><g class="a-swing" style="--a:-7deg;--b:9deg;--d:${d}s">${quill(c)}</g></g></g>`).join("")}`,
  },
  // The Extended Phenotype: the web is part of the spider
  "the-extended-phenotype": {
    bg: "#7cc36a",
    art: `<path d="M-20 -20Q180 240 60 620H-20zM820-20Q600 200 740 620h80z" fill="#3c7d3c"/><path d="M-20 60Q400 0 820 80V-20H-20z" fill="#5b2c12"/>
<g fill="none" stroke="#fff" stroke-width="6">${R(12, (i) => `<path d="M400 290L${(400 + Math.cos(i * 0.5236) * 420).toFixed(0)} ${(290 + Math.sin(i * 0.5236) * 420).toFixed(0)}"/>`)}${R(6, (k) => `<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:14s;--w:${k * 0.9 - 14}s" d="M${(400 + 46 + k * 44).toFixed(0)} 290${R(12, (i) => {
      const r = 46 + k * 44, a = (i + 1) * 0.5236, m = (i + 0.5) * 0.5236;
      return `Q${(400 + Math.cos(m) * r * 0.86).toFixed(0)} ${(290 + Math.sin(m) * r * 0.86).toFixed(0)} ${(400 + Math.cos(a) * r).toFixed(0)} ${(290 + Math.sin(a) * r).toFixed(0)}`;
    })}"/>`)}</g>
${R(9, (i) => `<circle class="a-pulse" style="--lo:.2;--d:${(1 + rnd(i) * 1.5).toFixed(2)}s" cx="${(400 + Math.cos(i * 1.57 + 0.52) * (90 + i * 24)).toFixed(0)}" cy="${(290 + Math.sin(i * 1.57 + 0.52) * (90 + i * 24)).toFixed(0)}" r="9" fill="#d7f4ff"/>`)}
<g class="a-bob" style="--y:90px;--d:2.6s"><path d="M400-200V280" stroke="#fff" stroke-width="5"/><g class="a-swing" style="${o(400, 290)};--a:-7deg;--b:7deg;--d:.7s"><g fill="none" stroke="#231c12" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">${R(4, (i) => `<path d="M400 296l-62 ${-44 + i * 26}-34 ${[-34, 14, 40, 62][i]}M400 296l62 ${-44 + i * 26} 34 ${[-34, 14, 40, 62][i]}"/>`)}</g><ellipse cx="400" cy="338" rx="50" ry="58" fill="#231c12"/><circle cx="400" cy="272" r="31" fill="#231c12"/><path d="M400 300l22 32-22 44-22-44z" fill="#ffd43b"/><circle cx="389" cy="264" r="7" fill="#fff"/><circle cx="411" cy="264" r="7" fill="#fff"/></g></g>`,
  },
  // The Sparrow: a small bird, a long way from home
  "the-sparrow": {
    bg: "#ff8f6b",
    art: `<circle cx="600" cy="190" r="128" fill="#ffd9a0"/><path d="M482 150q120 30 238 0M474 206q130 34 252 0" fill="none" stroke="#ffbf80" stroke-width="15"/><g transform="translate(600 190) rotate(-16)"><path d="M-128 0a210 44 0 1 0 256 0" fill="none" stroke="#fff" stroke-width="14"/></g><circle cx="150" cy="110" r="36" fill="#ffc6a8"/><circle cx="240" cy="70" r="17" fill="#ffc6a8"/>
${R(4, (i) => `<path class="a-pulse" style="--lo:0;--d:1.2s;--w:${-1.2 + i * 0.3}s" d="M${70 + i * 34} ${560 - i * 50}a${90 + i * 50} ${90 + i * 50} 0 0 1 ${90 + i * 26} ${50 + i * 50}" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/>`)}
<g class="a-go" style="--x0:0px;--x:-800px;--d:18s"><path d="M0 520Q200 430 400 500T800 520 1200 500 1600 520V620H0z" fill="#8a2f5c"/></g><g class="a-go" style="--x0:0px;--x:-800px;--d:11s"><path d="M0 566Q200 510 400 560T800 566 1200 560 1600 566V620H0z" fill="#5b1a44"/></g>
<g class="a-bob" style="--y:-40px;--x:20px;--d:1.4s"><g transform="translate(390 330)"><path d="M-120 24l-96 46 20-46-34-26 116-10z" fill="#5b2c12"/><path d="M-130 10Q-60-70 60-62q70 6 84 60 0 66-90 80-120 12-184-78z" fill="#a8582e"/><path d="M-60 62Q20 96 92 60q50-24 52-62-70 60-204 64z" fill="#fff3e0"/><path d="M62-60q66 0 82 52-36-10-60-8-30-14-22-44z" fill="#5b2c12"/><path d="M142-10l42 14-44 14z" fill="#231c12"/><circle cx="104" cy="-16" r="10" fill="#231c12"/><circle cx="107" cy="-19" r="3.5" fill="#fff"/>
<g class="a-swing" style="${o(-10, -20)};--a:-34deg;--b:30deg;--d:.26s"><path d="M50-20Q-20-190-150-200q6 40 20 54-22 0-26 6 14 36 34 44-20 4-22 12 50 60 130 74z" fill="#7a3f1d"/><path d="M20-30Q-40-120-120-150M0-14Q-60-70-126-92" fill="none" stroke="#fff3e0" stroke-width="7"/></g></g></g>`,
  },
  // Isaac's Storm: the wind going round, and one house
  "isaacs-storm": {
    bg: "#6f8fa3",
    art: `<g transform="translate(400 200) scale(1 .62)"><g class="a-spin" style="--d:7s;--r:-360deg">${R(4, (i) => `<path d="${R(30, (k) => {
      const a = k * 0.145, r = 50 + k * 13;
      return `${k ? "L" : "M"}${(Math.cos(a) * r).toFixed(0)} ${(Math.sin(a) * r).toFixed(0)}`;
    })}" fill="none" stroke="${i % 2 ? "#dfe9ee" : "#a9c0cd"}" stroke-width="74" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${i * 90})"/>`)}<circle r="76" fill="#dfe9ee"/><circle r="38" fill="#2f4858"/></g></g>
${R(30, (i) => `${fall(`<path d="M${(rnd(i + 8) * 1100).toFixed(0)} 0l-17 44" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`, 0.6 + rnd(i) * 0.5, rnd(i + 3), false, -320)}`)}
${tide(436, "#3f7186", 2.6, true)}<g class="a-swing" style="${o(400, 520)};--a:-3deg;--b:2deg;--d:.7s"><path d="M300 520V380h200v140z" fill="#fff3c4"/><path d="M276 388l124-92 124 92z" fill="#c22f27"/><path d="M446 330v-50h28v70z" fill="#7b1712"/><rect class="a-pulse" style="--lo:.5;--d:.5s" x="326" y="410" width="44" height="50" fill="#ffb03b"/><path d="M416 520v-94h50v94z" fill="#7b1712"/></g>
<g class="a-swing" style="${o(620, 540)};--a:-22deg;--b:-11deg;--d:.45s"><path d="M614 540q-10-120 6-210" fill="none" stroke="#5b2c12" stroke-width="19"/><path d="M620 330q-70-60-136-30 64 0 100 34-70-10-96 34 60-24 132-38 50-50 0 0-20-70-60-90 40 40 60 90z" fill="#2f7d32"/></g>
${tide(496, "#28566b", 2, false, 50)}${tide(550, "#17394a", 1.6, true, 50)}`,
  },
  // Life Ascending: cell, fish, lizard, bird
  "life-ascending": {
    bg: "#14a098",
    art: `<path d="M0 0h800v200Q400 270 0 190z" fill="#bdeee0"/><circle cx="640" cy="80" r="50" fill="#ffd43b"/><path d="M0 460Q400 380 800 470V600H0z" fill="#0b5f66"/>
${R(16, (i) => `<g class="a-go" style="--y0:40px;--y:-460px;--d:${(4 + rnd(i) * 4).toFixed(1)}s;--w:${(-rnd(i + 2) * 8).toFixed(1)}s;transform:translateY(${(-rnd(i + 2) * 400).toFixed(0)}px)"><circle cx="${(rnd(i + 7) * 800).toFixed(0)}" cy="620" r="${(6 + rnd(i) * 13).toFixed(0)}" fill="none" stroke="#7fe0d0" stroke-width="5"/></g>`)}
<path d="M120 540Q420 560 520 420T340 250 480 70" fill="none" stroke="#fff" stroke-width="9" stroke-dasharray="2 24" stroke-linecap="round"/>
<g class="a-bob" style="--y:-14px;--d:1.5s"><circle cx="250" cy="500" r="64" fill="#ff8fb0"/><circle cx="250" cy="500" r="64" fill="none" stroke="#fff" stroke-width="8" stroke-dasharray="16 14"/><g class="a-spin" style="${o(250, 500)};--d:9s"><circle cx="262" cy="490" r="25" fill="#c2185b"/><circle cx="222" cy="520" r="11" fill="#ffd43b"/><circle cx="270" cy="534" r="8" fill="#ffd43b"/></g></g>
<g class="a-bob" style="--x:-34px;--y:-10px;--d:1.8s"><g transform="translate(450 440)">${fish("#ffb03b", "#231c12")}</g></g>
<path d="M0 250Q160 200 330 268q60 24 20 50-150 30-350 6z" fill="#e9c98f"/><g class="a-swing" style="${o(250, 270)};--a:-3deg;--b:4deg;--d:.5s"><path d="M80 292q60-10 90-44 40-34 110-24 60-24 96 6-10 26-60 26-60 40-136 26-50 30-100 10z" fill="#5fae3c"/><path d="M190 270l-14 30M282 262l16 30" stroke="#5fae3c" stroke-width="15" stroke-linecap="round"/><circle cx="342" cy="222" r="6" fill="#231c12"/></g>
<g class="a-bob" style="--x:26px;--y:-24px;--d:1.3s"><path d="M400 110q50-30 110-6l34 8-34 10q-40 44-120 14l-44 14 18-30z" fill="#fff"/><circle cx="502" cy="106" r="5" fill="#231c12"/><g class="a-swing" style="${o(440, 110)};--a:-24deg;--b:30deg;--d:.3s"><path d="M470 112Q440 20 370 10q4 60 50 104z" fill="#e8482c"/></g></g>`,
  },
};
