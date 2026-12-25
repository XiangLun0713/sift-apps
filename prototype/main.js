let bub=null,last='';
const NEEDPR=['fine','ask','approve','send','whole','peek','ways','layouts','guard','rule'];
const KEYBAR=()=>{const k=a=>S.map[a].toUpperCase(),z=S.out.length?[[k('undo'),'Undo','undo']]:[],e=[[k('pet'),'Pet','pet'],[k('tour'),'All 53 ideas','tour']];
  if(S.comp)return[['⌘⏎','Add','keep'],['Esc','Cancel','drop']];
  if(S.view=='day')return[...(plan().length?[['←','','left'],['→','Choose','right'],['⏎','Open','enter'],[k('mins'),'Minutes','mins']]:[]),[k('judge'),'Judgement','judge'],...z,...e];
  if(S.view=='pr'){const p=P(S.id);return[...(p.qs.length>1?[['←','','prev'],['→','Question','nextq']]:[]),[k('whole'),'Whole change','whole'],[k('layouts'),'Layout','layouts'],[k('skip'),'Next PR','skip'],[k('back'),'Last line','back'],['Esc','Your day','esc'],...z,...e]}
  return[[k('day'),'Your day','day'],[k('desk'),'Your desk','desk'],...z,...e]};
const VIEW={desk:deskHTML,day:dayHTML,pr:prHTML,judge:judgeHTML,keys:keysHTML,plugins:plugHTML,signin:signHTML,tour:tourHTML};

function render(o={}){
  const put=()=>{const m=$('main'),key=S.view+(S.view=='pr'?S.id:''),ae=document.activeElement,f=m.contains(ae)&&ae.dataset.a&&[ae.dataset.a,ae.dataset.v],top=m.scrollTop,sc={};
    if(key==last)m.querySelectorAll('.pan').forEach(e=>sc[e.dataset.p]=e.querySelector('.pb').scrollTop);
    m.innerHTML=VIEW[S.view](o.gone);m.dataset.view=S.view;
    document.querySelectorAll('#nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.a==S.view||(b.dataset.a=='enter'&&S.view=='pr')));
    $('find').querySelector('kbd').textContent='⌘K';
    $('keys').innerHTML=KEYBAR().map(([k,t,a])=>`<button data-a="${a}" aria-label="${t||'Previous'}"><kbd>${esc(k)}</kbd>${t}</button>`).join('')+'<small>Sample data</small>';
    m.scrollTop=key==last&&!o.top?top:0;last=key;
    m.querySelectorAll('.pan').forEach(e=>{const b=e.querySelector('.pb');b.scrollTop=o.top&&e.dataset.p=='q'?0:sc[e.dataset.p]||0;b.onscroll=()=>requestAnimationFrame(look)});
    if(f)[...m.querySelectorAll('[data-a]')].find(e=>e.dataset.a==f[0]&&e.dataset.v==f[1])?.focus({preventScroll:true});
    if(o.gone){const b=m.querySelector('.blk.gone'),c=b?.closest('.col');if(b){b.classList.remove('gone');c.style.flexGrow=c.dataset.g;b.offsetWidth;requestAnimationFrame(()=>{b.classList.add('gone');if(c.children.length==1)c.style.flexGrow=.001;setTimeout(()=>{if(b.isConnected)render()},520)})}}
    if(o.focus){const e=$(o.focus);if(e){e.focus();e.setSelectionRange?.(e.value.length,e.value.length);(e.closest('.comp')||e).scrollIntoView({block:'nearest'})}}
    if(o.line){const e=$('l'+o.line);e?.scrollIntoView({block:'center'});e?.classList.add('flash')}
    if(o.at){const e=$(o.at);e?.scrollIntoView({block:'center'});e?.classList.add('ring');setTimeout(()=>e?.classList.remove('ring'),1800)}
    look();fillPlugs();if(S.view=='plugins')tryPlug()};
  if(o.zoom&&document.startViewTransition&&!calm.matches){const t=document.startViewTransition(put);t.ready.catch(()=>{});t.finished.catch(()=>{})}else put();
  petHTML()}
const show=(v,o)=>{remember();S.view=v;S.comp=null;$('dlg').open&&$('dlg').close();render({zoom:1,...o})};

// ---- go back to the line you were on
function remember(){if(S.view!='pr')return;const h=S.hist,x={id:S.id,q:qi(P(S.id)),lay:S.lay[S.id],y:[...document.querySelectorAll('.pan')].map(e=>[e.dataset.p,e.querySelector('.pb').scrollTop])};if(JSON.stringify(h.at(-1))!=JSON.stringify(x))h.push(x);if(h.length>30)h.shift()}

// ---- the pet window. It answers, it speaks up, and it refuses to decide for you
const speak=(t,a,v,l)=>{bub={t,a,v,l};if(S.view=='desk')render();petHTML()};
function petHTML(){$('pet').innerHTML=S.pet&&S.view!='desk'?`<div class="petw" role="dialog" aria-label="Pet window"><div class="ph"><b>Pet</b><button class="x" data-a="pet" aria-label="Hide the pet">×</button></div><div class="pr1">${CAT()}<p role="status">${bub?bub.t+(bub.l?`<button data-a="${bub.a}" data-v="${bub.v}">${bub.l}</button>`:''):'Ask me something.'}</p></div><div class="tog"><button data-a="pat">What first?</button><button data-a="petnews">What changed?</button><button data-a="petno">Approve it for me</button><button data-a="petset">Settings</button></div></div>`:''}
const hello=()=>{const n=plan()[0];n?speak(`Start with ${n.by=='bot'?'the bot':n.by}’s #${n.id}. ${n.note?n.note+'.':n.min+' minutes.'}`,'go',n.id,'Open it'):speak('You’re clear. I’ll speak up when something needs you.')};

// ---- moving about
const go=(id,o)=>{remember();S.id=S.sel=id;S.view='pr';S.comp=null;$('dlg').open&&$('dlg').close();const p=P(id),f=open(p)[0];if(f!=null&&A(p)[qi(p)])S.q[id]=f;render({zoom:1,top:1,...o})};
const wantPR=()=>{if(S.view=='pr')return P(S.id);tell('Open a pull request first')};
const ensure=(p,id)=>{if(!has(p,id)){const l=layout(p);if(l.length>1)l.at(-1).rows.push(id);else l.push({w:40,rows:[id]});setLay(p,l)}};
const step=d=>{const p=P(S.id),n=qi(p)+d;if(n<0||n>=p.qs.length)return;S.q[p.id]=n;S.comp=null;render({top:1})};
function after(p){const o=open(p);S.comp=null;if(o.length)S.q[p.id]=o.find(i=>i>qi(p))??o[0];render({top:o.length>0})}
function finish(v,away){const p=away?P(away):P(S.id),n=N(p).length,hit=p.g==v;S.done[p.id]={v};S.score.push(hit?1:0);
  queue({pr:p.id,away:!!away,text:`${v=='approved'?`Approved #${p.id}`:`Sent ${n} comment${n>1?'s':''} on #${p.id}`}. ${hit?'Sift had guessed that':`Sift had guessed you’d ${p.g=='approved'?'approve':'comment'}`}`});
  document.activeElement?.blur?.();bub=null;if(S.pile&&!todo().length)S.pile=null;
  if(away)return render();
  const nx=plan()[0];if(nx)go(nx.id);else{S.view='day';render({gone:p})}}
const line2=v=>{const p=P(S.id);if(!has(p,'whole')){const l=layout(p),c=l.find(c=>c.rows.includes('q'));if(c)c.rows[c.rows.indexOf('q')]='whole';else l.unshift({w:60,rows:['whole']});setLay(p,l)}render({line:v})};

const ACT={
  desk(v){show('desk',v?{at:'d-'+v}:{})},day(){S.pile&&!todo().length&&(S.pile=null);show('day')},judge(v){show('judge',v?{at:'j-'+v}:{})},keys(){show('keys')},plugins(){show('plugins')},tour(){show('tour')},signin(){show('signin')},signed(){show('day')},
  section(v){show('day',{at:'s-'+v})},find(){palette()},search(v){palette(v)},shut(){$('dlg').close()},
  idea(v){const x=IDEAS.flatMap(([,a])=>a)[v];TRIED.add(+v);if(x[1]!='tour')ACT[x[1]](x[2],x[3]);else render()},
  order(v){S.order=v;S.sel=plan()[0]?.id;S.view=='day'?render():show('day')},unpile(){S.pile=null;render()},
  mins(v){if(S.view!='day')return;S.mins=v==null?{0:10,10:20,20:0}[S.mins]:+v;S.sel=plan()[0]?.id;render()},
  go(v){go(+v)},gq(v){const[i,q]=v.split('/');delete S.done[i];S.q[i]=+q;const p=P(i);delete A(p)[+q];S.notes[p.id]=N(p).filter(n=>n.q!=+q);go(+i);if(S.q[i]!=+q){S.q[i]=+q;render({top:1})}if(p.routine)ACT.ask()},
  enter(){const p=S.view=='day'?S.sel:plan()[0]?.id;p?go(p):show('day')},left(){move(-1)},right(){move(1)},
  q(v){S.q[S.id]=+v;S.comp=null;const p=P(S.id);if(!has(p,'q')){const l=layout(p),c=l.find(c=>c.rows.includes('whole'))||l[0];c.rows[Math.max(0,c.rows.indexOf('whole'))]='q';setLay(p,l)}render({top:1})},prev(){step(-1)},nextq(){step(1)},
  fine(){const p=wantPR(),i=p&&qi(p);if(!p?.qs[i])return;A(p)[i]='ok';S.notes[p.id]=N(p).filter(n=>n.q!=i);after(p)},
  ask(){const p=wantPR();if(!p)return;const i=qi(p),q=p.qs[i];if(!q||!has(p,'q'))return tell('Pick a line number to comment on it');const n=N(p).find(n=>n.q==i);S.comp={q:i,text:n?n.text:q.say,edit:!!n};render({focus:'words'})},
  on(v){const[f,l]=v.split(':').map(Number),p=P(S.id),n=N(p).find(n=>n.q==null&&n.f==f&&n.l==l);S.comp={f,l,text:n?n.text:'',edit:!!n};if(p.qs.length&&!has(p,'whole'))line2(f+'-'+l);render({focus:'words'})},
  keep(){const p=P(S.id),c=S.comp;if(!c)return;const same=n=>c.q!=null?n.q==c.q:n.q==null&&n.f==c.f&&n.l==c.l;S.notes[p.id]=N(p).filter(n=>!same(n));const t=c.text.trim();S.comp=null;if(t)N(p).push({q:c.q,f:c.f,l:c.l,text:t});
    if(c.q!=null){if(t)A(p)[c.q]='c';else delete A(p)[c.q];render()}else render()},
  drop(){S.comp=null;render()},
  whole(){const p=wantPR();if(!p||!p.qs.length)return;S.comp=null;const q=p.qs[qi(p)];has(p,'whole')?ACT.q(qi(p)):line2(q.f+'-'+q.l)},
  peek(){const p=wantPR();if(p)ACT.panel('peek')},ways(){const p=wantPR();if(p)ACT.panel('ways')},
  panel(v){const p=P(S.id),l=layout(p);if(has(p,v)){const t=take(l,v);if(t.length)setLay(p,t)}else{ensure(p,v)}render();if($('dlg').open&&dlgNow=='layouts')layoutsDlg()},close(v){ACT.panel(v)},
  showcode(){const p=P(S.id),l=layout(p);l.unshift({w:60,rows:['q']});setLay(p,l);render()},
  layouts(v){if(v&&!(+v==S.id&&S.view=='pr'))go(+v);if(wantPR())layoutsDlg()},
  lay(v,id){if(id)go(+id);const p=P(S.id);S.lay[p.id]=v[0]=='m'&&S.mine[+v.slice(1)]?S.mine[+v.slice(1)]:LAYS[v][1];render();if(dlgNow=='layouts'&&$('dlg').open)layoutsDlg()},
  savelay(){S.mine.push(print(layout(P(S.id))));layoutsDlg()},autolay(){delete S.lay[S.id];render();layoutsDlg()},
  toline(v){line2(v)},tofail(){const p=P(S.id),i=p.f[p.fail.f].ls.findIndex(l=>l.x.includes(p.fail.at));line2(p.fail.f+'-'+i)},
  guard(v){const p=wantPR();if(!p)return;if(!v){const q=p.qs[qi(p)];if(!q)return tell('Click the dot beside a line to guard it');v=q.f+':'+q.l}const[f,i]=v.split(':').map(Number),k=gkey(p.f[f],p.f[f].ls[i]);if(S.guards[k]){delete S.guards[k];tell('Stopped guarding that line')}else{S.guards[k]=1;tell('Guarded. Your queue will stop at any pull request that changes it')}render()},
  rule(v){let p;if(v){go(+v);p=P(S.id);if(!N(p).some(n=>n.q!=null)){A(p)[0]='c';S.notes[p.id]=[...N(p),{q:0,text:p.qs[0].say}];S.q[p.id]=0;render()}}else p=wantPR();if(!p)return;
    const n=N(p).find(n=>n.q==qi(p))||N(p).find(n=>n.q!=null);if(!n)return tell('Ask about something first, then turn it into a script');
    dlg('rule',`<label for="rsay">Say this</label><textarea id="rsay">${esc(n.text)}</textarea><label for="rfind">When a new line contains</label><input id="rfind" type="text" spellcheck="false" autocomplete="off" value="${esc(p.qs[n.q].at)}"><div id="rtest"></div><div class="acts"><button class="b p" data-a="addrule">Keep the script</button></div><p class="dim">It can hold a pull request back. It can never wave one through.</p>`,{title:'Never say it again'});ACT.testrule()},
  testrule(){const f=$('rfind').value.trim();$('rtest').innerHTML=f?`<h3>Tried on your 7 pull requests just now</h3><div class="try7">${PRS.map(p=>{const n=hitsRule(p,{find:f}).length;return `<div class="${n?'hit':''}"><b>#${p.id}</b><span>${n?n+' hit'+(n>1?'s':''):'Quiet'}</span></div>`}).join('')}</div>`:''},
  addrule(){const find=$('rfind').value.trim(),say=$('rsay').value.trim();if(!find||!say)return;S.rules.push({find,say});$('dlg').close();tell('Kept. You’ll find it under Judgement');render()},unrule(v){S.rules.splice(v,1);render()},untaste(v){S.taste.splice(v,1);render()},
  next(){const p=P(S.id),o=open(p);if(o.length)ACT.q(o.find(i=>i>qi(p))??o[0])},
  approve(){const p=wantPR();if(p&&!open(p).length&&(has(p,'q')||has(p,'whole')))finish('approved')},
  send(){const p=wantPR();if(p&&N(p).length)finish('commented')},
  skip(){const t=plan().length>1?plan():todo(),i=t.indexOf(P(S.id)),n=S.view=='pr'?t[(i+1)%t.length]:t[0];n&&(n.id!=S.id||S.view!='pr')?go(n.id):show('day')},
  back(){const h=S.hist;if(!h.length)return tell('Read a pull request first. This brings you back to the line you left');const x=h.pop();S.id=S.sel=x.id;S.view='pr';S.comp=null;S.q[x.id]=x.q;if(x.lay)S.lay[x.id]=x.lay;render({zoom:1});for(const[p,y]of x.y){const e=document.querySelector(`[data-p="${p}"] .pb`);if(e)e.scrollTop=y}},
  backdemo(){go(471);ACT.q(2);show('day');tell(`You left #471 at its last question. Press ${S.map.back.toUpperCase()} to go back to it`)},
  esc(){S.comp?ACT.drop():S.open?(S.open=null,render()):S.view=='day'?show('desk'):S.view!='desk'&&show('day')},
  undo(){const o=S.out.pop();if(!o)return;clearTimeout(timers[o.k]);if(o.pr){delete S.done[o.pr];S.score.pop();toast();o.away?render():go(o.pr)}else{if(o.id==507)S.opened=false;else if(o.was)S.own[o.own]=o.was;else delete S.own[o.own];S.view='day';toast();render()}},
  see(v){S.open=O(v).act&&!S.own[v]&&!O(v).direct?+v:null;bub=null;show('day',{at:'own'+v})},
  own(v){const o=own().find(o=>o.id==v);if(v==503||o.direct){queue({own:o.id,was:S.own[o.id],text:o.did||'Merged #503'});S.own[o.id]=o.then||{at:4,who:'good',p:'Merged just now, watching for errors',act:null};return render()}
    S.open=S.open==+v?null:+v;render(S.open&&o.say?{focus:'reply'}:{})},
  reply(v){const o=O(+v);S.own[o.id]=o.then;S.open=null;queue({own:o.id,text:o.did});render()},
  plan(v){S.planned=v;S.plan={yes:'You said yes. lee can start building.',simple:'You asked lee to try remembering the last two addresses first.',no:'You said no, before any code was written.'}[v];render()},
  allow(v){S.yes[v]='yes';tell(`${ASKS[v].by} can do that once`);render()},refuse(v){S.yes[v]='no';tell(`${ASKS[v].by} was refused`);render()},
  digest(){dlg('digest',`<textarea id="dig" style="min-height:180px" aria-label="Digest">Morning all. Three reviews hold up the most work today:\n\n#495 Keep the basket offline, lee, 4 minutes. Waiting 3 days.\n#506 Round totals in the tests too, lee, 1 minute.\n#466 Show delivery dates in the list, me, 6 minutes. I’ll do it this morning.</textarea><p class="dim">Sorted by how many people each one unblocks.</p><div class="acts"><button class="b p" data-a="digcopy">Copy for the team</button></div>`,{title:'Today’s digest',focus:'dig'})},
  digcopy(){const t=$('dig');navigator.clipboard?.writeText(t.value).then(()=>{$('dlg').close();tell('Copied. Nothing was sent')},()=>{t.select();tell('Select it and copy')})},
  openpr(){if(S.opened)return ACT.see(507);dlg('openpr',`<p class="dim">Branch <code>fix/empty-basket</code>, pushed 20 minutes ago</p><label for="ot">Title</label><input id="ot" type="text" value="${NEWPR.t}"><label for="ob">Why</label><textarea id="ob">The basket shows a blank page when it’s empty. This adds one line of text and a button back to the shop.</textarea>
    <div class="price"><b>3 min</b><span>is what this asks of kim. Your last ten asked for 6 on average.</span></div><div id="self"></div><div class="acts"><button class="b" data-a="selfcheck">Check it privately first</button><button class="b p" data-a="opened">Open and ask kim</button></div>`,{title:'Open a pull request'})},
  selfcheck(){$('self').innerHTML='<div class="sug"><p><b>One thing you’d ask someone else:</b> the button has no test. Only you can see this.</p><div class="acts"><button class="b" data-a="selfdone">I’ll add one</button></div></div>'},selfdone(){$('self').innerHTML='<p class="dim">Noted on your branch. Nobody else saw it.</p>'},
  opened(){NEWPR.t=$('ot').value.trim()||NEWPR.t;S.opened=true;queue({id:507,text:'Opened #507 and asked kim'});show('day',{at:'own507'})},
  git(){const W=['See the comments','Look at a stack','Re-run a check','Edit a comment','Something else'];dlg('git',`<p class="lead">Sift asks first, for a week. By Friday this is the list of what to build.</p><div class="what">${W.map(w=>`<button class="b" data-a="for" data-v="${w}">${w}</button>`).join('')}</div>`,{title:'What do you need on GitHub?'})},
  for(v){S.hub[v]=(S.hub[v]||0)+1;$('dlg').close();const p=S.view=='pr'&&P(S.id),in_={'See the comments':'talk','Look at a stack':'stack'}[v];if(in_&&p){if(!has(p,in_))ACT.panel(in_);tell('That’s already here')}else{tell(in_?'Sift can show that inside a pull request. Counted':'Counted. The real app would now open GitHub');if(S.view=='judge')render()}},
  pet(){S.pet=!S.pet;if(S.pet)hello();petHTML()},petopen(){if(S.view=='desk'||S.view=='tour')show('day');S.pet=true;hello();petHTML()},pat(){hello()},
  petnews(){speak(S.own[503]?'Checks passed on your #503. Nothing else moved.':'sam replied on #492, and photo errors rose after #487.','see',S.own[503]?503:487,'Show me')},petno(){speak('No. That one is always yours.')},
  petset(){const L={review:'Someone needs your review',mine:'Your own work changes',other:'Everything else'};dlg('petset',`<p class="dim">For each kind of news, the pet can speak, keep count or ignore it.</p>${Object.keys(L).map(k=>`<div class="lvl"><span>${L[k]}</span><div class="seg">${['Speak','Count','Ignore'].map(v=>`<button data-a="lvl" data-v="${k}/${v}" aria-pressed="${S.level[k]==v}">${v}</button>`).join('')}</div></div>`).join('')}`,{title:'What the pet speaks up about'})},
  lvl(v){const[k,l]=v.split('/');S.level[k]=l;ACT.petset()},
  // the desk
  link(){S.q[471]=1;delete A(P(471))[1];delete S.done[471];go(471);S.q[471]=1;render({top:1})},
  vacuum(){S.vac=true;S.pile=TABS.filter(i=>!S.done[i]);if(!S.pile.length)S.pile=null;show('day')},
  lid(){S.lid=!S.lid;if(S.lid){if(S.phone!='off')S.phone='q';return render()}const b=S.bag;S.bag=[];for(const x of b)put1(x);render();if(b.length)tell(`${b.length} answer${b.length>1?'s':''} came in from your phone`)},
  pairup(){S.phone='home';render();tell('Paired. Your GitHub login stayed on the Mac')},phone(v){S.phone=v;render()},
  pans(v){const n=nextQ();if(!n)return;const x={id:n[0].id,i:n[1],v};S.lid?S.bag.push(x):put1(x);render()},
  wapprove(v){if(S.wsure!=v){S.wsure=+v;return render()}S.wsure=0;finish('approved',+v)},
  ai(v){const T=S.term,m=todo().reduce((a,p)=>a+p.min,0);if(S.lid){T.push(['out','The Mac is asleep, so Sift can’t answer.']);return render()}
    if(v=='what')T.push(['in','What’s waiting?'],['out',plan()[0]?`${todo().length} reviews, ${m} minutes. #${plan()[0].id} first.`:'Nothing. The queue is clear.']);
    if(v=='approve')T.push(['in','Approve #466 for me'],['out bad','Sift gives me no approve button. Only you can.']);
    if(v=='suggest'){T.push(['in','Suggest a comment on #482']);if(S.done[482]||S.sug[482]?.length)T.push(['out','Already done.']);else{S.sug[482]=[{by:'Gemini',text:'wait() makes this test take three seconds. Could it use a fake clock?',f:1,l:2}];T.push(['out','Left in Sift for you to keep or drop. <button data-a="go" data-v="482">See it</button>'])}}
    render()},
  sugkeep(v){const p=P(S.id),s=S.sug[p.id].splice(v,1)[0];S.notes[p.id]=[...N(p).filter(n=>!(n.f==s.f&&n.l==s.l)),{f:s.f,l:s.l,text:s.text}];render()},sugdrop(v){S.sug[S.id].splice(v,1);render()},
  // keys and plugins
  key(v){const a=Object.keys(S.map).find(x=>S.map[x]==v);if(a&&a!=keySel){keySel=a}else if(!a)setKey(v);render()},keyset(v){S.map={...KEYDEF};for(const[a,k]of Object.entries(KEYSETS[v]))swapKey(S.map,a,k);S.set=v;render()},
  plugex(v){S.plug=+v;S.code=PLUGS[v].c;render()},plugpr(v){plugPr=+v;render()},
  install(){S.plugs.push({n:S.plug==null?'My plugin':PLUGS[S.plug].n,c:S.code});const p=P(plugPr);ensure(p,'x'+(S.plugs.length-1));go(p.id)},
  reset(){Object.values(timers).forEach(clearTimeout);S=fresh();bub=null;TRIED.clear();toast();render();news()}
};
const put1=({id,i,v})=>{const p=P(id),q=p.qs[i];A(p)[i]=v;S.notes[id]=N(p).filter(n=>n.q!=i);if(v=='c')N(p).push({q:i,text:q.say});for(let j=0;j<q.n;j++){const k=q.f+':'+(q.l+j);if(p.f[q.f].ls[q.l+j].k&&!V(p).includes(k))V(p).push(k)}};
const setKey=k=>{swapKey(S.map,keySel,k);S.set='';tell(`${NAME[keySel]} is now ${k.toUpperCase()}`)};
function move(d){const t=plan();if(!t.length)return;const i=t.findIndex(p=>p.id==S.sel);S.sel=t[(i+d+t.length)%t.length].id;render();$('main').querySelector('.blk.on')?.scrollIntoView({block:'nearest'})}

// ---- approving risky changes takes a held press, longer for higher risk.
let ht=null;
const press=()=>{const b=$('go');if(!b)return P(S.id)&&!has(P(S.id),'q')&&!has(P(S.id),'whole')?tell('Show the code first'):0;if(!b.dataset.hold)return ACT.approve();if(ht)return;const ms=P(S.id).risk=='high'?1500:700;b.style.setProperty('--ms',ms+'ms');b.classList.add('hold');ht=setTimeout(()=>{ht=null;ACT.approve()},ms)};
const release=()=>{clearTimeout(ht);ht=null;$('go')?.classList.remove('hold')};
addEventListener('pointerdown',e=>{if(e.button==0&&e.target.closest('#go')?.dataset.hold)press()});
for(const x of['pointerup','pointercancel','blur'])addEventListener(x,release);
addEventListener('contextmenu',e=>{if(e.target.closest('#go'))e.preventDefault()});

document.addEventListener('click',e=>{const h=e.target.closest('[data-h]');if(h)return pick(+h.dataset.h);if(e.target==$('pal')||e.target==$('dlg'))return e.target.close();
  const b=e.target.closest('[data-a]');if(!b||(b.id=='go'&&b.dataset.hold&&e.detail))return;
  if(b.closest('#nav'))$('nav').scrollLeft=b.offsetLeft-60;ACT[b.dataset.a]?.(b.dataset.v||undefined)});
document.addEventListener('input',e=>{const i=e.target.id;if(i=='words')S.comp.text=e.target.value;if(i=='in'){hi=0;found()}if(i=='rfind')ACT.testrule();if(i=='code'){S.code=e.target.value;tryPlug()}});
document.addEventListener('submit',e=>{e.preventDefault();const v=$('tin').value.trim();if(v){S.taste.push(v);render({focus:'tin'})}});
const pick=i=>{const h=hits[i];if(!h)return;$('pal').close();const[a,v]=h;if(a=='line'){const[id,l]=v.split('/');go(+id);line2(l)}else if(a=='approve'){const p=wantPR();if(p)open(p).length?ACT.next():p.risk=='low'?ACT.approve():tell(`Hold ${S.map.approve.toUpperCase()} to approve this one`)}else if(NEEDPR.includes(a)&&v==null&&S.view!='pr')tell('Open a pull request first');else ACT[a](v)};
$('pal').addEventListener('keydown',e=>{if(e.key=='ArrowDown'||e.key=='ArrowUp'){e.preventDefault();hi=(hi+(e.key=='ArrowDown'?1:-1)+hits.length)%(hits.length||1);$('res').querySelectorAll('button').forEach((b,i)=>{b.setAttribute('aria-selected',i==hi);if(i==hi)b.scrollIntoView({block:'nearest'})})}else if(e.key=='Enter'){e.preventDefault();if(!e.repeat)pick(hi)}});

document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()=='k'){e.preventDefault();return $('pal').open?$('pal').close():palette()}
  if($('pal').open||$('dlg').open)return;
  const t=e.target,typing=/TEXTAREA|INPUT/.test(t.tagName);
  if(typing){if((e.metaKey||e.ctrlKey)&&e.key=='Enter'){e.preventDefault();if(t.id=='words')ACT.keep();if(t.id=='reply')ACT.reply(S.open)}else if(e.key=='Escape'){e.preventDefault();t.id=='code'||t.id=='tin'?t.blur():ACT.esc()}return}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  const k=e.key.length==1?e.key.toLowerCase():e.key,btn=t.tagName=='BUTTON',arrow=k.startsWith('Arrow');
  if(arrow&&t.dataset?.grip){e.preventDefault();return nudge(t.dataset.grip,k)}
  if(arrow&&t.dataset?.sp){e.preventDefault();const p=P(S.id),l=resize(+t.dataset.sp,k=='ArrowLeft'||k=='ArrowUp'?-4:4),n=t.dataset.sp;setLay(p,l);render();document.querySelector(`[data-sp="${n}"]`)?.focus();return}
  if(e.repeat&&!arrow){if(btn&&(k=='Enter'||k==' '))e.preventDefault();return}
  if(k=='Escape')return ACT.esc();
  if(S.view=='keys'&&k.length==1&&k!=' '){e.preventDefault();setKey(k);return render()}
  if(S.view=='day'&&(k=='ArrowLeft'||k=='ArrowRight')){e.preventDefault();return move(k=='ArrowLeft'?-1:1)}
  if(S.view=='pr'&&(k=='ArrowLeft'||k=='ArrowRight')){e.preventDefault();return step(k=='ArrowLeft'?-1:1)}
  if(k=='Enter'&&!btn&&(S.view=='day'||S.view=='desk'))return S.view=='desk'?ACT.day():ACT.enter();
  const a=Object.keys(S.map).find(a=>S.map[a]==k);if(!a)return;e.preventDefault();
  if(a=='approve'){const p=wantPR();return p&&(open(p).length?ACT.next():press())}
  ACT[a]()});
document.addEventListener('keyup',e=>{if(e.key.toLowerCase()==S.map.approve)release()});

// ---- something changes while you work: it waits on your day, and the pet mentions it if you let it
let nw;
const news=()=>{clearTimeout(nw);nw=setTimeout(()=>{S.own[503]={at:3,who:'you',p:'Approved, and checks just passed',act:'Merge'};if(S.level.mine=='Speak')speak('Checks passed on your #503. It’s ready to merge.','see',503,'Show me');if(S.view=='day'&&!S.open)render()},40000)};

const hot=window.claude?.hot,start=d=>{if(d?.S)S={...fresh(),...d.S,out:[]};render();toast();if(!S.own[503])news()};
hot?.snapshot?.(()=>({S}));
hot?.ready?hot.ready(start):start(hot?.data);
