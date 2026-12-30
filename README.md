# Button & Brush

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/DDDKINGXDD/button-and-brush-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/DDDKINGXDD/button-and-brush-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match in the browser: four ends, six stones a side,
hammer to the rink that did not score, and sweeping that visibly bends
the line of a sliding stone. A big Play button, first-throw tutorial
hints, a follow camera, collision particles with screen shake and
hit-stop, confetti celebrations and a ghost replay of your last shot
make the first thirty seconds count.

![Start screen with the Play button over a house full of stones](screenshots/1-cover.jpg)

## Play

Serve the `game/` folder with any static server, or run:

```sh
node serve.ts
```

then open the printed address in a desktop browser. No build step and
no network requests: every file the game loads lives under `game/`.

- **Mouse or finger** aims, with a dotted preview of the stone's real
  curling path. On touch, drag to aim while holding.
- **Hold mouse, finger or Space** to set weight on the labelled meter
  (guard / draw / take-out), release to throw.
- **A / D** (or the Curl button) chooses in-turn or out-turn curl.
- While your stone slides, **hold the mouse button, finger or S** and
  brush just ahead of it: sweeping warms the ice, so the stone runs
  farther and straightens, leaving a fading brush trail.
- **P** pauses, **M** mutes, **H** shows help, **R** (or the Replay
  button) replays the last shot as a ghost. The **Demo end** button
  lets the AI skip play both rinks, and rivals can be set to Club or Pro.

The rival skip reads the house and chooses corner guards, draws,
freezes, guard peels and take-outs, sweeping its own stones when the
line needs help. Stones collide with real momentum transfer, hog-line
and back-line rules are enforced, and only one rink scores per end.
All sound — throw whoosh, granite clack, brush swish, crowd cheer — is
synthesised with WebAudio; there are no audio or image assets.

## Layout

- `game/` — the static game, split by job: `config.js` (sheet and
  tuning), `physics.js` (slide, curl, sweeping, collisions), `score.js`
  (end scoring and hammer), `ai.js` (the rival skip), `render.js`
  (sheet, crowd, stones, sweepers, scoreboard, banners and hints),
  `fx.js` (particles, popups, shake, hit-stop), `input.js`, `audio.js`
  (synthesised rink sounds) and `main.js` (match flow, camera, replay).
- `tests/` — Node test suite for rules, physics hooks, AI choices and
  FX scaling: `node --test tests/game.test.mjs`.
- `main.ts` — copies `game/` and `screenshots/` to the output directory
  and writes the dossier with `vendor/makefun-game.ts`.
- `screenshots/` — real renders of the game in a browser.
- `serve.ts` — a tiny local server for playing the game.

## Run it

```sh
node serve.ts
```

## License

MIT. See [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=hf905e2c&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
