/** Keeps the page itself on the phone, so that it opens without a signal. The queue is not in here: `index.ts` holds it. */
type Wait = Event & { waitUntil(p: Promise<unknown>): void };
type Asked = Wait & { request: Request; respondWith(r: Promise<Response>): void };
const me = self as unknown as {
  addEventListener(what: 'install' | 'activate', run: (e: Wait) => void): void;
  addEventListener(what: 'fetch', run: (e: Asked) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
};

const FILES = ['./', 'index.js', 'index.css', 'icon.png'];
/** All or none, so that an old page never runs with new code. */
const load = async () => (await caches.open('sift')).addAll(FILES.map((f) => new Request(f, { cache: 'no-store' })));

me.addEventListener('install', (e) => e.waitUntil(load().then(() => me.skipWaiting())));
me.addEventListener('activate', (e) => e.waitUntil(me.clients.claim()));
me.addEventListener('fetch', (e) => {
  const { request } = e;
  const page = request.mode === 'navigate';
  const { pathname } = new URL(request.url);
  if (request.method !== 'GET' || (!page && !FILES.some((f) => pathname.endsWith(`/${f}`)))) return;
  e.respondWith(
    caches
      .match(page ? new URL('./', self.location.href) : request, { ignoreSearch: true })
      .then((had) => had ?? fetch(request)),
  );
  // What is new shows at the next start. Out of reach, the old one stays.
  if (page) e.waitUntil(load().catch(() => {}));
});
