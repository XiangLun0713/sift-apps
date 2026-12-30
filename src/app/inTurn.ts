type Waiting = { key: string; go(): void };

/** Runs at most `most` at once, in order. The one named with `first` is next. */
export function inTurn(most: number) {
  const line: Waiting[] = [];
  let busy = 0;
  let front = '';
  const next = () => {
    while (busy < most && line.length) {
      const [now] = line.splice(
        Math.max(
          0,
          line.findIndex((w) => w.key === front),
        ),
        1,
      );
      busy += 1;
      now!.go();
    }
  };
  return {
    first(key: string) {
      front = key;
    },
    run: <T>(key: string, work: () => Promise<T>) =>
      new Promise<T>((yes, no) => {
        const go = () =>
          void work()
            .then(yes, no)
            .finally(() => {
              busy -= 1;
              next();
            });
        line.push({ key, go });
        next();
      }),
  };
}
