// The pet: one animated character that either walks the desktop or lives in a window you can move and dock
const petEl=document.createElement('div');petEl.id='petx';petEl.innerHTML=`<button class="pb" data-pet aria-label="Pet. Press to ask what to do first, or drag it">${art('cur')}<b class="cnt" hidden></b></button><div class="pbub" role="status" hidden></div>`;
const petWin=document.createElement('section');petWin.id='petw';petWin.setAttribute('aria-label','Pet window');
petWin.innerHTML=`<div class="pwh"><button class="pwg" aria-label="Move the pet window. Drag it, or use the arrow keys" data-pn="cur"></button><button class="ib" data-a="petout" title="Let it walk on the desktop">Let it out</button><button class="ib" data-a="pet" aria-label="Hide the pet">×</button></div><div class="stage"></div><div class="pwt"><p role="status"></p><div class="acts"><button class="btn sm" data-a="pat">What first?</button><button class="btn sm" data-a="petnews">What changed?</button><button class="btn sm" data-a="petno">Approve it</button></div></div>`;
document.body.append(petEl);

const still=matchMedia('(prefers-reduced-motion:reduce)'),PW=80,PH=63,G=1500;
const K={x:160,y:0,vx:0,vy:0,dir:1,st:'walk',till:0,on:null,held:null};
const onDesk=()=>S.petm=='desktop'&&innerWidth>820;
// What it can stand on: the top edge of the Sift window and the floor, or the floor of its own window
function ground(){
  if(S.petm=='window'){const s=petWin.querySelector('.stage');return[{n:'stage',a:0,b:s.clientWidth,y:s.clientHeight-4}]}
  const m=innerWidth<=820,g=[{n:'floor',a:m?150:0,b:innerWidth-(m?100:0),y:innerHeight-(onDesk()?4:0)}];
  if(onDesk()&&!S.min){const r=$('bar').getBoundingClientRect();g.unshift({n:'top',a:r.left+6,b:r.right-6,y:r.top+2})}return g}
const doing=(st,s)=>{K.st=st;K.till=performance.now()+s*1000};
function choose(){const r=Math.random(),fl=K.on=='floor'&&ground()[0].n=='top';
  if(fl&&r<.75)return leap();if(S.stay)return doing(r<.6?'sit':'sleep',5+Math.random()*5);
  if(r<.6){if(Math.random()<.45)K.dir*=-1;doing('walk',3+Math.random()*5)}else if(r<.8)doing('sit',2+Math.random()*3);else if(r<.9)doing('wave',1.6);else doing('sleep',6)}
function leap(){const t=ground()[0];K.vy=-Math.sqrt(2*G*Math.max(40,K.y-t.y+34));K.vx=0;K.x=Math.max(t.a+10,Math.min(t.b-PW-10,K.x));K.on=null;K.st='air'}
const hop=()=>{if(!K.on||still.matches)return;K.on=null;K.vy=S.petm=='window'?-300:-330;K.vx=0;K.st='air'};
function stepPet(dt){const g=ground();
  if(K.held){K.st='held';return}
  if(K.on){const s=g.find(s=>s.n==K.on);if(!s){K.on=null;K.vy=0;K.vx=0;K.st='air'}else{K.y=s.y;K.x=Math.max(s.a,Math.min(s.b-PW,K.x));
    if(K.st=='walk'){K.x+=K.dir*46*dt;if(K.x<=s.a){K.x=s.a;K.dir=1}if(K.x>=s.b-PW){K.x=s.b-PW;K.dir=-1}}
    if(performance.now()>K.till&&!(bub&&S.petm=='desktop'))choose();return}}
  const y0=K.y;K.vy+=G*dt;K.y+=K.vy*dt;K.x+=K.vx*dt;K.vx*=.98;K.st='air';const w=g.at(-1);K.x=Math.max(w.a,Math.min(w.b-PW,K.x));
  if(K.vy>0){const s=g.find(s=>y0<=s.y+1&&K.y>=s.y&&K.x+PW/2>s.a&&K.x+PW/2<s.b)||(K.y>=w.y?w:null);if(s){K.y=s.y;K.on=s.n;K.vy=0;doing('sit',bub?6:.7)}}}
function drawPet(){petEl.style.transform=`translate(${Math.round(K.x)}px,${Math.round(K.y-PH)}px)`;const c='st-'+K.st+(K.dir<0?' left':'');if(petEl.className!=c)petEl.className=c;
  const b=petEl.lastChild;if(!b.hidden){const r=K.x>innerWidth/2;b.classList.toggle('r',r)}}
let lastT=0,raf=0;
function loop(t){raf=0;if(S.petm=='off')return;const dt=Math.min(.04,(t-lastT)/1000||0);lastT=t;stepPet(dt);drawPet();raf=requestAnimationFrame(loop)}
const place=()=>{if(S.petm!='off'&&!K.held){const g=ground()[0];K.on=g.n;K.y=g.y;K.x=Math.max(g.a,Math.min(g.b-PW,K.x));K.st=bub?'wave':'sit';drawPet()}};
const wake=()=>{if(S.petm=='off')return;if(still.matches){place();setTimeout(place,80)}else if(!raf){lastT=performance.now();raf=requestAnimationFrame(loop)}};

// Called after every redraw: puts the pet and its window where they belong
function petSync(){
  const m=S.petm,w=innerWidth>820,cl=document.body.classList;cl.toggle('desk',onDesk());cl.toggle('min',onDesk()&&S.min);
  const sig=JSON.stringify(pet());if(sig!=petSync.sig){petSync.sig=sig;petEl.querySelector('.pa').innerHTML=petArt(pet());petWin.querySelector('.pwg').textContent=pet().n}gridDraw();
  $('dockb').querySelector('span').textContent=`Open Sift, ${todo().length} waiting`;
  petEl.hidden=m=='off';
  if(m=='window'){let at=w||S.petat=='float'?S.petat:'list';const col={list:'list',brief:'mid',code:'diff'}[at],c=col&&$(col);if(w&&c&&(!c.offsetParent||c.clientHeight<420))at='float';
    petWin.className=at=='float'?'float':'docked in-'+at;
    if(at=='float'){if(petWin.parentNode!=document.body)document.body.append(petWin);const ww=petWin.offsetWidth,hh=petWin.offsetHeight;S.petx=Math.max(8,Math.min(innerWidth-ww-8,S.petx??innerWidth-ww-24));S.pety=Math.max(56,Math.min(innerHeight-hh-8,S.pety??innerHeight-hh-90));petWin.style.left=S.petx+'px';petWin.style.top=S.pety+'px'}
    else{petWin.style.cssText='';c.insertBefore(petWin,at=='list'?c.querySelector('.me'):at=='brief'?c.querySelector('.foot'):null)}
    const st=petWin.querySelector('.stage');if(petEl.parentNode!=st){st.append(petEl);K.on='stage';K.x=20;doing('walk',4)}
  }else{petWin.remove();if(petEl.parentNode!=document.body){document.body.append(petEl);K.on=null;K.vy=0;K.y=0;K.x=Math.min(innerWidth-200,K.x+260)}}
  const html=bub?bub.t+(bub.l?`<button data-a="${bub.a}" data-v="${bub.v}">${bub.l}</button>`:''):'';
  const bb=petEl.lastChild,h=html+(html?`${m=='desktop'&&bub.hi?'<button data-a="petout">Go home</button>':''}<button class="ib" data-a="hush" aria-label="Close">×</button>`:'');bb.hidden=!html||m!='desktop';if(bb.innerHTML!=h)bb.innerHTML=h;
  const p=petWin.querySelector('.pwt p'),ph=html||'Ask me something, or just watch.';if(p.innerHTML!=ph)p.innerHTML=ph;
  const n=petEl.querySelector('.cnt');n.hidden=!S.cnt;n.textContent=S.cnt;wake()}

// ---- picking it up, and moving its window
let grab=null;
petEl.addEventListener('pointerdown',e=>{if(e.button||!e.target.closest('.pb'))return;grab={pet:1,x:e.clientX,y:e.clientY};e.preventDefault()});
petWin.addEventListener('pointerdown',e=>{if(e.button||!e.target.closest('.pwg')||innerWidth<=820)return;const r=petWin.getBoundingClientRect();grab={dx:e.clientX-r.left,dy:e.clientY-r.top,x:e.clientX,y:e.clientY};e.preventDefault();e.target.focus()});
const colAt=e=>{for(const[k,id]of[['list','list'],['brief','mid'],['code','diff']]){const c=$(id),r=c.getBoundingClientRect();if(c.offsetParent&&r.height>=420&&e.clientX>r.left&&e.clientX<r.right&&e.clientY<r.bottom+4&&e.clientY>r.bottom-r.height*.35)return[k,c]}return null};
addEventListener('pointermove',e=>{if(!grab)return;if(!grab.on&&Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<5)return;grab.on=1;document.body.classList.add('dragging');
  if(grab.pet){const o=S.petm=='window'?petWin.querySelector('.stage').getBoundingClientRect():{left:0,top:0};const nx=e.clientX-o.left-PW/2;K.vx=(nx-K.x)*14;if(Math.abs(nx-K.x)>1)K.dir=nx>K.x?1:-1;K.x=nx;K.y=e.clientY-o.top+PH*.3;K.held=1;K.on=null;K.st='held';drawPet()}
  else{if(S.petat!='float'){S.petat='float';petSync();grab.dx=Math.min(grab.dx,120)}S.petx=e.clientX-grab.dx;S.pety=e.clientY-grab.dy;petWin.style.left=S.petx+'px';petWin.style.top=S.pety+'px';document.querySelectorAll('.pdrop').forEach(x=>x.classList.remove('pdrop'));colAt(e)?.[1].classList.add('pdrop')}});
const drop=e=>{const g=grab;grab=null;if(!g)return;document.body.classList.remove('dragging');document.querySelectorAll('.pdrop').forEach(x=>x.classList.remove('pdrop'));
  if(!g.on){if(g.pet&&e.type=='pointerup'){quiet=Date.now();S.cnt=0;hop();hello()}return}quiet=Date.now();
  if(g.pet){K.held=null;K.vy=0;K.vx=Math.max(-500,Math.min(500,K.vx));wake()}else{const c=colAt(e);if(c)S.petat=c[0];petSync()}};
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
petEl.addEventListener('keydown',e=>{if((e.key=='Enter'||e.key==' ')&&e.target.closest('.pb')){e.preventDefault();e.stopPropagation();if(!e.repeat){S.cnt=0;hop();hello()}}});
petWin.addEventListener('keydown',e=>{if(!e.target.closest('.pwg')||!e.key.startsWith('Arrow'))return;e.preventDefault();e.stopPropagation();const o=['list','brief','code','float'],i=o.indexOf(S.petat);
  if(S.petat!='float'){if(e.key=='ArrowUp')S.petat='float';else if(e.key=='ArrowLeft')S.petat=o[Math.max(0,i-1)];else if(e.key=='ArrowRight')S.petat=o[Math.min(2,i+1)]}
  else{if(e.key=='ArrowDown'&&S.pety>=innerHeight-petWin.offsetHeight-10)S.petat='code';S.petx+={ArrowLeft:-24,ArrowRight:24}[e.key]||0;S.pety+={ArrowUp:-24,ArrowDown:24}[e.key]||0}petSync();petWin.querySelector('.pwg').focus()});
addEventListener('resize',petSync);still.addEventListener('change',()=>{cancelAnimationFrame(raf);raf=0;wake()});
