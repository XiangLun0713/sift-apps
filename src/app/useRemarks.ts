import { useCallback, useEffect, useState } from 'react';
import { api, type Extra, type Reaction, refOf, type Remark } from '../api';
import { type Image, used } from '../mention';
import { called, fileKey, keyOf, type RawPr } from '../model';
import type { Saying } from '../Remarks';
import { keep } from '../same';
import type { Notices } from './useNotices';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

type Writing = NonNullable<Saying>;
export type RemarkState = ReturnType<typeof useRemarks>;
/** The conversation on the whole PR: what was said, reactions, and the comment you are writing there. */
export function useRemarks({ checked }: QueueState, { pr }: Rows, { setProblem, outbox }: Notices) {
  /** Reactions, suggestions and comments, by PR, kept so that coming back shows them at once. */
  const [talkOf, setTalkOf] = useState<Record<string, { all: Extra[]; remarks: Remark[] }>>({});
  const fetchTalk = (raw: RawPr) =>
    api.talk(refOf(raw)).then(
      (x) => setTalkOf((o) => keep(o, { ...o, [keyOf(raw)]: { all: x.extras, remarks: x.remarks } })),
      () => {},
    );
  const extras = pr ? talkOf[pr.key] : undefined;
  const version = pr && fileKey(pr.raw);
  useEffect(() => {
    if (!pr) return;
    const { raw } = pr;
    // Known comments show at once and are only refreshed.
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- asked again for new code or news from GitHub, not when the answer arrives
    const t = setTimeout(() => void fetchTalk(raw), talkOf[pr.key] ? 600 : 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [version, checked]);

  const flipFace = (comment: string, content: string) => {
    const flip = <T extends { id: string; reactions: Reaction[] }>(e: T): T => {
      if (e.id !== comment) return e;
      const was = e.reactions.find((r) => r.content === content);
      const n = (was?.count ?? 0) + (was?.mine ? -1 : 1);
      const next = { content, count: n, mine: !was?.mine };
      return {
        ...e,
        reactions: was ? e.reactions.flatMap((r) => (r !== was ? [r] : n ? [next] : [])) : [...e.reactions, next],
      };
    };
    if (pr)
      setTalkOf((o) => {
        const was = o[pr.key];
        return was ? { ...o, [pr.key]: { all: was.all.map(flip), remarks: was.remarks.map(flip) } } : o;
      });
  };
  const react = (comment: string, content: string) => {
    if (!pr) return;
    const on = ![...(extras?.all ?? []), ...(extras?.remarks ?? [])]
      .find((e) => e.id === comment)
      ?.reactions.some((r) => r.content === content && r.mine);
    const ref = refOf(pr.raw);
    flipFace(comment, content);
    outbox.queue({
      label: on ? 'Adding your reaction' : 'Removing your reaction',
      send: () => api.react(ref, comment, content, on),
      back: () => flipFace(comment, content),
    });
  };

  /** The comment you are writing, by PR, and those GitHub does not show yet. */
  const [sayings, setSayings] = useState<Record<string, Writing>>({});
  const [said, setSaid] = useState<Record<string, string[]>>({});
  const saying = pr ? (sayings[pr.key] ?? null) : null;
  const write = (f: (was: Writing) => Partial<Writing>) => {
    if (!pr) return;
    setSayings((o) => {
      const was = o[pr.key] ?? { again: 0, images: [], text: '' };
      return { ...o, [pr.key]: { ...was, ...f(was) } };
    });
  };
  const openSay = (who?: string) =>
    write(({ text, again }) => ({
      text: who ? `${text}${text && !/\s$/.test(text) ? ' ' : ''}@${who} ` : text,
      again: again + 1,
    }));
  const closeSay = (key: string) => setSayings(({ [key]: _, ...rest }) => rest);
  const sendSay = () => {
    if (!pr || !saying?.text.trim()) return;
    const { key, raw } = pr;
    const was = saying;
    const text = was.text.trim();
    const drop = () => setSaid((o) => ({ ...o, [key]: (o[key] ?? []).filter((x) => x !== text) }));
    closeSay(key);
    setSaid((o) => ({ ...o, [key]: [...(o[key] ?? []), text] }));
    outbox.queue({
      label: `Commenting on ${called(key)}`,
      back: () => {
        drop();
        setSayings((o) => ({ ...o, [key]: was }));
      },
      send: () =>
        api.say(refOf(raw), text, used(text, was.images)).then((warning) => {
          if (warning) setProblem(warning);
          void fetchTalk(raw).finally(drop);
        }),
    });
  };
  /** The comment a link points at, until it has been shown. */
  const [linked, setLinked] = useState<string | null>(null);
  const onLinked = useCallback(() => setLinked(null), []);
  const goRemark = (id: string) => {
    setLinked(id);
    // It may have been written after the comments were last fetched.
    if (pr && !extras?.remarks.some((r) => r.id === id)) void fetchTalk(pr.raw);
  };
  return {
    linked,
    goRemark,
    onLinked,
    extras,
    known: (key: string) => !!talkOf[key],
    fetchTalk,
    react,
    said: (pr && said[pr.key]) ?? [],
    saying,
    onType: (text: string) => write(() => ({ text })),
    onImage: (i: Image) => write((was) => ({ images: [...was.images, i] })),
    openSay,
    closeSay,
    sendSay,
  };
}
