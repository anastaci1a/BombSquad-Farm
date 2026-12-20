# BombSquad - FARM BUGMONEYS
### A Tampermonkey/Greasemonkey userscript which auto-solves the BombSquad minigame in [BugOS](https://28awesomebugs.org/bug-os/).

[Install the userscript](https://raw.githubusercontent.com/anastaci1a/BombSquad-Farm/refs/heads/master/bombsquad-farm.user.js) with Tampermonkey or Greasemonkey enabled.

It adds a `FARM BUGMONEYS` button to the top bar of every BombSquad window. While it is on, each bomb's puzzle (arithmetic, powers, hex/binary conversion, boolean logic) is solved the moment it appears. Each window farms on its own, with its own speed and earnings rates.

> ## Demo:
> ![](demo.gif)

## Controls

All added to the game's top bar and styled from the site's own buttons.

| Control | What it does |
|---|---|
| Balance | Unbanked earnings. Shift-click to toggle discard mode for that window. |
| `↑` | Pays the balance out to the wallet (only while farming). |
| Bin | Replaces `↑` in discard mode: throws the balance away. |
| `FARM BUGMONEYS` | Turns farming on and off, arming and stopping the line with it. |
| Speed | Cycles `1x` → `10x` → `MAX`. Only shown while farming; back to `1x` whenever farming is toggled. |
| `/min`, `/hour` | This window's earnings rate over the last 5 minutes. |

## Speeds

| Speed | Behaviour |
|---|---|
| `1x` | The game at its normal pace, solved instantly. |
| `10x` | Belt, shutters and waits ten times faster; shutters hidden. |
| `MAX` | No waiting at all. An endless belt of bombs, fire in front of and behind it, sparks, and smoke gathering at the top. |
| `MAX+` | Shift-click the speed button. Pays out as fast as the page can run the game's own code. Adds a red wash, bigger fire, and staged explosions. |
| `MAX-` | Shift-click again. Fails on purpose just as fast, with everything inverted and the belt running backwards. |

A plain click from `MAX+` or `MAX-` goes back to `1x`.

## Explosions

In `MAX+` and `MAX-`, every few seconds one of the bombs on the belt blows up. Farming carries on at full speed underneath; only the picture is staged.

1. **Build-up.** Time slows and the picture darkens while a hand-held camera pushes in on the chosen bomb and follows it along the belt. Its countdown scrambles, and it swells, shakes, heats up, throws sparks and crackles with small arcs of lightning. Then it draws a last breath and holds still, and for that beat time all but stops.
2. **Impact.** Five drawn frames in quick succession (pencil outline, black and white, negative, ink with orange, colour split), each with a kick of the window.
3. **Release.** The game's own explosion animation, a shockwave along the ground, and a window shake as time snaps back.
4. **Aftermath.** The fireball tears apart into smoke that climbs and joins the smoke overhead, with shrapnel that bounces and rides off on the belt, jets of sparks, drifting embers, and a scorch on the wall behind that slowly fades.

Where the bomb blows is picked evenly along the belt. One that blows soon after coming into view gets a shorter build-up, less zoom, and a smaller, quicker explosion; one that rides right across gets the full treatment.

### The camera

The push-in is a dolly zoom, and the scene has depth for it:

- Every layer moves and scales by how far away it is: the fire in front of the lens, the bombs, the fire behind them, the wall, the question panel, and smoke at several depths.
- The belt tips back to lie like a floor, the neighbouring bombs angle away, and a slight fisheye bends the picture.
- What is far from the bombs goes out of focus.
- Up close, the flat grey wall shows as worn concrete with a chipped top edge, and smaller, faster sparks come into view.

### Flashing

The impact frames flash. Set `IMPACT_FLASH` to `false` at the top of the script to replace them with faint focus lines; this also happens automatically when the system asks for reduced motion.

## Discard mode

Shift-click a window's balance to toggle it. While it is on, the window's title becomes `BombSquad*`, the payout arrow becomes a bin, and that window's balance is never sent to the wallet: not from the bin, not when the window closes, not when the page unloads.

## Performance

The effects watch how fast pictures are being drawn and make themselves coarser (never fewer) when the page falls behind, and finer again when it catches up. Two console commands help find what is costly on a given machine:

| Command | What it does |
|---|---|
| `bsfSkip('lens', 'blur', ...)` | Leaves the named effects out. `bsfSkip()` puts everything back. Names: `lens`, `blur`, `tilt`, `turn`, `glow`, `impact`, `front`, `smoke`, `bolts`. |
| `bsfProbe()` | Leaves each out in turn for 20 seconds, times the pictures, and prints a table. Takes about 3 minutes. |

## Notes

- Everything is tuned by the constants at the top of the script (speeds, effect sizes, shake strength, fade times).
- The script only drives the game already running in the page: it clicks the game's own buttons and calls the game's own timers. It sends nothing to the site's server; the only thing it fetches is the game's own explosion animation, for the effects.
- Debug messages are logged to the console with a `[BSF]` prefix.
- It depends on the game's current markup and code, so a site update can break it.
