/**
 * What a plugin gets and what it gives back. This is the whole of it: `shape.rs` checks the answer and cuts it to the
 * room there is, and `kept.rs` makes what goes in. A plugin is one expression of the type `SiftPlugin`.
 */

/** One changed file of the pull request. */
interface PluginFile {
  path: string;
  /** The added lines, without their +. */
  added: string[];
  /** The number of each added line in the new file, in the same order. */
  addedAt: number[];
  removed: string[];
  /** True when lines of it changed, but GitHub left them out because there are too many. Then it has none here. */
  linesMissing: boolean;
}

/** All that a plugin gets. Changing it changes nothing in Sift, nor for another plugin. */
interface PluginPr {
  /** The number of the pull request. */
  id: number;
  /** With its owner, such as acme/web. */
  repo: string;
  title: string;
  /** Who opened it. */
  by: string;
  /** Null until Sift has rated it. */
  risk: 'low' | 'medium' | 'high' | null;
  files: PluginFile[];
}

/** Longer than 300 letters is cut. */
type PluginWords = string | number;

/** A line of a file in this pull request, by its number in the new file. */
interface PluginAt {
  path: string;
  line: number;
}

/** One thing to show. At most 20 rows in a list or in bars. With `at`, a press on the place under it goes there. */
type PluginPart = { at?: PluginAt } & (
  | { text: PluginWords }
  | { big: PluginWords; label?: PluginWords }
  | { list: PluginWords[] }
  | { bars: [name: PluginWords, size: number][] }
);

interface PluginAdds {
  /** Its own panel. This and the next three have at most 12 parts each. */
  panel?: PluginPart[];
  /** At the end of the brief. */
  brief?: PluginPart[];
  /** At the end of the comments. */
  comments?: PluginPart[];
  /** Under the check log. */
  log?: PluginPart[];
  /** On the row of the pull request: at most 2, of 24 letters each. */
  list?: PluginWords[];
  /** At the end of a line that the pull request adds: at most 20. */
  code?: (PluginAt & { text: PluginWords })[];
}

type SiftPlugin =
  /** Fills its own panel. */
  | ((pr: PluginPr) => PluginPart[])
  | {
      /** The places it fills, the same every time. What it gives for another place is thrown away. */
      fills: (keyof PluginAdds)[];
      run(pr: PluginPr): PluginAdds;
    };
