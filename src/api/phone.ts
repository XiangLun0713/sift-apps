import { invoke } from '@tauri-apps/api/core';
import type { PackedPr, ReadPr } from '../phone/bag';
import type { PrRef } from './ref';

/** Times are in seconds. `address` is null until there is a certificate for the name this Mac has now. */
export type PhoneState = {
  phones: { id: number; name: string; paired: number; seen: number | null }[];
  address: string | null;
  /** What the app on a phone knows the certificate by. */
  print: string | null;
  pairing: { digits: string; until: number } | null;
  problem: string | null;
};
/** An answer to one question. `text` is your own words, for a question that came without a comment. */
export type PhoneAnswer = {
  id: string;
  pr: string;
  commit: string;
  question: string;
  say: 'fine' | 'ask';
  text: string;
};

/** A PR you approved on the watch, at one version of its code. */
export type PhoneYes = { pr: PrRef; commit: string };

/** The phone, which this Mac talks to by itself. */
export const phone = {
  phoneState: () => invoke<PhoneState>('phone_state'),
  /** Shows the certificate in Finder, and makes it first when there is none. */
  phoneCertificate: () => invoke<void>('phone_certificate'),
  phoneCode: () => invoke<void>('phone_code'),
  phoneUnpair: (id: number) => invoke<void>('phone_unpair', { id }),
  phonePack: (prs: PackedPr[], more: number, read: ReadPr[]) => invoke<void>('phone_pack', { prs, more, read }),
  phoneAnswers: () => invoke<PhoneAnswer[]>('phone_answers'),
  phoneTook: (ids: string[]) => invoke<void>('phone_took', { ids }),
  /** Each one is given once. */
  phoneYes: () => invoke<PhoneYes[]>('phone_yes'),
};
