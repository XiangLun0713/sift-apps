> Every page of this site is there as Markdown too. The list is in llms.txt

# Sift

Sift is a Mac app for your GitHub pull request queue. It finds the few lines worth reading, and leaves the decision to you. Free and open source.

## What it does

- **Puts the risky one on top.** Fixed rules rate every change low, medium or high, and say why. High risk comes first, then whoever has waited longest.
- **Hides what only moved.** Lines that were moved, renamed or indented step aside, so you read the ones that changed.
- **Keeps you on one thing.** In focus, one place is lit at a time, with its question. The whole change is back before you decide.
- **Works on GitHub, under your name.** Comment, suggest a change, approve, reply, merge or open a pull request. Your team sees an ordinary review.
- **Cuts a big one into pieces.** You choose the cuts, and each piece becomes a pull request of its own.

## What it never does

- It never approves, posts or merges by itself. You have five seconds to undo.
- It opens only the repositories you allow.
- An AI service can hold a pull request back, and never lower its risk. With it off, nothing is sent to one.

## Get it

You need a Mac with macOS 14 or later and a GitHub account.

```
curl -fsSL https://raw.githubusercontent.com/XiangLun0713/sift-apps/main/install.sh | sh
```

