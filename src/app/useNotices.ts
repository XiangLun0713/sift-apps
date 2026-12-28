import { useCallback, useEffect, useState } from 'react';
import { useOutbox } from '../talk';

type Offer = { name: string; run(): void };
export type Notices = ReturnType<typeof useNotices>;
/** What Sift tells you: a short message, a problem that stays, and the change that waits for its five seconds. */
export function useNotices() {
  const [message, setMessage] = useState('');
  /** Something to press beside the message. */
  const [offer, setOffer] = useState<Offer>();
  const [problem, setProblem] = useState('');
  const outbox = useOutbox(setProblem);
  const say = useCallback((m: unknown) => {
    setMessage(String(m));
    setOffer(undefined);
  }, []);
  const suggest = useCallback((m: string, next: Offer) => {
    setMessage(m);
    setOffer(next);
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), offer ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [message, offer]);
  return { message, say, offer, suggest, problem, setProblem, outbox };
}
