> Every page of this site is there as Markdown too. The list is in ../llms.txt

# Copy button

Where the user sends the text on by themselves. Say what is copied.

## States

- Rest
- Main
- Nothing to copy

## Made of

[**Button**](button.md)

## When to use it

**Do** Where the user sends the text on by themselves. Say what is copied.

**Don't** For something that Sift can send.

## Specs

Measured on the part itself, with text at 13.

| **Height** | 25 px, and it grows with the text |
| --- | --- |
| **Inside** | 0 px, 8 px |
| **Corners** | 8px, --radius-medium |
| **Text** | 11.96px |

## Tokens it uses

Change one of these and this part follows.

[`--radius-medium`](space.md) [`--ink`](colour.md) [`--raise`](colour.md) [`--line`](colour.md) [`--type-note-size`](type.md) [`--win`](colour.md)

## Access

- Tab reaches it, and Enter or Space presses it. A ring shows where you are.
- Its text has a contrast of at least 4.5 to 1, in every look.
