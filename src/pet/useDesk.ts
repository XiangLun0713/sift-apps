import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef } from 'react';
import { api, type PetAsk, type PetNow } from '../api';

/** Keeps the pet on the desktop as it is here, and answers what you ask it there. Null while it is not out. */
export function useDesk(now: PetNow | null, answers: Record<PetAsk, () => void>, onFail: (why: string) => void) {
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
    const off = listen<PetAsk>('ask-pet', (e) => {
      const { answers: all } = latest.current;
      if (out.current && Object.hasOwn(all, e.payload)) all[e.payload]();
    });
    return () => void off.then((f) => f());
  }, []);
}
