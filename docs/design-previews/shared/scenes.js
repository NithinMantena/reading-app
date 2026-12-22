/* One small animated scene per review. SVG plus CSS only. Each entry: ground colour, ink for text on it, accent, and the drawing
   on an 800 by 600 stage. The resting state (reduced motion) is a finished picture. Text never sits on top of the drawing. */
(()=>{
const css=`
.sc{position:absolute;inset:0;display:block;overflow:hidden}.sc svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.sc [class^=a-]{animation:var(--n) var(--d,8s) var(--e,linear) var(--w,0s) infinite var(--dir,normal)}
.sc .a-spin{--n:sc-spin}.sc .a-swing{--n:sc-swing;--e:cubic-bezier(.45,0,.55,1);--dir:alternate}
.sc .a-bob{--n:sc-bob;--e:ease-in-out;--dir:alternate}.sc .a-go{--n:sc-go}.sc .a-pulse{--n:sc-pulse;--e:ease-in-out;--dir:alternate}
.sc .a-flash{--n:sc-flash}.sc .a-dash{--n:sc-dash}.sc .a-draw{--n:sc-draw;--e:ease-in-out}.sc .a-grow{--n:sc-grow;--e:cubic-bezier(.3,0,.2,1)}.sc .a-size{--n:sc-size}
.sc.off [class^=a-]{animation-play-state:paused}
@keyframes sc-spin{to{transform:rotate(var(--r,360deg))}}
@keyframes sc-swing{from{transform:rotate(var(--a,-24deg))}to{transform:rotate(var(--b,24deg))}}
@keyframes sc-bob{from{transform:translate(0,0)}to{transform:translate(var(--x,0px),var(--y,16px))}}
@keyframes sc-go{from{transform:translate(var(--x0,0px),var(--y0,0px))}to{transform:translate(var(--x,0px),var(--y,0px))}}
@keyframes sc-pulse{from{opacity:var(--lo,.25)}to{opacity:1}}
@keyframes sc-flash{0%,100%{opacity:0}6%{opacity:1}22%{opacity:0}}
@keyframes sc-dash{to{stroke-dashoffset:var(--o,-200)}}
@keyframes sc-draw{0%{stroke-dashoffset:1}55%,85%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}
@keyframes sc-grow{0%{transform:scaleY(.12)}45%,85%{transform:none}100%{transform:scaleY(.12)}}
@keyframes sc-size{from{transform:scale(var(--s0,.3))}to{transform:scale(var(--s1,1))}}
@media(prefers-reduced-motion:reduce){.sc [class^=a-]{animation:none!important}.sc .rest0{opacity:0}}`;
document.head.append(Object.assign(document.createElement('style'),{textContent:css}));
const R=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const rnd=i=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
const o=(x,y)=>`transform-origin:${x}px ${y}px`;
const S={};

/* Focus, the ASML book: a lithography machine at work in a clean room */
const suit=(x,y,s,f)=>`<g transform="translate(${x} ${y}) scale(${f?-s:s} ${s})"><path d="M-20 120v-62q0-24 20-24t20 24v62h-14v-34h-12v34z" fill="#fff"/><path d="M12 48l34 18 3-9-32-24z" fill="#dfe9f7"/><circle cy="18" r="21" fill="#fff"/><path d="M-2 10h22v13H0q-6-6-2-13z" fill="#16264f"/><path d="M-22 118h20v9h-20zM4 118h22v9H4z" fill="#8fb2e8"/></g>`;
S['focus']={bg:'#14357f',ink:'#fff',acc:'#ffb52e',art:`
<path d="M0 468h800v132H0z" fill="#0d2560"/><g stroke="#2a51a6" stroke-width="2">${R(13,i=>`<path d="M${i*110-260} 600L${i*66+4} 468"/>`)}<path d="M0 498h800M0 540h800"/></g>
<path d="M0 58h800" stroke="#6d94df" stroke-width="7"/>
${R(4,i=>`<g class="a-go" style="--x0:-120px;--x:920px;--d:17s;--w:${-i*4.25}s"><path d="M34 60v18" stroke="#6d94df" stroke-width="5"/><rect x="4" y="76" width="60" height="44" rx="6" fill="#ffb52e"/><path d="M12 88h44M12 98h44M12 108h44" stroke="#14357f" stroke-width="4"/></g>`)}
<path d="M196 192h452v276H196z" fill="#e8f0fc"/><path d="M196 192h452v30H196z" fill="#fff"/><path d="M648 222l44 26v220h-44z" fill="#9dbbea"/>
<rect x="222" y="246" width="308" height="190" rx="10" fill="#0a1c49"/>
<g fill="#7fa3e2"><rect x="552" y="246" width="72" height="50" rx="4"/><path d="M552 314h72v8h-72zM552 332h72v8h-72zM552 350h48v8h-48z"/></g>
<g fill="#14357f"><path d="M560 288v-14h9v14zM574 288v-26h9v26zM588 288v-19h9v19zM602 288v-31h9v31z"/></g>
<circle cx="564" cy="388" r="8" fill="#2fd08a"/><circle class="a-pulse" style="--d:.7s;--lo:.15" cx="588" cy="388" r="8" fill="#ffb52e"/><circle cx="612" cy="388" r="8" fill="#ff5a45"/>
${R(4,i=>`<circle class="a-go rest0" style="--x0:0px;--x:0px;--y0:0px;--y:62px;--d:.9s;--w:${-i*.225}s" cx="264" cy="256" r="4.5" fill="#dbe7fb"/>`)}
<circle cx="264" cy="330" r="15" fill="#ffb52e"/><circle class="a-flash rest0" style="--d:.9s" cx="264" cy="330" r="34" fill="#ffe2a1"/>
<g fill="none" stroke="#ffb52e" stroke-width="11" stroke-linejoin="round"><path d="M264 330L338 268L392 372L450 268L478 398" opacity=".35"/><path class="a-dash" style="--d:.9s;--o:-120" stroke-dasharray="38 22" stroke="#ffe2a1" stroke-width="6" d="M264 330L338 268L392 372L450 268L478 398"/></g>
<g fill="#c9dbf8"><path d="M312 252h54v10h-54zM364 376h56v10h-56zM424 252h54v10h-54z"/></g>
<g class="a-bob" style="--x:-38px;--y:0px;--d:1.8s;--e:steps(4)"><ellipse cx="484" cy="412" rx="42" ry="11" fill="#8fd7ff"/><path d="M448 410h72M456 404h56M456 417h56M466 402v20M484 401v22M502 402v20" stroke="#14357f" stroke-width="2"/></g>
<path d="M0 500h800v13H0z" fill="#ffb52e"/><path d="M0 513h800v9H0z" fill="#c67d00"/>
${R(8,i=>`<g class="a-go" style="--x0:-90px;--x:890px;--d:14s;--w:${-i*1.75}s"><ellipse cy="492" cx="40" rx="42" ry="12" fill="#bfe4ff"/><ellipse cy="489" cx="40" rx="42" ry="11" fill="#5fb8ee"/><path d="M4 489h72M13 483h54M13 495h54M25 479v20M40 478v22M55 479v20" stroke="#14357f" stroke-width="2"/></g>`)}
<g><path d="M716 468v-46h34v46z" fill="#ffb52e"/><g class="a-swing" style="${o(733,424)};--a:-22deg;--b:10deg;--d:2.6s"><path d="M724 424l-34-92 17-6 36 92z" fill="#fff"/><g class="a-swing" style="${o(699,330)};--a:16deg;--b:-26deg;--d:2.6s"><path d="M694 336l-66 40-8-13 70-44z" fill="#ffb52e"/><path d="M612 366l20-6 6 22-22 7z" fill="#fff"/></g><circle cx="699" cy="330" r="13" fill="#0d2560"/></g><circle cx="733" cy="424" r="15" fill="#0d2560"/></g>
<g class="a-bob" style="--y:5px;--d:1.5s">${suit(118,344,1,0)}</g>${suit(62,352,.94,1)}`};

/* Chip War: a floorplan with signals running through it */
S['chip-war']={bg:'#c22f27',ink:'#fff',acc:'#ffd76a',art:`<g fill="none" stroke="#ff8d7a" stroke-width="7">${R(9,i=>{const y=92+i*52;return`<path d="M-10 ${y}h${120+(i%3)*30}l28 ${y<300?22:-22}h140M810 ${y}h-${120+(i%4)*26}l-28 ${y<300?22:-22}h-140"/>`})}</g>
<g fill="none" stroke="#ffd76a" stroke-width="7" stroke-linecap="round">${R(9,i=>{const y=92+i*52;return`<path class="a-dash" style="--d:${2.2+rnd(i)*2}s;--o:${i%2?-460:460}" stroke-dasharray="26 434" d="M-10 ${y}h${120+(i%3)*30}l28 ${y<300?22:-22}h140"/><path class="a-dash" style="--d:${2.4+rnd(i+9)*2}s;--o:${i%2?460:-460}" stroke-dasharray="26 434" d="M810 ${y}h-${120+(i%4)*26}l-28 ${y<300?22:-22}h-140"/>`})}</g>
<rect x="240" y="140" width="320" height="320" rx="12" fill="#3a0d0a"/><rect x="262" y="162" width="276" height="276" fill="#ffd76a"/>
${R(49,i=>{const x=270+(i%7)*38,y=170+Math.floor(i/7)*38,k=rnd(i+3);return`<rect ${k>.55?`class="a-pulse" style="--d:${(.6+rnd(i+40)*1.6).toFixed(2)}s;--lo:.3"`:''} x="${x}" y="${y}" width="32" height="32" fill="${['#c22f27','#8b1c16','#fff','#e8a52c'][Math.floor(rnd(i)*4)]}"/>`})}`};

/* The Snowball: rolls downhill and gets bigger */
S['the-snowball']={bg:'#9fd0ee',ink:'#12304a',acc:'#fff',art:`<path d="M0 330L150 170 270 290 420 120 600 300 800 190V600H0z" fill="#7db8de"/><path d="M420 120l-52 59 34-6 22 20 26-26 34 14z" fill="#fff"/>
<path d="M0 250Q300 330 800 530V600H0z" fill="#fff"/>${R(6,i=>`<path d="M${70+i*130} ${276+i*52}l22-74 22 74z" fill="${i%2?'#1f6b57':'#2a8a70'}"/>`)}
<g class="a-go" style="--x0:-150px;--y0:-86px;--x:560px;--y:196px;--d:8s;--e:cubic-bezier(.5,0,.9,.7)"><g class="a-size" style="${o(300,316)};--s0:.28;--s1:1.5;--d:8s;--e:cubic-bezier(.5,0,.9,.7)"><g class="a-spin" style="${o(300,250)};--d:2.2s"><circle cx="300" cy="250" r="68" fill="#eaf6fd" stroke="#12304a" stroke-width="7"/><path d="M262 226q24-28 58-18M276 286q30 18 60-4M330 236q12 12 8 28" fill="none" stroke="#8bbcdc" stroke-width="8" stroke-linecap="round"/><path d="M252 262l-26 12" stroke="#7a4a22" stroke-width="7" stroke-linecap="round"/></g></g></g>
${R(26,i=>`<circle class="a-go" style="--y0:-40px;--y:640px;--x:${-60-rnd(i)*60}px;--d:${7+rnd(i+5)*7}s;--w:${-rnd(i+8)*14}s" cx="${rnd(i+2)*860}" cy="${rnd(i+60)*20}" r="${4+rnd(i+1)*6}" fill="#fff"/>`)}`};

/* Reading the Constitution: a quill that keeps writing */
S['reading-the-constitution']={bg:'#1c3f94',ink:'#fff',acc:'#ff6a5a',art:`<g transform="rotate(-5 400 300)"><path d="M190 60h420v500H190z" fill="#f7ecd2"/><path d="M190 60h420v26H190zM190 534h420v26H190z" fill="#e3d2a8"/>
<g fill="none" stroke="#2b2a33" stroke-width="7" stroke-linecap="round">${R(6,i=>`<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:12s;--w:${i*.8-12}s" d="M232 ${178+i*56}${R(8,k=>`q${10+rnd(i*8+k)*9} -${20+rnd(i+k)*16} ${20+rnd(k+i)*4} 0t${i==5&&k>4?0:20} 0`)}"/>`)}</g></g>
<g class="a-bob" style="--x:-170px;--y:26px;--d:1.6s"><g class="a-swing" style="${o(560,400)};--a:-4deg;--b:7deg;--d:.4s"><path d="M560 400C590 300 640 170 760 90 770 210 700 310 588 372z" fill="#ff6a5a"/><path d="M560 400C610 290 670 190 760 90" fill="none" stroke="#fff" stroke-width="6"/><path d="M560 400l18-44 14 12z" fill="#2b2a33"/></g></g>`};

/* In the Plex: a lens sweeping an endless index */
S['in-the-plex']={bg:'#f4f5f7',ink:'#1b1c20',acc:'#2a62f0',art:`${R(15*11,i=>{const x=30+(i%15)*53,y=36+Math.floor(i/15)*53,k=rnd(i+1);return k>.86?`<circle class="a-pulse" style="--d:${1+rnd(i)*2}s;--lo:.35" cx="${x}" cy="${y}" r="17" fill="${['#2a62f0','#e8402f','#f9b516','#22a052'][i%4]}"/>`:`<circle cx="${x}" cy="${y}" r="9" fill="#c9cdd5"/>`})}
<g class="a-bob" style="--x:250px;--y:60px;--d:4.6s"><g class="a-bob" style="--y:110px;--x:0px;--d:3.1s"><path d="M356 322l92 92" stroke="#1b1c20" stroke-width="34" stroke-linecap="round"/><circle cx="280" cy="240" r="104" fill="rgba(42,98,240,.2)" stroke="#1b1c20" stroke-width="22"/><path d="M222 196q26-32 66-32" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/></g></g>`};

/* Sapiens: hands on a cave wall, lit by a fire */
const hand='M-6 60C-34 52-40 20-36-6L-50-30q-4-12 6-14 8 0 12 10l10 20-4-46q0-12 9-12t10 12l5 40 4-50q1-12 10-11t9 12l-1 50 11-42q3-11 12-8t6 13L38 0q-2 44-18 58z';
S['sapiens']={bg:'#8c2d16',ink:'#fff1dc',acc:'#ffa23a',art:`<circle class="a-pulse" style="--lo:.45;--d:1.1s" cx="400" cy="520" r="440" fill="#ad3f1c"/><circle class="a-pulse" style="--lo:.4;--d:.7s" cx="400" cy="540" r="300" fill="#cc5a24"/>
${[[150,150,1.05,-14,'#ffd9a0'],[310,110,.9,8,'#5b150a'],[470,170,1.15,-4,'#ffd9a0'],[640,120,1,16,'#5b150a'],[220,320,.95,10,'#5b150a'],[610,300,1.05,-12,'#ffd9a0'],[400,300,.7,3,'#ffd9a0'],[740,240,.7,20,'#ffd9a0'],[50,280,.75,-20,'#5b150a']].map(([x,y,s,r,c],i)=>`<path transform="translate(${x} ${y}) rotate(${r}) scale(${i%2?-s:s} ${s})" d="${hand}" fill="${c}"/>`).join('')}
<g class="a-swing" style="${o(400,560)};--a:-3deg;--b:3deg;--d:.5s"><path d="M400 372c60 70 92 108 74 168-12 34-136 34-148 0-16-52 32-72 40-118 14 16 20 30 20 44 14-24 20-54 14-94z" fill="#ffa23a"/><path d="M404 462c30 34 44 52 36 82-8 18-66 18-72 0-8-28 26-40 36-82z" fill="#ffe28a"/></g><path d="M290 566l220-30M290 536l220 30" stroke="#3d0f07" stroke-width="24" stroke-linecap="round"/>`};

/* The Selfish Gene: a turning double helix */
S['the-selfish-gene']={bg:'#ff7fa8',ink:'#3a0720',acc:'#fff',art:`<g transform="rotate(24 400 300)">${R(21,i=>{const y=-110+i*41,w=-i*.32;const c=['#fff','#ffe14a','#3a0720','#2a3ec2'];return`<g style="${o(400,y)};--d:3.4s;--w:${w}s" class="a-helix"><path d="M250 ${y}h150" stroke="${c[i%4]}" stroke-width="13"/><path d="M400 ${y}h150" stroke="${c[(i+2)%4]}" stroke-width="13"/><circle cx="250" cy="${y}" r="24" fill="#d3174f"/><circle cx="550" cy="${y}" r="24" fill="#3a0720"/></g>`})}</g><style>.sc .a-helix{--n:sc-helix;--e:cubic-bezier(.36,0,.64,1);--dir:alternate}@keyframes sc-helix{from{transform:scaleX(1)}to{transform:scaleX(-1)}}</style>`};

/* Lying: something shiny on a hook */
const fish=(c,e)=>`<path d="M0 0c30-40 100-40 134 0-34 40-104 40-134 0z" fill="${c}"/><path d="M10 0l-46-32v64z" fill="${c}"/><circle cx="104" cy="-8" r="7" fill="${e}"/><path d="M80-20q-14 20 0 40" fill="none" stroke="${e}" stroke-width="5"/>`;
S['lying']={bg:'#0f7d80',ink:'#fff',acc:'#ff4f38',art:`<path d="M0 0h800v96H0z" fill="#d7f0ea"/><g class="a-go" style="--x0:-160px;--x:0px;--d:5s"><path d="M-10 96${R(13,()=>'q40-34 80 0t80 0')}V130H-10z" fill="#0f7d80"/></g>
<path d="M0 420Q200 350 420 430T800 400V600H0z" fill="#0a6165"/>
${[[90,250,.9,'#ffc845',15,0],[560,360,.7,'#f3a6bd',19,-9],[300,500,1.15,'#ffc845',23,-14],[620,520,.6,'#d7f0ea',13,-5]].map(([x,y,s,c,d,w])=>`<g class="a-go" style="--x0:${-x-200}px;--x:${860-x}px;--d:${d}s;--w:${w-d*.45}s"><g transform="translate(${x} ${y}) scale(${s})">${fish(c,'#0a3b3d')}</g></g>`).join('')}
<g class="a-bob" style="--y:46px;--d:2.4s"><g class="a-swing" style="${o(430,-160)};--a:-4deg;--b:4deg;--d:3.1s"><path d="M430-160V214" stroke="#fff" stroke-width="4"/><circle cx="430" cy="226" r="13" fill="none" stroke="#fff" stroke-width="8"/><path d="M430 240v92q0 48-42 48t-40-46l18 14" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M430 250l-66-34 40 44-60 4 66 20-30 38 50-30 50 30-30-38 66-20-60-4 40-44z" fill="#ff4f38"/><path d="M418 256h24v64h-24z" fill="#ffc845"/></g></g>`};

/* The Most Important Thing: the pendulum */
S['the-most-important-thing']={bg:'#0f5a3c',ink:'#fff',acc:'#ffc93c',art:`<path d="M126 418A420 420 0 0 0 674 418" fill="none" stroke="#2f8a64" stroke-width="9" stroke-dasharray="2 22" stroke-linecap="round"/>
<path d="M250 30h300v26H250z" fill="#ffc93c"/><g class="a-swing" style="${o(400,50)};--a:-33deg;--b:33deg;--d:2.1s"><path d="M400 50v360" stroke="#fff" stroke-width="9"/><circle cx="400" cy="440" r="72" fill="#ffc93c"/><path d="M352 414a56 56 0 0 1 44-30" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/></g><circle cx="400" cy="50" r="17" fill="#fff"/>`};

/* How to Win Friends: two people getting along */
S['how-to-win-friends-and-influence-people']={bg:'#ffc21f',ink:'#231c12',acc:'#1f49c9',art:`<g class="a-swing" style="${o(230,600)};--a:-3deg;--b:7deg;--d:1.3s"><path d="M70 620q0-170 160-170t160 170z" fill="#1f49c9"/><circle cx="230" cy="350" r="108" fill="#fff"/><path d="M122 340q6-116 108-116 90 0 106 84-110 20-150-26-14 44-64 58z" fill="#231c12"/><circle cx="232" cy="350" r="9" fill="#231c12"/><circle cx="298" cy="350" r="9" fill="#231c12"/><path d="M226 388q42 44 82 0z" fill="#e2452e"/></g>
<g class="a-swing" style="${o(580,600)};--a:5deg;--b:-6deg;--d:1.3s;--w:-.6s"><path d="M420 620q0-170 160-170t160 170z" fill="#e2452e"/><circle cx="580" cy="350" r="108" fill="#f7b08f"/><path d="M470 350q-6-130 110-130t112 130v60q-30-20-34-90-90 6-120-40-20 60-68 70z" fill="#7a2c14"/><circle cx="512" cy="356" r="9" fill="#231c12"/><circle cx="576" cy="356" r="9" fill="#231c12"/><path d="M500 392q42 44 82 0z" fill="#fff"/></g>
${[[330,150,'#fff',0],[470,108,'#1f49c9',-1.1],[404,60,'#e2452e',-2.2]].map(([x,y,c,w])=>`<g class="a-pulse" style="--lo:0;--d:1.65s;--w:${w}s"><path d="M${x-56} ${y-40}h112q14 0 14 14v44q0 14-14 14h-40l-24 26-4-26h-44q-14 0-14-14v-44q0-14 14-14z" fill="${c}"/></g>`).join('')}`};

/* Thinking, Fast and Slow: two wheels, two speeds */
const gear=(x,y,r,n,c,h)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>${R(n,i=>`<rect x="${x-r*.13}" y="${y-r*1.17}" width="${r*.26}" height="${r*.34}" rx="4" fill="${c}" transform="rotate(${i*360/n} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.55}" fill="${h}"/>${R(3,i=>`<path d="M${x-r*.09} ${y-r*.7}h${r*.18}v${r*.7}h-${r*.18}z" fill="${c}" transform="rotate(${i*120} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.2}" fill="${c}"/>`;
S['thinking-fast-and-slow']={bg:'#f4efe6',ink:'#231c12',acc:'#e8482c',art:`<g class="a-spin" style="${o(500,330)};--d:44s">${gear(500,330,232,18,'#231c12','#f4efe6')}</g><g class="a-spin" style="${o(206,176)};--d:1.9s;--r:-360deg">${gear(206,176,92,9,'#ffb400','#f4efe6')}</g><g class="a-spin" style="${o(170,440)};--d:1.4s">${gear(170,440,66,8,'#e8482c','#f4efe6')}</g>`};

/* Relativity: a planet circling a dent in space */
S['relativity']={bg:'#11131f',ink:'#fff',acc:'#ffd23f',art:`<g fill="none" stroke="#4f6cf0" stroke-width="3">${R(15,i=>{const x=i*86-200;const k=(x-400)/3.4;return`<path d="M${x} 170Q${400+k*1.2} ${430} ${x+(x-400)*.7} 640"/>`})}${R(9,i=>{const y=180+i*50,d=130*Math.exp(-Math.pow((y-370)/110,2));return`<path d="M-40 ${y}C250 ${y} 300 ${y+d} 400 ${y+d}S550 ${y} 840 ${y}"/>`})}</g>
${R(24,i=>`<circle ${i%3?'':`class="a-pulse" style="--d:${1+rnd(i)*2}s"`} cx="${rnd(i+4)*800}" cy="${rnd(i+30)*170}" r="${2+rnd(i)*3}" fill="#fff"/>`)}
<circle cx="400" cy="330" r="74" fill="#ffd23f"/><g transform="translate(400 330) scale(1 .36)"><circle r="250" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 16"/><g class="a-spin" style="--d:7s"><g transform="translate(250 0)"><g class="a-spin" style="--d:7s;--r:-360deg"><ellipse rx="30" ry="83" fill="#ff5d3b"/></g></g></g></g>`};

/* Freakonomics: apples that turn out to be oranges */
S['freakonomics']={bg:'#ff7a1a',ink:'#2a1200',acc:'#2f8f2b',art:R(9,i=>{const x=90+(i%3)*310+(Math.floor(i/3)%2?-70:0),y=-160;return`<g class="a-go" style="--y0:-10px;--y:900px;--d:11s;--w:${-(i*1.22)}s"><g transform="translate(${x} ${y})"><g class="a-swing" style="--a:-26deg;--b:26deg;--d:${1.6+rnd(i)}s">${i%2?`<path d="M0-58c40-28 92 0 84 62-8 54-46 84-84 66-38 18-76-12-84-66-8-62 44-90 84-62z" fill="#3fa336"/><path d="M0-58q4-28 24-38" stroke="#2a1200" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M10-66q30-34 60-14-22 28-60 14z" fill="#2a1200"/>`:`<circle r="82" fill="#fff1dc"/><circle r="70" fill="#ffb04a"/>${R(8,k=>`<path d="M0-8L-20-58Q0-72 20-58z" fill="#ff7a1a" transform="rotate(${k*45})"/>`)}<path d="M-82 0A82 82 0 0 0 82 0" fill="none" stroke="#3fa336" stroke-width="15"/>`}</g></g></g>`})};

/* The Big Short: the line goes one way */
S['the-big-short']={bg:'#17181c',ink:'#fff',acc:'#5fd34f',art:`<g stroke="#2d3037" stroke-width="3">${R(9,i=>`<path d="M0 ${60+i*62}h800M${i*100} 0v600"/>`)}</g>${R(6,i=>`<g class="a-go" style="--y0:-150px;--y:760px;--d:${6+rnd(i)*4}s;--w:${-rnd(i+3)*9}s;--e:cubic-bezier(.5,0,.9,.8)"><g transform="translate(${80+i*130} 0)"><g class="a-spin" style="--d:${5+i}s;--r:${i%2?-360:360}deg"><path d="M-36-8h72v56h-72z" fill="#fff"/><path d="M-50-6L0-52 50-6z" fill="${i%2?'#e8432e':'#5fd34f'}"/><path d="M-9 14h18v34H-9z" fill="#17181c"/></g></g></g>`)}
<path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:6s" d="M-10 130L90 90 160 150 250 110 330 210 390 180 460 330 520 300 590 430 660 410 810 590" fill="none" stroke="#5fd34f" stroke-width="17" stroke-linejoin="round"/>`};

/* Common Stocks and Uncommon Profits: things that keep growing */
S['common-stocks-and-uncommon-profits-and-other-writings']={bg:'#bfe3c4',ink:'#0e3b2b',acc:'#0e6b4a',art:`<circle cx="620" cy="130" r="70" fill="#ffd23f"/><path d="M0 500h800v100H0z" fill="#0e3b2b"/>${R(6,i=>{const x=90+i*126,h=110+i*52,t=500;return`<g class="a-grow" style="${o(x,t)};--d:9s;--w:${i*.35-9}s"><path d="M${x} ${t}v-${h}" stroke="#0e3b2b" stroke-width="13"/>${R(2+i,k=>{const y=t-34-k*(h-30)/(2+i);return`<path d="M${x} ${y}q${k%2?-62:62}-6 ${k%2?-66:66}-58q${k%2?62:-62} 2 ${k%2?66:-66} 58z" fill="${k%2?'#0e6b4a':'#2c9d6b'}"/>`})}<circle cx="${x}" cy="${t-h}" r="${16+i*3}" fill="#ff6a4a"/></g>`})}`};

/* The Devil in the White City: the great wheel at night */
S['the-devil-in-the-white-city']={bg:'#1a2140',ink:'#ffe9b8',acc:'#ffce5a',art:`${R(26,i=>`<circle ${i%4?'':`class="a-pulse" style="--d:${1+rnd(i)*2}s"`} cx="${rnd(i+7)*800}" cy="${rnd(i+50)*330}" r="${1.5+rnd(i)*3}" fill="#ffe9b8"/>`)}<path d="M0 480h90v-60h80v-34q46-60 92 0v34h60v60h160v-80h70v-30h80v30h60v80h108v120H0z" fill="#f3ead3"/><path d="M0 540h800v60H0z" fill="#0f1530"/>
<path d="M400 270L300 545M400 270l100 275" stroke="#ffce5a" stroke-width="15"/><g class="a-spin" style="${o(400,270)};--d:32s"><circle cx="400" cy="270" r="212" fill="none" stroke="#ffce5a" stroke-width="10"/><circle cx="400" cy="270" r="178" fill="none" stroke="#ffce5a" stroke-width="4"/>${R(12,i=>`<g transform="rotate(${i*30} 400 270)"><path d="M400 270V58" stroke="#ffce5a" stroke-width="3"/><g transform="rotate(${-i*30} 400 58)"><g class="a-spin" style="${o(400,58)};--d:32s;--r:-360deg"><rect x="376" y="54" width="48" height="36" rx="5" fill="${i%2?'#e2452e':'#fff'}"/><path d="M383 62h34v13h-34z" fill="#1a2140"/></g></g></g>`)}</g><circle cx="400" cy="270" r="19" fill="#fff"/>`};

/* Competition Demystified: a castle and its moat */
S['competition-demystified']={bg:'#e0263f',ink:'#fff',acc:'#fff',art:`<circle cx="620" cy="140" r="64" fill="#ff8f6b"/><path d="M250 470V210h40v34h36v-34h40v34h70v-34h40v34h36v-34h40v260z" fill="#fff"/><path d="M210 470V150h28v28h26v-28h28v28h26v-28h28v320zM456 470V150h28v28h26v-28h28v28h26v-28h28v320z" fill="#ffd9d2"/><path d="M362 470v-72q0-40 40-40t40 40v72z" fill="#4d0713"/><path d="M262 220h22v44h-22zM508 220h22v44h-22z" fill="#4d0713"/>
<g class="a-swing" style="${o(278,150)};--a:-3deg;--b:5deg;--d:.8s"><path d="M278 150V70l74 24-74 24" fill="#4d0713" stroke="#4d0713" stroke-width="7"/></g>
${R(4,i=>`<g class="a-go" style="--x0:${i%2?-160:0}px;--x:${i%2?0:-160}px;--d:${4+i}s"><path d="M-10 ${470+i*32}${R(8,()=>'q40-22 80 0t80 0')}V620H-10z" fill="${['#ff8f6b','#7b0f20','#5d0a18','#4d0713'][i]}"/></g>`)}`};

/* Smaller scenes */
S['going-infinite']={bg:'#ffd400',ink:'#17140a',acc:'#17140a',art:R(30,i=>`<g class="a-go" style="--y0:-80px;--y:720px;--d:${4+rnd(i)*5}s;--w:${-rnd(i+9)*9}s"><g transform="translate(${rnd(i+20)*800} 0)"><g class="a-swing" style="--a:-60deg;--b:60deg;--d:${1+rnd(i+2)}s"><ellipse rx="${24+rnd(i)*24}" ry="${14+rnd(i)*12}" fill="${i%4?'#17140a':'#fff'}"/></g></g></g>`)+`<path d="M400 230c70-120 210-90 210 40s-140 160-210 40-210-90-210-40 140-160 210-40z" fill="none" stroke="#17140a" stroke-width="0"/>`};
S['complications']={bg:'#5a3b96',ink:'#fff',acc:'#7ff0c8',art:`<path d="M0 300h800" stroke="#7a5cba" stroke-width="5"/><g stroke="#6b4bab" stroke-width="3">${R(9,i=>`<path d="M${i*100} 0v600M0 ${i*75}h800"/>`)}</g><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:3.4s;--e:linear" d="M-10 300H180l24-44 26 44h50l26 60 44-250 46 300 30-110h70l28-50 30 50H810" fill="none" stroke="#7ff0c8" stroke-width="15" stroke-linejoin="round"/>`};
S['principles-of-bitcoin']={bg:'#f7931e',ink:'#271300',acc:'#fff',art:`<g class="a-go" style="--x0:0px;--x:-220px;--d:5s">${R(6,i=>`<g transform="translate(${i*220-30} ${220+(i%2)*0})"><path d="M150 90h72" stroke="#271300" stroke-width="22"/><path d="M0 30l34-30h140v130l-30 30H0z" fill="#271300"/><path d="M0 30h144v130H0z" fill="#fff"/><path d="M22 54h100v14H22zM22 82h100v14H22zM22 110h62v14H22z" fill="#f7931e"/></g>`)}</g>`};
S['the-blind-side']={bg:'#1e7a3a',ink:'#fff',acc:'#fff',art:`<g stroke="#3f9a59" stroke-width="7">${R(7,i=>`<path d="M0 ${i*100}h800"/>`)}</g><g fill="none" stroke="#fff" stroke-width="14">${R(5,i=>`<circle cx="${190+i*105}" cy="360" r="32"/>`)}<circle cx="400" cy="480" r="32"/></g><g stroke="#ffd23f" stroke-width="15" stroke-linecap="round">${R(5,i=>`<path d="M${164+i*105} 200l52 52m0-52l-52 52"/>`)}</g><g fill="none" stroke="#ff5a45" stroke-width="14" stroke-linecap="round"><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:4s" d="M640 226C760 260 740 470 460 482"/><path class="a-draw" pathLength="1" stroke-dasharray="1" style="--d:4s;--w:-3.4s" stroke="#fff" d="M610 330q60-20 76 20"/></g>`};
S['getting-to-yes']={bg:'#f0f0ea',ink:'#1a1a1a',acc:'#d6342a',art:`<g class="a-bob" style="--x:58px;--y:0px;--d:1.7s"><path d="M-60 230h300v-70l150 140-150 140v-70H-60z" fill="#d6342a"/></g><g class="a-bob" style="--x:-58px;--y:0px;--d:1.7s"><path d="M860 230H560v-70L410 300l150 140v-70h300z" fill="#1a1a1a"/></g>`};
S['range']={bg:'#7fe3c0',ink:'#0d2b22',acc:'#fff',art:`${R(8,i=>`<g class="a-swing" style="${o(400,170)};--a:${-78+i*20}deg;--b:${-62+i*18}deg;--d:${1.8+rnd(i)}s"><path d="M388 220h24v236l24 0v18h-24v16h34v18h-46l-12-16z" fill="${i%2?'#0d2b22':'#e9a93a'}"/><circle cx="400" cy="222" r="${40}" fill="${i%2?'#0d2b22':'#e9a93a'}"/><circle cx="400" cy="208" r="13" fill="#7fe3c0"/></g>`)}<circle cx="400" cy="152" r="66" fill="none" stroke="#fff" stroke-width="13"/>`};
S['damn-right']={bg:'#e2571f',ink:'#fff',acc:'#fff',art:R(3,i=>`<g class="a-swing" style="${o(210+i*190,500)};--a:${-7+i*2}deg;--b:${6-i*2}deg;--d:${.9+i*.25}s"><path d="M${160+i*190} 70h100l-22 290h-56z" fill="${['#16120f','#fff','#ffcf3f'][i]}"/><circle cx="${210+i*190}" cy="446" r="48" fill="${['#16120f','#fff','#ffcf3f'][i]}"/></g>`)};
S['hayden-capital-investor-letters']={bg:'#1f3fae',ink:'#fff',acc:'#ffca2c',art:R(9,i=>`<rect class="a-grow" style="${o(60+i*78,600)};--d:7s;--w:${i*.25-7}s" x="${60+i*78}" y="${520-i*52-rnd(i)*30}" width="56" height="620" fill="${i==8?'#fff':'#ffca2c'}"/>`)};
S['the-psychology-of-human-misjudgment']={bg:'#f7b2c6',ink:'#2a0b14',acc:'#c3182b',art:R(9,i=>`<g class="a-spin" style="${o(400,300)};--d:${10+i*3}s;--r:${i%2?-360:360}deg"><circle cx="${400+(i<8?14:0)}" cy="300" r="${440-i*48}" fill="${i%2?'#f7b2c6':'#c3182b'}"/></g>`)};
/* anything without a scene yet: loose pages drifting */
const plain=(bg,ink)=>({bg,ink,acc:ink,art:R(9,i=>`<g class="a-bob" style="--y:${20+rnd(i)*40}px;--d:${3+rnd(i)*3}s"><rect x="${rnd(i+3)*700}" y="${rnd(i+13)*460}" width="${90+rnd(i)*80}" height="${120+rnd(i)*110}" fill="${ink}" opacity=".12" transform="rotate(${rnd(i+5)*50-25} 400 300)"/></g>`)});
window.SCENES={all:S,plain,html:(s,par='xMidYMid slice')=>`<span class="sc off" aria-hidden="true" style="background:${s.bg}"><svg viewBox="0 0 800 600" preserveAspectRatio="${par}" focusable="false">${s.art}</svg></span>`,
 io:'IntersectionObserver'in window?new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('off',!e.isIntersecting)),{rootMargin:'60px'}):null,
 watch(root){root.querySelectorAll('.sc').forEach(e=>this.io?this.io.observe(e):e.classList.remove('off'))}};
})();
