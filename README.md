<a href="https://xianglun0713.github.io/sift-apps/">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.png">
  <img src="docs/hero-light.png" alt="Sift, a Mac app with the review queue on the left, a summary with what to read in the middle, and the diff on the right">
</picture>
</a>

<h1 align="center">Most lines don't need you. Sift finds the ones that do.</h1>

<p align="center">
  A Mac app for your GitHub pull request queue. It shows what to read first, and leaves the decision to you.
</p>

<p align="center">
  <a href="https://xianglun0713.github.io/sift-apps/"><b>Try it in your browser</b></a>
  &nbsp;·&nbsp;
  <a href="#get-sift"><b>Get Sift</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/XiangLun0713/sift-apps/releases/latest"><b>See what is new</b></a>
</p>

## Know where to start

Every pull request gets a risk, by fixed rules, with the reasons beside it. Then `→` takes you from one place worth reading to the next.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/read-dark.png">
  <img src="docs/read-light.png" alt="A low risk pull request with the reason for its rating, and three places to read, each with a question">
</picture>

## Skip what only moved

Code that was moved, renamed or indented turns grey. The one new line inside it keeps its colour.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/notes/moved-dark.png">
  <img src="docs/notes/moved-light.png" alt="A function that moved to another file in grey, with its one new line in green">
</picture>

## One look before it goes

Write your own comments, or let Claude draft some and keep the good ones. You see it all on one sheet first, and your team gets an ordinary GitHub review.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/notes/send-dark.png">
  <img src="docs/notes/send-light.png" alt="The sheet Your review with one comment, two that stay behind and the three verdicts">
</picture>

## Make it yours

Move the panels, change the keys, and add plugins, themes and a pet from [the marketplace](https://xianglun0713.github.io/sift-apps/market/).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/notes/moving-dark.png">
  <img src="docs/notes/moving-light.png" alt="The same pull request in four themes, from white sand to black">
</picture>

## You decide, always

- **Nothing is posted without your click.** Then you have five seconds to take it back.
- **Only the repositories you choose.** Sift uses your own GitHub login, and has no analytics.
- **An AI is optional.** Connect Claude, Codex, Gemini or Grok, and choose which does what. It can hold a pull request back, but never lower its risk. Nothing goes to one you did not connect.

[What Sift sends, and where](docs/what-it-sends.md)

## Get Sift

Free and open source, for macOS 14 or later.

```sh
curl -fsSL https://raw.githubusercontent.com/XiangLun0713/sift-apps/main/install.sh | sh
```

Sift is not notarised by Apple. [Installation](INSTALLATION.md) says what that means, and has the first start, the known limits and how to remove it.

---

[Site](https://xianglun0713.github.io/sift-apps/) · [Installation](INSTALLATION.md) · [Help](guide) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT licence](LICENSE)
