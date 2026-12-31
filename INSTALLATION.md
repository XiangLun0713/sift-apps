# Install Sift

You need a Mac with macOS 14 or later and a GitHub account. An AI is optional: [Claude Code](https://claude.com/claude-code), [Codex](https://developers.openai.com/codex/cli), [Gemini CLI](https://geminicli.com) or [Grok](https://docs.x.ai/build/overview).

```sh
curl -fsSL https://raw.githubusercontent.com/XiangLun0713/sift-apps/main/install.sh | sh
```

This puts Sift in `~/Applications` and opens it. You can [read the script](install.sh) first.

## Not notarised by Apple

Notarising needs a paid developer account, which Sift does not have. The script checks the download against the checksum in the same release instead.

If you download the app from [Releases](https://github.com/XiangLun0713/sift-apps/releases) with a browser, macOS blocks the first start. Go to System Settings > Privacy & Security and choose **Open Anyway**.

## First start

1. Press **Sign in with GitHub**, and type the code Sift shows on the page that opens. Sift brings GitHub's own command line tool, [`gh`](https://cli.github.com), for this. If you already use `gh` and are signed in, Sift uses that and skips this step.
2. Choose which repositories to show, and which AI may read them, if any. You can change both in Settings (`⌘,`).

To practise first, press `⌘K` and pick **Try Sift on made-up PRs**. Nothing in it is real, and nothing is sent.

## Update

Use the update button in the app, or quit Sift and run the install command again.

## Known limits

- GitHub.com only, not GitHub Enterprise Server.
- Merging a whole stack at once has not been tried on the real GitHub yet.
- Tested on macOS 26 with Apple silicon. Intel Macs and macOS 14 and 15 should work, but nobody has tried them yet. Please [report what you find](https://github.com/XiangLun0713/sift-apps/issues).
- macOS may refuse alerts from the prebuilt app, because it is not notarised. [Building it yourself](CONTRIBUTING.md#build-it-yourself) with a free Apple Development certificate avoids that.

## Remove Sift

1. If you let Sift take links to pull requests, pick another default browser.
2. Delete `~/Applications/Sift.app` and the folder `~/Library/Application Support/dev.sift.desktop`.
