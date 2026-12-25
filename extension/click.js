// Runs only on the sites you turned on in Options, and only looks at a link when you click it.
import { decide } from './decide.js';

addEventListener(
  'click',
  (event) => {
    const a = event.composedPath().find((e) => e instanceof HTMLAnchorElement);
    const to = a && decide(event, a.href, location.href);
    if (!to) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (to.sift) location.href = to.sift;
    // Chrome would download the page on ⌥ and a click.
    else if (location.hostname === 'github.com') location.href = to.github;
    else open(to.github, '_blank', 'noopener');
  },
  true,
);
