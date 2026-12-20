# BombSquad - FARM BUGMONEYS
### A Tampermonkey/Greasemonkey userscript which auto-solves the BombSquad minigame in [BugOS](https://28awesomebugs.org/bug-os/).

[Install the userscript](https://raw.githubusercontent.com/anastaci1a/BombSquad-Farm/refs/heads/master/bombsquad-farm.user.js) with Tampermonkey or Greasemonkey enabled.

It adds a `FARM BUGMONEYS` button to the top bar of every BombSquad window. While it is on, each bomb's puzzle is solved the moment it appears. Each window farms on its own, with its own speed and earnings rates.

> ## Demo:
> ![](demo.gif)

## Controls

| Control | What it does |
|---|---|
| Balance | Unbanked earnings. Shift-click to toggle discard mode for that window. |
| `↑` | Pays the balance out to the wallet (only while farming). |
| `FARM BUGMONEYS` | Turns farming on and off. |
| Speed | Cycles `1x` → `10x` → `MAX`. Only shown while farming. |
| `/min`, `/hour` | This window's earnings rate over the last 5 minutes. |

## Speeds

| Speed | Behaviour |
|---|---|
| `1x` | The game at its normal pace, solved instantly. |
| `10x` | Ten times faster, shutters hidden. |
| `MAX` | No waiting at all: an endless belt of bombs, with fire, sparks and smoke. |
| `MAX+` | Shift-click the speed button. Pays out as fast as the page can run, with staged explosions. |
| `MAX-` | Shift-click again. Fails on purpose just as fast, inverted, belt running backwards. |

A plain click from `MAX+` or `MAX-` goes back to `1x`.

## Explosions

In `MAX+` and `MAX-`, every few seconds one of the bombs on the belt blows up. Farming carries on at full speed underneath; only the picture is staged.

Time slows while a hand-held camera pushes in on the chosen bomb in a dolly zoom, with depth, focus and a slight fisheye. The bomb swells, shakes and crackles with lightning, then draws a last breath: everything on it turns blue, its countdown locks at `88:88.88`, and time all but stops. Then a few drawn impact frames, the blast, and an aftermath of smoke, shrapnel, sparks and a scorch on the wall.

The impact frames flash. Set `IMPACT_FLASH` to `false` at the top of the script to turn that off; it is also off when the system asks for reduced motion.

## Discard mode

Shift-click a window's balance to toggle it. The title becomes `BombSquad*`, the payout arrow becomes a bin, and that window's balance is never sent to the wallet.

## Notes

- Everything is tuned by the constants at the top of the script.
- The effects make themselves coarser (never fewer) when the page falls behind. `bsfSkip('name', ...)` in the console leaves effects out, and `bsfProbe()` times each one.
- The script only drives the game already running in the page, and sends nothing to the site's server.
- Debug messages are logged to the console with a `[BSF]` prefix.
- It depends on the game's current markup and code, so a site update can break it.
