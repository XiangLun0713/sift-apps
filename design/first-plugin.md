> Every page of this site is there as Markdown too. The list is in ../llms.txt

# Build your first plugin

Sift knows code. It doesn't know your team: which folder is touchy, which word must never ship, what always gets forgotten. A plugin is a few lines that tell it.

## Say what you want

Fill in the sentence. The plugin writes itself, and runs on three made-up pull requests.

## Put it in Sift

1. Press `⌘,` and open **Plugins**.
2. Press **Write your own**, and paste it over the small one that is there.
3. Look at what it would show on one of your pull requests, give it a name, and turn it on.

## What it can solve

no tests **Something gets forgotten.** A word on the row, before anyone opens it.

How is this undone? **Somebody always has to ask.** The question stands there by itself.

`console.log(order) prints` **Something slips through.** A mark at the end of the very line.

## What it gets

One pull request at a time: its number, repository, title, author and risk, and for each changed file the path, the added lines with their numbers, and the removed ones.

## Where it can speak

| Name | Place | How much |
| --- | --- | --- |
| `panel` | A panel of its own | 12 pieces: text, a big number, a list or bars |
| `brief` | The end of the brief | 12 pieces |
| `comments` | The end of the comments | 12 pieces |
| `log` | Under the log of the checks | 12 pieces |
| `list` | The row of the pull request | 2 words, up to 24 letters each |
| `code` | The end of an added line | 20 marks |

## What it can never do

Approve **Act.** It can't approve, post or merge.

Send **Reach out.** It has no network and no files, so your code goes nowhere.

Hide **Change what Sift says.** It only adds, and always under its own name.

## Give it to others

Open Settings, Marketplace, and turn on **Let me send in my own**. It becomes a public issue under your GitHub name. A script checks its form, and a maintainer reads it before anybody else can add it.

## Next steps

[**Marketplace link** How others find it from inside Sift.](to-market.md) [**Drawing from a plugin** The pieces a panel is drawn with, in every state.](shows.md) [**Words** How to say it so that it reads like Sift.](words-we-use.md)
