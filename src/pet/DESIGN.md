# How the pets are designed

Read this before you change how a pet looks or moves. `AGENTS.md` holds the rules for all of Sift.

## Two designs

| Design    | Who gets it                               | Drawing                       | Pose and movement       |
| --------- | ----------------------------------------- | ----------------------------- | ----------------------- |
| `classic` | Everyone, until they choose the other one | `ClassicArt.tsx`              | `classic.css`           |
| `new`     | Whoever turns on "New design"             | `PetArt.tsx`, `PetParts.tsx`  | `pose.css`, `moves.css` |

- The classic pets stay as they are. People chose them. `design.test.ts` fails when their drawing or movement changes.
- A pet is data: a name, two colours and a choice for each part, or a drawing in cells. That data works in both designs, and in codes that people already shared. Never rename or remove a part.
- What a pet does comes from `walk.ts`, which knows nothing about drawing. It reaches the styles as `data-does`.
- The new design follows the pointer and can be stroked. The classic one does neither, and goes to sleep without a yawn.

## The look of the new design

The aim is a small, round, friendly animal that you recognise at 40 pixels wide.

- **Few, round shapes.** Circles, ovals, pills and soft curves. Add a shape only when it makes the pet easier to recognise.
- **A big head on a small body.** The head is about two thirds of the height. Arms and feet are short stubs.
- **The face sits low and wide.** The eyes are just below the middle of the head, more than an eye apart, and the far one is a little smaller, because the pet is turned slightly to the right. Every open eye has a white dot at its upper left. The nose and mouth are small and close under the eyes, with a pink cheek on each side.
- **Flat colour.** No gradients, gloss or glow. Form comes from one darker tone, `--shade`, which is mixed from the pet's own colour.
- **No black outline.** Each shape has a thin edge in `--shade`. Without it a cream pet disappears on a pale wallpaper.
- **Colours come from the pet.** `--pet` is the main one and `--mark` the second. Only things it wears, its cheeks and what floats above it have a fixed colour. The dark of its eyes is a soft purple black, not pure black.
- **The characters are our own.** Do not make one look like a mascot from another product.

The drawing is 96 by 76, looks right, and is mirrored to look left. The middle of a head is at x 50 and the floor is at y 75. Ears and hats may stick out above. `Pair` draws an ear once and mirrors it.

## How it moves

- **Every pose works without movement.** It stands in `pose.css`. All movement is in `moves.css`, inside `prefers-reduced-motion: no-preference`.
- **Feelings show in the face first.** Each pose picks its eyes and its mouth: `open`, `shut`, `joy` or `daze`, and `smile`, `ah`, `oh` or `yawn`.
- **Squash and stretch.** It gets longer as it falls and flat as it lands, and keeps about the same size. It always squashes towards the floor.
- **No snapping between poses.** Parts glide to their next place. A big change gets a step between, as the yawn does before sleep and the stretch after it.
- **Reactions are short.** A landing takes under half a second, and nothing you cause lasts more than three.
- **It is never quite still.** Sitting, it breathes, blinks, twitches an ear and wags its tail.
- **It wants nothing from you.** It is never sad or cross because you were away.

A movement that must add to a pose, and not replace it, uses `scale` or `translate` as a property of its own, as `pet-snooze` does.

## How it sounds

- **One sound for every pet.** People mix ears and tails, and draw their own, so no single animal fits them all. One sound is also learned faster.
- **A small voice, not a bell.** Two calls, "coo-coo", the second a little higher. The pitch always slides, there is some breath in it, and it stops short. A note that holds and rings sounds like metal.
- **It must never startle.** It swells in, the first call is the quieter one, and it sounds 2 dB softer than Tri-Tone, a notification sound of macOS: -24 against -22 LUFS where each is loudest. At -30 it was too easy to miss, and people turn off a sound that is too loud.
- **Off until you turn it on.** People have Sift open in offices and calls.
- **Only for news it speaks.** What it counts, and what you ask it, is silent.

`news.wav` was made with [jfxr](https://jfxr.frozenfractal.com), whose sounds belong to who makes them. One call is a sine with these settings, and all others as they start:

| Setting                       | Value              |
| ----------------------------- | ------------------ |
| Attack, sustain, decay        | 0.05, 0.08, 0.17 s |
| Frequency, sweep, delta sweep | 430, 520, -420 Hz  |
| Vibrato                       | 6 Hz deep, at 7 Hz |
| Harmonics, falloff            | 3, 0.3             |
| Low-pass, sweep               | 1000, 800 Hz       |

Exported as `coo.wav`, this gives it a mouth and breath, and adds the second call:

```sh
ffmpeg -i coo.wav -filter_complex "[0]asplit[x][y];[x]equalizer=f=950:t=o:w=1:g=6,equalizer=f=2300:t=o:w=0.8:g=5,volume=0.75[a];[y]asetrate=44100*1.14,aresample=44100,equalizer=f=950:t=o:w=1:g=6,equalizer=f=2300:t=o:w=0.8:g=5,adelay=260[b];anoisesrc=c=pink:r=44100:d=0.3:seed=7:a=0.5,bandpass=f=1900:w=1500,afade=t=in:d=0.04:curve=hsin,afade=t=out:st=0.135:d=0.165:curve=hsin,volume=0.22,asplit[n][m];[n]volume=0.75[c];[m]adelay=260[d];[a][b][c][d]amix=inputs=4:normalize=0,lowpass=f=4500,volume=0.112,apad=pad_dur=0.03" -ac 1 -ar 22050 -map_metadata -1 -bitexact news.wav
```

## Who they are

| Pet   | What it is                 | What makes it that pet                              |
| ----- | -------------------------- | --------------------------------------------------- |
| Kopi  | An amber cat               | Pointed ears and a curled tail                      |
| Mochi | A cream rabbit             | Long ears, a coral patch over one eye, a red scarf  |
| Bolt  | A grey robot               | One big eye, an antenna, red headphones             |
| Bebek | A yellow duckling in cells | Drawn on the same grid that people draw on          |

A pet drawn in cells moves as a whole, with its legs apart. It cannot shut its eyes or show a mouth.

## Changing something

- **See it.** `bun run pets` writes a page with every pet, part and pose, in both designs, in light and dark, and says where it is. Look at it before and after, also at the smallest size. A yawn, a waking and a landing play once, so reload to see them again.
- **A new choice for a part:** add it to `PARTS` in `look.ts`, and draw it in `PetParts.tsx` and in `ClassicArt.tsx`. An older Sift refuses a code that uses it.
- **A new thing to do:** add it to `DOES` in `walk.ts`, with when it starts and what comes after. Give it a pose in `pose.css`, then movement in `moves.css`. Add it to `SHOWS` in `PetMaker.tsx` when people should be able to try it.
- **A built-in pet:** change `STARTERS` in `look.ts`. Leave `old.ts` alone. It holds what Sift 1.0 came with, and tells an untouched old pet from one of your own.
