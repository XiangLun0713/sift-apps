// Shared pieces: icons, what is in the way, plugins, and the phone and watch pictures
const ic={ok:'<svg viewBox="0 0 20 20" fill="none" stroke="var(--addk)" stroke-width="2.500" role="img" aria-label="Fine"><path d="M4 10.500l4 4 8-9"/></svg>',c:'<svg viewBox="0 0 20 20" fill="var(--high)" role="img" aria-label="Comment"><path d="M3 3h14v11H9l-4 4v-4H3z"/></svg>',o:'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Not answered"><circle cx="10" cy="10" r="6"/></svg>'};
// One list of everything between this pull request and a merge
function ways(p){const w=[];
  if(p.fail)w.push([`The ${p.fail.name} failed`,'tofail','','bad']);
  for(const [l,f,i] of hitsGuard(p))w.push([`Changes <code>${esc(l.x.trim())}</code>, which you guard`,'toline',f+'-'+i,'bad']);
  for(const r of S.rules)for(const [l,f,i] of hitsRule(p,r))w.push([`Your script: ${esc(r.say)}`,'toline',f+'-'+i,'']);
  if(p.clash&&!S.own[498])w.push(['Clashes with your #498','see',498,'']);
  for(const s of S.sug[p.id]||[])w.push([`${s.by} left a suggestion`,'q',qi(p),'']);
  for(const i of open(p))w.push([p.qs[i].t,'q',i,'o']);
  p.f.forEach((f,i)=>{if(!V(p).some(v=>v.startsWith(i+':')))w.push([`You haven’t opened <code>${f.path.split('/').pop()}</code>`,'toline',i+'-0','o'])});
  return w}
// ---- plugins: one function, run in a worker with no network, with half a second to answer
const forPlug=p=>({id:p.id,title:p.t,by:p.by,risk:p.risk,files:p.f.map(f=>({path:f.path,added:f.ls.filter(l=>l.k=='a').map(l=>l.x),removed:f.ls.filter(l=>l.k=='d').map(l=>l.x)}))});
function runPlug(code,p){return new Promise(done=>{let w,u;const end=r=>{clearTimeout(t);w?.terminate();URL.revokeObjectURL(u);done(r)},t=setTimeout(()=>end({err:'Stopped: it took longer than half a second.'}),500);
  try{u=URL.createObjectURL(new Blob([`self.fetch=self.XMLHttpRequest=self.WebSocket=self.EventSource=self.importScripts=self.indexedDB=self.BroadcastChannel=undefined;const post=self.postMessage.bind(self);onmessage=e=>{let r;try{r={out:(0,eval)('('+e.data.code+'\\n)')(e.data.pr)};JSON.stringify(r)}catch(x){r={err:String(x.message||x)}}post(r)}`],{type:'text/javascript'}));
    w=new Worker(u);w.onmessage=e=>end(e.data);w.onerror=e=>end({err:e.message||'It could not start.'});w.postMessage({code,pr:forPlug(p)})}catch(x){end({err:String(x.message)})}})}
const draw=r=>r.err?`<p class="bad">${esc(r.err)}</p>`:!Array.isArray(r.out)?'<p class="bad">Return a list of things to show.</p>':r.out.slice(0,12).map(o=>{if(!o)return'';if(o.big!=null)return `<div class="big"><b>${esc(o.big)}</b><span>${esc(o.label??'')}</span></div>`;if(Array.isArray(o.list))return `<ul class="pl">${o.list.slice(0,20).map(x=>`<li><code>${esc(x)}</code></li>`).join('')}</ul>`;if(Array.isArray(o.bars)){const m=Math.max(1,...o.bars.map(b=>+b[1]||0));return o.bars.slice(0,20).map(b=>`<div class="pbar"><span>${esc(b[0])}</span><i style="width:${(+b[1]||0)/m*60}%"></i><b>${esc(b[1])}</b></div>`).join('')}return `<p class="lead">${esc(o.text??'')}</p>`}).join('');
const fillPlugs=()=>document.querySelectorAll('[data-plug]').forEach(async e=>{const r=await runPlug(S.plugs[+e.dataset.plug].c,P(S.id));if(e.isConnected)e.innerHTML=draw(r)});
const CAT=(c='var(--medium)')=>`<svg viewBox="0 0 84 80" aria-hidden="true"><path d="M10 76V34L17 8l15 13h20L67 8l7 26v42z" fill="${c}" stroke="#111213" stroke-width="3" stroke-linejoin="round"/><path d="M26 76v-9M42 76v-9M58 76v-9" stroke="#111213" stroke-width="3"/><g class="eye" fill="#111213"><circle cx="30" cy="41" r="4.500"/><circle cx="54" cy="41" r="4.500"/></g><path d="M36 51q6 6 12 0" fill="none" stroke="#111213" stroke-width="3" stroke-linecap="round"/></svg>`;
const QR=(()=>{let r='',x=7;const eye=(i,j)=>[[0,0],[14,0],[0,14]].some(([a,b])=>i>=a&&i<a+7&&j>=b&&j<b+7);for(let i=0;i<21;i++)for(let j=0;j<21;j++){x=(x*73+41)%997;if(!eye(i,j)&&x%2)r+=`M${i} ${j}h1v1h-1z`}
  return `<svg viewBox="-1 -1 23 23" aria-hidden="true"><path d="M-1-1h23v23H-1z" fill="#fff"/><path d="${r}" fill="#111213"/>${[[0,0],[14,0],[0,14]].map(([a,b])=>`<path d="M${a} ${b}h7v7h-7zM${a+1} ${b+1}v5h5v-5zM${a+2} ${b+2}h3v3h-3z" fill="#111213" fill-rule="evenodd"/>`).join('')}</svg>`})();
const mapHTML=()=>todo().map(p=>`<i class="${p.risk}" style="flex-grow:${p.min}"></i>`).join('');
const bagged=(id,i)=>S.bag.find(b=>b.id==id&&b.i==i);
const nextQ=()=>{for(const p of todo())for(const i of open(p))if(!bagged(p.id,i))return[p,i]};
const ready=()=>todo().find(p=>p.risk!='high'&&!p.fail&&p.qs.length&&!open(p).length&&!N(p).length);
function phoneHTML(){
  if(S.phone=='off')return `<div class="pair0"><p>Point your phone at the code</p>${QR}<button class="b p" data-a="pairup">Pair this phone</button><small>No GitHub login</small></div>`;
  const nq=nextQ(),left=todo().reduce((a,p)=>a+p.qs.map((_,i)=>i).filter(i=>!A(p)[i]&&!bagged(p.id,i)).length,0);
  if(S.phone=='home')return `<div class="home"><button class="widget" data-a="phone" data-v="q"><span class="wm">${mapHTML(null,1)}</span><b>${left?`${left} question${left>1?'s':''}`:'All answered'}</b><span>${todo().reduce((a,p)=>a+p.min,0)} min of reviews</span></button><button class="app" data-a="phone" data-v="q">${CAT()}<span>Sift</span></button></div>`;
  if(!nq)return `<div class="pq"><button class="bk" data-a="phone" data-v="home">Home</button><p class="pqt">Every question is answered.</p><p>${S.bag.length?S.bag.length+' waiting for the Mac to wake.':'Finish the reviews on your Mac.'}</p></div>`;
  const [p,i]=nq,q=p.qs[i],F=p.f[q.f];
  return `<div class="pq ${p.risk}"><button class="bk" data-a="phone" data-v="home">#${p.id} · ${p.by}</button><p class="pqt">${q.t}</p><pre>${F.ls.slice(q.l,q.l+q.n).map(l=>paint(l.x.trim())).join('\n')}</pre><div class="acts"><button class="b p" data-a="pans" data-v="ok">It’s fine</button><button class="b" data-a="pans" data-v="c">Ask ${p.by=='bot'?'why':p.by}</button></div><small>${S.lid?`Mac asleep. ${S.bag.length} packed`:'Live from your Mac'}</small></div>`}
function watchHTML(){const r=ready(),b=S.bag.length;
  if(r&&!S.lid)return `<b>#${r.id} is green</b><span>You answered everything</span><button data-a="wapprove" data-v="${r.id}">${S.wsure==r.id?'Yes, approve':'Approve'}</button>`;
  if(S.own[503]?.act&&!S.lid)return '<b>#503 is green</b><span>Yours, approved</span><button data-a="own" data-v="503">Merge</button>';
  return `<b>${S.lid?'Mac asleep':'All quiet'}</b><span>${b?b+' packed':'A tap when checks pass'}</span>`}
const TABS=[471,482,490,475];
