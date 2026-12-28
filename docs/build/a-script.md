# Write a script instead of asking Claude

When the same input must always give the same answer, a script gives it, not Claude. Write the script the third time the question comes up.

- Try it on past cases before anyone relies on it, and write down what it caught and its false alarms.
- When it is not sure, it says so and never guesses.
- It may hold a pull request back. It may never wave one through.
- Keep asking Claude when the answer needs taste, intent or context from outside the code.

`src/facts.ts` is one: facts about a change that are true of the diff alone.
