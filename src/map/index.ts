import { feature } from '../feature';

/** The keys and the actions of the map over the code. */
export const codeMap = feature({
  id: 'code-map',
  keys: ({ map, rows }) => (rows.pr?.files ? { onlyGone: () => map.list(), nextUse: map.next } : {}),
  actions: ({ map, rows, layout, pane }) => [
    !!rows.pr?.files &&
      map.gone.length > 0 && {
        name: 'Only taken away',
        group: 'go',
        key: 'onlyGone',
        tool: 'gone',
        also: 'removed deleted names lost missing',
        run: () => {
          pane.showCode();
          if (!layout.hidesCode) map.list(true);
        },
      },
    !!map.name && {
      name: `Next line with ${map.name}`,
      group: 'go',
      key: 'nextUse',
      also: 'follow name highlight',
      run: map.next,
    },
  ],
});
