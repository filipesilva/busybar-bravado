# Animations

Code that draws every animation of the app, frame by frame. It runs on your computer and writes `src/animations/*.anim`. The app on the bar only chooses which file to play, so an animation can be as heavy to draw as you like.

One file for each card, named after what it is for and the card: `barrier-bran.ts` makes `barrier-bran.anim`.

| Files | What | Sections, besides `intro` and `loop` |
| --- | --- | --- |
| `runner-*`, `corp-*` | At rest | |
| `moment-*` | A card for a big moment | `play` |
| `run-*` | The run, with no ice in the way | |
| `barrier-*`, `sentry-*`, `gate-*` | Encountering a piece of ice | `hit`, `fire` |
| `fracter-*`, `killer-*`, `decoder-*` | A breaker breaks one subroutine | |
| `breach-*`, `steal-*`, `score-*` | A breach, and an agenda that is stolen or scored | |
| `jackout-*` | The runner leaves | `calm`, in place of `intro` when no subroutine has fired |

`lib/` has what they share: [canvas.ts](lib/canvas.ts) (colour, light, shapes), [math.ts](lib/math.ts) (time, easing, noise), [sprite.ts](lib/sprite.ts) (small pictures from letters), [scene.ts](lib/scene.ts) (what a card is made of), [format.ts](lib/format.ts) (the `.anim` file).

## A small card

A whole breaker can be as small as this `killer-mimic.ts`. A ray from the runner strikes the ice, and fades:

```ts
import { hex, line } from "./lib/canvas.ts";
import { lerp, span } from "./lib/math.ts";
import { NOTHING, STRIKE, type Scene, part } from "./lib/scene.ts";

export default {
  over: true,
  intro: part(0.4, (c, _p, t) => {
    const tip = lerp(72, STRIKE.x, span(t, 0, STRIKE.t));
    const light = 1 - span(t, STRIKE.t, 0.35);
    c.glow(line(72, STRIKE.y, tip, STRIKE.y, 2), hex("#FF2BD6"), light, 1);
  }),
  loop: NOTHING,
} satisfies Scene;
```

Each section is a `part`: its length in seconds, and a function that draws one frame. Use `t`, the time in seconds, for what happens at a moment, and `p`, which goes from 0 to just under 1, for what goes round in a loop. To see every frame over an ice: `EVERY=1 npm run anim sheet out.png run-bravado:loop+sentry-archer:hit+killer-mimic`.

## Tools

```sh
npm run anim sheet out.png run-bravado:intro barrier-bran:loop:0-30                     # frames as LEDs, to look at
npm run anim gif out.gif run-bravado:loop+barrier-bran:hit+fracter-propeller:intro      # as a film. Needs ffmpeg
npm run anim check barrier                                                              # seams, lengths, light, flashes
npm run anim build barrier                                                              # writes src/animations/barrier-*.anim
```

`+` puts clips over each other, as on the bar. `EVERY=2` takes every second frame of a sheet, and not every fourth. `COLS` and `SIZE` set its columns and the pixels of an LED.

## How it plays

- The screen is 72×16 LEDs, 31 frames a second, in full colour.
- Three layers: the run or another full picture, the ice over it, and a breaker or the jack-out over both. A clip with `over: true` starts clear, so what is below shows where it draws nothing.
- The bar plays a section once, and then the loop for ever. `intro` plays when the card comes on, the others when someone presses a button.
- Any clip can follow any other at any moment, and any section can start at any moment, also in the middle of itself: people press the buttons many times in a second. So a section has to look right after any picture, and has to show something in its first three frames.
- The end of a loop runs into its start. Everything that moves in a loop goes through a whole number of turns. All the other sections end where the loop starts: an intro of 0.7 seconds can draw the loop at the time `t - 0.7`.

## Ice and breakers

- Any breaker of the right type can break any ice. They share only `STRIKE`: the breaker strikes in the third frame, at (26, 8).
- The ice stands on the left and faces right. The runner is on the right: breakers come in from there, and ice fires in that direction.
- `hit` is one subroutine that breaks: the ice is struck, and recovers. `fire` is one subroutine that fires. Then the ice is as it was, because the players press once for each subroutine.
- A breaker has only an `intro`. It ends clear, and its loop is `NOTHING`.
- `hit` and the breaker play at the same time, over the run. `fire` plays over the run too.
- They light at most 40% of the screen at once. A small flash is safe, also when somebody hammers the button.
- A jack-out covers the screen, and ends black.

## Light

- The canvas holds light, not colour values: 0 is off, 1 is an LED at full power, 0.5 is half the light. Light adds up. More than 1 burns to white.
- `hex("#FF2BD6")` gives the light of a colour as you know it from a monitor.
- LEDs that are off are as good as black. Black is what makes the rest glow: a good picture has most of its light in one place, and 10 to 30% in total.
- Pale colours at half power look grey and dull. Use few colours, strong ones, and white only for the hottest spots.

## What looks good

- People see it from one to three metres. One idea for each scene, drawn big. If it needs an explanation, it is too small or too much.
- Sixteen rows are not many: lines are one or two pixels wide, shapes at least five pixels, letters at least seven rows high.
- Figures work best as sprites, pixel by pixel, with a clear outline against a background that is much darker or much brighter.
- Paint the whole picture in one way. Next to a shaded face, a hand with outlines and flat colours looks like a cartoon.
- Move things by parts of a pixel (`spark`, `glow`, `fill`, `stamp` have smooth edges), or by whole pixels each frame.
- Slam, then settle. Things arrive fast and slow down (`easeOut`), or go too far and come back (`overshoot`). Leave a short pause before the big moment.
- Depth comes from size, speed and brightness: what is near is bigger, faster and brighter.
- Something always moves, also in the calm parts. At rest the bar is on the table during a game: play the big effect rarely, and small things every few seconds in between. A picture that stands still for ten seconds looks like a crash.
- Never more than three flashes of the whole screen in a second. `check` counts them.
- The theme is cyberpunk: energy, circuits, engines, water. No playing cards, stars, big numbers, coins, bells or casino sounds. Only Sure Gamble holds cards: they are its picture.
- Bring the picture on the card to life: the same subject, pose, crop, colours and light. A player should know the card within a second.
- Draw it by eye. Do not load or trace the picture, use no logos, and thank the illustrator in the [README](../README.md#about).
