<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.png">
  <img src="docs/hero-light.png" alt="Sift, a Mac app with the review queue on the left, a summary with what to read in the middle, and the diff on the right">
</picture>

<p align="center">
  <a href="https://github.com/XiangLun0713/sift-apps/releases/latest"><img src="https://img.shields.io/github/v/release/XiangLun0713/sift-apps?label=release&color=1b1b1d" alt="Latest release"></a>
  <a href="https://github.com/XiangLun0713/sift-apps/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/XiangLun0713/sift-apps/check.yml?branch=main&label=checks" alt="Checks"></a>
  <img src="https://img.shields.io/badge/macOS-14%2B-1b1b1d" alt="macOS 14 or later">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1b1b1d" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#keys">Keys</a> · <a href="#what-it-sends-and-where">What it sends, and where</a> · <a href="#contributing">Contributing</a>
</p>

Sift is a Mac app for clearing your GitHub pull request queue. It lists what needs you, says how risky each change is and what to read first, and lets Claude draft review comments that you check before anything is posted.

## Know where to look

A summary, a risk rating with its reasons, and the few places worth reading. `←` and `→` take you through them, `A` approves, and `↓` goes on to the next one.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/read-dark.png">
  <img src="docs/read-light.png" alt="A low-risk pull request with the reasons for its rating, three places to read, and the diff at the first of them">
</picture>

## Let Claude draft, and decide yourself

Claude reads the whole code, checks each finding again, and writes in your tone. Keep, drop or edit every comment. **Nothing is posted before you do.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/draft-dark.png">
  <img src="docs/draft-light.png" alt="Two comments drafted by Claude: one kept, one waiting to be kept, dropped or edited">
</picture>

## Install

You need a Mac with macOS 14 or later and [GitHub's `gh`](https://cli.github.com), signed in with `gh auth login`. [Claude Code](https://claude.com/claude-code) is optional.

```sh
curl -fsSL https://raw.githubusercontent.com/XiangLun0713/sift-apps/main/install.sh | sh
```

This puts Sift in `~/Applications` and opens it. Run it again to update, or use the update button in the app. You can [read the script](install.sh) first.

**Sift is not notarised by Apple**, because that needs a paid developer account. The script checks the download against the checksum in the same release. If you download the app from [Releases](https://github.com/XiangLun0713/sift-apps/releases) with a browser instead, macOS blocks the first start: go to System Settings > Privacy & Security and choose **Open Anyway**.

**To build it yourself**, install [Bun](https://bun.sh) 1.5 or later, [Rust](https://rustup.rs) and Xcode's command line tools, then:

```sh
git clone https://github.com/XiangLun0713/sift-apps.git && cd sift-apps
bun install && bun run app
```

### First start

Sift asks three things: whether `gh` is ready, whose pull requests to show, and when Claude may read them. You can change all of it in Settings (`⌘,`).

## Everything it does

**Your queue**

- Every open pull request that asks for your review, across the organisations you choose, grouped by what it needs from you. Stacked pull requests show as one item.
- A fast lane for low-risk changes with green checks and no bugs found by a second read.
- Focus mode: say how much time you have, and Sift fills it.
- Snooze until tomorrow or the next push. The menu bar shows how many are waiting.
- `⌘K` finds any pull request in your organisations, every action, and any line in the diffs of your lists. Narrow it with `risk:high`, `from:kim`, `checks:failing` or `file:auth`, or ask in plain words and Claude writes the filters.

**Reviewing**

- Low, medium or high risk from fixed rules you can change, with facts from the diff such as an export that goes away. Point at the rating to see why.
- A summary, and the few places worth reading. `←` and `→` take you through them.
- A side-by-side diff. After your review, only what changed since. Hidden lines open on a click, and `⌘F` searches everything.
- Comments on lines, replies, reactions, suggested changes and pictures. Everything waits five seconds, so you can undo it.
- Checks at a glance, with the log of a failed one opened at its first error.

**With Claude, if you want it**

- Claude turns what needs your judgement into questions, each on its line. `Y` says it is fine, `C` puts a comment to the author in your review. Answering all of them approves nothing.
- One list says what is in the way: failed checks, open threads, open questions and files you have not opened.
- Take the questions with you: pair your phone under Settings, Phone, and answer them there, also without a signal. The answers go into your reviews on the Mac, where you still post them yourself. It is a page on the Home Screen, not a store app, and the phone needs to trust a certificate from your Mac first.
- Not sure about a line of your own PR? Start a comment on it on GitHub with "Unsure:", and it stands there as a question.
- Claude drafts a review with the whole code at hand, checks each finding again, and writes in your tone. You keep, edit or drop each comment. **Nothing is posted before you do.**
- When the author pushes, it checks your draft against the new code.
- It learns from what you change, in a file you can read and edit.

**With another AI, if you let it in**

- Codex, Gemini CLI, Claude Code or any AI that speaks MCP can read your queue and hand in review comments, under **Settings, AI sessions**. Each is off until you turn it on, for the organisations you choose.
- A comment must quote code that is in the diff, or Sift refuses it. You keep or drop each one. No AI can approve, post or merge through Sift.
- It can also stop and ask you to allow something, such as running a command. Your answer goes back to it, and Sift does nothing else with it.

**Your own pull requests**

- What blocks each one, and what is left to do on a draft.
- Mark ready, edit, update from the target branch, merge by the repository's rules, close and reopen.
- "Fix in Claude Code" opens your checkout on that branch, in Terminal or Rex.
- Alerts when one needs you: changes asked for, a new comment, failed checks, or ready to merge.

## Keys

| Key       |                                | Key         |                                      |
| --------- | ------------------------------ | ----------- | ------------------------------------ |
| `↑` `↓`   | Previous or next PR            | `A`         | Approve                              |
| `←` `→`   | Previous or next place to read | `D`         | Draft a review with Claude           |
| `Space`   | Scroll the diff                | `Y` `X` `E` | Keep, drop or edit a drafted comment |
| `B` `T`   | Description, Claude's take     | `C`         | Comment                              |
| `⌘K` `⌘F` | Search PRs, find in the diff   | `⌘⏎`        | Post                                 |
| `Q`       | Next question                  | `Y` `C`     | It's fine, or ask the author         |
| `1` `2`   | To review, yours               | `Z`         | Undo                                 |

`?` shows all of them.

## Open a PR from Chrome

Each release has `open-in-sift-extension.zip`. Unzip it, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick the folder. Click the icon on a pull request to open it in Sift, at the comment, file or commit you are looking at. It does nothing by itself.

Right-click the icon and choose **Options** to send every open pull request tab to Sift as one list, or to open pull request links with a click on GitHub and in Outlook on the web. Both are off until you use them, and Chrome asks you first.

## PR links in any app

On the **Links** page of the settings, turn on **Open PR links from other apps here**. macOS then asks to make Sift your default browser. A link to a PR of an owner you chose opens in Sift, also from a mail that Outlook wrapped. Everything else goes on to the browser you had. Turn it off there, or pick another browser in System Settings. Sift keeps no list of the links it passes on.

A link you copied works too. Paste it in Sift with ⌘V, anywhere outside a text box. The same page shows every way in, and can count what you still open GitHub for.

## What it sends, and where

- **GitHub:** Sift works through your own `gh` login, and only with the organisations you choose. It never sees your token's value beyond that tool.
- **Claude:** when Claude is on, the title, description, diff and comments of a pull request go to Claude through your own Claude Code account. For a drafted review, Claude can also read the rest of that repository's code. Reading in the background costs about US$0.10 for a typical PR at API prices, or counts towards your plan. Questions are one more read, when you stay on a pull request that is not low risk or press `Q`. Each version of the code is read once. Choose **Off** and nothing goes to Claude.
- **Another AI, only if you let it in:** the titles, descriptions, sizes and check results of the pull requests in the organisations you gave it, and the summaries Claude wrote. The diff goes too only if you turn that on. It goes to the company behind that AI, through its own session on your Mac.
- **This repository:** once a day Sift asks GitHub whether there is a new release.
- **Your phone, if you pair one:** open questions, the lines of code they are about, and the title and summary of those pull requests. Also the title, author, risk and checks of those you have read. All of it is encrypted and comes straight from your Mac over the network both are on. While a phone is paired, Sift listens on port 47438 for it. The phone never gets your GitHub login. An unpaired phone deletes its copy the next time it reaches your Mac, so pair only one that you lock.
- **Nowhere else.** There are no analytics. Everything Sift remembers is in `~/Library/Application Support/dev.sift.desktop` on your Mac, and is deleted 30 days after a pull request closes.

## Known limits

- GitHub.com only, not GitHub Enterprise Server.
- Tested on macOS 26 with Apple silicon. Intel Macs and macOS 14 and 15 should work, but nobody has tried them yet. Please report what you find.
- macOS may refuse alerts from the prebuilt app, because it is not notarised. Building it yourself with a free Apple Development certificate avoids that.

To remove Sift, pick another default browser if you let it take PR links, and delete `~/Applications/Sift.app` and the folder above.

## Contributing

Issues and pull requests are welcome. Most of the code is written by agents, so the rules are strict and checked by machine: point yours at [AGENTS.md](AGENTS.md), and run `bun run check` before you open a pull request. Security problems go [here](SECURITY.md).

[MIT licence](LICENSE)
