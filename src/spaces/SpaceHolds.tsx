import { useEffect, useState } from 'react';
import { MOVED } from '../market/moved';
import { fromLine } from '../panels/layouts';
import { Mini } from '../panels/Mini';
import { PLUGIN, pluginName, SECTIONS } from '../panels/places';
import { MANY } from '../pet/company';
import { costWords, shortest } from '../times/times';
import { type Shared, words } from './code';
import { missingIn, pluginsNow } from './useSpaces';

const called = (ids: string[]) => [...new Set(ids.map((id) => pluginName(PLUGIN + id)))].join(', ');

/** What a workspace from someone else holds, and what of it you do not have. */
export function SpaceHolds({ space }: { space: Shared }) {
  const [there, setThere] = useState<string[] | null>(null);
  useEffect(() => {
    pluginsNow().then(setThere, () => setThere([]));
  }, []);
  const missing = there ? missingIn(space, there) : [];
  const toGet = missing.filter((id) => MOVED.includes(pluginName(PLUGIN + id)));
  const on = space.plugins?.on.filter((p) => !missing.includes(p)) ?? [];
  const off = space.plugins?.off ?? [];
  const cost = space.sync ? costWords(shortest(space.sync.week)) : '';
  const pets = space.pets?.looks.length ?? 0;
  return (
    <>
      {space.layout ? <Mini layout={fromLine(space.layout.line)!} /> : <span />}
      <div>
        <b>{space.name}</b>
        <ul className="holds mid">
          {/* The plugins are named below. */}
          {words({ ...space, plugins: undefined }).map((w) => (
            <li key={w}>{w}</li>
          ))}
          {cost && <li>{cost}</li>}
          {pets > MANY && <li>It brings {pets} pets. Together they take more of your processor and battery</li>}
          {on.length > 0 && <li>Turns on {called(on)}</li>}
          {off.length > 0 && <li>Turns off {off.map((id) => SECTIONS[id]).join(', ')}</li>}
          {missing.length > 0 && <li>You do not have {called(missing)}. It works without.</li>}
          {toGet.length > 0 && <li>The marketplace has {called(toGet)}</li>}
        </ul>
      </div>
    </>
  );
}
