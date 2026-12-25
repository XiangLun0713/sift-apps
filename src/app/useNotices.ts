import { useCallback, useEffect, useState } from 'react';
import { useOutbox } from '../talk';

export type Notices = ReturnType<typeof useNotices>;
/** What Sift tells you: a short message, a problem that stays, and the change that waits for its five seconds. */
export function useNotices() {
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const outbox = useOutbox(setProblem);
  const say = useCallback((m: unknown) => setMessage(String(m)), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(t);
  }, [message]);
  return { message, say, problem, setProblem, outbox };
}
