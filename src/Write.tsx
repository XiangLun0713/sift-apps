import { type ComponentProps, type RefObject, useRef, useState } from 'react';
import { tidied } from './links/address';
import { ACCEPT, extension, freeName, type Image, mentionAt, type Person, suggest } from './mention';
import { useTalk } from './talkContext';

const LARGEST = 25_000_000;
const read = (f: File) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(',')[1] ?? '');
    r.onerror = () => fail(new Error('The file could not be read'));
    r.readAsDataURL(f);
  });

type Props = Omit<ComponentProps<'textarea'>, 'value' | 'onChange' | 'ref'> & {
  value: string;
  onText(text: string): void;
  box?: RefObject<HTMLTextAreaElement | null>;
  /** Where pictures can go. GitHub takes none in comments on lines. */
  images?: Image[];
  onImage?(image: Image): void;
};
/** A text box that offers names after an @ and takes pasted pictures. */
export function Write({ value, onText, box, images, onImage, onKeyDown, onBlur, ...rest }: Props) {
  const { people, near, say } = useTalk();
  const own = useRef<HTMLTextAreaElement>(null);
  const area = box ?? own;
  const pick = useRef<HTMLInputElement>(null);
  /** The last link that was made shorter, for as long as ⌘Z can bring back what was pasted. */
  const pasted = useRef<{ from: number; short: string; text: string; after: string } | null>(null);
  const [asked, setAsked] = useState<{ from: number; query: string } | null>(null);
  const [at, setAt] = useState(0);
  const found = asked ? suggest(people, asked.query, near) : [];
  const look = (e: HTMLTextAreaElement) => {
    const now = e.selectionStart === e.selectionEnd ? mentionAt(e.value, e.selectionStart) : null;
    if (now?.query !== asked?.query || now?.from !== asked?.from) {
      setAsked(now);
      setAt(0);
    }
  };
  /** Puts text in place of a part, with the cursor after it. */
  const put = (from: number, to: number, text: string) => {
    onText(value.slice(0, from) + text + value.slice(to));
    requestAnimationFrame(() => {
      area.current?.focus({ preventScroll: true });
      area.current?.setSelectionRange(from + text.length, from + text.length);
    });
  };
  const choose = (p: Person) => {
    if (!asked) return;
    setAsked(null);
    put(asked.from, asked.from + asked.query.length, `${p.login} `);
  };
  const take = async (files: File[]) => {
    if (!onImage || !images)
      return say('GitHub takes pictures only in comments on the whole PR and in the description');
    const added: Image[] = [];
    for (const f of files) {
      const ext = extension(f.type);
      if (!ext) {
        say('GitHub takes PNG, JPG, GIF, WebP, MP4 and MOV');
        continue;
      }
      if (f.size > LARGEST) {
        say('This file is over 25 MB');
        continue;
      }
      try {
        added.push({ name: freeName(ext, [...images, ...added]), data: await read(f) });
      } catch (e) {
        say(e);
      }
    }
    if (!added.length) return;
    for (const i of added) onImage(i);
    const e = area.current;
    const [from, to] = e ? [e.selectionStart, e.selectionEnd] : [value.length, value.length];
    const gap = from && !/\n$/.test(value.slice(0, from)) ? '\n' : '';
    put(
      from,
      to,
      `${gap}${added.map((i) => `![${i.name.replace(/\.\w+$/, '').replace('-', ' ')}](./${i.name})`).join('\n')}\n`,
    );
  };
  return (
    <>
      <textarea
        {...rest}
        ref={area}
        value={value}
        onChange={(e) => {
          onText(e.target.value);
          look(e.target);
        }}
        onSelect={(e) => look(e.currentTarget)}
        onBlur={(e) => {
          setAsked(null);
          onBlur?.(e);
        }}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          const text = e.clipboardData.getData('text/plain');
          const short = tidied(text);
          if (short !== text) {
            e.preventDefault();
            const from = e.currentTarget.selectionStart;
            document.execCommand('insertText', false, short);
            pasted.current = { from, short, text, after: e.currentTarget.value };
            return;
          }
          // Text copied from an app such as a spreadsheet can carry a picture of itself.
          if (!files.length || text) return;
          e.preventDefault();
          void take(files);
        }}
        onKeyDown={(e) => {
          if (found.length && !e.metaKey && !e.nativeEvent.isComposing) {
            const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
            if (step) {
              e.preventDefault();
              return setAt((i) => (i + step + found.length) % found.length);
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              return choose(found[at] ?? found[0]!);
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              return setAsked(null);
            }
          }
          const last = pasted.current;
          if (last && e.metaKey && !e.shiftKey && e.key === 'z' && e.currentTarget.value === last.after) {
            // Done here, because macOS takes back everything that one key did, which would be the whole paste.
            e.preventDefault();
            pasted.current = null;
            e.currentTarget.setSelectionRange(last.from, last.from + last.short.length);
            document.execCommand('insertText', false, last.text);
            return;
          }
          onKeyDown?.(e);
        }}
      />
      {found.length > 0 && (
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- a select cannot stand under a text box that keeps the cursor
        <span className="names" role="listbox">
          {found.map((p, i) => (
            <button
              key={p.login}
              type="button"
              // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- the same
              role="option"
              aria-selected={i === at}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
            >
              {p.login}
              {p.name && p.name !== p.login && !p.login.endsWith(`/${p.name}`) && (
                <span className="dim"> {p.name}</span>
              )}
            </button>
          ))}
        </span>
      )}
      {onImage && (
        <>
          <button type="button" className="btn sm bare pic" onClick={() => pick.current?.click()}>
            Add a picture
          </button>
          <input
            ref={pick}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              void take([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </>
      )}
    </>
  );
}
