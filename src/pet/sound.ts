import soft from './news.wav';

/** Only one, so news right after other news starts it again and never plays over it. */
let sound: HTMLAudioElement | undefined;
/** What you hear when the pet has news. It says the same in words, so a Mac that cannot play it is no error. */
export function chime() {
  sound ??= new Audio(soft);
  sound.currentTime = 0;
  sound.play().catch(() => {});
}
