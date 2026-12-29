# Add a plugin

A plugin is one function. It gets a pull request and gives back what to show. It has no network, no files and no way to act.

## Write one

1. Write it in Sift, on the page **Plugins**: the box checks types as you go and shows what it gives for a real pull request.
2. `src-tauri/plugins/plugin.d.ts` is all that it gets and all that it can give. `marketplace/plugins/long-lines/plugin.ts` is a small one.
   GitHub leaves out the lines of a file that is too large. Such a file has `linesMissing`: say that you could not read it, and never that nothing changed. `marketplace/plugins/package-changes/plugin.ts` does so.
3. To give it to others, put it in [the marketplace](../../marketplace/README.md). An example belongs there too, not in the app.

A plugin that comes with Sift is in `src-tauri/plugins/`, and has its line in `src-tauri/src/plugins.rs`. `scripts/plugins.test.ts` runs each one.

## Give plugins a new place

The places are `Place` in `src-tauri/src/plugins/shape.rs`, which also cuts an answer to the room there is. Then:

1. Add it to `PluginAdds` in `plugin.d.ts`.
2. Add its words to both lists in `src/plugins/places.ts`.
3. Draw it where it belongs, under the name of the plugin. A plugin can add, and never change or hide.

## The wall

macOS itself keeps a plugin apart, in `src-tauri/src/plugins/wall.rs`. Its tests run only on a Mac, so say in your pull request when you touch it.
