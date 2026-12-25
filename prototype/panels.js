// ---- a pull request is a row of panels. The action bar under them never moves.
const parse=t=>t.split('|').map(c=>{const m=c.trim().match(/^(.*):(\d+)$/);return{w:+m[2],rows:m[1].split('/').map(s=>s.trim())}});
const print=l=>l.map(c=>c.rows.join('/')+':'+Math.round(c.w)).join(' | ');
const layText=p=>S.lay[p.id]||LAYS[p.lay][1];
const layout=p=>parse(layText(p)).map(c=>({...c,rows:c.rows.filter(r=>r[0]!='x'||S.plugs[+r.slice(1)])})).filter(c=>c.rows.length);
const setLay=(p,l)=>{S.lay[p.id]=print(l)};
const has=(p,id)=>layout(p).some(c=>c.rows.includes(id));
const ic={ok:'<svg viewBox="0 0 20 20" fill="none" stroke="var(--addk)" stroke-width="2.500" role="img" aria-label="Fine"><path d="M4 10.500l4 4 8-9"/></svg>',c:'<svg viewBox="0 0 20 20" fill="var(--high)" role="img" aria-label="Comment"><path d="M3 3h14v11H9l-4 4v-4H3z"/></svg>',o:'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Not answered"><circle cx="10" cy="10" r="6"/></svg>'};
const slice=(p,q)=>[Math.max(0,q.l-4),Math.min(p.f[q.f].ls.length,q.l+q.n+3)];
const comp=p=>{const c=S.comp;return `<div class="comp"><textarea id="words" aria-label="Your comment">${esc(c.text)}</textarea><div class="acts"><button class="b p" data-a="keep">Add to your review <kbd>⌘⏎</kbd></button><button class="b" data-a="drop">Cancel <kbd>Esc</kbd></button></div><small>${c.q!=null&&!c.edit?(p.routine?'Drafted by your routine. ':'Drafted by Claude. ')+'Change anything. ':''}Nothing is sent until you finish the review.</small></div>`};

const PAN={
q:['Question',p=>{const i=qi(p),q=p.qs[i];if(!q)return `<p class="q">Short enough to read in full</p>${PAN.whole[1](p)}`;
  const a=A(p)[i],[f,t]=slice(p,q),n=N(p).find(n=>n.q==i),c=S.comp,F=p.f[q.f],u=p.unsure&&p.unsure.f==q.f&&F.ls.slice(q.l,q.l+q.n).some(l=>l.x.includes(p.unsure.at));
  return `${p.qs.length>1?`<div class="dots">${p.qs.map((_,j)=>`<button data-a="q" data-v="${j}" class="${A(p)[j]||''} ${j==i?'now':''}" aria-label="Question ${j+1} of ${p.qs.length}"></button>`).join('')}</div>`:''}
  <h2 class="q">${q.t}</h2><p class="why">${q.why}</p>${u?`<p class="unsure"><b>${p.by} flagged this line:</b> “${p.unsure.say}”</p>`:''}
  <div class="code"><div class="path"><span>${F.path}:${F.ls[q.l].n}</span>${q.peek?`<button class="b" data-a="peek">Who uses it ${kb('peek')}</button>`:''}</div><div class="lines"><div>${Array.from({length:t-f},(_,j)=>line(p,q.f,f+j,{hit:F.ls[f+j].q==i})).join('')}</div></div></div>
  ${c&&c.q==i?comp(p):`<div class="answers"><button class="b ${a!='c'?'p':''}" data-a="fine">${a=='ok'?'You said it’s fine':a?'It’s fine after all':'It’s fine'} ${kb('fine')}</button><button class="b ${a=='c'?'p':''}" data-a="ask">${n?'Edit your comment':'Ask '+(p.by=='bot'?'about it':p.by)} ${kb('ask')}</button>${n?`<button class="b" data-a="rule">Never say it again ${kb('rule')}</button>`:''}</div>`}
  ${sugs(p)}`}],
whole:['Whole change',p=>p.f.map((F,fi)=>`<div class="code"><div class="path"><span>${F.path}</span><span>+${F.ls.filter(l=>l.k=='a').length} −${F.ls.filter(l=>l.k=='d').length}</span></div><div class="lines"><div>${F.ls.map((l,i)=>{const c=S.comp;return (l.q!=null&&F.ls[i-1]?.q!==l.q?`<button class="mark" data-a="q" data-v="${l.q}">${p.qs[l.q].t}</button>`:'')+line(p,fi,i,{id:1,hit:l.q!=null})+(c&&c.q==null&&c.f==fi&&c.l==i?comp(p):'')}).join('')}</div></div></div>`).join('')],
review:['Your review',p=>{const ns=N(p),x=ns.filter(n=>n.q==null);return `${p.qs.length||x.length?`<ul class="ans">${p.qs.map((q,i)=>{const a=A(p)[i],n=ns.find(n=>n.q==i);return `<li><button data-a="q" data-v="${i}" class="${a?'':'dim'}">${ic[a||'o']}<span>${n?`<span class="say">${esc(n.text)}</span>`:q.t}</span></button></li>`}).join('')}${x.map(n=>`<li><button data-a="on" data-v="${n.f}:${n.l}">${ic.c}<span><span class="dim">Line ${p.f[n.f].ls[n.l].n}</span><span class="say">${esc(n.text)}</span></span></button></li>`).join('')}</ul>`:'<p class="dim">No questions on this one. Read it and decide.</p>'}`}],
peek:['Who uses it',p=>{const k=Object.keys(p.peek);return k.length?k.map(n=>`<div class="peek"><p><code>${n}</code> is used in ${p.peek[n].length} place${p.peek[n].length>1?'s':''} this change doesn’t touch</p>${p.peek[n].map(x=>{const[a,b]=x.split('|');return `<div><code class="dim">${a}</code><code>${esc(b)}</code></div>`}).join('')}</div>`).join(''):'<p class="dim">Nothing outside this change uses these names.</p>'}],
log:['Check log',p=>p.fail?`<pre class="log">${p.fail.log.map(l=>`<span class="${l[0]=='✗'?'bad':''}">${esc(l)}</span>`).join('\n')}</pre><div class="acts"><button class="b" data-a="tofail">Go to the line that failed</button></div>`:'<p class="dim">Every check passed.</p>'],
stack:['The stack',p=>p.stack?`<p class="lead">Read as one change, ${p.stack.reduce((a,s)=>a+s.n,0)} lines</p><div class="layers">${[...p.stack].reverse().map(s=>`<div class="${s.id==p.id?'me':''}" style="--n:${s.n}"><b>${s.t}</b><span>#${s.id} · ${s.n} lines · ${s.s}</span></div>`).join('')}<div class="base">main</div></div><p class="dim">9 lines in #465 are replaced by #466, so Sift skips them.</p>`:'<p class="dim">This one stands on its own.</p>'],
pics:['Before and after',p=>p.pics?`<div class="pics">${[0,1].map(b=>`<figure><div class="scr">${[['Green tea','On its way','27 Dec'],['Desk lamp','Packed','29 Dec'],['Wool socks','Ordered','Soon']].map(([n,s,d])=>`<div><b>${n}</b><span>${s}${b?`<em>${d}</em>`:''}</span></div>`).join('')}</div><figcaption>${b?'After':'Before'}</figcaption></figure>`).join('')}</div>`:'<p class="dim">No screen changes here.</p>'],
ways:['In the way',p=>{const w=ways(p);return w.length?`<ul class="ans">${w.map(([t,a,v,c])=>`<li><button data-a="${a}" data-v="${v??''}"><i class="dot ${c}"></i><span>${t}</span></button></li>`).join('')}</ul>`:'<p class="lead">Nothing in the way.</p>'}],
talk:['Comments',p=>p.talk.length?p.talk.map(([w,t])=>`<div class="msg"><b>${w}</b><p>${t}</p></div>`).join(''):'<p class="dim">Nobody has said anything yet.</p>']};
const panel=(p,id)=>id[0]=='x'?[S.plugs[+id.slice(1)].n,p=>`<div data-plug="${id.slice(1)}"><p class="dim">Running…</p></div>`]:PAN[id];
const sugs=p=>(S.sug[p.id]||[]).map((s,i)=>`<div class="sug"><p><b>${s.by} suggests:</b> ${esc(s.text)}</p><div class="acts"><button class="b p" data-a="sugkeep" data-v="${i}">Keep</button><button class="b" data-a="sugdrop" data-v="${i}">Drop</button></div></div>`).join('');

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
const seenText=p=>`${V(p).length} of ${p.size} changed lines seen`;
function prHTML(){
  const p=P(S.id),pl=plan(),k=pl.indexOf(p),l=layout(p),o=open(p),ns=N(p),code=has(p,'q')||has(p,'whole'),w=ways(p).length,hold=p.risk!='low',tot=l.reduce((a,c)=>a+c.w,0);
  const facts=[...p.facts,...(p.fact?[p.fact]:[])];
  return `<div class="pr"><div class="bar ${p.risk}" style="view-transition-name:pr"><div><h1>${p.t}</h1><p>#${p.id} · ${p.by} · ${p.age}${k>=0&&pl.length>1?` · ${pl.length-1} more after this`:''}</p></div><div class="facts">${facts.map(f=>`<span>${f}</span>`).join('')}<button data-a="layouts">${mini(layText(p))}Layout ${kb('layouts')}</button></div></div>
  <div class="dock" id="dock">${l.map((c,ci)=>`${ci?`<div class="sp" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize columns" aria-valuenow="${Math.round(l[ci-1].w/tot*100)}" data-sp="${ci}"></div>`:''}<div class="dc" style="flex-grow:${c.w}">${c.rows.map(id=>{const [t,fn]=panel(p,id);return `<section class="pan ${id=='q'||id=='whole'?'main':''}" data-p="${id}"><div class="ph"><button class="grip" data-grip="${id}" aria-label="${esc(t)}. Drag to move, or use the arrow keys"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2h2v2H2zM6 2h2v2H6zM2 7h2v2H2zM6 7h2v2H6zM2 12h2v2H2zM6 12h2v2H6z"/></svg>${esc(t)}</button>${l.length+c.rows.length>2?`<button class="x" data-a="close" data-v="${id}" aria-label="Close ${esc(t)}">×</button>`:''}</div><div class="pb">${fn(p)}</div></section>`}).join('')}</div>`).join('')}</div>
  <div class="act"><div class="seen"><div><i id="seenbar"></i></div><span id="seen"></span></div><button class="b way" data-a="ways">${w?`${w} in the way`:'Nothing in the way'} ${kb('ways')}</button><span class="seal"><svg viewBox="0 0 28 20" aria-hidden="true"><rect x="1" y="1" width="26" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M1 2l13 10L27 2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14" cy="12" r="4" fill="var(--high)"/></svg>Sift has sealed a guess</span>
  ${ns.length?`<button class="b p" data-a="send">Send ${ns.length} comment${ns.length>1?'s':''} ${kb('send')}</button>`:''}
  ${!code?'<button class="b no" data-a="showcode">Show the code to approve</button>':o.length?`<button class="b no" data-a="next">${o.length} question${o.length>1?'s':''} left</button>`:`<button class="b p" id="go" data-hold="${hold?1:''}" data-a="approve"><span>${hold?'Hold to approve':'Approve'} #${p.id}${ns.length?' anyway':''}</span>${kb('approve')}</button>`}</div></div>`}

// Count a line as seen only when it is inside its own panel's visible area
function look(){if(S.view!='pr')return;const p=P(S.id),s=V(p);
  $('main').querySelectorAll('.pb').forEach(b=>{const B=b.getBoundingClientRect(),M=$('main').getBoundingClientRect(),top=Math.max(B.top,M.top),bot=Math.min(B.bottom,M.bottom,b.querySelector('.answers')?.getBoundingClientRect().top??1e9);b.querySelectorAll('[data-l]').forEach(e=>{const r=e.getBoundingClientRect(),[f,i]=e.dataset.l.split(':');if(r.top>=top-1&&r.bottom<=bot+1&&p.f[f].ls[i].k&&!s.includes(e.dataset.l))s.push(e.dataset.l)})});
  if($('seen')){$('seen').textContent=seenText(p);$('seenbar').style.width=s.length/p.size*100+'%'}}

// ---- layouts
const mini=t=>{const l=parse(t);return `<span class="mini" aria-hidden="true">${l.map(c=>`<span style="flex-grow:${c.w}">${c.rows.map(r=>`<i class="${r=='q'||r=='whole'?'m':''}"></i>`).join('')}</span>`).join('')}</span>`};
function layoutsDlg(){const p=P(S.id),now=print(layout(p));
  dlg('layouts',`<p class="dim">Sift picked “${LAYS[p.lay][0]}” for this one. Drag a panel by its name to move it, or drag the gaps to resize.</p>
  <div class="lays">${[...Object.entries(LAYS).map(([k,[n,t]])=>[k,n,t]),...S.mine.map((t,i)=>['m'+i,'Yours '+(i+1),t])].map(([k,n,t])=>`<button data-a="lay" data-v="${k}" aria-pressed="${print(parse(t))==now}">${mini(t)}<span>${n}${k==p.lay?' (picked)':''}</span></button>`).join('')}</div>
  <h3>Panels</h3><div class="tog">${[...Object.keys(PAN).filter(k=>k!='q').map(k=>[k,PAN[k][0]]),...S.plugs.map((x,i)=>['x'+i,x.n])].map(([k,n])=>`<button data-a="panel" data-v="${k}" aria-pressed="${has(p,k)}">${esc(n)}</button>`).join('')}</div>
  <div class="acts"><button class="b p" data-a="savelay">Save this layout</button><button class="b" data-a="autolay">Let the PR pick again</button></div>`,{title:'Layout'})}
const take=(l,id)=>l.map(c=>({...c,rows:c.rows.filter(r=>r!=id)})).filter(c=>c.rows.length);
function dockTo(id,target,side){const p=P(S.id);let l=layout(p);if(id==target)return;l=take(l,id);const ci=l.findIndex(c=>c.rows.includes(target));if(ci<0)return;const c=l[ci],ri=c.rows.indexOf(target);
  if(side=='up'||side=='down')c.rows.splice(ri+(side=='down'),0,id);else{c.w/=2;l.splice(ci+(side=='right'),0,{w:c.w,rows:[id]})}
  setLay(p,l);render()}
function nudge(id,k){const p=P(S.id),l=layout(p),ci=l.findIndex(c=>c.rows.includes(id)),ri=l[ci].rows.indexOf(id);
  if(k=='ArrowUp'||k=='ArrowDown'){const t=l[ci].rows[ri+(k=='ArrowUp'?-1:1)];if(t)dockTo(id,t,k=='ArrowUp'?'up':'down')}
  else{const d=k=='ArrowLeft'?-1:1,n=l[ci+d];if(l[ci].rows.length>1)dockTo(id,l[ci].rows.find(r=>r!=id),d<0?'left':'right');else if(n)dockTo(id,n.rows.at(-1),'down')}
  document.querySelector(`[data-grip="${id}"]`)?.focus()}
function resize(ci,d){const p=P(S.id),l=layout(p),T=l.reduce((a,c)=>a+c.w,0),a=l[ci-1],b=l[ci],m=T*.16;d=Math.max(m-a.w,Math.min(b.w-m,d));a.w+=d;b.w-=d;return l}

let drag=null;
addEventListener('pointerdown',e=>{const g=e.target.closest('[data-grip]'),s=e.target.closest('[data-sp]');if(e.button||narrow.matches)return;
  if(g){drag={id:g.dataset.grip,x:e.clientX,y:e.clientY};e.preventDefault();g.focus()}
  if(s){const d=$('dock'),l=layout(P(S.id));drag={sp:+s.dataset.sp,x:e.clientX,k:l.reduce((a,c)=>a+c.w,0)/d.clientWidth};s.setPointerCapture(e.pointerId);e.preventDefault()}});
addEventListener('pointermove',e=>{if(!drag)return;
  if(drag.sp){const l=resize(drag.sp,(e.clientX-drag.x)*drag.k);drag.l=l;document.querySelectorAll('.dc').forEach((c,i)=>c.style.flexGrow=l[i].w);return}
  if(!drag.on&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  drag.on=1;document.body.classList.add('dragging');const g=$('ghost'),t=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-p]');
  if(!t||t.dataset.p==drag.id){g.hidden=true;drag.t=null;return}
  const r=t.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,s=[['left',x],['right',1-x],['up',y],['down',1-y]].sort((a,b)=>a[1]-b[1])[0][0];
  drag.t=t.dataset.p;drag.s=s;g.hidden=false;g.style.cssText=`left:${r.left+(s=='right'?r.width/2:0)}px;top:${r.top+(s=='down'?r.height/2:0)}px;width:${r.width/(s=='left'||s=='right'?2:1)}px;height:${r.height/(s=='up'||s=='down'?2:1)}px`});
const endDrag=()=>{const d=drag;drag=null;$('ghost').hidden=true;document.body.classList.remove('dragging');if(!d)return;if(d.sp&&d.l){setLay(P(S.id),d.l);render()}else if(d.t)dockTo(d.id,d.t,d.s)};
addEventListener('pointerup',endDrag);addEventListener('pointercancel',()=>{if(drag)drag.t=null;endDrag()});

// ---- plugins: one function, run in a worker with no network, with half a second to answer
const forPlug=p=>({id:p.id,title:p.t,by:p.by,risk:p.risk,files:p.f.map(f=>({path:f.path,added:f.ls.filter(l=>l.k=='a').map(l=>l.x),removed:f.ls.filter(l=>l.k=='d').map(l=>l.x)}))});
function runPlug(code,p){return new Promise(done=>{let w,u;const end=r=>{clearTimeout(t);w?.terminate();URL.revokeObjectURL(u);done(r)},t=setTimeout(()=>end({err:'Stopped: it took longer than half a second.'}),500);
  try{u=URL.createObjectURL(new Blob([`self.fetch=self.XMLHttpRequest=self.WebSocket=self.EventSource=self.importScripts=self.indexedDB=self.BroadcastChannel=undefined;const post=self.postMessage.bind(self);onmessage=e=>{let r;try{r={out:(0,eval)('('+e.data.code+'\\n)')(e.data.pr)};JSON.stringify(r)}catch(x){r={err:String(x.message||x)}}post(r)}`],{type:'text/javascript'}));
    w=new Worker(u);w.onmessage=e=>end(e.data);w.onerror=e=>end({err:e.message||'It could not start.'});w.postMessage({code,pr:forPlug(p)})}catch(x){end({err:String(x.message)})}})}
const draw=r=>r.err?`<p class="bad">${esc(r.err)}</p>`:!Array.isArray(r.out)?'<p class="bad">Return a list of things to show.</p>':r.out.slice(0,12).map(o=>{if(!o)return'';if(o.big!=null)return `<div class="big"><b>${esc(o.big)}</b><span>${esc(o.label??'')}</span></div>`;if(Array.isArray(o.list))return `<ul class="pl">${o.list.slice(0,20).map(x=>`<li><code>${esc(x)}</code></li>`).join('')}</ul>`;if(Array.isArray(o.bars)){const m=Math.max(1,...o.bars.map(b=>+b[1]||0));return o.bars.slice(0,20).map(b=>`<div class="pbar"><span>${esc(b[0])}</span><i style="width:${(+b[1]||0)/m*60}%"></i><b>${esc(b[1])}</b></div>`).join('')}return `<p class="lead">${esc(o.text??'')}</p>`}).join('');
const fillPlugs=()=>document.querySelectorAll('[data-plug]').forEach(async e=>{const r=await runPlug(S.plugs[+e.dataset.plug].c,P(S.id));if(e.isConnected)e.innerHTML=draw(r)});
