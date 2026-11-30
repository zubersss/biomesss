# Biomes: working notes

Short notes so a later session can carry on. Newest facts win; delete what stops being true.

## What this is
A living-world physics sandbox for one phone (Samsung Galaxy S23 Ultra, Chrome for Android, landscape, touch).
The full brief from the owner is in `BRIEF.md`. The owner is not a programmer: write to them in short plain
messages, decide technical questions yourself, ask only about money, accounts, asset rights and taste.

## What exists
- `docs/` is the published static site (GitHub Pages).
  - `docs/probe/index.html`: one-page phone probe ("probe 1"). Prints what the browser offers (WebGPU adapter,
    features and limits; WebGL 2 limits, extensions, float targets and filtering), runs a 1024x1024 grid
    simulation test and a fill-rate test in both APIs, off screen (timed to GPU completion) and on screen
    (frame intervals, every refresh and paced to every second refresh), and ends in a text to paste back.
    `?quick` shortens it, `?auto` starts it without a tap.
- `tools/serve.mjs`: static server for local testing. `tools/probe-test.cjs`: runs the probe headless.

## Decisions
- (pending) WebGPU or WebGL 2: decided once, from the probe's numbers on the phone.

## Local testing facts (this cloud container, not the phone)
- Headless Chromium runs WebGL 2 and WebGPU on a software GPU (SwiftShader) with the flags in
  `tools/probe-test.cjs`. Frame rates here mean nothing.
- WebGPU cannot draw to a canvas here: the device is destroyed on the first presented frame. Off-screen
  rendering and compute work. So screenshots of a WebGPU picture must come from an off-screen target read back.

## What the phone measured
Nothing yet from this project. Figures from the owner's earlier WebGL 2 game are in the brief.
