{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],root=document.documentElement,still=root.classList.contains('still'),clip=v=>Math.max(0,Math.min(1,v)),ease=x=>x*x*(3-2*x);
// 214 changed lines. A kind lights up, waits, and is cut in one go. What is left counts down, what is set aside counts up.
const cv=$('#wall'),g=cv.getContext('2d'),act=$('.act');
const KINDS=[["import { wait } from './time';","import type { Order } from './order';","export { submit } from './submit';","import { ana, robin } from '../test/people';","} from '../session/token';"],['const total = totalOf(cart);','  return cart.items.reduce(add, 0);','const list = await orders(page);','  const first = firstOf(list);','return ageOf(token);'],['      tidy(list, { sort: true }),','      expect(reply.ok).toBe(true);','      await sift.wait(100);','    });',"      const order = make('order');"]];
const COUNT=[62,88,61],WAIT=1700,LOOK=520,FALL=430,STEP=1350,END=WAIT+STEP*3-300;let L=[],t0=0,run=0;const left=$('#left'),put=$$('#aside div');
const ROWS=[];COUNT.forEach((n,k)=>{for(let i=0;i<n;i++)ROWS.push({k,s:KINDS[k][(i*7+k)%KINDS[k].length],o:(i*137+k*61)%997})});ROWS.sort((a,b)=>a.o-b.o);
const out=x=>x>=1?1:1-2**(-10*x);
function size(){const r=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);cv.width=r.width*d;cv.height=r.height*d;g.setTransform(d,0,0,d,0,0);const cols=r.width>560?2:1,rows=Math.ceil(ROWS.length/cols),h=Math.max(r.height/rows,cols===1?r.height/90:0);L=ROWS.map((x,i)=>({...x,x:(i/rows|0)*r.width/cols+6,y:(i%rows)*h+h,h,d:((i*53)%100)/100}));}
function frame(now){const T=still?9e9:now-t0,cs=getComputedStyle(document.body),W=cv.clientWidth,H=cv.clientHeight;g.clearRect(0,0,W,H);g.font=`${Math.min(13,Math.max(8,L[0].h*.95))}px ${cs.getPropertyValue('--mono')}`;g.fillStyle=cs.color;
const at=k=>T-WAIT-k*STEP,now_=[0,1,2].find(k=>at(k)>=0&&at(k)<LOOK+FALL);let gone=0;
COUNT.forEach((n,k)=>{const c=Math.round(n*out(clip((at(k)-LOOK)/FALL)));gone+=c;put[k].firstChild.textContent=c;put[k].classList.toggle('on',at(k)>=0)});left.textContent=214-gone;
for(const l of L){const t=at(l.k),a=clip((t-LOOK-l.d*110)/(FALL-110));if(a>=1)continue;const e=a*a*a,lit=l.k===now_?Math.min(1,t/160):0;g.globalAlpha=(now_===undefined||lit?.42+l.d*.2:.2)*(1-lit)+lit*(1-e);g.fillText(l.s,l.x,l.y+e*H*.9)}
g.globalAlpha=1;if(T>=END-500)act.classList.add('sifted');if(T<END)run=requestAnimationFrame(frame);else run=0}
const sift=()=>{cancelAnimationFrame(run);act.classList.remove('sifted');t0=performance.now();run=requestAnimationFrame(frame)};
size();sift();addEventListener('resize',()=>{size();if(!run){t0=-1e9;frame(performance.now())}});$('#again').onclick=sift;

Win($('#sw'));
// Each pinned screen moves with the scroll: how far through it you are, from 0 to 1.
const far=e=>{const r=e.getBoundingClientRect();return clip(-r.top/Math.max(1,r.height-innerHeight))},sort=$('.sort'),dark=$('.dark'),rows=$$('.qs li'),code=$$('.lit code'),asks=$$('.asks>div'),bars=$$('.bars i');
const light=n=>{code.forEach(c=>c.classList.toggle('on',n>0&&n<4&&+c.dataset.r===n));$('.lit').classList.toggle('all',n===4);asks.forEach((a,i)=>a.classList.toggle('on',i===n-1));bars.forEach((b,i)=>b.classList.toggle('on',i<n))};
let lit=-1;
function go(){if(still)return;
if(far(act)>.3&&!act.classList.contains('sifted')&&performance.now()-t0<END-700)t0=performance.now()-END+700;
const f=far(sort);rows.forEach(e=>e.style.setProperty('--x',ease(clip((f-.06-e.style.getPropertyValue('--j')*.055)/.3))));
const p=far(dark),n=p<.1?0:p<.34?1:p<.58?2:p<.82?3:4;if(n!==lit)light(lit=n)}
if(still){for(const e of rows)e.style.setProperty('--x',1);code.forEach(c=>c.classList.toggle('on',!!c.dataset.r))}go();addEventListener('scroll',go,{passive:true});addEventListener('resize',go);

// Post, five seconds to undo, and there it stands on the other side.
const post=$('#post'),told=$('#told'),got=$('#got'),box=$('#say');let from=0;
const rest=t=>{from=0;post.textContent='Post';box.readOnly=false;told.textContent=t};
const down=()=>{if(!from)return;const s=(performance.now()-from)/1000;if(s<5){const t=`Goes out in ${Math.ceil(5-s)} s`;if(told.textContent!==t)told.textContent=t;setTimeout(down,120);return}
const c=document.createElement('div'),w=document.createElement('b'),p=document.createElement('p');c.className='c';w.textContent='you, just now';p.textContent=box.value;c.append(w,p);got.replaceChildren(c);rest('It is there.')};
post.onclick=()=>{if(from)return rest('Taken back. Nothing went out.');if(!box.value.trim())return rest('Write something first.');from=performance.now();post.textContent='Undo';box.readOnly=true;down()};

// Cutting a branch: a cut between two commits starts a new pull request.
const saw=$('.saw'),names=$$('li b',saw).map(b=>b.textContent);
const pieces=()=>{const at=[0,...$$('[aria-pressed=true]',saw).map(b=>+b.dataset.c)];$('.prs').innerHTML=at.map((s,i)=>{const n=(at[i+1]??names.length)-s;return`<div><b>${names[s]}</b><small>Pull request ${i+1}, ${n} ${n===1?'commit':'commits'}, ${i?`stands on ${i}`:'goes into main'}</small></div>`}).join('')+(at.length<2?'<p>One big pull request. Cut it somewhere.</p>':'')};
saw.onclick=e=>{const b=e.target.closest('button');if(!b)return;const p=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',p);b.firstChild.textContent=p?'Cut. Press to join':'Cut here';pieces()};for(const b of $$('[aria-pressed=true]',saw))b.firstChild.textContent='Cut. Press to join';pieces();

// A comment on a line of the stack goes to the pull request that wrote it.
const wh=$('.whole'),said=[0,0,0];$('.long',wh).onclick=e=>{const b=e.target.closest('button');if(!b)return;const p=+b.dataset.p;said[p]++;for(const q of $$('[data-p]',wh))q.classList.toggle('on',q===b||q.tagName==='LI'&&+q.dataset.p===p);$$('.side em').forEach((m,i)=>m.textContent=said[i]?`${said[i]} ${said[i]===1?'comment':'comments'}`:'');$('.to').textContent=`Your comment goes to pull request ${p+1}, ${$$('.side b')[p].textContent}.`};

// Each trouble with the plugin that ends it.
const tb=$$('.tb button'),les=$$('.les');tb.forEach((b,i)=>b.onclick=()=>{tb.forEach((x,k)=>x.setAttribute('aria-pressed',k===i));les.forEach((x,k)=>x.classList.toggle('on',k===i))});

// One screen in many looks. The one under the pointer gets room, and each picture stays where it is.
const st=$('.strips'),A=$$('a',st);let on=0;
function lay(){const n=A.length,W=100,small=innerWidth<900,wide=small?46:34,rest=(W-wide)/(n-1);let x=0;A.forEach((a,i)=>{const w=i===on?wide:rest;a.style.setProperty('--a',x+'%');a.style.setProperty('--b',x+w+'%');a.classList.toggle('on',i===on);x+=w})}
const near=e=>{const r=st.getBoundingClientRect(),p=(e.clientX-r.left)/r.width*A.length|0;return Math.max(0,Math.min(A.length-1,p))};
st.addEventListener('pointermove',e=>{const i=near(e);if(i!==on){on=i;lay()}});st.addEventListener('focusin',e=>{const i=A.indexOf(e.target);if(i>=0&&i!==on&&e.target.matches(':focus-visible')){on=i;lay()}});
st.addEventListener('click',e=>{if(!e.detail)return;e.preventDefault();const i=near(e);if(e.pointerType==='touch'&&i!==on){on=i;lay();return}stepIn(A[i])});lay();addEventListener('resize',lay);

// The same window, taken apart as you scroll.
const ap=$('.apart'),slab=$('.slab'),fit=()=>slab.style.setProperty('--fit',Math.min(1.05,slab.parentNode.clientWidth/(innerWidth<900?1010:1020)));
// A line leads from the part to what it is. Nobody has to wait for it: it follows the pointer, and before that it goes round by itself.
const call=$('.call'),lead=$('.lead'),TOUR=$$('a:not(.p)',slab).filter((a,i,l)=>l.findIndex(b=>b.dataset.p===a.dataset.p)===i);let open=0,held=null,turn=0;
const tell=()=>{const e=held||(open>.3?TOUR[turn%TOUR.length]:null);for(const q of $$('a',slab))q.classList.toggle('on',q===e);call.classList.toggle('on',!!e);lead.classList.toggle('on',!!e);if(!e)return;const p=PARTS[e.dataset.p],s=slab.parentNode.getBoundingClientRect(),r=e.getBoundingClientRect();
if(call.dataset.p!==e.dataset.p){call.dataset.p=e.dataset.p;call.innerHTML=`<small>${p.g}</small><b>${p.n}</b><span>${p.m.length?'Made of '+p.m.join(', '):'Drawn on its own'}.${p.u?` Used in ${p.u} other ${p.u===1?'part':'parts'}.`:''}</span>`}
const x=r.left+r.width/2-s.left,y=r.top+r.height/2-s.top,side=x<s.width/2?'l':'r';call.classList.toggle('l',side==='l');const c=call.getBoundingClientRect(),bx=side==='l'?c.left-s.left+24:c.right-s.left-24,by=c.bottom-s.top;$('path',lead).setAttribute('d',`M${bx} ${by}V${Math.max(by+18,y-Math.abs(bx-x)*.35)}L${x} ${y}`);$('circle',lead).setAttribute('cx',x);$('circle',lead).setAttribute('cy',y)};
if(!still)setInterval(()=>{const r=ap.getBoundingClientRect();if(!held&&open>.3&&r.top<innerHeight&&r.bottom>0&&!document.hidden){turn++;tell()}},1700);
const pull=()=>{const r=ap.getBoundingClientRect(),v=(innerHeight*.75-r.top)/Math.max(1,innerWidth<900?r.height*.7:r.height*.72);const x=Math.max(0,Math.min(1,v));slab.style.setProperty('--x',open=still?1:x*x*(3-2*x));tell()};
fit();pull();addEventListener('scroll',pull,{passive:true});addEventListener('resize',()=>{fit();pull()});
for(const e of['pointerover','focusin'])slab.addEventListener(e,x=>{const a=x.target.closest('[data-p]');if(a&&a!==held){held=a;tell()}});for(const e of['pointerleave','focusout'])slab.addEventListener(e,()=>{const i=TOUR.findIndex(a=>a.dataset.p===held?.dataset.p);if(i>=0)turn=i;held=null;tell()});
// Sift is worked with one hand, and so is this page.
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,textarea'))return;const to={w:'looks/index.html',t:'design/index.html'}[e.key.toLowerCase()];if(to)location.href=to});
}
