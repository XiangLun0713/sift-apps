> Every page of this site is there as Markdown too. The list is in ../llms.txt

# Tokens

A token is a value with a name. Parts use the name and never the value.

## From a value to a part

A value is written once, in one JSON file. A part knows only its name. So a look, or the compact size, can change the value and never touch the part.

`8 px` **Value.**  In `base.tokens.json`. A look can bring another one.

`--radius-medium` **Name.**  It says what the value is for, not how much it is.

Next **Part.**  The button asks for a medium corner, and gets the one of the look you wear.

## How to read a name

--space The family: space, radius, type, motion or font -2 The step, or the job

Colours have one short word, such as `--ink` or `--high`, because they are used the most.

## Every family

| Family | Names | Who may change it |
| --- | --- | --- |
| [**Colour**](colour.md) | 33 names | A look |
| [**Space**](space.md) | 8 steps | A look, and the compact size |
| [**Corners**](space.md) | 3 steps, and fully round | A look |
| [**Type**](type.md) | 7 sizes, 3 voices | A look the voices, the user the size |
| [**Motion**](motion.md) | 3 times | Nobody. With reduced motion, nothing moves |

## Change one

1. Change the value in `src/tokens/`. Light, dark and compact each have a file.
2. Write the style sheet from it, and check it. The check refuses a value without a name, and a text that is too pale.

Terminal

```
bun run tokens
bun run check
```
