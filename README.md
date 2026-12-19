# BombSquad - FARM BUGMONEYS
### A Tampermonkey/Greasemonkey userscript which auto-solves the BombSquad minigame in [BugOS](https://28awesomebugs.org/bug-os/).

[Install the userscript](https://raw.githubusercontent.com/anastaci1a/BombSquad-Farm/refs/heads/master/bombsquad-farm.user.js) with Tampermonkey or Greasemonkey enabled.

This script adds a `FARM BUGMONEYS` button to the top bar of every BombSquad window. While it is on, each bomb's puzzle (arithmetic, powers, hex/binary conversion, boolean logic) is solved the moment it appears. Every BombSquad window farms on its own, with its own speed and its own earnings rates.

> ## Demo:
> ![](demo.gif)

## Controls

All of these are added to the game's top bar, styled from the site's own buttons.

| Control | What it does |
|---|---|
| Balance | The line's unbanked earnings, in the game's 3-significant-figure format. Shift-click it to toggle discard mode for that window. |
| `↑` | Pays the balance out to the wallet (only while farming). |
| Bin | Replaces `↑` in discard mode: throws the balance away. |
| `FARM BUGMONEYS` | Turns farming on and off. The line is armed while it is on and stopped when it goes off. |
| Speed | Click to cycle `1x` → `10x` → `MAX`. Only shown while farming; resets to `1x` whenever farming is toggled. |
| `/min`, `/hour` | Earnings rate over the last 5 minutes, for this window. |

## Speeds

| Speed | Behaviour |
|---|---|
| `1x` | The game at its normal pace, solved instantly. |
| `10x` | Belt, shutters and waits run ten times faster; shutters hidden. |
| `MAX` | No waiting at all. An endless belt of bombs, fire in front of and behind the belt, sparks, and smoke gathering at the top. |
| `MAX+` | Shift-click the speed button. Pays out as fast as the page can run the game's own code. Adds a red wash, bigger fire, and staged explosions (see below). |
| `MAX-` | Shift-click again. Fails on purpose just as fast, with everything inverted and the belt running backwards. |

A plain click from `MAX+` or `MAX-` goes back to `1x`.

## Explosions

In `MAX+` and `MAX-`, every few seconds one of the bombs on the belt blows up. Farming carries on at full speed underneath; only the picture is staged.

1. **Build-up.** Time slows and the picture darkens while the camera closes in on the chosen bomb and follows it, hand-held, along the belt. The bomb's countdown scrambles, and it swells, shakes, heats up, throws light and sparks, and crackles with small arcs of lightning, before drawing a last breath.
2. **Impact.** Five drawn frames in quick succession (pencil outline, black and white, negative, ink with orange, colour split), each with a kick of the window.
3. **Release.** The game's own explosion animation, a shockwave along the ground, and a window shake as time snaps back.
4. **Aftermath.** The blast's light dies away, leaving smoke that climbs and clears from the bottom up, shrapnel that bounces and rides off on the belt, jets of sparks, drifting embers, a scorch on the wall behind, and thicker smoke overhead for a while.

Where the bomb blows is picked evenly along the belt. One that blows soon after coming into view gets a shorter build-up, less zoom, and a smaller, quicker explosion with less aftermath; one that rides right across gets the full treatment.

The impact frames flash. Set `IMPACT_FLASH` to `false` at the top of the script to replace them with faint focus lines; this also happens automatically when the system asks for reduced motion.

## Discard mode

Hold shift and click a window's balance to toggle discard mode for that window. While it is on, the window's title becomes `BombSquad*`, the payout arrow becomes a bin, and that window's balance is never sent to the wallet: not from the bin button, not when the window is closed, not when the page unloads. Shift-click the balance again to turn it off.

## Notes

- Everything is tuned by the constants at the top of the script (speeds, effect sizes, shake strength, fade times).
- The script only drives the game that is already running in the page: it clicks the game's own buttons and calls the game's own timers. It sends nothing to the site's server; the only thing it fetches is the game's own explosion animation, for the effects.
- Debug messages are logged to the console with a `[BSF]` prefix.
- It depends on the game's current markup and code, so a site update can break it.
