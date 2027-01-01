/*
 * logic.js: the rules of Stick Figures, with no drawing and no buttons.
 *
 * Everything here is plain calculation, so tests/logic.test.js can check it in
 * Node without opening a browser. In the browser it is available as `Logic`.
 */
(function (root) {
  'use strict';

  // Rounds in one game. They are played as four groups of five.
  const GROUP_SIZE = 5;
  const GROUPS = 4;
  const ROUNDS = GROUP_SIZE * GROUPS;

  // Smallest and largest value of EACH of the two numbers, by game and level.
  const LEVELS = {
    add: { easy: [3, 15], medium: [5, 25], hard: [10, 40] },
    multiply: { easy: [2, 6], medium: [3, 10], hard: [6, 15] },
  };

  // look: how long the picture stays up. answer: total time from when it appears.
  // Both are milliseconds.
  const SPEEDS = {
    slow: { look: 4000, answer: 10000 },
    normal: { look: 2000, answer: 6000 },
    fast: { look: 1000, answer: 4000 },
  };

  // The correct answer for a pair of numbers.
  const solve = (mode, a, b) => (mode === 'add' ? a + b : a * b);

  // Random order (Fisher-Yates). `rng` can be replaced in tests.
  function shuffle(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /*
   * Sorts every possible pair by its answer and cuts the list into five equal
   * parts, from smallest answers to largest. These parts are called "bins".
   */
  function makeBins(mode, level, rng) {
    const [low, high] = LEVELS[mode][level];
    const pairs = [];
    for (let a = low; a <= high; a++) {
      for (let b = low; b <= high; b++) pairs.push({ a, b, answer: solve(mode, a, b) });
    }
    pairs.sort((x, y) => x.answer - y.answer);
    const bins = [];
    for (let i = 0; i < GROUP_SIZE; i++) {
      const from = Math.round((i * pairs.length) / GROUP_SIZE);
      const to = Math.round(((i + 1) * pairs.length) / GROUP_SIZE);
      bins.push(shuffle(pairs.slice(from, to), rng));
    }
    return bins;
  }

  /*
   * Builds the problems for one game. Each group of five rounds gets one problem
   * from each bin, so early and late rounds are about equally hard. Without this,
   * a player could seem to improve just because the last problems were easier.
   * No pair repeats. `spares` are used if a round has to be replaced.
   */
  function makeGame(mode, level, rng = Math.random) {
    const bins = makeBins(mode, level, rng);
    const problems = [];
    for (let g = 0; g < GROUPS; g++) {
      const order = shuffle([0, 1, 2, 3, 4], rng);
      for (const bin of order) problems.push({ ...bins[bin].pop(), bin });
    }
    return { problems, spares: bins };
  }

  /*
   * Splits the finished picture into block counts:
   *   right  blocks that were both real and guessed (normal color)
   *   missed real blocks the player left out         (red X's or stripes)
   *   extra  blocks the player added by mistake      (solid red)
   * Example: answer 43, guess 56 gives right 43, missed 0, extra 13.
   */
  function compare(answer, guess) {
    return {
      right: Math.min(answer, guess),
      missed: Math.max(0, answer - guess),
      extra: Math.max(0, guess - answer),
    };
  }

  // Size of the miss as a percent of the right answer. Missing by 5 matters more
  // when the answer is 10 than when it is 80. No answer gives null.
  const percentOff = (answer, guess) =>
    guess === null ? null : (Math.abs(guess - answer) / answer) * 100;

  // Average that skips unanswered rounds. Returns null if nothing is left.
  function average(values) {
    const kept = values.filter((v) => v !== null);
    return kept.length ? kept.reduce((s, v) => s + v, 0) / kept.length : null;
  }

  // Everything the results page needs, from the list of finished rounds.
  function summarize(rounds) {
    const off = rounds.map((r) => percentOff(r.answer, r.guess));
    const groups = [];
    for (let i = 0; i < off.length; i += GROUP_SIZE) groups.push(average(off.slice(i, i + GROUP_SIZE)));
    const first = groups[0];
    const last = groups[groups.length - 1];
    let change = 'unknown';
    // A change under 2 percentage points is called "same", not progress.
    if (first !== null && last !== null) {
      change = Math.abs(first - last) < 2 ? 'same' : last < first ? 'better' : 'worse';
    }
    const answered = rounds.filter((r) => r.guess !== null);
    return {
      off, groups, first, last, change,
      exact: answered.filter((r) => r.guess === r.answer).length,
      high: answered.filter((r) => r.guess > r.answer).length,
      low: answered.filter((r) => r.guess < r.answer).length,
      unanswered: rounds.length - answered.length,
    };
  }

  // One spreadsheet row per round, for every game played in this visit.
  function toCSV(games) {
    const head = ['session_id', 'version', 'game', 'mode', 'level', 'speed', 'round', 'first_number',
      'second_number', 'answer', 'guess', 'error', 'percent_off', 'response_ms', 'timed_out', 'finished_at'];
    const lines = [head.join(',')];
    games.forEach((g, i) => g.rounds.forEach((r, j) => {
      const off = percentOff(r.answer, r.guess);
      lines.push([g.session, g.version, i + 1, g.mode, g.level, g.speed, j + 1, r.a, r.b, r.answer,
        r.guess === null ? '' : r.guess,
        r.guess === null ? '' : r.guess - r.answer, // plus = too high, minus = too low
        off === null ? '' : off.toFixed(1),
        r.ms, r.timedOut ? 1 : 0, r.at].join(','));
    }));
    return lines.join('\r\n') + '\r\n';
  }

  const Logic = { GROUP_SIZE, GROUPS, ROUNDS, LEVELS, SPEEDS, solve, shuffle, makeBins, makeGame,
    compare, percentOff, average, summarize, toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic; // Node tests
  else root.Logic = Logic; // browser
})(typeof window === 'undefined' ? globalThis : window);
