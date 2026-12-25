// Drawn with the first ten, as part of the design previews.
import { o, R, rnd, type SceneArt } from "../kit";

export const PREVIEWED: Record<string, SceneArt> = {
  // A heartbeat that jumps
  "complications": {
    bg: "#5a3b96",
    art: `<path d="M0 300h800" stroke="#7a5cba" stroke-width="5"/><g stroke="#6b4bab" stroke-width="3">${R(9,i=>`<path d="M${i*100} 0v600M0 ${i*75}h800"/>`)}</g><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:3.4s;--e:linear" d="M-10 300H180l24-44 26 44h50l26 60 44-250 46 300 30-110h70l28-50 30 50H810" fill="none" stroke="#7ff0c8" stroke-width="15" stroke-linejoin="round"/>`,
  },
  // Blocks joining a chain
  "principles-of-bitcoin": {
    bg: "#f7931e",
    art: `<g class="a-go" style="--x0:0px;--x:-220px;--d:5s">${R(6,i=>`<g transform="translate(${i*220-30} ${220+(i%2)*0})"><path d="M150 90h72" stroke="#271300" stroke-width="22"/><path d="M0 30l34-30h140v130l-30 30H0z" fill="#271300"/><path d="M0 30h144v130H0z" fill="#fff"/><path d="M22 54h100v14H22zM22 82h100v14H22zM22 110h62v14H22z" fill="#f7931e"/></g>`)}</g>`,
  },
  // Apples that turn out to be oranges
  "freakonomics": {
    bg: "#ff7a1a",
    art: R(9,i=>{const x=90+(i%3)*310+(Math.floor(i/3)%2?-70:0),y=-160;return`<g class="a-go" style="--y0:-10px;--y:900px;--d:11s;--w:${-(i*1.22)}s;transform:translateY(${(i*101-10).toFixed(0)}px)"><g transform="translate(${x} ${y})"><g class="a-swing" style="--a:-26deg;--b:26deg;--d:${1.6+rnd(i)}s">${i%2?`<path d="M0-58c40-28 92 0 84 62-8 54-46 84-84 66-38 18-76-12-84-66-8-62 44-90 84-62z" fill="#3fa336"/><path d="M0-58q4-28 24-38" stroke="#2a1200" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M10-66q30-34 60-14-22 28-60 14z" fill="#2a1200"/>`:`<circle r="82" fill="#fff1dc"/><circle r="70" fill="#ffb04a"/>${R(8,k=>`<path d="M0-8L-20-58Q0-72 20-58z" fill="#ff7a1a" transform="rotate(${k*45})"/>`)}<path d="M-82 0A82 82 0 0 0 82 0" fill="none" stroke="#3fa336" stroke-width="15"/>`}</g></g></g>`}),
  },
  // A play drawn on the field
  "the-blind-side": {
    bg: "#1e7a3a",
    art: `<g stroke="#3f9a59" stroke-width="7">${R(7,i=>`<path d="M0 ${i*100}h800"/>`)}</g><g fill="none" stroke="#fff" stroke-width="14">${R(5,i=>`<circle cx="${190+i*105}" cy="360" r="32"/>`)}<circle cx="400" cy="480" r="32"/></g><g stroke="#ffd23f" stroke-width="15" stroke-linecap="round">${R(5,i=>`<path d="M${164+i*105} 200l52 52m0-52l-52 52"/>`)}</g><g fill="none" stroke="#ff5a45" stroke-width="14" stroke-linecap="round"><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:4s" d="M640 226C760 260 740 470 460 482"/><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:4s;--w:-3.4s" stroke="#fff" d="M610 330q60-20 76 20"/></g>`,
  },
  // A castle and its moat
  "competition-demystified": {
    bg: "#e0263f",
    art: `<circle cx="620" cy="140" r="64" fill="#ff8f6b"/><path d="M250 470V210h40v34h36v-34h40v34h70v-34h40v34h36v-34h40v260z" fill="#fff"/><path d="M210 470V150h28v28h26v-28h28v28h26v-28h28v320zM456 470V150h28v28h26v-28h28v28h26v-28h28v320z" fill="#ffd9d2"/><path d="M362 470v-72q0-40 40-40t40 40v72z" fill="#4d0713"/><path d="M262 220h22v44h-22zM508 220h22v44h-22z" fill="#4d0713"/>
<g class="a-swing" style="${o(278,150)};--a:-3deg;--b:5deg;--d:.8s"><path d="M278 150V70l74 24-74 24" fill="#4d0713" stroke="#4d0713" stroke-width="7"/></g>
${R(4,i=>`<g class="a-go" style="--x0:${i%2?-160:0}px;--x:${i%2?0:-160}px;--d:${4+i}s"><path d="M-10 ${470+i*32}${R(8,()=>'q40-22 80 0t80 0')}V620H-10z" fill="${['#ff8f6b','#7b0f20','#5d0a18','#4d0713'][i]}"/></g>`)}`,
  },
  // Keys of every kind on one ring
  "range": {
    bg: "#7fe3c0",
    art: `${R(8,i=>`<g class="a-swing" style="${o(400,170)};--a:${-78+i*20}deg;--b:${-62+i*18}deg;transform:rotate(${-70+i*19}deg);--d:${1.8+rnd(i)}s"><path d="M388 220h24v236l24 0v18h-24v16h34v18h-46l-12-16z" fill="${i%2?'#0d2b22':'#e9a93a'}"/><circle cx="400" cy="222" r="${40}" fill="${i%2?'#0d2b22':'#e9a93a'}"/><circle cx="400" cy="208" r="13" fill="#7fe3c0"/></g>`)}<circle cx="400" cy="152" r="66" fill="none" stroke="#fff" stroke-width="13"/>`,
  },
  // Three of them
  "damn-right": {
    bg: "#e2571f",
    art: R(3,i=>`<g class="a-swing" style="${o(210+i*190,500)};--a:${-7+i*2}deg;--b:${6-i*2}deg;--d:${.9+i*.25}s"><path d="M${160+i*190} 70h100l-22 290h-56z" fill="${['#16120f','#fff','#ffcf3f'][i]}"/><circle cx="${210+i*190}" cy="446" r="48" fill="${['#16120f','#fff','#ffcf3f'][i]}"/></g>`),
  },
  // The great wheel at night
  "the-devil-in-the-white-city": {
    bg: "#1a2140",
    art: `${R(26,i=>`<circle ${i%4?'':`class="a-pulse" style="--d:${1+rnd(i)*2}s"`} cx="${rnd(i+7)*800}" cy="${rnd(i+50)*330}" r="${1.5+rnd(i)*3}" fill="#ffe9b8"/>`)}<path d="M0 480h90v-60h80v-34q46-60 92 0v34h60v60h160v-80h70v-30h80v30h60v80h108v120H0z" fill="#f3ead3"/><path d="M0 540h800v60H0z" fill="#0f1530"/>
<path d="M400 270L300 545M400 270l100 275" stroke="#ffce5a" stroke-width="15"/><g class="a-spin" style="${o(400,270)};--d:32s"><circle cx="400" cy="270" r="212" fill="none" stroke="#ffce5a" stroke-width="10"/><circle cx="400" cy="270" r="178" fill="none" stroke="#ffce5a" stroke-width="4"/>${R(12,i=>`<g transform="rotate(${i*30} 400 270)"><path d="M400 270V58" stroke="#ffce5a" stroke-width="3"/><g transform="rotate(${-i*30} 400 58)"><g class="a-spin" style="${o(400,58)};--d:32s;--r:-360deg"><rect x="376" y="54" width="48" height="36" rx="5" fill="${i%2?'#e2452e':'#fff'}"/><path d="M383 62h34v13h-34z" fill="#1a2140"/></g></g></g>`)}</g><circle cx="400" cy="270" r="19" fill="#fff"/>`,
  },
  // Coins raining out of nowhere
  "going-infinite": {
    bg: "#ffd400",
    art: R(30,i=>`<g class="a-go" style="--y0:-80px;--y:720px;--d:${4+rnd(i)*5}s;--w:${-rnd(i+9)*9}s;transform:translateY(${(rnd(i+9)*640-20).toFixed(0)}px)"><g transform="translate(${rnd(i+20)*800} 0)"><g class="a-swing" style="--a:-60deg;--b:60deg;--d:${1+rnd(i+2)}s"><ellipse rx="${24+rnd(i)*24}" ry="${14+rnd(i)*12}" fill="${i%4?'#17140a':'#fff'}"/></g></g></g>`),
  },
  // Things that keep growing
  "common-stocks-and-uncommon-profits-and-other-writings": {
    bg: "#bfe3c4",
    art: `<circle cx="620" cy="130" r="70" fill="#ffd23f"/><path d="M0 500h800v100H0z" fill="#0e3b2b"/>${R(6,i=>{const x=90+i*126,h=110+i*52,t=500;return`<g class="a-grow" style="${o(x,t)};--d:9s;--w:${i*.35-9}s"><path d="M${x} ${t}v-${h}" stroke="#0e3b2b" stroke-width="13"/>${R(2+i,k=>{const y=t-34-k*(h-30)/(2+i);return`<path d="M${x} ${y}q${k%2?-62:62}-6 ${k%2?-66:66}-58q${k%2?62:-62} 2 ${k%2?66:-66} 58z" fill="${k%2?'#0e6b4a':'#2c9d6b'}"/>`})}<circle cx="${x}" cy="${t-h}" r="${16+i*3}" fill="#ff6a4a"/></g>`})}`,
  },
  // Two sides meeting in the middle
  "getting-to-yes": {
    bg: "#f0f0ea",
    art: `<g class="a-bob" style="--x:58px;--y:0px;--d:1.7s"><path d="M-60 230h300v-70l150 140-150 140v-70H-60z" fill="#d6342a"/></g><g class="a-bob" style="--x:-58px;--y:0px;--d:1.7s"><path d="M860 230H560v-70L410 300l150 140v-70h300z" fill="#1a1a1a"/></g>`,
  },
  // Small steps adding up
  "hayden-capital-investor-letters": {
    bg: "#1f3fae",
    art: R(9,i=>`<rect class="a-grow" style="${o(60+i*78,600)};--d:7s;--w:${i*.25-7}s" x="${60+i*78}" y="${520-i*52-rnd(i)*30}" width="56" height="620" fill="${i==8?'#fff':'#ffca2c'}"/>`),
  },
  // A planet circling a dent in space
  "relativity": {
    bg: "#11131f",
    art: `<g fill="none" stroke="#4f6cf0" stroke-width="3">${R(15,i=>{const x=i*86-200;const k=(x-400)/3.4;return`<path d="M${x} 170Q${400+k*1.2} ${430} ${x+(x-400)*.7} 640"/>`})}${R(9,i=>{const y=180+i*50,d=130*Math.exp(-Math.pow((y-370)/110,2));return`<path d="M-40 ${y}C250 ${y} 300 ${y+d} 400 ${y+d}S550 ${y} 840 ${y}"/>`})}</g>
${R(24,i=>`<circle ${i%3?'':`class="a-pulse" style="--d:${1+rnd(i)*2}s"`} cx="${rnd(i+4)*800}" cy="${rnd(i+30)*170}" r="${2+rnd(i)*3}" fill="#fff"/>`)}
<circle cx="400" cy="330" r="74" fill="#ffd23f"/><g transform="translate(400 330) scale(1 .36)"><circle r="250" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 16"/><g class="a-spin" style="--d:7s"><g transform="translate(250 0)"><g class="a-spin" style="--d:7s;--r:-360deg"><ellipse rx="30" ry="83" fill="#ff5d3b"/></g></g></g></g>`,
  },
  // The line goes one way
  "the-big-short": {
    bg: "#17181c",
    art: `<g stroke="#2d3037" stroke-width="3">${R(9,i=>`<path d="M0 ${60+i*62}h800M${i*100} 0v600"/>`)}</g>${R(6,i=>`<g class="a-go" style="--y0:-150px;--y:760px;--d:${6+rnd(i)*4}s;--w:${-rnd(i+3)*9}s;transform:translateY(${330-i*30}px);--e:cubic-bezier(.5,0,.9,.8)"><g transform="translate(${80+i*130} 0)"><g class="a-spin" style="--d:${5+i}s;--r:${i%2?-360:360}deg"><path d="M-36-8h72v56h-72z" fill="#fff"/><path d="M-50-6L0-52 50-6z" fill="${i%2?'#e8432e':'#5fd34f'}"/><path d="M-9 14h18v34H-9z" fill="#17181c"/></g></g></g>`)}
<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:6s" d="M-10 130L90 90 160 150 250 110 330 210 390 180 460 330 520 300 590 430 660 410 810 590" fill="none" stroke="#5fd34f" stroke-width="17" stroke-linejoin="round"/>`,
  },
  // An eye-bending spiral
  "the-psychology-of-human-misjudgment": {
    bg: "#f7b2c6",
    art: R(9,i=>`<g class="a-spin" style="${o(400,300)};--d:${10+i*3}s;--r:${i%2?-360:360}deg"><circle cx="${400+(i<8?14:0)}" cy="300" r="${440-i*48}" fill="${i%2?'#f7b2c6':'#c3182b'}"/></g>`),
  },
};
