# Add a setting

First say who reads it.

| Read by                | Kept in                                    | Example                        |
| ---------------------- | ------------------------------------------ | ------------------------------ |
| Only the interface     | `useSetting` from `src/settings.ts`        | `density` in `src/app/useLook.ts` |
| The Rust side too      | `Config` in `src-tauri/src/config.rs` and `src/config.ts` | `service`       |

1. Give it a value for people who never touch it. That is today's behaviour, and off for anything that lets Sift do more.
2. Draw it with `Row` and a control from `src/settingParts.tsx`, on the page it belongs to. The page gets `config`, `save` and `tell` from its frame, which saves each change at once and says what went wrong.
3. Add it to `finds` of that page, with other words for it, so ⌘K finds it. The name there is that of its `Row`.
4. Does it belong to a way of working, such as a look or a layout? Then it is one line in `PARTS` and one in `STARTS` in `src/spaces/parts.ts`. Never what lets Sift do more, such as repositories, an account or an AI service. A test names each setting that is there.

`src/pages/Appearance.tsx` shows most kinds of control.

## A page of its own

Something you only try out has no setting on a page. Give its switch in `betas` of the feature, and it stands on the page Beta features, off at first. `more` shows there what it does before anyone turns it on: a sketch of now and of then, made with `src/betas/Sketch.tsx`, and two or three facts.

A feature brings its page in `pages`: an `id`, a name, and in `about` other words for what it is for. `brief` is what is on the page and `code` what stands beside it. The frame in `src/shell/Frame.tsx` writes the name above it, so a page has no `h1` of its own. `src/links/feature.tsx` has both. Where it stands in the list is one line in `src/shell/rooms.ts`. Put it behind a tab of a line that is there before you add one, because a short list is found faster. Without a line it comes last. The test in `e2e/settings.spec.ts` lists every page, so add yours there.
