// ==UserScript==
// @name         BombSquad: FARM BUGMONEYS
// @namespace    bombsquad-farm
// @version      2.40.0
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
  const PARADE_SPEED = 10;     // the MAX belt runs at this many times the game's belt speed
  const MINUS_BOMB_MS = 500;   // at MAX-, how long each bomb is failed before a new one is fetched
  const SPEED_LABELS = { 100: 'MAX', 1000: 'MAX+', 2000: 'MAX-' }; // shown instead of "100x"
  const speedLabel = (v) => SPEED_LABELS[v] || v + 'x';
  // Hue spread between the gradient's corners at particular speeds (default HUE_GAP).
  // MAX stretches the gradient into a full rainbow.
  const SPEED_LOOK = { 100: { gap: 360 }, 1000: { gap: 360 }, 2000: { gap: 360 } };
  const HIDE_SHUTTERS_FROM = 10; // from this speed up, the shutters are hidden
  const INSTANT_FROM = 100;    // from this speed up, the game's waits are skipped entirely
  const INSTANT_SLICE_MS = 16; // how long to run flat out before letting the page breathe
  const STATIONARY_FROM = 100; // from this speed up, the belt and bomb stand still
  const RATE_WINDOW_MS = 300000; // the /min and /hour rates cover this much recent time
  // Mini explosions drawn over the play area, per second, at particular speeds.
  const FX_PER_SEC = { 1000: 20, 2000: 20 };   // mini explosions: MAX+ and MAX- only
  const FX_MAX_ACTIVE = 70;
  // MAX+ and MAX-: one big explosion about every second, rising from the bottom
  // edge, each with a small shake of the whole BugOS window.
  const BIG_BOOM_EVERY_MS = [600, 1500];
  const BIG_BOOM_HEIGHT = [0.95, 1.5]; // of the window's height: a random size, up to well past the top
  const BIG_BOOM_BELOW = 0.1;          // this much of the picture sits below the bottom edge
  const SHAKE_MS = 850;
  const SHAKE_PX = 32;                 // furthest the window moves
  const SHAKE_MAX_ZOOM = 1.1;          // maximised window: the contents shake instead, zoomed this much so no edge shows
  // MAX+ and MAX-: a red-orange wash over the play area, underneath the explosions.
  // (At MAX- the whole window is inverted, so it comes out as the inverse colour.)
  const TINT_COLOR = '255, 56, 16';
  const TINT_ALPHA = 0.3;
  const TINT_FADE_MS = 1200; // the wash takes a little while to come and go
  const TINT_TOPBAR = 0.5;   // the top bar gets this share of the play area's wash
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
  const FIRE_WIDTH_PX = [420, 900];
  const FIRE_BIGGER_AT_PLUS_MINUS = 1.9;   // MAX+ and MAX-: the fire is this many times the size    // width of a fire's frame at the reference play area (BOOM_REF_AREA); scales with the area like the explosions
  // Every MAX mode: faint smoke drifting across the top of the window, over the top bar too.
  const SMOKE_ALPHA = 0.65;            // per layer, at most; three layers overlap
  const SMOKE_DENSER_AT_PLUS_MINUS = 1.7;  // MAX+ and MAX-: the smoke is this many times as dense
  const SMOKE_DEPTH = 0.55;            // how far down the window the smoke layer reaches
  // The order things start in when a MAX mode comes on: fire at once, then the
  // sparks, then the smoke gathering at the top.
  const SPARKS_AFTER_MS = 350;
  const SMOKE_AFTER_MS = 800;
  const SMOKE_BUILD_MS = 7000;         // it collects at the top first and slowly thickens and spreads downwards
  // Every MAX mode: little sparks that fly up from the bottom of the play area.
  const SPARKS_PER_SEC = 180;  // for a play area 640 px wide; scales with the width
  const SPARKS_MAX = 700;
  // Share of the full wash at each speed: plain MAX gets only a slight one.
  const TINT_AT = (speed) => (speed === SPEED_PLUS || speed === SPEED_MINUS ? 1 : speed >= STATIONARY_FROM ? 0.2 : 0);
  // The game's own explosion animation, which sits in the same folder as the bomb
  // picture. If the game is ever seen loading its explosion from somewhere else,
  // that address is used instead.
  const BOOM_FILE = 'Fire Burn Sticker by Perfoam.gif';
  const BOOM_FRAME_PX = 480;   // widest a stored frame may be (only the part that gets played is kept)
  // Explosions keep the same share of the play area whatever the window size:
  // at this area (below the top bar, in CSS px) they are the size given below,
  // and they grow or shrink with the square root of the area from there.
  const BOOM_REF_AREA = 520 * 433;
  // Explosion width as a share of the bomb picture's width on screen (about 3/4).
  const BOOM_WIDTH_OF_BOMB = [0.66, 0.84];
  const BOOM_WIDTH_FALLBACK_PX = 188;
  const BOOM_PLAY_MS = [650, 1100];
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
  log('userscript loaded, v2.40.0', location.href);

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
      heatFor: 0,          // ms the MAX look has been on (0 when off)
      heat: 0,             // 0..1, eased: fire, sparks and smoke of the MAX modes
      smoke: null,
      tint: 0,             // 0..1, eased: strength of the MAX+/MAX- colour wash
      invert: 0,           // 0..1, eased: how far the window's colours are inverted
      fx: null,            // explosion overlay: { canvas, ctx, list, carry }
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
  function tidyBalance(balance) {
    const text = balance.textContent;
    const m = /^(-?)\$(\d+(?:\.\d+)?)([A-Za-z]+)$/.exec(text);
    if (!m || !SUFFIX_VALUE.has(m[3].toUpperCase())) return;
    const fixed = formatMoney((m[1] ? -1 : 1) * Number(m[2]) * SUFFIX_VALUE.get(m[3].toUpperCase()));
    if (fixed !== text) balance.textContent = fixed;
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
  function quietWrites(st, lcd) {
    const balance = st.ui && st.ui.balance;
    let balanceText = null;
    if (balance) {
      Object.defineProperty(balance, 'textContent', {
        configurable: true,
        get() { return balanceText !== null ? balanceText : textContentGet.call(this); },
        set(value) { balanceText = String(value); },
      });
    }
    if (lcd) {
      // The display already says what each of these writes would make it say.
      Object.defineProperty(lcd, 'textContent', { configurable: true, get() { return textContentGet.call(this); }, set() {} });
      Object.defineProperty(lcd, 'className', { configurable: true, get() { return this.getAttribute('class') || ''; }, set() {} });
      Object.defineProperty(lcd, 'replaceChildren', { configurable: true, value() {} });
    }
    return () => {
      if (balance) {
        delete balance.textContent;
        if (balanceText !== null) balance.textContent = balanceText;
      }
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
  const payoutFns = new WeakMap();
  let payoutSource = null;
  const nativeAddEventListener = window.addEventListener;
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
          payoutFns.set(fresh[fresh.length - 1], listener);
        }
      }
    } catch (err) { /* never break the page's listeners */ }
    return nativeAddEventListener.call(this || window, type, listener, ...rest);
  };
  function payOut(st) {
    const fn = st.payoutFn || payoutFns.get(st.game);
    if (!fn) {
      warn(`#${st.id}`, 'no payout routine captured for this window (it was opened before the script loaded); close and reopen the window');
      return;
    }
    log(`#${st.id}`, 'paying out', st.ui.balance.textContent, '(plus anything banked earlier in this window)');
    runAs(st, () => fn.call(window, new Event('pagehide')));
  }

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
      warn('could not load the game\'s explosion animation; there will be no mini explosions', err);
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
    par.slot.appendChild(el);
    const car = { x, el, img };
    par.cars.push(car);
    return car;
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
    const factor = want ? PARADE_SPEED : st.farming ? st.speed : 1;
    const target = par.dir * par.speed * factor;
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
    const timer = want ? st.game.querySelector(`${REAL_SLOT} .bos-bombsquad-timer-pad`) : null;
    for (const car of par.cars) {
      car.el.style.transform = `translate(${car.x.toFixed(2)}px)`;
      if (timer) {
        const copy = timer.cloneNode(true);
        if (car.timer) car.timer.replaceWith(copy);
        else car.el.appendChild(copy);
        car.timer = copy;
      }
    }
    const beltShift = (((par.beltX % par.tile) + par.tile) % par.tile) - par.tile;
    par.belt.style.transform = `translate(${beltShift.toFixed(2)}px)`;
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
    // The payout button only exists while farming. When it is absent the balance
    // box is wider by exactly its width, so the button to their right stays put
    // and the balance text (left-aligned at the same padding) does not move.
    payout.style.display = mix > 0 ? '' : 'none';
    const negative = balance.textContent.trim().startsWith('-');
    balance.style.minWidth = st.balanceBase + (negative ? st.minusWidth : 0) + (mix > 0 ? 0 : st.payoutWidth) + 'px';
    payout.firstChild.style.opacity = String(m);
    const parts = [
      { el: balance, bg: BAL_BG, text: BAL_TEXT },
      { el: payout, bg: BAL_BG, text: BAL_TEXT, tint: ease(st.hover) },
      { el: btn, bg: BTN_BG, text: BTN_TEXT },
    ];
    if (mix <= 0) {
      for (const { el } of parts) {
        for (const prop of ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
          'backgroundOrigin', 'color']) el.style[prop] = '';
      }
    } else {
      // Wide spreads need intermediate stops, or the two ends would blend straight
      // across instead of going round the colour wheel.
      const steps = Math.max(1, Math.ceil(st.hueGap / 30));
      const stops = (bg) => Array.from({ length: steps + 1 }, (_, k) =>
        `oklch(${bg.l} ${bg.c} ${((hue + (st.hueGap * k) / steps) % 360).toFixed(2)} / ${m})`).join(', ');
      // Complement of the colour at the exact centre of the gradient.
      const hText = (hue + st.hueGap / 2 + 180) % 360;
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

    if (st.farming && (st.speed >= STATIONARY_FROM || st.coast)) updateMirror(st);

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

  // ---- Mini explosions ---------------------------------------------------------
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
    st.fx = { canvas, ctx: canvas.getContext('2d'), list: [], carry: 0, sparks: [], sparkCarry: 0, fires: [], fireCarry: 0, w: 0, h: 0 };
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
      smokeTextures = [95, 185].map((grey) => {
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
    return smokeTextures[dark ? 0 : 1];
  }
  // Three sheets of the texture at different sizes, sliding sideways at
  // different speeds (one against the others) and bobbing a little.
  const SMOKE_LAYERS = [
    { dark: false, tile: 1.6, speed: 10, rise: 16, alpha: 1 },
    { dark: true, tile: 1.1, speed: -16, rise: 26, alpha: 0.8 },
    { dark: false, tile: 0.8, speed: 22, rise: 38, alpha: 0.8 },
    { dark: false, tile: 0.55, speed: -30, rise: 50, alpha: 0.5 },
  ];
  function updateSmoke(st, dt) {
    let sm = st.smoke;
    if (st.heat <= 0 && st.tint <= 0) {
      if (sm && sm.canvas.style.display !== 'none') sm.canvas.style.display = 'none';
      return;
    }
    const floor = st.game.querySelector('.bos-bombsquad-floor');
    if (!floor) return;
    if (!sm || !sm.canvas.isConnected) {
      const canvas = document.createElement('canvas');
      canvas.className = 'bsf-smoke';
      canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:31;pointer-events:none;display:none';
      floor.appendChild(canvas);
      sm = st.smoke = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, time: Math.random() * 100 };
    }
    const w = floor.clientWidth;
    const h = Math.round(floor.clientHeight * SMOKE_DEPTH);
    if (w < 1 || h < 1) return;
    if (sm.w !== w || sm.h !== h) {
      sm.w = w;
      sm.h = h;
      sm.canvas.style.width = w + 'px';
      sm.canvas.style.height = h + 'px';
      sm.canvas.width = w;       // a rough texture: no need for more detail than this
      sm.canvas.height = h;
    }
    sm.canvas.style.display = '';
    sm.time += dt / 1000;
    const { ctx } = sm;
    ctx.clearRect(0, 0, w, h);
    // It gathers a moment after the fire and sparks have started, and builds up.
    if (st.heatFor > 0) sm.built = Math.max(0, Math.min(1, (st.heatFor - SMOKE_AFTER_MS) / SMOKE_BUILD_MS));
    const built = sm.built || 0;
    // Denser in MAX+ and MAX-, easing over with the colour wash.
    const extra = 1 + (SMOKE_DENSER_AT_PLUS_MINUS - 1) * Math.max(0, Math.min(1, (st.tint - 0.2) / 0.8));
    const strength = ease(st.heat) * Math.min(1, 0.25 + built * 0.75) * Math.min(1, built * 12) * extra;
    for (const layer of SMOKE_LAYERS) {
      const texture = smokeTexture(layer.dark);
      const tileH = h * 0.8 * layer.tile;
      const tileW = tileH * (texture.width / texture.height);
      const shift = (((sm.time * layer.speed) % tileW) + tileW) % tileW;
      // It rises: the sheet slides upwards. Drawn as a repeating pattern, so
      // there are no joins where one copy of the texture meets the next.
      const lift = (sm.time * layer.rise) % tileH;
      sm.patterns = sm.patterns || new Map();
      let pattern = sm.patterns.get(texture);
      if (!pattern) sm.patterns.set(texture, (pattern = ctx.createPattern(texture, 'repeat')));
      pattern.setTransform(new DOMMatrix().translate(shift, -lift).scale(tileW / texture.width, tileH / texture.height));
      ctx.globalAlpha = Math.min(1, SMOKE_ALPHA * layer.alpha * strength);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
    // Thin out towards the bottom edge of the layer, so it has no visible end.
    ctx.globalCompositeOperation = 'destination-in';
    // (While it is still gathering, it only reaches part of the way down.)
    const fade = ctx.createLinearGradient(0, 0, 0, h * Math.max(0.1, built));
    // Densest at the very top, thinning steadily down to nothing by the middle
    // of the window.
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.25, 'rgba(0,0,0,0.52)');
    fade.addColorStop(0.55, 'rgba(0,0,0,0.24)');
    fade.addColorStop(0.8, 'rgba(0,0,0,0.08)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  // A short, fading shake of the BugOS window the game is in. The window is
  // moved the same way dragging moves it (its left/top), so everything that
  // depends on where the window is, such as the glass of its title bar, follows
  // along. A maximised window stays put (its edges would show the desktop):
  // there the contents shake instead, slightly zoomed in.
  function shakeRest(sh) {
    const el = sh.target;
    if (!el) return;
    if (sh.native) {
      // Put the window back, unless something else has moved it meanwhile.
      if (el.style.left === sh.wroteLeft) el.style.left = Math.round(sh.baseLeft) + 'px';
      if (el.style.top === sh.wroteTop) el.style.top = Math.round(sh.baseTop) + 'px';
    } else {
      el.style.translate = '';
      el.style.scale = '';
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
      shakeRest(sh);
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
    sh.age += dt;
    const t = sh.age / SHAKE_MS;
    if (t >= 1 || !st.farming) {
      shakeRest(sh);
      st.shake = null;
      return;
    }
    const decay = (1 - t) * (1 - t);
    let amp = SHAKE_PX * decay;
    if (maxed) {
      // Never further than the zoom covers.
      const room = (Math.min(target.offsetWidth, target.offsetHeight) * (SHAKE_MAX_ZOOM - 1)) / 2;
      amp = Math.min(amp, room);
      target.style.scale = String(1 + (SHAKE_MAX_ZOOM - 1) * Math.min(1, decay * 4));
    }
    const dx = Math.sin(sh.age * 0.085 + sh.a) * amp;
    const dy = Math.sin(sh.age * 0.11 + sh.b) * amp;
    if (sh.native) {
      sh.dx = dx;
      sh.dy = dy;
      target.style.left = (sh.baseLeft + dx).toFixed(2) + 'px';
      target.style.top = (sh.baseTop + dy).toFixed(2) + 'px';
      sh.wroteLeft = target.style.left;
      sh.wroteTop = target.style.top;
    } else {
      target.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
    }
  }
  function updateFx(st, dt) {
    updateShake(st, dt);
    // Fetched as soon as farming starts, so it is ready by the time a MAX mode is.
    if (st.farming && boom.state === 'idle') loadBoom();
    const perSec = st.farming ? FX_PER_SEC[st.speed] || 0 : 0;
    // The colour wash fades in and out over the same time as the other fades.
    const tintTarget = st.farming ? TINT_AT(st.speed) : 0;
    const tintStep = Math.min(dt, 100) / TINT_FADE_MS;
    st.tint = st.tint < tintTarget ? Math.min(tintTarget, st.tint + tintStep) : Math.max(tintTarget, st.tint - tintStep);
    // Fire, sparks and smoke belong to every MAX mode and fade the same way.
    const heatTarget = st.farming && st.speed >= STATIONARY_FROM ? 1 : 0;
    st.heat = Math.max(0, Math.min(1, st.heat + ((heatTarget ? 1 : -1) * Math.min(dt, 34)) / EASE_MS));
    st.heatFor = heatTarget ? st.heatFor + Math.min(dt, 100) : 0;
    updateSmoke(st, dt);
    if (!perSec) {
      // Leaving the MAX modes clears the explosions at once rather than letting
      // the last few play out.
      if (st.fx) {
        st.fx.list.length = 0;
        st.fx.carry = 0;
      }
    }
    if (!perSec && st.tint <= 0 && st.heat <= 0) {
      if (st.fx && st.fx.canvas.style.display !== 'none') {
        st.fx.list.length = 0;
        st.fx.carry = 0;
        st.fx.fires.length = 0;
        st.fx.fireCarry = 0;
        st.fx.sparks.length = 0;
        st.fx.sparkCarry = 0;
        st.fx.canvas.style.display = 'none';
      }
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
    const w = floor.clientWidth;
    const h = floor.clientHeight;
    const dpr = window.devicePixelRatio || 1;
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
    const useGif = boom.state === 'ready';

    // Only the game's own explosion animation is used; until it has loaded,
    // there are none.
    if (perSec && useGif) {
      fx.nextBoom = (fx.nextBoom === undefined ? 300 : fx.nextBoom) - dt;
      if (fx.nextBoom <= 0) {
        fx.nextBoom = BIG_BOOM_EVERY_MS[0] + Math.random() * (BIG_BOOM_EVERY_MS[1] - BIG_BOOM_EVERY_MS[0]);
        const height = h * (BIG_BOOM_HEIGHT[0] + Math.random() * (BIG_BOOM_HEIGHT[1] - BIG_BOOM_HEIGHT[0]));
        list.push({
          x: (0.12 + Math.random() * 0.76) * w,
          y: h + height * BIG_BOOM_BELOW - height / 2,       // its centre: the bottom edge is just out of view
          age: 0,
          life: BOOM_PLAY_MS[0] + Math.random() * (BOOM_PLAY_MS[1] - BOOM_PLAY_MS[0]),
          gif: true,
          width: (height * boom.w) / boom.h,
        });
        // (A shake still under way is restarted, keeping the window's true place.)
        st.shake = Object.assign(st.shake || {}, { age: 0, a: Math.random() * 6.28, b: Math.random() * 6.28 });
      }
    } else {
      fx.nextBoom = undefined;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (st.tint > 0) {
      // The top bar gets only a share of the play area's wash.
      ctx.fillStyle = `rgba(${TINT_COLOR}, ${(TINT_ALPHA * TINT_TOPBAR * st.tint).toFixed(3)})`;
      ctx.fillRect(0, 0, w, top);
      ctx.fillStyle = `rgba(${TINT_COLOR}, ${(TINT_ALPHA * st.tint).toFixed(3)})`;
      ctx.fillRect(0, top, w, h - top);
    }
    // Fire along the bottom: each one plays a short stretch of the burning
    // animation, fading in and out, so together they never visibly loop.
    const fire = boom.fire;
    const fires = fx.fires;
    if (fire && heatTarget) {
      const meanLife = (FIRE_LIFE_MS[0] + FIRE_LIFE_MS[1]) / 2;
      // Sized by the play area like the explosions, and as many as keep the
      // bottom edge equally covered at any size.
      const fireScale = Math.sqrt((w * h) / BOOM_REF_AREA) * (tintTarget >= 1 ? FIRE_BIGGER_AT_PLUS_MINUS : 1);
      const wanted = Math.max(4, (FIRE_ACTIVE * w) / (520 * fireScale));
      fx.fireCarry += (wanted / meanLife) * dt;
      // Starting up: put a full row there straight away (it still fades in).
      if (!fires.length) fx.fireCarry = Math.max(fx.fireCarry, wanted * 0.7);
      while (fx.fireCarry >= 1) {
        fx.fireCarry -= 1;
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
    if (fire && fires.length) {
      const strength = ease(st.heat);
      for (let i = fires.length - 1; i >= 0; i--) {
        const f = fires[i];
        f.age += dt;
        const t = f.age / f.life;
        if (t >= 1) {
          fires.splice(i, 1);
          continue;
        }
        const index = Math.min(fire.frames.length - 1, Math.floor((f.from + f.age) / fire.stepMs) % fire.frames.length);
        const height = (f.width * fire.h) / fire.w;
        const fade = t < 0.25 ? t / 0.25 : t > 0.65 ? (1 - t) / 0.35 : 1;
        ctx.globalAlpha = fade * strength;
        const y = h - height * FIRE_GROUND;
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
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      e.age += dt;
      const t = e.age / e.life;
      if (t >= 1) {
        list.splice(i, 1);
        continue;
      }
      if (e.gif) {
        // The game's animation, played from its start at its own speed and
        // faded out over the last part of this explosion's short life.
        let index = 0;
        const at = e.age % boom.total;
        while (index < boom.ends.length - 1 && boom.ends[index] <= at) index++;
        const height = (e.width * boom.h) / boom.w;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
        ctx.drawImage(boom.frames[index], e.x - e.width / 2, e.y - height / 2, e.width, height);
        ctx.globalAlpha = 1;
      }
    }
    // Sparks: born along the bottom edge, they rise, drift and flicker, slow down
    // and burn out. New ones only appear while a MAX mode is on; the ones
    // already flying fade with the fire.
    const sparks = fx.sparks;
    if (heatTarget && st.heatFor >= SPARKS_AFTER_MS) {
      fx.sparkCarry += (SPARKS_PER_SEC * (w / 640) * dt) / 1000;
      while (fx.sparkCarry >= 1) {
        fx.sparkCarry -= 1;
        if (sparks.length >= SPARKS_MAX) continue;
        sparks.push({
          x: Math.random() * w,
          y: h + 2,
          vx: (Math.random() - 0.5) * 90,
          vy: -(0.35 + Math.random() * 0.75) * h,          // px per second: most of the height in about a second
          wobble: Math.random() * Math.PI * 2,
          size: 1.2 + Math.random() * 2.2,
          age: 0,
          life: 700 + Math.random() * 1100,
        });
      }
    }
    if (sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      const seconds = dt / 1000;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1 || p.y < -4) {
          sparks.splice(i, 1);
          continue;
        }
        p.wobble += seconds * 7;
        p.vy *= 1 - 0.6 * seconds;                         // air drag: they slow as they climb
        p.x += (p.vx + Math.sin(p.wobble) * 35) * seconds;
        p.y += p.vy * seconds;
        const glow = (1 - t) * (0.75 + 0.25 * Math.sin(p.wobble * 3)) * Math.min(1, st.heat * 2);
        // White-hot at first, cooling through yellow to orange-red.
        const green = Math.round(235 - 150 * t);
        const blue = Math.round(170 * (1 - t) * (1 - t));
        ctx.fillStyle = `rgba(255, ${green}, ${blue}, ${Math.max(0, glow).toFixed(3)})`;
        const size = p.size * (1 - 0.5 * t);
        // A short streak along the direction of travel.
        ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size * 2.2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    return true;
  }

  function frame(now) {
    const dt = Math.min(100, now - lastFrame);
    lastFrame = now;
    hue = (hue + (HUE_SPEED * dt) / 1000) % 360;
    let busy = false;
    for (const st of states.values()) {
      if (!st.ui || !st.ui.btn.isConnected) continue;
      const wasVisible = st.mix > 0;
      st.hover = Math.max(0, Math.min(1, st.hover + ((st.hovered && st.farming ? 1 : -1) * dt) / EASE_MS));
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
        st.game.style.filter = st.invert > 0 ? `invert(${ease(st.invert).toFixed(3)})` : '';
        busy = true;
      }
      if (updateParade(st, now, dt)) busy = true;
      if (updateFx(st, dt)) busy = true;
      if (st.farming || st.mix > 0) busy = true;
    }
    rafId = busy ? nativeRaf.call(window, frame) : 0;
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
    payout.innerHTML = `<svg viewBox="0 0 10 12" width="${PAYOUT_ICON_PX}" height="${PAYOUT_ICON_PX * 1.2}" aria-hidden="true">` +
      '<path d="M5 0.5 L9.5 5.5 H6.3 V11.5 H3.7 V5.5 H0.5 Z" fill="currentColor"/></svg>';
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

    // Correct the game's rounding slip in the balance text whenever it is written.
    watchBalance(balance);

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
