const LOGO='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="13" height="13" rx="2" fill="var(--high)"/><rect x="16" y="1" width="7" height="13" rx="2" fill="var(--medium)"/><rect x="1" y="16" width="22" height="7" rx="2" fill="var(--low)"/></svg>';
// ---- judgement
function judgeHTML(){const h=S.score,r=h.filter(Boolean).length,hub=Object.entries(S.hub);
  return `<div class="side"><section class="guess" id="j-guess"><h1>Sift guessed ${r} of your last ${h.length} verdicts</h1><div class="dots2" role="img" aria-label="${r} right, ${h.length-r} wrong">${h.map((x,i)=>`<i class="${x?'':'no'} ${i>=PAST.length?'new':''}"></i>`).join('')}</div><p>Filled means it guessed right. It seals each guess before you look, and every key you press is a mark. Finish a review to add one.</p></section>
  <section id="j-scars"><h2>Which approvals came back to bite?</h2><p class="dim">Checked 30 days after each merge</p><div class="scars">${SCARS.map(([i,t,s,k])=>`<div class="k${k}"><b>${t}</b><span>${i} · ${s}</span></div>`).join('')}</div></section>
  <div class="pair"><section id="j-taste"><h2>Your taste file</h2><p class="dim">Written from your verdicts. Claude reads it before it asks you anything.</p><ul class="taste">${S.taste.map((t,i)=>`<li><span>${esc(t)}</span><button class="x" data-a="untaste" data-v="${i}" aria-label="Remove">×</button></li>`).join('')}</ul><form id="tf"><input id="tin" type="text" aria-label="Add a line" placeholder="Add something you care about"><button class="b">Add</button></form></section>
  <section id="j-rules"><h2>Scripts from your comments</h2>${S.rules.length?S.rules.map((r,i)=>`<div class="card"><p><b>${esc(r.say)}</b></p><code>${esc(r.find)}</code><p class="dim">Can hold a pull request back. Can never wave one through.</p><button class="b" data-a="unrule" data-v="${i}">Remove</button></div>`).join(''):`<p class="dim">None yet. Leave a comment on a review, then press ${kb('rule')}.</p><button class="b" data-a="rule" data-v="466">Try it on #466</button>`}
  <h2 style="margin-top:32px">Why you went to GitHub</h2>${hub.length?hub.map(([k,n])=>`<div class="pbar"><span>${k}</span><i style="width:${n*18}%"></i><b>${n}</b></div>`).join(''):`<p class="dim">No trips yet. Press ${kb('git')} and Sift asks what for.</p>`}</section></div></div>`}

// ---- keyboard as settings
const ROWS=['1234567890-=','qwertyuiop[]','asdfghjkl;\'','zxcvbnm,./?'];let keySel='approve';
function keysHTML(){const at=k=>Object.keys(S.map).find(a=>S.map[a]==k);
  return `<div class="side"><div class="top"><h1>Press a key to move “${NAME[keySel]}”</h1><div class="seg" role="group" aria-label="Start from">${Object.keys(KEYSETS).map(k=>`<button data-a="keyset" data-v="${k}" aria-pressed="${S.set==k}">${k}</button>`).join('')}</div></div>
  <div class="board">${ROWS.map((r,i)=>`<div style="--in:${i}">${[...r].map(k=>{const a=at(k);return `<button class="${a?'has':''} ${a==keySel?'on':''} ${a=='approve'||a=='send'?'hot':''}" data-a="key" data-v="${esc(k)}" aria-label="${esc(k)}${a?': '+NAME[a]:', free'}"><b>${esc(k.toUpperCase())}</b><span>${a?NAME[a]:''}</span></button>`}).join('')}</div>`).join('')}</div>
  <p class="dim">Pick an action on the board, then press its new key. If that key is taken, the two swap. ⌘K, Enter, Esc and the arrows stay put.</p>
  <h2 style="margin-top:34px">Approving takes longer when it matters more</h2><div class="heavy">${[['low','Low risk','One tap'],['medium','Medium','Hold 0.7 seconds'],['high','High','Hold 1.5 seconds']].map(([k,t,d])=>`<div class="${k}"><b>${t}</b><span>${d}</span></div>`).join('')}</div><p class="dim">One press approves one pull request, never two.</p></div>`}

// ---- plugin workbench
let plugPr=482;
function plugHTML(){return `<div class="side"><div class="top"><h1>A plugin is one function</h1><div class="seg" role="group" aria-label="Examples">${PLUGS.map((p,i)=>`<button data-a="plugex" data-v="${i}" aria-pressed="${S.plug==i}">${p.n}</button>`).join('')}</div></div>
  <div class="bench"><section><h2>A pull request goes in</h2><textarea id="code" spellcheck="false" autocapitalize="off" aria-label="Plugin code">${esc(S.code)}</textarea><p class="dim">Return any of <code>{ big, label }</code>, <code>{ text }</code>, <code>{ list }</code> or <code>{ bars }</code>. It sees code, so it gets no network and none of Sift’s buttons.</p></section>
  <section><h2>A panel comes out</h2><div class="tog">${PRS.map(p=>`<button data-a="plugpr" data-v="${p.id}" aria-pressed="${plugPr==p.id}">#${p.id}</button>`).join('')}</div><div class="out" id="out" aria-live="polite"></div><button class="b p" data-a="install">Add it as a panel on #${plugPr}</button></section></div></div>`}
let pt;const tryPlug=()=>{clearTimeout(pt);pt=setTimeout(async()=>{const r=await runPlug(S.code,P(plugPr));if($('out'))$('out').innerHTML=draw(r)},150)};

// ---- sign in
const signHTML=()=>`<div class="sign">${LOGO}<h1>See who is waiting on you</h1><p>Sift opens GitHub once in your browser. No terminal.</p><button class="b p" data-a="signed">Sign in with GitHub</button><small>In this prototype, nothing is sent anywhere.</small></div>`;

// ---- all 53
const TRIED=new Set();let ideaN=0;
function tourHTML(){let n=0;const flat=IDEAS.flatMap(([,a])=>a),off=flat.filter(a=>!a[1]).length;
  return `<div class="side"><div class="top"><h1>${flat.length-off} of the ${flat.length} ideas are in here</h1></div><p class="lead" style="margin:-8px 0 26px">Tap one to go to it. All of them are proposals, and none is agreed.</p><div class="ideas">${IDEAS.map(([h,a])=>`<section><h2>${h}</h2>${a.map(x=>{const i=n++;return x[1]?`<button data-a="idea" data-v="${i}" class="${TRIED.has(i)?'did':''}">${x[0]}</button>`:`<p>${x[0]}<small>Speed work, nothing to see</small></p>`}).join('')}</section>`).join('')}</div></div>`}

// ---- find
let hits=[],hi=0;
function palette(t=''){$('in').value=t;hi=0;found();if(!$('pal').open)$('pal').showModal();$('in').focus()}
function found(){
  const raw=$('in').value.trim(),w=raw.toLowerCase().split(/\s+/).filter(Boolean),risk=w.find(x=>x.startsWith('risk:'))?.slice(5),from=w.find(x=>x.startsWith('from:'))?.slice(5),
  txt=w.filter(x=>!/^(risk|from):/.test(x)).join(' '),ok=p=>(!risk||p.risk.startsWith(risk))&&(!from||p.by.startsWith(from)),has=s=>s.toLowerCase().includes(txt),out=[];hits=[];
  const add=(h,a)=>{if(a.length)out.push(`<h3>${h}</h3>`+a.map(([html,act,v])=>{hits.push([act,v]);const i=hits.length-1;return `<button data-h="${i}" aria-selected="${i==hi}" tabindex="-1">${html}</button>`}).join(''))};
  const dot=p=>`<i class="${p.risk}"></i>`,q=PRS.filter(p=>!S.done[p.id]&&ok(p));
  add('Waiting for your review',q.filter(p=>has(p.t+' #'+p.id+' '+p.by)).map(p=>[`<span>${dot(p)}${p.t}</span><small>#${p.id} ${p.by}</small>`,'go',p.id]));
  if(txt.length>1)add('In every change you’ve been asked to read',q.flatMap(p=>p.f.flatMap((f,fi)=>f.ls.map((l,i)=>[l,i]).filter(([l])=>has(l.x)).map(([l,i])=>[`<code>${dot(p)}${esc(l.x.trim())}</code><small>#${p.id}, line ${l.n}</small>`,'line',p.id+'/'+fi+'-'+i]))).slice(0,14));
  if(!risk&&!from){add('Yours',txt?own().filter(o=>has(o.t+' #'+o.id)).map(o=>[`<span>${o.t}</span><small>#${o.id}</small>`,'see',o.id]):[]);
    add('Actions',Object.keys(NAME).filter(a=>has(NAME[a])).map(a=>[`<span>${NAME[a]}</span>${kb(a)}`,a]));
    add('Settings',[['Keyboard','keys'],['Plugins','plugins'],['What the pet speaks up about','petset'],['Start the demo again','reset']].filter(a=>has(a[0])).map(([t,a])=>[`<span>${t}</span>`,a]));
    if(txt.length>2)add('Ideas',IDEAS.flatMap(([,a])=>a).map((x,i)=>[x,i]).filter(([x])=>x[1]&&has(x[0])).map(([x,i])=>[`<span>${x[0]}</span>`,'idea',i]))}
  $('res').innerHTML=out.join('')||'<h3>Nothing matches. Try part of a title, some code, or risk:high.</h3>'}
