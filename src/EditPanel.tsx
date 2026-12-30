import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { api, type EditNow, type Label, type PrRef, type Reviewer } from './api';
import { changes, isEmpty, type Wanted } from './edit';
import { Key } from './Key';
import { type Image, used } from './mention';
import { Sheet } from './Sheet';
import { Waits } from './Waits';
import { Write } from './Write';

const who = (r: Reviewer) => `${r.team ? 'team ' : ''}${r.name}`;
const same = (a: Reviewer, b: Reviewer) => a.name === b.name && a.team === b.team;

type Props = {
  pr: PrRef;
  name: string;
  /** The cursor starts where you add a person. */
  asking: boolean;
  onSave(edit: ReturnType<typeof changes>, images: Image[]): void;
  onClose(): void;
  onSay(m: string): void;
};
export function EditPanel({ pr, name, asking, onSave, onClose, onSay }: Props) {
  const [now, setNow] = useState<EditNow>();
  const [want, setWant] = useState<Wanted>();
  const [images, setImages] = useState<Image[]>([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ labels: Label[]; people: Reviewer[] }>();
  const sure = useRef(false);
  const title = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLInputElement>(null);
  const ready = !!want;
  useEffect(() => {
    if (ready) (asking ? add : title).current?.focus();
  }, [ready, asking]);
  const load = useEffectEvent(() => api.editNow(pr));
  const find = useEffectEvent((text: string) => api.editFind(pr, text));
  useEffect(() => {
    let live = true;
    load().then(
      (n) => {
        if (live) {
          setNow(n);
          setWant({ title: n.title, body: n.body, labels: n.labels, asked: n.asked });
        }
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return setFound(undefined);
    let live = true;
    const t = setTimeout(
      () =>
        find(text).then(
          (f) => {
            if (live) setFound(f);
          },
          (e) => {
            if (live) setError(String(e));
          },
        ),
      250,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query]);

  const edit = now && want ? changes(now, want) : undefined;
  const dirty = !!edit && !isEmpty(edit);
  const save = () => {
    if (edit && dirty && want!.title.trim()) onSave(edit, used(want!.body, images));
  };
  const close = () => {
    if (!dirty || sure.current) return onClose();
    sure.current = true;
    onSay('You have changes that are not saved. Close again to drop them.');
  };
  const set = (w: Partial<Wanted>) => {
    sure.current = false;
    setWant((o) => o && { ...o, ...w });
  };
  const addLabel = (l: Label) => {
    if (want && !want.labels.some((x) => x.name === l.name)) set({ labels: [...want.labels, l] });
    setQuery('');
  };
  const addPerson = (r: Reviewer) => {
    if (want && !want.asked.some((x) => same(x, r))) set({ asked: [...want.asked, r] });
    setQuery('');
  };
  const again = now && want ? now.reviewed.filter((r) => !want.asked.some((x) => same(x, r))) : [];
  const labels = found?.labels.filter((l) => !want?.labels.some((x) => x.name === l.name)) ?? [];
  const people = found?.people.filter((r) => !want?.asked.some((x) => same(x, r))) ?? [];
  return (
    <Sheet
      name="Edit the PR"
      className="ask preview edit"
      onClose={close}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (query) setQuery('');
          else close();
        }
        if (e.metaKey && e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          save();
        }
      }}
    >
      <h3>Edit {name}</h3>
      {error && <p className="minus">{error}</p>}
      {!want && !error && <Waits says="Getting it from GitHub" shape="rows" />}
      {want && (
        <div className="scroll">
          <label>
            Title
            <input ref={title} value={want.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <div className="lab">
            <span>Description</span>
            <div>
              <Write
                rows={10}
                aria-label="Description"
                value={want.body}
                onText={(body) => set({ body })}
                images={images}
                onImage={(i) => setImages((o) => [...o, i])}
              />
            </div>
          </div>
          <div className="chips">
            <span className="dim">Labels</span>
            {want.labels.map((l) => (
              <button
                type="button"
                key={l.name}
                title="Remove"
                onClick={() => set({ labels: want.labels.filter((x) => x !== l) })}
              >
                <i style={{ background: `#${l.color}` }} />
                {l.name} ×
              </button>
            ))}
            {!want.labels.length && <span className="mid">None</span>}
          </div>
          <div className="chips">
            <span className="dim">Reviewers</span>
            {want.asked.map((r) => (
              <button
                type="button"
                key={who(r)}
                title="Remove"
                onClick={() => set({ asked: want.asked.filter((x) => x !== r) })}
              >
                {who(r)} ×
              </button>
            ))}
            {!want.asked.length && <span className="mid">None</span>}
          </div>
          {again.length > 0 && (
            <div className="chips">
              <span className="dim">Ask again</span>
              {again.map((r) => (
                <button type="button" key={r.name} className="add" onClick={() => addPerson(r)}>
                  + {r.name} <span className="dim">{r.note}</span>
                </button>
              ))}
            </div>
          )}
          <label>
            Add
            <input
              ref={add}
              value={query}
              placeholder="A label, person or team"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.metaKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (people[0] && !labels.length) addPerson(people[0]);
                else if (labels[0] && !people.length) addLabel(labels[0]);
              }}
            />
          </label>
          {found && (
            <div className="chips finds">
              {labels.map((l) => (
                <button type="button" key={l.name} className="add" onClick={() => addLabel(l)}>
                  <i style={{ background: `#${l.color}` }} />
                  {l.name}
                </button>
              ))}
              {people.map((r) => (
                <button type="button" key={who(r)} className="add" onClick={() => addPerson(r)}>
                  {who(r)}
                  {r.note && r.note !== r.name && <span className="dim"> {r.note}</span>}
                </button>
              ))}
              {!labels.length && !people.length && <span className="mid">Nothing found</span>}
            </div>
          )}
        </div>
      )}
      <div className="go">
        <button type="button" className="btn bare" onClick={close}>
          Close <Key id="close" />
        </button>
        <button type="button" className="btn main" disabled={!dirty || !want?.title.trim()} onClick={save}>
          Save <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
