{
const $=s=>document.querySelector(s),root=document.documentElement,still=matchMedia('(prefers-reduced-motion:reduce)');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* The order on the band: what does something first, then the looks as one run of colour, light to dark. */
const hue=h=>{const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),M=Math.max(r,g,b),d=M-Math.min(r,g,b);return d<.035?-1:((M===r?(g-b)/d:M===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360};
const day=()=>root.dataset.theme==='light'||root.dataset.theme!=='dark'&&!matchMedia('(prefers-color-scheme:dark)').matches;
// A look that has two sides is shown in the one that fits your Mac.
for(const m of MARKET)if(m.sides)Object.defineProperty(m,'wears',{get:()=>m.sides[day()?'light':'dark']||Object.values(m.sides)[0]});
const tone=m=>m.sides.light||m.sides.dark;
const KINDS=[['plugin','Plugins'],['layout','Layouts'],['workspace','Workspaces'],['pet','Pets'],['moving','Themes that move'],['look','Looks']],rank=k=>KINDS.findIndex(([x])=>x===k);
const ALL=[...MARKET].sort((a,b)=>rank(a.kind)-rank(b.kind)||(a.sides?(tone(a).for<tone(b).for?1:tone(a).for>tone(b).for?-1:hue(tone(a).side)-hue(tone(b).side)):0));
const N=ALL.length;
const kindOf=m=>m.kind==='moving'?'Theme that moves':m.kind==='look'?'Look, '+(m.sides.light&&m.sides.dark?'light and dark':'only '+(m.sides.light?'light':'dark')):m.kind[0].toUpperCase()+m.kind.slice(1);

/* Three made-up pull requests, in the shape that a plugin reads. */
const file=(path,lines)=>{const on=lines.filter(l=>l[0]==='add'),off=lines.filter(l=>l[0]==='del');return{path,lines,added:on.map(l=>l[2]),addedAt:on.map(l=>l[1]),removed:off.map(l=>l[2])}};
const QUEUE=[
{title:'End every sign-in after a day',author:'robin',risk:'high',m:'8 min',body:'',s:'Every token now ends after a day, and so do the ones people already have.',q:'Are people signed out in the middle of a payment?',a:'A token can end between the basket and the bank. Nothing here renews it first.',talk:['kim','Can we tell people before it happens?'],files:[
 file('src/session/token.ts',[['',14,'export function isLive(token: Token) {'],['del',15,'  return !token.revoked;'],['add',15,'  // TODO: ask what happens to a payment'],['add',16,"  console.log('checking', token.id);"],['add',17,'  return Date.now() - token.madeAt < DAY;'],['',18,'}'],['',19,''],['add',20,"export const GOODBYE = 'You were signed out because a day has passed since you last signed in to acme. Your basket is still here, so sign in again to go on with your order.';"]]),
 file('migrations/014_token_age.sql',[['add',1,'alter table tokens add column made_at bigint;'],['add',2,'create index tokens_made_at on tokens (made_at);']]),
 file('package.json',[['del',22,'    "acme-session": "2.4.1",'],['add',22,'    "acme-session": "3.0.0",'],['add',23,'    "globex-clock": "latest",']]),
 file('.github/workflows/check.yml',[['del',9,'      - run: bun test'],['add',9,'      - run: bun run check --all']])]},
{title:'A faster order list',author:'ana',risk:'medium',m:'5 min',body:'',s:'The list asks for fifty orders at a time, and keeps them for a minute.',q:'Can someone see an order that was just cancelled?',a:'For up to a minute, yes. The old list was always fresh.',talk:['sam','A minute is fine for the shop in Globex.'],files:[
 file('src/orders/list.ts',[['',8,'const PAGE = 50;'],['add',9,'const KEEP = 60_000;'],['',22,'export async function orders(page: number) {'],['del',23,'  return db.orders.all();'],['add',23,'  const fresh = Date.now() - KEEP;'],['add',24,'  return cached(page, fresh) ?? db.orders.page(page, PAGE);'],['',25,'}']]),
 file('src/orders/list.test.ts',[['add',41,"test('asks for fifty at a time', async () => {"],['add',42,'  expect(await orders(1)).toHaveLength(50);'],['add',43,'});']])]},
{title:'Rename the cart helpers',author:'lee',risk:'low',m:'1 min',body:'',s:'Only names change. Every use of them moved along.',q:'Nothing here needs an answer.',a:'All 14 places use the new names.',talk:['robin','Much clearer.'],files:[
 file('src/cart/helpers.ts',[['',3,'export const VAT = 0.08;'],['del',4,'export function calc(cart: Cart) {'],['add',4,'export function totalOf(cart: Cart) {'],['',5,'  return cart.items.reduce(add, 0);'],['',6,'}']])]}];

/* Each plugin really runs, on what is in the window. */
const made=new Map(),ran=new Map();
function run(m,pr){const key=m.id+QUEUE.indexOf(pr);if(ran.has(key))return ran.get(key);let out={};try{if(!made.has(m)){const f=(0,eval)('('+m.code.trim().replace(/;$/,'')+')');made.set(m,typeof f==='function'?f:pr=>f.run(pr))}const r=made.get(m)(pr);out=Array.isArray(r)?{panel:r}:r||{}}catch(e){out={panel:[{text:'This one could not run here.'}]}}ran.set(key,out);return out}
const blocks=a=>a.map(b=>b.big!==undefined?`<p class="big">${esc(b.big)}<span>${esc(b.label||'')}</span></p>`:b.text?`<p>${esc(b.text)}</p>`:b.list?`<ul>${b.list.map(x=>`<li>${esc(x.text??x)}</li>`).join('')}</ul>`:b.bars?b.bars.map(([n,v])=>`<div class="r"><span>${esc(n)}</span><i style="width:${v/Math.max(...b.bars.map(x=>x[1]))*100}%"></i>${v}</div>`).join(''):'').join('');

let at=-1,pr=QUEUE[0],style=0,drawn='';const kept=new Set();
const now=()=>ALL[at],worn=k=>now()&&k(now())?now():[...kept].reverse().find(k);
const win=$('#win'),pet=$('#pet'),STYLES=['classic','ink','pixels'];

function drawWin(){
 const on=[...new Set([...kept,now()])].filter(m=>m?.kind==='plugin'),place=worn(m=>m.kind==='layout'||m.kind==='workspace'),way=place?.kind==='layout'?'below':place?'read':'';
 const t=now(),outs=on.map(m=>[m,run(m,pr)]),c=m=>m===t?'put now':'put',o=t?.kind==='plugin'?run(t,pr):null;
 const see=!o?'brief':o.code?.length?'code':o.comments?.length?'talk':o.panel?.length||o.brief?.length||o.log?.length?'brief':'list';
 const sig=[on.map(m=>m.id),at>=0&&t.kind==='plugin'?t.id:'',QUEUE.indexOf(pr),way,see].join();if(sig===drawn)return;drawn=sig;
 const was=way!==(win.dataset.way||'')&&!still.matches&&win.animate?[...win.children].map(e=>[e.classList[0],e.getBoundingClientRect()]):[];
 const back=document.activeElement?.closest?.('#win .list button')?.dataset.i;
 win.dataset.way=way;win.dataset.see=see;win.classList.toggle('whole',!!place&&place===t);
 const box=(m,h,x)=>`<div class="${c(m)} box"><h4>${esc(h)}</h4>${x}</div>`;
 win.innerHTML=`<div class="bar"><i></i><i></i><i></i><b>To review ${QUEUE.length}</b></div>
 <div class="list">${QUEUE.map((p,i)=>{const tags=on.flatMap(m=>(run(m,p).list||[]).map(x=>`<span class="${c(m)}">${esc(x)}</span>`)).join('');return`<button data-i="${i}"${p===pr?' aria-current="true"':''}><span class="grain ${p.risk}"><i></i><i></i><i></i></span>${p.title}<small>${p.author}, ${p.m}</small>${tags?`<span class="tags">${tags}</span>`:''}</button>`}).join('')}</div>
 <div class="brief" tabindex="0" role="group" aria-label="Brief"><h3>${pr.title}</h3><p class="fx"><b class="${pr.risk}">${pr.risk[0].toUpperCase()+pr.risk.slice(1)} risk.</b> ${pr.files.length} file${pr.files.length>1?'s':''}</p><p>${pr.s}</p>${outs.flatMap(([m,x])=>(x.brief||[]).map(b=>`<p class="${c(m)} box">${esc(b.text??b)}</p>`)).join('')}${outs.map(([m,x])=>(x.panel?.length?box(m,m.name,blocks(x.panel)):'')+(x.log?.length?box(m,'Under the check log',blocks(x.log)):'')).join('')}<p class="q">${pr.q}</p><p class="a">${pr.a}</p></div>
 <div class="code" tabindex="0" role="group" aria-label="Code">${pr.files.map(f=>`<h4>${f.path}</h4>`+f.lines.map(([k,n,s])=>`<div class="l ${k}"><u>${n}</u><span>${paintCode(s)||' '}</span>${k==='add'?outs.flatMap(([m,x])=>(x.code||[]).filter(y=>y.path===f.path&&y.line===n).map(y=>`<span class="${c(m)}">${esc(y.text)}</span>`)).join(''):''}</div>`).join('')).join('')}</div>
 <div class="talk"><h4>Comments</h4><p><b>${pr.talk[0]}</b> ${pr.talk[1]}</p>${outs.flatMap(([m,x])=>(x.comments||[]).map(b=>`<p class="${c(m)} box">${esc(b.text??b)}</p>`)).join('')}</div>`;
 if(back)win.querySelector(`.list [data-i="${back}"]`)?.focus({preventScroll:true});
 for(const p of win.children){const e=p.querySelector('.now');if(e){const d=e.getBoundingClientRect().bottom-p.getBoundingClientRect().bottom;if(d>-8)p.scrollTop=Math.min(d+16,e.getBoundingClientRect().top-p.getBoundingClientRect().top-8)}}
 for(const[k,a]of was){const e=win.querySelector(':scope>.'+k),b=e?.getBoundingClientRect();if(b?.width&&a.width&&k!=='bar')e.animate([{transformOrigin:'0 0',transform:`translate(${a.x-b.x}px,${a.y-b.y}px) scale(${a.width/b.width},${a.height/b.height})`},{transformOrigin:'0 0',transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.8,.2,1)'})}}

/* Dressing the page. Light and dark never change places more than twice a second, so a quick run along the band does not flash. */
let wearing=null,flipped=0,later;
function wear(){clearTimeout(later);const m=worn(m=>m.sides),l=m?.wears||null;if(l===wearing)return;const side=x=>x?.for||(root.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
 if(side(l)!==side(wearing)){const w=500-(performance.now()-flipped);if(w>0){later=setTimeout(wear,w);return}flipped=performance.now()}
 wearing=l;dress(root,l);if(!l)root.style.colorScheme='';root.style.setProperty('--room',(l?.room??100)/100)}

function drawPet(){const m=worn(m=>m.kind==='pet');pet.hidden=!m;if(!m)return;pet.classList.toggle('now',m===now());const u=`${m.id}-${STYLES[style]}.webp`,i=pet.firstChild;if(i.getAttribute('src')!==u)i.src=u;pet.setAttribute('aria-label',`${m.name}, drawn as ${STYLES[style]}. Press for another`)}
pet.onclick=()=>{style=(style+1)%3;drawPet();if(!still.matches)pet.animate([{transform:'none'},{transform:'translateY(-26px) scale(.98,1.03)'},{transform:'none'}],{duration:380,easing:'ease-out'})};

const md=t=>{let ul=false,h='';for(const raw of t.split('\n')){const s=esc(raw.trim()).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>');const li=/^- /.test(s);if(li!==ul){h+=li?'<ul>':'</ul>';ul=li}if(!s)continue;h+=li?`<li>${s.slice(2)}</li>`:/^#+ /.test(s)?`<h3>${s.replace(/^#+ /,'')}</h3>`:`<p>${s}</p>`}return h+(ul?'</ul>':'')};

function drawWords(){const m=now();
 $('#name').textContent=m?m.name:`${N} things for your Sift`;$('#line').textContent=m?m.kind==='pet'?m.about.replace(/\s+/g,' '):m.line:'People made them, and they are all free. Run along the band to try each one on.';
 $('#keep').hidden=!m;$('#copy').hidden=!m?.code;$('#keep span').textContent=kept.has(m)?'Put it back':'Keep it';
 if(m?.code)$('#copy').dataset.copy=m.code
 $('#what').textContent=m?m.name:'What is in it';$('#about').innerHTML=m?md(m.about):'<p>Plugins say more about a pull request. Looks change the colours, and a theme that moves brings a picture, letters and signs too. Layouts move the parts, and a workspace sets up both for one kind of day. A pet is just good company.</p><p>A maintainer lets each one in, and you can read the code of every plugin here.</p>';
 const w=m&&WAYS[m.id];$('#step').hidden=!w;if(w)$('#step').href=`../looks/${w}.html`;$('#inside').hidden=!m?.code;if(m?.code){const p=$('#inside pre');p.textContent=m.code;p.className=m.kind==='plugin'?'':'wrap'}
 for(const b of document.querySelectorAll('.kinds button'))b.toggleAttribute('aria-current',b.dataset.k===m?.kind)||0;
 for(const b of document.querySelectorAll('.kinds [aria-current]'))b.setAttribute('aria-current','true')}
// What the menu beside it takes with you: the thing you are at, with its code to read before you add it.
window.siftHere=()=>ALL[at]?'#'+ALL[at].id:'';window.siftText=()=>{const m=ALL[at];return m?`# ${m.name}\n\n${kindOf(m)} from the marketplace of Sift. ${m.line}${m.about?'\n\n'+m.about:''}${m.code?`\n\n## Its code\n\n\`\`\`\n${m.code}\n\`\`\``:''}\n\n## Add it\n\nIn Sift, open Settings and go to Marketplace. It is there, with Add beside it. It stays off until you turn it on.`:undefined};
function drawBag(){$('#bag').innerHTML=[...kept].map(m=>`<li><span>${esc(m.name)}<small>${kindOf(m)}</small></span>${m.code?`<button data-copy="${esc(m.code)}" aria-label="Copy the code of ${esc(m.name)}"><span data-say>Copy code</span></button>`:''}<button data-back="${m.id}" aria-label="Put ${esc(m.name)} back">Put back</button></li>`).join('');if(kept.size)$('#bag').insertAdjacentHTML('beforeend','<li><span>Total</span><b>Nothing. It is all free</b></li>');$('#none').hidden=kept.size>0;$('#how').hidden=!kept.size}
$('#bag').onclick=e=>{const b=e.target.closest('[data-back]');if(b){keep(ALL.find(m=>m.id===b.dataset.back));($('#bag button')||band).focus({preventScroll:true})}};

/* The band itself: all of the market, always in sight. It is wide where you are and narrow elsewhere, and what is under the pointer stays under it. */
const band=$('#band');
const glyph={'left-behind':'M4 6h9M4 12h6M4 18h9M17 6h3M17 18h3','no-tests-in-the-list':'M4 7h16v10H4zM8 12h8','largest-file':'M4 20V4h9v16zM17 20v-5h3v5z','package-changes':'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8','clock-watch':'M12 3a9 9 0 1 0 .01 0M12 7v5l3 3','where-the-lines-are':'M4 6h16M4 12h10M4 18h5','missing-tests':'M5 4h9l5 5v11H5zM9 14h6','worth-asking':'M4 5h16v11h-9l-5 4v-4H4zM9 10.5h6','what-the-checks-run-on':'M4 12l4 4 6-8M4 21h16','brief-below':'M3 4h18v16H3zM8 4v16M8 13h13','long-read':'M4 4h16M4 8h16M4 12h16M4 16h16M4 20h9'};
const pic=s=>`<img alt="" draggable="false" src="data:image/svg+xml,${encodeURIComponent(s)}">`;
const parts=[['win',4],['side',2],['low',.35],['med',.35],['high',.35],['raise',1],['ink',2]];
band.innerHTML=ALL.map(m=>`<div class="s ${m.sides?'look':m.kind}"${m.wears?` style="--own:${m.wears.ink}${m.kind==='moving'?`;background:url(../looks/${VIEW[WAYS[m.id]]}) center/cover`:''}"`:''}>${m.wears&&m.kind!=='moving'?parts.map(([n,f])=>`<i style="background:${m.wears[n]};flex:${f}"></i>`).join(''):''}<span class="art">${m.svg?pic(m.svg):m.kind==='pet'?`<img alt="" draggable="false" src="${m.id}-classic.webp" style="object-fit:contain">`:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${`<path d="${glyph[m.id]||'M5 5h14v14H5z'}"/>`}</svg>`}</span></div>`).join('');
const S=[...band.children];band.setAttribute('aria-valuemax',N);
let W=0,f=.5,goal=.5,deep=0,want=0,raf=0,found=null;const high=S.map(()=>.6);
function lay(){raf=0;const e=still.matches?1:.28;f+=(goal-f)*e;deep+=(want-deep)*e;
 const c=W/N,d=deep*Math.max(0,(W<700?64:118)/c-1),X=f*W,H=band.clientHeight,put=x=>{const s=x<X?-1:1,D=s<0?X:W-X;if(D<.5)return x;const t=Math.min(1,Math.abs(x-X)/D);return X+s*D*((d+1)*t/(d*t+1))};
 let left=put(0),busy=Math.abs(goal-f)*W>.3||Math.abs(want-deep)>.004;const mid=X/c-.5;
 for(let i=0;i<N;i++){const right=put((i+1)*c),w=right-left,m=ALL[i],n=i-mid,reach=Math.max(1.6,N/30);
  let h=found?(found.has(i)?.74:.16):.56;h+=(1-h)*deep*Math.exp(-n*n/(reach*reach))*(found&&!found.has(i)?.2:1);if(kept.has(m))h=Math.max(h,.82);
  high[i]+=(h-high[i])*(still.matches?1:.34);if(Math.abs(h-high[i])>.004)busy=true;
  const s=S[i].style;s.transform=`translate(${left.toFixed(1)}px,${((1-high[i])*H).toFixed(1)}px)`;s.width=(w+.6).toFixed(1)+'px';
  const k=w<19?1:w>58?2:0;if(S[i].k!==k){S[i].k=k;S[i].classList.toggle('slim',k===1);S[i].classList.toggle('wide',k===2)}left=right}
 if(busy)raf=requestAnimationFrame(lay)}
const move=()=>{raf||=requestAnimationFrame(lay)};
let settle;
function tune(i,x){i=Math.max(0,Math.min(N-1,i));goal=x??(i+.5)/N;want=1;move();if(i===at)return;at=i;drawAll();
 clearTimeout(settle);settle=setTimeout(()=>{try{history.replaceState(null,'','#'+now().id);parent.siftHash?.('market-'+now().id)}catch{}$('#told').textContent=document.activeElement===band?'':`${now().name}. ${now().line}`},400)}
function drawAll(){const m=now();wear();drawWin();drawPet();drawWords();band.setAttribute('aria-valuenow',at+1);band.setAttribute('aria-valuetext',m?`${m.name}. ${kindOf(m)}. ${m.line}${kept.has(m)?' Kept.':''}`:'Nothing yet')}
/* One look or moving theme, one place for the parts, one pet, and as many plugins as you like. */
const slot=m=>m.sides?'look':m.kind==='workspace'?'layout':m.kind;
function keep(m){if(!m)return;if(kept.has(m))kept.delete(m);else{if(m.kind!=='plugin')for(const k of kept)if(slot(k)===slot(m))kept.delete(k);kept.add(m)}S.forEach((s,i)=>s.classList.toggle('kept',kept.has(ALL[i])));drawAll();drawBag();move()}
const step=d=>{if(found?.size){const o=[...found],n=d>0?o.find(i=>i>at)??o[0]:o.findLast(i=>i<at)??o.at(-1);tune(n)}else tune(at<0?(d>0?0:N-1):(at+d+N)%N)};

const spot=e=>{const r=band.getBoundingClientRect(),x=Math.max(0,Math.min(.9999,(e.clientX-r.left)/r.width));return[Math.floor(x*N),x]};
let down=null,px=0,py=0;
band.addEventListener('pointermove',e=>{const dx=Math.abs(e.clientX-px),dy=Math.abs(e.clientY-py);px=e.clientX;py=e.clientY;if(down){if(Math.abs(e.clientX-down.x)>6)down.moved=true}else if(e.pointerType!=='mouse'||dy>dx)return;tune(...spot(e))});
band.addEventListener('pointerenter',e=>{px=e.clientX;py=e.clientY});
band.addEventListener('pointerdown',e=>{if(e.button)return;down={x:e.clientX};band.setPointerCapture(e.pointerId);if(e.pointerType==='mouse')tune(...spot(e))});
band.addEventListener('pointerup',e=>{if(!down)return;const d=down;down=null;tune(...spot(e));if(!d.moved&&e.pointerType==='mouse')keep(now())});
band.addEventListener('pointercancel',()=>down=null);
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;if(document.querySelector('dialog[open]'))return;const typing=e.target.matches('input,textarea'),on=e.target===band;if(typing){if(e.key==='Enter'&&e.target.id==='find'){e.preventDefault();step(e.shiftKey?-1:1)}return}
 if(e.target.closest('.brief,.code,pre'))return;const near=scrollY<innerHeight*.6;
 if(e.key==='ArrowRight'&&(on||near)){e.preventDefault();step(1)}else if(e.key==='ArrowLeft'&&(on||near)){e.preventDefault();step(-1)}
 else if(on&&e.key==='ArrowUp'){e.preventDefault();step(1)}else if(on&&e.key==='ArrowDown'){e.preventDefault();step(-1)}
 else if(on&&/^(Home|End)$/.test(e.key)){e.preventDefault();tune(e.key==='Home'?0:N-1)}else if(on&&/^Page/.test(e.key)){e.preventDefault();tune(at+(e.key==='PageUp'?10:-10))}
 else if((on&&/^(Enter| )$/.test(e.key))||(near&&e.key.toLowerCase()==='k')){e.preventDefault();if(!e.repeat)keep(now())}});
$('#keep').onclick=()=>keep(now());$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#any').onclick=()=>{let i;do i=Math.floor(Math.random()*N);while(i===at);tune(i)};
$('.kinds').innerHTML=KINDS.map(([k,l])=>[k,l,ALL.filter(m=>m.kind===k).length]).filter(x=>x[2]).map(([k,l,n])=>`<button data-k="${k}">${n===1?l.slice(0,-1):l} ${n}</button>`).join('');
$('.kinds').onclick=e=>{const k=e.target.closest('button')?.dataset.k;if(!k)return;const o=ALL.map((m,i)=>i).filter(i=>ALL[i].kind===k);tune(o.find(i=>i>at)??o[0])};
$('#find').oninput=e=>{const q=e.target.value.trim().toLowerCase();if(!q)found=null;else{const all=ALL.map((m,i)=>i),by=t=>all.filter(i=>q.split(/\s+/).every(w=>t(ALL[i]).toLowerCase().includes(w)));const name=by(m=>m.name);found=new Set(name.length?name:by(m=>`${m.name} ${m.kind} ${m.line} ${m.about}`))}
 $('#hits').textContent=!found?'':found.size?`${found.size} found`:'None';if(found?.size&&!found.has(at))tune([...found][0]);move()};
win.onclick=e=>{const b=e.target.closest('.list button');if(b){pr=QUEUE[+b.dataset.i];drawWin()}};
new ResizeObserver(()=>{W=band.clientWidth;move()}).observe(band);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>wear());
W=band.clientWidth;const first=ALL.findIndex(m=>'#'+m.id===location.hash);drawAll();drawBag();if(first>=0)tune(first);lay();
addEventListener('hashchange',()=>{const i=ALL.findIndex(m=>'#'+m.id===location.hash);if(i>=0)tune(i)});
}
