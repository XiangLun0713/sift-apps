---
name: critique
description: Judge how Sift looks and feels, and turn each finding into a check. Use when asked to critique, audit or polish the interface, and after you add or change a screen.
---

# Critique the interface

`bun run check` already finds what a machine can see: pale text, a ring that is cut off, a small or nameless button, a choice that hardly shows. This is for the rest, which takes eyes.

## 1. Look

- `bun run look` takes a picture of every main screen, in light and dark, and puts them in `.build/look`. On a machine without WebKit, run `e2e/eye.spec.ts` in Chromium with `SIFT_LOOK` set to a folder.
- `bun run design` shows one part in all its states.
- Go through one review yourself, from the list to the approval, with the keyboard alone.

A screen is best judged by someone who did not make it. Give a fresh session the pictures and the questions, and not what you think of them.

## 2. Ask

For each screen, in this order:

1. **Promise.** Does each button do what its name says, at once, every time? Is it said before you press when it takes a hold, asks something or refuses?
2. **One thing.** What do you see first, and is that what you came for? Do two things compete to be first?
3. **Once.** Is anything said twice, asked twice, or counted in two ways? Is one thing called by two names?
4. **Still.** Do the same step twice. Did a button move, or did the main one change sides?
5. **Way out.** After a mistake or an error, what is the next step, and does one key take it back?
6. **Nothing yet.** What does it show when empty, loading, very long, or with everything answered?
7. **Riddles.** Which mark, word or abbreviation would a new colleague have to ask about?
8. **Narrow and dark.** What went away at 900 wide that you still need? In the dark, what can no longer be told apart?

Say for each finding what happens, how to make it happen, and what it costs the user. Leave out taste, and what [DESIGN.md](../../../DESIGN.md) chose on purpose.

## 3. Keep it

A finding is mended twice: the fault, and what let it through. Take the first that can hold it.

1. A new look in `e2e/eye.ts`, when it can be told from any screen. Plant the fault in `e2e/eye.spec.ts` to see it found.
2. A new place in `e2e/places.ts`, when nothing had looked there.
3. A screen test of its own, when it is about what a press does.
4. A line in [DESIGN.md](../../../DESIGN.md), when only judgement can tell.

What is good is kept the same way. Give it a line in `quality/kept.json` with the test that sees to it. The check then fails when that test goes away.
