import { links } from './link.js';
import { ask, forget, isOn, listen, SITES } from './sites.js';

const get = (id) => document.getElementById(id);
const say = (text) => {
  get('said').textContent = text;
};
const tabs = (n) => `${n} ${n === 1 ? 'PR' : 'PRs'}`;
const [github] = SITES;
let sent = [];

for (const site of SITES) {
  const label = document.createElement('label');
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: site.id });
  label.append(box, ` ${site.name}`);
  get('sites').append(label);
  isOn(site).then((on) => {
    box.checked = on;
  });
  box.addEventListener('change', async () => {
    // Chrome only asks as long as the click is fresh, so nothing may come before this.
    if (box.checked && (await ask(site))) await listen(site);
    else await forget(site);
    box.checked = await isOn(site);
  });
}

get('send').addEventListener('click', async () => {
  // Asking again for what is on already answers yes at once.
  if (!(await ask(github))) return say('Without that, Sift cannot tell which tabs are pull requests.');
  const open = await chrome.tabs.query({ url: github.matches });
  if (!get('github').checked) await forget(github);
  const { count, left, to, has } = links(open.map((t) => t.url));
  if (!to) return say('No pull request is open in a tab.');
  sent = open.filter((t) => has(t.url)).map((t) => t.id);
  say(`Sent ${tabs(count)} to Sift.${left ? ` ${tabs(left)} did not fit. Close these and send again.` : ''}`);
  get('close').hidden = false;
  location.href = to;
});

get('close').addEventListener('click', async () => {
  // One that you closed yourself meanwhile is no reason to keep the others.
  await Promise.allSettled(sent.map((id) => chrome.tabs.remove(id)));
  get('close').hidden = true;
  say('Closed.');
});
