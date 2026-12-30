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

Sift is a Mac app for clearing your GitHub pull request queue. It lists what needs you, says how risky each change is and what to read first, and lets an AI of your choice draft review comments that you check before anything is posted.

- **One list** of what waits for you, and one of your own pull requests, by whose move it is.
- **Risk by fixed rules**, with the reasons, and the few places worth reading. `←` and `→` take you through them.
- **An AI you already use, if you want one.** Connect Claude, Codex, Gemini or Grok, and choose which does what. Claude can draft whole reviews. You keep, drop or edit each comment. Nothing is posted before you do.
- **Your way of working:** panels, keys, looks, plugins, and a pet if you like.

## Install

You need a Mac with macOS 14 or later and a GitHub account. An AI is optional: [Claude Code](https://claude.com/claude-code), [Codex](https://developers.openai.com/codex/cli), [Gemini CLI](https://geminicli.com) or [Grok](https://docs.x.ai/build/overview).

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

Press **Sign in with GitHub**, and type the code Sift shows on the page that opens. Sift brings GitHub's own command line tool, [`gh`](https://cli.github.com), for this. If you already use `gh` and are signed in, Sift uses that and skips this step.

Then it asks which repositories to show, and which AI may read them, if any. You can change both in Settings (`⌘,`).

## What it sends, and where

Sift works through your own GitHub login, and only in the repositories you choose. Nothing goes to an AI you did not connect. There are no analytics. [What it sends, and where](docs/what-it-sends.md) has all of it.

## Where to go next

| You want to            | Go to                                                   |
| ---------------------- | ------------------------------------------------------- |
| Do something in Sift   | [The help cards](guide), one for each thing             |
| See every key          | Press `?` in Sift                                       |
| Know what is new       | [Releases](https://github.com/XiangLun0713/sift-apps/releases) |
| Share a plugin or a look | [The marketplace](marketplace/README.md)              |
| Change Sift            | [AGENTS.md](AGENTS.md), for people and agents alike      |
| Report a security problem | [SECURITY.md](SECURITY.md)                           |

Issues and pull requests are welcome. Run `bun run check` before you open one.

## Known limits

- GitHub.com only, not GitHub Enterprise Server.
- Merging a whole stack at once has not been tried on the real GitHub yet.
- Tested on macOS 26 with Apple silicon. Intel Macs and macOS 14 and 15 should work, but nobody has tried them yet. Please report what you find.
- macOS may refuse alerts from the prebuilt app, because it is not notarised. Building it yourself with a free Apple Development certificate avoids that.

To remove Sift, pick another default browser if you let it take PR links, and delete `~/Applications/Sift.app` and the folder `~/Library/Application Support/dev.sift.desktop`.

[MIT licence](LICENSE)
