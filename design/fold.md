> Every page of this site is there as Markdown too. The list is in ../llms.txt

# Fold mark

On something that opens. It turns when the button has aria-expanded.

## States

- Shut
- Open

## Made of

No other part. It is drawn on its own.

Used in [Rows of the list](rows.md), [Fact](fact.md), [Search and menu](menu.md), [Code lines](code.md), [Folded section](section.md).

## When to use it

**Do** On something that opens. It turns when the button has aria-expanded.

**Don't** For going to another place.

## Specs

Measured on the part itself, with text at 13.

| **Height** | 33 px, and it grows with the text |
| --- | --- |
| **Inside** | 12 px, 12 px, 4 px |
| **Corners** | Square |
| **Text** | 11.96px |

## Tokens it uses

Change one of these and this part follows.

[`--space-3`](space.md) [`--space-1`](space.md) [`--side`](colour.md) [`--type-note-size`](type.md) [`--mid`](colour.md) [`--dim`](colour.md) [`--motion-base`](motion.md)

## Access

- Tab reaches it, and Enter or Space presses it. A ring shows where you are.
- A screen reader hears whether it is open.
- Its text has a contrast of at least 4.5 to 1, in every look.
