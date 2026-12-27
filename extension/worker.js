// Clicking the icon opens the pull request on screen in Sift. Nothing happens by itself.
import { link } from './link.js';
import { isOn, listen, SITES } from './sites.js';

// The icon is grey everywhere but on pull requests.
function setUp() {
  chrome.action.disable();
  chrome.declarativeContent.onPageChanged.removeRules(undefined, () => {
    chrome.declarativeContent.onPageChanged.addRules([
      {
        conditions: [
          new chrome.declarativeContent.PageStateMatcher({
            pageUrl: { urlMatches: '^https://github\\.com/[^/]+/[^/]+/pull/[0-9]+' },
          }),
        ],
        actions: [new chrome.declarativeContent.ShowAction()],
      },
    ]);
  });
}
chrome.runtime.onInstalled.addListener(setUp);
chrome.runtime.onInstalled.addListener(async () => {
  for (const site of SITES) if (await isOn(site)) await listen(site);
});
chrome.runtime.onStartup.addListener(setUp);

chrome.action.onClicked.addListener((tab) => {
  const to = link(tab.url ?? '');
  // The page itself follows the link, so Chrome can remember that GitHub may open Sift.
  if (to)
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (url) => {
        location.href = url;
      },
      args: [to],
    });
});
