# What it sends, and where

- **GitHub:** Sift works through your own `gh` login, and only with the repositories you choose. It asks how many pull requests wait for you in others, and gets a number, never what they are. If you turn on **Hear sooner from GitHub**, it also reads your GitHub notifications, keeps only those about your repositories, and drops the rest at once. It never sees your token's value beyond that tool.
- **The AI services you connected:** nothing goes to a service before you connect it, and none is connected for you. If you had Sift before there was a choice, Claude stays as it was. Each kind of work goes to the one you gave it, through your own account and its program on your Mac:

  | Service | Its program | Who gets it | What stays on your Mac |
  | --- | --- | --- | --- |
  | Claude | Claude Code | Anthropic | Nothing |
  | Codex | Codex | OpenAI | Nothing |
  | Gemini | Gemini CLI | Google | Every question and answer, in `~/.gemini` |
  | Grok | Grok | xAI | Every question and answer, in `~/.grok` |

  - **Reading, questions and the words of a new PR:** the title, description, diff and comments of that pull request. Questions also take your lines under **What you care about**.
  - **A drafted review:** also any code of that repository, how you write, and your lines under **What you care about**. Only Claude can do this, because the others cannot be kept to reading.
  - **A search in your words:** what you typed, and names from your list. No code.
  - **Learning from your reviews:** what was drafted, what you kept, changed and dropped, and your lines under **What you care about**.
  - **A hand-over:** the address of the pull request and what holds it up. The program opens in your own checkout, and there you decide what it reads. You start this yourself, so it also works with **Off**.
  - **Looking whether it is there:** Sift asks Claude Code and Codex whether you are signed in, and looks for the sign-in file of the other two. Nothing about a pull request goes with that.

  Gemini is not asked on a Mac where your company set its own rules for it, and Grok not while you have hooks of your own, because there Sift cannot keep them to reading.

  Reading in the background costs about US$0.10 for a typical PR with Claude at API prices, or counts towards your plan. We have not measured the others. Questions are one more read, when you stay on a pull request that is not low risk or press `Q`. Each service reads each version of the code once. Give reading to another one, and your open pull requests are read again. Choose **Off** and nothing goes to any of them but a hand-over you start. An older Sift does not know your choice, so if you go back to one, it asks Claude again unless you chose **Off**.
- **An AI you let look into Sift:** the titles, descriptions, sizes and check results of the pull requests in your repositories of the organisations you gave it, what changed on them in the last 30 days, and the summaries your AI wrote. The diff goes too only if you turn that on. It goes to the company behind that AI, through its own session on your Mac.
- **This repository:** once a day Sift asks GitHub whether there is a new release. When you open the marketplace, it also asks for the folder `marketplace/` here, whichever repositories you chose, and for the picture of a theme that can move when you add that. Nothing about you or your pull requests goes with that. Something of yours goes there only when you send it in: a public issue under your GitHub name, with exactly the text you saw. That is off until you turn it on, and an administrator can lock it off for a Mac with `{ "sendToMarketplace": false }` in `/Library/Application Support/Sift/company.json`.
- **Links:** if you let Sift open links to pull requests, every other link goes on to the browser you had. Sift keeps no list of them.
- **Nowhere else.** There are no analytics. Everything Sift remembers is in `~/Library/Application Support/dev.sift.desktop` on your Mac. The code, descriptions and the answers of an AI are deleted 30 days after a pull request closes. Your own work stays until you remove Sift: drafts, what you approved or commented, and what Sift learned from it.
