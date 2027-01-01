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

  // Repeatable random numbers (mulberry32), so a saved game always gets the same p value.
  function seeded(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Ranks from smallest to largest. Equal values share their average rank.
  function rank(values) {
    return values.map((v) => {
      const below = values.filter((x) => x < v).length;
      const equal = values.filter((x) => x === v).length;
      return below + (equal + 1) / 2;
    });
  }

  /*
   * Did accuracy change over time? A two-sided permutation test for a trend.
   *
   * 1. Percent off is ranked only against rounds of the same answer size (`bin`).
   *    Large answers are harder to judge, and this keeps that from affecting the
   *    result. Ranks also stop one wild guess from deciding it.
   * 2. `r` is the correlation between round order and those ranks. It runs from
   *    -1 to 1. Below 0 means misses got smaller, so the player improved.
   * 3. The results are shuffled 9,999 times within each answer size, as if order
   *    did not matter. `p` is the share of shuffles with a trend at least as strong.
   *
   * `rounds` must be in the order played. Unanswered rounds are left out. Returns
   * null with fewer than 10 answers, or when every result of a size is the same.
   * The test treats one player's rounds as interchangeable if nothing is changing.
   */
  const MIN_ANSWERS = 10;
  function trendTest(rounds, shuffles = 9999, rng = seeded(20270101)) {
    const used = rounds.map((r, t) => ({ t, bin: r.bin, off: percentOff(r.answer, r.guess) }))
      .filter((r) => r.off !== null);
    if (used.length < MIN_ANSWERS) return null;
    const center = (list) => { const m = average(list); return list.map((v) => v - m); };
    const strata = [...new Set(used.map((r) => r.bin))].map((bin) => {
      const same = used.filter((r) => r.bin === bin);
      return { time: center(same.map((r) => r.t)), ranks: center(rank(same.map((r) => r.off))) };
    });
    const sumOf = (fn) => strata.reduce((s, g) => s + g.time.reduce((q, _, i) => q + fn(g, i), 0), 0);
    const size = Math.sqrt(sumOf((g, i) => g.time[i] ** 2) * sumOf((g, i) => g.ranks[i] ** 2));
    if (!size) return null;
    const observed = sumOf((g, i) => g.time[i] * g.ranks[i]);
    let asStrong = 0;
    for (let k = 0; k < shuffles; k++) {
      let total = 0;
      for (const g of strata) {
        const mixed = shuffle(g.ranks, rng);
        for (let i = 0; i < mixed.length; i++) total += g.time[i] * mixed[i];
      }
      if (Math.abs(total) >= Math.abs(observed) - 1e-9) asStrong++;
    }
    return { r: observed / size, p: (asStrong + 1) / (shuffles + 1), n: used.length };
  }

  // Games can be tested together only if they were played with the same settings.
  const sameSettings = (x, y) => ['version', 'mode', 'level', 'speed', 'numbers'].every((k) => x[k] === y[k]);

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
    const head = ['session_id', 'version', 'game', 'mode', 'level', 'speed', 'numbers_shown', 'round', 'size_group', 'first_number',
      'second_number', 'answer', 'guess', 'error', 'percent_off', 'response_ms', 'timed_out', 'finished_at'];
    const lines = [head.join(',')];
    games.forEach((g, i) => g.rounds.forEach((r, j) => {
      const off = percentOff(r.answer, r.guess);
      lines.push([g.session, g.version, i + 1, g.mode, g.level, g.speed, g.numbers ? 1 : 0, j + 1, r.bin + 1, r.a, r.b, r.answer,
        r.guess === null ? '' : r.guess,
        r.guess === null ? '' : r.guess - r.answer, // plus = too high, minus = too low
        off === null ? '' : off.toFixed(1),
        r.ms, r.timedOut ? 1 : 0, r.at].join(','));
    }));
    return lines.join('\r\n') + '\r\n';
  }

  const Logic = { GROUP_SIZE, GROUPS, ROUNDS, LEVELS, SPEEDS, solve, shuffle, makeBins, makeGame,
    compare, percentOff, average, seeded, rank, trendTest, sameSettings, summarize, toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic; // Node tests
  else root.Logic = Logic; // browser
})(typeof window === 'undefined' ? globalThis : window);
