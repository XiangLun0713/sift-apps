import { useEffect, useRef, useState } from 'react';
import { type Config, type Rule, rulesOf, rulesToSave, wrongRule } from './config';
import { RULES } from './risk';
import { useKept } from './settingParts';

type Line = Rule & { id: number };
let next = 0;
const lines = (rules: Rule[]): Line[] => rules.map((r) => ({ ...r, id: ++next }));

type Props = { config: Config; onSave(c: Config): void; onLost(why: string): void };
/** Which paths make a change high risk. Each rule is saved when you leave it, unless one of them is wrong. */
export function RiskRules({ config, onSave, onLost }: Props) {
  const [all, setAll] = useState(() => lines(rulesOf(config).high ?? []));
  const save = (now: Line[]) => {
    const high = rulesToSave(now);
    if (high && JSON.stringify(high) !== JSON.stringify(rulesOf(config).high))
      onSave({ ...config, risk: { ...rulesOf(config), high } });
  };
  const { typed, left } = useKept(() => save(all));
  // Nothing on this page can say it any more.
  const lost = useRef(() => {});
  lost.current = () => {
    const wrong = all.map((l) => ({ l, why: wrongRule(l) })).find((x) => x.why);
    if (wrong) onLost(`Your risk rules are not saved. ${wrong.l.label || wrong.l.path}: ${wrong.why}.`);
  };
  useEffect(() => () => lost.current(), []);
  const change = (id: number, part: Partial<Rule>) => {
    typed();
    setAll(all.map((l) => (l.id === id ? { ...l, ...part } : l)));
  };
  const remove = (id: number) => {
    const rest = all.filter((l) => l.id !== id);
    setAll(rest);
    save(rest);
  };
  return (
    <div className="rules">
      <p className="mid">Each rule has a name, and below it its paths as a regular expression.</p>
      {all.map((l) => {
        const wrong = wrongRule(l);
        return (
          <div className="rule" key={l.id}>
            <input
              type="text"
              className="field"
              aria-label="Name of the rule"
              value={l.label}
              onChange={(e) => change(l.id, { label: e.target.value })}
              onBlur={left}
            />
            <button
              type="button"
              className="btn sm bare"
              aria-label={`Remove ${l.label || 'the new rule'}`}
              onClick={() => remove(l.id)}
            >
              Remove
            </button>
            <input
              type="text"
              className="field mono"
              aria-label={`Paths for ${l.label || 'the new rule'}`}
              aria-invalid={!!wrong}
              spellCheck={false}
              value={l.path}
              onChange={(e) => change(l.id, { path: e.target.value })}
              onBlur={left}
            />
            {wrong && (
              <p className="minus" role="alert">
                {wrong}. Not saved yet.
              </p>
            )}
          </div>
        );
      })}
      <p className="row3">
        <button type="button" className="btn sm" onClick={() => setAll([...all, ...lines([{ label: '', path: '' }])])}>
          Add a rule
        </button>
        {config.risk && (
          <button
            type="button"
            className="btn sm bare"
            onClick={() => {
              setAll(lines(RULES.high));
              onSave({ ...config, risk: null });
            }}
          >
            Use the rules that come with Sift
          </button>
        )}
      </p>
    </div>
  );
}
