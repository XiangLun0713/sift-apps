import { useState } from 'react';
import { type Config, type Rule, rulesOf, rulesToSave, wrongRule } from './config';
import { RULES } from './model';

type Line = Rule & { id: number };
let next = 0;
const lines = (rules: Rule[]): Line[] => rules.map((r) => ({ ...r, id: ++next }));

/** Which paths make a change high risk. Each rule is saved when you leave it, unless one of them is wrong. */
export function RiskRules({ config, onSave }: { config: Config; onSave(c: Config): void }) {
  const [all, setAll] = useState(() => lines(rulesOf(config).high ?? []));
  const save = (now: Line[]) => {
    const high = rulesToSave(now);
    if (high && JSON.stringify(high) !== JSON.stringify(rulesOf(config).high))
      onSave({ ...config, risk: { ...rulesOf(config), high } });
  };
  const change = (id: number, part: Partial<Rule>) => setAll(all.map((l) => (l.id === id ? { ...l, ...part } : l)));
  const remove = (id: number) => {
    const rest = all.filter((l) => l.id !== id);
    setAll(rest);
    save(rest);
  };
  return (
    <div className="rules">
      <div className="rule head" aria-hidden="true">
        <span>Name</span>
        <span>Paths, as a regular expression</span>
      </div>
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
              onBlur={() => save(all)}
            />
            <input
              type="text"
              className="field mono"
              aria-label={`Paths for ${l.label || 'the new rule'}`}
              aria-invalid={!!wrong}
              spellCheck={false}
              value={l.path}
              onChange={(e) => change(l.id, { path: e.target.value })}
              onBlur={() => save(all)}
            />
            <button
              type="button"
              className="btn sm bare"
              aria-label={`Remove ${l.label || 'the new rule'}`}
              onClick={() => remove(l.id)}
            >
              Remove
            </button>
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
