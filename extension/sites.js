/** Where a click on a PR link can open Sift. Each is off until you turn it on, and Chrome asks you too. */
export const SITES = [
  { id: 'github', name: 'On GitHub', matches: ['https://github.com/*'] },
  {
    id: 'outlook',
    name: 'In Outlook on the web',
    matches: [
      'https://outlook.office.com/*',
      'https://outlook.office365.com/*',
      'https://outlook.cloud.microsoft/*',
      'https://outlook.live.com/*',
    ],
  },
];
const access = (site) => ({ origins: site.matches });

/** Chrome keeps the answer, so there is no second place that could say something else. */
export const isOn = (site) => chrome.permissions.contains(access(site));

const drop = (site) => chrome.scripting.unregisterContentScripts({ ids: [site.id] }).catch(() => {});

/** Chrome forgets the script when the extension is updated, so this runs again then. */
export async function listen(site) {
  await drop(site);
  await chrome.scripting.registerContentScripts([
    { id: site.id, matches: site.matches, js: ['click.js'], runAt: 'document_start' },
  ]);
}
/** Only works from a click. */
export const ask = (site) => chrome.permissions.request(access(site));

export async function forget(site) {
  await drop(site);
  await chrome.permissions.remove(access(site));
}
