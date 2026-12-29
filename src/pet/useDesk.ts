import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef } from 'react';
import { api, type PetAsk, type PetNow } from '../api';

/** Keeps the pet on the desktop as it is here, and answers what you ask it there. Null while it is not out. */
export function useDesk(
  now: PetNow | null,
  answers: Record<PetAsk, (who: number) => void>,
  onFail: (why: string) => void,
) {
  const latest = useRef({ answers, onFail });
  latest.current = { answers, onFail };
  /** Without a pet outside there is nothing to call back. */
  const out = useRef(false);
  /** As text, so the same words are sent once. */
  const told = JSON.stringify(now);
  useEffect(() => {
    const pet: PetNow | null = JSON.parse(told);
    if (!pet && !out.current) return;
    out.current = !!pet;
    api.setPet(pet).catch((e) => {
      if (pet) latest.current.onFail(String(e));
    });
  }, [told]);
  useEffect(() => {
    // A question that was on its way when it came home is not answered.
    const off = listen<{ ask: PetAsk; who: number }>('ask-pet', (e) => {
      const { answers: all } = latest.current;
      const { ask, who } = e.payload;
      if (out.current && Object.hasOwn(all, ask)) all[ask](who);
    });
    return () => void off.then((f) => f());
  }, []);
}
