#!/bin/sh
# Makes the GIFs of the README, in media/. Needs ffmpeg.
cd "$(dirname "$0")/.." && rm -rf media && mkdir media

RUN=run-bravado:loop

breaks() { echo "$1 $RUN+$2:loop:0-15 $RUN+$2:hit+$1 $RUN+$2:hit+$1 $RUN+$2:loop:0-15"; }

# A film for each card: its start, and as much of the rest as it needs to be understood.
gifs() {
  for file in anim/*.ts; do
    card=$(basename "$file" .ts)
    case $card in
      runner-* | corp-* | run-*) echo "$card $card" ;;
      breach-* | steal-* | score-*) echo "$card $card:intro $card:loop:0-92" ;;
      moment-*) echo "$card $card:intro $card:loop:0-46 $card:play $card:loop:0-30" ;;
      barrier-* | sentry-* | gate-*)
        echo "$card $RUN:0-7 $RUN+$card:intro $RUN+$card:loop:0-92"
        echo "$card-fire $RUN+$card:loop:0-23 $RUN+$card:fire $RUN+$card:loop:0-15" ;;
      fracter-*) breaks "$card" barrier-bran ;;
      killer-*) breaks "$card" sentry-archer ;;
      decoder-*) breaks "$card" gate-attini ;;
      jackout-*)
        echo "$card $RUN:0-23 $RUN+$card:intro"
        echo "$card-calm $RUN:0-23 $RUN+$card:calm" ;;
    esac
  done
}

gifs | SIZE=4 FPS=12.5 xargs -P 8 -L 1 sh -c 'out=$0; node tools/anim.ts gif "media/$out.gif" "$@" >/dev/null' &

# A whole run.
SIZE=8 FPS=15.625 node tools/anim.ts gif media/run.gif \
  runner-sure-gamble:loop:0-46 run-bravado:intro $RUN:0-12 \
  $RUN+sentry-archer:intro $RUN+sentry-archer:loop:0-30 \
  $RUN+sentry-archer:hit+killer-revolver:intro:0-10 $RUN+sentry-archer:hit+killer-revolver:intro:0-10 $RUN+sentry-archer:hit+killer-revolver run-bravado:intro \
  $RUN+barrier-bran:intro $RUN+barrier-bran:loop:0-24 $RUN+barrier-bran:hit+fracter-propeller $RUN+barrier-bran:hit+fracter-propeller run-bravado:intro \
  breach-pinhole-threading:intro breach-pinhole-threading:loop:0-8 steal-hermes:intro steal-hermes:loop:0-100
wait $!
