// ---- the desk: everything around the window. Every device reads the same state as Sift itself.
const CAT=(c='var(--medium)')=>`<svg viewBox="0 0 84 80" aria-hidden="true"><path d="M10 76V34L17 8l15 13h20L67 8l7 26v42z" fill="${c}" stroke="#111213" stroke-width="3" stroke-linejoin="round"/><path d="M26 76v-9M42 76v-9M58 76v-9" stroke="#111213" stroke-width="3"/><g class="eye" fill="#111213"><circle cx="30" cy="41" r="4.500"/><circle cx="54" cy="41" r="4.500"/></g><path d="M36 51q6 6 12 0" fill="none" stroke="#111213" stroke-width="3" stroke-linecap="round"/></svg>`;
const QR=(()=>{let r='',x=7;const eye=(i,j)=>[[0,0],[14,0],[0,14]].some(([a,b])=>i>=a&&i<a+7&&j>=b&&j<b+7);for(let i=0;i<21;i++)for(let j=0;j<21;j++){x=(x*73+41)%997;if(!eye(i,j)&&x%2)r+=`M${i} ${j}h1v1h-1z`}
  return `<svg viewBox="-1 -1 23 23" aria-hidden="true"><path d="M-1-1h23v23H-1z" fill="#fff"/><path d="${r}" fill="#111213"/>${[[0,0],[14,0],[0,14]].map(([a,b])=>`<path d="M${a} ${b}h7v7h-7zM${a+1} ${b+1}v5h5v-5zM${a+2} ${b+2}h3v3h-3z" fill="#111213" fill-rule="evenodd"/>`).join('')}</svg>`})();
const bagged=(id,i)=>S.bag.find(b=>b.id==id&&b.i==i);
const nextQ=()=>{for(const p of todo())for(const i of open(p))if(!bagged(p.id,i))return[p,i]};
const ready=()=>todo().find(p=>p.risk!='high'&&!p.fail&&p.qs.length&&!open(p).length&&!N(p).length);
function phoneHTML(){
  if(S.phone=='off')return `<div class="pair0"><p>Point your phone at the code</p>${QR}<button class="b p" data-a="pairup">Pair this phone</button><small>No GitHub login</small></div>`;
  const nq=nextQ(),left=todo().reduce((a,p)=>a+p.qs.map((_,i)=>i).filter(i=>!A(p)[i]&&!bagged(p.id,i)).length,0);
  if(S.phone=='home')return `<div class="home"><button class="widget" data-a="phone" data-v="q"><span class="wm">${mapHTML(null,1)}</span><b>${left?`${left} question${left>1?'s':''}`:'All answered'}</b><span>${todo().reduce((a,p)=>a+p.min,0)} min of reviews</span></button><button class="app" data-a="phone" data-v="q">${LOGO}<span>Sift</span></button></div>`;
  if(!nq)return `<div class="pq"><button class="bk" data-a="phone" data-v="home">Home</button><p class="pqt">Every question is answered.</p><p>${S.bag.length?S.bag.length+' waiting for the Mac to wake.':'Finish the reviews on your Mac.'}</p></div>`;
  const [p,i]=nq,q=p.qs[i],F=p.f[q.f];
  return `<div class="pq ${p.risk}"><button class="bk" data-a="phone" data-v="home">#${p.id} · ${p.by}</button><p class="pqt">${q.t}</p><pre>${F.ls.slice(q.l,q.l+q.n).map(l=>paint(l.x.trim())).join('\n')}</pre><div class="acts"><button class="b p" data-a="pans" data-v="ok">It’s fine</button><button class="b" data-a="pans" data-v="c">Ask ${p.by=='bot'?'why':p.by}</button></div><small>${S.lid?`Mac asleep. ${S.bag.length} packed`:'Live from your Mac'}</small></div>`}
function watchHTML(){const r=ready(),b=S.bag.length;
  if(r&&!S.lid)return `<b>#${r.id} is green</b><span>You answered everything</span><button data-a="wapprove" data-v="${r.id}">${S.wsure==r.id?'Yes, approve':'Approve'}</button>`;
  if(S.own[503]?.act&&!S.lid)return '<b>#503 is green</b><span>Yours, approved</span><button data-a="own" data-v="503">Merge</button>';
  return `<b>${S.lid?'Mac asleep':'All quiet'}</b><span>${b?b+' packed':'A tap when checks pass'}</span>`}
const TABS=[471,482,490,475];
function deskPet(){if(S.lid)return'Shh. I’ll speak up when the Mac wakes.';if(bub)return bub.t+(bub.l?`<button data-a="${bub.a}" data-v="${bub.v}">${bub.l}</button>`:'');const n=plan()[0];return n?`${n.by=='bot'?'The bot':n.by[0].toUpperCase()+n.by.slice(1)} is waiting. ${n.note||n.min+' minutes'}.<button data-a="go" data-v="${n.id}">Open #${n.id}</button>`:'You’re clear.'}
function deskHTML(){
  const m=todo().reduce((a,p)=>a+p.min,0);
  return `<div class="desk"><h1>Sift is one window. Everything else can reach it.</h1>
  <div class="dg">
  <div class="left">
    <section class="obj chat" id="d-chat"><h2>Team chat</h2><p><b>sam</b> Could someone check the clock part of this?</p><button class="lnk" data-a="link">github.com/…/471#r2</button><small>One click, straight to that line</small></section>
    <section class="obj tabs" id="d-tabs"><h2>Your browser</h2>${S.vac?'<p>No pull request tabs left.</p>':`<div class="tb">${TABS.map(i=>`<span class="${P(i).risk}">#${i}</span>`).join('')}</div><button class="b" data-a="vacuum">Pull 4 tabs into Sift</button>`}</section>
  </div>
  <div class="macw"><div class="cat" id="d-deskpet"><div class="bub" role="status">${deskPet()}</div><button class="pal" data-a="pat" aria-label="Ask the pet what to do first">${CAT()}</button></div>
    <button class="mac ${S.lid?'shut':''}" data-a="${S.lid?'lid':'day'}" aria-label="${S.lid?'Wake the Mac':'Open Sift'}"><span class="scr2" style="view-transition-name:win">${S.lid?'<span class="zz">Asleep</span>':`<span class="mt">${m?m+' minutes clears your reviews':'Nobody is waiting on you'}</span><span class="wm">${mapHTML(null,1)}</span><span class="mo">Open Sift</span>`}</span></button><div class="base2"></div>
    <button class="b" id="d-lid" data-a="lid">${S.lid?'Wake the Mac':'Put the Mac to sleep'}</button></div>
  <div class="right"><section class="phone" id="d-phone" aria-label="Phone">${phoneHTML()}</section><section class="watch" id="d-watch" aria-label="Watch"><div>${watchHTML()}</div></section></div>
  <section class="obj term" id="d-term"><h2>Any AI, connected to Sift</h2><div class="tl" role="log">${S.term.slice(-5).map(([k,t])=>`<p class="${k}">${t}</p>`).join('')}</div><div class="acts"><button class="b" data-a="ai" data-v="what">What’s waiting?</button><button class="b" data-a="ai" data-v="suggest">Suggest a comment on #482</button><button class="b" data-a="ai" data-v="approve">Approve #466 for me</button></div></section>
  </div></div>`}
