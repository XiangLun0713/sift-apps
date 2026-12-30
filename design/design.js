{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],night=matchMedia('(prefers-color-scheme:dark)');
const d=$('.nav details');if(d){d.open=innerWidth>900;$('.nav [aria-current]')?.scrollIntoView({block:'center'});scrollTo(0,0)}
// The real part, in a page of its own. It says how high it is.
const frames=$$('iframe[data-part]');let theme=night.matches?'dark':'light',size=13;
const put=f=>{const h=`#${f.dataset.part}/${f.dataset.story}&theme=${theme}&text=${size}`;f.contentWindow&&f.dataset.up?f.contentWindow.location.replace(new URL('frame.html'+h,location.href)):f.src='frame.html'+h;f.dataset.up=1};
frames.forEach(put);addEventListener('message',e=>{for(const f of frames)if(e.source===f.contentWindow&&typeof e.data?.high==='number')f.style.height=Math.max(f.dataset.least||0,e.data.high+2)+'px'});
$$('.stage [data-s]').forEach(b=>b.onclick=()=>{$$('.stage [data-s]').forEach(x=>x.setAttribute('aria-pressed',x===b));const f=$('.stage iframe');f.dataset.story=b.dataset.s;f.style.height=(b.dataset.tall||180)+'px';put(f)});
$('#th')?.addEventListener('click',e=>{theme=theme==='dark'?'light':'dark';frames.forEach(put);e.target.textContent=theme==='dark'?'Light':'Dark'});if($('#th'))$('#th').textContent=theme==='dark'?'Light':'Dark';
$('#ts')?.addEventListener('change',e=>{size=+e.target.value;frames.forEach(put)});
night.addEventListener('change',()=>{theme=night.matches?'dark':'light';frames.forEach(put)});
// Find a part, or a page of the guide.
const q=$('#q');if(q){const all=$$('[data-t]'),say=$('#n'),was=say.textContent;q.oninput=()=>{const w=q.value.toLowerCase().split(/\s+/).filter(Boolean);let n=0;for(const x of all){x.hidden=!w.every(k=>x.dataset.t.includes(k));n+=!x.hidden}for(const g of $$('[data-g]'))g.hidden=![...g.querySelectorAll('[data-t]')].some(x=>!x.hidden);say.textContent=w.length?(n?`${n} of ${all.length}`:'Nothing fits. Try another word.'):was};
addEventListener('keydown',e=>{if(e.key==='/'&&!e.target.matches('input,textarea,select')){e.preventDefault();q.focus()}})}
for(const b of $$('[data-ms]'))b.onclick=()=>{const i=b.querySelector('i'),to=`translateX(${b.clientWidth*.55}px)`;i.animate([{transform:'none'},{transform:to}],{duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:+b.dataset.ms,easing:'ease-out'}).onfinish=()=>{i.style.transform=to;setTimeout(()=>i.style.transform='',600)}};
// What is made of what. Resting on a part lights all that is in it, down to the smallest.
const wi=$('.wires');if(wi){const M=JSON.parse(wi.dataset.m),svg=wi.querySelector('svg'),el=k=>wi.querySelector(`[data-k="${k}"]`),lines=[];for(const[k,l]of Object.entries(M))for(const p of l)if(el(k)&&el(p)){const x=document.createElementNS('http://www.w3.org/2000/svg','path');svg.append(x);lines.push([k,p,x])}
const lay=()=>{const o=wi.getBoundingClientRect();for(const[k,p,x]of lines){const a=el(p).getBoundingClientRect(),b=el(k).getBoundingClientRect(),y1=a.top+a.height/2-o.top,y2=b.top+b.height/2-o.top,x1=a.right-o.left;if(b.left>a.right){const x2=b.left-o.left,m=(x2-x1)/2;x.setAttribute('d',`M${x1} ${y1}C${x1+m} ${y1} ${x2-m} ${y2} ${x2} ${y2}`)}else{const x2=b.right-o.left,m=Math.max(x1,x2)+34;x.setAttribute('d',`M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`)}}};
const show=k=>{const on=new Set(),go=q=>{if(on.has(q))return;on.add(q);(M[q]||[]).forEach(go)};if(k)go(k);wi.classList.toggle('at',!!k);for(const a of wi.querySelectorAll('a'))a.classList.toggle('on',on.has(a.dataset.k));for(const[q,,x]of lines)x.classList.toggle('on',on.has(q))};
lay();addEventListener('resize',lay);document.fonts?.ready.then(lay);for(const e of['pointerover','focusin'])wi.addEventListener(e,x=>show(x.target.closest('[data-k]')?.dataset.k));for(const e of['pointerleave','focusout'])wi.addEventListener(e,()=>show())}
}
