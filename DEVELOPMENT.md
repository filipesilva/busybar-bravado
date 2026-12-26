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
| `screenshots/` | Frames from the bar's screen, for the app catalog. The first is the cover |
| `patches/` | Local fixes to dependencies, applied on `npm install`. See [patches/README.md](./patches/README.md) |

[AGENTS.md](./AGENTS.md) has instructions for coding agents. Most of it applies to people too.

## Getting started

```sh
npm install
npm run build         # makes dist/io.filipesilva.bravado.tgz
npm run app:install   # installs it on the BUSY Bar that is connected by USB
npm run app:run       # starts it
```

You need the Node version in `.nvmrc`. With `fnm` or `nvm`, `fnm use` or `nvm use` picks it.

## Add a card

Each role in the game has a setting with the cards that can play it: `runner`, `corp`, `run`, `barrier`, `fracter`, `sentry`, `killer`, `gate`, `decoder`, `breach`, `jackout`, `steal` and `score`. To add, say, Mimic as a killer:

1. Draw it in `anim/killer-mimic.ts`. The name of the file is the role and the card. [anim/README.md](./anim/README.md#a-small-card) shows a small one.
2. Add the option `mimic` to `killer` in `src/appmeta/settings.json`. A role with two cards or more also has the option `random`.
3. Add its sound to `sound/sounds.ts` as `"killer-mimic"`. Ice also has one for the subroutine that fires, such as `"sentry-archer-fire"`, and a jack-out one for the runner who leaves unharmed, such as `"jackout-flip-switch-calm"`. The cards at rest have none. A sound of a run lasts 2.1 seconds at most, and is almost silent after 1.7, because the music can cut it there. A steal lasts 3 at most. `npm run sound` also makes the versions with the music behind it, such as `killer-mimic-music-1`.

   A sound can be as small as this one, a ray that falls in pitch, and its echo from the walls:

   ```ts
   "killer-mimic"() {
     const ray = times(saw(glide(3000, 200, 0.2)), hit(0.002, 0.08));
     return new Sound(0.8).add(0, 0.4, ray).room(0.5, 0.3);
   },
   ```

   To hear it, with ffmpeg: `npm run sound killer-mimic && ffplay -f s16le -ar 44100 -ch_layout mono -autoexit src/sounds/killer-mimic.snd`.
4. Run `npm run anim build killer` and `npm run sound killer`, and then the checks: `npm run typecheck`, `npm run anim check killer` and `npm test`.
5. Run `npm run media`, and add its GIF to `README.md`, with its illustrator.

To see it on the bar, run `npm run app:stop`, `npm run build` and `npm run app:install`, choose it in the settings of the app, and run `npm run app:run`.

Any breaker works with any ice of its type. A card for a big moment has no role and no setting: draw `anim/moment-<card>.ts`, add its sound as `"moment-<card>"`, and add it to `MOMENTS` and `STOPS` in `src/game.ts`. If OK scores an agenda there, as at Myōshu, also name it next to `myoshu` in `test/app.test.ts`.

Leave `version` in `settings.json` as it is: a new one resets everything that people chose. When you change a default, a bar that already has the app keeps its old value.

## The music of a run

The BUSY Bar plays one file at a time. It cannot mix, repeat, or start in the middle of one. The music still has to sound like one piece, whatever the players press. So it is in many files:

- `music-synthwave-1` to `-20` are the music, two bars each. The app plays one after the other, round and round. Four of them make a part. A run starts with the next part, and so does the music after a steal.
- `<name>-music-1` to `-4` are a sound of a run with the music behind it. `-1` starts on a beat, and the others one, two and three sixteenth notes after it: the app plays the one that keeps the beat. A new bar begins with this beat, and after it comes the next file. So the music goes on where it was.

`BEHIND`, the bar behind the sounds, has to fit after and before any other bar. So its chord has a note of each of the other chords, and its four beats are alike. It must not sound like the start of a part, or players think that each sound sets the music back. The beat, the hisses and the rhythm of the bass are the same in every bar. And the music gets softer for a moment before each beat, to hide where a file ends. Only a steal plays alone.

The notes are in `PARTS` in `sound/sounds.ts`, and `MUSIC` in `src/speaker.ts` has the names of the files. After a change in the parts, `npm run sound music- run-` is enough: the first bar is also behind the start of a run. After any other change, run it without a name.

The BUSY Bar goes to the next file only every 2048 samples, so a bar of the music is 46 times that long. It also plays a file 1.2% faster than its 44,100 samples a second.

The app has to ask for the next file while the last two pieces of 2048 samples play. Too early costs a piece, 46 ms, which players hardly hear. Too late is much worse: firmware 1.6.2 can then switch off the amplifier while the music plays, and the run stays silent. So the times in `src/speaker.ts` are on the early side.

When you change the tempo or the length of the files, also change the times in `src/speaker.ts`: `npm test` compares them with the files.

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

Before you install the app again, stop it with `npm run app:stop`. The bar cannot delete an animation that is playing, so the install fails and leaves the old app half removed. After you change an icon, the menu of the bar shows the old one until the bar restarts.

An upload must finish within two minutes. It takes about 40 seconds, but more than two minutes while another app that draws a lot runs on the bar. Quit that app first.

The app reports failures in the log of the bar. The first command writes the log to a file on the bar, and the second one reads it:

```sh
curl -X POST http://10.0.4.20/api/log_dump
curl "http://10.0.4.20/api/storage/read?path=/ext/log.txt" | grep -aE "bravado|JsRunner"
```

## Manifest

`src/appmeta/manifest.json` says what the app is. See the [documentation of the firmware](https://github.com/busy-app/busybar-firmware/blob/dev/documentation/JavaScript%20Applications.dox.md) for all fields.

- `id` is where the bar keeps the app and its settings: do not change it.
- `api_version` is the oldest HTTP API that the app works with.
- `heap_size_kib` is the memory of the app, 128 by default. Raise it only if a measurement says so.

## Release

```sh
npm run release -- patch      # or minor, or major
git push && git push --tags
```

The first command writes the new version to `package.json`, `package-lock.json` and the manifest, commits them, and makes a tag. It needs a clean working tree. When GitHub gets the tag, it builds the app and attaches `io.filipesilva.bravado-<version>.tgz` to a draft release. Add what is new for the players, and publish it.
