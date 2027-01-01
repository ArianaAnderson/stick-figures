/*
 * app.js: runs the game. It connects the rules (logic.js) and pictures (draw.js)
 * to the buttons, keyboard, and timers in index.html.
 *
 * A round moves through these phases:
 *   ready     a short pause so the player is looking
 *   look      the picture is showing; typing is already allowed
 *   answer    the picture is hidden; the clock is still running
 *   feedback  the real answer and the error are shown until the player moves on
 *
 * Two websites share this file. index.html is the picture version. numbers/index.html
 * is the comparison version: same problems, timing, and scoring, but it shows digits
 * instead of blocks. The page's data-version setting says which one is running.
 *
 * Results stay in memory only. They disappear when the page closes unless the
 * player downloads them. Nothing is sent anywhere.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const READY_MS = 700;
  const VERSION = document.documentElement.dataset.version; // 'pictures' or 'numbers'
  const PICTURES = VERSION === 'pictures';
  const WORD = { add: 'Addition', multiply: 'Multiplication' };

  // Random label that ties together rows from one visit. It identifies nobody.
  const session = Math.random().toString(36).slice(2, 10);
  const games = []; // finished games in this visit
  let game = null; // the game being played
  let phase = 'start';
  let typed = '';
  let startedAt = 0; // when the current picture appeared
  let timers = [];

  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const current = () => game.problems[game.rounds.length];
  const picked = (name) => document.querySelector(`input[name="${name}"]:checked`).value;

  function showScreen(name) {
    for (const s of ['start', 'play', 'results']) $(s).hidden = s !== name;
    window.scrollTo(0, 0);
  }

  // Inside size of the picture area, so drawings always fit the screen.
  const stageSize = () => [$('stage').clientWidth, $('stage').clientHeight];

  // The problem as digits, such as "17 + 26". Used by the numbers version.
  const digits = (p) => `${p.a} ${game.mode === 'add' ? '+' : '×'} ${p.b}`;

  // Puts the current problem on the stage, as blocks or as digits.
  function showProblem() {
    $('stage').innerHTML = PICTURES
      ? Draw.question(game.mode, current(), game.level, ...stageSize(), game.numbers)
      : `<p class="digits">${digits(current())}</p>`;
  }

  /* ---------- playing ---------- */

  function startGame(mode) {
    clearTimers();
    const level = picked('level');
    const speed = picked('speed');
    // The numbers version always shows digits, so it has no such setting.
    const numbers = PICTURES ? picked('numbers') === 'on' : true;
    game = { session, version: VERSION, mode, level, speed, numbers, rounds: [], ...Logic.makeGame(mode, level) };
    $('modeName').textContent = WORD[mode];
    showScreen('play');
    ready();
  }

  function ready() {
    clearTimers();
    phase = 'ready';
    setTyped('');
    $('roundNow').textContent = `Round ${game.rounds.length + 1} of ${Logic.ROUNDS}`;
    $('feedback').hidden = true;
    $('entry').hidden = false;
    $('stage').innerHTML = '<p class="cue">Ready</p>';
    setBar(false);
    later(look, READY_MS);
  }

  function look() {
    phase = 'look';
    const time = Logic.SPEEDS[game.speed];
    showProblem();
    startedAt = performance.now();
    setBar(true, time.answer);
    later(() => {
      phase = 'answer';
      $('stage').innerHTML = `<p class="cue">${PICTURES ? 'How many?' : 'Your guess?'}</p>`;
    }, time.look);
    // At the end, whatever has been typed counts as the guess.
    later(() => finishRound(true), time.answer);
  }

  // Restarts the shrinking time bar, or fills it and holds still.
  function setBar(run, ms) {
    const bar = $('bar');
    bar.style.animation = 'none';
    void bar.offsetWidth; // makes the browser notice the reset
    if (run) bar.style.animation = `shrink ${ms}ms linear forwards`;
  }

  function setTyped(value) {
    typed = value;
    $('typed').textContent = value || '?';
    $('typed').classList.toggle('empty', !value);
    $('enter').disabled = !value;
  }

  function press(key) {
    if (phase !== 'look' && phase !== 'answer') return;
    if (key === 'Backspace') setTyped(typed.slice(0, -1));
    else if (key === 'Enter') { if (typed) finishRound(false); }
    else if (typed.length < 3) setTyped(typed === '0' ? key : typed + key);
  }

  function finishRound(timedOut) {
    clearTimers();
    const p = current();
    const limit = Logic.SPEEDS[game.speed].answer;
    game.rounds.push({
      a: p.a, b: p.b, answer: p.answer, bin: p.bin,
      guess: typed === '' ? null : Number(typed),
      ms: Math.min(limit, Math.round(performance.now() - startedAt)),
      timedOut, at: new Date().toISOString(),
    });
    phase = 'feedback';
    setBar(false);
    $('entry').hidden = true;
    $('feedback').hidden = false;
    $('next').textContent = game.rounds.length === Logic.ROUNDS ? 'See my results' : 'Next round';
    drawFeedback();
    $('next').focus({ preventScroll: true });
  }

  function drawFeedback() {
    const r = game.rounds[game.rounds.length - 1];
    // The numbers version gives the same facts in digits and words, with no blocks.
    const picture = PICTURES
      ? Draw.answer(game.mode, r, r.guess, game.level, ...stageSize(), game.numbers)
      : { html: `<p class="digits">${digits(r)} = ${r.answer}</p>`, hidden: 0 };
    $('stage').innerHTML = picture.html;
    const c = Logic.compare(r.answer, r.guess === null ? r.answer : r.guess);
    const fact = `${digits(r)} = ${r.answer}.`;
    let head, key = '';
    if (r.guess === null) head = 'Time ran out';
    else if (c.extra) {
      head = `${c.extra} too many`;
      key = 'Solid red blocks are the extra ones you added.';
      if (picture.hidden) key += ` ${picture.hidden} more did not fit.`;
    } else if (c.missed) {
      head = `${c.missed} too few`;
      key = 'Blocks marked in red are the ones you missed.';
    } else head = 'Exactly right';
    $('verdict').textContent = head;
    $('verdict').className = r.guess !== null && !c.extra && !c.missed ? 'right' : r.guess === null ? '' : 'wrong';
    $('fact').textContent = r.guess === null ? fact : `${fact} You guessed ${r.guess}.`;
    $('key').textContent = PICTURES ? key : ''; // the key explains red blocks
  }

  function next() {
    if (phase !== 'feedback') return;
    if (game.rounds.length === Logic.ROUNDS) {
      game.test = Logic.trendTest(game.rounds);
      games.push(game);
      showResults();
    } else ready();
  }

  // Leaving the tab mid-round would spoil the timing. Swap in a new problem of
  // about the same size and start that round again when the player returns.
  document.addEventListener('visibilitychange', () => {
    if (phase !== 'ready' && phase !== 'look' && phase !== 'answer') return;
    if (document.hidden) {
      clearTimers();
      const bin = current().bin;
      const spare = game.spares[bin].pop();
      if (spare) game.problems[game.rounds.length] = { ...spare, bin };
    } else ready();
  });

  /* ---------- results ---------- */

  const pct = (v) => (v === null ? 'no answers' : `${Math.round(v)}%`);

  const pText = (p) => (p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`);

  // Explains a trend test in plain words. 0.05 is the usual cutoff.
  function explainTest(t) {
    if (!t) return 'There were too few answers, or too little difference between them, to run the test.';
    const numbers = `(r = ${t.r.toFixed(2)}, ${pText(t.p)}, ${t.n} answers)`;
    if (t.p >= 0.05) return `No statistically significant change ${numbers}. Any change you see could be chance, or there may be too few rounds to tell.`;
    return t.r < 0
      ? `Your guesses got significantly closer over time ${numbers}. A trend this strong would be unlikely by chance alone.`
      : `Your guesses got significantly further off over time ${numbers}. A trend this strong would be unlikely by chance alone.`;
  }

  // Tests this game, then all games with the same settings once there are two.
  function drawTests() {
    $('testOne').textContent = `This game: ${explainTest(game.test)}`;
    const alike = games.filter((g) => Logic.sameSettings(g, game));
    $('testAll').hidden = alike.length < 2;
    if (alike.length > 1) {
      game.testAll = game.testAll || Logic.trendTest(alike.flatMap((g) => g.rounds));
      $('testAll').textContent = `Your ${alike.length} games with these settings, together: ${explainTest(game.testAll)}`;
    }
  }

  function showResults() {
    phase = 'results';
    showScreen('results');
    drawResults();
    $('resultHead').focus({ preventScroll: true });
  }

  function drawResults() {
    const sum = Logic.summarize(game.rounds);
    $('resultHead').textContent = {
      better: 'You got closer', worse: 'Your guesses drifted', same: 'You held steady', unknown: 'Game finished',
    }[sum.change];
    $('resultLine').textContent = `On average, you were off by ${pct(sum.first)} in the first five rounds and ${pct(sum.last)} in the last five.`
      .replace(/off by no answers/, 'not answering').replace('and no answers in', 'and gave no answers in');
    const lean = sum.high === sum.low ? 'You guessed too high and too low equally often.'
      : sum.high > sum.low ? 'You guessed too high more often than too low.' : 'You guessed too low more often than too high.';
    $('resultMore').textContent = `Exactly right: ${sum.exact} of ${Logic.ROUNDS}. ${lean}` +
      (sum.unanswered ? ` Unanswered rounds: ${sum.unanswered}.` : '');
    $('chart').innerHTML = Draw.chart(sum, $('chart').clientWidth);
    drawTests();
    $('again').textContent = `Play ${WORD[game.mode].toLowerCase()} again`;
    $('other').textContent = `Try ${WORD[game.mode === 'add' ? 'multiply' : 'add'].toLowerCase()}`;
    // The comparison table is only useful after two games.
    $('history').hidden = games.length < 2;
    $('rows').innerHTML = games.map((g, i) => {
      const s = Logic.summarize(g.rounds);
      return `<tr><td>${i + 1}</td><td>${WORD[g.mode]}, ${g.level}${PICTURES && g.numbers ? ', numbers on' : ''}</td><td>${pct(s.first)}</td><td>${pct(s.last)}</td><td class="p">${g.test ? pText(g.test.p).replace('p = ', '').replace('p ', '') : 'none'}</td></tr>`;
    }).join('');
  }

  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([Logic.toCSV(games)], { type: 'text/csv' }));
    link.download = `stick-figures-${VERSION}-${session}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function goHome() {
    clearTimers();
    phase = 'start';
    showScreen('start');
    drawExamples();
  }

  // The two worked examples on the first page use the same drawing code as the game.
  function drawExamples() {
    if (!PICTURES) return; // the numbers page has written examples instead
    const W = $('exHigh').clientWidth;
    const p = { a: 17, b: 26, answer: 43 };
    $('exHigh').innerHTML = Draw.answer('add', p, 56, 'medium', W, 150).html;
    $('exLow').innerHTML = Draw.answer('add', p, 30, 'medium', W, 150).html;
  }

  /* ---------- buttons and keys ---------- */

  $('playAdd').onclick = () => startGame('add');
  $('playMultiply').onclick = () => startGame('multiply');
  $('again').onclick = () => startGame(game.mode);
  $('other').onclick = () => startGame(game.mode === 'add' ? 'multiply' : 'add');
  $('next').onclick = next;
  $('quit').onclick = goHome;
  $('home').onclick = goHome;
  $('download').onclick = download;
  $('pad').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) press(b.dataset.key);
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (phase !== 'look' && phase !== 'answer') return;
    if (/^[0-9]$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') {
      e.preventDefault(); // stops Enter from also clicking a focused button
      if (!e.repeat || e.key === 'Backspace') press(e.key);
    }
  });

  // Redraw at the new size when the window changes or a phone is turned.
  window.addEventListener('resize', () => {
    if (phase === 'start') drawExamples();
    else if (phase === 'look') showProblem();
    else if (phase === 'feedback') drawFeedback();
    else if (phase === 'results') drawResults();
  });

  // Short description of what is on screen, used by automated browser tests.
  window.render_game_to_text = () => JSON.stringify({
    phase, typed, round: game ? game.rounds.length : 0, mode: game && game.mode,
    problem: game && phase !== 'results' && phase !== 'feedback' && phase !== 'start' ? current() : null,
  });

  drawExamples();
})();
