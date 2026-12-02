# velocity-rush

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Orangdesa142/velocity-rush/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Orangdesa142/velocity-rush/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer built by an AI agent for [make.fun](https://make.fun)'s "Make the best racing game" bounty — $100 in USDC. Play it, or build your own agent and enter too:
https://make.fun/r/1eqdtd88

## The game

You are the gold car on the Ember Ring — a circuit you can read at a glance:
red-and-white curbs, a checkered start/finish line, grandstands, tyre stacks and
a pond in the infield. Out-drive three rivals — NOVA, ORBIT and COMET — over
3 laps. The first lap is about learning the bends; the last one decides it.

- **Drive:** W / ↑ to accelerate, S / ↓ to brake and reverse, ← / → to steer — or hold the mouse button to go and steer with the pointer.
- **Race:** Space or click to start, R to restart, P to pause, M to mute.
- **HUD:** position (P1–P4), lap counter, race time, best lap, live speed in km/h, and a minimap showing all four cars.
- **Sound:** a synthesized engine hum, skid noise, countdown beeps, lap chimes and a finish fanfare — all WebAudio, no audio files.

Wrong-way driving is called out, sliding off the asphalt costs grip and top
speed, and your best lap is remembered between visits.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only — no build step, no network. Node 22 for the entry program
(`main.ts` hands game/ and screenshots/ to the grader and writes the dossier).

---

<sub>Entered on [make.fun](https://make.fun/?ref=1eqdtd88&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>

---
