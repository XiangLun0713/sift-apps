import { useCallback, useEffect, useState } from 'react';
import { useOutbox } from '../talk';

type Offer = { name: string; run(): void };
export type Notices = ReturnType<typeof useNotices>;
/** What Sift tells you: a short message, a problem that stays, and the change that waits for its time to undo. */
export function useNotices() {
  const [message, setMessage] = useState('');
  /** Something to press beside the message. */
  const [offer, setOffer] = useState<Offer>();
  const [{ problem, again }, setWrong] = useState<{ problem: string; again?: () => void }>({ problem: '' });
  const setProblem = useCallback((problem: string, again?: () => void) => setWrong({ problem, again }), []);
  /** You have a PR in front of you to decide on. Nothing is said then that you did not ask for. */
  const [quiet, setQuiet] = useState(true);
  const [held, setHeld] = useState<{ message: string; offer?: Offer }>();
  const outbox = useOutbox(setProblem);
  /** The answer to what you just pressed, or what went wrong. */
  const say = useCallback((m: unknown) => {
    setMessage(String(m));
    setOffer(undefined);
  }, []);
  const suggest = useCallback((m: string, next: Offer) => {
    setMessage(m);
    setOffer(next);
  }, []);
  /** Takes away this message, and no other that came since. */
  const takeBack = useCallback((m: string) => setMessage((now) => (now === m ? '' : now)), []);
  /** For what you did not ask for. It waits until you are done with the PR in front of you, and only the newest is kept. */
  const tell = useCallback((m: string, next?: Offer) => setHeld({ message: m, offer: next }), []);
  useEffect(() => {
    if (!held || quiet || message) return;
    setHeld(undefined);
    setMessage(held.message);
    setOffer(held.offer);
  }, [held, quiet, message]);
  useEffect(() => {
    if (!message) return;
    // A newer one may be on its way when the time of this one is up. It would go unseen, with its Undo.
    const t = setTimeout(() => setMessage((now) => (now === message ? '' : now)), offer ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [message, offer]);
  return { message, say, tell, quiet, setQuiet, offer, suggest, takeBack, problem, again, setProblem, outbox };
}
