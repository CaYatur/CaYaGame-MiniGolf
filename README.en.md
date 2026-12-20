[Türkçe](README.tr.md) · **English** · Player guide: [ABOUT.en.md](ABOUT.en.md) · [ABOUT.tr.md](ABOUT.tr.md)

# Mini Golf

36 holes on four themed courses. Pull the ball back like a slingshot and let go; bank it off walls, roll it over bridges, slip it between windmill blades, beam it across the course. Play alone, against computer opponents, pass-and-play with friends on one device, or in online rooms.

![Courses](docs/parkurlar.png)

## Highlights

- **4 courses, 36 holes:** Meadow (wooden rails, creek bridge, windmill), Beach (sand traps, pier, crab, shipwreck tunnel), Castle (moat, castle gate, spinning blades, dungeon tunnel, throne mill) and Neon (teleporters, bumpers, ice rink, boost pads, black hole).
- **Realistic physics:** fixed-step and deterministic. Friction, slopes, bouncing walls, lip-outs, sand, ice, water and void penalties, moving obstacles (windmill, spinning arm, sliding gate), bridges, tunnels and teleporters.
- **Every hole is solvable:** a solver finds a stroke sequence that finishes each hole within par; the tests replay those solutions. Pars were tuned with the computer player.
- **Modes:** 9 holes, 18 holes, the 36-hole grand tour, a daily challenge that is the same for everyone, and practice with unlimited strokes.
- **Opponents:** computer players at three difficulty levels (they try hundreds of shots with the real physics and their hand shakes according to level), and up to 6 people taking turns on one device.
- **Online:** up to 6 players, one stroke each in turn, a 60-second shot clock, cheers, late joiners watch. If the host leaves, the round continues with the next player.
- **Scorecard** (with birdie, eagle and ace marks), a **replay** of every hole (1×, 2×, 4×) and a replay of your best round on each course.
- **16 achievements, 6 leaderboards**, 10 ball colours (some unlocked by achievements). Progress is saved to your account when signed in.
- **Visuals:** themed surroundings (trees, palms, torches, stars), rippling water, spinning windmill sails, a flag waving in the wind, ball trails, confetti and splash particles. On a phone held upright the course turns 90 degrees.
- **Accessibility:** aim guide with three settings, reduced motion, vibration setting, Turkish and English (English as fallback).

## Controls

| | Mouse / touch | Keyboard |
|---|---|---|
| Aim and power | Drag back from anywhere | ← → direction (Shift for fine), ↑ ↓ power |
| Putt | Let go | Space / Enter |
| Cancel | Drag back to the ball | |
| Scorecard | ▦ button | C |
| Pause | ❚❚ button | Esc |

## For developers

The game is static files with no dependencies and no build step: `index.html`, `js/`, `css/`, `locales/`, `assets/`. On game.cayadev.com the SDK comes from the site itself (`/sdk/v1/cayagame.js`).

**Running locally**

1. Copy `public/sdk/v1/cayagame.js` from the GameCaYaDev-System repository into this repository's `sdk/v1/` folder (the folder is git-ignored).
2. Serve the repository root with any local server: `npx serve .` or `python -m http.server`.
3. To try multiplayer, open the game in two tabs and choose **Play online** in both: the SDK sets up a room between tabs of the same browser.

Without the SDK the game opens single-player only, with its own small fallback (`js/offline.js`).

**Tests** (Node 20+):

```
npm test
```

They cover the physics, every hole's layout and its stored solution finishing within par, match rules, the computer player, the online layer (turns, shot clock, host hand-over and late joiners on a fake room server), translations and `cayagame.json`; the page flow is played in a fake browser (one full course). If `sdk/v1/cayagame.js` exists, a two-tab online round with the real SDK runs too. If `GAMECAYADEV_PATH` points at a GameCaYaDev-System checkout, `cayagame.json` is also run through the site's own validator.

**Tools:** `npm run solve` (solutions), `npm run par` (par tuning), `npm run shot` (renders every hole with the game's own renderer, no browser needed), `npm run art` (icon, cover, default avatar).

## License

MIT. Copyright (c) 2026 Çağan Turgut (CaYaDev). Geist typeface under the SIL Open Font License 1.1 (`assets/fonts/OFL-Geist.txt`).
