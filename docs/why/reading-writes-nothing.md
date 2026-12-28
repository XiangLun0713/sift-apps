# Reading writes nothing

Sift 1.0.0 wrote to its database each time it read the list: 6 MB with 80 pull requests. Now reading writes nothing, and a refresh without news draws no code again.

Measured in December 2026 on one Linux machine in Chromium, with 80 pull requests and one of 5,000 lines. Each number is the middle one of 4 to 12 tries.

| What                               | 1.0.0                | After                   |
| ---------------------------------- | -------------------- | ----------------------- |
| A refresh without news             | 205 ms               | 10 ms                   |
| The next place to read             | 138 ms               | 18 ms                   |
| Opening the large one              | 225 ms               | 160 ms                  |
| The next pull request              | 49 ms                | 49 ms                   |
| Reading the list from the database | 210 ms, 6 MB written | 0.8 ms, nothing written |

`quality/speed.json` holds the limits of today.
