#!/bin/sh
# Makes the GIFs of the README, in media/. Needs ffmpeg.
cd "$(dirname "$0")/.." && rm -rf media && mkdir media

RUN=run-bravado:loop

# A film for each card: its start, and as much of the rest as it needs to be understood.
gifs() {
  for card in runner-sure-gamble runner-loup corp-hedge-fund corp-au-co run-bravado; do echo "$card $card"; done
  for card in breach-pinhole-threading steal-hermes score-orbital-superiority; do echo "$card $card:intro $card:loop:0-92"; done
  for card in moment-deep-dive moment-myoshu moment-byte; do echo "$card $card:intro $card:loop:0-46 $card:play $card:loop:0-30"; done
  for pair in barrier-bran+fracter-propeller sentry-archer+killer-revolver gate-attini+decoder-buzzsaw; do
    ice=${pair%+*} breaker=${pair#*+}
    echo "$ice $RUN:0-7 $RUN+$ice:intro $RUN+$ice:loop:0-92"
    echo "$breaker $RUN+$ice:loop:0-15 $RUN+$ice:hit+$breaker $RUN+$ice:hit+$breaker $RUN+$ice:loop:0-15"
    echo "$ice-fire $RUN+$ice:loop:0-23 $RUN+$ice:fire $RUN+$ice:loop:0-15"
  done
  echo "jackout-flip-switch $RUN:0-23 $RUN+jackout-flip-switch:intro"
  echo "jackout-flip-switch-calm $RUN:0-23 $RUN+jackout-flip-switch:calm"
}

gifs | SIZE=4 FPS=12.5 xargs -P 8 -L 1 sh -c 'out=$0; node tools/anim.ts gif "media/$out.gif" "$@" >/dev/null'

# A whole run.
SIZE=8 FPS=15.625 node tools/anim.ts gif media/run.gif \
  runner-sure-gamble:loop:0-46 run-bravado:intro $RUN:0-12 \
  $RUN+sentry-archer:intro $RUN+sentry-archer:loop:0-30 \
  $RUN+sentry-archer:hit+killer-revolver:intro:0-10 $RUN+sentry-archer:hit+killer-revolver:intro:0-10 $RUN+sentry-archer:hit+killer-revolver run-bravado:intro \
  $RUN+barrier-bran:intro $RUN+barrier-bran:loop:0-24 $RUN+barrier-bran:hit+fracter-propeller $RUN+barrier-bran:hit+fracter-propeller run-bravado:intro \
  breach-pinhole-threading:intro breach-pinhole-threading:loop:0-8 steal-hermes:intro steal-hermes:loop:0-100
