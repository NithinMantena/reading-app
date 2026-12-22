/* The big table: every book finished or being read, sized by rating, loose on one surface you can push around.
   Same engine as concept B. makeWall() needs #stage > #world > #board, #bar .modes and #bar .sub in the page. */
window.makeWall=(opt={})=>{
const {B,by,$,$$,calm,FL,asp,face,hash,label}=K;
const TBL=B.filter(b=>b.shelf!='next');
const tier=b=>b.shelf=='reading'?168:b.rating==10?392:b.rating>=9?282:b.rating>=8?186:112;
const OPEN=new Set(['the-coming-wave','against-the-gods','life-ascending']);
const PROPS=opt.plain?[]:[['mug',250,190],['glasses',330,150],['pencil',34,400]];
const items={};
TBL.forEach(b=>{const w=tier(b),h=w/asp(b),open=OPEN.has(b.slug);const big=w>250;items[b.slug]={id:b.slug,b,open,iw:open?w*2:w,ih:h,w:open?w*2:w,h:h+(b.shelf=='reading'&&!open?h*.13:0),rot:(hash(b.slug+'r')-.5)*(big?5:w>180?8:13)*(b.shelf=='reading'?1.5:1),pr:w}});
PROPS.forEach(([k,w,h])=>items['p-'+k]={id:'p-'+k,prop:k,w,h,iw:w,ih:h,rot:{mug:-24,glasses:14,pencil:38}[k],pr:1});

/* ---- packing: every book finds the nearest free spot to where it wants to be ---- */
function corners(o,x,y,g){const a=o.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),w=o.w/2+g,h=o.h/2+g;return[[x+w*c-h*s,y+w*s+h*c],[x-w*c-h*s,y-w*s+h*c],[x-w*c+h*s,y-w*s-h*c],[x+w*c+h*s,y+w*s-h*c]]}
const ext=(o,g)=>{const a=Math.abs(o.rot)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[(o.w/2+g)*c+(o.h/2+g)*s,(o.w/2+g)*s+(o.h/2+g)*c]};
function sat(A,Bc,ra,rb){for(const r of[ra,rb]){const t=r*Math.PI/180;for(const[u,v]of[[Math.cos(t),Math.sin(t)],[-Math.sin(t),Math.cos(t)]]){let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const p of A){const d=p[0]*u+p[1]*v;if(d<a0)a0=d;if(d>a1)a1=d}for(const p of Bc){const d=p[0]*u+p[1]*v;if(d<b0)b0=d;if(d>b1)b1=d}if(a1<=b0||b1<=a0)return false}}return true}
function pack(list,{ax=1,ay=1,gap=9,fixed=[],squeeze=9}={}){const put=[];const G=gap/2;
 const hit=(o,x,y,skip)=>{const[ex,ey]=ext(o,G);let c;for(const p of put){if(p===skip)continue;if(Math.abs(p.x-x)>=p.ex+ex||Math.abs(p.y-y)>=p.ey+ey)continue;c=c||corners(o,x,y,G);if(sat(c,p.c,o.rot,p.o.rot))return true}return false};
 const add=(o,x,y,fx)=>{const[ex,ey]=ext(o,G);const p={o,x,y,ex,ey,c:corners(o,x,y,G),fx};put.push(p);return p};
 fixed.forEach(f=>add(f,f.x,f.y,true));
 for(const o of list){let done=0;const tx=o.tx||0,ty=o.ty||0;if(!hit(o,tx,ty)){add(o,tx,ty);continue}
  const st=Math.max(12,Math.min(o.w,o.h)*.13);
  for(let r=st;r<9000&&!done;r+=st){const n=Math.ceil(6.283*r/(st*1.5)),a0=hash(o.id+r)*6.28;for(let i=0;i<n;i++){const a=a0+i/n*6.283,x=tx+Math.cos(a)*r*ax,y=ty+Math.sin(a)*r*ay;if(!hit(o,x,y)){add(o,x,y);done=1;break}}}}
 for(let k=0;k<squeeze;k++){const mv=put.filter(p=>!p.fx).sort((a,b)=>Math.hypot(a.x/ax,a.y/ay)-Math.hypot(b.x/ax,b.y/ay));for(const p of mv){const d=Math.hypot(p.x,p.y)||1;for(const s of[60,24,9,4]){for(const[dx,dy]of[[-p.x/d,-p.y/d],[-Math.sign(p.x),0],[0,-Math.sign(p.y)]]){let g=0;while(g++<12){const nx=p.x+dx*s,ny=p.y+dy*s;if(Math.hypot(nx,ny)>=Math.hypot(p.x,p.y)||hit(p.o,nx,ny,p))break;p.x=nx;p.y=ny}}}[p.ex,p.ey]=ext(p.o,G);p.c=corners(p.o,p.x,p.y,G)}}
 return put.filter(p=>!p.fx)}
const bbox=ps=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of ps){const[ex,ey]=ext(p.o,0);a=Math.min(a,p.x-ex);c=Math.max(c,p.x+ex);b=Math.min(b,p.y-ey);d=Math.max(d,p.y+ey)}return{x0:a,y0:b,x1:c,y1:d}};
const cache={};let wide=false;
function layAll(){const A=wide?{ax:1.32,ay:.76}:{ax:.8,ay:1.25};
 const anch=wide?{'the-selfish-gene':[-690,10],'the-most-important-thing':[-205,-250],'lying':[250,60],'how-to-win-friends-and-influence-people':[730,-190],
  'thinking-fast-and-slow':[-250,300],'relativity':[720,330],'the-snowball':[-1000,250],'sapiens':[90,-590],'freakonomics':[1060,-10],'common-stocks-and-uncommon-profits-and-other-writings':[-880,-470],'the-big-short':[480,-560]}
 :{'the-selfish-gene':[-226,-330],'the-most-important-thing':[238,-250],'lying':[-238,350],'how-to-win-friends-and-influence-people':[240,440],
  'thinking-fast-and-slow':[-190,-850],'relativity':[330,-800],'the-snowball':[-650,20],'sapiens':[640,130],'freakonomics':[-250,900],'common-stocks-and-uncommon-profits-and-other-writings':[360,950],'the-big-short':[-600,-560]};
 const L=[],R=wide?[1320,820]:[760,1240];
 for(const o of Object.values(items)){const a=anch[o.id];if(a){o.tx=a[0];o.ty=a[1]}else{const t=hash(o.id+'q')*6.283,r=Math.sqrt(.12+.88*hash(o.id+'z'));o.tx=Math.cos(t)*r*R[0];o.ty=Math.sin(t)*r*R[1];
   if(o.pr<150&&o.b){o.tx*=.8;o.ty*=.8}}L.push(o)}
 L.sort((a,b)=>b.pr-a.pr||(hash(a.id)-hash(b.id)));
 const pr=L.filter(o=>o.prop),bk=L.filter(o=>!o.prop);bk.splice(26,0,...pr);
 const ps=pack(bk,{...A});return{ps,labs:[],focus:{x:0,y:wide?-60:20,w:wide?1900:900}}}
function cluster(bs){bs.forEach(o=>{o.tx=(hash(o.id+'c')-.5)*90;o.ty=(hash(o.id+'d')-.5)*60});return pack(bs.sort((a,b)=>b.pr-a.pr),{ax:1.2,ay:.85,gap:15})}
function groupLay(groups,col){const labs=[],cl=groups.map(([name,bs])=>{const ps=cluster(bs),bb=bbox(ps),fs=name.length>5?150:270;const wl=name?name.length*fs*.56:0,hl=name?fs*.9:0;const w=Math.max(bb.x1-bb.x0,wl),h=bb.y1-bb.y0+hl;return{name,ps,bb,fs,w,h,hl,id:'g'+name,rot:0}});
 let pos;if(col){pos=[];let y=0;for(let i=0;i<cl.length;i+=col){let x=0,mh=0;const row=cl.slice(i,i+col);row.forEach(c=>{pos.push({o:c,x:x+c.w/2,y:y+c.h/2});x+=c.w+150;mh=Math.max(mh,c.h)});y+=mh+130}}
 else pos=pack(cl.sort((a,b)=>b.w*b.h-a.w*a.h),{ax:wide?1.4:.7,ay:wide?.7:1.4,gap:100});
 const ps=[];pos.forEach(({o:c,x,y})=>{const ox=x-c.w/2-c.bb.x0+(c.w-(c.bb.x1-c.bb.x0))*0,oy=y-c.h/2+c.hl-c.bb.y0;c.ps.forEach(p=>ps.push({o:p.o,x:p.x+ox,y:p.y+oy}));if(c.name)labs.push({t:c.name,x:x-c.w/2,y:y-c.h/2,fs:c.fs,box:{x0:x-c.w/2,y0:y-c.h/2,x1:x+c.w/2,y1:y+c.h/2}})});
 const bb=bbox(ps),cx=(bb.x0+bb.x1)/2,cy=(bb.y0+bb.y1)/2;
 PROPS.forEach(([k],i)=>{const o=items['p-'+k];ps.push({o,x:bb.x1+240+(i==2?160:0),y:bb.y0+240+i*330})});
 ps.forEach(p=>{p.x-=cx;p.y-=cy});labs.forEach(l=>{l.x-=cx;l.y-=cy;l.box.x0-=cx;l.box.x1-=cx;l.box.y0-=cy;l.box.y1-=cy});return{ps,labs}}
function layout(m,arg){const k=[m,arg,wide].join();if(cache[k])return cache[k];const V=Object.values(items).filter(o=>o.b);let r;
 if(m=='all')r=layAll();
 else if(m=='years'){const g={};V.forEach(o=>{const y=o.b.finished_year?String(o.b.finished_year):'Reading now';(g[y]=g[y]||[]).push(o)});r=groupLay(['2026','2025','2024','2023','Reading now'].map(y=>[y,g[y]]),wide?3:1)}
 else if(!arg){const g={};V.forEach(o=>{const t=o.b.topics[0]||'';(g[t]=g[t]||[]).push(o)});r=groupLay(Object.entries(g))}
 else{const inn=V.filter(o=>o.b.topics.includes(arg)),out=Object.values(items).filter(o=>!inn.includes(o));const ps=cluster(inn),bb=bbox(ps),fs=Math.min(300,Math.max(170,(bb.x1-bb.x0)/(arg.length*.56)));
  const wl=arg.length*fs*.56,x0=Math.min(bb.x0,-wl/2),x1=Math.max(bb.x1,wl/2),y0=bb.y0-fs*.95;const lab={t:arg,x:x0,y:y0,fs,box:{x0,y0,x1,y1:bb.y1}};
  const base=layout('all').ps,moat=190;out.forEach(o=>{const q=base.find(p=>p.o===o);const l=Math.hypot(q.x,q.y)||1;const R=Math.hypot(x1-x0,bb.y1-y0)/2+moat;o.tx=q.x/l*R*(wide?1.15:.8);o.ty=q.y/l*R*(wide?.8:1.15)});
  const fx={id:'moat',w:x1-x0+moat*2,h:bb.y1-y0+moat*2,rot:0,x:(x0+x1)/2,y:(y0+bb.y1)/2};
  r={ps:ps.concat(pack(out.sort((a,b)=>b.pr-a.pr),{ax:wide?1.3:.8,ay:wide?.8:1.25,fixed:[fx],squeeze:5})),labs:[lab],box:lab.box}}
 const bb=bbox(r.ps);r.labs.forEach(l=>{bb.x0=Math.min(bb.x0,l.box.x0);bb.x1=Math.max(bb.x1,l.box.x1);bb.y0=Math.min(bb.y0,l.box.y0)});r.bb={x0:bb.x0-90,y0:bb.y0-90,x1:bb.x1+90,y1:bb.y1+90};return cache[k]=r}

/* ---- table elements ---- */
const stage=$('#stage'),world=$('#world'),board=$('#board'),onmove=opt.onmove||(()=>{});
const SVG={mug:`<svg viewBox="0 0 250 190"><ellipse cx="112" cy="112" rx="88" ry="86" fill="rgba(92,54,0,.3)"/><path d="M176 78h42a20 20 0 0 1 0 40h-42z" fill="none" stroke="#1552c4" stroke-width="17"/><circle cx="95" cy="95" r="90" fill="#1552c4"/><circle cx="95" cy="95" r="77" fill="#fff"/><circle cx="95" cy="95" r="70" fill="#4a2512"/><path d="M48 74a52 52 0 0 1 48-32" fill="none" stroke="#a5683e" stroke-width="7" stroke-linecap="round"/></svg>`,
glasses:`<svg viewBox="0 0 330 150"><g fill="none" stroke="rgba(92,54,0,.3)" stroke-width="13" transform="translate(9 14)"><rect x="10" y="50" width="130" height="92" rx="42"/><rect x="190" y="50" width="130" height="92" rx="42"/></g><g stroke="#231c12" fill="rgba(255,255,255,.34)" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"><path fill="none" d="M20 64C30 20 90 8 210 12M310 64C300 26 270 22 130 26" stroke-width="10"/><rect x="10" y="50" width="130" height="92" rx="42"/><rect x="190" y="50" width="130" height="92" rx="42"/><path d="M140 84q25-22 50 0" fill="none"/></g></svg>`,
pencil:`<svg viewBox="0 0 34 400"><path d="M9 14h26v330l-13 50-13-50z" fill="rgba(92,54,0,.3)" transform="translate(6 8)"/><rect x="4" y="0" width="26" height="34" rx="7" fill="#ef7f9d"/><rect x="4" y="28" width="26" height="24" fill="#b8bec4"/><path d="M4 52h26v284H4z" fill="#d5201b"/><path d="M12.6 52h8.8v284h-8.8z" fill="#f0453d"/><path d="M4 336h26l-13 52z" fill="#f4d3a4"/><path d="M12.6 370h8.8L17 390z" fill="#231c12"/></svg>`};
const order=[...TBL].sort((a,b)=>tier(b)-tier(a));
for(const b of order){const o=items[b.slug],a=document.createElement('a');a.className='bk'+(o.open?' open':'');a.href='#book/'+b.slug;a.draggable=false;a.title=b.title;a.setAttribute('aria-label',label(b));a.style.width=o.iw+'px';a.style.height=o.ih+'px';
 a.innerHTML=o.open?`<span class="in"><span class="pg"></span><span class="fc b" style="background:${FL[b.slug]||b.cover.avg}"></span><span class="fc f">${face(b)}</span></span>`:`<span class="in">${b.shelf=='reading'?'<span class="rib"></span>':''}<span class="fc">${face(b)}</span></span>`;o.el=a;a._o=o;world.append(a)}
PROPS.forEach(([k,w,h])=>{const d=document.createElement('div');d.className='prop';d.style.width=w+'px';d.style.height=h+'px';d.innerHTML=SVG[k];items['p-'+k].el=d;world.append(d)});

/* ---- camera ---- */
const cam={x:0,y:0,z:.5};let SW=0,SH=0,cur=null,mode='all',arg='',raf=0,idle=0;
const draw=()=>{world.style.transform=`translate(${(SW/2-cam.x*cam.z).toFixed(2)}px,${(SH/2-cam.y*cam.z).toFixed(2)}px) scale(${cam.z.toFixed(4)})`};
const zmin=()=>Math.min(SW/(cur.bb.x1-cur.bb.x0+80),SH/(cur.bb.y1-cur.bb.y0+80),.4),zmax=2.2;
const lim=(t)=>{const b=cur.bb,pad=.32;const hx=SW/2/t.z,hy=SH/2/t.z,mx=(b.x0+b.x1)/2,my=(b.y0+b.y1)/2;const ax=Math.max(0,(b.x1-b.x0)/2-hx*(1-pad)),ay=Math.max(0,(b.y1-b.y0)/2-hy*(1-pad));return{x:Math.min(mx+ax,Math.max(mx-ax,t.x)),y:Math.min(my+ay,Math.max(my-ay,t.y)),z:t.z}};
const moving=()=>{world.classList.add('mv');clearTimeout(idle);idle=setTimeout(()=>world.classList.remove('mv'),220)};
function fly(t,ms=700,ease=p=>1-Math.pow(1-p,4)){cancelAnimationFrame(raf);t=lim({...cam,...t});if(calm.matches||!ms||document.hidden){Object.assign(cam,t);draw();return}const s={...cam},t0=performance.now();
 const f=n=>{const p=Math.min(1,(n-t0)/ms),e=ease(p);cam.z=s.z*Math.pow(t.z/s.z,e);const k=Math.abs(t.z-s.z)<1e-4?e:(1/cam.z-1/s.z)/(1/t.z-1/s.z);cam.x=s.x+(t.x-s.x)*k;cam.y=s.y+(t.y-s.y)*k;moving();draw();if(p<1)raf=requestAnimationFrame(f)};raf=requestAnimationFrame(f)}
const fit=(b,m=1.06,lo=0)=>({x:(b.x0+b.x1)/2,y:(b.y0+b.y1)/2,z:Math.min(1.1,Math.max(lo,zmin(),Math.min(SW/((b.x1-b.x0)*m),SH/((b.y1-b.y0)*m))))});
function zoomAt(z,px,py,ms){z=Math.max(zmin(),Math.min(zmax,z));const wx=cam.x+(px-SW/2)/cam.z,wy=cam.y+(py-SH/2)/cam.z;const far=z<=zmin()*1.12,t=far?{z,x:(cur.bb.x0+cur.bb.x1)/2,y:(cur.bb.y0+cur.bb.y1)/2}:{z,x:wx-(px-SW/2)/z,y:wy-(py-SH/2)/z};if(ms)fly(t,ms);else{Object.assign(cam,lim(t));moving();draw()}}
function arrange(m,a='',anim=true){mode=m;arg=a;const L=layout(m,a);cur=L;const go=anim&&!calm.matches;stage.classList.toggle('anim',go);
 L.ps.forEach(p=>{const o=p.o,el=o.el;const c=Math.cos(o.rot*Math.PI/180),s=Math.sin(o.rot*Math.PI/180),dy=(o.ih-o.h)/2;o.x=p.x-dy*s;o.y=p.y+dy*c;el.style.transitionDelay=go?(hash(o.id+m+a)*.22).toFixed(3)+'s':'';el.style.transform=`translate(${(o.x-o.iw/2).toFixed(1)}px,${(o.y-o.ih/2).toFixed(1)}px) rotate(${o.rot.toFixed(2)}deg)`});
 $$('.lab,.rug',world).forEach(e=>e.remove());
 if(opt.rugs)L.labs.forEach((l,i)=>{const r=document.createElement('div'),q=44;r.className='rug';Object.assign(r.style,{left:l.box.x0-q+'px',top:l.box.y0-q+'px',width:l.box.x1-l.box.x0+q*2+'px',height:l.box.y1-l.box.y0+q*2+'px',background:opt.rugs[i%opt.rugs.length]});board.after(r);if(go)r.animate([{opacity:0},{opacity:1}],{duration:900})});
 L.labs.forEach(l=>{const d=document.createElement('div');d.className='lab';d.textContent=l.t;d.style.fontSize=l.fs+'px';d.style.transform=`translate(${l.x}px,${l.y}px)`;world.insertBefore(d,world.querySelector('.bk'));if(go)d.animate([{opacity:0},{opacity:0,offset:.55},{opacity:1}],{duration:1000})});
 Object.assign(board.style,{left:L.bb.x0+'px',top:L.bb.y0+'px',width:L.bb.x1-L.bb.x0+'px',height:L.bb.y1-L.bb.y0+'px'});
 $$('.modes [data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m==m));sub();if(anim!==false){onmove(m,a);frame(go?1050:0)}}
function frame(ms){let t;if(mode=='all')t={x:cur.focus.x,y:cur.focus.y,z:Math.max(zmin(),SW/cur.focus.w)};else if(arg&&cur.box)t=fit(cur.box,1.1);else if(mode=='years'&&!wide){const l=cur.labs[0].box;t=fit(l,1.12)}else t=fit(cur.bb,.99,wide?0:.2);fly(t,ms,p=>p<.5?8*p**4:1-Math.pow(-2*p+2,4)/2)}
const subEl=$('.sub'),topics=[...new Set(TBL.flatMap(b=>b.topics))].map(t=>[t,TBL.filter(b=>b.topics.includes(t)).length]).sort((a,b)=>b[1]-a[1]).map(t=>t[0]);let subFor='';
function sub(){subEl.hidden=mode=='all';if(subFor!=mode){subFor=mode;subEl.scrollLeft=0;subEl.innerHTML=mode=='years'?['2026','2025','2024','2023','Reading now'].map(y=>`<button data-y="${y}">${y}</button>`).join(''):mode=='topics'?topics.map(t=>`<button data-t="${t}" aria-pressed="false">${t}</button>`).join(''):''}
 $$('[data-t]',subEl).forEach(b=>b.setAttribute('aria-pressed',b.dataset.t==arg));measure()}
$('#bar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.m){if(d.m!=mode||arg)arrange(d.m);else frame(700)}else if(d.z)zoomAt(cam.z*(d.z>0?1.6:1/1.6),SW/2,SH/2,380);else if(d.t)arrange('topics',d.t==arg?'':d.t);else if(d.y){toYear(d.y);onmove('years',d.y)}});
function toYear(y,ms=900){const l=cur.labs.find(l=>l.t==y);if(l)fly(fit(l.box,1.12),ms,p=>p<.5?4*p**3:1-Math.pow(-2*p+2,3)/2);$$('[data-y]',subEl).forEach(b=>b.setAttribute('aria-pressed',b.dataset.y==y))}
/* gestures */
const pt=new Map();let moved=0,vel=[0,0],last=0,pinch=null,down=null;
stage.addEventListener('dragstart',e=>e.preventDefault());
stage.addEventListener('pointerdown',e=>{if(e.button)return;cancelAnimationFrame(raf);pt.set(e.pointerId,[e.clientX,e.clientY]);if(pt.size==1){moved=0;vel=[0,0];last=performance.now();down=[e.clientX,e.clientY]}else{moved=99;pinch=null}});
addEventListener('pointermove',e=>{const p=pt.get(e.pointerId);if(!p)return;const r=stage.getBoundingClientRect();
 if(pt.size==1){const dx=e.clientX-p[0],dy=e.clientY-p[1];if(moved<7&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<7)return;if(moved<7){moved=99;stage.classList.add('drag');try{stage.setPointerCapture(e.pointerId)}catch(_){}}
  const n=performance.now(),dt=Math.max(1,n-last);last=n;vel=[vel[0]*.6+dx/dt*.4,vel[1]*.6+dy/dt*.4];Object.assign(cam,lim({x:cam.x-dx/cam.z,y:cam.y-dy/cam.z,z:cam.z}));moving();draw();p[0]=e.clientX;p[1]=e.clientY}
 else{p[0]=e.clientX;p[1]=e.clientY;const[a,b]=[...pt.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),mx=(a[0]+b[0])/2-r.left,my=(a[1]+b[1])/2-r.top;if(pinch){cam.x-=(mx-pinch.x)/cam.z;cam.y-=(my-pinch.y)/cam.z;zoomAt(cam.z*d/pinch.d,mx,my)}pinch={d,x:mx,y:my}}});
const up=e=>{if(!pt.delete(e.pointerId))return;pinch=null;if(pt.size)return;stage.classList.remove('drag');if(e.type=='pointerup'&&moved>=7&&performance.now()-last<70&&Math.hypot(...vel)>.12&&!calm.matches){let t0=performance.now();const f=n=>{const dt=Math.min(40,n-t0);t0=n;Object.assign(cam,lim({x:cam.x-vel[0]*dt/cam.z,y:cam.y-vel[1]*dt/cam.z,z:cam.z}));const k=Math.pow(.9955,dt);vel=[vel[0]*k,vel[1]*k];moving();draw();if(Math.hypot(...vel)>.015&&!document.hidden)raf=requestAnimationFrame(f)};raf=requestAnimationFrame(f)}};
addEventListener('pointerup',up);addEventListener('pointercancel',up);
stage.addEventListener('click',e=>{if(moved>=7){e.preventDefault();e.stopPropagation();moved=0;return}if(!e.target.closest('.bk')){const r=stage.getBoundingClientRect(),far=SW/(wide?1900:900);zoomAt(cam.z<far*.95?far:cam.z<far*1.7?far*2:far*.62,e.clientX-r.left,e.clientY-r.top,480)}},true);
stage.addEventListener('wheel',e=>{e.preventDefault();cancelAnimationFrame(raf);const r=stage.getBoundingClientRect();if(e.ctrlKey||e.metaKey)zoomAt(cam.z*Math.exp(-e.deltaY*.01),e.clientX-r.left,e.clientY-r.top);else{const k=e.deltaMode?30:1;Object.assign(cam,lim({x:cam.x+(e.shiftKey?e.deltaY:e.deltaX)*k/cam.z,y:cam.y+(e.shiftKey?0:e.deltaY)*k/cam.z,z:cam.z}));moving();draw()}},{passive:false});
stage.addEventListener('scroll',()=>{stage.scrollTop=stage.scrollLeft=0});
stage.addEventListener('focusin',e=>{const o=e.target._o;if(!o||!e.target.matches(':focus-visible'))return;fly({x:o.x,y:o.y,z:Math.max(cam.z,Math.min(1,120/o.pr))},450)});
stage.addEventListener('keydown',e=>{const o=document.activeElement._o,D={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(e.key=='+'||e.key=='=')return zoomAt(cam.z*1.4,SW/2,SH/2,300);if(e.key=='-')return zoomAt(cam.z/1.4,SW/2,SH/2,300);if(!o||!D)return;e.preventDefault();let best,bd=1e9;for(const q of Object.values(items)){if(!q.b||q===o)continue;const dx=q.x-o.x,dy=q.y-o.y,f=dx*D[0]+dy*D[1],s=Math.abs(dx*D[1])+Math.abs(dy*D[0]);if(f<20)continue;const d=f+s*2.2;if(d<bd){bd=d;best=q}}best&&best.el.focus({focusVisible:true})});
function measure(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return false;const c=w!=SW||h!=SH;SW=w;SH=h;return c}
new ResizeObserver(()=>{const ow=SW;if(!measure()||!cur)return;const nw=SW/SH>1;if(nw!=wide){wide=nw;arrange(mode,arg,false);frame(0)}else{if(ow&&Math.abs(ow-SW)>40){cam.z*=SW/ow}Object.assign(cam,lim(cam));draw()}}).observe(stage);


return{items,pack,bbox,
 layout:(m,a)=>{if(!SW)wide=innerWidth/innerHeight>1;return layout(m,a)},
 /* arrange from an address, without moving pictures */
 open(m='all',a=''){measure();if(!SW)return;const w=SW/SH>1,y=m=='years'?a:'',t=m=='topics'?a:'';if(!cur||mode!=m||arg!=t||w!=wide){wide=w;arrange(m,t,false);frame(0)}if(y)toYear(y,0)}};
};
