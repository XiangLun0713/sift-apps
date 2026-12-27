import { fromAddress, toAddress } from '../src/links/address.ts';
import { link } from './link.js';

const key = (at) => at && `${at.owner}/${at.repo}/${at.number}`.toLowerCase();

/**
 * What a click on a link does: open Sift, open GitHub because ⌥ was held, or null to leave it to the page.
 * `here` is the address of the page, because the tabs of a PR are links to that same PR.
 */
export function decide(event, href, here) {
  // A page can make up a click, but not a trusted one.
  if (!event.isTrusted || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey) return null;
  const at = fromAddress(href);
  if (!at || key(at) === key(fromAddress(here))) return null;
  // Written out again, so an Outlook link is never visited.
  const short = toAddress(at);
  return event.altKey ? { github: short } : { sift: link(short) };
}
