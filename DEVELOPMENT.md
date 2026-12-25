# Development

The animations and sounds are made on the computer. The app on the bar only chooses which ones play.

| Folder | What |
| --- | --- |
| `anim/` | Draws the animations, one file for each card. See [anim/README.md](./anim/README.md) |
| `sound/` | Makes the sounds: `synth.ts` is a small synthesiser, `sounds.ts` has a function for each sound |
| `src/animations/`, `src/sounds/` | What those two make. Do not edit them |
| `src/game.ts` | Follows the game: what the buttons and the wheel do, and what plays next |
| `src/screen.ts` | Keeps the screen up to date. Three layers, and it sends only those that change |
| `src/speaker.ts` | Plays the sounds, one at a time, and the music of a run |
| `src/main.ts` | The entry point. Reads the settings, and connects the bar to the rest |
| `src/appmeta/` | The manifest, the settings and the icons, which `node tools/icons.ts` draws |
| `shared/` | The client for the bar, and reading the settings. Imported as `@shared/*` |
| `test/` | Tests of the app, and a check that settings, animations and sounds match |
| `tools/` | Previews, checks and builds the animations and sounds, and makes the GIFs of the README |
| `patches/` | Local fixes to dependencies, applied on `npm install`. See [patches/README.md](./patches/README.md) |

[AGENTS.md](./AGENTS.md) has instructions for coding agents. Most of it applies to people too.

## Getting started

```sh
npm install
npm run build         # makes dist/io.filipesilva.netrunner.tgz
npm run app:install   # installs it on the BUSY Bar that is connected by USB
npm run app:run       # starts it
```

You need the Node version in `.nvmrc`. With `fnm` or `nvm`, `fnm use` or `nvm use` picks it.

## Add a card

Each role in the game has a setting with the cards that can play it: `runner`, `corp`, `run`, `barrier`, `fracter`, `sentry`, `killer`, `gate`, `decoder`, `breach`, `jackout`, `steal` and `score`. To add, say, Mimic as a killer:

1. Draw it in `anim/killer-mimic.ts`. The name of the file is the role and the card.
2. Add the option `mimic` to `killer` in `src/appmeta/settings.json`. A role with two cards or more also has the option `random`.
3. Add its sound to `sound/sounds.ts` as `"killer-mimic"`. Ice also has one for the subroutine that fires, such as `"sentry-archer-fire"`, and a jack-out one for the runner who leaves unharmed, such as `"jackout-flip-switch-calm"`. The cards at rest have none. A sound of a run lasts 2.1 seconds at most, and `npm run sound` also makes the version with the music behind it, such as `killer-mimic-music`.
4. Add it to `tools/media.sh`, run `npm run media`, and add it to `README.md`, with its illustrator.
5. Run `npm run anim build killer`, `npm run sound killer` and `npm test`.

Any breaker works with any ice of its type. A card for a big moment has no role and no setting: draw `anim/moment-<card>.ts`, add its sound as `"moment-<card>"`, and add it to `MOMENTS` and `STOPS` in `src/game.ts` and to the tests that list the moments.

Leave `version` in `settings.json` as it is: a new one resets everything that people chose. When you change a default, a bar that already has the app keeps its old value.

## The music of a run

The BUSY Bar plays one file at a time. It cannot mix, repeat, or start in the middle of one. So the music comes in two ways:

- `music-synthwave-1` to `-5` are its parts, eight bars each. The app plays one after the other, round and round.
- `<name>-music` is a sound of a run with one bar of the music behind it. After it comes the next part. The music jumps when an effect starts, and the effect hides that. Only a steal plays alone.

The notes are in `PARTS` in `sound/sounds.ts`. After a change, run `npm run sound` without a name, because the music is in many files. The BUSY Bar goes to the next file only every 2048 samples, so a bar of the music is 46 times that long. When you change the tempo or the length of a part, also change the times in `src/speaker.ts`: `npm test` compares them with the files.

## Commands

| Command | |
| --- | --- |
| `npm run typecheck` | Checks the types of the app, the animations, the sounds and the tools |
| `npm test` | Tests the app, and that settings, animations and sounds match |
| `npm run anim` | Shows how to preview, check and build the animations |
| `npm run sound` | Makes the sounds. With a name, only those that start with it |
| `npm run media` | Makes the GIFs of the README, in `media/`. Needs ffmpeg |
| `npm run build` | Empties `dist/` and makes the package there. `-- --help` lists its options |
| `npm run app:install` | Installs the package from `dist/` on the bar |
| `npm run app:run` | Starts the app |
| `npm run app:stop` | Quits the app that is running |
| `npm run app:uninstall` | Removes the app, and keeps its settings |

The four `app:` commands use the bar that is connected by USB. For one on your network, add `-- --addr <host>`, and `--password <password>` if it has one.

Before you install the app again, stop it with `npm run app:stop`. The bar cannot delete an animation that is playing, so the install fails and leaves the old app half removed.

An upload must finish within two minutes. It takes about 40 seconds, but more than two minutes while another app that draws a lot runs on the bar. Quit that app first.

## Manifest

`src/appmeta/manifest.json` says what the app is. See the [documentation of the firmware](https://github.com/busy-app/busybar-firmware/blob/dev/documentation/JavaScript%20Applications.dox.md) for all fields.

- `id` is where the bar keeps the app and its settings: do not change it.
- `api_version` is the oldest HTTP API that the app works with.
- `heap_size_kib` is the memory of the app, 128 by default. Raise it only if a measurement says so.

## Release

Push a tag with the `version` of the manifest, such as `0.1.0`. That builds the app and attaches `io.filipesilva.netrunner-<version>.tgz` to a GitHub release. It fails when the two versions differ.
