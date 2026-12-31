# How the pets are designed

Read this before you change how a pet looks or moves. `AGENTS.md` holds the rules for all of Sift.

## Five styles

| Style     | On screen | Drawing                                                | Pose and movement                     |
| --------- | --------- | ------------------------------------------------------ | ------------------------------------- |
| `classic` | Classic   | `ClassicArt.tsx`                                       | `classic.css`                         |
| `new`     | Flat      | `PetParts.tsx`, with the brush `new` in `brush.tsx`    | `pose.css`, `moves.css`               |
| `ink`     | Ink       | The same shapes with the brush `ink`                   | The same                              |
| `clay`    | Clay      | The same shapes with the brush `clay`                  | The same                              |
| `pixels`  | Pixels    | `PixelArt.tsx`, from the rows of letters in `sprites.ts` | `pixels.css`, on top of the other two |

- Each pet can have a style of its own. One of yours keeps it as `style`, and a built-in one in the setting `pet.styles`, which goes along when you share a workspace. One without it has the style chosen on the page of the pet. That is Classic until you choose another.
- The classic pets stay as they are. People chose them. `design.test.ts` fails when their drawing or movement changes.
- A pet is data: a name, a style, two colours and a choice for each part, or a drawing in cells. The same data works in every style, so another style never loses anything. Never rename or remove a part.
- A code starts with `pet1-` when an older Sift can read it, so for Classic, Flat and no style. The others start with `pet2-`, which an older Sift refuses.
- What a pet does comes from `walk.ts`, which knows nothing about drawing. It reaches the styles as `data-does`.
- All but the classic one follow the pointer and can be stroked. The classic one does neither, and goes to sleep without a yawn.
- Everything is drawn from shapes in code. No pictures, also not from other pet apps.

What each of the three newest is about:

- **Ink** is a pen drawing: a dark line around colours as pale as on paper, and small strokes for the cheeks.
- **Clay** is a small figure: no line, light from the upper left on each shape. It is the only style with gradients. Each pet needs names of its own for them, or two on one page would share their light.
- **Pixels** is on a grid of 32 pixels wide, with the floor on row 24. A part moves by whole pixels, in steps, and never turns or stretches. What turns in another style has a second picture here.

## The look of Flat, which Ink and Clay build on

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
- **At rest it is still.** Nothing on the pet runs while it sits or sleeps. The one thing that may run behind it is the weather. Now and then it does one small thing: it blinks, looks around, twitches an ear, wags its tail, stretches or breathes. `tics.ts` picks it and says how long it takes, as `data-tic`. A rest animation without `data-tic` in its selector never stops and costs the processor for as long as the pet is out. `e2e/pet-styles.spec.ts` fails on one.
- **At night it is sleepier.** From 19 to 7, while it is dark, it is asleep about half of the time, for 30 to 60 seconds each. Never in the afternoon, however early the sun sets. What it says aloud, a press or your hand wakes it at once. News that it only counts does not, and neither does any in quiet hours.
- **It wants nothing from you.** It is never sad or cross because you were away.

A movement that must add to a pose, and not replace it, uses `scale` or `translate` as a property of its own, as `pet-snooze` does.

## The weather

A sky behind the pet in its window, for who turns it on. On the desktop a sky would lie over your work, so there it is only a patch at the feet: a sunny spot, the shadow of clouds, a puddle or a drift of snow, and stars at night.

- **It is made up.** `weather.ts` works it out from the date and the hour, and it stays for three hours. Nobody is asked where you are, and nothing goes over the network.
- **The sun is nearly true.** `sun.ts` knows the city that names your time zone, from `zone.tab` of the time zone database, in `cities.json`. A zone without a city has a day from 7 to 19. The pet asks it for the night too, with or without the sky.
- **One weather turns into the next in 20 seconds.** The drops get fewer, then the clouds go one by one. The other way round the clouds come first. `sky.css` gives each part its share of that time.
- **Only what falls keeps moving,** and nothing else may. macOS draws that by itself, for 5 to 6% of a processor core on a screen of 120 Hz, and not while Sift is covered or hidden. Two sheets in place of five, or fewer pictures a second with `steps()`, were not cheaper.
- **The patch stands still.** It lies inside the box that glides with the pet, so it costs nothing more, and it is gone while the pet is in the air or in your hand. It has an edge, because what lies under it can be light or dark. The main window tells the desktop its weather, so both have the same, and nothing there needs a clock.
- **It falls only when you shake the pet,** close around it and for three seconds. Clouds alone let nothing fall. With less motion nothing falls and the patch stays.
- **It is quiet.** The sky has no colour of its own, because it stands beside your work all day. With less motion the drops hang still, and the weather changes at once.

## How it sounds

- **One sound for every pet.** People mix ears and tails, and draw their own, so no single animal fits them all. One sound is also learned faster.
- **A small voice, not a bell.** Two calls, "coo-coo", the second a little higher. The pitch always slides, there is some breath in it, and it stops short. A note that holds and rings sounds like metal.
- **It must never startle.** It swells in, the first call is the quieter one, and it sounds 2 dB softer than Tri-Tone, a notification sound of macOS: -24 against -22 LUFS where each is loudest. At -30 it was too easy to miss, and people turn off a sound that is too loud.
- **Off until you turn it on.** People have Sift open in offices and calls.
- **Only for news it speaks.** What it counts, and what you ask it, is silent. In an hour without checks it only counts, so it is silent then too.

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

## What it holds

A pet with a job of its own holds up how many wait: a letter for reviews, a flag for your own PRs, a split card for clashes. `jobs.ts` counts and finds the words, `SignArt.tsx` draws. Each has a shape of its own, because colour alone may not tell them apart. White is plain, red is bad, green is good. It is the same in every style, so that you know it again. Pressing the pet says the same in words, with numbers of PRs and never with their titles.

## Who they are

| Pet   | What it is                 | What makes it that pet                              |
| ----- | -------------------------- | --------------------------------------------------- |
| Kopi  | An amber cat               | Pointed ears and a curled tail                      |
| Mochi | A cream rabbit             | Long ears, a coral patch over one eye, a red scarf  |
| Bolt  | A grey robot               | One big eye, an antenna, red headphones             |
| Bebek | A yellow duckling in cells | Drawn on the same grid that people draw on          |

A pet drawn in cells moves as a whole, with its legs apart. It cannot shut its eyes or show a mouth.

## Changing something

- **See it.** `bun run pets` writes a page with every pet, part and pose, in every style, in light and dark, and what they hold, and says where it is. Look at it before and after, also at the smallest size. A yawn, a waking and a landing play once, so reload to see them again.
- **A new choice for a part:** add it to `PARTS` in `look.ts`, and draw it in `PetParts.tsx`, `ClassicArt.tsx` and `sprites.ts`. An older Sift refuses a code that uses it.
- **A new thing to do:** add it to `DOES` in `walk.ts`, with when it starts and what comes after. Give it a pose in `pose.css`, then movement in `moves.css`. Add it to `SHOWS` in `PetMaker.tsx` when people should be able to try it.
- **A new style:** add it to `STYLES` in `design.ts`. When the shapes of Flat will do, it is one more brush in `brush.tsx`. Raise the start of its codes in `code.ts`.
- **How many go out:** there is no most. From more than `MANY` in `company.ts` on, the page says what they cost, and each pet rests longer between two small moves, so that together they move no more often than a few do. One walks at a time, however many there are.
- **A built-in pet:** change `STARTERS` in `look.ts`. Leave `old.ts` alone. It holds what Sift 1.0 came with, and tells an untouched old pet from one of your own.
