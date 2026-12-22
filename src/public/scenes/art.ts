// The drawings behind the first ten books: one small animated scene each, SVG and CSS only, on an
// 800 by 600 stage. Shown by components/Scene.tsx; the motion classes (a-spin, a-swing and so on)
// and their keyframes are in styles/scenes.css. At rest (reduced motion, or off screen before it
// has run) each one is a finished picture.
//
// These ten are the first ten books a visitor meets on the site, top to bottom on the home page,
// leaving out Focus, whose review is still being written. The rest wait until the look is settled.
// To add one: draw it on the same stage and add it to SCENES under the book's slug.

export interface SceneArt {
  /** Ground colour behind the drawing. */
  bg: string;
  /** SVG markup inside the 800 by 600 stage. Written here by hand, never from data. */
  art: string;
}

/** `n` pieces of markup, one per index. */
const R = (n: number, piece: (i: number) => string): string => Array.from({ length: n }, (_, i) => piece(i)).join("");
/** A fixed scatter: the same number for the same index, between 0 and 1. */
const rnd = (i: number): number => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
/** The point a piece turns or grows about. */
const o = (x: number, y: number): string => `transform-origin:${x}px ${y}px`;

const hand =
  "M-6 60C-34 52-40 20-36-6L-50-30q-4-12 6-14 8 0 12 10l10 20-4-46q0-12 9-12t10 12l5 40 4-50q1-12 10-11t9 12l-1 50 11-42q3-11 12-8t6 13L38 0q-2 44-18 58z";

const fish = (c: string, e: string): string =>
  `<path d="M0 0c30-40 100-40 134 0-34 40-104 40-134 0z" fill="${c}"/><path d="M10 0l-46-32v64z" fill="${c}"/><circle cx="104" cy="-8" r="7" fill="${e}"/><path d="M80-20q-14 20 0 40" fill="none" stroke="${e}" stroke-width="5"/>`;

const gear = (x: number, y: number, r: number, n: number, c: string, h: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>${R(n,i=>`<rect x="${x-r*.13}" y="${y-r*1.17}" width="${r*.26}" height="${r*.34}" rx="4" fill="${c}" transform="rotate(${i*360/n} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.55}" fill="${h}"/>${R(3,i=>`<path d="M${x-r*.09} ${y-r*.7}h${r*.18}v${r*.7}h-${r*.18}z" fill="${c}" transform="rotate(${i*120} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.2}" fill="${c}"/>`;

export const SCENES: Record<string, SceneArt> = {
  // The Snowball: rolls downhill and gets bigger
  "the-snowball": {
    bg: "#9fd0ee",
    art: `<path d="M0 330L150 170 270 290 420 120 600 300 800 190V600H0z" fill="#7db8de"/><path d="M420 120l-52 59 34-6 22 20 26-26 34 14z" fill="#fff"/>
<path d="M0 250Q300 330 800 530V600H0z" fill="#fff"/>${R(6,i=>`<path d="M${70+i*130} ${276+i*52}l22-74 22 74z" fill="${i%2?'#1f6b57':'#2a8a70'}"/>`)}
<g class="a-go" style="--x0:-150px;--y0:-86px;--x:560px;--y:196px;--d:8s;--e:cubic-bezier(.5,0,.9,.7)"><g class="a-size" style="${o(300,316)};--s0:.28;--s1:1.5;--d:8s;--e:cubic-bezier(.5,0,.9,.7)"><g class="a-spin" style="${o(300,250)};--d:2.2s"><circle cx="300" cy="250" r="68" fill="#eaf6fd" stroke="#12304a" stroke-width="7"/><path d="M262 226q24-28 58-18M276 286q30 18 60-4M330 236q12 12 8 28" fill="none" stroke="#8bbcdc" stroke-width="8" stroke-linecap="round"/><path d="M252 262l-26 12" stroke="#7a4a22" stroke-width="7" stroke-linecap="round"/></g></g></g>
${R(26,i=>`<circle class="a-go" style="--y0:-40px;--y:640px;--x:${-60-rnd(i)*60}px;--d:${7+rnd(i+5)*7}s;--w:${-rnd(i+8)*14}s" cx="${rnd(i+2)*860}" cy="${rnd(i+60)*20}" r="${4+rnd(i+1)*6}" fill="#fff"/>`)}`,
  },
  // Sapiens: hands on a cave wall, lit by a fire
  "sapiens": {
    bg: "#8c2d16",
    art: `<circle class="a-pulse" style="--lo:.45;--d:1.1s" cx="400" cy="520" r="440" fill="#ad3f1c"/><circle class="a-pulse" style="--lo:.4;--d:.7s" cx="400" cy="540" r="300" fill="#cc5a24"/>
${([[150,150,1.05,-14,'#ffd9a0'],[310,110,.9,8,'#5b150a'],[470,170,1.15,-4,'#ffd9a0'],[640,120,1,16,'#5b150a'],[220,320,.95,10,'#5b150a'],[610,300,1.05,-12,'#ffd9a0'],[400,300,.7,3,'#ffd9a0'],[740,240,.7,20,'#ffd9a0'],[50,280,.75,-20,'#5b150a']] as [number, number, number, number, string][]).map(([x,y,s,r,c],i)=>`<path transform="translate(${x} ${y}) rotate(${r}) scale(${i%2?-s:s} ${s})" d="${hand}" fill="${c}"/>`).join('')}
<g class="a-swing" style="${o(400,560)};--a:-3deg;--b:3deg;--d:.5s"><path d="M400 372c60 70 92 108 74 168-12 34-136 34-148 0-16-52 32-72 40-118 14 16 20 30 20 44 14-24 20-54 14-94z" fill="#ffa23a"/><path d="M404 462c30 34 44 52 36 82-8 18-66 18-72 0-8-28 26-40 36-82z" fill="#ffe28a"/></g><path d="M290 566l220-30M290 536l220 30" stroke="#3d0f07" stroke-width="24" stroke-linecap="round"/>`,
  },
  // Chip War: a floorplan with signals running through it
  "chip-war": {
    bg: "#c22f27",
    art: `<g fill="none" stroke="#ff8d7a" stroke-width="7">${R(9,i=>{const y=92+i*52;return`<path d="M-10 ${y}h${120+(i%3)*30}l28 ${y<300?22:-22}h140M810 ${y}h-${120+(i%4)*26}l-28 ${y<300?22:-22}h-140"/>`})}</g>
<g fill="none" stroke="#ffd76a" stroke-width="7" stroke-linecap="round">${R(9,i=>{const y=92+i*52;return`<path class="a-dash" style="--d:${2.2+rnd(i)*2}s;--o:${i%2?-460:460}" stroke-dasharray="26 434" d="M-10 ${y}h${120+(i%3)*30}l28 ${y<300?22:-22}h140"/><path class="a-dash" style="--d:${2.4+rnd(i+9)*2}s;--o:${i%2?460:-460}" stroke-dasharray="26 434" d="M810 ${y}h-${120+(i%4)*26}l-28 ${y<300?22:-22}h-140"/>`})}</g>
<rect x="240" y="140" width="320" height="320" rx="12" fill="#3a0d0a"/><rect x="262" y="162" width="276" height="276" fill="#ffd76a"/>
${R(49,i=>{const x=270+(i%7)*38,y=170+Math.floor(i/7)*38,k=rnd(i+3);return`<rect ${k>.55?`class="a-pulse" style="--d:${(.6+rnd(i+40)*1.6).toFixed(2)}s;--lo:.3"`:''} x="${x}" y="${y}" width="32" height="32" fill="${['#c22f27','#8b1c16','#fff','#e8a52c'][Math.floor(rnd(i)*4)]}"/>`})}`,
  },
  // Reading the Constitution: a quill that keeps writing
  "reading-the-constitution": {
    bg: "#1c3f94",
    art: `<g transform="rotate(-5 400 300)"><path d="M190 60h420v500H190z" fill="#f7ecd2"/><path d="M190 60h420v26H190zM190 534h420v26H190z" fill="#e3d2a8"/>
<g fill="none" stroke="#2b2a33" stroke-width="7" stroke-linecap="round">${R(6,i=>`<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:12s;--w:${i*.8-12}s" d="M232 ${178+i*56}${R(8,k=>`q${10+rnd(i*8+k)*9} -${20+rnd(i+k)*16} ${20+rnd(k+i)*4} 0t${i==5&&k>4?0:20} 0`)}"/>`)}</g></g>
<g class="a-bob" style="--x:-170px;--y:26px;--d:1.6s"><g class="a-swing" style="${o(560,400)};--a:-4deg;--b:7deg;--d:.4s"><path d="M560 400C590 300 640 170 760 90 770 210 700 310 588 372z" fill="#ff6a5a"/><path d="M560 400C610 290 670 190 760 90" fill="none" stroke="#fff" stroke-width="6"/><path d="M560 400l18-44 14 12z" fill="#2b2a33"/></g></g>`,
  },
  // In the Plex: a lens sweeping an endless index
  "in-the-plex": {
    bg: "#f4f5f7",
    art: `${R(15*11,i=>{const x=30+(i%15)*53,y=36+Math.floor(i/15)*53,k=rnd(i+1);return k>.86?`<circle class="a-pulse" style="--d:${1+rnd(i)*2}s;--lo:.35" cx="${x}" cy="${y}" r="17" fill="${['#2a62f0','#e8402f','#f9b516','#22a052'][i%4]}"/>`:`<circle cx="${x}" cy="${y}" r="9" fill="#c9cdd5"/>`})}
<g class="a-bob" style="--x:250px;--y:60px;--d:4.6s"><g class="a-bob" style="--y:110px;--x:0px;--d:3.1s"><path d="M356 322l92 92" stroke="#1b1c20" stroke-width="34" stroke-linecap="round"/><circle cx="280" cy="240" r="104" fill="rgba(42,98,240,.2)" stroke="#1b1c20" stroke-width="22"/><path d="M222 196q26-32 66-32" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/></g></g>`,
  },
  // How to Win Friends: two people getting along
  "how-to-win-friends-and-influence-people": {
    bg: "#ffc21f",
    art: `<g class="a-swing" style="${o(230,600)};--a:-3deg;--b:7deg;--d:1.3s"><path d="M70 620q0-170 160-170t160 170z" fill="#1f49c9"/><circle cx="230" cy="350" r="108" fill="#fff"/><path d="M122 340q6-116 108-116 90 0 106 84-110 20-150-26-14 44-64 58z" fill="#231c12"/><circle cx="232" cy="350" r="9" fill="#231c12"/><circle cx="298" cy="350" r="9" fill="#231c12"/><path d="M226 388q42 44 82 0z" fill="#e2452e"/></g>
<g class="a-swing" style="${o(580,600)};--a:5deg;--b:-6deg;--d:1.3s;--w:-.6s"><path d="M420 620q0-170 160-170t160 170z" fill="#e2452e"/><circle cx="580" cy="350" r="108" fill="#f7b08f"/><path d="M470 350q-6-130 110-130t112 130v60q-30-20-34-90-90 6-120-40-20 60-68 70z" fill="#7a2c14"/><circle cx="512" cy="356" r="9" fill="#231c12"/><circle cx="576" cy="356" r="9" fill="#231c12"/><path d="M500 392q42 44 82 0z" fill="#fff"/></g>
${([[330,150,'#fff',0],[470,108,'#1f49c9',-1.1],[404,60,'#e2452e',-2.2]] as [number, number, string, number][]).map(([x,y,c,w])=>`<g class="a-pulse" style="--lo:0;--d:1.65s;--w:${w}s"><path d="M${x-56} ${y-40}h112q14 0 14 14v44q0 14-14 14h-40l-24 26-4-26h-44q-14 0-14-14v-44q0-14 14-14z" fill="${c}"/></g>`).join('')}`,
  },
  // The Selfish Gene: a turning double helix
  "the-selfish-gene": {
    bg: "#ff7fa8",
    art: `<g transform="rotate(24 400 300)">${R(21,i=>{const y=-110+i*41,w=-i*.32;const c=['#fff','#ffe14a','#3a0720','#2a3ec2'];return`<g style="${o(400,y)};--d:3.4s;--w:${w}s" class="a-helix"><path d="M250 ${y}h150" stroke="${c[i%4]}" stroke-width="13"/><path d="M400 ${y}h150" stroke="${c[(i+2)%4]}" stroke-width="13"/><circle cx="250" cy="${y}" r="24" fill="#d3174f"/><circle cx="550" cy="${y}" r="24" fill="#3a0720"/></g>`})}</g>`,
  },
  // The Most Important Thing: the pendulum
  "the-most-important-thing": {
    bg: "#0f5a3c",
    art: `<path d="M126 418A420 420 0 0 0 674 418" fill="none" stroke="#2f8a64" stroke-width="9" stroke-dasharray="2 22" stroke-linecap="round"/>
<path d="M250 30h300v26H250z" fill="#ffc93c"/><g class="a-swing" style="${o(400,50)};--a:-33deg;--b:33deg;--d:2.1s"><path d="M400 50v360" stroke="#fff" stroke-width="9"/><circle cx="400" cy="440" r="72" fill="#ffc93c"/><path d="M352 414a56 56 0 0 1 44-30" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/></g><circle cx="400" cy="50" r="17" fill="#fff"/>`,
  },
  // Lying: something shiny on a hook
  "lying": {
    bg: "#0f7d80",
    art: `<path d="M0 0h800v96H0z" fill="#d7f0ea"/><g class="a-go" style="--x0:-160px;--x:0px;--d:5s"><path d="M-10 96${R(13,()=>'q40-34 80 0t80 0')}V130H-10z" fill="#0f7d80"/></g>
<path d="M0 420Q200 350 420 430T800 400V600H0z" fill="#0a6165"/>
${([[90,250,.9,'#ffc845',15,0],[560,360,.7,'#f3a6bd',19,-9],[300,500,1.15,'#ffc845',23,-14],[620,520,.6,'#d7f0ea',13,-5]] as [number, number, number, string, number, number][]).map(([x,y,s,c,d,w])=>`<g class="a-go" style="--x0:${-x-200}px;--x:${860-x}px;--d:${d}s;--w:${w-d*.45}s"><g transform="translate(${x} ${y}) scale(${s})">${fish(c,'#0a3b3d')}</g></g>`).join('')}
<g class="a-bob" style="--y:46px;--d:2.4s"><g class="a-swing" style="${o(430,-160)};--a:-4deg;--b:4deg;--d:3.1s"><path d="M430-160V214" stroke="#fff" stroke-width="4"/><circle cx="430" cy="226" r="13" fill="none" stroke="#fff" stroke-width="8"/><path d="M430 240v92q0 48-42 48t-40-46l18 14" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M430 250l-66-34 40 44-60 4 66 20-30 38 50-30 50 30-30-38 66-20-60-4 40-44z" fill="#ff4f38"/><path d="M418 256h24v64h-24z" fill="#ffc845"/></g></g>`,
  },
  // Thinking, Fast and Slow: two wheels, two speeds
  "thinking-fast-and-slow": {
    bg: "#f4efe6",
    art: `<g class="a-spin" style="${o(500,330)};--d:44s">${gear(500,330,232,18,'#231c12','#f4efe6')}</g><g class="a-spin" style="${o(206,176)};--d:1.9s;--r:-360deg">${gear(206,176,92,9,'#ffb400','#f4efe6')}</g><g class="a-spin" style="${o(170,440)};--d:1.4s">${gear(170,440,66,8,'#e8482c','#f4efe6')}</g>`,
  },
};
