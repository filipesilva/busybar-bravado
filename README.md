# Bravado

Your runs in the card game Netrunner, on the [BUSY Bar](https://busy.app), with animations and sounds based on the cards.
Put the bar next to the table and follow your game with its buttons: run, meet the ice, break its subroutines or let them fire, breach the server, and steal the agenda. The whole pub knows how it went.

![A run on a BUSY Bar: past Archer with a Revolver, past Brân 1.0 with a Propeller, and an agenda is stolen](media/run.gif)

## Install

You need BUSY Bar firmware 1.3.1 or later.

1. Download `io.filipesilva.bravado-<version>.tgz` from the [latest release](../../releases/latest), or [build it](#development).
   In Safari, right-click the file and choose **Download Linked File**, or Safari unpacks it.
2. Connect the BUSY Bar to your computer by USB and open [http://10.0.4.20](http://10.0.4.20).
3. Go to the **Apps** tab and click **＋Add app**.
4. Click **Select file**, choose the `.tgz` file, and click **Upload**.
5. Click **Install app**. If an older version is installed, the button says **Update app**: quit the app on the bar first.

Then set the switch on the bar to **APPS** and choose **Bravado**. See [Manage apps](https://docs.busy.app/bar/apps-and-integrations/manage-apps) in the BUSY docs for more.

## Controls

On ice, **Start / Pause** is the good case, and **OK**, a press of the scroll wheel, is the bad one. For an agenda, always press **OK**.

For example, a run past a barrier with two subroutines: **Start** to run, turn the wheel to the barrier, **Start** twice, turn back to the run, **Start** to breach, and **OK** to steal the agenda.

| | Start / Pause | OK | Turn the wheel |
| --- | --- | --- | --- |
| **At rest, runner** | Run | Steal an agenda | Corp, the moments |
| **At rest, corp** | Run | Score an agenda | The moments, runner |
| **Run** | Breach the server | Jack out | Barrier, sentry, code gate |
| **Ice** | Break a subroutine | A subroutine fires | The next ice, or back to the run |
| **Breach** | End the run | Steal an agenda | End the run |
| **Agenda** | Go back | The next agenda | Go back |

- Press once for each subroutine, as fast as you like.
- If the ice ends the run, turn the wheel back to the run and jack out.
- A run ends at the side that started it, runner or corp.
- An agenda goes back to where you called it. So after a steal the breach is still on: press **OK** for the next agenda, or Start twice to end the run.
- Nothing changes until you press a button. Only a jack-out goes back to rest by itself.
- Jack out unharmed, and THIS IS FINE. Once a subroutine has fired, it is CHEESE IT!!!
- **Back** quits the app. Press it briefly: after a long press, the sound plays on for a few seconds.

### Moments

Some cards deserve an entrance. Turn the wheel to one of them while no run is on, wait for the right moment, and press Start. From a breach, Byte! is two or three steps back on the wheel. Here too, press **OK** for an agenda: scored at Myōshu, and stolen at the other two.

| Deep Dive | Myōshu | Byte! |
| --- | --- | --- |
| ![Deep Dive](media/moment-deep-dive.gif) | ![Myōshu](media/moment-myoshu.gif) | ![Byte!](media/moment-byte.gif) |

### Sound

Every event has a sound, and a run has music, which goes on behind them. Only a steal silences it for a moment. To turn off the music, or all sound, press **Back** and choose **Setup**. The app plays at the volume of the bar.

## Cards

Each role in the game has a setting with the cards that can play it. Most have one card so far. With two or more there is also **Random**: another one each time. Change them on the bar under **Setup**, or in the **Apps** tab of its web page. They apply the next time that the app starts.

### At rest

| Idle runner: Sure Gamble (default) | Idle runner: Loup |
| --- | --- |
| ![Sure Gamble](media/runner-sure-gamble.gif) | ![Loup](media/runner-loup.gif) |

| Idle corp: Hedge Fund (default) | Idle corp: AU Co. |
| --- | --- |
| ![Hedge Fund](media/corp-hedge-fund.gif) | ![AU Co.](media/corp-au-co.gif) |

### Ice and breakers

| Barrier: Brân 1.0 | Fracter: Propeller | A subroutine fires |
| --- | --- | --- |
| ![Brân 1.0](media/barrier-bran.gif) | ![Propeller](media/fracter-propeller.gif) | ![Brân 1.0 ends the run](media/barrier-bran-fire.gif) |

| Sentry: Archer | Killer: Revolver | A subroutine fires |
| --- | --- | --- |
| ![Archer](media/sentry-archer.gif) | ![Revolver](media/killer-revolver.gif) | ![Archer shoots](media/sentry-archer-fire.gif) |

| Code gate: Attini | Decoder: Buzzsaw | A subroutine fires |
| --- | --- | --- |
| ![Attini](media/gate-attini.gif) | ![Buzzsaw](media/decoder-buzzsaw.gif) | ![Attini does net damage](media/gate-attini-fire.gif) |

### The run and the agendas

| Run: Bravado | Breach: Pinhole Threading |
| --- | --- |
| ![Bravado](media/run-bravado.gif) | ![Pinhole Threading](media/breach-pinhole-threading.gif) |

| Jack out: Flip Switch | After a subroutine has fired |
| --- | --- |
| ![THIS IS FINE](media/jackout-flip-switch-calm.gif) | ![CHEESE IT!!!](media/jackout-flip-switch.gif) |

| Steal: Hermes | Score: Orbital Superiority |
| --- | --- |
| ![Hermes](media/steal-hermes.gif) | ![Orbital Superiority](media/score-orbital-superiority.gif) |

## Development

`npm ci && npm run build` makes the package in `dist/`. See [DEVELOPMENT.md](./DEVELOPMENT.md) for how the app works and how to add a card, and [anim/README.md](./anim/README.md) for drawing one.

## About

This is a fan project. It is not made or endorsed by Null Signal Games or Fantasy Flight Games.

Cards by [Fantasy Flight Games](https://www.fantasyflightgames.com) and/or [Null Signal Games](https://nullsignal.games), game symbols by [Null Signal Games](https://nullsignal.games/about/nsg-visual-assets/) under [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/).

The animations are drawn in code, based on the art on the cards. No picture of a card is in the app. Thanks to the illustrators:

| Illustrator | Cards |
| --- | --- |
| Cat Shen | Attini, Buzzsaw, Byte!, Deep Dive, Propeller |
| Bruno Balixa | Pinhole Threading, Revolver |
| Krembler | Flip Switch, Orbital Superiority |
| Adam S. Doyle | Myōshu |
| Benjamin Giletti | Loup |
| Galen Dara | Brân 1.0 |
| Kate Niemczyk | Sure Gamble |
| Kevin Tame | Bravado |
| Kira L. Nguyen | Hedge Fund |
| Marlon Ruiz | AU Co. |
| Martin de Diego Sádaba | Hermes |
| NtscapeNavigator | Archer |

## License

[MIT](./LICENSE). It does not cover the cards and the game symbols: see [About](#about).
