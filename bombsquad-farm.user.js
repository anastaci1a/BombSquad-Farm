// ==UserScript==
// @name         BombSquad: FARM BUGMONEYS
// @namespace    bombsquad-farm
// @version      2.176.0
// @description  Adds a FARM BUGMONEYS button to BugOS BombSquad that solves every bomb automatically.
// @match        https://28awesomebugs.org/bug-os/
// @match        https://28awesomebugs.org/bug-os/*
// @icon         https://28awesomebugs.org/bug-os/assets/experience/icons/apps/bombsquad.png
// @grant        none
// @inject-into  page
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  if (window.__bombsquadFarm) return;
  window.__bombsquadFarm = true;
  // For finding out which effect a slow machine is choking on: from the
  // console, bsfSkip('lens') (or several: bsfSkip('lens', 'blur')) leaves
  // those out from then on; bsfSkip() puts everything back. The names:
  //   lens    the fisheye over the whole window while the camera is in
  //   blur    the soft focus on the question panel
  //   tilt    the belt lying back like a floor
  //   turn    the bombs either side angling away
  //   glow    the heat on the bomb about to go
  //   impact  the whole-window colour treatments of the impact frames
  //   front   the fire in front of the lens
  //   smoke   the smoke at the top
  //   bolts   the lightning on the bomb about to go
  const skipping = new Set();
  window.bsfSkip = (...names) => {
    skipping.clear();
    for (const name of names) skipping.add(String(name));
    console.log('[BSF] leaving out:', [...skipping].join(', ') || 'nothing');
  };
  // bsfProbe() in the console measures what each of those costs on this
  // machine: it leaves them out one at a time, for `seconds` each (20 unless
  // told otherwise), timing the pictures with the camera out and with it in,
  // and prints the lot. ('canvases': every layer this script draws, hidden
  // but still drawn, which tells drawing them from showing them.) Leave a
  // MAX+ window as it is normally used until it reports.
  const PROBE_PARTS = ['nothing', 'lens', 'blur', 'tilt', 'turn', 'glow', 'impact', 'front', 'smoke', 'bolts', 'canvases'];
  let probe = null;
  function probeStep(now) {
    const part = PROBE_PARTS[probe.at];
    skipping.clear();
    if (part !== 'nothing' && part !== 'canvases') skipping.add(part);
    probe.hide.textContent = part === 'canvases' ? 'canvas[class^="bsf-"]{visibility:hidden !important}' : '';
    probe.until = now + probe.ms;
    probe.settle = now + 1500;                       // (the change itself is not timed)
    probe.got = { out: { n: 0, sum: 0, worst: 0 }, in: { n: 0, sum: 0, worst: 0 } };
    console.log(`[BSF] probe ${probe.at + 1}/${PROBE_PARTS.length}: without ${part}...`);
  }
  function probeFrame(raw, now, camIn) {
    if (!probe.until) probeStep(now);
    if (now > probe.settle && raw < 1000) {
      const got = probe.got[camIn ? 'in' : 'out'];
      got.n++;
      got.sum += raw;
      got.worst = Math.max(got.worst, raw);
    }
    if (now < probe.until) return;
    probe.rows.push({ part: PROBE_PARTS[probe.at], ...probe.got });
    if (++probe.at < PROBE_PARTS.length) return probeStep(now);
    const rows = probe.rows;
    probe.hide.remove();
    probe = null;
    skipping.clear();
    const say = (got) => (got.n ? `${(got.sum / got.n).toFixed(1)} ms (worst ${got.worst.toFixed(0)}, ${got.n} pictures)` : 'not seen');
    console.log('[BSF] probe done. Time per picture, leaving out one thing at a time (lower = that thing is costly):\n' +
      rows.map((row) => `  without ${row.part.padEnd(9)} camera out: ${say(row.out)};  camera in: ${say(row.in)}`).join('\n') +
      `\n  window ${window.innerWidth}x${window.innerHeight} at ${window.devicePixelRatio || 1}x`);
  }
  window.bsfProbe = (seconds) => {
    if (probe) return console.log('[BSF] probe already running');
    const hide = document.createElement('style');
    document.head.appendChild(hide);
    probe = { at: 0, ms: Math.max(5, Number(seconds) || 20) * 1000, until: 0, rows: [], hide };
    console.log(`[BSF] probe started: about ${Math.round((probe.ms * PROBE_PARTS.length) / 60000)} min. Keep a MAX+ window running as usual.`);
  };

  // ---- Tunables -----------------------------------------------------------
  const ANSWER_DELAY_MS = 0;   // extra wait before answering each bomb
  const HUE_SPEED = 180;       // degrees per second, at every game speed
  const HUE_GAP = 60;          // degrees between the two gradient ends
  const EASE_MS = 125;         // active <-> inactive fade
  const SPEEDS = [1, 10, 100];   // what the speed button cycles through
  const SPEED_PLUS = 1000;     // not in the cycle: shift-click the speed button to select it
  const PLUS_BURST_MS = 12;     // at MAX+, how long each solved bomb is paid out for before moving on
  const SPEED_MINUS = 2000;    // shift-click again from MAX+: fails on purpose, over and over
  const PARADE_HANDOVER_MS = 8000; // longest wait for the game's next bomb after the MAX belt clears
  const INVERT_EASE_MS = 500;  // how long the MAX- colour inversion takes to fade in or out
  const PARADE_TURN_MS = 400;  // how long the MAX belt takes to change direction or speed
  // The MAX belt's speed, in bomb-lengths a second: the same whatever the
  // size of the window. (The game's own belt is faster the wider the window,
  // having further to bring each bomb in the same time; ten times that, in a
  // window four bombs wide, is 18.75; this is eight tenths of that.)
  const PARADE_BOMBS_PER_SEC = 15;
  const MINUS_BOMB_MS = 500;   // at MAX-, how long each bomb is failed before a new one is fetched
  const SPEED_LABELS = { 100: 'MAX', 1000: 'MAX+', 2000: 'MAX-' }; // shown instead of "100x"
  const speedLabel = (v) => SPEED_LABELS[v] || v + 'x';
  // Hue spread between the gradient's corners at particular speeds (default HUE_GAP).
  // MAX stretches the gradient into a full rainbow.
  const SPEED_LOOK = { 100: { gap: 360 }, 1000: { gap: 360 }, 2000: { gap: 360 } };
  const HIDE_SHUTTERS_FROM = 10; // from this speed up, the shutters are hidden
  const INSTANT_FROM = 100;    // from this speed up, the game's waits are skipped entirely
  const INSTANT_SLICE_MS = 4;  // how long to run flat out before letting the page breathe (and draw: longer, and every picture waits for it)
  const STATIONARY_FROM = 100; // from this speed up, the belt and bomb stand still
  const RATE_WINDOW_MS = 300000; // the /min and /hour rates cover this much recent time
  // MAX+ and MAX-: one big explosion about every second, rising from the bottom
  // edge, each with a shake of the whole BugOS window.
  const BOOMS_AT = (speed) => speed === SPEED_PLUS || speed === SPEED_MINUS;
  const BIG_BOOM_EVERY_MS = [1500, 2800];
  // Each explosion is staged: a slow-motion wind-up, a few impact frames with
  // everything frozen, then the blast itself at full speed.
  const WINDUP_MS = 2200;             // the ease down into slow motion
  const WINDUP_HOLD_MS = 500;         // ... then this long at the slowest, the bomb crawling, before it blows
  const WINDUP_SLOW = 0.06;            // how slow things get by the end of the wind-up (1 = normal)
  const WINDUP_ZOOM = 1.4;           // the view pushes in this far towards the blast
  const WINDUP_DARKEN = 0.5;           // how dark the edges get
  const CAM_SMOOTH_MS = 180;           // how softly the camera moves (larger = lazier)
  // It has weight: however far or suddenly what it is following moves, it
  // never speeds up or slows down harder than this, and the push it is given
  // builds and lets go gradually (see updateCam).
  // (What somebody with a camera in their hands can do: taking the picture
  // as some 40 degrees across, about 160 degrees a second, per second, which
  // is a firm, deliberate pan and well short of a whip.)
  const CAM_ACCEL = 4;                 // across the picture: window widths per second, per second
  const CAM_ACCEL_ZOOM = 5;            // the push-in: times per second, per second
  const CAM_PUSH_MS = 15;              // how gradually a push comes on
  const WINDUP_SHORT = 0.45;           // the share of WINDUP_MS a bomb gets when it blows just after coming into view (the full time for one that rides right across)
  const WINDUP_SHORT_ZOOM = 0.4;       // the share of the push-in a blast with the shortest build gets
  const AFTER_SHORT = 0.5;             // and the share of the aftermath (smoke, pieces, sparks, the burn on the wall) it leaves
  const SMALL_BLAST_FAST = 1.7;        // the smallest blast and what it leaves play out this many times faster than the biggest
  const WINDUP_CURVE = 7;              // how early the speed is shed: higher = the bomb that blows is nearer when it starts, and in view for more of it
  const WINDUP_HUSH_MS = 460;           // the breath drawn in at the end: the build-up crests and rolls over into a tightening, then a beat of stillness
  const WINDUP_HUSH_SLOW = 0.05;       // how much of the slow motion's speed is left by the end of that breath (1 = no slower for it)
  const WINDUP_BREATH_MORE_MS = [140, 750];   // the breath is this much longer than that: for the smallest blast, and for the biggest
  const WINDUP_CHARGE_CURVE = 0.8;     // how early the bomb starts to show what is coming (1.5 = only late on; lower = from the very start of the slow motion)
  const STILL_BELOW = 0.03;            // with time slowed to under this share of full speed (deep in the last breath), the fire in front and the smoke all but stand still: so they are redrawn only ...
  const STILL_EVERY = 6;               // ... every so many pictures, and the time saved is the lightning's
  const WINDUP_FIRE_PARTS = 0.9;       // how far the fire in front of the lens thins out over the bomb about to go, so that it is seen through it (0 = not at all, 1 = clean away)
  const WINDUP_BREATH_ZOOM = 0.07;     // in that breath the view pushes in this much further ...
  const WINDUP_BREATH_DOLLY = 0.35;    // ... the camera comes this much closer still (with the lens opened to match: what is far falls back further behind the bomb) ...
  const WINDUP_BREATH_LENS = 0.5;      // ... its fisheye bends this much harder on top of that ...
  const WINDUP_BREATH_LOWER = 0.06;    // ... it is aimed this much lower (a share of the picture's height) ...
  const WINDUP_BREATH_DIGIT_GLOW = [[11, 0.05], [7.5, 0.08], [5, 0.12], [3, 0.2], [1.6, 0.3]];   // ... their glow on the top layer: [how far out, in stroke widths; how strong], widest first ...
  const WINDUP_BREATH_DARKEN = 0.3;    // ... and the edges of the picture darken this much more, both easing in as time slows for it
  const LIGHTNING_MOST = 250;          // how many bolts of lightning are alive around the bomb at the height of its last breath
  const LIGHTNING_FINE = 40;           // up to this many alive, each is made in full detail ...
  const LIGHTNING_COARSE = 160;        // ... and from this many on, at its plainest (in a crowd the detail of any one is lost, and costs the same)
  const LIGHTNING_BUILD = 0.048;       // the share of that reached by the end of the build-up, before the breath (it climbs to this from nothing)
  const LIGHTNING_LIFE_MS = [2.5, 5];  // how long a bolt takes to grow to its full length, on the scene's own clock: a flicker at full speed, about a second to watch in the last breath
  const LIGHTNING_SNAP = 0.25;         // a bolt grows a stretch at a time, as lightning does: the share of each step spent darting out (the rest it waits, before the next)
  const LIGHTNING_TAIL = 0.5;          // how much of a bolt's length stays lit behind its growing end, before its base lets go
  const LIGHTNING_LEAPS = 0.1;         // the share of bolts that leap off the bomb, rather than run over its surface
  const LIGHTNING_LEFT = 1.13;         // the bomb's picture reaches further to the left of its middle than to the right: the lightning's shape is this much longer that way
  const LIGHTNING_HEIGHT = [0.4, 0.14];   // ... and how deep the layer they run in is above that, as the breath begins and at the blast: it is drawn in close about the bomb, steadily, all through the breath
  const LIGHTNING_FLOOR = 0.75;        // the underside of the bomb is closed to the lightning: how far round from straight down that reaches, either way (radians)
  const LIGHTNING_HOVER = 1.1;         // how far off the bomb's surface the ones running round it are (1 = touching)
  const WINDUP_STILL_MS = 60;          // that beat
  // Depth, while the camera is in close. The scene is not one flat sheet:
  // everything in it stands at a distance of its own, and all of it is seen
  // through one camera. At rest that camera is infinitely far off with an
  // infinitely long lens, which is the flat view the game draws. For a blast
  // it comes in to CAM_NEAR_PX from the bombs while its lens widens just
  // enough to give the bombs the size the push-in calls for (a dolly zoom):
  // so whatever is behind the bombs shrinks towards the point the camera is
  // looking at (the middle of the picture), whatever is in front of them
  // swells, each by exactly what its distance makes it, and all of it slides
  // against the rest as the camera follows the bomb. Focus stays on the bombs; the blur on everything else
  // is its distance's too. Distances are in px behind the bombs (in front of
  // them: negative).
  const CAM_HOLD_Y = 0.7;              // how far down the picture the camera wants the bomb it is on (smaller = aimed lower: the bomb higher, more of what is below it in view)
  const CAM_NEAR_PX = 500;             // how close the camera comes to the bombs (smaller = more violent perspective)
  const CAM_APPROACH = 1.1;            // how late in the push-in it does most of its coming closer (1 = evenly)
  // The back wall, with the panel that has the question on it: just far enough
  // off that the push-in leaves it the size it was (the wall comes up over it).
  const DEPTH_FAR_PX = (WINDUP_ZOOM - 1) * CAM_NEAR_PX;
  const DEPTH_BACK_PX = 45;            // the fire and smoke just behind the bombs
  const DEPTH_FRONT_PX = -120;         // the fire along the bottom edge, in front of the bombs, and the sparks rising from it
  const DEPTH_NEAR_PX = -215;          // ... and the part of both that is nearer still, right in front of the lens
  const NEAR_SHARE = 0.3;              // how much of that fire and of those sparks is in the nearer part
  // The top bar hangs at the distance at which the push-in and the widening
  // lens cancel out: at full push-in it is seen exactly the size it is at
  // rest (and on the way there within half a percent of it, never smaller).
  const DEPTH_TOPBAR_PX = (WINDUP_ZOOM - 1) * CAM_NEAR_PX;
  // That wide a lens bends the picture, too (barrel distortion: what is in
  // front of it bulges towards you and straight edges bow outwards). It is
  // centred on the row of bombs. How much, at full push-in: there, things are
  // magnified by 1 / (1 - this). 0 = none (it is the costliest part of the
  // look: one filter over the whole window).
  // How much is drawn. A layer of effects is never drawn with more pixels
  // than this, however big the window (a full-screen window has six times
  // the pixels of a small one, and there are a dozen such layers); what is
  // soft or out of focus anyway gets far fewer, and is not blurred besides:
  // drawn small and shown big, it is soft already.
  const RES_SHARP_PX = 0.8e6;          // the blasts, sparks, impact frames, the fire behind the bombs
  const RES_SOFT_PX = 0.26e6;          // the fire in front of the lens, the burn on the wall
  const RES_SMOKE_PX = 0.13e6;         // each sheet of the smoke at the top
  const RES_FRONT_MOST = 0.7;          // the fire in front is never drawn finer than this (pixels per CSS pixel), nor ...
  const RES_NEAREST_MOST = 0.45;       // ... the part of it right by the lens than this
  // The effects cost what they are allowed to cost, whatever the size of the
  // window: the script times its own drawing and the pace the pictures come
  // at, and moves along these steps (each a share of the budgets above: how
  // finely things are drawn, never how many of them there are) until both
  // are within bounds; and back up, cautiously, when there is room to spare.
  const QUALITY_STEPS = [1, 0.8, 0.64, 0.5, 0.4, 0.32, 0.25, 0.2];
  const FRAME_WORK_MS = 4.5;           // what the script may spend on one picture, on average
  const FRAME_LATE = 1.3;              // ... and how much slower than the screen the pictures may come
  const FRAME_MIN_MS = 13;             // nothing is drawn more often than this (a 144 Hz screen gets every other frame)
  const PACE_REPORT_MS = 10000;        // with the effects on, how often the console is told how drawing is keeping up (0 = never)
  const QUALITY_START = 3;             // which of those steps is assumed before anything has been timed: from the middle, to climb where there is room and not to begin heavy and fall
  let qualityAt = QUALITY_START;
  let quality = QUALITY_STEPS[QUALITY_START];
  let renderLevel = quality < 0.45 ? 2 : quality < 0.75 ? 1 : 0;                // (how far the effects have been coarsened: 0, 1 or 2)
  function resFor(w, h, budget, most) {
    const fits = Math.sqrt((budget * quality) / Math.max(1, w * h));
    return Math.round(Math.min(window.devicePixelRatio || 1, fits, most || 9) * 100) / 100;
  }
  const LENS_BULGE = 0.11;
  const LENS_BULGE_SIDE = 0.45;        // how much of that bend there is sideways (1 = as much as up and down)
  const LENS_CENTRE_Y = 0.78;          // how far down the picture its centre is: where the camera holds the bombs
  // Focus stays on the bombs, and what is nearer or further is out of focus by
  // what a real lens of this opening would make it: in proportion to how far
  // it is from the bombs, over how far it is from the camera, and to how big
  // the picture is drawn. So nothing is soft with the camera far off, things
  // behind the bombs go soft gently, and things in front of them faster and
  // faster the nearer the lens they are.
  const LENS_OPENING_PX = 11;          // how wide the lens's opening is (0 = everything sharp)
  // The belt is a floor: a surface lying back from the picture by this many
  // degrees, of which the flat view shows only the foreshortened height. Seen
  // from close by it is what it is: its far edge further off and smaller,
  // its near edge nearer and bigger. (No amount is chosen: it follows from
  // the camera's distance.)
  const BELT_LIE_DEG = 66;
  // The wall behind the belt is concrete. From where the game is played it
  // is too far off to make anything out: flat grey. As the camera comes in,
  // what it is made of comes into view, the big things first (the mottling
  // and stains of it), then, close to, the fine ones (its grain, its pores,
  // hairline cracks).
  const CONCRETE = 0.9;                // how strong all that is with the camera right in (0 = the wall stays flat grey)
  const CONCRETE_COARSE_PX = 430;      // the size of one repeat of the big things
  const CONCRETE_FINE_PX = 330;        // ... and of the fine ones
  const AFTERIMAGE_MS = [40, 85, 135, 190];  // the bomb's afterimages: where it was in the picture this long ago
  const AFTERIMAGE_REACH = 0.3;        // ... none further from it than this (against its length)
  const BOMB_SHIVER = 0.02;            // how far the bomb about to go shakes, at most, against its own length
  const BACK_FIRE_PAD = 0.14;          // how far past the window's sides the fire behind the bombs carries on (against its width)
  const BELT_SHADE = 0.5;              // how much darker its far edge gets with the camera in (0 = no shading)
  const DEPTH_BOMB_TURN = 0.35;        // bombs off to the side of the camera are seen from that side: how much of that angle they turn by
  const DEPTH_BOMB_TAPER = 0.4;        // ... and how much of the narrowing towards its far end a bomb so turned is given (1 = all a flat card turned that far would show, which a bomb is not)
  const DEPTH_SHADOW = 0.75;           // how dark the shadow each bomb casts on the belt is
  // The smoke under the top hangs in several overlapping sheets, one behind
  // another from the back wall to right in front of the lens, and none of
  // them is flat: each is buckled by a large, slow-rolling unevenness of its
  // own, which brings parts of it forward and pushes parts of it back, so
  // that the sheets reach into one another and the smoke fills the room. Far
  // smoke is finer and busier, slower and paler; near smoke is big soft
  // billows. at: how far behind the bombs the sheet hangs; cover: how much
  // smoke is in it (1 = as much as a single sheet holding all of
  // SMOKE_PUFFS); grain: the size of its puffs; pace: how fast it drifts;
  // pale: how much of it is pale rather than dark.
  const SMOKE_SHEETS = [
    { at: 350, cover: 0.48, grain: 0.5, pace: 0.45, pale: 0.82 },
    { at: 280, cover: 0.4, grain: 0.68, pace: 0.65, pale: 0.72 },
    { at: 50, cover: 0.29, grain: 1, pace: 1, pale: 0.6 },
    { at: -110, cover: 0.17, grain: 1.45, pace: 1.5, pale: 0.5 },
  ];
  const SMOKE_SOFT = 1;                // how much of the lens's softness the smoke takes on with depth (0 = none)
  const SMOKE_BUCKLE_PX = 100;         // how far forward and back a sheet's unevenness carries it
  const SMOKE_BUCKLE_SPAN = 0.75;      // how big its swells are (in window widths)
  const CAM_WANDER_PX = 9;             // how far the camera drifts off the bomb on its own, as a hand-held one would (in a window 640 px wide)
  const CAM_LAG_MS = 160;              // how far it gets ahead of or behind the bomb's movement, in time
  const IMPACT_FRAME_MS = 45;          // how long each of the five impact frames is held
  const IMPACT_KICK = 0.6;             // the window's jump on each impact frame, as a share of SHAKE_PX
  const IMPACT_FLASH = true;           // false: no black/white flash frames (also off when the system asks for reduced motion)
  const RELEASE_MS = 480;              // white flash, shockwave ring, and time catching up
  // What the blast leaves behind, once the game's own animation has played.
  const AFTER_SMOKE_MS = [3000, 5000];  // how long each puff of its smoke hangs about
  const AFTER_SMOKE_PUFFS = 44;         // puffs in the column and the cap
  const AFTER_SMOKE_LOW = 0.45;         // the share of that time the puffs lowest in the column get: it clears from the bottom up
  const AFTER_SMOKE_ALPHA = 0.95;       // how solid the smoke is at its thickest
  const AFTER_SHRAPNEL = [10, 15];      // pieces of the bomb thrown out
  const AFTER_SPARK_JETS = [4, 7];      // sparks leave in a few jets rather than evenly all round
  const AFTER_EMBERS = 30;              // slow glowing specks carried up with the smoke
  const AFTER_TOP_SMOKE = 1.1;          // how much thicker the smoke at the top gets after the biggest blast (1.1 = just over double), most of all above it
  const AFTER_TOP_SMOKE_MS = 6500;      // and how long that takes to thin out again
  const AFTER_CARRY = 0.2;              // the share of the bomb's speed the foot of the smoke keeps (less the higher up, none at the top)
  const AFTER_CARRY_MAX = 0.22;         // but never more than this, px per ms (for a window of the usual size)
  const AFTER_CARRY_MS = 700;           // and it is spent over about this long
  const BOOM_CARRY = 0.22;              // the explosion itself keeps only this share of what the smoke's foot does: a nudge, not a drag
  // The staged blast's fireball does not just fade: it is eaten away. Holes
  // open in it and spread, ragged, until nothing is left; and in each hole,
  // as it opens, is a puff of smoke, still glowing, that cools to soot and
  // goes up with the rest. Some of that smoke, once it is up under the top,
  // stays: it joins the smoke hanging there, at one depth or another.
  const BOOM_HOLES = 15;                // how many places the fireball tears open in
  const BOOM_TEAR_FROM = 0.3;           // how far through its animation the first of them opens (0..1)
  const BOOM_GONE_BY = 0.84;            // ... and by when nothing is left of it (so the animation's own last puff is never seen)
  // And what was hanging there is blown aside by what comes up: for a few
  // seconds the smoke above the blast is pushed out to either side and up,
  // rolling, and the new smoke fills the gap.
  const SMOKE_GUST_PX = 170;            // how fast it is pushed aside at the strongest, px per second
  const SMOKE_GUST_MS = 1800;           // how long the push takes to die away
  const AFTER_JOIN_PUFFS = 18;          // at most this many puffs of a blast's smoke join the smoke under the top
  const AFTER_JOIN_S = [4, 7.5];         // how long those hang about there, seconds
  const BOOM_STRETCH = 1.7;             // the explosion animation's tail is drawn out to this many times its length, slowing as it goes
  // What the blast leaves on the wall behind the belt (the nearest thing to
  // it): a burn, made afresh for each blast. Soot thickest where the bomb
  // was, streaks thrown out from there, spatter, licks of soot going up, a
  // brown stain of heat around it all. It glows a moment, then fades.
  const CHAR_MS = 9000;                 // it is gone after this long
  const CHAR_ALPHA = 1;                 // how dark it is when fresh
  const CHAR_SIZE = 0.95;               // how wide it is, against the height of the explosion that made it
  const CHAR_SQUASH = 0.52;             // how tall it is against its width (it spreads along the wall more than up it)
  const CHAR_HEIGHT = 0.5;              // how far down the wall its middle is (so that it shows over the bombs)
  const CHAR_CENTRE = 0.56;             // how far down its picture its middle is (soot goes up, so there is more of it above)
  const CHAR_MAX = 3;                   // no more than this many at once
  const AFTER_GLOW_MS = 1200;           // the blast's light on everything dies away over this
  const RELEASE_FAST = 1.6;            // for a moment after the blast things run this fast
  const SCRAMBLE_MS = 3;               // the countdown of the bomb about to go changes this often, by the scene's own (slowed) clock: some twenty times a second through the slow motion, about once a second in its last breath
  const SLOW_LOOK_MS = 17;             // the numbers and puzzles normally change every frame; slowed, this stretches by exactly the slowdown
  const BIG_BOOM_HEIGHT = [0.95, 1.5]; // of the window's height: a random size, up to well past the top
  const BIG_BOOM_BEHIND = 0.5;         // share of explosions that go off behind the belt and the bombs, like the back row of fire
  const BIG_BOOM_BELOW = 0.1;          // this much of the picture sits below the bottom edge
  const SHAKE_MS = 850;
  const SHAKE_PX = 32;                 // furthest the window moves
  const SHAKE_MAX_ZOOM = 1.1;          // maximised window: the contents shake instead, zoomed this much so no edge shows
  // MAX+ and MAX-: a red-orange wash over the play area, underneath the explosions.
  // (At MAX- the whole window is inverted, so it comes out as the inverse colour.)
  const TINT_COLOR = '255, 56, 16';
  const TINT_ALPHA = 0.3;
  const TINT_FADE_MS = 1200; // the wash takes a little while to come and go
  const BAR_ON_TOP = true;   // the top bar stands over every effect, so that nothing can ever hide it (false: smoke and fire drift faintly across it)
  const BAR_CLEAR = 0.72;    // how much of whatever drifts or burns in front of the top bar is taken away there, so it can always be read (0..1)
  // Every MAX mode: fire along the bottom of the play area. It is the later part
  // of the game's own explosion animation (once the blast is over, it shows the
  // ground burning), played in short overlapping stretches that fade in and out.
  const FIRE_FROM_FRAME = 56;          // where the burning part starts
  const FIRE_FRAME_STEP = 2;           // keep every 2nd frame
  const FIRE_FRAME_PX = 360;           // stored width of a fire frame
  const FIRE_FRAME_MS = 40;            // the animation's own time per frame
  const FIRE_GROUND = 0.79;            // this far down a frame lines up with the bottom edge; the fire's base (just below) stays out of view
  const FIRE_ACTIVE = 14;              // fires on screen at once, for a play area of the reference size
  const FIRE_LIFE_MS = [1400, 2600];
  const FIRE_WIDTH_PX = [420, 900];    // width of a fire's frame at the reference play area (FIRE_REF_AREA)
  const FIRE_BIGGER_AT_PLUS_MINUS = 1.9;   // MAX+ and MAX-: the fire is this many times the size
  // The fire keeps the same share of the play area whatever the window size: it
  // grows or shrinks with the square root of the area, from this area (CSS px).
  const FIRE_REF_AREA = 520 * 433;
  // Every MAX mode: faint smoke drifting across the top of the window, over the top bar too.
  const SMOKE_ALPHA = 0.65;            // per layer, at most; the layers overlap
  const SMOKE_DENSER_AT_PLUS_MINUS = 1.7;  // MAX+ and MAX-: the smoke is this many times as dense
  const SMOKE_PUFFS = 54;              // soft puffs in the smoke at the top, for a window of the usual width
  const SMOKE_DEPTH = 0.55;            // how far down the window the smoke layer reaches
  // The order things start in when a MAX mode comes on: fire at once, then the
  // sparks, then the smoke gathering at the top.
  const SPARKS_AFTER_MS = 350;
  const SMOKE_AFTER_MS = 800;
  const SMOKE_BUILD_MS = 7000;         // it collects at the top first and slowly thickens and spreads downwards
  // Every MAX mode: little sparks that fly up from the bottom of the play area.
  const SPARKS_PER_SEC = 180;  // for a play area 640 px wide; scales with the width
  const SPARKS_MAX = 1400;
  const SPARK_DEPTH_PX = [-215, 60];   // each spark is somewhere between this far in front of the bombs and this far behind them
  const SPARK_USUAL_PX = 2.3;          // a spark this size rises at the usual speed; smaller ones faster, bigger ones slower
  const SPARKS_TINY = 520;             // how many of the smallest sparks there are with the camera in (for a play area 640 px wide)
  const SPARK_TINY_PX = [0.3, 1.1];    // their sizes
  const SPARK_FAR_PX = 2.1;            // an ordinary spark smaller than this is not made out either, from where the game is played
  // Share of the full wash at each speed: plain MAX gets only a slight one.
  const TINT_AT = (speed) => (speed === SPEED_PLUS || speed === SPEED_MINUS ? 1 : speed >= STATIONARY_FROM ? 0.2 : 0);
  // The game's own explosion animation, which sits in the same folder as the bomb
  // picture. If the game is ever seen loading its explosion from somewhere else,
  // that address is used instead.
  const BOOM_FILE = 'Fire Burn Sticker by Perfoam.gif';
  const BOOM_FRAME_PX = 480;   // widest a stored frame may be (only the part that gets played is kept)
  const BOOM_PLAY_MS = [650, 1100];   // how long one explosion plays, fading out at the end
  const PAYOUT_PAD_PX = 4;     // side padding of the payout (up-arrow) button
  const PAYOUT_ICON_PX = 10;   // width of its arrow
  const WIN = 50, LOSS = 75;   // dollars per defused / exploded bomb (the game's own values)
  // Active colours, as OKLCH lightness / chroma. Hue comes from the animation.
  const BTN_BG = { l: 0.82, c: 0.14 };    // gradient under FARM BUGMONEYS: bright, dark text
  const BTN_TEXT = { l: 0.28, c: 0.12 };
  const BAL_BG = { l: 0.4, c: 0.1 };      // same gradient under the balance, reversed: dark, light text
  const BAL_TEXT = { l: 0.96, c: 0.055 };  // near-white with a slight tint (also the payout arrow)

  // ---- Debug logging ------------------------------------------------------
  const DEBUG = true;          // set to false to silence the console
  const log = (...a) => DEBUG && console.log('%c[BSF]', 'color:#7fd4ff;font-weight:bold', ...a);
  const warn = (...a) => DEBUG && console.warn('[BSF]', ...a);
  log('userscript loaded, v2.176.0', location.href);

  // ---- Solver -------------------------------------------------------------
  // Returns { answer, submit } (the answer it entered and the control it clicked to
  // submit it), or null if it could not answer. With `wrong`, it works out the
  // right answer and then deliberately submits a different one.
  function solvePad(pad, wrong = false) {
    const topic = (pad.querySelector('.bd-topic')?.textContent || '').trim();
    const lcd = pad.querySelector('.bd-lcd');
    const entry = pad.querySelector('.bd-entry');
    if (!lcd || !entry) return null;
    const stim = lcd.textContent.trim();

    const typeAnswer = (value) => {
      const field = entry.querySelector('.bd-field');
      const enter = entry.querySelector('.bd-key.is-wide');
      if (!field || !enter) return null;
      // Numbers are passed in as numbers, hex answers as strings.
      field.value = !wrong ? String(value) : typeof value === 'number' ? String(value + 1) : 'X';
      enter.click();
      return { answer: String(value), submit: enter };
    };

    if (topic === 'Translate from binary to decimal') return typeAnswer(parseInt(stim, 2));
    if (topic === 'Translate from hex to decimal') return typeAnswer(parseInt(stim, 16));
    if (topic === 'Translate from decimal to hex') return typeAnswer(Number(stim).toString(16).toUpperCase());

    if (topic === 'Translate from decimal to binary') {
      const bits = [...entry.querySelectorAll('.bd-key.is-bit')];
      const enter = entry.querySelector('.bd-key.is-wide');
      if (!bits.length || !enter) return null;
      const target = Number(stim).toString(2).padStart(bits.length, '0').slice(-bits.length);
      bits.forEach((btn, i) => {
        if (btn.textContent.trim() !== target[i]) btn.click();
      });
      if (wrong) bits[0].click();
      enter.click();
      return { answer: target, submit: enter };
    }

    if (topic.startsWith('Solve for x in 2 ^')) return typeAnswer(Math.round(Math.log2(Number(stim))));
    if (topic.startsWith('Solve 2 ^')) return typeAnswer(Math.pow(2, Number(stim.split('^')[1])));

    if (topic === 'What does this evaluate to?') {
      const apply = (op, a, b) =>
        op === 'AND' ? a & b : op === 'OR' ? a | b : op === 'XOR' ? a ^ b : a ^ b ^ 1; // XAND = XNOR
      let result;
      const stack = lcd.querySelector('.bd-stack');
      if (stack) {
        const op = stack.querySelector('.bd-stack-op').textContent.trim();
        const rows = [...stack.querySelectorAll('.bd-stack-row')].map((r) => Number(r.textContent.trim()));
        result = apply(op, rows[0], rows[1]);
      } else {
        // Expressions always nest to the left, e.g. (((0 AND 1) OR 0) XAND 0),
        // so dropping the brackets and folding left to right gives the same value.
        const tokens = stim.replace(/[()]/g, ' ').trim().split(/\s+/);
        result = Number(tokens[0]);
        for (let i = 1; i + 1 < tokens.length; i += 2) {
          result = apply(tokens[i], result, Number(tokens[i + 1]));
        }
      }
      const choice = [...entry.querySelectorAll('.bd-key.is-choice')].find(
        (b) => (b.textContent.trim() === String(result)) !== wrong
      );
      if (!choice) return null;
      choice.click();
      return { answer: String(result), submit: choice };
    }

    return null;
  }

  // ---- Per-window state ----------------------------------------------------
  // BugOS can have several BombSquad windows open at once. Each one gets its own
  // state here, keyed by its root element: whether it is farming, its speed, its
  // earnings and rates, and the solver's progress on its current bomb. A newly
  // opened window always starts with farming off, at 1x.
  const states = new Map();
  let nextId = 1;
  function getState(game) {
    let st = states.get(game);
    if (st) return st;
    st = {
      game,
      id: nextId++,
      ui: null,            // our buttons and boxes, once built
      farming: false,
      speed: SPEEDS[0],
      mix: 0,              // 0 = inactive look, 1 = active look
      hueGap: HUE_GAP,     // current hue spread between the gradient's two corners
      needsPaint: true,
      farmStart: 0,        // when farming was switched on
      earned: 0,           // dollars won/lost since then
      samples: [],         // recent {t, earned} readings, for the rolling rate
      clears: 0,
      extraPayouts: 0,
      scaledTimers: 0,
      discard: false,      // discard mode: this window's balance is never sent to the wallet
      balHover: 0,         // balance box hover while shift is held, 0..1
      balHovered: false,
      payoutFn: null,      // the game's own "bank and pay into the wallet" routine for this window
      hover: 0,            // payout button hover, 0..1
      hovered: false,
      speedHover: 0,       // 0..1, eased: the speed button's hover tint
      speedHovered: false,
      balanceBase: 0,      // balance box width when farming
      amountWidth: 0,      // widest amount, in the balance font
      minusWidth: 0,       // one minus sign, in the balance font
      payoutWidth: 0,
      lastSummary: 0,
      // solver progress on the current bomb
      lastPad: null,
      seenAt: 0,
      lastTry: 0,
      tries: 0,
      cleared: false,
      accepted: false,     // the game has taken our answer for the current puzzle
      // change tracking
      lastBalance: null,
      lastShutter: null,
      lastBoom: false,
      sizingKey: '',
      styleKey: '',
      styleEl: null,
      entryHold: null,     // after a MAX mode: the game's next bomb, held at the door until the belt is clear
      beltHold: false,     // after a MAX mode: the MAX belt stays until the game's belt stops
      coast: false,        // just left a MAX mode: the game still runs unseen at full speed (see instantFor)
      coastCar: undefined, // the game's newest bomb when the MAX belt cleared
      pending: new Set(),  // this window's game timers that are still waiting to fire
      pace: 1,             // the speed those timers and running animations were started at
      parade: null,        // the MAX belt of bombs: { slot, belt, cars, v, dir, beltX, ... }
      shake: null,
      slow: 1,             // how fast this window's effects run (the farming itself is never slowed)
      hueLag: 0,           // how far this window's gradient has fallen behind the shared one, degrees
      lookAt: 0,
      lookTick: true,      // whether the numbers and puzzles may change on this frame
      balanceReal: null,   // the latest balance text the game wrote
      balanceDirty: false, // ... and whether it is still to be shown
      impactFilter: '',    // colour treatment of the current impact frame
      fxZoom: 1,
      shakeZoom: 1,
      lookWas: '',
      camCar: null,
      camU: 0,
      camOff: 0,
      lens: null,
      depth: null,
      heatFor: 0,          // ms the MAX look has been on (0 when off)
      heat: 0,             // 0..1, eased: fire, sparks and smoke of the MAX modes
      smoke: null,
      tint: 0,             // 0..1, eased: strength of the MAX+/MAX- colour wash
      invert: 0,           // 0..1, eased: how far the window's colours are inverted
      fx: null,            // effects layer: canvas, explosions, fires and sparks
      mirror: null,
      mirroredPad: null,
    };
    game.dataset.bsfId = String(st.id);
    states.set(game, st);
    log(`#${st.id}`, 'new BombSquad window');
    return st;
  }
  function dropState(st) {
    states.delete(st.game);
    if (st.styleEl) st.styleEl.remove();
    st.game.style.filter = '';
    log(`#${st.id}`, 'window closed');
  }
  const scope = (st) => `.bos-bombsquad[data-bsf-id="${st.id}"] `;

  // ---- Money ----------------------------------------------------------------
  const BALANCE = '.bos-bombsquad-balance:not(.bsf-rate)';
  // Same formatting as the game's own money display: whole dollars below 1,000,
  // then three significant figures with a suffix ($1.23K, $23.4K, $1.40M).
  const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function formatMoney(value) {
    const v = Math.floor(Math.abs(value));
    if (!isFinite(v) || v === 0) return '$0';
    const sign = value < 0 ? '-' : '';
    let tier = Math.min(Math.floor(Math.log10(v) / 3), SUFFIXES.length - 1);
    if (tier === 0) return sign + '$' + v;
    // Round to three significant figures first. (The game picks the number of
    // decimals before rounding, so 9.9995M comes out as "$10.00M" and 999.6K as
    // "$1000K"; this gives "$10.0M" and "$1.00M".)
    let scaled = Number((v / Math.pow(10, tier * 3)).toPrecision(3));
    if (scaled >= 1000 && tier < SUFFIXES.length - 1) {
      scaled /= 1000;
      tier += 1;
    }
    return sign + '$' + scaled.toFixed(scaled < 10 ? 2 : scaled < 100 ? 1 : 0) + SUFFIXES[tier];
  }
  // Rates are measured over the last RATE_WINDOW_MS (or since farming started,
  // if that is more recent), so they follow the current speed. A sample of the
  // running total is kept once a second; the oldest one still in the window is
  // the baseline.
  function sampleEarnings(st, now) {
    const samples = st.samples;
    if (!samples.length || now - samples[samples.length - 1].t >= 1000) samples.push({ t: now, earned: st.earned });
    while (samples.length > 1 && samples[1].t <= now - RATE_WINDOW_MS) samples.shift();
  }
  function perMinute(st) {
    const base = st.samples[0];
    if (!base) return 0;
    const mins = (Date.now() - base.t) / 60000;
    return mins > 0 ? (st.earned - base.earned) / mins : 0;
  }
  // The game's own balance text has the rounding slip described above, which
  // briefly shows a fourth figure and widens the box. Any such text is rewritten
  // in the corrected form as soon as the game writes it, before it is drawn.
  const SUFFIX_VALUE = new Map(SUFFIXES.map((sfx, i) => [sfx.toUpperCase(), Math.pow(10, i * 3)]));
  function tidyText(text) {
    const m = /^(-?)\$(\d+(?:\.\d+)?)([A-Za-z]+)$/.exec(text);
    if (!m || !SUFFIX_VALUE.has(m[3].toUpperCase())) return text;
    return formatMoney((m[1] ? -1 : 1) * Number(m[2]) * SUFFIX_VALUE.get(m[3].toUpperCase()));
  }
  function tidyBalance(balance) {
    const text = textContentGet.call(balance);
    const fixed = tidyText(text);
    if (fixed !== text) textContentSet.call(balance, fixed);
  }
  // The game writes the balance far more often than the screen is drawn. While a
  // window is farming, each write is only noted, and the latest one is put on
  // screen once per frame (or less often while the window is in slow motion, so
  // that the number visibly slows down too). Reading the balance always gives
  // the latest value.
  function shadowBalance(st, balance) {
    Object.defineProperty(balance, 'textContent', {
      configurable: true,
      get() { return st.balanceDirty ? st.balanceReal : textContentGet.call(this); },
      set(value) {
        st.balanceReal = String(value);
        if (st.farming && rafId) st.balanceDirty = true;
        else {
          st.balanceDirty = false;
          textContentSet.call(this, tidyText(st.balanceReal));
        }
      },
    });
  }
  function showBalance(st) {
    if (!st.balanceDirty) return;
    st.balanceDirty = false;
    textContentSet.call(st.ui.balance, tidyText(st.balanceReal));
  }
  const balanceObserver = new MutationObserver((records) => {
    const seen = new Set();
    for (const record of records) {
      const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (el && !seen.has(el)) {
        seen.add(el);
        tidyBalance(el);
      }
    }
  });

  function watchBalance(balance) {
    balanceObserver.observe(balance, { childList: true, characterData: true, subtree: true });
    tidyBalance(balance);
  }

  const rateText = (st) => formatMoney(perMinute(st)) + '/min, ' + formatMoney(perMinute(st) * 60) + '/hour';

  // ---- Sizing, taken from the site's own styles ------------------------------
  // Nothing here is hardcoded: fonts, padding and borders are read from the live
  // balance box and top-bar buttons, and the widest possible text is measured in
  // the real font. It re-runs whenever those styles or the loaded fonts change.
  let fontsEpoch = 0;
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', () => { fontsEpoch += 1; });
  }

  // Width in px of the widest of `texts`, measured in `host`'s font.
  function measureWidest(host, texts) {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;pointer-events:none';
    host.appendChild(probe);
    let max = 0;
    let widest = '';
    for (const text of texts) {
      probe.textContent = text;
      const w = probe.getBoundingClientRect().width;
      if (w > max) {
        max = w;
        widest = text;
      }
    }
    probe.remove();
    return { width: Math.ceil(max * 100) / 100, text: widest };
  }
  // Widest "three significant figures plus K or M" amount in `host`'s font.
  function measureMaxAmount(host) {
    // Digits are not assumed to be equal width: find the widest one first.
    const digit = measureWidest(host, '0123456789'.split('').map((d) => d.repeat(8))).text[0];
    const shapes = [];
    for (const suffix of ['K', 'M']) {
      for (const shape of ['$d.dd', '$dd.d', '$ddd']) shapes.push(shape.replace(/d/g, digit) + suffix);
    }
    return measureWidest(host, shapes).width;
  }

  function syncSizing(st) {
    const { balance, btn, speedBtn, rates, payout } = st.ui;
    const balanceStyle = getComputedStyle(balance);
    const buttonStyle = getComputedStyle(btn);
    const key = [balanceStyle.font, balanceStyle.fontVariantNumeric, balanceStyle.letterSpacing,
      balanceStyle.paddingLeft, balanceStyle.paddingRight, balanceStyle.borderLeftWidth,
      balanceStyle.borderRightWidth, balanceStyle.boxSizing, buttonStyle.font, buttonStyle.letterSpacing,
      buttonStyle.paddingLeft, buttonStyle.paddingRight, buttonStyle.borderLeftWidth,
      buttonStyle.borderRightWidth, buttonStyle.boxSizing, fontsEpoch].join('|');
    if (st.sizingKey === key) return;
    st.sizingKey = key;

    const px = (v) => parseFloat(v) || 0;
    const frame = (cs, pad) => (cs.boxSizing === 'border-box'
      ? 2 * pad + px(cs.borderLeftWidth) + px(cs.borderRightWidth)
      : 0);

    // Balance: exactly the widest amount plus the site's own padding on each side.
    // (min-width, so an unusually long value such as a large negative still fits.)
    const amountWidth = measureMaxAmount(balance);
    const sidePadding = Math.max(px(balanceStyle.paddingLeft), px(balanceStyle.paddingRight));
    balance.style.paddingLeft = sidePadding + 'px';
    balance.style.paddingRight = sidePadding + 'px';
    st.balanceBase = amountWidth + frame(balanceStyle, sidePadding);
    st.amountWidth = amountWidth;
    // Negative amounts get exactly one minus sign of extra room, only while negative.
    st.minusWidth = measureWidest(balance, ['-']).width;
    // Payout button: the arrow with thin padding, plus the same divider the
    // balance box has. While not farming, the balance box is widened by exactly
    // this much instead (see paint), so FARM BUGMONEYS never moves.
    st.payoutWidth = 2 * PAYOUT_PAD_PX + PAYOUT_ICON_PX + px(balanceStyle.borderRightWidth);
    payout.style.width = st.payoutWidth + 'px';
    // Apply the new widths now: the frame loop is not running while idle.
    paint(st);

    // Rate boxes: a fixed-width slot for the amount, then the unit in the same
    // font as the site's top-bar buttons. The box shrink-wraps the two.
    for (const box of rates) {
      for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'letterSpacing']) {
        box._label.style[prop] = buttonStyle[prop];
      }
    }

    // Speed button: exactly its widest label plus the site's button padding on each side.
    // (Sized for the normal speeds. MAX+ is a little wider and simply uses some of
    // the padding room, so the button never changes size.)
    const speedLabelWidth = measureWidest(btn, SPEEDS.map(speedLabel)).width;
    const buttonPadding = Math.max(px(buttonStyle.paddingLeft), px(buttonStyle.paddingRight));
    speedBtn.style.minWidth = '0';
    speedBtn.style.paddingLeft = '0';
    speedBtn.style.paddingRight = '0';
    speedBtn.style.whiteSpace = 'nowrap';
    speedBtn.style.width = speedLabelWidth + frame(buttonStyle, buttonPadding) + 'px';

    log(`#${st.id}`, 'sizing updated', {
      amountFont: balanceStyle.font,
      unitFont: buttonStyle.font,
      widestAmountPx: amountWidth,
      balanceSidePaddingPx: sidePadding,
      widestSpeedLabelPx: speedLabelWidth,
      buttonSidePaddingPx: buttonPadding,
    });
  }

  // ---- Game timers ------------------------------------------------------------
  // The game paces everything (belt rides, shutters, the pause after a solve)
  // with setTimeout calls that all go through one small helper inside its code.
  // Those are what the speed button shortens (or, at MAX, skips).
  //
  // Every window uses the same helper, so a timer is tied to its window by
  // context: it belongs to whichever window's code is running when it is created.
  // That is known when the timer is created from one of our own clicks, from a
  // click inside a window, or from another timer that already has an owner.
  let gameTimerSource = null;  // source text of the helper's callback, once recognised
  let candidateSource = null;
  let currentOwner = null;     // the window whose game code is running right now
  let droppingFor = null;      // MAX+: the window whose follow-up timers are being discarded
  let answering = null;        // the window the solver is clicking an answer into
  let answerAccepted = false;  // set if the game reacted to that click

  let beltRideMs = 0;          // the game's normal belt ride time, once seen
  let lastGameCall = null;     // the game timer callback that most recently ran
  // The balance text is rewritten on every payout or loss in a burst; watching
  // each rewrite would only slow the burst, so the watcher is paused around it.
  function pauseBalanceWatch() {
    balanceObserver.disconnect();
  }
  function resumeBalanceWatch() {
    for (const st of states.values()) {
      if (st.ui && st.ui.balance.isConnected) watchBalance(st.ui.balance);
    }
  }

  // During a burst the game rewrites the balance text (and, at MAX+, the puzzle
  // display) hundreds of thousands of times a second. Every rewrite makes the
  // browser create and throw away page elements, and clearing those out later is
  // what causes pauses that grow the longer the burst has run. So for the length
  // of a burst those writes are caught and only the last one is kept, then
  // written for real once at the end. Returns the function that ends it.
  const textContentGet = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').get;
  const textContentSet = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').set;
  function quietWrites(st, lcd) {
    // (The balance needs nothing here: its writes are already only noted, see shadowBalance.)
    if (lcd) {
      // The display already says what each of these writes would make it say.
      Object.defineProperty(lcd, 'textContent', { configurable: true, get() { return textContentGet.call(this); }, set() {} });
      Object.defineProperty(lcd, 'className', { configurable: true, get() { return this.getAttribute('class') || ''; }, set() {} });
      Object.defineProperty(lcd, 'replaceChildren', { configurable: true, value() {} });
    }
    return () => {
      if (lcd) {
        delete lcd.textContent;
        delete lcd.className;
        delete lcd.replaceChildren;
      }
    };
  }

  const inlineMs = (el, name) => (el ? parseFloat(el.style.getPropertyValue(name)) : NaN);
  const fnSource = Function.prototype.toString;

  function ownerNow() {
    if (currentOwner) return currentOwner;
    const target = window.event && window.event.target;
    const game = target && typeof target.closest === 'function' && target.closest('.bos-bombsquad');
    return (game && states.get(game)) || null;
  }
  function runAs(st, fn) {
    const previous = currentOwner;
    currentOwner = st;
    try {
      return fn();
    } finally {
      currentOwner = previous;
    }
  }

  // MAX: the game's waits are not shortened but skipped. Its timer callbacks go
  // into a queue that is run back to back, in the order the real delays would
  // have produced, as fast as the browser can execute them. The queue runs in
  // short slices so the page can still draw and take clicks in between. Windows
  // at MAX share this one queue, and so share the processor between them.
  const instantQueue = [];
  let instantClock = 0;   // virtual time, only used to keep the callbacks in order
  let instantSeq = 0;
  let instantScheduled = false;
  const instantChannel = new MessageChannel();
  instantChannel.port1.onmessage = () => {
    instantScheduled = false;
    const sliceStart = performance.now();
    while (instantQueue.length) {
      let next = 0;
      for (let i = 1; i < instantQueue.length; i++) {
        const a = instantQueue[i], b = instantQueue[next];
        if (a.due < b.due || (a.due === b.due && a.seq < b.seq)) next = i;
      }
      const item = instantQueue.splice(next, 1)[0];
      instantClock = item.due;
      try {
        item.fn.apply(window, item.args);
      } catch (err) {
        warn('game timer callback threw', err);
      }
      if (performance.now() - sliceStart >= INSTANT_SLICE_MS) break;
    }
    if (instantQueue.length) kickInstantQueue();
  };
  function kickInstantQueue() {
    if (instantScheduled) return;
    instantScheduled = true;
    instantChannel.port2.postMessage(0);
  }
  function runInstantly(fn, delay, args) {
    instantSeq += 1;
    instantQueue.push({ due: instantClock + delay, seq: instantSeq, fn, args });
    kickInstantQueue();
    return -instantSeq; // never a real timer id, so clearTimeout on it is harmless
  }

  const nativeSetTimeout = window.setTimeout;
  const nativeClearTimeout = window.clearTimeout;
  // Whether a window's game waits are skipped outright. That is so in the MAX
  // modes, and also for a moment after leaving one ("coasting"): the game keeps
  // racing along unseen until the MAX belt has emptied and the game starts
  // bringing in a new bomb. From that bomb on it runs at the chosen speed, so the
  // first thing seen is a bomb riding in, not the tail end of an unseen one.
  const instantFor = (st) => st.farming && (st.speed >= INSTANT_FROM || st.coast);
  // Whether a bomb the game is about to bring in from the right would enter
  // behind every bomb still on the MAX belt (touching the last one at the closest).
  function paradeClearFor(st, car) {
    const par = st.parade;
    if (!par || !par.cars.length) return true;
    if (par.v > 0) return false;                    // still turning round after MAX-
    // Still slowing down to the chosen speed: the game's bomb would not match the belt.
    if (Math.abs(par.v - par.target) > Math.abs(par.target) * 0.03) return false;
    const startX = parseFloat(car.style.getPropertyValue('--bd-car-travel')) || par.edge;
    for (const c of par.cars) {
      if (c.x > startX - par.spacing) return false;
      // It must also be off the belt by the time the game's bomb has ridden in and
      // the belt stops, or it would be left sliding along a belt that is not moving.
      if (c.x > startX - par.edge) return false;
    }
    return true;
  }
  // Hands the belt back to the game: the MAX belt and anything left on it go, and
  // the game's own belt (which has just stopped) is shown again.
  function releaseBelt(st) {
    st.beltHold = false;
    const par = st.parade;
    if (!par) return;
    for (const car of par.cars) car.el.remove();
    par.cars.length = 0;
    if (par.showing) {
      par.showing = false;
      par.slot.style.display = '';
      par.belt.style.display = '';
      par.realBelt.style.visibility = '';
      st.styleKey = null;
    }
  }
  // Lets the bomb that was held at the door ride in: the game's waits for it are
  // started now, at the chosen speed (or at once, if a MAX mode is back on).
  let nextStopsBelt = false;
  function releaseEntry(st) {
    const held = st.entryHold;
    if (!held) return;
    st.entryHold = null;
    if (st.farming && st.speed < STATIONARY_FROM) {
      endCoast(st);
      st.beltHold = true;
      nextStopsBelt = true;     // the first held wait is the game's belt-stop step
    }
    runAs(st, () => {
      for (const t of held.timers) window.setTimeout(t.fn, t.delay, ...t.args);
      for (const callback of held.rafs) window.requestAnimationFrame(callback);
    });
    nextStopsBelt = false;
  }
  function endCoast(st) {
    if (!st.coast) return;
    st.coast = false;
    st.coastCar = undefined;
    applyPace(st);
    st.styleKey = null;
    syncSpeedStyle(st);
  }
  function firePending(owner, rec) {
    owner.pending.delete(rec);
    return rec.fn(...rec.args);
  }
  // A change of speed takes effect at once: game timers that are already waiting
  // are re-timed for the new speed, and belt, bomb and shutter movements that are
  // already under way are sped up or slowed down to match.
  function applyPace(st) {
    const pace = !st.farming ? 1 : st.coast ? INSTANT_FROM : st.speed;
    const old = st.pace;
    if (pace === old) return;
    st.pace = pace;
    const now = performance.now();
    for (const rec of [...st.pending]) {
      nativeClearTimeout.call(window, rec.id);
      const gameMs = Math.max(0, rec.due - now) * Math.min(old, INSTANT_FROM); // what is left, in the game's own time
      if (pace >= INSTANT_FROM) {
        st.pending.delete(rec);
        runInstantly(rec.fn, gameMs, rec.args);
      } else {
        rec.due = now + gameMs / pace;
        rec.id = nativeSetTimeout.call(window, firePending, gameMs / pace, st, rec);
      }
    }
    if (pace < INSTANT_FROM && old < INSTANT_FROM) {
      for (const el of st.game.querySelectorAll('.bos-bombsquad-bay, .bos-bombsquad-shutters')) {
        for (const anim of el.getAnimations({ subtree: true })) {
          try { anim.playbackRate = (anim.playbackRate * pace) / old; } catch (err) { /* leave it be */ }
        }
      }
    }
  }
  const nativeSetInterval = window.setInterval;
  window.setTimeout = function (fn, delay, ...args) {
    // MAX+ burst in progress (see below): the game's payout step is being re-run,
    // and the follow-up it tries to schedule each time is discarded.
    if (droppingFor !== null) return 0;
    if (typeof fn === 'function' && delay >= 50) {
      try {
        const source = fnSource.call(fn);
        if (!gameTimerSource) {
          // Recognise the helper without hardcoding its delay: the game writes the
          // belt duration onto the bay (--belt-ms) just before scheduling a timeout
          // of exactly that length. Two sightings of the same callback confirm it.
          let isBelt = false;
          for (const bay of document.querySelectorAll('.bos-bombsquad-bay')) {
            if (inlineMs(bay, '--belt-ms') === delay) isBelt = true;
          }
          if (isBelt) {
            if (candidateSource === source) {
              gameTimerSource = source;
              beltRideMs = delay;
              log('recognised the game timer helper (belt ride is', delay, 'ms)');
            } else {
              candidateSource = source;
            }
          }
        }
        const owner = source === gameTimerSource ? ownerNow() : null;
        if (owner) {
          // The game only schedules one of these from inside an answer click when
          // it has accepted that answer.
          const isAnswerTimer = answering === owner;
          if (isAnswerTimer) answerAccepted = true;
          // MAX-: this timer is the game's explosion-and-next-bomb sequence for the
          // wrong answer just given. It is discarded: the loss has already been
          // charged, and the same bomb is about to be failed again (see failBurst).
          if (isAnswerTimer && owner.farming && owner.speed === SPEED_MINUS) return 0;
          // When the timer fires, its window's code runs: anything it schedules
          // belongs to the same window. Every game step ends in one of these
          // timers, so that window's board is also checked the instant it fires.
          const original = fn;
          let stopsBelt = nextStopsBelt;   // whether this timer is the one that stops the game's belt
          nextStopsBelt = false;
          fn = function (...cbArgs) {
            return runAs(owner, () => {
              try {
                // MAX+: this is the game's "answer accepted" step, which pays out
                // and then moves on to the next bomb. The game does not check
                // whether it has already paid for this bomb, so the step is re-run
                // back to back for PLUS_BURST_MS with its follow-up discarded,
                // and then run once more normally so the belt moves on.
                lastGameCall = { fn: original, self: this, args: cbArgs };
                if (isAnswerTimer && owner.farming && owner.speed === SPEED_PLUS) {
                  const burstStart = performance.now();
                  let paid = 0;
                  droppingFor = owner;
                  // The balance text is rewritten on every payout; watching each
                  // rewrite would only slow the burst, so the watcher is paused.
                  pauseBalanceWatch();
                  let unquiet = null;
                  try {
                    // One real run first, so the display reads CLEAR; the rest of
                    // the burst then has nothing new to show there.
                    original.apply(this, cbArgs);
                    paid += 1;
                    unquiet = quietWrites(owner, owner.game.querySelector('.bos-bombsquad-sheet-body:not(.bsf-mirror) .bd-lcd.is-clear'));
                    do {
                      for (let i = 0; i < 256; i++) original.apply(this, cbArgs);
                      paid += 256;
                    } while (performance.now() - burstStart < PLUS_BURST_MS);
                  } finally {
                    if (unquiet) unquiet();
                    droppingFor = null;
                    resumeBalanceWatch();
                  }
                  owner.earned += paid * WIN;
                  owner.extraPayouts += paid;
                }
                return original.apply(this, cbArgs);
              } finally {
                // The game's belt has just stopped under its first bomb after a MAX
                // mode: this is the moment to hand the belt back to the game.
                if (stopsBelt) releaseBelt(owner);
                if (owner.farming) {
                  try { solveStep(owner, true); } catch (err) { warn(`#${owner.id}`, 'solver threw after game timer', err); }
                }
              }
            });
          };
          if (owner.entryHold) {
            // The game's next bomb is being held at the door (see below): keep its
            // waits for later instead of starting them.
            owner.entryHold.timers.push({ fn: original, delay, args });
            return 0;
          }
          if (owner.coast) {
            // Just left a MAX mode. The game finishes the bomb it was on, unseen
            // and at once, and then starts bringing in a new one; this timer is the
            // first of that bomb's ride in. If the bomb would come in behind the
            // last of the MAX belt's bombs, it starts now at the chosen speed.
            // Otherwise it is held at the door, with the game doing nothing more,
            // until the belt is clear (see releaseEntry).
            const newest = owner.game.querySelector(`${REAL_SLOT} .bos-bombsquad-car:last-child`);
            if (newest && newest !== owner.coastCar) {
              const fresh = owner.coastCar !== undefined;
              owner.coastCar = newest;
              if (fresh && paradeClearFor(owner, newest)) {
                endCoast(owner);
                // This very timer is the game's "belt has arrived, stop it" step.
                // Until it fires, the MAX belt stays on screen and keeps moving.
                owner.beltHold = true;
                stopsBelt = true;
              } else if (fresh) {
                owner.entryHold = { car: newest, timers: [{ fn: original, delay, args }], rafs: [] };
                return 0;
              }
            } else if (owner.coastCar === undefined) {
              owner.coastCar = newest;
            }
          }
          if (instantFor(owner)) {
            owner.scaledTimers += 1;
            return runInstantly(fn, delay, args);
          }
          if (owner.farming && owner.speed > 1) {
            delay = delay / owner.speed;
            owner.scaledTimers += 1;
          }
          // Remembered until it fires, so a change of speed can re-time it.
          const rec = { fn, args, due: performance.now() + delay, id: 0 };
          owner.pending.add(rec);
          rec.id = nativeSetTimeout.call(window, firePending, delay, owner, rec);
          return rec.id;
        }
      } catch (err) { /* never break the page's timers */ }
    }
    return nativeSetTimeout.call(window, fn, delay, ...args);
  };
  // The bomb's countdown is a setInterval started from a game timer. It is not
  // sped up, but if it runs out the explosion it triggers must stay tied to the
  // same window.
  window.setInterval = function (fn, delay, ...args) {
    if (typeof fn === 'function') {
      const owner = currentOwner;
      if (owner) {
        const original = fn;
        fn = function (...cbArgs) {
          return runAs(owner, () => original.apply(this, cbArgs));
        };
      }
    }
    return nativeSetInterval.call(window, fn, delay, ...args);
  };

  // ---- Paying out -------------------------------------------------------------
  // The game only pays a window's balance into the wallet when that window closes
  // or the page unloads: each window registers its own "bank and pay" routine as
  // a page-unload listener when it opens. That registration is noted here, per
  // window, so the payout button can call the same routine on demand. Nothing
  // else about the listener is changed.
  const payoutFns = new WeakMap();      // game element -> its "bank and pay" routine
  const payRoutines = new WeakMap();    // that routine -> { game, wrapper }
  let payoutSource = null;

  // Discard mode (shift-click the balance). The game's "pay" step takes the
  // banked amount, sets it to zero, and only then goes to the wallet, reading it
  // from the browser's storage first. While a discarding window is running that
  // step, storage reads fail and storage writes do nothing: the step stops right
  // after zeroing the amount, so the balance is gone and nothing reaches the
  // wallet, the bills or the bank statement. Nothing else is touched, and at
  // every other moment storage works exactly as normal.
  let voidWallet = 0;
  const VOIDED = { toString() { return '[BSF] balance discarded'; } };
  for (const name of ['getItem', 'setItem', 'removeItem', 'clear']) {
    const native = Storage.prototype[name];
    Storage.prototype[name] = function (...args) {
      if (voidWallet > 0) {
        if (name === 'getItem') throw VOIDED;
        return undefined;
      }
      return native.apply(this, args);
    };
  }
  // Runs one of a window's "bank and pay" calls: as it is, or with the wallet
  // out of reach if that window is discarding.
  function runPay(game, call) {
    const st = states.get(game);
    if (!st || !st.discard) return call();
    voidWallet += 1;
    try {
      return call();
    } catch (err) {
      if (err !== VOIDED) throw err;
      return undefined;
    } finally {
      voidWallet -= 1;
      log(`#${st.id}`, 'balance discarded (discard mode): nothing was sent to the wallet');
    }
  }
  function payWrapper(game, listener) {
    let info = payRoutines.get(listener);
    if (!info) {
      info = { game, wrapper(...args) { return runPay(game, () => listener.apply(this, args)); } };
      payRoutines.set(listener, info);
    }
    return info.wrapper;
  }
  // The routine runs in three places: when the page unloads (the listeners the
  // window registers, noted and wrapped here), when the window is closed (see
  // the next block), and from the payout button.
  const nativeAddEventListener = window.addEventListener;
  const nativeRemoveEventListener = window.removeEventListener;
  window.addEventListener = function (type, listener, ...rest) {
    try {
      if (type === 'pagehide' && typeof listener === 'function') {
        // A window registers this while it is being built: after its element is
        // on the page, before this script has given it a state.
        const fresh = [...document.querySelectorAll('.bos-bombsquad')]
          .filter((g) => !payoutFns.has(g) && !g.dataset.bsfId);
        const source = fnSource.call(listener);
        if (fresh.length && (!payoutSource || source === payoutSource)) {
          payoutSource = source;
          const game = fresh[fresh.length - 1];
          payoutFns.set(game, listener);
          listener = payWrapper(game, listener);
        }
      } else if (type === 'beforeunload' && payRoutines.has(listener)) {
        listener = payRoutines.get(listener).wrapper;
      }
    } catch (err) { /* never break the page's listeners */ }
    return nativeAddEventListener.call(this || window, type, listener, ...rest);
  };
  window.removeEventListener = function (type, listener, ...rest) {
    if ((type === 'pagehide' || type === 'beforeunload') && payRoutines.has(listener)) {
      listener = payRoutines.get(listener).wrapper;
    }
    return nativeRemoveEventListener.call(this || window, type, listener, ...rest);
  };
  // Closing a window: BugOS calls the "destroy" routine the game leaves on the
  // window's app object. Catching that one assignment gives the same control
  // over a close, and the app object itself, which is what sets the window's
  // title (title bar and taskbar).
  const appContexts = new WeakMap();    // game element -> the window's app object
  try {
    Object.defineProperty(Object.prototype, '_bombSquadDestroy', {
      configurable: true,
      enumerable: false,
      get() { return undefined; },
      set(fn) {
        let value = fn;
        try {
          const game = this && this.container && typeof this.container.querySelector === 'function' &&
            this.container.querySelector('.bos-bombsquad');
          if (game && typeof fn === 'function') {
            appContexts.set(game, this);
            value = function (...args) { return runPay(game, () => fn.apply(this, args)); };
          }
        } catch (err) { /* leave the routine as the game made it */ }
        Object.defineProperty(this, '_bombSquadDestroy', { value, writable: true, configurable: true, enumerable: true });
      },
    });
  } catch (err) {
    warn('could not watch for windows closing; discard mode will not cover closing a window', err);
  }
  function payOut(st) {
    const fn = st.payoutFn || payoutFns.get(st.game);
    if (!fn) {
      warn(`#${st.id}`, 'no payout routine captured for this window (it was opened before the script loaded); close and reopen the window');
      return;
    }
    log(`#${st.id}`, st.discard ? 'discarding' : 'paying out', st.ui.balance.textContent, '(plus anything banked earlier in this window)');
    runAs(st, () => runPay(st.game, () => fn.call(window, new Event('pagehide'))));
  }
  // Discard mode on or off for one window: its title gains a "*", and the payout
  // arrow becomes a bin.
  function setDiscard(st, on) {
    st.discard = on;
    const { payout } = st.ui;
    payout.querySelector('.bsf-icon-pay').style.display = on ? 'none' : '';
    payout.querySelector('.bsf-icon-bin').style.display = on ? '' : 'none';
    payout.title = on ? 'Discard this window\'s balance (nothing goes to your wallet)' : 'Pay this window\'s balance into your wallet now';
    payout.setAttribute('aria-label', on ? 'Discard balance' : 'Pay out');
    const title = on ? 'BombSquad*' : 'BombSquad';
    const ctx = appContexts.get(st.game);
    if (ctx && typeof ctx.setTitle === 'function') {
      ctx.setTitle(title);
    } else {
      // Opened before the script loaded: only the title bar's text can be reached.
      const win = st.game.closest('.bos-window');
      const label = win && [...win.querySelectorAll('.bos-window-titlebar *, .title-bar *')]
        .find((el) => !el.children.length && /^BombSquad\*?$/.test(el.textContent.trim()));
      if (label) label.textContent = title;
      warn(`#${st.id}`, 'this window was opened before the script loaded: its taskbar entry keeps the old title, and closing it will still pay out. Reopen the window for full discard mode.');
    }
    log(`#${st.id}`, 'discard mode', on ? 'ON: this window\'s balance will never be sent to the wallet' : 'OFF');
    st.needsPaint = true;
    startAnimating();
  }
  // Shift makes the balance clickable (in every window, while it is held).
  let shiftHeld = false;
  function setShift(held) {
    if (held === shiftHeld) return;
    shiftHeld = held;
    log('shift', held ? 'held: the balance is clickable' : 'released');
    for (const st of states.values()) {
      if (!st.ui) continue;
      st.ui.balance.style.cursor = held ? 'pointer' : '';
      st.needsPaint = true;
    }
    startAnimating();
  }
  // All of this is watched on the window itself, ahead of the page: BugOS can
  // hold back clicks, hovers and key presses and replay copies of them later
  // (its "lag"), and the balance must not depend on those copies.
  function balanceAt(event) {
    for (const st of states.values()) {
      if (!st.ui || !st.ui.balance.isConnected) continue;
      const box = st.ui.balance.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom) continue;
      // ... and it has to be this window's balance that is on top there.
      const top = document.elementFromPoint(event.clientX, event.clientY);
      if (top && (top === st.ui.balance || st.ui.balance.contains(top))) return st;
    }
    return null;
  }
  function trackPointer(event) {
    if (event.__bugOsLagged) return;                 // a replayed copy
    setShift(event.shiftKey);
    const over = balanceAt(event);
    for (const st of states.values()) {
      const hovered = st === over;
      if (st.balHovered === hovered) continue;
      st.balHovered = hovered;
      startAnimating();
    }
  }
  for (const type of ['mousemove', 'pointermove', 'mousedown', 'pointerdown', 'mouseup', 'pointerup']) {
    nativeAddEventListener.call(window, type, (event) => {
      trackPointer(event);
      // No text selection (or window dragging) from a shift-press on the balance.
      if (type.endsWith('down') && event.shiftKey && !event.__bugOsLagged && balanceAt(event)) event.preventDefault();
    }, true);
  }
  nativeAddEventListener.call(window, 'click', (event) => {
    if (event.__bugOsLagged || !event.shiftKey || event.button !== 0) return;
    const st = balanceAt(event);
    if (!st) return;
    // Ours alone: nothing else on the page gets this click, now or replayed.
    event.preventDefault();
    event.stopImmediatePropagation();
    log(`#${st.id}`, 'shift-click on the balance');
    setDiscard(st, !st.discard);
  }, true);
  for (const type of ['keydown', 'keyup']) {
    nativeAddEventListener.call(window, type, (event) => {
      if (event.__bugOsLagged) return;
      if (event.key === 'Shift') setShift(type === 'keydown');
      else setShift(event.shiftKey);
    }, true);
  }
  nativeAddEventListener.call(window, 'blur', () => setShift(false), true);

  // The game asks for animation frames only to start its belt-slide animations.
  // At MAX nothing slides, and thousands of those requests a second would pile up
  // between screen frames, so a MAX window's requests are dropped.
  const nativeRaf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (callback) {
    const owner = currentOwner;
    if (owner && owner.entryHold) {
      owner.entryHold.rafs.push(callback);
      return 0;
    }
    if (owner && instantFor(owner)) return 0;
    return nativeRaf.call(window, callback);
  };

  // ---- Bomb picture --------------------------------------------------------
  // The game builds a fresh <img> for every bomb. At farming speeds that is many
  // image loads a second, and if the browser is not serving them from its cache
  // (DevTools' "Disable cache", for one) they queue up and the bomb shows late or
  // never. So the picture is downloaded once and every bomb is pointed at that
  // in-memory copy.
  const REAL_SLOT = '.bos-bombsquad-slot:not(.bsf-ghost-slot)';
  const art = { src: null, raw: null, blobUrl: null };
  // The game's explosion animation, unpacked once into small frames.
  const boom = { state: 'idle', seenUrl: null, frames: [], ends: [], total: 0, w: 0, h: 0 };
  async function loadBoom() {
    if (boom.state !== 'idle') return;
    if (!boom.seenUrl && !art.src) return;      // not known yet where the pictures live
    boom.state = 'loading';
    try {
      if (typeof ImageDecoder !== 'function') throw new Error('this browser cannot unpack animations');
      const url = boom.seenUrl || new URL(encodeURIComponent(BOOM_FILE), art.src).href;
      const response = await fetch(url);
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !type.startsWith('image/')) throw new Error(`HTTP ${response.status} (${type}) for ${url}`);
      const decoder = new ImageDecoder({ data: await response.arrayBuffer(), type: type.split(';')[0] });
      await decoder.tracks.ready;
      await decoder.completed;
      const count = decoder.tracks.selectedTrack.frameCount;
      const frames = [];
      const ends = [];
      let total = 0;
      // Only the opening stretch of the animation is ever played.
      for (let i = 0; i < count && total < BOOM_PLAY_MS[1] + 100; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        const scale = Math.min(1, BOOM_FRAME_PX / image.displayWidth);
        boom.w = Math.max(1, Math.round(image.displayWidth * scale));
        boom.h = Math.max(1, Math.round(image.displayHeight * scale));
        frames.push(await createImageBitmap(image, { resizeWidth: boom.w, resizeHeight: boom.h, resizeQuality: 'medium' }));
        total += (image.duration || 40000) / 1000;
        ends.push(total);
        image.close();
      }
      if (!frames.length) throw new Error('no frames');
      Object.assign(boom, { frames, ends, total, state: 'ready' });
      log('explosion animation ready:', frames.length, 'of', count, 'frames,', Math.round(total), 'ms');
      // The burning part, for the fire along the bottom.
      try {
        const fire = [];
        let w = 1;
        let h = 1;
        for (let i = FIRE_FROM_FRAME; i < count; i += FIRE_FRAME_STEP) {
          const { image } = await decoder.decode({ frameIndex: i });
          const scale = Math.min(1, FIRE_FRAME_PX / image.displayWidth);
          w = Math.max(1, Math.round(image.displayWidth * scale));
          h = Math.max(1, Math.round(image.displayHeight * scale));
          fire.push(await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }));
          image.close();
        }
        if (fire.length < 8) throw new Error('the animation is shorter than expected');
        const stepMs = FIRE_FRAME_MS * FIRE_FRAME_STEP;
        boom.fire = { frames: fire, w, h, stepMs, total: fire.length * stepMs };
        log('fire animation ready:', fire.length, 'frames');
      } catch (err) {
        warn('could not prepare the fire animation; there will be no fire', err);
      }
      decoder.close();
    } catch (err) {
      boom.state = 'failed';
      warn('could not load the game\'s explosion animation; there will be no explosions or fire', err);
    }
  }
  // Bombs made after the copy is ready never touch the network at all: when the
  // game assigns the picture's address to a new <img>, it gets the copy instead.
  try {
    const srcProp = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      enumerable: srcProp.enumerable,
      get: srcProp.get,
      set(value) {
        if (art.blobUrl && art.raw !== null && String(value) === art.raw) value = art.blobUrl;
        srcProp.set.call(this, value);
        // The game marks its explosion picture with "?boom=<time>".
        if (!boom.seenUrl && typeof value === 'string' && value.includes('?boom=')) {
          boom.seenUrl = this.src.split('?')[0];
        }
      },
    });
  } catch (err) {
    warn('could not hook image loading; bombs will be re-pointed after they appear instead', err);
  }
  function swapArt(img) {
    if (art.blobUrl && img.src === art.src) img.src = art.blobUrl;
  }
  function adoptArt(img) {
    if (!img) return;
    if (!art.src) {
      art.src = img.src;
      art.raw = img.getAttribute('src');
      fetch(art.src)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status))))
        .then((blob) => {
          art.blobUrl = URL.createObjectURL(blob);
          log('bomb picture cached in memory', Math.round(blob.size / 1024) + ' KB');
          document.querySelectorAll('.bos-bombsquad-art').forEach(swapArt);
        })
        .catch((err) => warn('could not cache the bomb picture', art.src, err));
    }
    swapArt(img);
  }
  const artObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === 1) adoptArt(node.querySelector('.bos-bombsquad-art'));
      }
    }
  });
  const ghostStyle = document.createElement('style');
  ghostStyle.textContent = '.bsf-ghost-slot,.bsf-mirror,.bsf-belt{display:none}';
  document.head.appendChild(ghostStyle);

  // ---- The MAX belt ----------------------------------------------------------
  // At MAX and above the game's own bombs are not drawn (see syncSpeedStyle).
  // In their place a row of identical bombs rides the belt, one right behind
  // the other, entering from off screen. They travel the game's usual way
  // (right to left) at MAX and MAX+, and the other way at MAX-. When a MAX mode
  // ends, no more bombs are added and the ones on the belt ride off before the
  // game's own bomb is shown again.
  function ensureParade(st) {
    if (st.parade && st.parade.slot.isConnected && st.parade.belt.isConnected) return st.parade;
    if (!art.src) return null;
    const bay = st.game.querySelector('.bos-bombsquad-bay');
    const realSlot = bay && bay.querySelector(REAL_SLOT);
    const realBelt = bay && bay.querySelector('.bos-bombsquad-belt-run:not(.bsf-belt)');
    if (!realSlot || !realBelt) return null;
    bay.querySelectorAll('.bsf-ghost-slot,.bsf-belt').forEach((el) => el.remove());
    const slot = document.createElement('div');
    slot.className = 'bos-bombsquad-slot bsf-ghost-slot'; // the site's own positioning
    bay.insertBefore(slot, realSlot);
    // A copy of the game's belt (same picture and styling) that this script moves.
    const belt = realBelt.cloneNode(false);
    belt.classList.add('bsf-belt');
    belt.style.transition = 'none';
    realBelt.after(belt);
    st.parade = { bay, slot, belt, realBelt, cars: [], v: 0, dir: -1, beltX: 0, measuredAt: -1e9, speed: 0.4, spacing: 250, edge: 500, tile: 160 };
    return st.parade;
  }
  function makeParadeCar(par, x) {
    const el = document.createElement('div');
    el.className = 'bos-bombsquad-car is-docked';
    el.style.transition = 'none';
    const img = document.createElement('img');
    img.className = 'bos-bombsquad-art';
    img.src = art.blobUrl || art.src;
    img.alt = '';
    img.width = 100;
    img.height = 250;
    img.draggable = false;
    el.appendChild(img);
    // Its shadow on the belt, seen only while the camera is in close (see applyDepth).
    const shade = document.createElement('div');
    shade.className = 'bsf-shadow';
    shade.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;border-radius:50%;opacity:var(--bsf-depth,0);' +
      `background:radial-gradient(ellipse at center, rgba(0,0,0,${DEPTH_SHADOW}) 0%, rgba(0,0,0,${(DEPTH_SHADOW * 0.4).toFixed(2)}) 45%, rgba(0,0,0,0) 72%)`;
    if (par.shade) Object.assign(shade.style, par.shade);
    else shade.style.display = 'none';
    el.appendChild(shade);
    par.slot.appendChild(el);
    const car = { x, el, img, shade };
    par.cars.push(car);
    return car;
  }
  // A bomb's copy of the timer is brought up to date in place (only what has
  // changed is touched) instead of being rebuilt for every bomb on every frame.
  // Should the game's timer ever be built differently from the copy, the copy
  // is simply replaced, as before.
  function timerLook(timer) {
    const parts = timer.getElementsByTagName('*');
    const look = { parts, classes: new Array(parts.length), styles: new Array(parts.length), text: timer.textContent };
    for (let i = 0; i < parts.length; i++) {
      look.classes[i] = parts[i].className;
      look.styles[i] = parts[i].getAttribute('style');
    }
    return look;
  }
  function syncTimer(timer, car, look) {
    const have = car.timer && car.timer.getElementsByTagName('*');
    if (!have || have.length !== look.parts.length || car.timer.textContent !== look.text) {
      const copy = timer.cloneNode(true);
      if (car.timer) car.timer.replaceWith(copy);
      else car.el.appendChild(copy);
      car.timer = copy;
      return;
    }
    if (car.timer.className !== timer.className) car.timer.className = timer.className;
    for (let i = 0; i < have.length; i++) {
      const el = have[i];
      if (el.className !== look.classes[i]) el.className = look.classes[i];
      if (el.getAttribute('style') !== look.styles[i]) {
        if (look.styles[i] === null) el.removeAttribute('style');
        else el.setAttribute('style', look.styles[i]);
      }
    }
  }
  // One bomb of the row, put where it stands on the belt.
  function placeCar(st, car) {
    // (By how close the camera has come in its ordinary push-in: the bombs are not turned further by the lens being opened in the last breath.)
    const lean = st.camTurn > 1e-5 && st.camCar !== null && st.camCar !== undefined ? st.camTurn : 0;
    // (Seen from close, the bombs either side of the one in front of the
    // lens angle away from it; that one faces it squarely.)
    const side = lean && !skipping.has('turn') ? Math.max(-32, Math.min(32, DEPTH_BOMB_TURN * Math.atan((car.x - st.camCar - (st.camOff || 0)) * lean) * 57.2958)) : 0;
    // (The swelling and shaking of the one about to go is done here, after
    // it has been put in its place on the belt: swelling it first would
    // swell its distance along the belt with it, and carry it sideways.)
    const ride = car.ride;
    car.el.style.transform = `translate(${(car.x + (ride ? ride.x : 0)).toFixed(2)}px${ride ? `, ${ride.y.toFixed(2)}px` : ''})` +
      (Math.abs(side) > 0.02 ? ` perspective(${(1 / (lean * DEPTH_BOMB_TAPER)).toFixed(0)}px) rotateY(${side.toFixed(2)}deg)` : '') +
      (ride && ride.scale !== 1 ? ` scale(${ride.scale.toFixed(3)})` : '');
  }
  function updateParade(st, now, dt) {
    const want = st.farming && st.speed >= STATIONARY_FROM;
    let par = st.parade;
    // Safety net: never coast for long if the game does not send a new bomb.
    if (st.shutterClose && (st.entryHold || !st.coast)) {
      // The shutters come back into view playing their closing movement, rather
      // than simply being shut: shown open for an instant, then closed as the
      // game has them.
      st.shutterClose = false;
      if (st.farming && st.speed < HIDE_SHUTTERS_FROM) playShutterClose(st);
    }
    if (st.entryHold) {
      const overdue = performance.now() - st.coastSince > PARADE_HANDOVER_MS;
      if (want || overdue || paradeClearFor(st, st.entryHold.car)) releaseEntry(st);
    } else if (st.coast && performance.now() - st.coastSince > PARADE_HANDOVER_MS) {
      endCoast(st);
    }
    if (st.beltHold && (want || !st.farming)) st.beltHold = false;
    if (!want && !(par && par.cars.length) && !st.beltHold) {
      if (par && par.showing) {
        par.showing = false;
        par.slot.style.display = '';
        par.belt.style.display = '';
        par.realBelt.style.visibility = '';
        st.styleKey = null;
      }
      return false;
    }
    par = ensureParade(st);
    if (!par) return want;

    // Sizes and speed come from the game as it is laid out right now.
    if (now - par.measuredAt > 1000) {
      par.measuredAt = now;
      const probe = par.cars[0];
      // The picture is turned on its side, so its layout height is its length.
      par.spacing = (probe && probe.img.offsetHeight) || par.spacing;
      par.edge = par.bay.clientWidth / 2 + par.spacing / 2 + 2;   // centre of a bomb that is just out of view
      // How far the game moves a bomb (and its belt) in one ride. The game writes
      // it on each of its bombs; matching it keeps this belt, its bombs and the
      // game's own bombs all moving at one speed.
      const realCar = st.game.querySelector(`${REAL_SLOT} .bos-bombsquad-car`);
      const seen = realCar ? parseFloat(realCar.style.getPropertyValue('--bd-car-travel')) : NaN;
      if (seen > 0) par.travel = seen;
      const travel = par.travel || par.bay.clientWidth / 2 + 160;
      // The normal ride time, not whatever the bay says at this instant: the game
      // rewrites that for each kind of move, which would make the belt change
      // speed from one measurement to the next.
      const beltMs = beltRideMs || 1333;
      par.speed = travel / beltMs;                                  // px per ms, the game's own belt speed
      // The belt picture repeats at this interval; moving by it exactly loops seamlessly.
      par.tile = parseFloat(getComputedStyle(par.belt).backgroundSize) || par.tile;
    }

    if (want) par.dir = st.speed === SPEED_MINUS ? 1 : -1;
    if (par.wasWant && !want) {
      // A MAX mode has just ended. The bombs in view ride off to the left, the
      // game's normal way (turning round first after MAX-); the ones still
      // waiting out of view are simply dropped.
      par.dir = -1;
      for (let i = par.cars.length - 1; i >= 0; i--) {
        if (Math.abs(par.cars[i].x) >= par.edge - 2) {
          par.cars[i].el.remove();
          par.cars.splice(i, 1);
        }
      }
    }
    par.wasWant = want;
    // Riding off after a MAX mode, the bombs keep pace with the speed now chosen.
    const target = want && par.spacing
      ? (par.dir * PARADE_BOMBS_PER_SEC * par.spacing) / 1000
      : par.dir * par.speed * (st.farming ? st.speed : 1);
    if (!par.cars.length && want) {
      par.v = par.dir * par.speed;                   // a fresh start: at normal belt speed, easing up from there
      par.target = undefined;
      if (want && st.adopt && now - st.adopt.at < 1000) {
        for (const x of st.adopt.xs) makeParadeCar(par, x);
      }
      st.adopt = null;
    }
    // Any change of speed or direction is eased over PARADE_TURN_MS.
    if (target !== par.target) {
      par.target = target;
      par.accel = Math.abs(target - par.v) / PARADE_TURN_MS;
    }
    const turn = (par.accel || 0) * dt;
    par.v += Math.max(-turn, Math.min(turn, target - par.v));

    const step = par.v * dt;
    par.step = step;
    par.beltX += step;
    const limit = par.edge + par.spacing + 1;
    let min = Infinity;
    let max = -Infinity;
    for (let i = par.cars.length - 1; i >= 0; i--) {
      const car = par.cars[i];
      car.x += step;
      if (car.x < -limit || car.x > limit) {
        car.el.remove();
        par.cars.splice(i, 1);
        continue;
      }
      if (car.x < min) min = car.x;
      if (car.x > max) max = car.x;
    }
    if (want) {
      // New bombs join out of view at the upstream end, touching the one ahead.
      // (After a change of direction that may leave one gap; they never pop in.)
      if (par.dir < 0) {
        while (max < par.edge) {
          max = par.cars.length ? Math.max(max + par.spacing, par.edge) : par.edge;
          makeParadeCar(par, max);
        }
      } else {
        while (min > -par.edge) {
          min = par.cars.length ? Math.min(min - par.spacing, -par.edge) : -par.edge;
          makeParadeCar(par, min);
        }
      }
    }

    // The latest bomb timer, copied onto every bomb while a MAX mode is running.
    // (A bomb that has only just come onto the belt has none yet: it gets one
    // straight away, from the game's or failing that from a neighbour, and
    // does not wait its turn. It may be the one picked to blow next.)
    const bare = want && par.cars.some((car) => !car.timer);
    const dressed = bare && par.cars.find((car) => car.timer && !car.hold);
    const timer = want && (st.lookTick || bare)
      ? st.game.querySelector(`${REAL_SLOT} .bos-bombsquad-timer-pad`) || (dressed ? dressed.timer : null) : null;
    let look = null;
    if (st.camCar !== null && st.camCar !== undefined) st.camCar += par.step || 0;
    for (const car of par.cars) {
      placeCar(st, car);
      if (timer && (car.timer ? st.lookTick && !car.hold && timer !== car.timer : true)) syncTimer(timer, car, look || (look = timerLook(timer)));
    }
    const beltShift = (((par.beltX % par.tile) + par.tile) % par.tile) - par.tile;
    par.belt.style.transform = `${st.beltTilt ? st.beltTilt + ' ' : ''}translate(${beltShift.toFixed(2)}px)`;
    if (!par.showing) {
      par.showing = true;
      par.slot.style.display = 'block';
      par.belt.style.display = 'block';
      par.realBelt.style.visibility = 'hidden';   // hidden, but its own movement keeps running
      st.styleKey = null;
    }
    return true;
  }

  // Stand-in for the puzzle panel at MAX, next to the game's real one.
  function ensureMirror(st) {
    if (st.mirror && st.mirror.isConnected) return st.mirror;
    const body = st.game.querySelector('.bos-bombsquad-sheet-body:not(.bsf-mirror)');
    if (!body) return null;
    const mirror = document.createElement('div');
    mirror.className = 'bos-bombsquad-sheet-body module-area bsf-mirror'; // the site's own styling
    const content = document.createElement('div');
    content.className = 'module-content';
    mirror.appendChild(content);
    body.after(mirror);
    st.mirror = mirror;
    st.mirroredPad = null;
    return mirror;
  }
  // Copies the game's current puzzle and bomb timer into the stand-ins. Runs once
  // per screen frame, which is all the eye can see anyway.
  function updateMirror(st) {
    const game = st.game;
    const mirror = ensureMirror(st);
    const pad = game.querySelector('.bos-bombsquad-sheet-body:not(.bsf-mirror) .bd-pad');
    if (mirror && pad && pad !== st.mirroredPad) {
      st.mirroredPad = pad;
      mirror.firstChild.replaceChildren(pad.cloneNode(true));
    }
  }

  // ---- Per-window speed styling ---------------------------------------------
  // The visible belt and shutter animations take their durations from values the
  // game sets inline; a small stylesheet per window overrides them. Every rule is
  // scoped to that one window, so windows at different speeds do not interfere.
  function syncSpeedStyle(st) {
    const game = st.game;
    const active = st.farming && st.speed > 1;
    const belt = inlineMs(game.querySelector('.bos-bombsquad-bay'), '--belt-ms');
    const shutter = inlineMs(game.querySelector('.bos-bombsquad-shutters'), '--shutter-ms');
    // At high speeds the shutters only flicker over the puzzle, so they are hidden
    // and the normal dark backdrop stays in view. (The game still opens and closes
    // them; they are just not drawn.)
    // (Also kept hidden until their closing movement is about to be played.)
    const hideShutters = st.farming && (st.speed >= HIDE_SHUTTERS_FROM || (st.coast && !st.entryHold) || !!st.shutterClose);
    const stationary = st.farming && (st.speed >= STATIONARY_FROM || st.coast);
    // The game's own bombs stay hidden while any of the MAX belt's bombs remain.
    const parading = !!(st.parade && st.parade.showing);
    const key = active || parading || stationary ? [st.speed, belt, shutter, hideShutters, stationary, parading].join('|') : '';
    if (key === st.styleKey) return;
    st.styleKey = key;
    const p = scope(st);
    let css = '';
    if (active && belt > 0) {
      css += `${p}.bos-bombsquad-bay{--belt-ms:${belt / st.speed}ms !important}` +
        `${p}.bos-bombsquad-belt-run{transition-duration:${belt / st.speed}ms !important}`;
    }
    if (active && shutter > 0) css += `${p}.bos-bombsquad-shutters{--shutter-ms:${shutter / st.speed}ms !important}`;
    if (hideShutters) css += `${p}.bos-bombsquad-shutters:not(.bsf-shutter-ghost){display:none !important}`;
    if (stationary) {
      // At MAX hundreds of bombs and puzzles are built every second, far more than
      // the screen can show. The game's own bombs and puzzle panel are taken out
      // of the layout entirely (the game still builds and reads them, but the
      // browser no longer has to lay them out or draw them), and stand-ins are
      // shown instead: a permanent bomb picture, plus a copy of the latest timer
      // and puzzle refreshed once per screen frame (see updateMirror).
      css += `${p}.bos-bombsquad-sheet-body:not(.bsf-mirror){display:none !important}` +
        `${p}.bsf-mirror{display:block !important}`;
    }
    if (stationary) css += `${p}${REAL_SLOT}{display:none !important}`;
    if (!st.styleEl) {
      st.styleEl = document.createElement('style');
      document.head.appendChild(st.styleEl);
    }
    st.styleEl.textContent = css;
  }

  // ---- Painting -----------------------------------------------------------------
  let hue = 0;            // shared, so every active window's gradient is in step
  let lastFrame = 0;
  let rafId = 0;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // The balance box and the button share one gradient: it runs from the balance's
  // top-left corner to the button's bottom-right corner, and each element shows
  // its own slice of it.
  function paint(st) {
    const { balance, payout, btn, speedBtn, rates, stop } = st.ui;
    const mix = st.mix;
    const m = ease(mix);
    const hueNow = (hue - st.hueLag + 360) % 360;
    // The payout button only exists while farming. When it is absent the balance
    // box is wider by exactly its width, so the button to their right stays put
    // and the balance text (left-aligned at the same padding) does not move.
    payout.style.display = mix > 0 ? '' : 'none';
    const negative = balance.textContent.trim().startsWith('-');
    balance.style.minWidth = st.balanceBase + (negative ? st.minusWidth : 0) + (mix > 0 ? 0 : st.payoutWidth) + 'px';
    payout.firstChild.style.opacity = String(m);
    const parts = [
      { el: balance, bg: BAL_BG, text: BAL_TEXT, tint: ease(st.balHover) },
      { el: payout, bg: BAL_BG, text: BAL_TEXT, tint: ease(st.hover) },
      { el: btn, bg: BTN_BG, text: BTN_TEXT },
    ];
    if (mix <= 0) {
      for (const { el } of parts) {
        for (const prop of ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
          'backgroundOrigin', 'color']) el.style[prop] = '';
      }
      // Not farming: the balance still lightens under a shift-hover.
      if (st.balHover > 0) {
        const wash = `rgb(255 255 255 / ${(0.35 * ease(st.balHover)).toFixed(3)})`;
        balance.style.backgroundImage = `linear-gradient(${wash}, ${wash})`;
      }
    } else {
      // Wide spreads need intermediate stops, or the two ends would blend straight
      // across instead of going round the colour wheel.
      const steps = Math.max(1, Math.ceil(st.hueGap / 30));
      const stops = (bg) => Array.from({ length: steps + 1 }, (_, k) =>
        `oklch(${bg.l} ${bg.c} ${((hueNow + (st.hueGap * k) / steps) % 360).toFixed(2)} / ${m})`).join(', ');
      // Complement of the colour at the exact centre of the gradient.
      const hText = (hueNow + st.hueGap / 2 + 180) % 360;
      const widths = parts.map(({ el }) => el.offsetWidth);
      const width = widths.reduce((a, b) => a + b, 0);
      const height = Math.max(...parts.map(({ el }) => el.offsetHeight));
      let offset = 0;
      parts.forEach(({ el, bg, text, tint }, i) => {
        // The gradient fades in over the element's normal background. Each
        // element shows its own slice of the one shared gradient.
        const gradient = `linear-gradient(to bottom right, ${stops(bg)})`;
        if (tint > 0) {
          // Hover: a white wash over this element's slice.
          const wash = `rgb(255 255 255 / ${(0.35 * tint).toFixed(3)})`;
          el.style.backgroundImage = `linear-gradient(${wash}, ${wash}), ${gradient}`;
          el.style.backgroundSize = `100% 100%, ${width}px ${height}px`;
          el.style.backgroundPosition = `0 0, ${-offset}px 0`;
        } else {
          el.style.backgroundImage = gradient;
          el.style.backgroundSize = `${width}px ${height}px`;
          el.style.backgroundPosition = `${-offset}px 0`;
        }
        el.style.backgroundOrigin = 'border-box';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.color = `color-mix(in oklab, oklch(${text.l} ${text.c} ${hText}) ${m * 100}%, #fff)`;
        offset += widths[i];
      });
    }

    if (st.farming && st.lookTick && (st.speed >= STATIONARY_FROM || st.coast)) updateMirror(st);

    // Speed button and rate boxes: only present while farming, same fade.
    for (const el of [speedBtn, ...rates]) {
      el.style.display = mix > 0 ? '' : 'none';
      el.style.opacity = String(m);
    }
    // Hover: the same white wash as the payout arrow, over the button's own grey.
    const speedWash = `rgb(255 255 255 / ${(0.35 * ease(st.speedHover)).toFixed(3)})`;
    speedBtn.style.backgroundImage = st.speedHover > 0 ? `linear-gradient(${speedWash}, ${speedWash})` : '';
    for (const box of rates) {
      if (st.farming || !box._value.textContent) {
        const text = formatMoney(perMinute(st) * box._perMin);
        if (box._value.textContent !== text) box._value.textContent = text;
      }
      box._value.style.minWidth = st.amountWidth + (box._value.textContent.startsWith('-') ? st.minusWidth : 0) + 'px';
    }

    // The game's Arm/Stop button fades out as farming fades in, then leaves the layout.
    if (stop && stop.isConnected) {
      stop.style.display = mix >= 1 ? 'none' : '';
      stop.style.opacity = mix > 0 ? String(1 - m) : '';
      stop.style.pointerEvents = mix > 0 ? 'none' : '';
    }
  }

  // ---- MAX effects: explosions, fire, sparks, smoke, shake ------------------------
  // Drawn on a canvas laid over everything below the top bar (puzzle area and
  // belt area). The canvas is exactly that box, so nothing spills outside it,
  // and it ignores the mouse. No pictures or sounds are loaded for this.
  function ensureFx(st) {
    if (st.fx && st.fx.canvas.isConnected) return st.fx;
    const floor = st.game.querySelector('.bos-bombsquad-floor');
    if (!floor) return null;
    const canvas = document.createElement('canvas');
    canvas.className = 'bsf-fx';
    canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:30;pointer-events:none;display:none';
    floor.appendChild(canvas);
    st.fx = { canvas, ctx: canvas.getContext('2d'), list: [], sparks: [], sparkCarry: 0, frontFire: { fires: [], carry: 0 }, nearFire: { fires: [], carry: 0 }, backFire: { fires: [], carry: 0 }, back: null, w: 0, h: 0 };
    return st.fx;
  }
  // Smoke: a few big, soft, slowly drifting puffs in two shades across the top
  // of the window. It is only a picture laid over the top: clicks pass through.
  let smokeTextures = null;
  // A cloudy texture that repeats sideways: a few octaves of blocky noise, cut
  // off so that there are clear gaps between the clumps.
  function smokeTexture(dark) {
    if (!smokeTextures) {
      const W = 256;
      const H = 128;
      const octaves = [4, 8, 16, 32].map((px) => {
        const rows = H / (W / px);          // a whole number, so the texture repeats upwards too
        const grid = [];
        for (let i = 0; i < px * rows; i++) grid.push(Math.random());
        return { px, rows, grid };
      });
      const smooth = (t) => t * t * (3 - 2 * t);
      const noise = (x, y) => {
        let sum = 0;
        let weight = 0;
        let amp = 1;
        for (const o of octaves) {
          const cell = W / o.px;
          const gx = x / cell;
          const gy = y / cell;
          const x0 = Math.floor(gx);
          const y0 = Math.floor(gy);
          const fx = smooth(gx - x0);
          const fy = smooth(gy - y0);
          const at = (ix, iy) => o.grid[(iy % o.rows) * o.px + (ix % o.px)];
          const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
          const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
          sum += (top * (1 - fy) + bottom * fy) * amp;
          weight += amp;
          amp *= 0.5;
        }
        return sum / weight;
      };
      smokeTextures = [95].map((grey) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d');
        const data = g.createImageData(W, H);
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const n = noise(x, y);
            const a = Math.max(0, Math.min(1, (n - 0.42) / 0.2));
            const shade = grey + (n - 0.5) * 70;
            const i = (y * W + x) * 4;
            data.data[i] = data.data[i + 1] = data.data[i + 2] = shade;
            data.data[i + 3] = a * a * (3 - 2 * a) * 255;
          }
        }
        g.putImageData(data, 0, 0);
        return c;
      });
    }
    return smokeTextures[0];
  }
  function updateSmoke(st, dt, none) {
    let sm = st.smoke;
    if (none || (st.heat <= 0 && st.tint <= 0)) {
      if (sm && !sm.hidden) {
        sm.hidden = true;
        for (const layer of sm.layers) layer.canvas.style.display = 'none';
      }
      return;
    }
    // Coarsened, and with nothing going on (no camera move, no blast's smoke
    // coming up), it is drawn every other picture: it drifts slowly, and
    // moves just as far for it.
    if (sm && !sm.hidden && renderLevel >= 1 && !st.camNow && !(st.fx && st.fx.after && st.fx.after.length)) {
      sm.rest = !sm.rest;
      if (sm.rest) {
        sm.owed = (sm.owed || 0) + dt;
        return;
      }
    }
    if (sm && sm.owed) {
      dt += sm.owed;
      sm.owed = 0;
    }
    // All but standing still, deep in a bomb's last breath: most pictures it
    // is not moved on. It is still drawn every time, though: the camera is
    // moving, and where the smoke is in the picture, and what stands in front
    // of it, changes with that.
    if (sm && !sm.hidden && st.still && st.fx && st.fx.stillN % STILL_EVERY) {
      sm.owed = dt;
      dt = 0;
    }
    const floor = st.game.querySelector('.bos-bombsquad-floor');
    if (!floor) return;
    if (!sm || !sm.layers[0].canvas.isConnected) {
      // The furthest sheet underneath. Each has its own unevenness.
      // Sheets that lie on the same side of the top bar are drawn on one
      // canvas between them, the further first: each puff is put where its own
      // depth has it in any case, so the picture is the same, for half the
      // window-sized layers.
      const layers = [];
      for (const kind of SMOKE_SHEETS) {
        // (What hangs further back than the top bar is behind it, and behind the fire and the blasts.)
        const under = kind.at > DEPTH_TOPBAR_PX;
        const with_ = layers.length && layers[layers.length - 1].under === under ? layers[layers.length - 1] : null;
        let canvas = with_ && with_.canvas;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvas.className = 'bsf-smoke';
          canvas.style.cssText = `position:absolute;left:0;top:0;z-index:${under ? 21 : 31};pointer-events:none;display:none`;
          floor.appendChild(canvas);
        }
        if (with_) with_.more = true;                 // (not the last on its canvas)
        layers.push({ kind, under, canvas, ctx: with_ ? with_.ctx : canvas.getContext('2d'), joins: !!with_, more: false,
          bank: [], extra: [], lie: [0, 1, 2, 3, 4].map(() => Math.random() * 6.283) });
      }
      // (What is done to a canvas as a whole goes by the middle of the sheets on it.)
      for (const layer of layers) {
        const group = layers.filter((one) => one.canvas === layer.canvas);
        layer.midAt = group.reduce((sum, one) => sum + one.kind.at, 0) / group.length;
      }
      sm = st.smoke = { layers, hidden: true, w: 0, h: 0, time: Math.random() * 100 };
    }
    const w = floor.clientWidth;
    const h = Math.round(floor.clientHeight * SMOKE_DEPTH);
    if (w < 1 || h < 1) return;
    const res = resFor(w, h, RES_SMOKE_PX, 0.6);       // a rough, soft texture: no need for more detail than this
    if (sm.w !== w || sm.h !== h || sm.res !== res) {
      sm.w = w;
      sm.h = h;
      sm.res = res;
      for (const { canvas, joins } of sm.layers) {
        if (joins) continue;
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        canvas.width = Math.max(1, Math.round(w * res));
        canvas.height = Math.max(1, Math.round(h * res));
      }
    }
    if (sm.hidden) {
      sm.hidden = false;
      for (const layer of sm.layers) layer.canvas.style.display = '';
    }
    sm.time += dt / 1000;
    // It gathers a moment after the fire and sparks have started, and builds up.
    if (st.heatFor > 0) sm.built = Math.max(0, Math.min(1, (st.heatFor - SMOKE_AFTER_MS) / SMOKE_BUILD_MS));
    const built = sm.built || 0;
    // Denser in MAX+ and MAX-, easing over with the colour wash.
    const extra = 1 + (SMOKE_DENSER_AT_PLUS_MINUS - 1) * Math.max(0, Math.min(1, (st.tint - 0.2) / 0.8));
    const strength = ease(st.heat) * Math.min(1, 0.25 + built * 0.75) * Math.min(1, built * 12) * extra;
    const step = dt / 1000;
    // After a blast there is more of it: arriving over a second or so (the
    // time the column takes to get up here), then thinning out slowly.
    st.smokeSurge = (st.smokeSurge || 0) * Math.exp(-dt / AFTER_TOP_SMOKE_MS);
    sm.more = (sm.more || 0) + (st.smokeSurge - (sm.more || 0)) * (1 - Math.exp(-dt / 900));
    const above = (st.smokeAt === undefined ? 0.5 : st.smokeAt) * w;
    const sag = Math.min(0.3, 0.25 * (sm.more || 0));        // with more of it, it hangs lower
    let gust = 0;
    if (st.smokeGustAge !== undefined) {
      // (It takes the blast a moment to get up there.)
      st.smokeGustAge += dt;
      gust = (st.smokeGustPower || 1) * Math.min(1, st.smokeGustAge / 450) * Math.exp(-Math.max(0, st.smokeGustAge - 450) / SMOKE_GUST_MS);
      if (st.smokeGustAge > 450 + SMOKE_GUST_MS * 5) st.smokeGustAge = undefined;
    }
    const cam = st.camNow;
    // Smoke come up from a blast: each puff of it joins one sheet or another
    // (so some of it ends up far back, some right by the lens), fading in as
    // the blast's own puff fades out, and hangs about a while.
    const guests = st.fx && st.fx.guests;
    if (guests && guests.length) {
      const all = SMOKE_SHEETS.reduce((sum, kind) => sum + kind.cover, 0);
      for (const guest of guests) {
        let pick = Math.random() * all;
        const layer = sm.layers.find((one) => (pick -= one.kind.cover) <= 0) || sm.layers[0];
        const { kind } = layer;
        layer.extra.push({
          guest: true, d: 0, x: guest.x, y: guest.y, size: guest.size * (0.55 + 0.45 * kind.grain),
          vx: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 9) * kind.pace, rise: (3 + Math.random() * 6) * kind.pace,
          rot: Math.random() * 6.283, spin: (Math.random() - 0.5) * 0.12, sprite: Math.floor(Math.random() * 5),
          pale: Math.random() < kind.pale * 0.6, beat: Math.random() * 6.283, pace: 0.25 + Math.random() * 0.5,
          age: 0, life: AFTER_JOIN_S[0] + Math.random() * (AFTER_JOIN_S[1] - AFTER_JOIN_S[0]),
        });
      }
      guests.length = 0;
    }
    for (const layer of sm.layers) {
      const { ctx, kind, bank } = layer;
      // Out of focus, as the camera comes in, the further back it hangs. It
      // is not blurred: it is drawn that much smaller, in a corner of its
      // canvas, and the canvas shown that much bigger. Spread over more of
      // the screen per dot it is as soft as blurring would make it, and
      // there is less of it to draw, not more.
      if (!layer.joins) {
        const blur = cam && !skipping.has('blur') ? LENS_OPENING_PX * seen(cam, layer.midAt).soft : 0;
        const small = Math.min(1, 1 / Math.max(1e-3, sm.res * blur * SMOKE_SOFT));
        layer.small = small < 0.97 ? Math.max(0.12, small) : 1;
        const grown = layer.small < 1 ? `scale(${(1 / layer.small).toFixed(4)})` : '';
        if (layer.grown !== grown) {
          layer.grown = grown;
          layer.canvas.style.transformOrigin = '0 0';
          layer.canvas.style.transform = grown;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      } else layer.small = sm.layers[sm.layers.indexOf(layer) - 1].small;
      const res = sm.res * layer.small;
      ctx.setTransform(res, 0, 0, res, 0, 0);
      if (!layer.joins && layer.under) {
        // What hangs further back than the panel with the question on it is
        // behind that panel: none of it is drawn where the panel stands.
        sm.sheetAge = (sm.sheetAge || 0) + 1;
        if (!sm.sheet || sm.sheetAge > 45) {
          sm.sheetAge = 0;
          const sheet = floor.querySelector('.bos-bombsquad-sheet');
          sm.sheet = null;
          if (sheet && sheet.offsetWidth) {
            let x = sheet.offsetLeft;
            let y = sheet.offsetTop;
            for (let box = sheet.offsetParent; box && box !== floor && floor.contains(box); box = box.offsetParent) {
              x += box.offsetLeft + box.clientLeft;
              y += box.offsetTop + box.clientTop;
            }
            sm.sheet = { x, y, w: sheet.offsetWidth, h: sheet.offsetHeight };
          }
        }
        layer.holed = false;
        if (sm.sheet) {
          const view = cam ? seen(cam, DEPTH_FAR_PX) : { z: 1, tx: 0, ty: 0 };
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, w / layer.small, h / layer.small);
          ctx.rect(view.tx + view.z * sm.sheet.x + 1, view.ty + view.z * sm.sheet.y + 1, view.z * sm.sheet.w - 2, view.z * sm.sheet.h - 2);
          ctx.clip('evenodd');
          layer.holed = true;
        }
      }
      // A bank of soft puffs, pale and dark, more of them towards the top:
      // each drifts sideways at its own pace, turns slowly, swells and thins,
      // and climbs until it is out of the top, when another forms lower down.
      // (As many as it takes to cover this layer's share of the whole: the
      // finer the puffs, the more of them.)
      const { lie } = layer;
      const swell = 6.283 / (w * SMOKE_BUCKLE_SPAN);
      const midGrain = kind.grain;
      // (A puff is as big as the smoke is deep, so a bigger window is covered
      // by not so many more of them: more, though, so that it is as thick.)
      const want = Math.max(3, Math.round((SMOKE_PUFFS * kind.cover * Math.max(1, w / h / 2.6, Math.sqrt(w / 640))) / (midGrain * midGrain)));
      const fresh = (puff, anywhere) => {
        const pace = kind.pace;
        return Object.assign(puff, {
          x: Math.random() * (w + 240) - 120,
          y: anywhere ? h * Math.pow(Math.random(), 1.8) * 0.85 : h * (0.45 + Math.random() * 0.4),
          size: h * (0.3 + Math.random() * 0.45) * midGrain,
          vx: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 18) * pace,
          rise: (5 + Math.random() * 14) * pace, rot: Math.random() * 6.283, spin: (Math.random() - 0.5) * 0.12,
          sprite: Math.floor(Math.random() * 5), pale: Math.random() < kind.pale,
          beat: Math.random() * 6.283, pace: 0.25 + Math.random() * 0.5,
          age: anywhere ? 4 : 0,
        });
      };
      while (bank.length < want) bank.push(fresh({}, true));
      bank.length = want;
      let sorted = true;
      let before = -1;
      for (const puff of layer.extra.length ? bank.concat(layer.extra) : bank) {
        if (!puff.guest) {
          if (puff.d < before) sorted = false;
          before = puff.d || 0;
        }
        puff.age += step;
        puff.x += puff.vx * step;
        puff.y -= puff.rise * step;
        puff.rot += puff.spin * step;
        if (puff.x < -puff.size) puff.x += w + puff.size * 2;
        else if (puff.x > w + puff.size) puff.x -= w + puff.size * 2;
        if (puff.guest) {
          if (puff.y < -puff.size * 0.35) puff.age = puff.life;
          if (puff.age >= puff.life) continue;
        } else if (puff.y < -puff.size * 0.35) fresh(puff, false);
        // How deep the sheet lies where this puff is: its unevenness is a few
        // broad swells crossing one another, rolling over very slowly.
        const lay = 0.5 * Math.sin(puff.x * swell + lie[0] + sm.time * 0.05) * Math.cos(puff.y * swell * 1.3 + lie[1])
          + 0.32 * Math.sin((puff.x * 0.6 + puff.y) * swell * 1.7 + lie[2] - sm.time * 0.04)
          + 0.18 * Math.sin((puff.x - puff.y * 0.8) * swell * 2.9 + lie[3]);
        const deep = kind.at - SMOKE_BUCKLE_PX * lay;
        puff.d = -deep;
        const breathe = 0.7 + 0.3 * Math.sin(sm.time * puff.pace + puff.beat);
        const size = puff.size * (0.9 + 0.2 * Math.sin(sm.time * puff.pace * 0.7 + puff.beat * 2));
        // (With the camera in close, each is seen where its own depth puts it.
        // It hangs from the top, so it keeps to the top as the room falls
        // away; and there is always more of it off to either side.)
        const view = cam ? seen(cam, deep) : null;
        const cz = view ? view.z : 1;
        const pz = cz * (1 - (deep - kind.at) / 1400);       // (a bulge towards you looks a little bigger even from afar)
        const sx = view ? cz * puff.x + view.tx : puff.x;
        const sy = view ? cz * puff.y + Math.min(0, view.ty) : puff.y;
        const near = Math.exp(-Math.pow((puff.x - above) / (w * 0.3), 2));
        if (gust > 0.01 && !puff.guest) {
          const away = puff.x >= above ? 1 : -1;
          const push = gust * near * step;
          puff.x += away * push * SMOKE_GUST_PX * (0.6 + 0.4 * kind.pace);
          puff.y -= push * SMOKE_GUST_PX * 0.16;
          puff.rot += away * push * 1.6;
        }
        ctx.globalAlpha = Math.min(1, SMOKE_ALPHA * (puff.pale ? 0.62 : 0.5) * strength * breathe * Math.min(1, puff.age / 2.5) * (1 + sm.more * (0.45 + 0.55 * near)) *
          (puff.guest ? 1.35 * Math.min(1, (puff.life - puff.age) / 3) : 1));
        const cos = Math.cos(puff.rot);
        const sin = Math.sin(puff.rot);
        const sprite = puffSprite(puff.sprite, puff.pale ? 'pale' : false);
        const span = cz * (w + puff.size * 2);
        const reachX = size * pz;
        if (sy - reachX > h || sy + reachX < 0) continue;     // (out of the picture: not drawn)
        for (let n = cz < 1 ? -1 : 0; n <= (cz < 1 ? 1 : 0); n++) {
          const x = sx + n * span;
          if (x < -reachX || x > w + reachX) continue;
          // (Turned, and wider than tall: it spreads under the top.)
          const r = res * pz;
          ctx.setTransform(cos * 1.35 * r, sin * 1.35 * r, -sin * r, cos * r, x * res, sy * res);
          ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
        }
      }
      if (!sorted) bank.sort((one, other) => one.d - other.d);   // the furthest parts first, the nearest over them
      if (layer.extra.length) layer.extra = layer.extra.filter((puff) => puff.age < puff.life);
      ctx.setTransform(res, 0, 0, res, 0, 0);
      ctx.globalAlpha = 1;
      if (layer.more) continue;                      // (the rest once the canvas has all its sheets on it)
      // It hangs in the same red light as everything under it (the nearer
      // layers lie over the colour wash, so they are washed here).
      if (st.tint > 0 && !layer.under) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = `rgba(${TINT_COLOR}, ${Math.min(1, TINT_ALPHA * 1.25 * st.tint).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
      // Thin out towards the bottom edge of the layer, so it has no visible end.
      // (While it is still gathering, it only reaches part of the way down.)
      // Densest at the very top, thinning steadily down to nothing by the
      // middle of the window.
      ctx.globalCompositeOperation = 'destination-in';
      const reach = h * Math.max(0.1, built);
      const midView = cam ? seen(cam, layer.midAt) : null;
      const fade = midView
        // (Never past the bottom of the layer, or it would end there in a line.)
        ? ctx.createLinearGradient(0, Math.min(0, midView.ty), 0, Math.min(h, Math.min(0, midView.ty) + reach * midView.z))
        : ctx.createLinearGradient(0, 0, 0, reach);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(0.25, `rgba(0,0,0,${(0.52 + sag).toFixed(3)})`);
      fade.addColorStop(0.55, `rgba(0,0,0,${(0.24 + sag).toFixed(3)})`);
      fade.addColorStop(0.8, `rgba(0,0,0,${(0.08 + sag * 0.6).toFixed(3)})`);
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      if (!layer.under) spareBar(ctx, st, layer.canvas.width / (layer.canvas.clientWidth || layer.canvas.width), 0, 0, 0, true);
      const first = sm.layers.find((one) => one.canvas === layer.canvas);
      if (first.holed) {
        first.holed = false;
        ctx.restore();
      }
    }
  }

  function shakeRest(sh, st) {
    st.shakeZoom = 1;
    st.shakeX = st.shakeY = 0;
    const el = sh.target;
    if (!el) return;
    if (sh.native) {
      // Put the window back, unless something else has moved it meanwhile.
      if (el.style.left === sh.wroteLeft) el.style.left = Math.round(sh.baseLeft) + 'px';
      if (el.style.top === sh.wroteTop) el.style.top = Math.round(sh.baseTop) + 'px';
    } else {
      if (el !== st.game) el.style.translate = '';
    }
    sh.target = null;
  }
  // While a mouse button (or finger) is down, the shake holds still, so that a
  // click lands on the button it started on and dragging the window is not
  // fought over.
  let pointerHeld = false;
  window.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(type, () => { pointerHeld = false; }, true);
  }
  function updateShake(st, dt) {
    const sh = st.shake;
    if (!sh) return;
    const win = st.game.closest('.bos-window');
    const parent = win && win.offsetParent;
    const maxed = !win || win.classList.contains('is-max') || win.dataset.state === 'maximized' ||
      (parent && win.offsetWidth >= parent.clientWidth - 2 && win.offsetHeight >= parent.clientHeight - 2);
    const target = maxed ? st.game : win;
    if (sh.target !== target) {
      shakeRest(sh, st);
      sh.target = target;
      const left = parseFloat(target.style.left);
      const top = parseFloat(target.style.top);
      sh.native = !maxed && Number.isFinite(left) && Number.isFinite(top);
      sh.baseLeft = left;
      sh.baseTop = top;
      sh.wroteLeft = sh.wroteTop = null;
      sh.dx = sh.dy = 0;
    }
    // Whenever something else has moved the window (it is being dragged, or was
    // while the shake held still), take that as its place: where it was put,
    // less the offset the shake had on it at the time.
    if (sh.native) {
      if (target.style.left !== sh.wroteLeft) {
        const left = parseFloat(target.style.left);
        if (Number.isFinite(left)) sh.baseLeft = left - sh.dx;
      }
      if (target.style.top !== sh.wroteTop) {
        const top = parseFloat(target.style.top);
        if (Number.isFinite(top)) sh.baseTop = top - sh.dy;
      }
    }
    // Held still (and not running out) while a button is down.
    if (pointerHeld && st.farming) return;
    // Never further than the zoom covers, when it is the contents that move.
    const room = maxed ? (Math.min(target.offsetWidth, target.offsetHeight) * (SHAKE_MAX_ZOOM - 1)) / 2 : Infinity;
    let dx;
    let dy;
    if (sh.hold && st.farming) {
      // An impact frame: one hard jump, held for as long as the frame is.
      const amp = Math.min(SHAKE_PX * IMPACT_KICK, room);
      dx = sh.hx * amp;
      dy = sh.hy * amp;
      if (maxed) st.shakeZoom = SHAKE_MAX_ZOOM;
    } else {
      sh.age += dt;
      const t = sh.age / SHAKE_MS;
      if (t >= 1 || !st.farming) {
        shakeRest(sh, st);
        st.shake = null;
        return;
      }
      const decay = (1 - t) * (1 - t);
      const amp = Math.min(SHAKE_PX * decay, room);
      if (maxed) st.shakeZoom = 1 + (SHAKE_MAX_ZOOM - 1) * Math.min(1, decay * 4);
      dx = Math.sin(sh.age * 0.085 + sh.a) * amp;
      dy = Math.sin(sh.age * 0.11 + sh.b) * amp;
    }
    if (sh.native) {
      sh.dx = dx;
      sh.dy = dy;
      target.style.left = (sh.baseLeft + dx).toFixed(2) + 'px';
      target.style.top = (sh.baseTop + dy).toFixed(2) + 'px';
      sh.wroteLeft = target.style.left;
      sh.wroteTop = target.style.top;
    } else {
      if (target === st.game) {
        // (Its place is set in one go with the camera's, see applyLook.)
        st.shakeX = dx;
        st.shakeY = dy;
      } else {
        target.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
      }
    }
  }
  // One row of fire: each flame plays a short stretch of the burning animation,
  // fading in and out, so together they never visibly loop. `ground` is the y
  // the flames stand on; their very base sits just below it, out of view.
  function runFireRow(row, ctx, w, ground, fireScale, wanted, dt, spawning, strength, drawOnly) {
    const fire = boom.fire;
    const fires = row.fires;
    if (spawning && !drawOnly) {
      const meanLife = (FIRE_LIFE_MS[0] + FIRE_LIFE_MS[1]) / 2;
      row.carry += (wanted / meanLife) * dt;
      // Starting up: put a full row there straight away (it still fades in).
      if (!fires.length) row.carry = Math.max(row.carry, wanted * 0.7);
      while (row.carry >= 1) {
        row.carry -= 1;
        if (fires.length >= wanted * 2) continue;
        const life = FIRE_LIFE_MS[0] + Math.random() * (FIRE_LIFE_MS[1] - FIRE_LIFE_MS[0]);
        fires.push({
          x: (Math.random() * 1.2 - 0.1) * w,
          age: 0,
          life,
          from: Math.random() * Math.max(0, fire.total - life),
          width: fireScale * (FIRE_WIDTH_PX[0] + Math.random() * (FIRE_WIDTH_PX[1] - FIRE_WIDTH_PX[0])),
          flip: Math.random() < 0.5,
        });
      }
    }
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      if (!drawOnly) f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        if (!drawOnly) fires.splice(i, 1);
        continue;
      }
      const index = Math.min(fire.frames.length - 1, Math.floor((f.from + f.age) / fire.stepMs) % fire.frames.length);
      const height = (f.width * fire.h) / fire.w;
      const fade = t < 0.25 ? t / 0.25 : t > 0.65 ? (1 - t) / 0.35 : 1;
      ctx.globalAlpha = fade * strength;
      const y = ground - height * FIRE_GROUND;
      if (f.flip) {
        ctx.save();
        ctx.translate(f.x, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(fire.frames[index], -f.width / 2, y, f.width, height);
        ctx.restore();
      } else {
        ctx.drawImage(fire.frames[index], f.x - f.width / 2, y, f.width, height);
      }
    }
    ctx.globalAlpha = 1;
  }
  // The layers for the back row of fire. The belt area is its own box that
  // nothing can poke out of, so the row is drawn in two pieces that meet at
  // the top of that box: one inside it (under the bombs, ending exactly at the
  // top edge of the conveyor, so the flames come up from behind it), and one
  // above it, over the puzzle panel, for the flames that reach higher.
  function ensureBackFire(st, fx) {
    const bay = st.game.querySelector('.bos-bombsquad-bay');
    const belt = bay && bay.querySelector('.bos-bombsquad-treadmill');
    if (!belt) return null;
    let back = fx.back;
    if (!back || !back.canvas.isConnected) {
      const canvas = document.createElement('canvas');
      canvas.className = 'bsf-fire-back';
      canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:1;pointer-events:none';
      bay.insertBefore(canvas, bay.firstChild);
      back = fx.back = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 0 };
    }
    // Measuring where everything is makes the browser lay the page out there
    // and then; so it is done when the play area changes size, and otherwise
    // only a couple of times a second.
    const geoKey = `${fx.w}|${fx.h}|${window.devicePixelRatio || 1}|${renderLevel}`;
    back.geoAge = (back.geoAge || 0) + 1;
    // (Never while the camera has the layers moved: they are not where they belong then.)
    if (back.geoKey !== geoKey && st.depth) clearDepth(st);          // (a new size: measured afresh, with every layer where it belongs)
    if (back.geoKey === geoKey && (back.geoAge < 30 || st.depth) && back.upper && back.upper.isConnected) {
      back.canvas.style.display = '';
      back.upper.style.display = st.depth ? 'none' : '';
      return back.h > 0 ? back : null;
    }
    back.geoKey = geoKey;
    back.geoAge = 0;
    const w = bay.clientWidth;
    const bayZoom = bay.getBoundingClientRect().width / (bay.offsetWidth || 1) || 1;
    const h = Math.max(0, Math.round((belt.getBoundingClientRect().top - bay.getBoundingClientRect().top) / bayZoom - bay.clientTop));
    const dpr = resFor(fx.w, fx.h, RES_SHARP_PX * 0.8);
    Object.assign(back, { w, h, dpr });
    back.canvas.style.display = '';
    // The piece above the belt area: from the top of the window down to it.
    const floor = fx.canvas.parentElement;
    if (!back.upper || !back.upper.isConnected) {
      back.upper = document.createElement('canvas');
      back.upper.className = 'bsf-fire-back-upper';
      back.upper.style.cssText = 'position:absolute;left:0;top:0;z-index:29;pointer-events:none';   // over the puzzle panel, under the front effects
      floor.appendChild(back.upper);
      back.upperCtx = back.upper.getContext('2d');
    }
    const bayBox = bay.getBoundingClientRect();
    const floorBox = floor.getBoundingClientRect();
    const zoom = floorBox.width / (floor.offsetWidth || 1) || 1;        // the window may be zoomed
    // Where the belt area's own edge is (inside its border), exactly: it need
    // not fall on a whole pixel (the border is 1.6px). The piece above comes
    // down to the first line at or below that which is a whole pixel of the
    // screen itself (which, on a scaled display, not every line is), and the
    // layer in the belt area is hung so that its own pixels fall on the
    // window's, and is cut off above that same line: the two meet exactly,
    // each with a clean edge, and no sliver between them is drawn twice (a
    // bright line) or not at all, or thinly (a dark one).
    // (Measured from where the piece above really hangs from, which is inside
    // any border the play area has: not from the play area's outside.)
    back.upper.style.display = '';                     // (it can only be measured while it is there: put right again below)
    const hung = back.upper.getBoundingClientRect();
    const fromTop = hung.top - (parseFloat(back.upper.style.top) || 0) * zoom;
    const fromLeft = hung.left - (parseFloat(back.upper.style.left) || 0) * zoom;
    const edge = Math.max(0, (bayBox.top - fromTop) / zoom + (parseFloat(getComputedStyle(bay).borderTopWidth) || 0));
    const fine = (window.devicePixelRatio || 1) * zoom;
    let upperH = Math.ceil(edge - 0.01);
    for (let tries = 0; tries < 8 && Math.abs(upperH * fine - Math.round(upperH * fine)) > 0.01; tries++) upperH++;
    // (The layer in the belt area: from that line down to the belt.)
    back.h = Math.max(0, Math.round((belt.getBoundingClientRect().top - fromTop) / zoom) - upperH);

    const upperLeft = Math.round((bayBox.left - fromLeft) / zoom + bay.clientLeft);
    const key = `${w}|${upperH}|${upperLeft}|${dpr}`;
    if (back.upperKey !== key) {
      back.upperKey = key;
      back.upperH = upperH;
      back.left = upperLeft;
      Object.assign(back.upper.style, { left: upperLeft + 'px', top: '0px', width: w + 'px', height: upperH + 'px' });
      back.upper.width = Math.round(w * dpr);
      back.upper.height = Math.round(upperH * dpr);
    }
    // The layer in the belt area is as tall as both together, reaching up to
    // the top of the window. Up there it is cut off by the belt area's edge,
    // and the piece above stands in; but with the camera in, when the belt
    // area lets its contents out, it shows the whole fire, in one piece (two
    // pieces, each moved by the camera on its own, never quite met).
    const allKey = `${w}|${back.h}|${upperH}|${dpr}|${edge.toFixed(2)}`;
    if (back.allKey !== allKey) {
      back.allKey = allKey;
      // (And wider than the belt area, either side: with the camera in and off
      // to one side, the fire back here is seen past where the window ends,
      // and is not to stop there in a line.)
      back.pad = Math.round(w * BACK_FIRE_PAD);
      Object.assign(back.canvas.style, { left: -back.pad + 'px', top: -edge.toFixed(3) + 'px', width: w + back.pad * 2 + 'px', height: upperH + back.h + 'px' });
      back.canvas.width = Math.round((w + back.pad * 2) * dpr);
      back.canvas.height = Math.round((upperH + back.h) * dpr);
    }
    back.upper.style.display = st.depth ? 'none' : '';
    return back.h > 0 ? back : null;
  }
  // ---- The staged explosion ------------------------------------------------------
  const calmImpacts = !IMPACT_FLASH || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let hotDigits;                       // the colour the countdown's lit strokes have (null: could not be found out)
  function coolBomb(car) {
    if (car) car.hold = false;
    if (car && car.el && car.el.classList.contains('bsf-hot')) {
      car.el.classList.remove('bsf-hot');
    }
    if (!car || !car.img) return;
    car.ride = null;
    car.img.style.filter = '';
  }
  function resetHit(st) {
    const fx = st.fx;
    st.slow = 1;
    st.fxZoom = 1;
    st.cam = null;
    st.impactFilter = '';
    if (st.shake) st.shake.hold = false;
    if (!fx) return;
    if (fx.hit) coolBomb(fx.hit.car);
    fx.hit = null;
    if (fx.impact && fx.impact.canvas.style.display !== 'none') fx.impact.canvas.style.display = 'none';
  }
  // With the camera in close, much of every layer is outside the picture.
  // Nothing is drawn there: each layer is clipped, for the frame, to the part
  // of it the camera can see (and a margin, for what its blur draws on).
  // `deep`: how far behind the bombs the layer is; offX, offY: where its
  // corner is in the play area.
  const clipped = new WeakSet();
  function unclip(ctx) {
    if (!clipped.has(ctx)) return;
    clipped.delete(ctx);
    ctx.restore();
  }
  function showOnly(ctx, st, deep, offX, offY) {
    const cam = st.camNow;
    if (!cam) return;
    const view = seen(cam, deep);
    const margin = 26 / view.z;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-view.tx / view.z - (offX || 0) - margin, -view.ty / view.z - (offY || 0) - margin, cam.w / view.z + margin * 2, cam.h / view.z + margin * 2);
    ctx.clip();
    clipped.add(ctx);
  }
  // The top bar is never to be lost behind smoke, fire or a blast: where a
  // layer lies over it, most of what is on the layer is taken away (see
  // BAR_CLEAR), shading off just under the bar. `scale`: the layer's pixels
  // per CSS pixel; `flat`: the layer does not move with the camera.
  // `wash`: how strong the colour wash on this layer is; it is put back, so
  // the bar is as red as the rest.
  // With BAR_ON_TOP the bar is simply lifted over all the effects' layers,
  // and given the colour wash itself.
  function raiseBar(st, bar) {
    let up = st.barUp;
    if (!up || up.bar !== bar || !up.wash.isConnected) {
      if (up) lowerBar(st);
      const wash = document.createElement('div');
      wash.className = 'bsf-bar-wash';
      wash.style.cssText = 'position:absolute;left:-100%;right:-100%;top:0;bottom:0;z-index:99;pointer-events:none';
      up = st.barUp = { bar, wash, z: bar.style.zIndex, pos: bar.style.position, shown: '' };
      if (getComputedStyle(bar).position === 'static') bar.style.position = 'relative';
      bar.style.zIndex = '36';
      bar.appendChild(wash);
    }
    const shown = st.tint > 0 ? `rgba(${TINT_COLOR}, ${Math.min(1, TINT_ALPHA * st.tint).toFixed(3)})` : '';
    if (shown !== up.shown) up.wash.style.background = up.shown = shown;
  }
  function lowerBar(st) {
    const up = st.barUp;
    if (!up) return;
    st.barUp = null;
    up.wash.remove();
    up.bar.style.zIndex = up.z;
    up.bar.style.position = up.pos;
  }
  function spareBar(ctx, st, scale, deep, offX, offY, flat, wash) {
    const fx = st.fx;
    if (st.barUp) return;                            // (it is over all of this)
    if (!fx || !fx.top || BAR_CLEAR <= 0) return;
    const cam = st.camNow;
    let x = 0;
    let y = 0;
    let wide = fx.w;
    let tall = fx.top;
    if (cam) {
      const bar = seen(cam, DEPTH_TOPBAR_PX);
      x = bar.tx;
      y = bar.ty;
      wide *= bar.z;
      tall *= bar.z;
      if (!flat) {
        const view = seen(cam, deep);
        x = (x - view.tx) / view.z;
        y = (y - view.ty) / view.z;
        wide /= view.z;
        tall /= view.z;
      }
    }
    x -= offX || 0;
    y -= offY || 0;
    const soft = tall * 0.7;
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    const fade = ctx.createLinearGradient(0, y, 0, y + tall + soft);
    fade.addColorStop(0, `rgba(0,0,0,${BAR_CLEAR})`);
    fade.addColorStop(tall / (tall + soft), `rgba(0,0,0,${BAR_CLEAR})`);
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x - 4, y - 4, wide + 8, tall + soft + 4);
    if (wash > 0) {
      const back = 1 - (1 - wash) / (1 - wash * (1 - BAR_CLEAR));
      const again = ctx.createLinearGradient(0, y, 0, y + tall + soft);
      again.addColorStop(0, `rgba(${TINT_COLOR}, ${back.toFixed(3)})`);
      again.addColorStop(tall / (tall + soft), `rgba(${TINT_COLOR}, ${back.toFixed(3)})`);
      again.addColorStop(1, `rgba(${TINT_COLOR}, 0)`);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = again;
      ctx.fillRect(x - 4, y - 4, wide + 8, tall + soft + 4);
    }
    ctx.restore();
  }
  // The fire in front of the lens is in front of the bomb about to go, too:
  // but it is the bomb being looked at, so the fire thins away over it, with
  // no edge to where, and the bomb is seen through the gap.
  function spareBomb(ctx, st, scale, deep) {
    const hit = st.fx && st.fx.hit;
    const cam = st.camNow;
    if (!hit || hit.phase !== 'windup' || !cam || WINDUP_FIRE_PARTS <= 0) return;
    const amount = WINDUP_FIRE_PARTS * Math.min(1, (hit.focus || 0) * 1.6);
    if (amount <= 0.01) return;
    // (Where the bomb is in the picture, and so where on this nearer layer lies over it.)
    const at = seen(cam, 0);
    const view = seen(cam, deep);
    const x = (hit.x * at.z + at.tx - view.tx) / view.z;
    const y = (hit.y * at.z + at.ty - view.ty) / view.z;
    const reach = ((hit.bw || 250) * 0.95 * at.z) / view.z;
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale * 0.72, 0, 0);            // (wider than it is tall, as the bomb is)
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    const gap = ctx.createRadialGradient(x, y / 0.72, reach * 0.2, x, y / 0.72, reach);
    gap.addColorStop(0, `rgba(0,0,0,${amount.toFixed(3)})`);
    gap.addColorStop(0.55, `rgba(0,0,0,${(amount * 0.6).toFixed(3)})`);
    gap.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gap;
    ctx.fillRect(x - reach, y / 0.72 - reach, reach * 2, reach * 2);
    ctx.restore();
  }
  function ensureFront(fx, key, st, w, h, dpr) {
    let front = fx[key];
    if (!front || !front.canvas.isConnected) {
      const canvas = document.createElement('canvas');
      canvas.className = 'bsf-fire-front';
      canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:30;pointer-events:none';    // just over the other effects, under the top smoke
      (key === 'nearest' && fx.front ? fx.front.canvas : fx.canvas).after(canvas);
      front = fx[key] = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 0 };
    }
    // (All but standing still: what is on it is left as it is, most pictures, and what would be drawn goes nowhere.)
    if (st.still && fx.stillN % STILL_EVERY && front.w === w && front.h === h && front.canvas.style.display !== 'none') {
      if (!fx.nowhere) fx.nowhere = document.createElement('canvas').getContext('2d');
      fx.nowhere.canvas.width = 1;                   // (this also puts it back as new)
      return fx.nowhere;
    }
    // (Out of focus: drawn coarse, which is all the blur it needs.)
    dpr = key === 'nearest' ? resFor(w, h, RES_SOFT_PX * 0.6, RES_NEAREST_MOST) : resFor(w, h, RES_SOFT_PX, RES_FRONT_MOST);
    if (front.w !== w || front.h !== h || front.dpr !== dpr) {
      Object.assign(front, { w, h, dpr });
      front.canvas.style.width = w + 'px';
      front.canvas.style.height = h + 'px';
      front.canvas.width = Math.round(w * dpr);
      front.canvas.height = Math.round(h * dpr);
    }
    front.canvas.style.display = '';
    unclip(front.ctx);
    front.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    front.ctx.clearRect(0, 0, w, h);
    showOnly(front.ctx, st, key === 'nearest' ? DEPTH_NEAR_PX : DEPTH_FRONT_PX);
    return front.ctx;
  }
  function ensureImpact(st, fx, w, h) {
    let im = fx.impact;
    if (!im || !im.canvas.isConnected) {
      const canvas = document.createElement('canvas');
      canvas.className = 'bsf-impact';
      canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:33;pointer-events:none;display:none';
      fx.canvas.parentElement.appendChild(canvas);
      im = fx.impact = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 0 };
    }
    const dpr = resFor(w, h, RES_SHARP_PX * 0.8);
    if (im.w !== w || im.h !== h || im.dpr !== dpr) {
      Object.assign(im, { w, h, dpr });
      im.canvas.style.width = w + 'px';
      im.canvas.style.height = h + 'px';
      im.canvas.width = Math.round(w * dpr);
      im.canvas.height = Math.round(h * dpr);
    }
    im.canvas.style.display = '';
    im.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    im.ctx.clearRect(0, 0, w, h);
    return im.ctx;
  }
  // The colour treatments of the impact frames that plain CSS cannot do:
  // "sketch" turns whatever is on screen into dark outlines on white, as if it
  // had been roughed out in pencil; "tritone" reduces it to black, one hot
  // orange and white; "split" pulls its red and blue apart sideways.
  // (A window with this many pixels in it gets the plainer versions of the
  // costlier whole-window filters, whatever else: their cost is by the pixel.)
  const BIG_PICTURE_PX = 1.3e6;
  function bigPicture(st) {
    const dpr = window.devicePixelRatio || 1;
    return st.game.clientWidth * st.game.clientHeight * dpr * dpr > BIG_PICTURE_PX;
  }
  function impactFilter(name) {
    if (!document.getElementById('bsf-sketch')) {
      const grey = '<feColorMatrix type="matrix" values="0.3 0.6 0.1 0 0  0.3 0.6 0.1 0 0  0.3 0.6 0.1 0 0  0 0 0 1 0"/>';
      const open = (id) => `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1">`;
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">' +
        open('bsf-sketch') + grey + '<feGaussianBlur stdDeviation="0.8"/>' +
        '<feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true"/>' +
        '<feComponentTransfer><feFuncR type="linear" slope="-11" intercept="1"/><feFuncG type="linear" slope="-11" intercept="1"/>' +
        '<feFuncB type="linear" slope="-11" intercept="1"/></feComponentTransfer></filter>' +
        open('bsf-tritone') + grey +
        '<feComponentTransfer><feFuncR type="discrete" tableValues="0 0 1 1"/><feFuncG type="discrete" tableValues="0 0 0.46 0.97"/>' +
        '<feFuncB type="discrete" tableValues="0 0 0.05 0.9"/></feComponentTransfer></filter>' +
        open('bsf-split') +
        '<feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>' +
        '<feOffset in="r" dx="-16" dy="0" result="r2"/>' +
        '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>' +
        '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>' +
        '<feOffset in="b" dx="16" dy="0" result="b2"/>' +
        '<feBlend in="r2" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b2" mode="screen"/></filter></svg>';
      document.body.appendChild(holder);
    }
    return `url(#bsf-${name})`;
  }
  // The drawn part of an impact frame, after hand-drawn animation: lines
  // closing in on the bomb from the edges of the picture, the blast put down
  // in dry brush strokes that break up and run out, ink thrown off it, and
  // tumbling blocks of debris. Each frame is a different drawing.
  function impactArt(ctx, hit, w, h) {
    let seed = 1 + ((hit.seed + hit.frame * 977) % 2147483000);
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const { x, y } = hit;
    const reach = Math.hypot(w, h);
    const R = Math.min(w, h) * 0.15;
    const art = {
      R,
      // Pushes the picture underneath towards white near the bomb and black
      // away from it (which is what the two-tone frames then make of it).
      surround(darkness, lightness) {
        const dark = ctx.createRadialGradient(x, y, R * 1.2, x, y, reach * 0.62);
        dark.addColorStop(0, 'rgba(0,0,0,0)');
        dark.addColorStop(1, `rgba(0,0,0,${darkness})`);
        ctx.fillStyle = dark;
        ctx.fillRect(0, 0, w, h);
        const light = ctx.createRadialGradient(x, y, 0, x, y, R * 2);
        light.addColorStop(0, `rgba(255,255,255,${lightness})`);
        light.addColorStop(0.45, `rgba(255,255,255,${lightness * 0.35})`);
        light.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, h);
      },
      // Lines from the edges of the picture in towards the bomb, in uneven
      // clumps, stopping at different distances from it.
      focusLines(color, count, clear) {
        ctx.fillStyle = color;
        let a = rnd() * 6.28;
        for (let i = 0; i < count; i++) {
          a += rnd() * rnd() * (25 / count);
          const inner = clear * (0.9 + rnd() * rnd() * 2.6);
          const half = 0.003 + rnd() * rnd() * 0.022;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * inner * 1.35, y + Math.sin(a) * inner);
          ctx.lineTo(x + Math.cos(a - half) * reach, y + Math.sin(a - half) * reach);
          ctx.lineTo(x + Math.cos(a + half) * reach, y + Math.sin(a + half) * reach);
          ctx.fill();
        }
      },
      // One dry brush stroke: many bristles side by side, each starting and
      // giving out at its own point, some skipping.
      stroke(x0, y0, x1, y1, width, bend, color) {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const bristles = Math.max(4, Math.round(width / 2.2));
        ctx.strokeStyle = color;
        ctx.lineCap = 'butt';
        for (let b = 0; b < bristles; b++) {
          const off = (b / (bristles - 1) - 0.5) * width;
          const t0 = rnd() * rnd() * 0.2;
          const t1 = 0.5 + rnd() * 0.5;
          const skipAt = rnd() < 0.4 ? t0 + rnd() * (t1 - t0) : 2;
          const skipFor = 0.04 + rnd() * 0.12;
          ctx.lineWidth = 0.8 + rnd() * 2.6;
          ctx.beginPath();
          let pen = false;
          for (let k = 0; k <= 14; k++) {
            const t = t0 + ((t1 - t0) * k) / 14;
            if (t >= skipAt && t < skipAt + skipFor) {
              pen = false;
              continue;
            }
            const swell = Math.sqrt(Math.sin(Math.PI * Math.min(1, t * 1.15)));
            const side = off * (0.35 + 0.65 * swell) + bend * Math.sin(Math.PI * t);
            const px = x0 + dx * t + nx * side;
            const py = y0 + dy * t + ny * side;
            if (pen) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
            pen = true;
          }
          ctx.stroke();
        }
      },
      // The blast: strokes thrown out from the bomb, most of them up and outwards.
      burst(color, count, size) {
        for (let i = 0; i < count; i++) {
          const a = -Math.PI / 2 + (rnd() - 0.5) * (i % 3 ? 3.4 : 6.28);
          const from = R * (0.1 + rnd() * 0.5);
          const to = R * size * (1.2 + rnd() * rnd() * 3.6);
          art.stroke(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to * 1.25, y + Math.sin(a) * to,
            R * (0.18 + rnd() * 0.55), (rnd() - 0.5) * R * 0.9, color);
        }
      },
      // A sweep of the brush part of the way round the bomb.
      sweep(color, radius, width) {
        const start = rnd() * 6.28;
        const span = 1.2 + rnd() * 2.4;
        const turn = (rnd() - 0.5) * 0.6;
        const bristles = Math.max(5, Math.round(width / 2.2));
        ctx.strokeStyle = color;
        for (let b = 0; b < bristles; b++) {
          const r = radius + (b / (bristles - 1) - 0.5) * width;
          const from = start + rnd() * rnd() * 0.5;
          const to = start + span * (0.55 + rnd() * 0.45);
          ctx.lineWidth = 0.8 + rnd() * 2.8;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.35, r * 0.72, turn, from, to);
          ctx.stroke();
        }
      },
      // Ink thrown off it: drops, the far ones small and drawn out.
      splatter(color, count) {
        ctx.fillStyle = color;
        for (let i = 0; i < count; i++) {
          const a = rnd() * 6.28;
          const far = rnd() * rnd();
          const dist = R * (0.8 + far * 7);
          const size = (1 + rnd() * 7) * (1 - far * 0.7);
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * dist * 1.25, y + Math.sin(a) * dist * 0.85, size * (1 + far * 2.5 * rnd()), size * 0.8, a, 0, 6.28);
          ctx.fill();
        }
      },
      // The heart of it: an uneven blot, wider than tall.
      core(color, scale) {
        const lean = (rnd() - 0.5) * 0.8;
        const pts = [];
        for (let i = 0; i < 14; i++) {
          const a = ((i + (rnd() - 0.5) * 0.7) / 14) * 6.28;
          const r = R * scale * (0.55 + rnd() * rnd() * 0.9);
          const px = Math.cos(a) * r * 1.5;
          const py = Math.sin(a) * r * 0.75;
          pts.push([x + px * Math.cos(lean) - py * Math.sin(lean), y + px * Math.sin(lean) + py * Math.cos(lean)]);
        }
        const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        ctx.fillStyle = color;
        ctx.beginPath();
        const first = mid(pts[pts.length - 1], pts[0]);
        ctx.moveTo(first[0], first[1]);
        for (let i = 0; i < pts.length; i++) {
          const next = mid(pts[i], pts[(i + 1) % pts.length]);
          ctx.quadraticCurveTo(pts[i][0], pts[i][1], next[0], next[1]);
        }
        ctx.fill();
      },
      // Tumbling blocks of debris, each a little box seen from a corner.
      blocks(light, shade, count) {
        for (let i = 0; i < count; i++) {
          const a = -Math.PI / 2 + (rnd() - 0.5) * 5;
          const dist = R * (1.2 + rnd() * rnd() * 5.5);
          const size = 4 + rnd() * rnd() * 22;
          const cx = x + Math.cos(a) * dist * 1.25;
          const cy = y + Math.sin(a) * dist * 0.85;
          const turn = rnd() * 6.28;
          const corner = (k) => [cx + Math.cos(turn + k * 1.047) * size * (0.8 + 0.4 * rnd()), cy + Math.sin(turn + k * 1.047) * size * (0.8 + 0.4 * rnd())];
          const pts = [0, 1, 2, 3, 4, 5].map(corner);
          ctx.fillStyle = light;
          ctx.beginPath();
          pts.forEach((pt, k) => (k ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
          ctx.fill();
          // Two of its three faces in the other tone.
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          [1, 2, 3].forEach((k) => ctx.lineTo(pts[k][0], pts[k][1]));
          ctx.fill();
        }
      },
    };
    return art;
  }
  // The five impact frames, each held for IMPACT_FRAME_MS. (This layer is part
  // of the window's contents, so each frame's colour treatment applies to what
  // is drawn here as well as to the game underneath.)
  function drawImpactFrame(st, ctx, hit, w, h, frame) {
    const art = impactArt(ctx, hit, w, h);
    const R = art.R;
    if (calmImpacts) {
      st.impactFilter = '';
      ctx.globalAlpha = 0.4;
      art.focusLines('#fff', 40, R * 1.8);
      ctx.globalAlpha = 1;
    } else if (frame === 0) {
      // Roughed out in pencil: everything on screen as outlines on white.
      st.impactFilter = 'grayscale(1) brightness(1.9) contrast(14)';      // (bleached out: only the darkest of it left, as ink)
      art.surround(0, 0.6);
      art.focusLines('#fff', 46, R * 1.6);
      art.burst('#fff', 9, 0.8);
    } else if (frame === 1) {
      // Black, and white where the light of it reaches.
      st.impactFilter = 'grayscale(1) contrast(40)';
      art.surround(0.85, 0.9);
      art.focusLines('#fff', 64, R * 1.9);
      art.burst('#fff', 16, 1);
      art.splatter('#fff', 40);
      art.core('#fff', 0.9);
      art.core('#000', 0.42);
    } else if (frame === 2) {
      // The negative, drawn afresh.
      st.impactFilter = 'grayscale(1) contrast(40) invert(1)';
      art.surround(0.85, 0.9);
      art.sweep('#fff', R * 2.1, R * 0.7);
      art.burst('#fff', 20, 1.25);
      art.focusLines('#fff', 40, R * 2.4);
      art.blocks('#fff', '#000', 9);
      art.core('#fff', 1.1);
      art.core('#000', 0.5);
    } else if (frame === 3) {
      // Ink and one hot colour.
      st.impactFilter = 'grayscale(1) contrast(4) sepia(1) saturate(5) hue-rotate(-18deg)';
      art.surround(0.9, 0.5);
      art.focusLines('#a0a0a0', 30, R * 2.6);
      art.sweep('#a0a0a0', R * 2.8, R * 1.1);
      art.sweep('#fff', R * 1.7, R * 0.5);
      art.burst('#a0a0a0', 12, 1.6);
      art.burst('#fff', 14, 1.1);
      art.splatter('#a0a0a0', 46);
      art.splatter('#fff', 24);
      art.blocks('#fff', '#a0a0a0', 12);
      art.core('#fff', 1);
      art.core('#000', 0.36);
    } else {
      // The real picture again, blown out, its colours pulled apart.
      st.impactFilter = 'contrast(1.9) brightness(1.5) saturate(1.8)';
      art.surround(0.35, 1);
      art.focusLines('rgba(255,255,255,0.8)', 26, R * 2.2);
      art.blocks('#fff', '#222', 14);
      art.core('#fff', 0.9);
    }
  }
  // The shockwave: a ring along the ground, drawn in broken strokes that are
  // thick in the middle and run out to nothing, with dust kicked up ahead.
  // ---- What a blast leaves behind ----
  // The game's animation is over in under a second. So that it has weight,
  // each staged blast also leaves: its light on the scene, dying away; smoke
  // standing where the fireball was, lit from within at first, cooling to
  // grey, rising and thinning for seconds; pieces of the bomb thrown out,
  // trailing smoke, that drop, bounce once and are carried off by the belt;
  // sparks spat out in a few jets; and embers drifting up with the smoke.
  let puffSprites = null;
  function puffSprite(i, hot) {
    if (!puffSprites) {
      const make = (tint) => Array.from({ length: 5 }, () => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = 'rgba(74,68,64,0.6)';
        g.fillRect(0, 0, 128, 128);
        g.save();
        g.translate(-Math.random() * 256, -Math.random() * 128);
        g.fillStyle = g.createPattern(smokeTexture(true), 'repeat');
        g.fillRect(0, 0, 512, 384);
        g.restore();
        if (tint) {
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = tint;
          g.fillRect(0, 0, 128, 128);
        }
        // Lumpy at the edge rather than a clean disc.
        g.globalCompositeOperation = 'destination-in';
        const lobes = 3 + Math.floor(Math.random() * 3);
        const mask = document.createElement('canvas');
        mask.width = mask.height = 128;
        const m = mask.getContext('2d');
        for (let k = 0; k <= lobes; k++) {
          const a = Math.random() * 6.283;
          const d = k ? 14 + Math.random() * 16 : 0;
          const r = k ? 26 + Math.random() * 16 : 44;
          const fade = m.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r);
          fade.addColorStop(0, 'rgba(0,0,0,1)');
          fade.addColorStop(0.5, 'rgba(0,0,0,0.75)');
          fade.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = fade;
          m.fillRect(0, 0, 128, 128);
        }
        g.drawImage(mask, 0, 0);
        return c;
      });
      puffSprites = { cold: make(null), hot: make('rgba(255,120,30,0.8)'), pale: make('rgba(196,190,186,0.72)') };
      // The same puffs darkened to soot, once, for the scorch marks.
      puffSprites.soot = puffSprites.cold.map((cold) => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        g.filter = 'brightness(0.25)';
        g.drawImage(cold, 0, 0);
        return c;
      });
    }
    return (puffSprites[hot] || (hot ? puffSprites.hot : puffSprites.cold))[i % 5];
  }
  // One frame of the game's explosion with the holes that have opened in it
  // so far cut out (see BOOM_HOLES).
  let boomScratch = null;
  function tornFrame(boom, index, e, t) {
    const frame = boom.frames[index];
    if (!e.holes || t <= e.holes[0].start) return frame;
    if (!boomScratch) boomScratch = document.createElement('canvas');
    const c = boomScratch;
    if (c.width !== boom.w || c.height !== boom.h) {
      c.width = boom.w;
      c.height = boom.h;
    }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(frame, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-out';
    for (const hole of e.holes) {
      if (t <= hole.start) break;
      const p = Math.min(1, (t - hole.start) / hole.span);
      const r = hole.size * c.width * (0.2 + 0.8 * p * (2 - p));
      const cos = Math.cos(hole.rot);
      const sin = Math.sin(hole.rot);
      const sprite = puffSprite(hole.sprite, false);
      g.setTransform(cos, sin, -sin, cos, hole.u * c.width, hole.v * c.height);
      g.globalAlpha = Math.min(1, p * 5);
      g.drawImage(sprite, -r, -r, r * 2, r * 2);       // (twice: the puff's picture is a soft one)
      g.drawImage(sprite, -r, -r, r * 2, r * 2);
    }
    return c;
  }
  function charMark() {
    const c = document.createElement('canvas');
    const W = c.width = 384;
    const H = c.height = 384;
    const g = c.getContext('2d');
    const cx = W / 2;
    const cy = H * CHAR_CENTRE;
    const R = W / 2;
    const rnd = Math.random;
    const blob = (x, y, r, colour, a) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${colour},${a})`);
      grad.addColorStop(0.5, `rgba(${colour},${a * 0.5})`);
      grad.addColorStop(1, `rgba(${colour},0)`);
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    // The stain of the heat: wide, brown, well beyond the soot.
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.283;
      const d = R * 0.62 * Math.sqrt(rnd());
      blob(cx + Math.cos(a) * d * 1.1, cy + Math.sin(a) * d * 0.9 - R * 0.08, R * (0.25 + 0.3 * rnd()), '70,44,28', 0.13);
    }
    // The soot: a great bloom of it, black in the middle.
    for (let i = 0; i < 120; i++) {
      const a = rnd() * 6.283;
      const d = R * 0.5 * Math.pow(rnd(), 0.9);
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85 - rnd() * R * 0.12, R * (0.09 + 0.17 * rnd()), '10,8,8', 0.2 + 0.22 * rnd());
    }
    // Broad tongues of it thrown out all round, each a little bent, longest upwards.
    const tongues = 11 + Math.floor(rnd() * 4);
    for (let i = 0; i < tongues; i++) {
      let a = (i / tongues) * 6.283 + (rnd() - 0.5) * 0.5;
      const up = Math.max(0, -Math.sin(a));
      const reach = R * (0.52 + 0.24 * rnd() + 0.2 * up);
      const bend = (rnd() - 0.5) * 0.5;
      const thick = R * (0.14 + 0.1 * rnd());
      for (let n = 0; n <= 7; n++) {
        const f = n / 7;
        a += bend / 7;
        blob(cx + Math.cos(a) * reach * (0.25 + 0.75 * f), cy + Math.sin(a) * reach * (0.25 + 0.75 * f),
          thick * (1.15 - 0.75 * f), '12,10,9', 0.3 * (1 - f * 0.75));
      }
    }
    // Where the fire stood against the wall, soot carried up it.
    for (let i = 0; i < 7; i++) {
      const tall = R * (0.6 + 0.55 * rnd());
      g.save();
      g.translate(cx + (rnd() + rnd() - 1) * R * 0.42, cy + R * 0.05);
      g.rotate((rnd() - 0.5) * 0.4);
      g.scale(0.3 + 0.22 * rnd(), 1);
      blob(0, -tall / 2, tall / 2, '16,12,11', 0.24 + 0.14 * rnd());
      g.restore();
    }
    // A few fine streaks and some spatter at its edge (not many: this was no shotgun).
    for (let i = 0; i < 12; i++) {
      const a = rnd() * 6.283;
      const from = R * (0.3 + 0.15 * rnd());
      const to = R * (0.6 + 0.35 * rnd());
      const wide = R * (0.012 + 0.02 * rnd());
      const grad = g.createLinearGradient(cx + Math.cos(a) * from, cy + Math.sin(a) * from, cx + Math.cos(a) * to, cy + Math.sin(a) * to);
      grad.addColorStop(0, 'rgba(10,8,8,0.3)');
      grad.addColorStop(1, 'rgba(10,8,8,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * from + Math.cos(a + 1.571) * wide, cy + Math.sin(a) * from + Math.sin(a + 1.571) * wide);
      g.lineTo(cx + Math.cos(a) * from + Math.cos(a - 1.571) * wide, cy + Math.sin(a) * from + Math.sin(a - 1.571) * wide);
      g.lineTo(cx + Math.cos(a) * to, cy + Math.sin(a) * to);
      g.fill();
    }
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.283;
      const d = R * (0.4 + 0.5 * rnd());
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, (1 + rnd() * rnd() * 5) * (W / 384), '9,8,8', 0.25 + 0.3 * rnd());
    }
    // Ash, pale, where it burnt hottest.
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.283;
      const d = R * 0.12 * rnd();
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (0.04 + 0.07 * rnd()), '150,140,132', 0.1);
    }
    // Its outline is eaten into, unevenly; and it is gone well before the picture of it ends.
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 34; i++) {
      const a = rnd() * 6.283;
      const d = R * (0.6 + 0.4 * rnd());
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (0.1 + 0.17 * rnd()), '0,0,0', 0.5);
    }
    g.globalCompositeOperation = 'destination-in';
    const most = Math.min(cy, H - cy, R);
    const edge = g.createRadialGradient(cx, cy, most * 0.55, cx, cy, most * 0.98);
    edge.addColorStop(0, 'rgba(0,0,0,1)');
    edge.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = edge;
    g.fillRect(0, 0, W, H);
    return c;
  }
  // (Drawing one takes a moment: it is done ahead, in a quiet moment, not when the blast goes off.)
  function spareChar(fx) {
    if (fx.charSpare || fx.charDue) return;
    fx.charDue = setTimeout(() => {
      fx.charDue = 0;
      fx.charSpare = charMark();
    }, 300);
  }
  // A blast has gone off at `hit`: its mark is put on the wall where the
  // camera sees the wall behind it, a little above the bombs.
  function addChar(st, fx, hit, after) {
    const back = fx.back;
    if (!back || !back.h) return;
    let x = hit.x;
    const cam = st.camNow;
    if (cam) {
      const near = seen(cam, 0);
      const far = seen(cam, st.wallDeep || DEPTH_BACK_PX);
      x = (near.tx + near.z * hit.x - far.tx) / far.z;
    }
    const size = hit.height * CHAR_SIZE;
    const chars = fx.chars = fx.chars || [];
    chars.push({ sprite: fx.charSpare || charMark(), x: x - (back.left || 0), y: back.h * CHAR_HEIGHT, size, age: 0, life: CHAR_MS * (0.7 + 0.3 * after.depth) });
    fx.charSpare = null;
    spareChar(fx);
    if (chars.length > CHAR_MAX) chars.shift();
  }
  function drawChars(st, fx, back, dt) {
    const chars = fx.chars;
    let on = fx.char;
    if (!chars || !chars.length) {
      if (on && on.shown) {
        on.shown = false;
        on.canvas.style.display = 'none';
      }
      return;
    }
    if (!on || !on.canvas.isConnected) {
      const canvas = document.createElement('canvas');
      canvas.className = 'bsf-char';
      canvas.style.cssText = 'position:absolute;top:0;z-index:0;pointer-events:none';     // on the wall: under the fire behind the bombs
      back.canvas.before(canvas);
      on = fx.char = { canvas, ctx: canvas.getContext('2d'), key: '' };
    }
    // The layer reaches out past the wall's sides and below it (the wall is
    // seen to carry on there when the camera is in), and nothing on it ends
    // in an edge but at the top of the wall, where the wall itself ends: it
    // is shaded off below.
    const side = Math.round(fx.h * BIG_BOOM_HEIGHT[1] * CHAR_SIZE * 0.52);
    const under = Math.round(back.h * 0.35);
    const wide = back.w + side * 2;
    const tall = back.h + under;
    const res = resFor(wide, tall, RES_SOFT_PX);
    const key = `${wide}|${tall}|${res}`;
    if (on.key !== key) {
      on.key = key;
      Object.assign(on.canvas.style, { left: -side + 'px', width: wide + 'px', height: tall + 'px' });
      on.canvas.width = Math.round(wide * res);
      on.canvas.height = Math.round(tall * res);
    }
    if (!on.shown) {
      on.shown = true;
      on.canvas.style.display = '';
    }
    const ctx = on.ctx;
    ctx.setTransform(res, 0, 0, res, side * res, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(-side, 0, wide, tall);
    for (let i = chars.length - 1; i >= 0; i--) {
      chars[i].age += dt;
      if (chars[i].age >= chars[i].life) chars.splice(i, 1);
    }
    for (const mark of chars) {
      const left = Math.min(1, (1 - mark.age / mark.life) / 0.6);
      ctx.globalAlpha = CHAR_ALPHA * Math.min(1, mark.age / 110) * left * left * (3 - 2 * left);
      const tall = Math.min(mark.size * CHAR_SQUASH, back.h * 2.4);
      ctx.drawImage(mark.sprite, mark.x - mark.size / 2, mark.y - tall * CHAR_CENTRE, mark.size, tall);
      // Still glowing, for a while.
      const hot = Math.max(0, 1 - mark.age / 2600);
      if (hot > 0) {
        const r = mark.size * 0.22;
        const glow = ctx.createRadialGradient(mark.x, mark.y, 0, mark.x, mark.y, r);
        glow.addColorStop(0, `rgba(255,180,90,${(0.75 * hot * hot).toFixed(3)})`);
        glow.addColorStop(0.45, `rgba(235,90,25,${(0.35 * hot * hot).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(200,40,0,0)');
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = glow;
        ctx.fillRect(mark.x - r, mark.y - r, r * 2, r * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, tall);
    // (Up to the very top of the wall, and cut off there: that is where the wall ends.)
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(back.h / tall, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(-side, 0, wide, tall);
    ctx.globalCompositeOperation = 'source-over';
  }
  function startAftermath(fx, hit, w, h, carry) {
    const rand = (lo, hi) => lo + Math.random() * (hi - lo);
    const k = Math.sqrt((w * h) / (640 * 440));            // everything sized by the play area
    const tall = Math.min(hit.height, h) * 0.78;           // the fireball it stands in for
    const wide = tall * 0.8;
    const ground = hit.base;
    const depth = AFTER_SHORT + (1 - AFTER_SHORT) * (hit.power === undefined ? 1 : hit.power);
    const rate = 1 + (SMALL_BLAST_FAST - 1) * (1 - (hit.power === undefined ? 1 : hit.power));
    const after = { depth, rate, age: 0, x: hit.x, y: hit.y, ground, k, tall, puffs: [], bits: [], trails: [], sparks: [], embers: [] };
    const puffs = Math.round(AFTER_SMOKE_PUFFS * depth);
    for (let i = 0; i < puffs; i++) {
      const cap = i >= puffs * 0.4;            // the rest make the stem
      const a = Math.random() * 6.283;
      const r = Math.sqrt(Math.random());
      const ox = cap ? Math.cos(a) * r * wide * 0.36 : (Math.random() - 0.5) * wide * 0.2;
      // The stem keeps being fed from the bottom for a while after the blast.
      const born = cap ? rand(220, 760) : rand(60, 1700);
      const oy = cap ? -tall * 0.68 + Math.sin(a) * r * tall * 0.2 : -Math.random() * tall * 0.6 * Math.max(0.15, 1 - born / 1500);
      after.puffs.push({
        x: hit.x + ox, y: ground + oy - (hit.bh || 0) * 0.55,     // from behind the bombs, clear of the belt
        vx: ox * 0.00035 + (Math.random() - 0.5) * 0.012 * k, carry: carry * Math.pow(Math.max(0, 1 - -oy / (tall * 0.75)), 1.5), vy: -rand(0.01, 0.03) * k, climb: rand(0.05, 0.1) * k * (cap ? 1.15 : 1),
        rot: Math.random() * 6.283, spin: (Math.random() - 0.5) * 0.0007,
        size: rand(0.26, 0.44) * wide * (cap ? 1.15 : 0.85), born, lean: (Math.random() - 0.5) * 0.02 * k,
        life: rand(AFTER_SMOKE_MS[0], AFTER_SMOKE_MS[1]) * (0.6 + 0.4 * depth) * (AFTER_SMOKE_LOW + (1 - AFTER_SMOKE_LOW) * Math.min(1, -oy / (tall * 0.75))), sprite: Math.floor(Math.random() * 5), sway: Math.random() * 6.283,
      });
    }
    const pieces = Math.round(rand(AFTER_SHRAPNEL[0], AFTER_SHRAPNEL[1]) * depth);
    for (let i = 0; i < pieces; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.9;
      const v = rand(0.28, 0.95) * k;
      const kind = Math.random() < 0.5 ? 'stick' : Math.random() < 0.7 ? 'shard' : 'wire';
      after.bits.push({
        kind, x: hit.x + (Math.random() - 0.5) * hit.bw * 0.5, y: hit.y + (Math.random() - 0.5) * hit.bh * 0.3,
        vx: Math.cos(a) * v * 1.15, vy: Math.sin(a) * v, rot: Math.random() * 6.283, spin: (Math.random() - 0.5) * 0.03,
        size: rand(0.7, 1.35) * k, age: 0, bounced: false, rest: 0, puff: 0, bend: (Math.random() - 0.5) * 1.6,
        shape: Array.from({ length: 4 }, (_, j) => [Math.cos(j * 1.57 + rand(-0.5, 0.5)) * rand(4, 9), Math.sin(j * 1.57 + rand(-0.5, 0.5)) * rand(3, 7)]),
      });
    }
    const jets = Math.round(rand(AFTER_SPARK_JETS[0], AFTER_SPARK_JETS[1]) * depth);
    for (let j = 0; j < jets; j++) {
      const aim = -Math.PI / 2 + (Math.random() - 0.5) * 3.3;
      const count = 7 + Math.floor(Math.random() * 8);
      for (let i = 0; i < count; i++) {
        const a = aim + (Math.random() - 0.5) * 0.24;
        const v = rand(0.45, 1.7) * k;
        after.sparks.push({ x: hit.x, y: hit.y, vx: Math.cos(a) * v * 1.15, vy: Math.sin(a) * v, age: 0, life: rand(320, 950), size: rand(0.9, 2.1) });
      }
    }
    for (let i = 0; i < AFTER_EMBERS * depth; i++) {
      after.embers.push({
        x: hit.x + (Math.random() - 0.5) * wide * 0.7, y: ground - Math.random() * tall * 0.75,
        vy: -rand(0.012, 0.05) * k, wobble: Math.random() * 6.283, born: rand(200, 1500), life: rand(1400, 3600), size: rand(0.9, 2.2),
      });
    }
    fx.after = fx.after || [];
    fx.after.push(after);
    if (fx.after.length > 4) fx.after.shift();
    return after;
  }
  function drawPuff(ctx, puff, dx, dy) {
    ctx.save();
    ctx.translate(puff.x + dx, puff.y + dy);
    ctx.rotate(puff.rot);
    ctx.globalAlpha = puff.alpha;
    ctx.drawImage(puffSprite(puff.sprite, false), -puff.now / 2, -puff.now / 2, puff.now, puff.now);
    if (puff.heat > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = puff.alpha * puff.heat * puff.heat * 0.9;
      ctx.drawImage(puffSprite(puff.sprite, true), -puff.now / 2, -puff.now / 2, puff.now, puff.now);
    }
    ctx.restore();
  }
  // The blasts' smoke on the layers behind the belt and the bombs, so that it
  // stands behind the explosion itself too (see runAftermath, which moves it).
  function drawAfterSmoke(fx, bctx, left, ground) {
    if (!fx.after) return;
    for (const after of fx.after) {
      for (const puff of after.puffs) if (puff.alpha > 0) drawPuff(bctx, puff, -left, ground - after.ground);
    }
  }
  // The burn each blast leaves, drawn on the layers behind the belt and the
  // bombs (never on them): dark soot that fades over seconds, its edges still
  // smouldering at first. `left` and `ground` place the blast on that layer.
  function runAftermath(fx, ctx, step, belt, front) {
    if (!fx.after || !fx.after.length) return;
    for (let n = fx.after.length - 1; n >= 0; n--) {
      const after = fx.after[n];
      const { k, ground } = after;
      const fdt = step * after.rate;                 // a small blast is over sooner
      if (!front) {
        after.age += fdt;
        // Its light on the scene: sudden, then a long dying away.
        const lit = Math.max(0, 1 - after.age / AFTER_GLOW_MS);
        if (lit > 0) {
          const reach = after.tall * (0.9 + 0.5 * (1 - lit));
          const glow = ctx.createRadialGradient(after.x, ground - after.tall * 0.25, 0, after.x, ground - after.tall * 0.25, reach);
          glow.addColorStop(0, `rgba(255,170,70,${(0.55 * lit * lit).toFixed(3)})`);
          glow.addColorStop(0.5, `rgba(255,90,20,${(0.22 * lit * lit).toFixed(3)})`);
          glow.addColorStop(1, 'rgba(255,60,0,0)');
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = glow;
          ctx.fillRect(after.x - reach, ground - after.tall * 0.25 - reach, reach * 2, reach * 2);
          ctx.globalCompositeOperation = 'source-over';
        }
        // The smoke. Each puff swells and rolls as it rises, slowing; the fire
        // still inside it shows through for the first moments.
        let alive = false;
        for (const puff of after.puffs) {
          const a = after.age - puff.born;
          if (a >= puff.life) continue;
          alive = true;
          if (a < 0) continue;
          // It is hot, so it climbs: gathering speed, the whole column leaning
          // and curling a little as it goes, widening, until it thins out
          // (or leaves by the top, into the smoke already hanging there).
          puff.vx += (puff.lean - puff.vx) * (1 - Math.exp(-fdt / 1600));
          puff.vy += (-puff.climb - puff.vy) * (1 - Math.exp(-fdt / 650));
          // (What it kept of the bomb's own movement, soon spent.)
          puff.carry *= Math.exp(-fdt / AFTER_CARRY_MS);
          puff.x += (puff.carry + puff.vx + Math.sin(a * 0.0013 + puff.sway) * 0.012 * k * Math.min(1, a / 1500)) * fdt;
          puff.y += puff.vy * fdt;
          puff.rot += puff.spin * fdt;
          const t = a / puff.life;
          const out = t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6;
          puff.alpha = Math.min(1, a / 320) * out * out * (3 - 2 * out) * AFTER_SMOKE_ALPHA;
          puff.now = puff.size * (1 + 1.1 * (1 - Math.exp(-a / 1100)));
          puff.heat = Math.max(0, 1 - a / (puff.torn ? 1100 : 650));     // (what was fire a moment ago takes longer to go dark)
          // Up under the top, thinning: some of it stays, as part of the smoke that hangs there (see updateSmoke).
          if (!puff.joined && t > 0.5 && puff.y < (fx.h || 0) * SMOKE_DEPTH * 0.7) {
            puff.joined = true;
            if ((after.joined || 0) < AFTER_JOIN_PUFFS) {
              after.joined = (after.joined || 0) + 1;
              (fx.guests = fx.guests || []).push({ x: puff.x, y: puff.y, size: puff.now });
            }
          }
          if (!fx.smokeBehind) drawPuff(ctx, puff, 0, 0);
        }
        for (const puff of after.puffs) if (after.age - puff.born >= puff.life || after.age < puff.born) puff.alpha = 0;
        // Smoke off the flying pieces.
        for (let i = after.trails.length - 1; i >= 0; i--) {
          const tr = after.trails[i];
          tr.age += fdt;
          if (tr.age >= tr.life) {
            after.trails.splice(i, 1);
            continue;
          }
          alive = true;
          tr.y -= 0.012 * k * fdt;
          const t = tr.age / tr.life;
          const size = tr.size * (1 + 1.6 * t);
          ctx.globalAlpha = (1 - t) * 0.42;
          ctx.drawImage(puffSprite(tr.sprite, false), tr.x - size / 2, tr.y - size / 2, size, size);
        }
        ctx.globalAlpha = 1;
        if (!alive && !after.bits.length && !after.sparks.length && after.age > AFTER_GLOW_MS) fx.after.splice(n, 1);
        continue;
      }
      // Pieces of the bomb.
      for (let i = after.bits.length - 1; i >= 0; i--) {
        const bit = after.bits[i];
        bit.age += fdt;
        if (bit.rest) {
          bit.rest += fdt;
          bit.x += belt;                              // lying on the belt, carried off with it
          if (bit.rest > 900) {
            after.bits.splice(i, 1);
            continue;
          }
        } else {
          bit.vy += 0.0017 * k * fdt;
          bit.x += bit.vx * fdt;
          bit.y += bit.vy * fdt;
          bit.rot += bit.spin * fdt;
          if (bit.y > ground && bit.vy > 0) {
            bit.y = ground;
            if (!bit.bounced && bit.vy > 0.25 * k) {
              bit.bounced = true;
              bit.vy *= -0.36;
              bit.vx *= 0.55;
              bit.spin *= 0.5;
            } else bit.rest = 1;
          }
          // It trails smoke while it is still hot.
          bit.puff += fdt;
          if (bit.age < 620 && bit.puff > 34) {
            bit.puff = 0;
            after.trails.push({ x: bit.x, y: bit.y, age: 0, life: 380 + Math.random() * 320, size: (9 + Math.random() * 9) * k, sprite: Math.floor(Math.random() * 5) });
          }
          if (bit.age > 4000 || bit.x < -60 || bit.x > fx.w + 60) {
            after.bits.splice(i, 1);
            continue;
          }
        }
        const hot = Math.max(0, 1 - bit.age / 520);
        const fade = bit.rest ? Math.max(0, 1 - Math.max(0, bit.rest - 450) / 450) : 1;
        if (hot > 0 && !bit.rest) {
          // (the streak of light it leaves while it glows)
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(255,${Math.round(150 + 80 * hot)},70,${(0.75 * hot).toFixed(3)})`;
          ctx.lineWidth = 2.2 * bit.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(bit.x, bit.y);
          ctx.lineTo(bit.x - bit.vx * 38 * hot, bit.y - bit.vy * 38 * hot);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.save();
        ctx.translate(bit.x, bit.y);
        ctx.rotate(bit.rot);
        ctx.scale(bit.size, bit.size);
        ctx.globalAlpha = fade;
        const shape = () => {
          ctx.beginPath();
          if (bit.kind === 'stick') ctx.rect(-11, -3.5, 22, 7);
          else if (bit.kind === 'shard') {
            ctx.moveTo(bit.shape[0][0], bit.shape[0][1]);
            for (let j = 1; j < 4; j++) ctx.lineTo(bit.shape[j][0], bit.shape[j][1]);
            ctx.closePath();
          } else {
            ctx.moveTo(-10, 0);
            ctx.quadraticCurveTo(0, 12 * bit.bend, 10, 0);
          }
        };
        shape();
        if (bit.kind === 'wire') {
          ctx.strokeStyle = '#2b2624';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          ctx.fillStyle = bit.kind === 'stick' ? '#a8392b' : '#2a2422';
          ctx.fill();
          if (bit.kind === 'stick') {
            ctx.fillStyle = 'rgba(255,190,160,0.35)';
            ctx.fillRect(-11, -3.5, 22, 2);
            ctx.fillStyle = '#241d1b';                   // its torn, burnt end
            ctx.beginPath();
            ctx.moveTo(11, -3.5);
            ctx.lineTo(7, -1);
            ctx.lineTo(9, 1);
            ctx.lineTo(6, 3.5);
            ctx.lineTo(11, 3.5);
            ctx.fill();
          }
          if (hot > 0) {
            shape();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255,140,50,${(0.8 * hot).toFixed(3)})`;
            ctx.fill();
          }
        }
        ctx.restore();
      }
      // Sparks, in their jets: fast, dragging, dropping, white going to orange.
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = after.sparks.length - 1; i >= 0; i--) {
        const sp = after.sparks[i];
        sp.age += fdt;
        if (sp.age >= sp.life) {
          after.sparks.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-fdt / 520);
        sp.vx *= drag;
        sp.vy = sp.vy * drag + 0.0011 * k * fdt;
        sp.x += sp.vx * fdt;
        sp.y += sp.vy * fdt;
        const left = 1 - sp.age / sp.life;
        ctx.strokeStyle = `rgba(255,${Math.round(150 + 105 * left)},${Math.round(40 + 190 * left * left)},${Math.min(1, left * 1.8).toFixed(3)})`;
        ctx.lineWidth = sp.size * k;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 30, sp.y - sp.vy * 30);
        ctx.stroke();
      }
      // Embers: slow, flickering, carried up with the smoke.
      for (const em of after.embers) {
        const a = after.age - em.born;
        if (a < 0 || a >= em.life) continue;
        em.y += em.vy * fdt;
        em.x += Math.sin(a * 0.003 + em.wobble) * 0.02 * k * fdt;
        const t = a / em.life;
        const flick = 0.6 + 0.4 * Math.sin(a * 0.02 + em.wobble * 3);
        ctx.fillStyle = `rgba(255,${Math.round(190 - 90 * t)},${Math.round(90 - 70 * t)},${(Math.min(1, a / 200) * (1 - t) * flick).toFixed(3)})`;
        const size = em.size * k;
        ctx.fillRect(em.x - size / 2, em.y - size / 2, size, size);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  function drawShockwave(ctx, hit, p, reach) {
    let seed = 1 + ((hit.seed + 4242) % 2147483000);
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const out = 1 - Math.pow(1 - p, 3);
    const fade = Math.pow(1 - p, 1.4);
    const squash = 0.3;
    for (const ring of [1, 0.58]) {
      const radius = (30 + out * reach * 0.8) * ring;
      for (let i = 0; i < 9; i++) {
        const start = rnd() * Math.PI * 2;
        const span = 0.2 + rnd() * 0.8;
        const thick = (3 + 22 * (1 - p)) * (0.3 + rnd()) * ring;
        ctx.fillStyle = `rgba(255,${235 + Math.round(rnd() * 20)},${200 + Math.round(rnd() * 55)},${(fade * (0.5 + 0.5 * rnd())).toFixed(3)})`;
        ctx.beginPath();
        for (let k = 0; k <= 12; k++) {
          const a = start + (span * k) / 12;
          ctx.lineTo(hit.x + Math.cos(a) * radius, hit.base + Math.sin(a) * radius * squash);
        }
        for (let k = 12; k >= 0; k--) {
          const a = start + (span * k) / 12;
          const r = radius - thick * Math.sin((Math.PI * k) / 12);
          ctx.lineTo(hit.x + Math.cos(a) * r, hit.base + Math.sin(a) * r * squash);
        }
        ctx.fill();
      }
    }
    // Dust: short dashes flung along the ground just ahead of the ring.
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const a = rnd() * Math.PI * 2;
      const from = (30 + out * reach * 0.8) * (1.02 + rnd() * 0.25);
      const len = (10 + rnd() * 46) * (1 - p * 0.5);
      ctx.strokeStyle = `rgba(255,240,215,${(fade * rnd() * 0.8).toFixed(3)})`;
      ctx.lineWidth = 1 + rnd() * 2.5;
      ctx.beginPath();
      ctx.moveTo(hit.x + Math.cos(a) * from, hit.base + Math.sin(a) * from * squash);
      ctx.lineTo(hit.x + Math.cos(a) * (from + len), hit.base + Math.sin(a) * (from + len) * squash - rnd() * 6 * out);
      ctx.stroke();
    }
  }
  // Which segments of the bombs' seven-segment digits are lit for 0 to 9.
  const LCD_SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  // How slow things are, `t` ms into the wind-up.
  // (And slower again as the bomb draws its breath in, in step with that: by
  // the beat in which it holds still, time has all but stopped. The wind-up
  // itself takes no longer for it.)
  // The shape of one bolt of lightning, laid along a line from (0,0) to (1,0):
  // a channel broken again and again at its middle, each half pushed aside,
  // and a tree of forks off it: each leaves at a plain angle, to one side and
  // then the other, is a share of its parent's length and strength, and forks
  // again in its turn, and those again, down to twigs: the same shape at
  // every size. The stronger the bolt, the deeper and fuller its tree.
  // (`detail`, 1 down to 0: in a crowd of them no one bolt's finer corners and
  // twigs can be told apart, and it is made with far fewer of both.)
  function boltShape(power, detail = 1) {
    const crook = (pts, rounds, rough) => {
      for (let r = 0; r < rounds; r++) {
        const next = [pts[0]];
        for (let k = 1; k < pts.length; k++) {
          const [ax, ay] = pts[k - 1];
          const [bx, by] = pts[k];
          const off = (Math.random() - 0.5) * rough;
          next.push([(ax + bx) / 2 - (by - ay) * off, (ay + by) / 2 + (bx - ax) * off], pts[k]);
        }
        pts = next;
      }
      return pts;
    };
    const main = crook([[0, 0], [1, 0]], detail > 0.66 ? 4 : detail > 0.33 ? 3 : 2, 0.62);
    const forks = [];
    const most = Math.round((8 + 44 * power) * (0.1 + 0.9 * detail * detail));                 // (forks in all)
    const depths = detail < 0.4 ? 2 : power > 0.5 ? 7 : power > 0.18 ? 5 : 4;
    const grow = (from, parent, depth, length) => {
      // (So many off this one, set along it, each on the other side from the last.)
      const count = Math.min(most - forks.length, Math.round((depth ? 0.6 : 1.4) + 2.2 * power + Math.random() * 1.2));
      let side = Math.random() < 0.5 ? -1 : 1;
      for (let n = 0; n < count; n++) {
        const k = Math.max(1, Math.min(from.length - 2, Math.round((from.length - 1) * ((n + 0.3 + Math.random() * 0.6) / count) * 0.9)));
        const [x, y] = from[k];
        const [px, py] = from[k - 1];
        side = -side;
        const way = Math.atan2(y - py, x - px) + side * (0.5 + Math.random() * 0.75);
        const reach = length * (0.45 + Math.random() * 0.33) * (1 - 0.35 * (k / (from.length - 1)));
        const pts = crook([[x, y], [x + Math.cos(way) * reach, y + Math.sin(way) * reach]], Math.max(1, (depth < 2 ? 3 : 2) - (detail > 0.66 ? 0 : detail > 0.33 ? 1 : 2)), 0.6);      // (the twigs with fewer corners)
        const made = { root: parent.root + parent.span * (k / (from.length - 1)), span: reach, pts, weight: Math.pow(0.62, depth + 1) };
        forks.push(made);
        if (depth + 1 < depths && reach > 0.025 && forks.length < most) grow(pts, made, depth + 1, reach);
      }
    };
    grow(main, { root: 0, span: 1 }, 0, 0.42 + 0.4 * power);
    return { main, forks };
  }
  // The breath at the end of a wind-up of `ms`: how much longer it is drawn
  // out, the bigger the blast to come.
  function breathMore(ms) {
    const power = Math.max(0, Math.min(1, (ms / WINDUP_MS - WINDUP_SHORT) / (1 - WINDUP_SHORT)));
    return WINDUP_BREATH_MORE_MS[0] + (WINDUP_BREATH_MORE_MS[1] - WINDUP_BREATH_MORE_MS[0]) * power;
  }
  const holdMs = (ms) => WINDUP_HOLD_MS + breathMore(ms);           // at the slowest, before it blows
  const hushMs = (ms) => WINDUP_HUSH_MS + breathMore(ms);           // of that, the breath
  const stillMs = (ms) => WINDUP_STILL_MS + breathMore(ms) * 0.3;   // and of that, held still
  function windupSlow(t, ms) {
    const slow = WINDUP_SLOW + (1 - WINDUP_SLOW) * Math.pow(1 - Math.min(1, t / ms), WINDUP_CURVE);
    const breath = Math.max(0, Math.min(1, (t - (ms + holdMs(ms) - hushMs(ms))) / (hushMs(ms) - stillMs(ms))));
    const hush = breath * breath * breath * (breath * (breath * 6 - 15) + 10);
    return slow * (1 - hush * (1 - WINDUP_HUSH_SLOW));
  }
  // The bomb that will blow: one of the copies riding the belt, chosen so that
  // it has ridden to somewhere near the middle by the end of the wind-up.
  // Returns where the blast point is, or null when there is no belt of copies.
  function pickBomb(st, fx, hit) {
    const par = st.parade;
    if (!par || !par.showing || !par.cars.length || !par.spacing || !par.target) return false;
    const probe = par.cars[0];
    spareChar(fx);
    const lie = measureBomb(st, fx, hit);
    if (!lie) return false;
    const { art, zoom } = lie;
    // Where it will be when it blows: anywhere along the belt, with equal
    // chance, from one edge of the picture to the other (still in view). One
    // that blows soon after coming into view gets less time to build than one
    // that rides right across.
    const half = Math.max(0, par.bay.clientWidth / 2 - (art.width / zoom) * 0.6);
    const landing = (Math.random() * 2 - 1) * half;
    const across = half ? (landing * Math.sign(par.target) + half) / (2 * half) : 0.5;
    hit.ms = WINDUP_MS * (WINDUP_SHORT + (1 - WINDUP_SHORT) * across);
    hit.land = landing;
    // How far the belt will carry it while time slows.
    let ride = 0;
    for (let t = 0; t < hit.ms + holdMs(hit.ms); t += 10) ride += par.target * windupSlow(t, hit.ms) * 10;
    let k = Math.round((landing - probe.x - ride) / par.spacing);
    // (The nearest bomb to that spot may be one that ends up past it, part out
    // of the picture: then the one inside it is taken. Settled here, once: the
    // choice is not gone back on later.)
    const ends = probe.x + k * par.spacing + ride;
    if (Math.abs(ends) > half && par.spacing < half * 2) k -= Math.sign(ends);
    hit.carX = probe.x + k * par.spacing;
    return true;
  }
  // The strokes of a bomb's countdown, each in its own shape, placed from the
  // middle of the bomb's picture and in the effects' own measure. (Taken from a
  // bomb standing as the game draws it: see measureBomb.)
  function digitStrokes(timer, box, k) {
    const strokes = [];
    if (!timer) return strokes;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    for (const el of timer.querySelectorAll('*')) {
      if (el.children.length) continue;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0 && r.width < box.width / 4)) continue;
      // (In the stroke's own shape: cut to a polygon or round-cornered, as the page has it.)
      const x = (r.left - cx) * k;
      const y = (r.top - cy) * k;
      const wide = r.width * k;
      const tall = r.height * k;
      const look = getComputedStyle(el);
      const cut = /^polygon\((.+)\)$/.exec(look.clipPath || '');
      const shape = new Path2D();
      const at = (v, size, own) => (v.endsWith('%') ? (parseFloat(v) / 100) * size : parseFloat(v) * (own ? size / own : 1));
      const points = cut && cut[1].replace(/^(nonzero|evenodd)\s*,/, '').split(',').map((pt) => pt.trim().split(/\s+/));
      if (points && points.length > 2 && points.every((pt) => pt.length === 2 && !Number.isNaN(parseFloat(pt[0])) && !Number.isNaN(parseFloat(pt[1])))) {
        points.forEach((pt, i) => shape[i ? 'lineTo' : 'moveTo'](x + at(pt[0], wide, el.offsetWidth), y + at(pt[1], tall, el.offsetHeight)));
        shape.closePath();
      } else {
        const round = parseFloat(look.borderTopLeftRadius) || 0;
        const scale = el.offsetWidth ? wide / el.offsetWidth : 1;
        shape.roundRect(x, y, wide, tall, Math.min(Math.min(wide, tall) / 2, /%$/.test(look.borderTopLeftRadius) ? (round / 100) * Math.min(wide, tall) : round * scale));
      }
      strokes.push([shape, Math.min(wide, tall), x, y]);
    }
    return strokes;
  }
  // Where the bombs stand in the play area, and how big they are: measured
  // when a bomb is picked, and again if the window changes size while that
  // bomb is still to blow (or blowing).
  function measureBomb(st, fx, hit) {
    const par = st.parade;
    if (!par || !par.cars.length) return null;
    if (st.depth) clearDepth(st);                    // measured with every layer where it belongs
    // (And on a bomb that is as the game draws it: not the one swelling and
    // shaking, and not turned to the camera.)
    const probe = par.cars.find((car) => !car.hold) || par.cars[0];
    probe.el.style.transform = `translate(${probe.x.toFixed(2)}px)`;
    const frame = fx.canvas.parentElement;
    const outer = frame.getBoundingClientRect();
    const zoom = outer.width / (frame.offsetWidth || 1) || 1;
    // (From where the effects' picture itself starts: inside the play area's
    // border, not at its outer edge. Measured from the outer edge, everything
    // drawn on the bomb would sit that border's width down and to the right of it.)
    const floor = { left: outer.left + frame.clientLeft * zoom, top: outer.top + frame.clientTop * zoom };
    const bay = par.bay.getBoundingClientRect();
    const art = (probe.img || probe.el).getBoundingClientRect();
    if (!art.height) return null;
    hit.bayX = ((bay.left + bay.right) / 2 - floor.left) / zoom;
    hit.y = ((art.top + art.bottom) / 2 - floor.top) / zoom;
    hit.base = (art.bottom - floor.top) / zoom;
    hit.bw = art.width / zoom;
    hit.bh = art.height / zoom;
    hit.strokes = digitStrokes(probe.timer, art, 1 / zoom);
    hit.sizeKey = `${fx.w}|${fx.h}`;
    if ((!par.shade || par.shadeKey !== hit.sizeKey) && probe.img) {
      // Where a bomb's shadow lies: under its picture, a little wider than it.
      const box = probe.el.getBoundingClientRect();
      par.shadeKey = hit.sizeKey;
      par.shade = {
        display: '',
        left: ((art.left - box.left) / zoom - hit.bw * 0.04).toFixed(1) + 'px',
        width: (hit.bw * 1.08).toFixed(1) + 'px',
        top: ((art.bottom - box.top) / zoom - hit.bh * 0.13).toFixed(1) + 'px',
        height: (hit.bh * 0.24).toFixed(1) + 'px',
      };
      for (const car of par.cars) if (car.shade) Object.assign(car.shade.style, par.shade);
    }
    return { art, zoom };
  }
  function runHit(st, fx, w, h, dt, on) {
    if (!on) {
      resetHit(st);
      return;
    }
    const wait = () => BIG_BOOM_EVERY_MS[0] + Math.random() * (BIG_BOOM_EVERY_MS[1] - BIG_BOOM_EVERY_MS[0]);
    let hit = fx.hit;
    if (!hit) hit = fx.hit = { phase: 'idle', t: 0, wait: 1200 };
    const hold = st.game.dataset.bsfHold || '';      // for looking at one moment: windup, f1 to f5, release
    hit.t += dt;
    if (hit.phase === 'idle') {
      st.slow = 1;
      st.fxZoom = 1;
      if (hit.t < hit.wait) return;
      const height = h * (BIG_BOOM_HEIGHT[0] + Math.random() * (BIG_BOOM_HEIGHT[1] - BIG_BOOM_HEIGHT[0]));
      Object.assign(hit, { phase: 'windup', t: 0, height, frame: -1, sparks: [], sparkCarry: 0, bolts: [], boltCarry: 0, orbit: 0, echoOf: null, echo: null, world: 0, worldTotal: 1, focus: 0, blink: 0, scramble: 0, scrambleTurn: -1, scrambled: null, digits: [], car: null, bw: 0, bh: 0, seed: 1 + Math.floor(Math.random() * 2147483000) });
      hit.ms = WINDUP_MS;
      hit.riding = pickBomb(st, fx, hit);
      // The longer it had to build, the bigger it goes, the closer the camera
      // gets, and the more it leaves behind.
      hit.power = Math.max(0, Math.min(1, (hit.ms / WINDUP_MS - WINDUP_SHORT) / (1 - WINDUP_SHORT)));
      hit.height = h * (BIG_BOOM_HEIGHT[0] + (BIG_BOOM_HEIGHT[1] - BIG_BOOM_HEIGHT[0]) * hit.power * (0.85 + 0.15 * Math.random()));
      hit.zoom = 1 + (WINDUP_ZOOM - 1) * (WINDUP_SHORT_ZOOM + (1 - WINDUP_SHORT_ZOOM) * hit.power);
      hit.worldTotal = 0;
      for (let t = 0; t < hit.ms + holdMs(hit.ms); t += 10) hit.worldTotal += windupSlow(t, hit.ms) * 10;
      if (!hit.riding) {
        // No belt of bombs to pick from: somewhere along the belt line.
        hit.x = (0.2 + Math.random() * 0.6) * w;
        hit.y = h * 0.8;
        hit.base = h;
      }
    } else if (hit.riding && hit.phase !== 'release' && st.parade) {
      const par = st.parade;
      hit.carX += par.step || 0;                     // riding the belt with the others
      // Once chosen, it is the one: the choice is not moved to its neighbour
      // for the sake of a better spot, however late or early it is running.
      // The one exception is a bomb that would not be in the picture at all
      // when it blows (the belt was turned round under it): then the bomb in
      // the row that will be nearest the chosen spot is taken instead.
      if (par.spacing) {
        let ride = 0;
        if (hit.phase === 'windup') {
          for (let t = hit.t; t < hit.ms + holdMs(hit.ms); t += 10) ride += (par.target || 0) * windupSlow(t, hit.ms) * 10;
        }
        const room = Math.max(0, par.bay.clientWidth / 2 - (hit.bw || par.spacing) * 0.6);
        const landing = hit.carX + ride;
        const want = Math.max(-room, Math.min(room, hit.land || 0));
        const gone = par.bay.clientWidth / 2 + (hit.bw || par.spacing) * 0.5;      // (all of it past the edge)
        if (Math.abs(landing) > gone) hit.carX -= Math.round((landing - want) / par.spacing) * par.spacing;
      }
    }
    // (The window has changed size under it: where the bombs stand has to be found again.)
    if (hit.riding && hit.sizeKey && hit.sizeKey !== `${fx.w}|${fx.h}`) measureBomb(st, fx, hit);
    if (hit.riding && hit.phase !== 'release') {
      // (Where the bomb itself is, not where the sums say it should have got
      // to: over a long build the two could come apart, and the blast with them.)
      const on = st.parade && st.parade.spacing && st.parade.cars.find((c) => Math.abs(c.x - hit.carX) < st.parade.spacing / 2);
      if (on) hit.carX = on.x;
      hit.x = hit.bayX + hit.carX;
      st.camCar = hit.carX;                          // (which bomb the camera is on: see updateParade)
    }
    // The camera closes in on the bomb and stays with it (see updateCam, which
    // does the moving, softly).
    const originX = Math.max(0, Math.min(w, hit.x));
    if (hit.phase === 'windup') {
      // It closes in on the slowed clock: quickly while things still move
      // quickly, then ever more slowly, in step with everything else.
      hit.world += dt * windupSlow(hit.t, hit.ms);
      // It starts the moment the picture begins to darken.
      hit.focus = Math.min(1, hit.world / hit.worldTotal);
    }
    st.cam = hit.phase === 'release' ? null : { bx: hit.x, by: hit.y, w, h };
    const ctx = ensureImpact(st, fx, w, h);
    const reach = Math.hypot(w, h);
    if (hit.phase === 'windup') {
      const total = hit.ms + holdMs(hit.ms);
      if (hold === 'windup') hit.t = Math.min(hit.t, total - 150);
      const p = Math.min(1, hit.t / total);
      const e = 1 - Math.pow(1 - Math.min(1, hit.t / hit.ms), WINDUP_CURVE);
      st.slow = windupSlow(hit.t, hit.ms);
      st.still = st.slow < STILL_BELOW;
      // (How far into its last breath: 0 to 1, the same ease the slowing of time takes.)
      const drawn = Math.max(0, Math.min(1, (hit.t - (total - hushMs(hit.ms))) / (hushMs(hit.ms) - stillMs(hit.ms))));
      const inBreath = drawn * drawn * drawn * (drawn * (drawn * 6 - 15) + 10);
      st.fxZoom = 1 + (hit.zoom - 1) * hit.focus + WINDUP_BREATH_ZOOM * inBreath;
      st.breathIn = inBreath;
      // (The edges darken around the bomb as the camera goes in: see applyLook.)
      st.vignette = true;
      // ... and the bomb itself gives it away: it blinks hot, faster and
      // faster, swelling a little with each blink; light breaks out of it
      // along a few seams; flecks are drawn in towards it; and in the last
      // instant it clenches, white, before it goes.
      const car = hit.riding && st.parade
        ? st.parade.cars.find((c) => Math.abs(c.x - hit.carX) < st.parade.spacing / 2) || null : null;
      if (car !== hit.car) {
        coolBomb(hit.car);
        hit.car = car;
      }
      if (car) car.hold = true;                      // (its countdown is its own for now: see syncTimer)
      // Its countdown has come loose from the others': every digit a new
      // random one each frame, which the slow motion lets you see happen.
      hit.scramble += dt * st.slow;
      // (In its last breath they stop: every stroke of every digit lit, 88:88.88.)
      const turn = inBreath > 0.02 ? -1 : Math.floor(hit.scramble / SCRAMBLE_MS);
      if (turn !== hit.scrambleTurn) {
        hit.scrambleTurn = turn;
        hit.digits = Array.from({ length: 12 }, () => (turn === -1 ? 8 : Math.floor(Math.random() * 10)));
      }
      if (car && car.timer && (car.timer !== hit.scrambled || turn !== hit.scrambledTurn)) {
        hit.scrambled = car.timer;                   // (the belt gives every bomb a fresh copy of the timer now and then)
        hit.scrambledTurn = turn;
        const digits = car.timer.querySelectorAll('.lcd-digit');
        for (let i = 0; i < digits.length; i++) {
          const lit = LCD_SEGMENTS[hit.digits[i % hit.digits.length]];
          for (const seg of digits[i].children) {
            const name = /seg-([a-g])/.exec(seg.className);
            if (name) seg.classList.toggle('is-on', lit.includes(name[1]));
          }
        }
      }
      // One steady build from nothing to about-to-go, `charge`, which
      // everything on the bomb follows; and at the very end a held breath,
      // `hush`, a breath drawn in: the swelling and shaking crest and roll
      // over, without a step, into a tightening; its light pulls back in, it
      // goes white and, for a beat, still. Bomb and countdown move as one.
      const charge = Math.pow(ease(p), WINDUP_CHARGE_CURVE);
      const breath = Math.max(0, Math.min(1, (hit.t - (total - hushMs(hit.ms))) / (hushMs(hit.ms) - stillMs(hit.ms))));
      const hush = breath * breath * breath * (breath * (breath * 6 - 15) + 10);     // no step in it, nor in its speed or acceleration
      // In that breath everything burning on it turns from its orange to the
      // lightning's blue, as the countdown does and in step with it: each
      // colour to the one as bright that is as blue as it was red.
      const tone = (r, g, b) => `${Math.round(r + (b - r) * hush)},${Math.round(g)},${Math.round(b + (r - b) * hush)}`;
      // In that breath its countdown goes white-hot (drawn over it, with the
      // bomb's light: see below). Its own digits are left just as they are
      // while that comes up over them, and are put out in one step once it is
      // fully there: fading them as well would be the change made twice over.
      // (Marked on the bomb itself, not on its countdown: that is a copy of the
      // game's, made afresh or put back as the game's is whenever the game's
      // changes, and a mark on it would be lost each time.)
      if (car && car.el) {
        if (hotDigits === undefined) {
          hotDigits = document.createElement('style');
          hotDigits.textContent = '.bsf-hot :empty:not(img){visibility:hidden !important}';
          document.head.appendChild(hotDigits);
        }
        const full = hush > 0.995 && !!(hit.strokes && hit.strokes.length) && !skipping.has('digits');
        if (full !== car.el.classList.contains('bsf-hot')) car.el.classList.toggle('bsf-hot', full);
      }
      // It breathes: slowly at first, quicker and deeper as it nears the end,
      // in sharply and out slowly, never quite the same twice.
      hit.blink += (dt * (1.1 + 4.2 * charge)) / 1000;
      const lung = hit.blink + 0.13 * Math.sin(hit.blink * 2.7 + 1);
      const throb = Math.pow(0.5 + 0.5 * Math.sin(lung * 6.283 + 0.9 * Math.sin(lung * 6.283)), 1.4);
      const clock = hit.world + hit.t * 0.12;          // the slowed clock, never quite stopping
      const speed = hit.riding && st.parade && dt > 0 ? (st.parade.step || 0) / dt : 0;   // the bomb's, px per ms on screen
      // (Everything drawn on the bomb shakes and swells with it: see `onBomb`.)
      const ride = { x: 0, y: 0, scale: 1 };
      if (car && car.img) {
        const swell = 1 + charge * charge * (0.15 + 0.09 * throb) + 0.02 * charge * throb;
        ride.scale = 1 + (swell - 1) * (1 - 1.3 * hush);
        const shiver = BOMB_SHIVER * (hit.bw || 250) * charge * charge * charge * (1 - hush);
        ride.x = (Math.sin(hit.t * 0.062) * 0.6 + Math.sin(hit.t * 0.097 + 1) * 0.4) * shiver * 0.3;     // (hardly at all sideways: it is travelling that way already)
        ride.y = (Math.sin(hit.t * 0.071 + 2) * 0.6 + Math.sin(hit.t * 0.109 + 3) * 0.4) * shiver;
        car.ride = ride;
        // (Put on the bomb now, in this same picture: left to the next time
        // the row is placed, the bomb would be a picture behind everything
        // drawn on it, which shakes and swells by these same amounts.)
        placeCar(st, car);
        // The heat in it, on the bomb's own picture, with a glow hugging its outline.
        // (On the picture alone: its countdown is left as it is, so that the
        // digits keep the colour they are given.)
        car.img.style.filter = skipping.has('glow') ? '' : `brightness(${(1 + 2.6 * charge * charge * (0.88 + 0.12 * throb) + 5 * hush).toFixed(2)}) ` +
          `saturate(${(1 + 0.8 * charge).toFixed(2)}) ` +
          `drop-shadow(0 0 ${(4 + 18 * charge).toFixed(1)}px rgba(${tone(255, 120 + 110 * charge, 60)},${(0.9 * charge).toFixed(2)}))`;
      }
      if (hit.bw) {
        const { bw, bh } = hit;
        const grow = charge * (1 - 0.75 * hush);
        const salt = hit.seed % 1000;
        const frac = (v) => v - Math.floor(v);
        const onBomb = () => {
          ctx.save();
          ctx.translate(hit.x + ride.x, hit.y + ride.y);
          ctx.scale(ride.scale, ride.scale);
          ctx.translate(-hit.x, -hit.y);
        };
        ctx.globalCompositeOperation = 'lighter';
        onBomb();
        // Its afterimage: bright as it is, it stays on the eye a moment, where
        // it was in the picture (not on the belt) a few hundredths of a second
        // ago. Held steady in frame it sits right on the bomb; where the
        // camera lets the bomb slip, it lags that much behind. Far from the
        // bomb, nothing of it is left to see.
        if (car && car.img) {
          if (hit.echoOf !== car.img) {
            hit.echoOf = car.img;
            const m = new DOMMatrixReadOnly(getComputedStyle(car.img).transform);
            hit.echo = { a: m.a, b: m.b, c: m.c, d: m.d, w: car.img.offsetWidth, h: car.img.offsetHeight };
            hit.seenAt = [];
          }
          const echo = hit.echo;
          const view = st.camNow ? seen(st.camNow, 0) : { z: 1, tx: 0, ty: 0 };
          const stamp = performance.now();
          const was = hit.seenAt;
          was.push({ at: stamp, x: view.tx + view.z * (hit.x + ride.x), y: view.ty + view.z * (hit.y + ride.y) });
          while (was.length > 2 && stamp - was[1].at > AFTERIMAGE_MS[AFTERIMAGE_MS.length - 1]) was.shift();
          const strength = 0.25 + 0.75 * charge;
          for (let k = AFTERIMAGE_MS.length - 1; k >= 0; k--) {
            // (Where it was that long ago: the last place noted before then.)
            let then = null;
            for (let n = was.length - 1; n >= 0 && !then; n--) if (stamp - was[n].at >= AFTERIMAGE_MS[k]) then = was[n];
            if (!then) continue;
            const x = (then.x - view.tx) / view.z;
            const y = (then.y - view.ty) / view.z;
            const off = Math.hypot(x - hit.x, y - hit.y);
            const near = 1 - off / (bw * AFTERIMAGE_REACH);
            if (near <= 0 || off < 0.3) continue;
            ctx.save();
            ctx.globalAlpha = 0.26 * (1 - (k + 1) / (AFTERIMAGE_MS.length + 1)) * strength * near;
            ctx.translate(x, y);
            ctx.transform(echo.a, echo.b, echo.c, echo.d, 0, 0);
            ctx.drawImage(car.img, -echo.w / 2, -echo.h / 2, echo.w, echo.h);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
        }
        // Its light on the belt under it.
        ctx.save();
        ctx.translate(hit.x, hit.base);
        ctx.scale(1, 0.26);
        const pool = bw * (0.6 + 1.3 * grow);
        const ground = ctx.createRadialGradient(0, 0, 0, 0, 0, pool);
        ground.addColorStop(0, `rgba(${tone(255, 160, 60)},${(0.5 * charge).toFixed(3)})`);
        ground.addColorStop(1, `rgba(${tone(255, 90, 20)},0)`);
        ctx.fillStyle = ground;
        ctx.fillRect(-pool, -pool, pool * 2, pool * 2);
        ctx.restore();
        // Light breaking out of it, in three layers one over another: broad
        // and dim at the back, narrower and brighter over that, and thin
        // white-hot needles on top. Each layer turns its own way and every
        // ray breathes at its own pace.
        const rays = (count, length, half, rgb, alpha, spin, layer) => {
          for (let i = 0; i < count; i++) {
            const own = frac(Math.sin(i * 12.9898 + salt + layer * 7.7) * 43758.5453);
            const angle = ((i + own * 0.8) / count) * 6.283 + spin * clock + 0.2 * Math.sin(clock * 0.003 * (1 + (i % 3)) + i * 2.4 + salt);
            const live = 0.5 + 0.5 * Math.sin(clock * 0.006 * (1 + (i % 4) * 0.37) + i * 1.7 + salt + layer);
            const len = length * (0.45 + 0.55 * live) * (0.6 + 0.8 * own);
            const wide = half * (0.55 + 0.45 * live);
            const ox = (own - 0.5) * bw * 0.5;            // from all along its length
            // Each fades to nothing before its tip, so none ends in an edge.
            const fade = ctx.createRadialGradient(hit.x + ox, hit.y, bh * 0.1, hit.x + ox, hit.y, len * 0.88);
            fade.addColorStop(0, `rgba(${rgb},${(alpha * (0.6 + 0.4 * live)).toFixed(3)})`);
            fade.addColorStop(0.5, `rgba(${rgb},${(alpha * 0.3 * (0.6 + 0.4 * live)).toFixed(3)})`);
            fade.addColorStop(1, `rgba(${rgb},0)`);
            ctx.fillStyle = fade;
            ctx.beginPath();
            ctx.moveTo(hit.x + ox, hit.y);
            ctx.lineTo(hit.x + ox + Math.cos(angle - wide) * len * 1.25, hit.y + Math.sin(angle - wide) * len * 0.9);
            ctx.lineTo(hit.x + ox + Math.cos(angle + wide) * len * 1.25, hit.y + Math.sin(angle + wide) * len * 0.9);
            ctx.fill();
          }
        };
        rays(9, bh * (1.2 + 4.2 * grow), 0.17, tone(255, 120, 30), 0.24 * charge, 0.00012, 1);
        rays(7, bh * (0.9 + 2.5 * grow), 0.075, tone(255, 200, 90), 0.44 * charge, -0.0002, 2);
        rays(11, bh * (0.6 + 1.4 * grow), 0.024, tone(255, 250, 230), 0.85 * charge, 0.00035, 3);
        // Its countdown, in the last breath, as bright as the lightning and
        // made as the lightning is: a white core with the deep blue edge
        // about it. Drawn here, over the red and the haze that lie on the
        // scene: the bomb's own digits are under those, and can be no whiter
        // than the bomb's highlights are. (Under the heat at its heart and
        // under the lightning, both of which come after. Measured once: the
        // strokes of the digits do not move on the bomb.)
        if (hush > 0.03 && hit.strokes && hit.strokes.length && !skipping.has('digits')) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.translate(hit.x, hit.y);
          ctx.lineJoin = 'round';
          // (The blue about them spread wide and falling away softly, in
          // rings laid one over another: a hard rim looks painted on.)
          for (const [reach, alpha] of WINDUP_BREATH_DIGIT_GLOW) {
            ctx.strokeStyle = `rgba(60,115,255,${(alpha * hush).toFixed(3)})`;
            for (const [shape, thick] of hit.strokes) {
              ctx.lineWidth = thick * reach;
              ctx.stroke(shape);
            }
          }
          ctx.fillStyle = `rgba(255,255,255,${hush.toFixed(3)})`;
          for (const [shape] of hit.strokes) ctx.fill(shape);
          ctx.restore();
        }
        // The heat at its heart: small and tight, not a haze.
        const heart = bh * (0.45 + 0.75 * charge) * (1 - 0.3 * hush);
        for (const [share, rgb, alpha] of [[1, tone(255, 130, 40), 0.34], [0.6, tone(255, 215, 110), 0.46], [0.3, tone(255, 255, 245), 0.62 * (0.8 + 0.2 * throb) + 0.4 * hush]]) {
          const glow = ctx.createRadialGradient(hit.x, hit.y, 0, hit.x, hit.y, heart * share);
          glow.addColorStop(0, `rgba(${rgb},${Math.min(1, alpha * charge).toFixed(3)})`);
          glow.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = glow;
          ctx.fillRect(hit.x - heart, hit.y - heart, heart * 2, heart * 2);
        }
        // A thin streak of light across it, fading out to both sides.
        const along = bw * (0.5 + 1.0 * grow);
        const streak = ctx.createLinearGradient(hit.x - along, 0, hit.x + along, 0);
        streak.addColorStop(0, `rgba(${tone(255, 240, 210)},0)`);
        streak.addColorStop(0.5, `rgba(${tone(255, 250, 235)},${(0.75 * charge).toFixed(3)})`);
        streak.addColorStop(1, `rgba(${tone(255, 240, 210)},0)`);
        ctx.fillStyle = streak;
        ctx.fillRect(hit.x - along, hit.y - (0.6 + 0.8 * charge), along * 2, 1.2 + 1.6 * charge);
        // Flecks drawn in towards it, one after another; all at once in the hush.
        let seed = hit.seed;
        const rnd = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        ctx.lineCap = 'round';
        for (let i = 0; i < 30; i++) {
          const angle = rnd() * Math.PI * 2;
          const phase = frac(clock / 420 + hit.t / 2600 + i * 0.618 + hush * 0.5);
          const from = bw * 0.45 + (130 + rnd() * 170) * (1 - phase) * (1 - 0.6 * hush);
          const len = 6 + 20 * phase;
          ctx.strokeStyle = `rgba(${tone(255, 190 + Math.round(60 * rnd()), 120)},${(phase * charge * 0.9).toFixed(3)})`;
          ctx.lineWidth = 1 + rnd() * 1.6;
          ctx.beginPath();
          ctx.moveTo(hit.x + Math.cos(angle) * from * 1.25, hit.y + Math.sin(angle) * from * 0.8);
          ctx.lineTo(hit.x + Math.cos(angle) * (from - len) * 1.25, hit.y + Math.sin(angle) * (from - len) * 0.8);
          ctx.stroke();
        }
        ctx.restore();
        // Sparks thrown off it (from where it is this instant). They live on the slowed clock, so as time
        // slows they hang in the air and drift.
        const tick = dt * st.slow;
        hit.sparkCarry += (dt / 1000) * 34 * charge * charge * (1 - hush);
        const drift = st.slow > 0.01 ? Math.max(-0.5, Math.min(0.5, (speed / st.slow) * 0.12)) : 0;      // carried along a little by the bomb's own movement
        while (hit.sparkCarry >= 1) {
          hit.sparkCarry -= 1;
          if (hit.sparks.length >= 90) continue;
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 4.2;
          const go = 0.2 + Math.random() * Math.random() * 0.9;
          hit.sparks.push({
            x: hit.x + ride.x + (Math.random() - 0.5) * bw * 0.7, y: hit.y + ride.y + (Math.random() - 0.5) * bh * 0.4,
            vx: Math.cos(angle) * go + drift, vy: Math.sin(angle) * go,
            age: 0, life: 320 + Math.random() * 520, size: 0.8 + Math.random() * 1.6, warm: 150 + Math.round(Math.random() * 100),
          });
        }
        for (let i = hit.sparks.length - 1; i >= 0; i--) {
          const sp = hit.sparks[i];
          sp.age += tick;
          if (sp.age >= sp.life) {
            hit.sparks.splice(i, 1);
            continue;
          }
          sp.vy += 0.0011 * tick;
          sp.x += sp.vx * tick;
          sp.y += sp.vy * tick;
          const left = 1 - sp.age / sp.life;
          ctx.strokeStyle = `rgba(${tone(255, Math.min(255, sp.warm + 50), sp.warm - 40)},${Math.min(1, left * 1.6).toFixed(3)})`;
          ctx.lineWidth = sp.size;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 11, sp.y - sp.vy * 11);
          ctx.stroke();
        }
        onBomb();
        // It is alive with it: small lightning, made the way lightning is. Each
        // bolt is a crooked channel with forks coming off it at shallow angles,
        // and has a life: it feels its way out from the bomb, forks first and
        // faint; the moment it arrives the whole channel flashes, the forks
        // die, and it flickers out. That life runs on the scene's own slowed
        // clock, so the slower time goes the more of it there is to see: at
        // full speed a bolt is one flash, in the last breath it can be watched
        // growing. Some jump off the bomb's surface; others are caught
        // circling it, a bolt from the bomb to each, carried round with it.
        const bolts = hit.bolts || (hit.bolts = []);
        // The bomb is a block with rounded edges, lying on its side: so long,
        // so tall, and as deep as it is tall. Its whole surface is one world
        // for the lightning to live in, flat to anything in it and without an
        // edge: a place in it is how far `round` the bomb and how far `along`
        // it, and going on along it carries over the end and back down the
        // other side. A bolt there goes wherever it likes; only afterwards is
        // each point of it put on the bomb, a little `up` off the surface (the
        // world has some height to it), and looked at from a little above.
        // What comes out on the far side shows only past the bomb's outline.
        const halfLong = bw * 0.46;
        const halfTall = bh * 0.42;
        const halfDeep = halfTall * 0.9;
        const girth = (halfTall + halfDeep) * 0.55;                // (about how far one radian round it is, on its surface)
        const push = (t, e) => Math.sign(t) * Math.pow(Math.abs(t), e);   // (a circle pushed out towards a square)
        const onBomb3 = (along, round, up) => {
          const over = Math.cos(along);
          const fat = Math.pow(Math.abs(over), 0.25) * up;           // (full girth nearly to the ends, then rounding in; past an end, it is the other side)
          const x = halfLong * Math.sin(along) * (Math.sin(along) < 0 ? LIGHTNING_LEFT : 1);
          // The underside of the bomb, where it lies on the belt, is a wall to
          // the lightning: its world stops short of it on both sides, and what
          // runs up against that edge is turned back the way it came, as off a
          // mirror. (`turn`: how far round it really is, from straight down.)
          let turn = (round + (over < 0 ? 3.14159265 : 0)) % 6.2831853;
          if (turn < 0) turn += 6.2831853;
          if (turn < LIGHTNING_FLOOR) turn = 2 * LIGHTNING_FLOOR - turn;
          else if (turn > 6.2831853 - LIGHTNING_FLOOR) turn = 2 * (6.2831853 - LIGHTNING_FLOOR) - turn;
          const y = fat * push(Math.cos(turn), 0.5) * halfTall;
          const z = fat * push(Math.sin(turn), 0.5) * halfDeep;
          return [x + z * 0.2, y * 0.93 - z * 0.37, z];          // (from the bomb's middle)
        };
        // The lightning keeps the scene's own time: it is as fast as lightning
        // is, and only the slow motion makes its growing something to watch.
        const pace = dt * windupSlow(hit.t, hit.ms);
        // How many there are is set, not left to chance: so many alive at
        // once, climbing all through the build-up and again through the
        // breath, where there are the most. Each has its length of life and is
        // gone at the end of it; a new one starts only when there are fewer
        // than there should be (one at a time, so they are not in step).
        // (Through the breath both the number of them and how close about the
        // bomb they are kept go steadily, from its first moment to the blast:
        // not by the easing into it, which is over well before the end.)
        const squeeze = Math.max(0, Math.min(1, (hit.t - (total - hushMs(hit.ms))) / hushMs(hit.ms)));
        const wanted = Math.round(LIGHTNING_MOST * (LIGHTNING_BUILD * Math.pow(charge, 1.4) + (1 - LIGHTNING_BUILD) * squeeze));
        hit.boltCarry = Math.min(LIGHTNING_LIFE_MS[0], (hit.boltCarry || 0) + pace);
        // (In the breath time all but stands still, and by its clock there
        // would not be time to start them all: there, a few more each picture regardless.)
        let extra = squeeze > 0 ? 8 : 0;
        while (bolts.length < wanted && (hit.boltCarry >= 0 || extra-- > 0)) {
          hit.boltCarry -= (LIGHTNING_LIFE_MS[0] / Math.max(4, wanted)) * (0.5 + Math.random());
          // Each has its power: most are slight, a few strong. The strong are
          // thicker, quicker, run further round the bomb and fork more.
          const power = Math.pow(Math.random(), 2.2);
          const made = { shape: boltShape(power, 1 - Math.max(0, Math.min(1, (wanted - LIGHTNING_FINE) / (LIGHTNING_COARSE - LIGHTNING_FINE)))), power, q: 0, life: (LIGHTNING_LIFE_MS[0] + Math.random() * (LIGHTNING_LIFE_MS[1] - LIGHTNING_LIFE_MS[0])) * (1.35 - 0.75 * power), flick: Math.random() * 100 };
          if (Math.random() >= LIGHTNING_LEAPS) {
            // (On the bomb's surface: round its length, or round its middle.)
            // (In the bomb's surface: starting anywhere on it, heading any way, so long, so far off it.)
            made.orbiter = {
              own: Math.random(), along: Math.asin(Math.random() * 2 - 1), round: Math.random() * 6.283, way: Math.random() * 6.283,
              long: bw * (0.22 + 0.85 * power) * (0.8 + Math.random() * 0.4), rise: Math.random(),
            };
          } else {
            // (From anywhere round the near face but its bottom edge.)
            const at = 1.5708 + LIGHTNING_FLOOR + Math.random() * (6.283 - 2 * LIGHTNING_FLOOR);
            const lean = at + (Math.random() - 0.5) * 1.5;
            const far = bw * (0.05 + 0.2 * power) * (0.6 + 0.4 * charge);
            made.at = at;
            made.reach = [Math.cos(lean) * far, Math.sin(lean) * far];
          }
          made.q = Math.random() * Math.min(1, pace / made.life);     // (so that those started in one picture are not in step)
          bolts.push(made);
        }
        // Each grows on: its end reaching out, its base letting go behind it,
        // until what is left of it has run out.
        // (Should there be more than are wanted, the oldest hurry to their ends.)
        let over = bolts.length - wanted;
        for (const b of bolts) {
          if (b.last) {
            b.done = true;
            continue;
          }
          b.q += (pace / b.life) * (over-- > 0 ? 3 : 1);
          if (b.q > 1 + LIGHTNING_TAIL) {
            // (Its whole life gone by between two pictures, at speed: it is still seen, the once, as a flash.)
            if (b.seen) b.done = true;
            else Object.assign(b, { q: 0.8 + Math.random() * 0.4, last: true, done: false });
          } else b.done = false;
          b.seen = true;
        }
        // (Nothing to draw if it is left out, or the bomb is out of the picture.)
        if (!skipping.has('bolts') && hit.x > -bw && hit.x < fx.w + bw && hit.y > -bh * 2 && hit.y < fx.h + bh * 2) {
          // Drawing it is kept cheap, however much of it there is. Where every
          // point of a bolt lies on the bomb is worked out once, when it is
          // first drawn, and kept. And the lines are not stroked one by one:
          // each goes into one of a few paths, by how thick and how bright it
          // is (to the nearest of a handful of each) and by which side of the
          // bomb it is on, and each of those is stroked once.
          const WIDE = [0.45, 0.8, 1.3, 2, 2.9];
          const LIT = [0.4, 0.7, 1];
          const paths = [[], []];                      // (far side, near side)
          const crowded = bolts.length > LIGHTNING_COARSE * 0.6;
          const dots = [null, null];
          // (Behind the bomb, and within its outline: hidden by it.)
          const inL = -halfLong * LIGHTNING_LEFT + halfTall * 0.2;
          const inR = halfLong - halfTall * 0.2;
          const inY = halfTall * 0.8;
          const behind = (px, py, pz) => pz < 0 && px > inL && px < inR && py > -inY && py < inY;
          const laid = (b) => {
            let place;
            if (b.orbiter) {
              // (Its own flat shape, laid into the bomb's surface where it is and the way it heads.)
              const o = b.orbiter;
              const cw = Math.cos(o.way) * o.long;
              const sw = Math.sin(o.way) * o.long;
              // (`deep`: how deep the layer it runs in is. Each point is kept at both depths, the deep and the shallow.)
              place = (u, v, deep) => onBomb3(o.along + (u * cw - v * sw) / halfLong, o.round + (u * sw + v * cw) / girth, LIGHTNING_HOVER + deep * (o.rise + 0.3 * Math.sin(u * 9 + v * 13 + b.flick)));
            } else {
              // (These leap off the near face.)
              const x0 = Math.cos(b.at) * bw * 0.44;
              const y0 = Math.sin(b.at) * bh * 0.36;
              const [dx, dy] = b.reach;
              place = (u, v) => [x0 + dx * u - dy * v, y0 + dy * u + dx * v, 1];
            }
            // (A line all of which is behind the bomb is never seen: it is
            // found out here, the once, and nothing more is done with it.)
            const line = (from, more) => {
              const pts = new Float32Array(from.length * 3);
              const low = b.orbiter ? new Float32Array(from.length * 3) : pts;
              let shows = false;
              from.forEach(([u, v], k) => {
                const at = place(u, v, LIGHTNING_HEIGHT[0]);
                pts.set(at, k * 3);
                if (low !== pts) low.set(place(u, v, LIGHTNING_HEIGHT[1]), k * 3);
                if (!behind(at[0], at[1], at[2])) shows = true;
              });
              return shows ? { pts, low, n: from.length, ...more } : null;
            };
            return [line(b.shape.main, { root: 0, span: 1, weight: 1, tail: LIGHTNING_TAIL }), ...b.shape.forks.map((f) => line(f.pts, { root: f.root, span: f.span, weight: f.weight, tail: LIGHTNING_TAIL * 0.7 }))].filter(Boolean);
          };
          // Its strength over its life: slight as it starts, swelling, then
          // thinning away again as it runs out.
          const swell = (f) => Math.pow(Math.sin(3.1416 * Math.max(0, Math.min(1, f))), 0.6);
          // It goes forward the way lightning does: not gliding, but a
          // stretch at a time, each one darting out and then a wait.
          const stepped = (f, steps) => {
            const x = f * steps;
            const k = Math.floor(x);
            return (k + Math.min(1, (x - k) / LIGHTNING_SNAP)) / steps;
          };
          const cx = hit.x;
          const cy = hit.y;
          const dim = 0.4 + 0.6 * charge;
          for (const b of bolts) {
            if (b.done) continue;
            const lines = b.lines || (b.lines = laid(b));
            const shimmer = dim * (0.8 + 0.2 * Math.sin(b.q * 23 + b.flick));
            const thick = 0.35 + 2.1 * b.power;
            // A tree of it, always on the move: the channel grows at its end
            // while its base recedes; a fork sets off as the end passes its
            // root, grows out on its own (a slighter thing, with a life of its
            // own), and then its own base lets go, so it breaks off and dies
            // away at its tip.
            for (const line of lines) {
              const since = b.q - line.root;
              if (since <= 0) continue;
              const steps = line.n - 1;
              const upTo = Math.min(1, stepped(since / line.span, steps));
              const from = Math.max(0, stepped((since - line.tail) / line.span, steps));
              if (upTo <= from) continue;
              const own = swell(since / (line.span + line.tail));
              const alpha = shimmer * (0.35 + 0.75 * own) * (0.6 + 0.4 * line.weight);
              if (alpha < 0.06) continue;
              const width = 0.25 + thick * line.weight * own;
              const slot = (width < 0.62 ? 0 : width < 1.05 ? 1 : width < 1.65 ? 2 : width < 2.45 ? 3 : 4) * 3 + (alpha < 0.55 ? 0 : alpha < 0.85 ? 1 : 2);
              const { pts, low } = line;
              let side = -1;
              let path = null;
              let x = 0;
              let y = 0;
              const put = (f) => {
                const k = Math.min(steps - 1, Math.floor(f));
                const t = f - k;
                const i = k * 3;
                // (Between the deep layer and the shallow one, by how far through the breath it is.)
                const ax = pts[i] + (low[i] - pts[i]) * squeeze;
                const ay = pts[i + 1] + (low[i + 1] - pts[i + 1]) * squeeze;
                x = cx + ax + (pts[i + 3] + (low[i + 3] - pts[i + 3]) * squeeze - ax) * t;
                y = cy + ay + (pts[i + 4] + (low[i + 4] - pts[i + 4]) * squeeze - ay) * t;
                const now = pts[i + 2] + (pts[i + 5] - pts[i + 2]) * t >= 0 ? 1 : behind(x - cx, y - cy, -1) ? 2 : 0;
                if (now === side) {
                  if (now < 2) path.lineTo(x, y);
                } else if (now === 2) side = 2;                  // (gone behind the bomb: nothing is drawn of it there)
                else {
                  side = now;
                  path = paths[now][slot] || (paths[now][slot] = new Path2D());
                  path.moveTo(x, y);
                }
              };
              const lo = from * steps;
              const hi = upTo * steps;
              put(lo);
              for (let k = Math.floor(lo) + 1; k < hi; k++) put(k);
              put(hi);
              if (upTo < 1 && side < 2 && (!crowded || line.weight === 1)) {
                // (The end that is feeling its way is the brightest thing on it.
                // In a crowd, only the ends of the channels themselves.)
                const dot = dots[side] || (dots[side] = new Path2D());
                const r = 0.35 + 1.2 * b.power * line.weight;
                dot.moveTo(x + r, y);
                dot.arc(x, y, r, 0, 6.283);
              }
            }
          }
          // (In a crowd the corners and ends are left square, which is far
          // quicker to draw and cannot be told apart at that density.)
          ctx.lineJoin = crowded ? 'bevel' : 'round';
          ctx.lineCap = crowded ? 'butt' : 'round';
          const paint = (side) => {
            paths[side].forEach((path, slot) => {
              const width = WIDE[Math.floor(slot / 3)];
              const alpha = LIT[slot % 3];
              if (renderLevel >= 2 || slot < (crowded ? 9 : 3) || (crowded && side === 0)) {
                // (Coarsest, and for the finest twigs: one stroke for glow and core together.)
                ctx.strokeStyle = `rgba(150,190,255,${alpha})`;
                ctx.lineWidth = width * 1.5;
                ctx.stroke(path);
                return;
              }
              // (A deep blue edge to it: so that it shows against the bomb, which is all but white by the end.)
              ctx.strokeStyle = `rgba(60,115,255,${alpha * 0.75})`;
              ctx.lineWidth = width * 3.2;
              ctx.stroke(path);
              ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
              ctx.lineWidth = width;
              ctx.stroke(path);
            });
            if (dots[side]) {
              ctx.fillStyle = 'rgba(255,255,255,0.9)';
              ctx.fill(dots[side]);
            }
          };
          // (The far side: dimmer, and hidden wherever the bomb is in front of it.)
          ctx.save();
          ctx.beginPath();
          ctx.rect(hit.x - bw * 3, hit.y - bh * 4, bw * 6, bh * 8);
          ctx.roundRect(hit.x - halfLong * LIGHTNING_LEFT, hit.y - halfTall, halfLong * (1 + LIGHTNING_LEFT), halfTall * 2, halfTall * 0.45);
          ctx.clip('evenodd');
          ctx.globalAlpha = 0.6;
          paint(0);
          ctx.restore();
          paint(1);
        }
        if (bolts.some((b) => b.done)) {
          hit.bolts = bolts.filter((b) => !b.done);
        }
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
      }
      if (hit.t >= total) Object.assign(hit, { phase: 'impact', t: 0, frame: -1 });
      return;
    }
    if (hit.phase === 'impact') {
      const held = { f1: 0, f2: 1, f3: 2, f4: 3, f5: 4 }[hold];
      if (held !== undefined) hit.t = Math.min(hit.t, held * IMPACT_FRAME_MS + 1);
      const frame = Math.floor(hit.t / IMPACT_FRAME_MS);
      if (frame < 5) {
        st.slow = 0;
        st.fxZoom = hit.zoom + WINDUP_BREATH_ZOOM + 0.05;
        if (frame !== hit.frame) {
          hit.frame = frame;
          if (!calmImpacts) {
            // One hard jump of the window per frame, each in a new direction.
            const angle = Math.random() * Math.PI * 2;
            st.shake = Object.assign(st.shake || {}, { hold: true, hx: Math.cos(angle), hy: Math.sin(angle) });
          }
        }
        drawImpactFrame(st, ctx, hit, w, h, frame);
        if (fx.impact && fx.impact.ctx === ctx) spareBar(ctx, st, fx.impact.dpr, 0);     // (the drawing, too, keeps off the bar)
        return;
      }
      // The blast itself: the bomb is gone, the explosion starts where it was,
      // and the shake lets go.
      st.impactFilter = '';
      if (hit.riding && st.parade) {
        const gone = st.parade.cars.find((car) => Math.abs(car.x - hit.carX) < st.parade.spacing / 2);
        if (gone) gone.el.style.opacity = '0';
        coolBomb(hit.car);
      }
      fx.list.push({
        vx: 0,
        x: hit.x,
        y: hit.base + hit.height * BIG_BOOM_BELOW - hit.height / 2,   // its centre: it stands where the bomb did
        age: 0,
        life: BOOM_PLAY_MS[0] + Math.random() * (BOOM_PLAY_MS[1] - BOOM_PLAY_MS[0]),
        width: (hit.height * boom.w) / boom.h,
        rate: 1 + (SMALL_BLAST_FAST - 1) * (1 - (hit.power === undefined ? 1 : hit.power)),
        behind: Math.random() < BIG_BOOM_BEHIND,           // standing on the belt's top edge, behind it and the bombs
      });
      // The bomb was moving: the foot of its smoke keeps some of that, and the
      // explosion a very little.
      const scale = Math.sqrt((w * h) / (640 * 440));
      const moving = hit.riding && st.parade ? st.parade.target || 0 : 0;
      const carry = Math.max(-AFTER_CARRY_MAX * scale, Math.min(AFTER_CARRY_MAX * scale, moving * AFTER_CARRY));
      const blast = fx.list[fx.list.length - 1];
      blast.after = startAftermath(fx, hit, w, h, carry);
      addChar(st, fx, hit, blast.after);
      blast.vx = carry * BOOM_CARRY;
      // Where it will tear open, and when: here and there over the fireball, the last of them near its end.
      blast.holes = Array.from({ length: BOOM_HOLES }, (_, i) => ({
        start: BOOM_TEAR_FROM + (BOOM_GONE_BY - 0.3 - BOOM_TEAR_FROM) * Math.pow((i + Math.random() * 0.8) / BOOM_HOLES, 0.85),
        span: 0.26, u: 0.5 + (Math.random() + Math.random() - 1) * 0.3, v: 0.1 + Math.random() * 0.72,
        size: 0.17 + Math.random() * 0.13, rot: Math.random() * 6.283, sprite: Math.floor(Math.random() * 5), open: false,
      }));
      // Its smoke ends up under the top: more hangs there for a while, most of it above the blast.
      st.smokeSurge = Math.min(AFTER_TOP_SMOKE * 1.5, (st.smokeSurge || 0) + AFTER_TOP_SMOKE * (AFTER_SHORT + (1 - AFTER_SHORT) * (hit.power === undefined ? 1 : hit.power)));
      st.smokeAt = hit.x / w;
      st.smokeGustAge = 0;
      st.smokeGustPower = AFTER_SHORT + (1 - AFTER_SHORT) * (hit.power === undefined ? 1 : hit.power);
      // (A shake still under way is restarted, keeping the window's true place.)
      st.shake = Object.assign(st.shake || {}, { hold: false, age: 0, a: Math.random() * 6.28, b: Math.random() * 6.28 });
      Object.assign(hit, { phase: 'release', t: 0 });
    }
    // Release: time snaps back (a little fast at first), a white flash dies
    // away and a shockwave ring runs outwards.
    if (hold === 'release') hit.t = Math.min(hit.t, RELEASE_MS * 0.25);
    const p = Math.min(1, hit.t / RELEASE_MS);
    st.slow = 1 + (RELEASE_FAST - 1) * (1 - p);
    st.fxZoom = 1;
    const flash = Math.max(0, 1 - p / 0.35) * (calmImpacts ? 0.25 : 0.85);
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    drawShockwave(ctx, hit, p, reach);
    if (hit.t >= RELEASE_MS) {
      Object.assign(hit, { phase: 'idle', t: 0, wait: wait() });
      st.slow = 1;
      st.fxZoom = 1;
      st.cam = null;
      fx.impact.canvas.style.display = 'none';
    }
  }
  function updateFx(st, dt) {
    updateShake(st, dt);
    // Fetched as soon as farming starts, so it is ready by the time a MAX mode is.
    if (st.farming && boom.state === 'idle') loadBoom();
    const booms = st.farming && BOOMS_AT(st.speed);
    // The colour wash fades in and out over the same time as the other fades.
    const tintTarget = st.farming ? TINT_AT(st.speed) : 0;
    const tintStep = Math.min(dt, 100) / TINT_FADE_MS;
    st.tint = st.tint < tintTarget ? Math.min(tintTarget, st.tint + tintStep) : Math.max(tintTarget, st.tint - tintStep);
    // Fire, sparks and smoke belong to every MAX mode and fade the same way.
    const heatTarget = st.farming && st.speed >= STATIONARY_FROM ? 1 : 0;
    st.heat = Math.max(0, Math.min(1, st.heat + ((heatTarget ? 1 : -1) * Math.min(dt, 34)) / EASE_MS));
    st.heatFor = heatTarget ? st.heatFor + Math.min(dt, 100) : 0;
    if (!booms) {
      resetHit(st);
      // Leaving the MAX modes clears the explosions at once rather than letting
      // the last few play out.
      if (st.fx) {
        st.fx.list.length = 0;
        st.fx.after = null;
      }
    }
    if (!booms && st.tint <= 0 && st.heat <= 0) {
      lowerBar(st);
      if (st.promoted) {
        for (const el of st.promoted) el.style.willChange = '';
        st.promoted = null;
      }
      if (st.fx && st.fx.canvas.style.display !== 'none') {
        st.fx.list.length = 0;
        st.fx.after = null;
        for (const row of [st.fx.frontFire, st.fx.nearFire, st.fx.backFire]) {
          row.fires.length = 0;
          row.carry = 0;
        }
        if (st.fx.back) {
          st.fx.back.canvas.style.display = 'none';
          if (st.fx.walled) {
            st.fx.walled.style.backgroundClip = '';
            st.fx.walled = null;
          }
          if (st.fx.back.upper) st.fx.back.upper.style.display = 'none';
        }
        st.fx.sparks.length = 0;
        st.fx.sparkCarry = 0;
        st.fx.canvas.style.display = 'none';
        if (st.fx.front) st.fx.front.canvas.style.display = 'none';
        if (st.fx.nearest) st.fx.nearest.canvas.style.display = 'none';
      }
      // What a blast has left on the wall is still there with everything else
      // gone, and goes on fading at its own pace.
      if (st.fx && st.fx.back && st.fx.chars && st.fx.chars.length) {
        drawChars(st, st.fx, st.fx.back, Math.min(dt, 100));
        return true;
      }
      if (st.fx && st.fx.char && st.fx.char.shown) drawChars(st, st.fx, st.fx.back, 0);     // (the last of it gone: put away)
      return !!st.shake;        // a shake under way still has to be finished
    }
    const fx = ensureFx(st);
    if (!fx) return false;
    const { canvas, ctx, list } = fx;
    // Cover the whole of the window's contents, top bar included (the smoke
    // layer lies over this one).
    const floor = canvas.parentElement;
    const topbar = floor.querySelector('.bos-bombsquad-topbar');
    const top = topbar ? topbar.offsetHeight : 0;
    if (BAR_ON_TOP && topbar) raiseBar(st, topbar);
    const w = floor.clientWidth;
    const h = floor.clientHeight;
    const dpr = resFor(w, h, RES_SHARP_PX);
    if (fx.w !== w || fx.h !== h || fx.top !== top || fx.dpr !== dpr) {
      Object.assign(fx, { w, h, top, dpr });
      canvas.style.top = '0px';
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    canvas.style.display = '';
    if (boom.state === 'idle') loadBoom();

    // The staged explosion (wind-up, impact frames, release). Everything drawn
    // after this runs on the window's slowed clock.
    st.still = false;
    st.breathIn = 0;
    st.vignette = false;
    runHit(st, fx, w, h, dt, booms && boom.state === 'ready');
    fx.stillN = st.still ? (fx.stillN || 0) + 1 : 0;
    const fdt = dt * st.slow;

    unclip(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    showOnly(ctx, st, 0);
    if (st.tint > 0) {
      // (The top bar is washed like everything else.)
      ctx.fillStyle = `rgba(${TINT_COLOR}, ${(TINT_ALPHA * st.tint).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    let back = null;
    let frontFire = null;
    // The fire along the bottom and the sparks rising from it are nearer the
    // lens than anything else. While the camera is in close they go on a
    // layer of their own, which can then move (and blur) by itself.
    // (Two layers: some of it is nearer the lens than the rest.)
    const near = st.camNow ? ensureFront(fx, 'front', st, w, h, dpr) : ctx;
    const nearest = st.camNow ? ensureFront(fx, 'nearest', st, w, h, dpr) : ctx;
    if (!st.camNow && fx.front && fx.front.canvas.style.display !== 'none') {
      fx.front.canvas.style.display = 'none';
      if (fx.nearest) fx.nearest.canvas.style.display = 'none';
    }
    // Fire, in two rows: one along the bottom edge in front of everything, and
    // one behind the belt and the bombs, standing on the belt's top edge. The
    // explosions come between the two.
    if (boom.fire) {
      // Sized by the play area like the explosions, and as many as keep the
      // row equally covered at any size.
      const fireScale = Math.sqrt((w * h) / FIRE_REF_AREA) * (tintTarget >= 1 ? FIRE_BIGGER_AT_PLUS_MINUS : 1);
      const wanted = Math.max(4, (FIRE_ACTIVE * w) / (520 * fireScale));
      const strength = ease(st.heat);
      frontFire = () => {
        if (skipping.has('front')) return;
        runFireRow(fx.frontFire, near, w, h, fireScale, wanted * (1 - NEAR_SHARE), fdt, !!heatTarget, strength);
        runFireRow(fx.nearFire, nearest, w, h, fireScale, wanted * NEAR_SHARE, fdt, !!heatTarget, strength);
      };
      back = ensureBackFire(st, fx);
      // The wall's top edge is where the belt area's own dark edge ends, and
      // nowhere else, with the camera out or in. (The game paints the wall's
      // picture under that dark edge as well, where a hairline of it shows
      // through, lighter than either side: here it stops at the edge.)
      if (back && fx.walled !== back.canvas.parentElement) {
        if (fx.walled) fx.walled.style.backgroundClip = '';
        fx.walled = back.canvas.parentElement;
        fx.walled.style.backgroundClip = 'padding-box';
      }
      if (back) {
        // (Both layers are measured from the top of the window: see ensureBackFire.)
        const ground = back.upperH + back.h;
        back.whole = !!st.depth;
        unclip(back.ctx);
        back.ctx.setTransform(back.dpr, 0, 0, back.dpr, (back.pad || 0) * back.dpr, 0);
        back.ctx.clearRect(-(back.pad || 0), 0, back.w + (back.pad || 0) * 2, ground);
        if (back.whole) showOnly(back.ctx, st, DEPTH_BACK_PX, back.left, 0);
        else {
          // (Only the part in the belt area can be seen.)
          back.ctx.save();
          back.ctx.beginPath();
          back.ctx.rect(0, back.upperH - 2, back.w, back.h + 2);
          back.ctx.clip();
          clipped.add(back.ctx);
        }
        // (Where it takes over from the piece above: see ensureBackFire.)
        const cut = back.whole ? '' : `inset(${back.upperH}px 0 0 0)`;
        if (back.cut !== cut) back.canvas.style.clipPath = back.cut = cut;
        runFireRow(fx.backFire, back.ctx, back.w, ground, fireScale, wanted, fdt, !!heatTarget, strength);
        drawAfterSmoke(fx, back.ctx, back.left, ground);
        drawChars(st, fx, back, fdt);
        if (!back.whole) {
          // The same flames again, continued above the belt area.
          unclip(back.upperCtx);
          back.upperCtx.setTransform(back.dpr, 0, 0, back.dpr, 0, 0);
          back.upperCtx.clearRect(0, 0, back.w, back.upperH);
          runFireRow(fx.backFire, back.upperCtx, back.w, ground, fireScale, wanted, fdt, false, strength, true);
          drawAfterSmoke(fx, back.upperCtx, back.left, ground);
        }
      }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      e.age += fdt * (e.rate || 1);
      if (e.vx) {
        e.x += e.vx * fdt;
        e.vx *= Math.exp(-fdt / AFTER_CARRY_MS);
      }
      // The game's animation, played from its start at its own speed, then
      // more and more slowly towards its end, fading out over that long tail.
      const u = e.age / (e.life * BOOM_STRETCH);
      if (u >= 1) {
        list.splice(i, 1);
        continue;
      }
      const t = 1 - Math.pow(1 - u, BOOM_STRETCH);
      let index = 0;
      const at = (t * e.life) % boom.total;
      while (index < boom.ends.length - 1 && boom.ends[index] <= at) index++;
      const height = (e.width * boom.h) / boom.w;
      // The staged blast is eaten away (see tornFrame), thinning as the
      // holes spread; the others fade over the second half of the animation
      // (which the slowing makes most of their time on screen).
      if (e.holes && t >= BOOM_GONE_BY) {
        list.splice(i, 1);
        continue;
      }
      const left = e.holes ? Math.min(1, (BOOM_GONE_BY - t) / 0.34) : Math.min(1, (1 - t) / 0.5);
      const alpha = left * left * (3 - 2 * left);
      const frame = tornFrame(boom, index, e, t);
      if (e.holes && e.after) {
        // In each hole as it opens: a puff of the smoke the fire there has turned into.
        const k = e.after.k;
        for (const hole of e.holes) {
          if (t <= hole.start) break;
          if (hole.open) continue;
          hole.open = true;
          e.after.puffs.push({
            x: e.x - e.width / 2 + hole.u * e.width, y: e.y - height / 2 + hole.v * height,
            vx: (hole.u - 0.5) * 0.02 * k, carry: e.vx || 0, vy: -0.012 * k, climb: (0.05 + Math.random() * 0.05) * k,
            rot: hole.rot, spin: (Math.random() - 0.5) * 0.0007, size: hole.size * e.width * 1.15,
            born: e.after.age, lean: (Math.random() - 0.5) * 0.02 * k, torn: true,
            life: (AFTER_SMOKE_MS[0] + Math.random() * (AFTER_SMOKE_MS[1] - AFTER_SMOKE_MS[0])) * 0.85,
            sprite: hole.sprite, sway: Math.random() * 6.283,
          });
        }
      }
      if (e.behind && back) {
        // On the back row's two layers (which meet at the top of the belt
        // area), over its flames, rising from just below the belt's top edge.
        const x = e.x - back.left - e.width / 2;
        const ground = back.upperH + back.h;
        for (const bctx of back.whole ? [back.ctx] : [back.ctx, back.upperCtx]) {
          bctx.globalAlpha = alpha;
          bctx.drawImage(frame, x, ground + height * BIG_BOOM_BELOW - height, e.width, height);
          bctx.globalAlpha = 1;
        }
        continue;
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
      ctx.drawImage(frame, e.x - e.width / 2, e.y - height / 2, e.width, height);
      ctx.globalAlpha = 1;
    }
    // What the staged blasts have left behind: light and smoke here, between
    // the two rows of fire; the flying pieces over everything.
    fx.smokeBehind = !!back;            // (its smoke went on the back layers, under the explosions)
    const beltStep = st.parade ? st.parade.step || 0 : 0;
    runAftermath(fx, ctx, fdt, beltStep, false);
    if (frontFire) frontFire();
    runAftermath(fx, ctx, fdt, beltStep, true);
    // Sparks: born along the bottom edge, they rise, drift and flicker, slow down
    // and burn out. New ones only appear while a MAX mode is on; the ones
    // already flying fade with the fire. Each is at a distance of its own,
    // somewhere among the flames, and is seen from the camera accordingly;
    // and the smaller it is, the faster the hot air carries it (and the
    // sooner it is burnt up).
    const sparks = fx.sparks;
    const lift = (size) => Math.max(0.7, Math.min(3.2, Math.sqrt(SPARK_USUAL_PX / size)));
    if (heatTarget && st.heatFor >= SPARKS_AFTER_MS) {
      fx.sparkCarry += (SPARKS_PER_SEC * (w / 640) * fdt) / 1000;
      while (fx.sparkCarry >= 1) {
        fx.sparkCarry -= 1;
        if (sparks.length >= SPARKS_MAX) continue;
        const size = 1.2 + Math.random() * 2.2;
        sparks.push({
          x: Math.random() * w,
          y: h + 2,
          vx: (Math.random() - 0.5) * 90,
          vy: -(0.35 + Math.random() * 0.75) * h * lift(size),   // px per second: most of the height in about a second
          wobble: Math.random() * Math.PI * 2,
          d: SPARK_DEPTH_PX[0] + Math.random() * (SPARK_DEPTH_PX[1] - SPARK_DEPTH_PX[0]),
          size,
          // (The smaller of these too want the camera a little way in.)
          from: size < SPARK_FAR_PX ? 0.01 + 0.09 * ((SPARK_FAR_PX - size) / (SPARK_FAR_PX - 1.2)) : undefined,
          age: 0,
          life: 700 + Math.random() * 1100,
        });
      }
    }
    // The smallest of them cannot be made out from where the game is played.
    // With the camera in they can: the bigger of them first, the finest only
    // right up close. (They are there only while the camera is.)
    const cam = st.camNow;
    const closeness = cam ? Math.min(1, Math.pow((cam.u || 0) * CAM_NEAR_PX, 1 / CAM_APPROACH)) : 0;
    if (cam && heatTarget && SPARKS_TINY > 0) {
      const most = Math.round(SPARKS_TINY * (w / 640));
      let tiny = fx.tinyCount || 0;
      // (A good many at once when the camera sets out, then as fast as they burn up.)
      fx.tinyCarry = fx.tinyWas ? (fx.tinyCarry || 0) + (most * fdt) / 900 : most * 0.7;
      fx.tinyWas = true;
      while (fx.tinyCarry >= 1 && tiny < most) {
        fx.tinyCarry -= 1;
        tiny++;
        const size = SPARK_TINY_PX[0] + Math.random() * Math.random() * (SPARK_TINY_PX[1] - SPARK_TINY_PX[0]);
        const life = (500 + Math.random() * 900) * (0.45 + 0.55 * (size / SPARK_TINY_PX[1]));
        sparks.push({
          x: Math.random() * w,
          y: h * (0.3 + 0.72 * Math.random()),
          vx: (Math.random() - 0.5) * 120,
          vy: -(0.3 + Math.random() * 0.5) * h * lift(size),
          wobble: Math.random() * Math.PI * 2,
          d: SPARK_DEPTH_PX[0] * 0.3 + Math.random() * (SPARK_DEPTH_PX[1] - SPARK_DEPTH_PX[0] * 0.3),
          size,
          tiny: true,
          // (How close the camera has to be before this one shows.)
          from: 0.05 + 0.7 * (1 - (size - SPARK_TINY_PX[0]) / (SPARK_TINY_PX[1] - SPARK_TINY_PX[0])),
          age: Math.random() * life * 0.3,
          life,
        });
      }
      if (fx.tinyCarry > 3) fx.tinyCarry = 3;
    } else if (!cam) {
      fx.tinyWas = false;
    }
    if (sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      near.globalCompositeOperation = 'lighter';
      nearest.globalCompositeOperation = 'lighter';
      const seconds = fdt / 1000;
      // The three layers they may be drawn on, nearest the lens last.
      const subject = cam && seen(cam, 0);
      const front = cam && seen(cam, DEPTH_FRONT_PX);
      const lens = cam && seen(cam, DEPTH_NEAR_PX);
      let tiny = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.age += fdt;
        const t = p.age / p.life;
        if (t >= 1 || p.y < -4 || (p.tiny && !cam)) {
          sparks.splice(i, 1);
          continue;
        }
        if (p.tiny) tiny++;
        p.wobble += seconds * 7;
        p.vy *= 1 - 0.6 * seconds;                         // air drag: they slow as they climb
        p.x += (p.vx + Math.sin(p.wobble) * 35) * seconds;
        p.y += p.vy * seconds;
        let glow = (1 - t) * (0.75 + 0.25 * Math.sin(p.wobble * 3)) * Math.min(1, st.heat * 2);
        if (p.from !== undefined) {
          glow *= Math.max(0, Math.min(1, (closeness - p.from) / (p.tiny ? 0.22 : 0.1))) * (p.tiny ? Math.min(1, t * 8) : 1);
          if (glow <= 0.01) continue;
        }
        let on = ctx;
        let x = p.x;
        let y = p.y;
        let k = 1;
        if (cam) {
          // Seen at its own distance, on whichever layer is nearest that.
          const view = seen(cam, p.d);
          const base = p.d < (DEPTH_FRONT_PX + DEPTH_NEAR_PX) / 2 ? lens : p.d < DEPTH_FRONT_PX / 2 ? front : subject;
          on = base === lens ? nearest : base === front ? near : ctx;
          x = (view.tx + view.z * p.x - base.tx) / base.z;
          y = (view.ty + view.z * p.y - base.ty) / base.z;
          k = view.z / base.z;
        }
        // White-hot at first, cooling through yellow to orange-red.
        const green = Math.round(235 - 150 * t);
        const blue = Math.round(170 * (1 - t) * (1 - t));
        on.fillStyle = `rgba(255, ${green}, ${blue}, ${Math.max(0, glow).toFixed(3)})`;
        const size = p.size * (1 - 0.5 * t) * k;
        // A short streak along the direction of travel.
        on.fillRect(x - size / 2, y - size / 2, size, size * 2.2);
      }
      fx.tinyCount = tiny;
    } else {
      fx.tinyCount = 0;
    }
    ctx.globalCompositeOperation = 'source-over';
    near.globalCompositeOperation = 'source-over';
    nearest.globalCompositeOperation = 'source-over';
    spareBar(ctx, st, dpr, 0, 0, 0, false, st.tint > 0 ? Math.min(1, TINT_ALPHA * st.tint) : 0);
    if (near !== ctx) {
      spareBar(near, st, fx.front.dpr, DEPTH_FRONT_PX);
      spareBomb(near, st, fx.front.dpr, DEPTH_FRONT_PX);
    }
    if (nearest !== ctx && nearest !== near) {
      spareBar(nearest, st, fx.nearest.dpr, DEPTH_NEAR_PX);
      spareBomb(nearest, st, fx.nearest.dpr, DEPTH_NEAR_PX);
    }
    if (back && !back.whole) spareBar(back.upperCtx, st, back.dpr, 0, back.left, 0, true);
    return true;
  }

  // See QUALITY_STEPS. Judged a second and a half at a time.
  const pace = { since: 0, n: 0, raw: 0, work: 0, screen: 16.7, rest: 0, good: 0, need: 3, upAt: 0 };
  function setQuality(at, now, why) {
    qualityAt = Math.max(0, Math.min(QUALITY_STEPS.length - 1, at));
    quality = QUALITY_STEPS[qualityAt];
    renderLevel = quality < 0.45 ? 2 : quality < 0.75 ? 1 : 0;
    pace.rest = now + 1500;                          // (the change itself costs a picture or two: not counted)
    pace.since = 0;
    pace.good = 0;
    log(`effects now at ${Math.round(quality * 100)}% (${why})`);
  }
  function watchPace(raw, work, now, scene, blast) {
    // (The blast itself is a few heavy pictures, and is over: nothing is
    // judged by those. Nor are the effects made finer again in the middle of
    // a camera move, where the change would show.)
    if (blast) pace.rest = Math.max(pace.rest, now + 700);
    if (document.hidden || raw > 400 || now < pace.rest || probe) return;       // (nothing is adjusted while it is being measured)
    if (raw >= FRAME_MIN_MS && raw < pace.screen) pace.screen = raw;
    if (!pace.since) Object.assign(pace, { since: now, n: 0, raw: 0, work: 0 });
    pace.n++;
    pace.raw += raw;
    pace.work += work;
    if (now - pace.since < 1500 || pace.n < 8) return;
    const every = pace.raw / pace.n;
    const spent = pace.work / pace.n;
    pace.since = 0;
    const late = every > pace.screen * FRAME_LATE + 1;
    if ((late || spent > FRAME_WORK_MS) && qualityAt < QUALITY_STEPS.length - 1) {
      // (Having just gone up and straight back down: slower to try that again.)
      if (now - pace.upAt < 12000) pace.need = Math.min(40, pace.need * 2);
      setQuality(qualityAt + 1, now, late ? `a picture every ${every.toFixed(1)} ms` : `${spent.toFixed(1)} ms of script a picture`);
    } else if (!late && spent < FRAME_WORK_MS * 0.55 && every < pace.screen * 1.12 + 1 && qualityAt > 0 && !scene) {
      if (++pace.good >= pace.need) {
        pace.upAt = now;
        setQuality(qualityAt - 1, now, 'room to spare');
      }
    } else {
      pace.good = 0;
    }
  }
  // How drawing is keeping up, for the console: the time between pictures
  // (the screen's own pace is the best there can be) and how much of it this
  // script took. Slow pictures with little of it the script's: the graphics
  // card is what is behind.
  const told = { since: 0, n: 0, sum: 0, worst: 0, late: 0, work: 0, workWorst: 0 };
  function reportPace(raw, work, now) {
    if (document.hidden || raw > 400) return;
    if (!told.since) told.since = now;
    told.n++;
    told.sum += raw;
    told.worst = Math.max(told.worst, raw);
    if (raw > 25) told.late++;
    told.work += work;
    told.workWorst = Math.max(told.workWorst, work);
    if (now - told.since < PACE_REPORT_MS) return;
    const size = [...states.values()].filter((st) => st.heat > 0 && st.fx).map((st) => `${Math.round(st.fx.w)}x${Math.round(st.fx.h)}`).join(', ');
    log(`drawing: a picture every ${(told.sum / told.n).toFixed(1)} ms (worst ${told.worst.toFixed(0)}, ${told.late} of ${told.n} late); ` +
      `of that the script ${(told.work / told.n).toFixed(1)} ms (worst ${told.workWorst.toFixed(0)}); effects at ${Math.round(quality * 100)}%; ${size} at ${window.devicePixelRatio || 1}x`);
    Object.assign(told, { since: 0, n: 0, sum: 0, worst: 0, late: 0, work: 0, workWorst: 0 });
  }
  function frame(now) {
    if (now - lastFrame < FRAME_MIN_MS) {            // (a fast screen: this one is sat out)
      rafId = nativeRaf.call(window, frame);
      return;
    }
    const began = performance.now();
    const raw = now - lastFrame;
    const dt = Math.min(100, raw);
    if (probe) probeFrame(raw, now, [...states.values()].some((st) => st.camNow));
    lastFrame = now;
    let hot = false;
    for (const st of states.values()) if (st.heat > 0) hot = true;
    hue = (hue + (HUE_SPEED * dt) / 1000) % 360;
    let busy = false;
    for (const st of states.values()) {
      if (!st.ui || !st.ui.btn.isConnected) continue;
      const wasVisible = st.mix > 0;
      // Slow motion: this window's gradient falls behind the shared one, and its
      // numbers and puzzles only change every so often (never while frozen).
      st.hueLag = (st.hueLag + ((HUE_SPEED * dt) / 1000) * (1 - st.slow)) % 360;
      st.lookTick = st.slow >= 1 || (st.slow > 0 && now - st.lookAt >= SLOW_LOOK_MS / st.slow);
      if (st.lookTick) {
        st.lookAt = now;
        showBalance(st);
      }
      st.hover = Math.max(0, Math.min(1, st.hover + ((st.hovered && st.farming ? 1 : -1) * dt) / EASE_MS));
      const balHoverWas = st.balHover;
      st.balHover = Math.max(0, Math.min(1, st.balHover + ((st.balHovered && shiftHeld ? 1 : -1) * dt) / EASE_MS));
      if (st.balHover !== balHoverWas) {
        st.needsPaint = true;
        busy = true;
      }
      const speedHoverWas = st.speedHover;
      st.speedHover = Math.max(0, Math.min(1, st.speedHover + ((st.speedHovered && st.farming ? 1 : -1) * dt) / EASE_MS));
      if (st.speedHover !== speedHoverWas) st.needsPaint = true;
      st.mix = Math.max(0, Math.min(1, st.mix + ((st.farming ? 1 : -1) * dt) / EASE_MS));
      // The hue spread eases to its target over the same time as the other fades.
      const gapTarget = (SPEED_LOOK[st.speed] || {}).gap || HUE_GAP;
      const gapStep = (Math.abs(360 - HUE_GAP) * dt) / EASE_MS;
      st.hueGap += Math.max(-gapStep, Math.min(gapStep, gapTarget - st.hueGap));
      if (st.farming || st.mix > 0 || wasVisible || st.needsPaint) {
        paint(st);
        st.needsPaint = false;
      }
      // MAX-: everything inside the window is shown in inverted colours, eased in
      // and out like the other fades. (The window's own frame and title bar are
      // outside this element.)
      const invertTarget = st.farming && st.speed === SPEED_MINUS ? 1 : 0;
      if (st.invert !== invertTarget) {
        // Leaving MAX- the page is busy for a moment and frames arrive late; each
        // frame only counts for a normal frame's worth, so the fade is never skipped.
        const fadeDt = Math.min(dt, 34);
        st.invert = Math.max(0, Math.min(1, st.invert + ((invertTarget ? 1 : -1) * fadeDt) / INVERT_EASE_MS));
        busy = true;
      }
      if (updateParade(st, now, dt * st.slow)) busy = true;
      if (updateFx(st, dt)) busy = true;
      if (updateCam(st, dt)) busy = true;
      // (After the camera has moved, not before: it is drawn to where things are on this frame, not the last.)
      updateSmoke(st, skipping.has('smoke') ? 0 : dt * st.slow, skipping.has('smoke'));
      applyLook(st);
      if (st.farming || st.mix > 0) busy = true;
    }
    if (hot) {
      const work = performance.now() - began;
      let scene = false;
      let blast = false;
      for (const st of states.values()) {
        if (st.camNow) scene = true;
        if (st.impactFilter) blast = true;
      }
      watchPace(raw, work, now, scene, blast);
      if (PACE_REPORT_MS) reportPace(raw, work, now);
    }
    rafId = busy ? nativeRaf.call(window, frame) : 0;
  }
  // The window contents' colour treatment and zoom, each from two sources: the
  // MAX- inversion and the impact frames; the wind-up's push-in and the shake.
  // The camera's own movement. Where it should be comes from the staged
  // explosion (st.cam, st.fxZoom); where it is follows that through three soft
  // stages one after another, so that neither its speed nor its acceleration
  // ever changes abruptly, whatever the target does. Returns whether it is
  // still moving.
  function updateCam(st, dt) {
    const cam = st.cam;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const zoomTo = cam ? st.fxZoom : 1;
    let now = st.camNow;
    if (!now) {
      if (!cam || zoomTo <= 1.0005) return false;
      now = st.camNow = { z: 1, tx: 0, ty: 0, w: cam.w, h: cam.h, markY: cam.by, axes: [1, cam.w * 0.5, cam.by].map((p) => ({ p, v: 0, a1: 0, a: 0 })), t: 0, hand: Math.random() * 100, v: 0, lastBx: null };
    }
    if (cam) Object.assign(now, { w: cam.w, h: cam.h, bx: clamp(cam.bx, 0, cam.w), by: cam.by });
    // Somebody is holding this camera. They keep the bomb in frame, but not
    // dead centre and not perfectly in step with it: they drift a little, run
    // slightly ahead of its movement or fall behind it, and their push-in is
    // not quite steady.
    now.t += dt;
    // (How far into a bomb's last breath, for the lens: followed softly, so that it lets go without a step when the bomb goes.)
    now.breath = (now.breath || 0) + ((st.breathIn || 0) - (now.breath || 0)) * (1 - Math.exp(-dt / 150));
    if (cam) {
      const moved = now.lastBx === null || dt <= 0 ? 0 : (cam.bx - now.lastBx) / dt;
      now.lastBx = cam.bx;
      if (Math.abs(moved) < 3) now.v += (moved - now.v) * 0.2;          // (not when the choice of bomb jumps)
    }
    const wander = (f1, f2, at) => Math.sin(now.t * f1 + now.hand + at) * 0.6 + Math.sin(now.t * f2 + (now.hand + at) * 1.7) * 0.4;
    const held = Math.max(0, Math.min(1, (zoomTo - 1) / (WINDUP_ZOOM - 1)));
    const drift = CAM_WANDER_PX * (now.w / 640);     // (the same share of the picture whatever its size)
    const offX = held * (drift * wander(0.0013, 0.0031, 0) + now.v * CAM_LAG_MS * wander(0.0009, 0.0021, 2));
    const offY = held * drift * 0.6 * wander(0.0011, 0.0027, 4);
    const zoomHeld = zoomTo + held * 0.012 * wander(0.0007, 0.0019, 6);
    // The bomb kept low in the picture, as far as the push-in leaves room to
    // move without showing past the picture's edges.
    // They also know where the picture ends: coming up to the limit of how far
    // they can pan, they ease off well ahead of it and let the bomb ride on
    // towards the edge of the frame, rather than running into a stop.
    const within = (v, lo) => {
      const knee = Math.min(110, -lo * 0.45);
      if (knee <= 0) return clamp(v, lo, 0);
      if (v < lo + knee) return lo + knee * Math.exp(-(lo + knee - v) / knee);
      if (v > -knee) return -knee * Math.exp(-(v + knee) / knee);
      return v;
    };
    // Where to point is worked out for how far in the camera is now, not for
    // how far in it is going: there is only as much room to pan as the push-in
    // has opened up so far. (Aimed at where it would point once all the way
    // in, it ran into the picture's edge on the way, was held there, and then
    // came away from it as the room opened: a lurch, as if finding the bomb
    // again.)
    const zoomNow = Math.max(1, now.z);
    // (In a bomb's last breath it is aimed a little lower: enough that the
    // further push-in of that breath leaves the foot of the picture about
    // where it was, and sends the rest up and out.)
    const more = WINDUP_BREATH_ZOOM * (now.breath || 0);
    const lower = (now.h * (1 - CAM_HOLD_Y) * more) / Math.max(1, zoomNow - more);
    let to = [
      zoomHeld,
      cam ? within(now.w * 0.5 - zoomNow * cam.bx + offX, now.w - zoomNow * now.w) : 0,
      // (... and a little lower again: as far as there is picture left below.)
      cam ? Math.max(now.h - zoomNow * now.h, within(now.h * CAM_HOLD_Y - zoomNow * cam.by + offY - lower, now.h - zoomNow * now.h) - now.h * WINDUP_BREATH_LOWER * (now.breath || 0)) : 0,
    ];
    // Each of the three (how far in, where across, where up and down) is
    // drawn towards where it should be as by a damped spring; the pull is
    // capped, softly, and reaches the camera through two soft stages. So its
    // acceleration has a ceiling, and neither that nor its rate of change
    // ever steps, whatever the target does (jumping to another bomb included).
    // What is drawn along is how far in the camera is, and which point of the
    // scene it has at its mark in the picture (the middle, where it holds the
    // bombs): not how far the picture is slid. So pushing in is always about
    // that mark (across: the middle), and whatever it is on stays there, however far behind the
    // pan is running. (Drawn along as how far the picture is slid, with the
    // push-in made about the picture's corner, the pan had to make up for the
    // push-in as well as find the bomb: and running behind it, as it does,
    // everything was first carried down and away from the corner, the wrong
    // way, and only then brought back up to where it was wanted.)
    const markX = now.w * 0.5;
    // (Its mark is at the height the bombs are at, so that pushing in does not
    // itself carry them up or down: where in the picture they are wanted is
    // for the pan to bring about.)
    const markY = now.markY;
    // (With nothing to be on, it comes back out about that same mark.)
    to[1] = cam ? (markX - to[1]) / zoomNow : markX;
    to[2] = cam ? (markY - to[2]) / zoomNow : markY;
    const pull = 2.16 / CAM_SMOOTH_MS;
    const most = [CAM_ACCEL_ZOOM / 1e6, (CAM_ACCEL * now.w) / 1e6, (CAM_ACCEL * now.w) / 1e6];
    for (let left = dt; left > 0; left -= 4) {
      const h = Math.min(4, left);
      const k = 1 - Math.exp(-h / CAM_PUSH_MS);
      for (let i = 0; i < 3; i++) {
        const axis = now.axes[i];
        const want = pull * pull * (to[i] - axis.p) - 2.6 * pull * axis.v;
        axis.a1 += (most[i] * Math.tanh(want / most[i]) - axis.a1) * k;
        axis.a += (axis.a1 - axis.a) * k;
        axis.v += axis.a * h;
        axis.p += axis.v * h;
      }
    }
    now.z = Math.max(1, now.axes[0].p);
    now.tx = clamp(markX - now.z * now.axes[1].p, now.w - now.z * now.w, 0);
    now.ty = clamp(markY - now.z * now.axes[2].p, now.h - now.z * now.h, 0);
    if (zoomTo <= 1.0005 && now.z < 1.0002) {
      st.camNow = null;
      return false;
    }
    return true;
  }
  // The camera. Seen from close the scene has depth, so the push-in and the
  // pan are not put on the window's contents as one sheet: each layer takes
  // its own share. Far things (the panel with the question) hardly move and
  // go soft; the fire behind the bombs moves almost with them; the fire in
  // front of the lens moves more than they do, out of focus. The belt tips
  // back to lie like a floor, the bombs either side of the one being followed
  // angle away, and each casts a shadow on the belt.
  // With the camera back at rest everything is exactly as the game laid it out.
  // How the camera sees something that stands `deep` px behind the bombs:
  // how big, where (as a scale about, and a shift of, the play area's
  // corner), and how far out of focus.
  function seen(cam, deep) {
    const u = cam.u || 0;                            // one over the camera's distance from the bombs
    const fall = Math.max(0.3, 1 + deep * u);
    const z = cam.z / fall;
    // What it looks straight at is in the middle of the picture, and stays
    // there; everything else closes in on that point or spreads from it.
    const cx = (cam.w / 2 - cam.tx) / cam.z;
    const cy = (cam.h / 2 - cam.ty) / cam.z;
    return { z, tx: cam.w / 2 - z * cx, ty: cam.h / 2 - z * cy, soft: (cam.z * Math.abs(deep) * u) / fall };
  }
  let concrete = null;
  function concreteTiles() {
    if (concrete) return concrete;
    const rnd = Math.random;
    // Noise that repeats: a grid of random values, smoothed between, wrapping round at the edges.
    const noise = (cells) => {
      const grid = Array.from({ length: cells * cells }, () => rnd() * 2 - 1);
      return (u, v) => {
        const x = u * cells;
        const y = v * cells;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        let fx = x - x0;
        let fy = y - y0;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const at = (i, j) => grid[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
        const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
        return top + (low - top) * fy;
      };
    };
    const make = (size, shade, marks) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      const img = g.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          // Darker than the flat grey: black, so much; lighter: white, so much.
          const v = shade(x / size, y / size);
          const i = (y * size + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v < 0 ? 0 : 255;
          img.data[i + 3] = Math.min(255, Math.abs(v) * 255);
        }
      }
      g.putImageData(img, 0, 0);
      // (Whatever is drawn on it is drawn nine times over, so that it carries on across the edges.)
      marks(g, size, (draw) => {
        for (const dx of [-size, 0, size]) {
          for (const dy of [-size, 0, size]) {
            g.save();
            g.translate(dx, dy);
            draw();
            g.restore();
          }
        }
      });
      return c.toDataURL();
    };
    const big = noise(3);
    const mid = noise(7);
    const small = noise(17);
    const coarse = make(256, (u, v) => (big(u, v) * 0.5 + mid(u, v) * 0.32 + small(u, v) * 0.18) * 0.34, (g, size, all) => {
      // Where water has run down it.
      for (let i = 0; i < 6; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const wide = 4 + rnd() * 14;
        const tall = size * (0.25 + 0.5 * rnd());
        const dark = 0.05 + 0.07 * rnd();
        all(() => {
          const run = g.createLinearGradient(0, y, 0, y + tall);
          run.addColorStop(0, `rgba(20,18,16,${dark})`);
          run.addColorStop(1, 'rgba(20,18,16,0)');
          g.fillStyle = run;
          g.beginPath();
          g.ellipse(x, y + tall / 2, wide / 2, tall / 2, 0, 0, 6.283);
          g.fill();
        });
      }
    });
    const grainy = noise(40);
    const gritty = noise(90);
    const fine = make(256, (u, v) => (rnd() - 0.5) * 0.2 + gritty(u, v) * 0.2 + grainy(u, v) * 0.14, (g, size, all) => {
      // Pores, where air was caught in it: small dark pits, lit on their lower lip.
      for (let i = 0; i < 150; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const r = 0.6 + rnd() * rnd() * 3.2;
        const dark = 0.4 + 0.4 * rnd();
        all(() => {
          g.fillStyle = `rgba(255,255,255,${dark * 0.35})`;
          g.beginPath();
          g.arc(x, y + r * 0.45, r, 0, 6.283);
          g.fill();
          g.fillStyle = `rgba(12,12,12,${dark})`;
          g.beginPath();
          g.arc(x, y, r, 0, 6.283);
          g.fill();
        });
      }
      // Hairline cracks, wandering.
      for (let i = 0; i < 3; i++) {
        const path = [];
        let x = rnd() * size;
        let y = rnd() * size;
        let a = rnd() * 6.283;
        for (let n = 0; n < 26; n++) {
          path.push([x, y]);
          a += (rnd() - 0.5) * 0.9;
          x += Math.cos(a) * 5;
          y += Math.sin(a) * 5;
        }
        all(() => {
          g.strokeStyle = 'rgba(15,15,15,0.42)';
          g.lineWidth = 0.9;
          g.beginPath();
          path.forEach(([px, py], n) => (n ? g.lineTo(px, py) : g.moveTo(px, py)));
          g.stroke();
        });
      }
    });
    // Its top edge, which from far off is a ruled line: broken and worn, close
    // to, with pieces out of it.
    const rim = document.createElement('canvas');
    rim.width = 1024;
    rim.height = 32;
    const edge = rim.getContext('2d');
    const worn = noise(7);
    const rough = noise(45);
    const sandy = noise(170);
    // (Pieces out of it: each so wide and so deep, with its deepest point somewhere along it.)
    const chips = [];
    for (let x = 6; x < rim.width - 40;) {
      const wide = 5 + rnd() * rnd() * 34;
      chips.push({ x, wide, deep: Math.min(3 + rnd() * rnd() * 17, wide * 0.8), low: 0.2 + 0.6 * rnd() });
      x += wide + 3 + rnd() * rnd() * 110;
    }
    edge.fillStyle = '#000';
    edge.beginPath();
    edge.moveTo(0, 0);
    for (let x = 0; x <= rim.width; x++) {
      const u = (x % rim.width) / rim.width;
      let y = 6.5 + worn(u, 0.3) * 2.2 + rough(u, 0.6) * 1.6 + sandy(u, 0.8) * 0.9;
      for (const chip of chips) {
        const at = (x - chip.x) / chip.wide;
        if (at <= 0 || at >= 1) continue;
        // (Broken out, not cut: steep sides, an uneven floor.)
        y += chip.deep * Math.min(1, (at / chip.low) * 1.9, ((1 - at) / (1 - chip.low)) * 1.9) * (0.72 + 0.28 * rough(u * 3, 0.2) + 0.12 * rnd());
      }
      edge.lineTo(x, Math.max(4.5, y));
    }
    edge.lineTo(rim.width, 0);
    edge.fill();
    concrete = { coarse, fine, rim: rim.toDataURL() };
    return concrete;
  }
  function applyDepth(st, now) {
    const fx = st.fx;
    const floor = fx && fx.canvas.isConnected ? fx.canvas.parentElement : null;
    if (!floor) return;
    let depth = st.depth;
    const key = `${fx.w}|${fx.h}`;
    if (!depth || depth.key !== key) {
      if (depth) clearDepth(st);
      depth = st.depth = { key, at: new Map(), bay: floor.querySelector('.bos-bombsquad-bay'), work: floor.querySelector('.bos-bombsquad-work'), top: floor.querySelector('.bos-bombsquad-topbar') };
      depth.belt = depth.bay && depth.bay.querySelector('.bos-bombsquad-treadmill');     // (what the belt, the game's and this script's, runs in)
    }
    const amount = Math.max(0, Math.min(1, (now.z - 1) / (WINDUP_ZOOM - 1)));
    now.u = (Math.pow(amount, CAM_APPROACH) / CAM_NEAR_PX) * (1 + WINDUP_BREATH_DOLLY * (now.breath || 0));
    const layer = (deep) => seen(now, deep);
    // Where a layer's own box sits in the play area is measured once (before
    // anything has been moved), so that it can be scaled about the play
    // area's corner like all the others.
    const place = (el, to, blur, within) => {
      if (!el) return;
      let at = depth.at.get(el);
      if (!at) {
        let x = el.offsetLeft;
        let y = el.offsetTop;
        for (let box = el.offsetParent; box && box !== floor && floor.contains(box); box = box.offsetParent) {
          x += box.offsetLeft + box.clientLeft;
          y += box.offsetTop + box.clientTop;
        }
        depth.at.set(el, (at = { x, y, h: el.offsetHeight }));
        el.style.transformOrigin = `${-x}px ${-y}px`;
        // (Told that it is about to be moved and resized every frame, the
        // browser keeps the one drawing of it and moves that. Not told, it
        // draws the whole layer afresh at every new size: for a window-sized
        // layer, every frame of the camera's move, the costliest thing here.)
        el.style.willChange = 'transform';
      }
      // (Inside a layer that has itself been moved: only the difference.)
      const z = within ? to.z / within.z : to.z;
      const tx = within ? (to.tx - within.tx) / within.z : to.tx;
      const ty = within ? (to.ty - within.ty) / within.z : to.ty;
      el.style.scale = z.toFixed(5);
      el.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
      if (blur) {
        // (In half pixels, so it is not worked out afresh for every hair's breadth of camera movement.)
        const px = Math.round(LENS_OPENING_PX * to.soft * 2) / 2;
        const want = px >= 0.5 && !skipping.has('blur') ? `blur(${px}px)` : '';
        // (Only what there is to blur: the panel itself. All round it is one
        // flat colour, which looks the same out of focus as in; and the work
        // of blurring goes by the area blurred.)
        if (depth.softOn === undefined) {
          const sheet = el.querySelector('.bos-bombsquad-sheet');
          const shut = el.querySelector('.bos-bombsquad-shutters');
          depth.softOn = sheet && (!shut || getComputedStyle(shut).display === 'none') ? sheet : el;
        }
        if (depth.softOn.style.filter !== want) depth.softOn.style.filter = want;
      }
      return at;
    };
    const far = layer(DEPTH_FAR_PX);
    const subject = layer(0);
    const behind = layer(DEPTH_BACK_PX);
    place(depth.work, far, true);
    if (depth.work && !depth.filled) {
      // (Smaller than what is in front of it, the far wall would end short
      // of the window's edges: its own colour carries on around it.)
      depth.filled = true;
      depth.floor = fx.canvas.parentElement;
      depth.floorWas = depth.floor.style.backgroundColor;
      depth.floor.style.backgroundColor = getComputedStyle(depth.work).backgroundColor;
    }
    place(depth.top, layer(DEPTH_TOPBAR_PX), false);     // (never blurred: it is to be read)
    if (depth.top && !depth.barFilled) {
      // (Moved sideways by the camera, the bar would end short of the window's
      // edge: it carries on to either side, by its own length.)
      depth.barFilled = true;
      const wide = depth.top.offsetWidth;
      const colour = getComputedStyle(depth.top).backgroundColor;
      depth.top.style.boxShadow = `${-wide}px 0 0 0 ${colour}, ${wide}px 0 0 0 ${colour}`;
    }
    // The wall stands where the belt ends: at the belt's far edge.
    if (depth.wallDeep === undefined) {
      const half = depth.belt ? (depth.belt.offsetHeight / 2) * Math.tan((BELT_LIE_DEG * Math.PI) / 180) : 0;
      depth.wallDeep = st.wallDeep = Math.min(DEPTH_FAR_PX, Math.max(DEPTH_BACK_PX + 12, half));
    }
    const wallAt = layer(depth.wallDeep);
    place(depth.bay, wallAt, false);
    if (depth.bay) {
      // The belt area is the far wall's box; what stands in it is nearer, and
      // may now reach up out of it.
      if (!depth.wall) {
        // (Shrinking, the wall behind the belt would end short of the window's edges: it carries on.)
        const wall = depth.wall = document.createElement('div');
        // (Well past every edge: only what is in view is ever drawn, so it costs nothing to be sure.)
        const far = Math.max(fx.w, fx.h);
        wall.className = 'bsf-wall';
        wall.style.cssText = `position:absolute;z-index:-1;pointer-events:none;left:${-far}px;right:${-far}px;top:0;bottom:${-far}px;background:${getComputedStyle(depth.bay).backgroundColor}`;
        depth.bay.prepend(wall);
        if (CONCRETE > 0) {
          const tiles = concreteTiles();
          depth.concrete = [['fine', CONCRETE_FINE_PX], ['coarse', CONCRETE_COARSE_PX]].map(([kind, px]) => {
            const el = document.createElement('div');
            el.className = 'bsf-concrete';
            el.style.cssText = `position:absolute;z-index:-1;pointer-events:none;left:${-far}px;right:${-far}px;top:0;bottom:${-far}px;opacity:0;will-change:opacity;` +
              `background:url(${tiles[kind]}) 0 0 / ${px}px ${px}px`;
            wall.after(el);
            return { el, kind, shown: '' };
          });
          // (In the colour of what is above the wall, so that it is the wall that looks bitten into.)
          const rim = document.createElement('div');
          // (Only the bites themselves: nothing of it stands above the wall.)
          const mask = `url(${tiles.rim}) 0 -2.8px / 640px 20px repeat-x`;
          rim.className = 'bsf-concrete';
          rim.style.cssText = `position:absolute;z-index:1;pointer-events:none;left:${-far}px;right:${-far}px;top:0;height:17px;transform:scaleY(0);transform-origin:50% 0;will-change:transform;` +
            `background:${depth.work ? getComputedStyle(depth.work).backgroundColor : '#2a2a2a'};-webkit-mask:${mask};mask:${mask}`;
          wall.after(rim);
          depth.concrete.push({ el: rim, kind: 'coarse', bites: true, shown: '' });
        }
        // Where that wall meets the dark above it: everything else that far
        // off is out of focus, and a razor-sharp line right across the
        // picture looks like a fault. It is shaded off instead.
        const edge = depth.horizon = document.createElement('div');
        const fade = 'linear-gradient(#000, rgba(0,0,0,0.4) 30%, rgba(0,0,0,0.12) 65%, transparent)';
        edge.className = 'bsf-horizon';
        edge.style.cssText = `position:absolute;z-index:-1;pointer-events:none;left:${-far}px;right:${-far}px;top:0;height:26px;opacity:var(--bsf-depth,0);` +
          `background:${depth.work ? getComputedStyle(depth.work).backgroundColor : '#2a2a2a'};-webkit-mask-image:${fade};mask-image:${fade}`;
        wall.after(edge);
      }
      if (!depth.edgeOff) {
        // (The dark line along the top of the wall is the belt area's own
        // edge, lying over whatever is behind: the wall takes its place, so
        // that the wall itself is what comes up over the panel.)
        depth.edgeOff = true;
        depth.bay.style.borderTopColor = 'transparent';
      }
      depth.bay.style.overflow = 'visible';
      // (Over the panel, and over the smoke that hangs further back than the
      // wall; under everything nearer. The same order as with the camera out,
      // where the fire behind the bombs has its own layer up there: so that
      // nothing changes places on the frame the camera gets back.)
      depth.bay.style.zIndex = '25';
      depth.bay.style.setProperty('--bsf-depth', Math.sqrt(amount).toFixed(3));
      for (const layer of depth.concrete || []) {
        // (The big things from half way in; the fine ones only close to.)
        // (By how close the camera is, and nothing else: in step with it.)
        const near = layer.kind === 'coarse' ? Math.min(1, amount / 0.6) : Math.max(0, (amount - 0.15) / 0.85);
        if (layer.bites) {
          // (The edge is not faded in over the straight one: its bites get
          // deeper, from nothing, so there is only ever the one edge.)
          const deep = near.toFixed(3);
          if (deep !== layer.shown) layer.el.style.transform = `scaleY(${(layer.shown = deep)})`;
          continue;
        }
        const shown = (CONCRETE * near).toFixed(2);
        if (shown !== layer.shown) layer.el.style.opacity = layer.shown = shown;
      }
      for (const kid of depth.bay.children) {
        if (kid === depth.wall || kid === depth.horizon || kid.classList.contains('bsf-char') || kid.classList.contains('bsf-concrete')) continue;     // (the wall, and what is on it)
        // (The fire behind the bombs is in two pieces, one above the other: blurred each on
        // its own they would thin out along the join. It is all but in focus anyway.)
        const at = place(kid, kid.classList.contains('bsf-fire-back') ? behind : subject, false, wallAt);
        if (kid === depth.belt) {
          if (!depth.beltWide && at) {
            // (Lying back, its far edge is narrower than its near one: it is
            // made longer both ways, by a whole number of its picture's
            // repeats, so that neither end comes into view.)
            const tile = (st.parade && st.parade.tile) || 160;
            const more = Math.ceil((now.w * 0.3) / tile) * tile;
            depth.beltWide = more;
            kid.style.left = `${kid.offsetLeft - more}px`;
            kid.style.width = `${kid.offsetWidth + more * 2}px`;
            kid.style.transformOrigin = `${-at.x + more}px ${-at.y}px`;
          }
          const lie = (BELT_LIE_DEG * Math.PI) / 180;
          const px = ((now.w / 2 - now.tx) / now.z).toFixed(1);
          const py = (at.y + at.h / 2).toFixed(1);
          const tilt = now.u > 1e-5 && !skipping.has('tilt')
            ? `translate(${px}px,${py}px) perspective(${(1 / now.u).toFixed(0)}px) rotateX(${BELT_LIE_DEG}deg) scaleY(${(1 / Math.cos(lie)).toFixed(4)}) translate(${-px}px,${-py}px)` : '';
          // (This script's belt is also being run along: the two are put on it together, in updateParade.)
          if (st.parade && kid === st.parade.belt) st.beltTilt = tilt;
          else kid.style.transform = tilt;
          if (!depth.shade && BELT_SHADE > 0) {
            // (Further off is dimmer; and the near edge catches the light.)
            const shade = depth.shade = document.createElement('div');
            shade.className = 'bsf-belt-shade';
            shade.style.cssText = 'position:absolute;inset:0;z-index:9;pointer-events:none;opacity:var(--bsf-depth,0);' +
              `background:linear-gradient(rgba(0,0,0,${BELT_SHADE}), rgba(0,0,0,${(BELT_SHADE * 0.35).toFixed(2)}) 45%, rgba(0,0,0,0) 80%, rgba(255,235,210,0.1))`;
            kid.appendChild(shade);
          }
        }
      }
    }
    place(fx.canvas, subject, false);
    if (fx.impact) place(fx.impact.canvas, subject, false);
    if (fx.front) place(fx.front.canvas, layer(DEPTH_FRONT_PX), false);
    if (fx.nearest) place(fx.nearest.canvas, layer(DEPTH_NEAR_PX), false);
    // (The smoke's puffs are moved one by one as they are drawn: see updateSmoke. It is soft as it is.)
    st.camU = now.u;
    st.camTurn = Math.pow(amount, CAM_APPROACH) / CAM_NEAR_PX;
    // (How far to the side of the bomb it is on the camera stands: see updateParade.)
    st.camOff = (now.w / 2 - now.tx) / now.z - (now.bx === undefined ? now.w / 2 : now.bx);
  }
  function clearDepth(st) {
    const depth = st.depth;
    st.depth = null;
    st.beltTilt = '';
    st.camU = 0;
    st.camTurn = 0;
    if (!depth) return;
    for (const el of depth.at.keys()) {
      el.style.transformOrigin = '';
      // (It stays a layer of its own for as long as the effects are on: made
      // one afresh at the start of every camera move, and unmade at the end,
      // each is drawn all over again both times, a jolt at either end.)
      (st.promoted || (st.promoted = new Set())).add(el);
      if (el === depth.belt && depth.beltWide) el.style.left = el.style.width = '';
      el.style.scale = '';
      el.style.translate = '';
      el.style.filter = '';
    }
    // (The fire above the belt area goes back to its own layer: this frame's is copied across.)
    const back = st.fx && st.fx.back;
    if (back && back.whole && back.upper && back.upperCtx) {
      unclip(back.upperCtx);
      back.upperCtx.setTransform(1, 0, 0, 1, 0, 0);
      back.upperCtx.clearRect(0, 0, back.upper.width, back.upper.height);
      back.upperCtx.drawImage(back.canvas, -Math.round((back.pad || 0) * back.dpr), 0);
      back.upper.style.display = '';
      back.whole = false;
    }
    if (depth.softOn) depth.softOn.style.filter = '';
    if (depth.belt) depth.belt.style.transform = '';
    if (depth.shade) depth.shade.remove();
    if (depth.floor) depth.floor.style.backgroundColor = depth.floorWas;
    if (depth.top) depth.top.style.boxShadow = '';
    if (depth.wall) depth.wall.remove();
    if (depth.horizon) depth.horizon.remove();
    for (const layer of depth.concrete || []) layer.el.remove();
    if (depth.bay) {
      depth.bay.style.overflow = '';
      depth.bay.style.borderTopColor = '';
      depth.bay.style.zIndex = '';
      depth.bay.style.removeProperty('--bsf-depth');
    }
  }
  // The bend of the wide lens: a filter that redraws the window's contents
  // with each point taken from a little nearer the lens's centre, the more
  // so the nearer that centre it is, so that it bulges there and the furthest
  // corners stay where they are.
  let lensCount = 0;
  function lensFilter(st, strength) {
    const w = st.game.clientWidth;
    const h = st.game.clientHeight;
    if (w < 2 || h < 2) return '';
    let lens = st.lens;
    if (!lens || lens.w !== w || lens.h !== h || !lens.holder.isConnected) {
      if (lens) lens.holder.remove();
      // The map: red says how far sideways to reach, green how far up or down.
      const mw = 160;
      const mh = Math.max(2, Math.round((160 * h) / w));
      const canvas = document.createElement('canvas');
      canvas.width = mw;
      canvas.height = mh;
      const ctx = canvas.getContext('2d');
      const map = ctx.createImageData(mw, mh);
      const cx = w / 2;
      const cy = h * LENS_CENTRE_Y;
      const reach = Math.pow(Math.max(cx, w - cx), 2) + Math.pow(Math.max(cy, h - cy), 2);   // to the furthest corner
      // (Each point is taken from between itself and the centre, so nothing from outside the picture is ever needed.)
      const most = Math.sqrt(reach) * 0.4;
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          const dx = ((x + 0.5) / mw) * w - cx;
          const dy = ((y + 0.5) / mh) * h - cy;
          const pull = -(1 - (dx * dx + dy * dy) / reach);
          const i = (y * mw + x) * 4;
          map.data[i] = Math.round(127.5 + (127.5 * dx * pull * LENS_BULGE_SIDE) / most);
          map.data[i + 1] = Math.round(127.5 + (127.5 * dy * pull) / most);
          map.data[i + 2] = 128;
          map.data[i + 3] = 255;
        }
      }
      ctx.putImageData(map, 0, 0);
      const id = `bsf-lens-${++lensCount}`;
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">' +
        `<filter id="${id}" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">` +
        `<feImage href="${canvas.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>` +
        '<feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" scale="0"/></filter></svg>';
      document.body.appendChild(holder);
      lens = st.lens = { w, h, id, holder, bend: holder.querySelector('feDisplacementMap'), most, scale: '' };
    }
    const scale = (2 * lens.most * LENS_BULGE * strength).toFixed(1);
    if (scale !== lens.scale) {
      lens.scale = scale;
      lens.bend.setAttribute('scale', scale);
    }
    return `url(#${lens.id})`;
  }
  function applyLook(st) {
    const invert = st.invert > 0 ? `invert(${ease(st.invert).toFixed(3)})` : '';
    // The impact frames' colour treatment is put on everything under the top
    // bar, by a sheet laid over all of that which treats what is behind it;
    // not on the window's contents as a whole, where the bar would be
    // bleached out along with the rest, for those frames.
    const impact = skipping.has('impact') ? '' : st.impactFilter;
    const floor = st.fx && st.fx.canvas.parentElement;
    if (floor && (impact || st.veil)) {
      let veil = st.veil;
      if (impact && (!veil || !veil.isConnected)) {
        veil = st.veil = document.createElement('div');
        veil.className = 'bsf-veil';
        veil.style.cssText = 'position:absolute;left:0;right:0;bottom:0;z-index:34;pointer-events:none;display:none';
        floor.appendChild(veil);
      }
      if (veil && st.veilWas !== impact) {
        st.veilWas = impact;
        veil.style.display = impact ? '' : 'none';
        veil.style.backdropFilter = impact;
        veil.style.webkitBackdropFilter = impact;
      }
      if (veil && impact) {
        // (From the bar's lower edge down, wherever the camera has the bar just now.)
        const bar = floor.querySelector('.bos-bombsquad-topbar');
        const low = bar ? bar.offsetTop + bar.offsetHeight : 0;
        const view = st.camNow ? seen(st.camNow, DEPTH_TOPBAR_PX) : null;
        const top = Math.max(0, view ? view.ty + view.z * low : low).toFixed(1) + 'px';
        if (veil.style.top !== top) veil.style.top = top;
      }
    }
    // The edges of the picture darken around the bomb as the camera goes in
    // on it: by how far in the camera is, and further for the bomb's last
    // breath. Over everything, the top bar included: it is the lens that is
    // dark at its edges, not the scene.
    {
      const eye = st.camNow;
      // (Let go quickly once the bomb has gone: the blast is not seen through it.)
      st.vigOn = (st.vigOn || 0) + ((st.vignette ? 1 : 0) - (st.vigOn || 0)) * (st.vignette ? 1 : 0.3);
      const inAmount = eye ? Math.max(0, Math.min(1, (eye.z - 1) / (WINDUP_ZOOM - 1))) : 0;
      const edges = eye ? WINDUP_DARKEN * (1 - Math.pow(1 - inAmount, 2)) * st.vigOn : 0;
      const closer = eye ? WINDUP_BREATH_DARKEN * (eye.breath || 0) * st.vigOn : 0;
      let vig = st.vig;
      if (floor && edges + closer > 0.004) {
        const w = floor.clientWidth;
        const h = floor.clientHeight;
        if (!vig || !vig.el.isConnected || vig.w !== w || vig.h !== h) {
          if (vig) vig.el.remove();
          const el = document.createElement('div');
          el.className = 'bsf-vignette';
          el.style.cssText = 'position:absolute;inset:0;z-index:37;pointer-events:none;overflow:hidden';
          const reach = Math.hypot(w, h);
          const sheet = (stops) => {
            const one = document.createElement('div');
            // (Three times the picture each way, the clear middle of it slid onto the bomb.)
            one.style.cssText = `position:absolute;left:${-w}px;top:${-h}px;width:${w * 3}px;height:${h * 3}px;opacity:0;` +
              `background:radial-gradient(circle ${(reach * 0.9).toFixed(0)}px at 50% 50%, ${stops})`;
            el.appendChild(one);
            return one;
          };
          vig = st.vig = { el, w, h, shown: true,
            edges: sheet('rgba(0,0,0,0) 10%, rgba(0,0,0,1) 100%'),
            closer: sheet('rgba(0,0,0,0) 10%, rgba(0,0,0,0.45) 50%, rgba(0,0,0,1) 100%') };
          floor.appendChild(el);
        }
        if (!vig.shown) vig.el.style.display = '';
        vig.shown = true;
        const move = `translate3d(${(eye.tx + eye.z * (eye.bx === undefined ? w / 2 : eye.bx) - w / 2).toFixed(1)}px,${(eye.ty + eye.z * (eye.by === undefined ? h * 0.78 : eye.by) - h / 2).toFixed(1)}px,0)`;
        vig.edges.style.transform = move;
        vig.closer.style.transform = move;
        vig.edges.style.opacity = edges.toFixed(3);
        vig.closer.style.opacity = closer.toFixed(3);
      } else if (vig && vig.shown) {
        vig.shown = false;
        vig.el.style.display = 'none';
      }
    }
    let filter = invert;
    if (st.camNow) applyDepth(st, st.camNow);
    else if (st.depth) clearDepth(st);
    // Whether the lens and the soft focus are in use is settled while the
    // camera is out, and then holds for the whole of its next move in:
    // switching either on or off part way (for the impact frames, or because
    // the effects were made cheaper just then) shows as a flicker, of the
    // top bar most of all, whose lettering is drawn differently under a filter.
    if (!st.camNow || st.lensOk === undefined) {
      // (Never left out to save work: making the effects cheaper only ever makes them coarser.)
      st.lensOk = true;
    }
    const bend = LENS_BULGE > 0 && st.camNow && st.lensOk && !skipping.has('lens') ? st.camU * CAM_NEAR_PX * (1 + WINDUP_BREATH_LENS * (st.camNow.breath || 0)) : 0;
    if (bend > 0.01) {
      const lens = lensFilter(st, bend);
      if (lens) filter = filter ? `${filter} ${lens}` : lens;
    } else if (st.lens && !st.camNow && st.heat <= 0) {      // (kept from one camera move to the next: built once)
      st.lens.holder.remove();
      st.lens = null;
    }
    // The window's contents as a whole only shake (and that only when the
    // window is maximised: see updateShake).
    const scale = Math.abs(st.shakeZoom - 1) < 0.0005 ? '' : st.shakeZoom.toFixed(4);
    const tx = st.shakeX || 0;
    const ty = st.shakeY || 0;
    const translate = Math.abs(tx) < 0.05 && Math.abs(ty) < 0.05 ? '' : `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
    const look = filter + '|' + scale + '|' + translate + '|' + (st.lens ? st.lens.scale : '');
    if (look === st.lookWas) return;
    st.lookWas = look;
    st.game.style.filter = filter;
    st.game.style.scale = scale;
    st.game.style.translate = translate;
    st.game.style.transformOrigin = '';
  }
  function startAnimating() {
    if (rafId) return;
    lastFrame = performance.now();
    rafId = nativeRaf.call(window, frame);
  }

  // ---- Controls ---------------------------------------------------------------
  // The game's Arm/Stop button is the first button in its right-hand controls.
  const STOP_BUTTON = '.bos-bombsquad-topcontrols > .bos-bombsquad-topbtn';

  // Stops and re-arms a window's line, which gives it a fresh bomb.
  function restartLine(st) {
    const stop = st.ui && st.ui.stop;
    if (!stop || !stop.isConnected) return;
    runAs(st, () => {
      if (!stop.classList.contains('is-arm')) stop.click();
      stop.click();
    });
    st.lastPad = null;
  }

  // MAX-: fail the same bomb again and again. The game only takes one answer per
  // bomb, because the first one switches the bomb's timer off. `arm` is the game
  // step that switches the timer on, so each round re-runs it and then clicks the
  // wrong answer again; the game charges the loss every time. The explosion
  // sequence each loss would start is discarded, so no bomb ever goes off and the
  // belt never moves. Runs in slices until MAX- is left.
  function failBurst(st, arm, submit, pad, since) {
    if (!st.farming || st.speed !== SPEED_MINUS || !submit.isConnected) {
      if (!st.farming) st.minus = null;
      return;
    }
    const start = performance.now();
    st.minus = { arm, pad };           // the bomb currently being failed (see setSpeed)
    if (start - since >= MINUS_BOMB_MS) {
      st.minus = null;
      // Time for a new puzzle. The cheapest way to get one is to solve this bomb
      // properly, once: the game then brings the next bomb itself, with no
      // explosion to download or play. (That one solve pays the usual $50.)
      try {
        runAs(st, () => {
          arm.fn.apply(arm.self, arm.args);
          solvePad(pad, false);
        });
      } catch (err) {
        warn(`#${st.id}`, 'could not move on to a new bomb', err);
      }
      // If the game did not take it, fall back to restarting the line.
      nativeSetTimeout.call(window, () => {
        if (st.farming && st.speed === SPEED_MINUS && st.lastPad === pad && pad.isConnected) restartLine(st);
      }, 1500);
      return;
    }
    let losses = 0;
    pauseBalanceWatch();
    droppingFor = st;
    const unquiet = quietWrites(st, null);
    try {
      runAs(st, () => {
        do {
          for (let i = 0; i < 64; i++) {
            arm.fn.apply(arm.self, arm.args);
            submit.click();
          }
          losses += 64;
        } while (performance.now() - start < PLUS_BURST_MS);
      });
    } finally {
      unquiet();
      droppingFor = null;
      resumeBalanceWatch();
    }
    st.earned -= losses * LOSS;
    st.extraPayouts += losses;
    runInstantly(() => failBurst(st, arm, submit, pad, since), 0, []);
  }

  // Going to a speed that does not show the shutters while they are closed: a
  // copy of them plays the opening movement once, in place of the real ones
  // simply vanishing.
  function playShutterOpen(st) {
    const real = st.game.querySelector('.bos-bombsquad-shutters');
    if (!real || !real.classList.contains('is-closed')) return;
    st.game.querySelectorAll('.bsf-shutter-ghost').forEach((el) => el.remove());
    const ms = inlineMs(real, '--shutter-ms') || 220;
    const ghost = real.cloneNode(true);
    ghost.classList.add('bsf-shutter-ghost');
    ghost.style.setProperty('--shutter-ms', ms + 'ms', 'important'); // at the normal pace, whatever the speed
    ghost.style.pointerEvents = 'none';
    real.after(ghost);
    void ghost.offsetWidth;
    ghost.classList.replace('is-closed', 'is-open');
    nativeSetTimeout.call(window, () => ghost.remove(), ms + 80);
  }

  // The shutters come back into view playing their closing movement, rather than
  // simply being shut: shown open for an instant, then closed as the game has them.
  function playShutterClose(st) {
    st.styleKey = null;
    syncSpeedStyle(st);
    const shutters = st.game.querySelector('.bos-bombsquad-shutters');
    if (!shutters || !shutters.classList.contains('is-closed')) return;
    // Jump to the open position without any movement, then let the normal
    // closing movement run from there.
    const panels = [...shutters.children];
    for (const panel of panels) panel.style.transition = 'none';
    shutters.classList.replace('is-closed', 'is-open');
    void shutters.offsetWidth;
    for (const panel of panels) panel.style.transition = '';
    shutters.classList.replace('is-open', 'is-closed');
  }

  function setSpeed(st, value) {
    if (st.speed !== value) log(`#${st.id}`, 'speed', speedLabel(value));
    const leavingMinus = st.speed === SPEED_MINUS && value !== SPEED_MINUS;
    if (st.farming && value >= STATIONARY_FROM && st.speed < STATIONARY_FROM) {
      // Entering a MAX mode: note where the game's bombs are right now, so the MAX
      // belt can start with bombs in those spots and carry them off, rather than
      // have them vanish.
      const bay = st.game.querySelector('.bos-bombsquad-bay');
      if (st.depth) {
        clearDepth(st);                              // (measured with every layer where it belongs)
        st.camNow = null;
      }
      const bayBox = bay && bay.getBoundingClientRect();
      st.adopt = { at: performance.now(), xs: [] };
      if (bayBox && bayBox.width) {
        for (const car of bay.querySelectorAll(`${REAL_SLOT} .bos-bombsquad-car`)) {
          const box = car.getBoundingClientRect();
          if (box.width && box.right > bayBox.left && box.left < bayBox.right) {
            st.adopt.xs.push(box.left + box.width / 2 - (bayBox.left + bayBox.width / 2));
          }
        }
      }
    }
    const leavingMax = st.farming && st.speed >= STATIONARY_FROM && value < STATIONARY_FROM;
    if (st.farming && st.speed < HIDE_SHUTTERS_FROM && value >= HIDE_SHUTTERS_FROM) playShutterOpen(st);
    st.speed = value;
    st.coast = leavingMax || (st.coast && st.farming && value < STATIONARY_FROM);
    if (leavingMax) st.coastCar = undefined;
    // Back to a speed that shows the shutters: they close over the puzzle (see updateParade).
    st.shutterClose = leavingMax && value < HIDE_SHUTTERS_FROM;
    if (leavingMax) st.coastSince = performance.now();
    // Re-time what is already waiting before anything new is started below, so
    // that new timers are not mistaken for ones made at the old speed.
    applyPace(st);
    syncSpeedStyle(st);         // the look of the new speed applies at once
    // MAX- leaves its current bomb failed and waiting. To carry on, that bomb is
    // solved properly once, and the game moves on by itself at the new speed. (The
    // line is not stopped and re-armed: that would restart the music and reset
    // the balance display.)
    if (leavingMinus && st.farming) {
      const parked = st.minus;
      st.minus = null;
      if (parked && parked.pad.isConnected) {
        try {
          runAs(st, () => {
            parked.arm.fn.apply(parked.arm.self, parked.arm.args);
            solvePad(parked.pad, false);
          });
        } catch (err) {
          warn(`#${st.id}`, 'could not carry on from MAX-', err);
        }
        // Last resort only, if the game did not take it and the line is stuck.
        nativeSetTimeout.call(window, () => {
          if (st.farming && st.speed !== SPEED_MINUS && st.lastPad === parked.pad && parked.pad.isConnected && !st.cleared) {
            warn(`#${st.id}`, 'line stuck after MAX-, restarting it');
            restartLine(st);
          }
        }, 8000);
      }
    }
    if (st.ui) st.ui.speedBtn.textContent = speedLabel(value);
  }

  function setFarming(st, on) {
    const shuttersWereHidden = !on && (st.speed >= HIDE_SHUTTERS_FROM || st.coast);
    st.farming = on;
    st.coast = false;
    st.entryHold = null;       // the line is about to be stopped or re-armed anyway
    log(`#${st.id}`, 'farming', on ? 'ON' : 'OFF');
    setSpeed(st, SPEEDS[0]); // always back to 1x when farming is switched on or off
    if (on) {
      st.farmStart = Date.now();
      st.earned = 0;
      st.samples = [{ t: st.farmStart, earned: 0 }];
      st.clears = 0;
      st.extraPayouts = 0;
      st.scaledTimers = 0;
    }
    st.ui.btn.setAttribute('aria-pressed', String(on));
    // Farming on means the line runs; farming off means it is stopped. The game's
    // own Arm/Stop button (hidden while farming) is clicked if it disagrees.
    const stop = st.ui.stop;
    if (stop && stop.isConnected && stop.classList.contains('is-arm') === on) {
      log(`#${st.id}`, on ? 'line was stopped, clicking Arm' : 'clicking Stop');
      runAs(st, () => stop.click());
    }
    // Farming switched off from a speed that hid the shutters: they close into view.
    if (shuttersWereHidden) playShutterClose(st);
    startAnimating();
  }

  function makeRateBox(unit, perMin, title) {
    const box = document.createElement('div');
    box.className = 'bos-bombsquad-balance bsf-rate'; // the site's balance-box styling
    box.title = title;
    box.style.minWidth = '0';
    box.style.alignItems = 'baseline';
    box.style.whiteSpace = 'nowrap';
    const value = document.createElement('span');
    value.style.flex = '0 0 auto';
    const label = document.createElement('span');
    label.style.flex = '0 0 auto';
    label.textContent = unit;
    box.append(value, label);
    box._value = value;
    box._label = label;
    box._perMin = perMin;
    return box;
  }

  function ensureUi(st) {
    if (st.ui && st.ui.btn.isConnected) return true;
    const game = st.game;
    const balance = game.querySelector(BALANCE);
    if (!balance) return false;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bos-bombsquad-topbtn bsf-farm';
    btn.textContent = 'FARM BUGMONEYS';
    btn.title = 'Solve every bomb automatically';
    btn.setAttribute('aria-pressed', String(st.farming));
    btn.addEventListener('click', () => setFarming(st, !st.farming));

    // Payout button: an up arrow in the balance box's style, right of the balance.
    const payout = document.createElement('div');
    payout.className = 'bos-bombsquad-balance bsf-payout';
    payout.setAttribute('role', 'button');
    payout.tabIndex = 0;
    payout.title = 'Pay this window\'s balance into your wallet now';
    payout.setAttribute('aria-label', 'Pay out');
    // Two icons in the same space, so the button is the same width with either:
    // the pay-out arrow, and the bin shown in discard mode.
    payout.innerHTML = `<svg viewBox="0 0 10 12" width="${PAYOUT_ICON_PX}" height="${PAYOUT_ICON_PX * 1.2}" aria-hidden="true">` +
      '<path class="bsf-icon-pay" d="M5 0.5 L9.5 5.5 H6.3 V11.5 H3.7 V5.5 H0.5 Z" fill="currentColor"/>' +
      '<path class="bsf-icon-bin" style="display:none" fill="currentColor" fill-rule="evenodd" ' +
      'd="M3.6 0.5 H6.4 V1.7 H9.5 V3.1 H0.5 V1.7 H3.6 Z M1.4 4 H8.6 L8 11.5 H2 Z M3.5 5.3 V10.2 H4.4 V5.3 Z M5.6 5.3 V10.2 H6.5 V5.3 Z"/></svg>';
    Object.assign(payout.style, {
      minWidth: '0', paddingLeft: PAYOUT_PAD_PX + 'px', paddingRight: PAYOUT_PAD_PX + 'px',
      justifyContent: 'center', cursor: 'pointer', display: 'none',
    });
    payout.addEventListener('click', () => { if (st.farming) payOut(st); });
    payout.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (st.farming) payOut(st);
      }
    });
    payout.addEventListener('mouseenter', () => { st.hovered = true; startAnimating(); });
    payout.addEventListener('mouseleave', () => { st.hovered = false; startAnimating(); });
    balance.after(payout);
    payout.after(btn);

    // Shift-click the balance: discard mode on or off for this window.
    // (Handled for all windows at once, further up: see balanceAt.)

    // Correct the game's rounding slip in the balance text whenever it is written.
    watchBalance(balance);
    shadowBalance(st, balance);

    // Speed button: a plain top-bar button, right of FARM BUGMONEYS.
    const speedBtn = document.createElement('button');
    speedBtn.type = 'button';
    speedBtn.className = 'bos-bombsquad-topbtn bsf-speed';
    speedBtn.textContent = speedLabel(st.speed);
    speedBtn.title = 'Game speed while farming';
    speedBtn.addEventListener('click', (event) => {
      if (!st.farming) return;
      // Shift-click from any speed selects MAX+. A plain click steps through the
      // normal speeds (and leaves MAX+ for the first of them).
      // Shift-click again on MAX+ flips to MAX-, and back.
      if (event.shiftKey) setSpeed(st, st.speed === SPEED_PLUS ? SPEED_MINUS : SPEED_PLUS);
      else setSpeed(st, SPEEDS[(SPEEDS.indexOf(st.speed) + 1) % SPEEDS.length]);
      if (st.speed > 1 && !gameTimerSource) warn('game timer helper not recognised yet; speed-up starts once it is');
    });
    speedBtn.addEventListener('mouseenter', () => { st.speedHovered = true; startAnimating(); });
    speedBtn.addEventListener('mouseleave', () => { st.speedHovered = false; startAnimating(); });
    // No focus ring after a click (a shift-click otherwise leaves one behind).
    speedBtn.style.outline = 'none';
    speedBtn.addEventListener('mouseup', () => speedBtn.blur());
    btn.after(speedBtn);

    // Rate readouts: boxes in the balance box's style, right of the speed button.
    const perMin = makeRateBox('/min', 1, 'Earnings per minute, over the last 5 minutes');
    const perHour = makeRateBox('/hour', 60, 'Earnings per hour at that rate');
    speedBtn.after(perMin, perHour);

    // The balance text changes on every bomb. Containment stops that from making
    // the browser re-lay-out anything outside the balance box.
    balance.style.contain = 'layout style paint';

    st.ui = { balance, payout, btn, speedBtn, rates: [perMin, perHour], stop: game.querySelector(STOP_BUTTON) };
    if (!st.payoutFn) st.payoutFn = payoutFns.get(game) || null;
    st.sizingKey = '';
    st.needsPaint = true;

    const slot = game.querySelector(REAL_SLOT);
    if (slot) {
      artObserver.observe(slot, { childList: true });
      adoptArt(slot.querySelector('.bos-bombsquad-art'));
    }
    syncSizing(st);
    paint(st);
    log(`#${st.id}`, 'buttons added to top bar');
    if (st.farming) startAnimating();
    return true;
  }

  // ---- Solving ------------------------------------------------------------------
  const describe = (pad) => ({
    topic: pad.querySelector('.bd-topic')?.textContent,
    display: pad.querySelector('.bd-lcd')?.textContent,
  });

  // Looks at one window's board and answers it if it can. Called right after each
  // of that window's game timers fires (instant), and from the poll as a fallback.
  function solveStep(st, fromGameTimer) {
    if (!st.farming) return;
    const game = st.game;
    // Per-bomb messages would flood the console (and slow the page) above 1x, so
    // they are replaced by a once-a-second summary.
    const bombLog = (...a) => { if (st.speed === 1 && !st.coast) log(`#${st.id}`, ...a); };

    // Earnings are counted from what happens to each bomb, not from the balance
    // text, because that text is rounded once it passes $1,000.
    const boom = !!game.querySelector('.bos-bombsquad-boom');
    if (boom && !st.lastBoom) {
      st.earned -= LOSS;
      warn(`#${st.id}`, 'bomb exploded, -$' + LOSS, rateText(st));
    }
    st.lastBoom = boom;

    const shutters = game.querySelector('.bos-bombsquad-shutters');
    if (st.speed === 1) {
      const shutterState = shutters ? shutters.className : 'missing';
      if (shutterState !== st.lastShutter) {
        bombLog('shutters:', shutterState);
        st.lastShutter = shutterState;
      }
    }

    const pad = game.querySelector('.bd-pad');
    const lcd = pad && pad.querySelector('.bd-lcd');
    if (!pad || !lcd) return;
    const clear = lcd.classList.contains('is-clear');
    if (clear && pad === st.lastPad && !st.cleared) {
      st.cleared = true;
      st.earned += WIN;
      st.clears += 1;
      bombLog('CLEAR after', st.tries, st.tries === 1 ? 'try' : 'tries', '| +$' + WIN, rateText(st));
    }
    // Answers only count once the shutters have opened and the timer is running.
    if (clear || !shutters || !shutters.classList.contains('is-open')) return;

    const now = Date.now();
    if (pad !== st.lastPad) {
      st.lastPad = pad;
      st.seenAt = now;
      st.lastTry = 0;
      st.tries = 0;
      st.cleared = false;
      st.accepted = false;
      bombLog('new puzzle', describe(pad));
    }
    // Once the game has taken an answer, never click again: a second accepted
    // click would pay out and advance the belt twice.
    if (st.accepted) return;
    // An answer sent before the bomb's timer starts is ignored by the game, so
    // unanswered puzzles are retried. Right after a game timer we try at once
    // (that is exactly when the timer may have started); on the poll we wait
    // for the shutters first.
    const immediate = fromGameTimer && ANSWER_DELAY_MS === 0;
    // Only shorten our own waits if the game's timers are really being shortened.
    const pace = gameTimerSource ? st.speed : 1;
    if (!immediate && (now - st.seenAt < 300 / pace + ANSWER_DELAY_MS || now - st.lastTry < 500 / pace)) return;
    st.lastTry = now;
    st.tries += 1;
    answering = st;
    answerAccepted = false;
    try {
      // Run as this window, so the timers the game starts in response are its own.
      const minus = st.speed === SPEED_MINUS;
      const result = runAs(st, () => solvePad(pad, minus));
      if (answerAccepted) st.accepted = true;
      if (minus && st.accepted && result) {
        st.earned -= LOSS;
        if (fromGameTimer && lastGameCall) {
          // The step that just ran is the one that switched this bomb's timer on.
          const arm = lastGameCall;
          const since = performance.now();
          runInstantly(() => failBurst(st, arm, result.submit, pad, since), 0, []);
        } else {
          // Answered from the fallback poll, so that step is not to hand. Start a
          // fresh bomb; its steps will come through the fast path.
          restartLine(st);
        }
      }
      if (result === null) warn(`#${st.id}`, 'could not answer this puzzle', describe(pad), pad.outerHTML);
      else bombLog('try', st.tries, '-> answered', result.answer, st.accepted ? '(accepted)' : '(not accepted yet)', describe(pad));
    } catch (err) {
      warn(`#${st.id}`, 'solver threw', err, pad.outerHTML);
    } finally {
      answering = null;
    }
  }

  // ---- Poll -----------------------------------------------------------------------
  // Finds windows, builds their buttons, keeps their styling in step and acts as
  // the solver's fallback. The fast path is solveStep running off the game's own
  // timers, so this does not need to be quick.
  const POLL_MS = 20;
  let tick = 0;
  // Freeze detector: this loop should run every POLL_MS. If the page was visible
  // and the loop was held up for a long stretch, something blocked the page; the
  // log says for how long, what each window was doing, and how long this loop's
  // own previous pass took (a small number there means the hold-up was not here).
  let lastPoll = performance.now();
  let lastPollCost = 0;
  let lastSlowReport = 0;
  let hiddenRecently = document.visibilityState !== 'visible';
  document.addEventListener('visibilitychange', () => { hiddenRecently = true; });
  nativeSetInterval.call(window, () => {
    const pollStart = performance.now();
    const stall = pollStart - lastPoll;
    if (stall > 150 && !hiddenRecently && document.visibilityState === 'visible') {
      const modes = [...states.values()].map((st) => `#${st.id} ${st.farming ? speedLabel(st.speed) : 'off'}`).join(', ');
      warn('page froze for', Math.round(stall), 'ms |', modes || 'no windows',
        '| previous pass of this loop took', Math.round(lastPollCost), 'ms',
        '| explosions:', boom.state,
        performance.memory ? '| memory ' + Math.round(performance.memory.usedJSHeapSize / 1e6) + ' MB' : '');
    }
    if (document.visibilityState === 'visible') hiddenRecently = false;
    tick += 1;
    for (const game of document.querySelectorAll('.bos-bombsquad')) {
      const st = getState(game);
      if (!ensureUi(st)) continue;
      syncSpeedStyle(st);
      // Roughly once a second, pick up any change to the site's fonts or spacing.
      // (Every ten seconds in the MAX modes, where the page has no time to spare.)
      if (tick % (st.farming && st.speed >= INSTANT_FROM ? 500 : 50) === 0) syncSizing(st);

      // Balance changes show what the game made of each answer: +$50 solved, -$75 exploded.
      if (st.speed === 1) {
        const balance = st.ui.balance.textContent;
        if (balance !== st.lastBalance) {
          if (st.lastBalance !== null) log(`#${st.id}`, 'balance', st.lastBalance, '->', balance);
          st.lastBalance = balance;
        }
      }

      solveStep(st, false);
      if (st.farming) sampleEarnings(st, Date.now());

      if (st.farming && st.speed > 1 && Date.now() - st.lastSummary >= 1000) {
        st.lastSummary = Date.now();
        log(`#${st.id}`, `${speedLabel(st.speed)}:`, st.clears, 'bombs cleared since farming started,',
          st.extraPayouts ? st.extraPayouts + ' extra payouts,' : '', rateText(st), '|', st.scaledTimers, st.speed >= INSTANT_FROM ? 'timers skipped' : 'timers shortened');
      }
    }
    // Forget windows that have been closed.
    if (tick % 50 === 0) {
      for (const st of [...states.values()]) {
        if (!st.game.isConnected) dropState(st);
      }
    }
    lastPoll = performance.now();
    lastPollCost = lastPoll - pollStart;
    // This loop itself being slow is reported too, at most once every two seconds.
    if (lastPollCost > 40 && lastPoll - lastSlowReport > 2000 && document.visibilityState === 'visible') {
      lastSlowReport = lastPoll;
      warn('the script\'s own loop took', Math.round(lastPollCost), 'ms', tick % 50 === 0 ? '(a once-a-second pass)' : '(an ordinary pass)');
    }
  }, POLL_MS);
})();
