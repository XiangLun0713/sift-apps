// Sample pull requests. Every review shows one or more questions; `at` is text on the first line the question is about.
const PRS=[
{id:471,t:'Expire sign-in tokens after a day',by:'sam',risk:'high',min:8,rank:2,age:'2 days',col:1,facts:['High: touches sign-in','Changes a stored format','Checks pass'],
files:[['src/auth/token.ts',12,` export type Token = {
   id: string;
   userId: string;
   issuedAt: number;
+  expiresAt?: number;
 };
 
+const DAY = 24 * 60 * 60 * 1000;
+
 export function readToken(raw: string): Token | null {
   const token = parse(raw);
   if (!token) return null;
-  return token;
+  if (!token.expiresAt) return null;
+  if (token.expiresAt < Date.now()) return null;
+  return token;
 }
 
 export function issueToken(userId: string): Token {
   const now = Date.now();
-  return { id: newId(), userId, issuedAt: now };
+  return { id: newId(), userId, issuedAt: now, expiresAt: now + DAY };
 }`],['src/auth/session.ts',40,` export async function currentUser() {
   const token = readToken(store.get('token'));
-  if (!token) return null;
+  if (!token) {
+    store.remove('token');
+    return null;
+  }
+  const left = token.expiresAt - Date.now();
+  if (left < HOUR) {
+    await refresh(token);
+  }
   return loadUser(token.userId);
 }`],['src/auth/token.test.ts',8,` describe('readToken', () => {
+  it('refuses a token that has expired', () => {
+    const old = issueAt(Date.now() - 2 * DAY);
+    expect(readToken(old)).toBeNull();
+  });
+
+  it('keeps a token from this morning', () => {
+    const fresh = issueAt(Date.now() - 3 * HOUR);
+    expect(readToken(fresh)).not.toBeNull();
+  });
 });`]],
qs:[{f:0,at:'if (!token.expiresAt)',n:1,t:'Tokens from before today have no expiry. Sign everyone out at once?',why:'Every token already on a phone fails this line, so each person signs in again after the update.',say:'This signs out everyone who already has a token. Could we treat a missing expiry as issuedAt plus a day instead?',peek:'readToken'},
{f:0,at:'token.expiresAt < Date.now()',n:1,t:'This trusts the phone’s own clock. Is that enough?',why:'Setting the phone back a day keeps an old token alive here. Nothing in this change checks it on the server.',say:'Date.now() is the phone’s clock. Does the server also refuse an expired token?'},
{f:1,at:'const left',n:4,t:'A token refreshes only in its last hour. Fine for someone who opens the app once a day?',why:'Open it at 09:00 every morning and the token has just expired, so they would sign in daily.',say:'Someone who opens the app once a day never reaches the last hour. Could it refresh on any use after the first hour?',peek:'refresh'}],
peek:{readToken:['src/push/register.ts:22|const t = readToken(raw)!;','src/deeplink/open.ts:41|if (readToken(raw)) go(url);'],refresh:['src/api/client.ts:88|await refresh(token);']}},

{id:466,t:'Show delivery dates in the list',by:'kim',risk:'medium',min:6,rank:1,age:'3 days',col:0,note:'Unblocks 2 people',facts:['Medium: 3 screens change','Stack of 2, read as one','Checks pass'],
files:[['src/orders/date.ts',1,`+export function deliveryDay(iso: string | null): string {
+  if (!iso) return 'Soon';
+  const day = new Date(iso);
+  return day.toLocaleDateString('en-GB', {
+    day: 'numeric',
+    month: 'short',
+    timeZone: 'UTC',
+  });
+}`],['src/orders/OrderRow.tsx',14,` export function OrderRow({ order }: Props) {
   return (
     <Row onPress={() => open(order.id)}>
       <Title>{order.name}</Title>
-      <Status value={order.status} />
+      <Stack>
+        <Status value={order.status} />
+        <Small>{deliveryDay(order.deliverAt)}</Small>
+      </Stack>
     </Row>
   );
 }`],['src/orders/OrderList.tsx',30,`   const orders = useOrders();
-  const sorted = orders;
+  const sorted = [...orders].sort(
+    (a, b) => Date.parse(a.deliverAt) - Date.parse(b.deliverAt),
+  );
 
   return <List data={sorted} render={OrderRow} />;`]],
qs:[{f:0,at:"timeZone: 'UTC'",n:1,t:'Dates are worked out in UTC. Will an early delivery show the wrong day?',why:'A parcel due at 07:00 in Kuala Lumpur is still the day before in UTC.',say:'With UTC, a 07:00 delivery in Kuala Lumpur shows as the day before. Could this use Asia/Kuala_Lumpur?',peek:'deliveryDay'},
{f:2,at:'const sorted = [',n:3,t:'What happens to orders with no date when the list is sorted?',why:'Date.parse(null) is NaN, and a sort that compares NaN gives no fixed order.',say:'Orders without a date make this compare NaN, so the order can jump about. Could they always go last?'}],
peek:{deliveryDay:['src/orders/OrderDetail.tsx:57|<Text>{deliveryDay(o.deliverAt)}</Text>']}},

{id:451,t:'Keep the cart when the session ends',by:'ana',risk:'medium',min:4,rank:3,age:'5 days',col:2,note:'Back after your comment',facts:['Medium: stores data on the phone','Only what’s new since you looked','Checks pass'],
files:[['src/cart/store.ts',18,` export function saveCart(cart: Cart) {
-  disk.set('cart', cart);
+  disk.set('cart', { ...cart, savedAt: Date.now() });
 }
 
 export function loadCart(): Cart | null {
   const cart = disk.get('cart');
+  if (!cart) return null;
+  if (Date.now() - cart.savedAt > 30 * DAY) {
+    disk.remove('cart');
+    return null;
+  }
   return cart;
 }`]],
qs:[{f:0,at:'cart.savedAt > 30 * DAY',n:4,t:'You asked for an age limit. Ana chose 30 days. Happy with that?',why:'Your comment on 22 Dec: “A saved cart shouldn’t live for ever.” This is the reply.',say:'Thanks. 30 days feels long for prices to stay right. Would 7 work?',peek:'loadCart'}],
peek:{loadCart:['src/app/start.ts:19|const cart = loadCart() ?? empty;','src/cart/CartScreen.tsx:33|const saved = loadCart();']}},

{id:482,t:'Retry failed orders with a growing delay',by:'kim',risk:'medium',min:3,rank:4,age:'2 days',col:2,facts:['Medium: sends orders','2 checks still running'],
files:[['src/orders/submit.ts',16,` const MAX_ATTEMPTS = 5;
 
-export async function submitOrder(order: Order) {
-  return send(order);
+export async function submitOrder(order: Order, attempt = 1): Promise<Result> {
+  const result = await send(order);
+  if (result.ok) return result;
+  if (attempt >= MAX_ATTEMPTS) {
+    await park(order, result.error);
+    return result;
+  }
+  await wait(2 ** attempt * 100);
+  return submitOrder(order, attempt + 1);
 }`],['src/orders/submit.test.ts',9,`+it('parks an order after five tries', async () => {
+  send.mockResolvedValue({ ok: false });
+  await submitOrder(order);
+  expect(park).toHaveBeenCalledOnce();
+});`]],
qs:[{f:0,at:'const result = await send',n:2,t:'Is sending twice safe when only the reply was lost?',why:'The first try may have worked. No order key is sent, so the server can’t tell a retry from a new order.',say:'If the reply is lost but the order went through, this sends it again. Can we send the same key on each try?',peek:'send'}],
peek:{send:['src/api/orders.ts:12|export const send = (o: Order) => post("/orders", o);']}},

{id:490,t:'Bump the date library',by:'bot',risk:'medium',min:2,rank:5,age:'1 day',col:3,facts:['Medium: only the lockfile moved','Checks pass'],
files:[['bun.lock',204,`     "typescript": ["typescript@5.9.3"],
-    "date-kit": ["date-kit@4.1.0"],
+    "date-kit": ["date-kit@4.2.0"],
     "zod": ["zod@4.1.5"],`]],
qs:[{f:0,at:'date-kit@4.2.0',n:1,t:'The lockfile moved but package.json didn’t. Did you expect that?',why:'Sift never rates a lockfile-only change as low, because new code arrives with no diff to read.',say:'What asked for this bump? package.json is unchanged.'}],peek:{}},

{id:479,t:'Explain how to run the tests',by:'lee',risk:'low',min:1,rank:6,age:'2 days',col:3,facts:['Low: words only','Checks pass'],
files:[['README.md',31,` ## Tests
 
-Run the tests.
+Run every test with \`bun test\`.
+Run one file with \`bun test src/cart\`.`]],qs:[],peek:{}},
{id:475,t:'Rename the cart helpers',by:'ana',risk:'low',min:1,rank:7,age:'2 days',col:3,facts:['Low: rename only, no uses left behind','Checks pass'],
files:[['src/cart/total.ts',4,`-export function calc(cart: Cart) {
+export function cartTotal(cart: Cart) {
   return cart.items.reduce((sum, i) => sum + i.price, 0);
 }`],['src/cart/CartScreen.tsx',52,`-      <Total value={calc(cart)} />
+      <Total value={cartTotal(cart)} />`]],qs:[],peek:{}}];


// What the wider app knows about each one. `g` is the verdict Sift sealed before you looked, `p` how sure it was.
const MORE={
471:{g:'commented',p:58,lay:'callers',waits:2,note:'3 screens use it',fact:'Claude’s read reused: only main moved',talk:[['lee','Does the watch app read this token too?'],['sam','No, it asks the phone each time.']]},
466:{g:'commented',p:71,lay:'stack',waits:3,unsure:{f:2,at:'(a, b) =>',say:'Not sure this is right when a date is missing.'},stack:[{id:465,t:'Send delivery dates from the API',by:'kim',n:34,s:'Approved by lee'},{id:466,t:'Show delivery dates in the list',by:'kim',n:22,s:'Waiting for you'}],
 clash:{own:498,file:'src/orders/OrderList.tsx'},pics:1,talk:[['kim','Design is happy with “Soon” for orders with no date.']]},
451:{g:'approved',p:64,lay:'one',waits:5,talk:[['you','A saved cart shouldn’t live for ever.'],['ana','Agreed. It now goes after 30 days.']]},
482:{g:'commented',p:52,lay:'check',waits:2,talk:[],fail:{name:'unit tests',f:1,at:'await submitOrder',log:['bun test src/orders','','✓ sends an order once','✗ parks an order after five tries','    took 3012 ms, the limit is 1000 ms','    at src/orders/submit.test.ts:9','','1 failed, 41 passed']}},
490:{g:'commented',p:80,lay:'one',waits:1,routine:1,talk:[]},
479:{g:'approved',p:97,lay:'read',waits:2,talk:[]},
475:{g:'approved',p:95,lay:'read',waits:2,fact:'Removes 1 export, no uses left',talk:[]}};
for(const p of PRS)Object.assign(p,MORE[p.id]);
PRS.find(p=>p.id==482).facts=['Medium: sends orders','1 check failed'];
PRS.find(p=>p.id==475).facts=['Low: rename only','Checks pass'];

// Your own pull requests. `at` is the step: Checks, First review, Approval, Merge, After. `then` is what pressing the button leads to.
const OWN=[
{id:498,t:'Speed up the order list',at:0,who:'you',p:'1 check failed',act:'See the error',pre:'src/orders/OrderList.test.tsx:48\n  Expected: 20 rows\n  Received: 19 rows\n\n> 48 | expect(rows()).toHaveLength(20);',btn:'Fix in Claude Code',did:'Claude is fixing #498',then:{who:'them',p:'Claude is fixing the failed check',act:null}},
{id:492,t:'Split the payment form',at:2,who:'you',p:'sam asked for one change',act:'Reply to sam',thread:'Could the card field keep its value when someone goes back a step?',say:'Good catch. It now stays until the form is sent.',btn:'Send',did:'Replied on #492',then:{who:'them',p:'Back with sam, just now',act:null}},
{id:501,t:'Checkout in three steps',at:3,who:'you',p:'Stack of 3, all approved',act:'Merge the stack',direct:1,did:'Merging #499, #500 and #501 in order',then:{at:4,who:'good',p:'All 3 merged, watching for errors',act:null}},
{id:506,t:'Round totals in the tests too',at:1,who:'you',p:'Opened for you by Claude, 4 lines, low risk',act:'Look first',pre:"- expect(total(cart)).toBe(10.004);\n+ expect(total(cart)).toBe(10);\n\n- expect(total(half)).toBe(5.002);\n+ expect(total(half)).toBe(5);",btn:'Looks right, ask lee',did:'Asked lee to review #506',then:{who:'them',p:'Waiting on lee, just now',act:null}},
{id:487,t:'Load product photos sooner',at:4,who:'you',p:'Merged 2 hours ago, photo errors are up',act:'See what broke',pre:'Photo errors, per hour\n  before the merge   2\n  since the merge   31\n\nFirst seen in src/photos/preload.ts:14',btn:'Draft a revert',did:'Drafted a revert of #487',then:{p:'Revert drafted, waiting for checks',who:'them',act:null}},
{id:495,t:'Keep the basket offline',at:1,who:'them',p:'lee has had it for 3 days',act:'Nudge lee',say:'Hi lee, #495 is waiting on your first review. It’s about 4 minutes, and the part to look at is how two baskets merge.',btn:'Send',did:'Nudged lee about #495',then:{p:'Nudged lee just now',act:null}},
{id:503,t:'Round order totals the same way',at:0,who:'them',p:'2 checks still running',act:null}];
const NEWPR={id:507,t:'Say something when the basket is empty',at:1,who:'them',p:'Opened just now, waiting on kim',act:null};
const PLAN={by:'lee',t:'Let people save two addresses',a:[['What’s the problem?','People order to work and to home, and retype one each time.'],['How does this help?','A second saved address, picked at checkout.'],['Is there a simpler way?','Remember the last two used. No new screen.'],['Does it fit?','Yes, the address form already exists.']]};
const ASKS=[{by:'Claude Code',t:'wants to run <code>bun install</code> in the shop app'},{by:'Gemini',t:'wants to push to <code>fix/photo-errors</code>'}];

// Layouts are one line of text: columns split by |, panels in a column split by /, then a width.
const LAYS={one:['One question','q:68 | review:32'],read:['Read it all','whole:70 | review:30'],check:['Failed check','log:38 | q:62'],stack:['Stack','stack/pics:32 | q:68'],pics:['Pictures','pics:44 | q:56'],callers:['Who uses it','q:62 | peek/talk:38'],all:['Mission control','ways/talk:24 | q/log:50 | review/peek:26']};

// Verdicts before today, for the judgement page. 1 = the sealed guess matched.
const PAST=[1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,1,1,0,1,1];
const SCARS=[['#388','Cache product prices','Reverted after 6 days',2],['#402','New search box','Two fixes since',1],['#371','Move the date helpers','Quiet',0],['#395','Split the basket screen','Quiet',0],['#410','Drop the old icons','Quiet',0],['#366','Upgrade the router','One fix since',1],['#379','Shorter welcome text','Quiet',0],['#415','Log out after a day away','Quiet',0]];
const TASTE=['Ask what happens when a date is missing.','Anything that sends money or orders needs one key per try.','Naming is up to the author. Don’t comment on it.','Files saved on the phone need an age limit.'];

const PLUGS=[
{n:'Missing tests',c:`pr => {
  const code = pr.files.filter(f => /\\.tsx?$/.test(f.path) && !/test/.test(f.path));
  const tests = pr.files.filter(f => /test/.test(f.path));
  return [
    { big: code.length, label: 'code files changed' },
    { big: tests.length, label: 'test files changed' },
    { text: code.length && !tests.length ? 'No test moved with this code.' : 'Nothing to chase.' },
  ];
}`},
{n:'Clock watch',c:`pr => {
  const hits = pr.files.flatMap(f =>
    f.added.filter(l => l.includes('Date.now')).map(l => l.trim()));
  return hits.length
    ? [{ big: hits.length, label: 'lines trust this clock' }, { list: hits }]
    : [{ text: 'No clocks here.' }];
}`},
{n:'Where the lines are',c:`pr => [
  { bars: pr.files.map(f => [f.path.split('/').pop(), f.added.length + f.removed.length]) },
]`}];

// All 53 ideas from the overview page, in its order. [name, action to jump there, argument]. No action: it has nothing to look at.
const IDEAS=[
['Start',[['Sign in with GitHub','signin'],['Review your own draft','openpr'],['PRs agents open for you','see',506],['Open a PR from Sift','openpr'],['Ask before the code','section','plan']]],
['Find',[['Fix the ⌘K bug','search','#466'],['Search every queued diff','search','Date.now'],['Filters, then questions','search','risk:high from:sam'],['Each PR as one shape','day']]],
['Judge',[['Close the risk gap','go',490],['Structural facts','go',475],['Peek','lay','callers',471],['Question queue','go',466],['Sealed guess','judge','guess'],['Confession line','gq','466/1'],['Breakpoints','go',482]]],
['Wait less',[['Sort yours by next action','section','own'],['Digest and 24 h nudge','digest'],['Rank by what it unblocks','order','unblocks'],['Price tag','openpr'],['Asked and given','section','given']]],
['Follow through',[['One list of blockers','lay','all',482],['Read the whole stack','lay','stack',466],['Back after a push','go',451],['Merge native stacks','see',501],['Watch after the merge','see',487],['Collision forecast','section','clash']]],
['Learn',[['Score from your keys','judge','guess'],['Routine drafts, you decide','gq','490/0'],['Scar tissue','judge','scars'],['Taste file','judge','taste'],['K: never say it again','rule',466]]],
['Keys and panels',[['One press, one approval','go',466],['Keyboard as settings','keys'],['Layouts that fit the PR','layouts',466],['Go back to the line','backdemo']]],
['Phone and watch',[['Scan to pair','desk','phone'],['The packed bag','desk','lid'],['Watch and widgets','desk','watch']]],
['Doors in and out',[['PR links open in Sift','desk','chat'],['Any AI through MCP','desk','term'],['Plugins','plugins'],['A week without GitHub','git'],['Tab vacuum','desk','tabs'],['One inbox for every yes','section','yes']]],
['Company',[['Desktop pet','desk','deskpet'],['Pet window','petopen']]],
['Speed',[['Stop writing on every read'],['Skip refreshes with no news'],['Skip rereads after a main merge','go',471]]],
['Before every build',[['Four questions','section','plan'],['Status words','section','plan'],['Ask once, then build','rule',466]]]];
