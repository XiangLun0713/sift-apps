import { useEffect, useMemo, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { Copy } from '../own/Copy';
import { START } from '../spaces/code';
import { USUAL } from '../spaces/kept';
import { Compare, hasChange } from './Compare';
import { PROMPT, readSetup } from './setup';
import type { StartState } from './useStart';

export const OWN_AI = 'Set up with your own AI';

/** A prompt for any AI, and the code it gives back. Nothing of it counts before you have seen it and said yes. */
export function OwnAi({ sift, start }: { sift: Sift; start: StartState }) {
  const { spaces } = sift;
  const { used, said, follow, use, undo } = start;
  const [text, setText] = useState('');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    (used ? back : box).current?.focus();
  }, [used, follow]);
  const came = useMemo(() => readSetup(text), [text]);
  const now = { ...spaces.sharedOf(USUAL), ...spaces.sharedOf(spaces.at) };
  const next = came?.space;
  const changes = !!next && hasChange(now, next);
  return (
    <section data-setting={OWN_AI} aria-label={OWN_AI} className="ownai">
      <h2>{OWN_AI}</h2>
      <p className="mid">
        It asks you about the layout, the times and the looks, and gives you a code to paste here. It is told not to ask
        for a repository, a token or anything about your work.
      </p>
      <div className="go1">
        <Copy text={PROMPT} say={setCopied}>
          Copy the prompt
        </Copy>
        <output className="mid">{copied}</output>
      </div>
      <details>
        <summary>
          <Chevron />
          Read the prompt
        </summary>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- without it the keyboard cannot scroll it */}
        <pre className="mono" tabIndex={0}>
          {PROMPT}
        </pre>
      </details>
      {used ? (
        <div className="go1 usednow">
          <output>You use these now, as the workspace “{used.name}”.</output>
          <button type="button" className="btn sm" ref={back} onClick={undo}>
            Undo
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!next || !changes || busy) return;
            setBusy(true);
            void use(next).finally(() => setBusy(false));
          }}
        >
          <input
            ref={box}
            type="text"
            className="field mono"
            aria-label="Code from your AI"
            placeholder={`${START} and the rest of the code`}
            spellCheck={false}
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <output className="mid">
            {!text.trim()
              ? said
              : !came
                ? `Sift cannot read this code. Copy all of it, from “${START}” to the end, or ask your AI to make it again.`
                : ''}
          </output>
          {came && (
            <div className="setupcame">
              {came.dropped.length > 0 && (
                <p>Left out, because only you choose it in Sift: {came.dropped.join(', ')}.</p>
              )}
              {came.broken.length > 0 && <p>Left out, because Sift cannot read it: {came.broken.join(', ')}.</p>}
              {next && changes ? (
                <>
                  <p className="mid">Nothing is changed yet. These would be new:</p>
                  <Compare now={now} next={next} />
                  <button type="submit" className="btn" disabled={busy}>
                    Use these
                  </button>
                  {said && <output className="minus">{said}</output>}
                </>
              ) : (
                <p className="mid">{next ? 'You have all of this already.' : 'Nothing is left to set.'}</p>
              )}
            </div>
          )}
        </form>
      )}
    </section>
  );
}
