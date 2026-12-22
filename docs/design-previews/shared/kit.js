/* Shared by versions D and E: book data helpers. */
(()=>{
const N=window.NIGHTSTAND,B=N.books,by={};B.forEach(b=>{b.topics=b.topics||[];by[b.slug]=b});
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const FL=Object.assign({"a-brief-history-of-time":"#b02a2a","a-city-on-mars":"#dd5a3a","against-the-gods":"#9c8269","apple-in-china":"#ef2329","beating-the-street":"#1b49a8","billy-summers":"#7a4a22","buffett-and-munger-unscripted":"#41271c","capital-returns":"#16373c","chip-war":"#c79a2e","common-stocks-and-uncommon-profits-and-other-writings":"#2b7562","competition-demystified":"#bc2b3e","complications":"#5c3a86","damn-right":"#cf5a22","daring-to-succeed":"#c9372c","discourse-on-the-sciences-and-arts-first-discourse":"#75461b","fairy-tale":"#041a2b","focus":"#1d2f5c","foundation":"#411b10","freakonomics":"#f0701f","getting-to-yes":"#cf2e25","gilgamesh":"#0c5484","going-infinite":"#d9b62f","harry-potter-and-the-chamber-of-secrets":"#403993","harry-potter-and-the-sorcerers-stone":"#d54061","hired":"#3d7ea6","how-to-read-a-book":"#f00203","how-to-win-friends-and-influence-people-in-the-digital-age":"#c33a34","how-to-win-friends-and-influence-people":"#2a2a2a","in-the-plex":"#c9372c","in-the-shadow-of-man":"#d1554f","influence":"#0f6f79","inside-the-investments-of-warren-buffett":"#3e4a52","investing":"#135027","isaacs-storm":"#d32f24","les-schwab":"#c0262d","lessons-from-the-titans":"#332d2d","life-ascending":"#b2323c","limping-on-water":"#466a6e","lying":"#8f1d1d","mastering-the-market-cycle":"#a9d1b0","megathreats":"#d8291f","noise":"#c8202b","nomad-investment-partnership-letters-to-partners":"#3c4228","poor-richards-almanack":"#3b4a6b","principles-of-bitcoin":"#ef8e1c","principles":"#c21f26","quantum-supremacy":"#3d2a7a","range":"#92ebcd","reading-the-constitution":"#1d3f8f","relativity":"#62413a","sam-walton":"#1c4fa3","sapiens":"#c2401f","speed-reading":"#213051","talent":"#1e7fa8","the-autobiography-of-benjamin-franklin":"#7c6455","the-big-short":"#3f9a3c","the-blind-side":"#a5161d","the-coming-wave":"#1c6fb0","the-constitution-of-the-united-states":"#061c50","the-devil-in-the-white-city":"#7d6a45","the-extended-phenotype":"#128ecc","the-farmer-from-merna":"#010156","the-federalist-papers":"#6f86a8","the-great-stagnation":"#c92428","the-half-life-of-facts":"#8fa39a","the-hobbit-or-there-and-back-again":"#561f1c","the-martian":"#d64911","the-most-important-thing":"#1c5a35","the-nurture-assumption":"#82958a","the-science-of-hitting":"#2d4576","the-selfish-gene":"#a8324a","the-sixth-extinction":"#fbe202","the-snowball":"#a8803a","the-sparrow":"#503e89","the-tale-of-the-dueling-neurosurgeons":"#cfc98f","the-warren-buffett-ceo":"#0136fe","thinking-fast-and-slow":"#e8b93c","thinking-physics":"#5a72c9","where-are-the-customers-yachts-or-a-good-hard-look-at-wall-street":"#967b6a","zero-to-one":"#6192bb"},{'memos-from-howard-marks':'#ffb8c9','sohra-peak-capital-partners-investor-letters':'#231c12','hayden-capital-investor-letters':'#9fb8ff','the-psychology-of-human-misjudgment':'#c3182b'});
const DRAWN={'memos-from-howard-marks':['#1d5b46','#fff','#ffb8c9','17.4cqw','repeating-linear-gradient(#ffb8c9 0 3cqw,transparent 3cqw 7cqw)'],
'sohra-peak-capital-partners-investor-letters':['#f25c3b','#231c12','#231c12','14cqw','linear-gradient(to top right,#231c12 49.6%,transparent 50%) 0 0/50% 100%,linear-gradient(to top left,#231c12 49.6%,transparent 50%) 100% 0/50% 100%;background-repeat:no-repeat'],
'hayden-capital-investor-letters':['#1f3fae','#fff','#ffca2c','18cqw','linear-gradient(#ffca2c,#ffca2c) 0 100%/18% 34%,linear-gradient(#ffca2c,#ffca2c) 27% 100%/18% 52%,linear-gradient(#ffca2c,#ffca2c) 55% 100%/18% 74%,linear-gradient(#ffca2c,#ffca2c) 82% 100%/18% 100%;background-repeat:no-repeat'],
'the-psychology-of-human-misjudgment':['#f3a6bd','#231c12','#c3182b','14.2cqw','radial-gradient(circle at 50% 50%,#c3182b 0 9cqw,transparent 9.3cqw 11cqw,#231c12 11.3cqw 13cqw,transparent 13.3cqw)']};
const asp=b=>b.cover?b.cover.w/b.cover.h:.68;
const face=(b,lazy)=>{if(b.cover)return `<img src="../shared/${b.cover.src}" alt="" ${lazy?'loading="lazy" ':''}decoding="async" draggable="false">`;
 const d=DRAWN[b.slug]||['#1f3fae','#fff','#ffca2c','15cqw','none'];
 return `<span class="dc dc-${b.slug}" style="--db:${d[0]};--di:${d[1]};--ds:${d[3]}"><style>.dc-${b.slug}::before{background:${d[4]}}</style><b>${esc(b.title)}</b><i>${esc(b.authors[0])}</i></span>`};
/* a cover at its true proportions; give it a width in CSS */
const cover=(b,lazy=1,cls='')=>`<span class="cv ${cls}" style="--r:${asp(b).toFixed(4)}">${face(b,lazy)}</span>`;
const auth=b=>b.authors.length>2?b.authors.slice(0,-1).join(', ')+' and '+b.authors.at(-1):b.authors.join(' and ');
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);h^=h>>>15;return (h>>>0)/4294967296};
const label=b=>`${b.title} by ${auth(b)}${b.rating?`, ${b.rating} out of 10`:''}${b.shelf=='reading'?', reading now':''}`;
const date=(s,y)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{day:'numeric',month:'long',...(y?{year:'numeric'}:{}),timeZone:'UTC'});
const when=b=>b.finished_on?'Finished '+date(b.finished_on,1):b.finished_year?'Finished in '+b.finished_year:'';
const light=h=>{const n=parseInt(h.slice(1),16);return .299*(n>>16)+.587*(n>>8&255)+.114*(n&255)>150};
const scene=b=>{const s=SCENES.all[b.slug];if(s)return s;const c=FL[b.slug]||'#1f3fae';return SCENES.plain(c,light(c)?'#1a1510':'#ffffff')};
const done=B.filter(b=>b.shelf=='finished'),reading=B.filter(b=>b.shelf=='reading'),next=B.filter(b=>b.shelf=='next').sort((a,b)=>a.rank-b.rank);
const years=[...new Set(done.map(b=>b.finished_year))].filter(Boolean).sort((a,b)=>b-a);
/* books.js is already newest first */
const rated=done.filter(b=>b.rating),recent=rated.filter(b=>b.finished_on).slice(0,5),tens=rated.filter(b=>b.rating==10);
const favs=y=>rated.filter(b=>b.finished_year==y).sort((a,b)=>b.rating-a.rating);
document.head.append(Object.assign(document.createElement('style'),{textContent:`
.cv{display:block;position:relative;overflow:hidden;aspect-ratio:var(--r)}.cv img{width:100%;height:100%;display:block;object-fit:cover}
.dc{position:absolute;inset:0;container-type:inline-size;display:block;color:var(--di);background:var(--db);text-align:left}
.dc b,.dc i{position:absolute;left:9cqw;right:8cqw;font-style:normal;display:block}
.dc b{top:10cqw;font:700 var(--ds,17cqw)/.92 "Familjen Grotesk",sans-serif;letter-spacing:-.045em}
.dc i{bottom:9cqw;font:500 8.6cqw/1.1 "Familjen Grotesk",sans-serif}
.dc::before{content:"";position:absolute;left:9cqw;right:9cqw;bottom:23cqw;height:28cqw}`}));
/* A small seeded dice, so a random page is the same page until asked to shuffle again. */
const dice=seed=>{let i=0;return()=>hash('s'+seed+'.'+i++)};
/* Page changes: the cover you clicked travels to its place on the next page, where the browser can do it. */
const go=(fn,from,to)=>{if(!document.startViewTransition||calm.matches||document.hidden)return fn();
 const a=from&&from();if(a)a.style.viewTransitionName='cover';
 const t=document.startViewTransition(()=>{if(a)a.style.viewTransitionName='';fn();const b=a&&to&&to();
  if(b){b.style.viewTransitionName='cover';setTimeout(()=>{b.style.viewTransitionName=''},1200)}});
 t.ready.catch(()=>{});t.finished.catch(()=>{})};
window.K={N,B,by,$,$$,esc,calm,FL,DRAWN,asp,face,cover,auth,hash,label,date,when,light,scene,done,reading,next,years,rated,recent,tens,favs,dice,go};
})();
