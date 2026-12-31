# How Sift looks

`bun run design` shows every part of Sift on one page, in light and dark, at every text size and in any width. `bun run design build` puts the same page in `dist-design/`, which opens without a server. The page shows the real parts and never a copy. Sift has the same page under Settings, **Design system**. It is a page of its own there, so nothing of it loads before you open it, and what a story keeps never reaches your settings (`design/apart.ts`).

## How it should feel

- One hand does a review: `↑` `↓` go through the PRs, `←` `→` through what to read, `A` approves. New keys are the first letter of what they do, and appear in `src/keys.ts`.
- Colour means risk or status, nothing else. Serif text means an AI wrote it.
- Nothing on screen moves when something slow arrives. Keep its place from the start.
- The longer a wait, the more it says. A press is answered at once, a shape stands still for a second and then pulses, words come after that, and from ten seconds on it counts what is here or how long it has been. An AI you asked for a draft can be stopped. Take `Waits`, `Lasts` and `Coming`. No shimmer, because it pulls the eye off the code.
- While you review, Sift only answers a press, offers Undo or says what failed. The rest [waits](docs/why/quiet-while-you-review.md).
- Words are plain and short, in sentence case, in British English. No em dashes, exclamation marks or emoji. An error says what happened and what to do.
- Everything works with the keyboard, in light and dark, and at every text size.

## Space

A 4-point grid, with 8 as the usual step. The names are in `src/tokens/tokens.css`: `--space-1` is 4, `--space-2` is 8. `--space-half` is 2 and only for the inside of a small part, such as a key. Corners are 4, 8, 12 or fully round.

Compact is a second set of values for these spaces, in `compact.tokens.json`, and nothing else. A part never asks which one is on. What can be pressed stays at least 24 by 24.

A style uses these names, never a size or colour of its own. Change a value in the JSON files of `src/tokens/`, then run `bun run tokens`, which writes `tokens.css` and lowers the counts in `quality/styles.json`. `bun run check` refuses a new space, corner, text size, time or colour that has no name.

## Colour

- Colour means risk or status, and is never the only sign of it.
- Text has a contrast of at least 4.5 to 1 on every ground it stands on (WCAG 2.2, level AA). `src/tokens/contrast.test.ts` holds the list of grounds.
- A rule that paints `--sel`, `--addn` or `--deln` also sets `--dim: var(--mid)`, or small notes on it are too pale.

## Looks

A look is a short list of values for the names in `src/tokens/`, and a backdrop. `src/themes/look.ts` says what it can hold, and drops the rest. `src/themes/solve.ts` works out what it leaves out, and mends what could not be read.

- Sift starts in White sand, `src/themes/whiteSand.ts`. To start in another look, change `OWN` in `src/themes/built.ts`. Try your part in White sand and in Sift light and dark, which set nothing.
- A new colour name needs a line in `src/tokens/stands.ts` when text is written in it or on it. Then every look is held to it.
- Only the title bar, the list, the panels and the code let the backdrop through. Paint a new ground with `--win`, `--side`, `--src` or `--raise`, and it is solid.
- Look at your part with `&look=pasar-malam&room=125` in the design book.

## Type

- Sans for Sift, mono for code. Serif means that an AI wrote it.
- Sizes are in rem, so all of them follow the text size that the user picked, from 10 to 18. A height is a least height, so a part grows with its text.

## What you see and press

`e2e/eye.ts` checks these on every part and every main screen.

- The ring of the keyboard shows on everything and is never cut off. What fills its box, such as a row or a line of a menu, has it inside.
- Never fade text with `opacity`. It passes the check of the colours and is still too pale. Take `--dim`, and a line through what is done.
- The choice that is on stands out by its ground.
- What you press stays in its place after the press. What grows, such as your review, stands under it.
- What you step through, such as the settings pages or the PRs, begins at one place each time. Give what differs its room from the start.

What a machine can't tell is in [the skill critique](.claude/skills/critique/SKILL.md).

## Which part to take

Each part in the book says when to use it and when not. One main button in a view. A switch for what works at once, a choice for a few names, a button for what happens now.

## Add a story

A part that three files or more use is shared, and `bun run check` fails until it has a story.

1. Find the file in `design/stories/` that fits, or add one to `design/stories/index.ts`.
2. Import the real part and give it made-up data from `design/made-up.ts`.
3. Write a story for each state it has: rest, hover, focus, pressed, off, error, empty and very long text. `state` holds a state as a pointer or a key would, `begin` opens something first, and `tall` gives a fixed height to what lies over the window.
4. Say in `use` and `not` when to take it.

A part that needs all of Sift to be drawn goes in `LEFT_OUT` in `scripts/design.ts`, with the reason.
