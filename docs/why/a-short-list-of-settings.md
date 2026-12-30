# Why the settings are a short list

- **Why no door called Extras?** A door hides what is behind it, so you had to know that a page is there before you could find it. Now each line is in sight, and pages that belong together share one.
- **Why a box to find a setting?** You know what you want to change, not which page it is on. It finds a setting by other words for it too.
- **Why one page and not two columns?** A right column that is mostly empty pulls the eye away. What a page shows of its settings stands beside them, in the same frame.
- **Why does the list of folders not hold every project?** Sift looks for them itself and knows each by its address on GitHub. A list to keep up by hand is wrong a week later. So it asks only when it finds none, or several, because it must never pick one of two for you.

The code: `src/shell/rooms.ts`, `src/shell/Frame.tsx`, `src/places/` and `src-tauri/src/places.rs`.
