import { expect, test } from 'bun:test';
import { join } from 'node:path';

const files = async (pattern: string) =>
  Promise.all(
    [...new Bun.Glob(pattern).scanSync(import.meta.dir)]
      .filter((name) => !name.includes('.test.'))
      .map(async (name) => ({ name, text: await Bun.file(join(import.meta.dir, name)).text() })),
  );
const names = (all: { name: string }[]) => all.map((f) => f.name).toSorted();

test('only one file asks macOS about movement, so the switch in Sift counts everywhere', async () => {
  const code = await files('**/*.{ts,tsx}');
  expect(names(code.filter((f) => f.text.includes('prefers-reduced-motion')))).toEqual(['still.ts']);
  // Styles may keep movement for those who want it. What macOS asks for less of is `data-still`.
  const styles = await files('**/*.css');
  expect(names(styles.filter((f) => /prefers-reduced-motion:\s*reduce/.test(f.text)))).toEqual([]);
});

test('what moves from code asks first whether it may', async () => {
  const moving = /\.animate\(|startViewTransition|behavior: ?'smooth'/;
  const found = names((await files('**/*.{ts,tsx}')).filter((f) => moving.test(f.text)));
  // The theme's index tells its bodies. Another one here has to ask `isStill` or `useStill` too.
  expect(found).toEqual(['news/told/Told.tsx', 'pet/PetBody.tsx', 'worlds/bodies.ts', 'worlds/store.ts']);
});
