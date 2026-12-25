const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const calm=matchMedia('(prefers-reduced-motion:reduce)'),narrow=matchMedia('(max-width:820px)');

// ---- read the diffs once
for(const p of PRS){
  p.f=p.files.map(([path,start,text])=>{let o=start,n=start;return{path,ls:text.split('\n').map(r=>{const k=r[0]=='+'?'a':r[0]=='-'?'d':'';const l={k,x:r.slice(1),n:k=='d'?o:n};if(k!='a')o++;if(k!='d')n++;return l})}});
  p.qs.forEach((q,i)=>{q.l=p.f[q.f].ls.findIndex(l=>l.x.includes(q.at)&&l.k!='d');if(q.l<0)throw Error('No line for '+p.id+' '+q.at);for(let j=0;j<q.n;j++)p.f[q.f].ls[q.l+j].q=i});
  p.size=p.f.flatMap(f=>f.ls).filter(l=>l.k).length;
}
const P=id=>PRS.find(p=>p.id==id),O=id=>[NEWPR,...OWN].find(p=>p.id==id);

// ---- keys. One table, so every label, the keyboard page and the handler agree
const KEYDEF={fine:'y',ask:'c',approve:'a',send:'s',skip:'n',whole:'w',peek:'i',ways:'x',layouts:'l',rule:'k',guard:'b',back:'[',undo:'z',mins:'m',settings:',',list:'\\',pet:'p',git:'g',yours:'2',you:'1',judge:'j',openpr:'o',tour:'?'};
const NAME={fine:'It’s fine',ask:'Ask the author',approve:'Approve',send:'Send comments',skip:'Next pull request',whole:'See the whole change',peek:'Who uses this',ways:'What’s in the way',layouts:'Layout',rule:'Never say it again',guard:'Guard this line',back:'Back to the last line',undo:'Undo the last send',mins:'How long have you got',pet:'Show or hide the pet',git:'Go to GitHub',you:'PRs to review',yours:'Your own PRs',settings:'Settings',list:'Hide or show the list',judge:'Your judgement',openpr:'Open a pull request',tour:'All 53 ideas'};
const KEYSETS={Sift:{},Vim:{skip:'j',undo:'u',ask:'i',layouts:'w'},Gmail:{skip:'j',approve:'e',ask:'r'}};
const swapKey=(m,a,k)=>{const o=Object.keys(m).find(x=>m[x]==k);if(o)m[o]=m[a];m[a]=k;return m};
const kb=a=>`<kbd>${esc(S.map[a].toUpperCase())}</kbd>`;

// ---- everything that can change
const fresh=()=>({tab:'you',at:{k:'pr',id:466},page:null,col:1,w1:290,w2:410,preset:'today',frame:'three',secs:null,openSec:{},pin:{},id:466,q:{},ans:{},notes:{},seen:{},done:{},out:[],mins:0,planned:null,wsure:0,order:'unblocks',pile:null,comp:null,open:null,own:{},opened:false,plan:null,yes:{},
  petm:'window',petwas:'window',petat:'list',petout:false,pets:[],petid:1,stay:false,min:false,cnt:0,level:{review:'Speak',mine:'Speak',other:'Count'},map:{...KEYDEF},set:'Sift',lay:{},mine:[],hist:[],guards:{'src/orders/submit.ts|return send(order);':1},rules:[],
  lid:false,phone:'off',bag:[],term:[['out','Connected to Sift. I can read and suggest.']],sug:{},vac:false,score:[...PAST],taste:[...TASTE],hub:{},plugs:[],code:PLUGS[0].c,plug:0});
let S=fresh();
const RANK={unblocks:[466,471,451,482,490,479,475],unsure:[482,471,451,466,490,475,479]};
const todo=()=>RANK[S.order].map(P).filter(p=>!S.done[p.id]&&(!S.pile||S.pile.includes(p.id)));
const plan=()=>{let left=S.mins||999;return todo().filter(p=>p.min<=left&&(left-=p.min,true))};
const A=p=>S.ans[p.id]||(S.ans[p.id]={}),N=p=>S.notes[p.id]||(S.notes[p.id]=[]),V=p=>S.seen[p.id]||(S.seen[p.id]=[]);
const qi=p=>S.q[p.id]||0,open=p=>p.qs.map((_,i)=>i).filter(i=>!A(p)[i]);
const own=()=>[...(S.opened?[NEWPR]:[]),...OWN].map(o=>({...o,...S.own[o.id]}));
const given=()=>2+Object.keys(S.done).length;
// Guarded lines: a dot stays on a line, and your queue stops at any pull request that changes it
const gkey=(f,l)=>f.path+'|'+l.x.trim();
const hitsGuard=p=>p.f.flatMap((f,fi)=>f.ls.map((l,i)=>[l,fi,i]).filter(([l])=>l.k&&S.guards[gkey(f,l)]));
const hitsRule=(p,r)=>p.f.flatMap((f,fi)=>f.ls.map((l,i)=>[l,fi,i]).filter(([l])=>l.k=='a'&&l.x.includes(r.find)));

// ---- code
const KW=/^(export|const|function|return|if|await|async|type|null|let|import|from|new)$/;
const paint=(x,p)=>{let out='',m;const re=/(\/\/.*$)|("[^"]*"|'[^']*'|`[^`]*`)|(\b\d[\d_]*\b)|([A-Za-z_$][\w$]*)|([\s\S])/g;
  while(m=re.exec(x)){const t=esc(m[0]);out+=m[1]?`<span class="c">${t}</span>`:m[2]?`<span class="s">${t}</span>`:m[3]?`<span class="n">${t}</span>`:m[4]&&KW.test(m[4])?`<span class="k">${t}</span>`:m[4]&&p&&Object.hasOwn(p.peek,m[4])?`<button class="pk" data-a="peek" title="Who else uses this?">${t}</button>`:t}
  return out};
const line=(p,f,i,o={})=>{const F=p.f[f],l=F.ls[i],g=S.guards[gkey(F,l)],v=f+':'+i;return `<div class="ln ${l.k} ${o.hit?'hit':''}" data-l="${v}" ${o.id?`id="l${f}-${i}"`:''}><button class="gd ${g?'on':''}" tabindex="-1" data-a="guard" data-v="${v}" aria-label="${g?'Stop guarding':'Guard'} line ${l.n}" aria-pressed="${!!g}"></button>${o.id?`<button class="no" tabindex="-1" data-a="on" data-v="${v}" aria-label="Comment on line ${l.n}">${l.n}</button>`:`<u>${l.n}</u>`}<s>${l.k=='a'?'+':l.k=='d'?'−':''}</s><span>${paint(l.x,p)}</span></div>`};

// ---- one dialog for the small jobs
let dlgNow=null;
function dlg(name,html,o={}){dlgNow=name;$('dlg').innerHTML=`<div class="dh"><h2>${o.title}</h2><button class="b" data-a="shut" aria-label="Close">Close <kbd>Esc</kbd></button></div>${html}`;if(!$('dlg').open)$('dlg').showModal();if(o.focus)$(o.focus)?.focus()}

// ---- undo: each send has its own five seconds
const timers={};let note='',nt;
function toast(){const o=S.out.at(-1);$('toast').innerHTML=o?`<div><span>${o.text}${S.out.length>1?`, and ${S.out.length-1} more waiting`:''}</span><button data-a="undo">Undo ${kb('undo')}</button></div><i style="animation-duration:${Math.max(0,o.end-Date.now())}ms"></i>`:note?`<div><span style="padding:10px 10px 10px 0">${note}</span></div>`:''}
const tell=t=>{note=t;clearTimeout(nt);toast();nt=setTimeout(()=>{note='';toast()},4500)};
function queue(o){o.end=Date.now()+5000;o.k=Date.now()+Math.random();S.out.push(o);timers[o.k]=setTimeout(()=>{S.out=S.out.filter(x=>x.k!=o.k);toast();if(!S.comp)0},5000);note='';toast()}
