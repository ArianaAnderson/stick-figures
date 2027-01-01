/* Checks the game rules. Run from the main folder with: node --test tests/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('errors are split the way the picture shows them', () => {
  assert.deepEqual(L.compare(43, 56), { right: 43, missed: 0, extra: 13 });
  assert.deepEqual(L.compare(43, 30), { right: 30, missed: 13, extra: 0 });
  assert.deepEqual(L.compare(43, 43), { right: 43, missed: 0, extra: 0 });
});

test('every game has 20 different, correct, in-range problems, balanced by size', () => {
  for (const mode of ['add', 'multiply']) for (const level of ['easy', 'medium', 'hard']) {
    const [lo, hi] = L.LEVELS[mode][level];
    for (let k = 0; k < 200; k++) {
      const { problems } = L.makeGame(mode, level);
      assert.equal(problems.length, 20);
      assert.equal(new Set(problems.map((p) => `${p.a},${p.b}`)).size, 20);
      for (const p of problems) {
        assert.ok(p.a >= lo && p.a <= hi && p.b >= lo && p.b <= hi);
        assert.equal(p.answer, mode === 'add' ? p.a + p.b : p.a * p.b);
      }
      for (let g = 0; g < 20; g += 5) {
        assert.deepEqual(problems.slice(g, g + 5).map((p) => p.bin).sort(), [0, 1, 2, 3, 4]);
      }
    }
  }
});

test('summary compares the first and last five and skips unanswered rounds', () => {
  const r = (guess) => ({ answer: 50, guess });
  const s = L.summarize([...Array(5).fill(r(60)), ...Array(10).fill(r(50)), r(null), ...Array(4).fill(r(45))]);
  assert.equal(s.first, 20);
  assert.equal(s.last, 10);
  assert.equal(s.change, 'better');
  assert.deepEqual([s.exact, s.high, s.low, s.unanswered], [10, 5, 4, 1]);
  assert.equal(L.summarize(Array(20).fill(r(null))).change, 'unknown');
});

test('spreadsheet has one row per round, and no answer stays blank', () => {
  const g = { session: 's', version: 'pictures', mode: 'add', level: 'easy', speed: 'fast', numbers: true, rounds: [
    { bin: 2, a: 4, b: 6, answer: 10, guess: 8, ms: 900, timedOut: false, at: 't' },
    { bin: 2, a: 4, b: 6, answer: 10, guess: null, ms: 4000, timedOut: true, at: 't' }] };
  const lines = L.toCSV([g]).trim().split('\r\n');
  assert.equal(lines[1], 's,pictures,1,add,easy,fast,1,1,3,4,6,10,8,-2,20.0,900,0,t');
  assert.equal(lines[2], 's,pictures,1,add,easy,fast,1,2,3,4,6,10,,,,4000,1,t');
});

/*
 * Makes one pretend game. Misses shrink evenly from `start` to `end` (typical
 * percent off), and large answers are made harder on purpose.
 */
function pretend(rng, start, end, games = 1) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const total = 20 * games;
  const problems = Array.from({ length: games }, () => L.makeGame('add', 'medium', rng).problems).flat();
  return problems.map((p, i) => {
    const sd = (start + ((end - start) * i) / (total - 1)) / 100 * (0.6 + 0.2 * p.bin);
    return { ...p, guess: Math.max(1, Math.round(p.answer * (1 + sd * normal()))) };
  });
}
// Share of pretend players whose result is called significant.
function rate(start, end, games, players = 1500) {
  const rng = L.seeded(7);
  let hits = 0;
  for (let i = 0; i < players; i++) {
    const t = L.trendTest(pretend(rng, start, end, games), 399, rng);
    if (t && t.p < 0.05) hits++;
  }
  return hits / players;
}

test('trend test finds clear change, in the right direction, and repeats exactly', () => {
  const made = (off) => Array.from({ length: 20 }, (_, i) => ({ bin: i % 5, answer: 100, guess: 100 + off(i) }));
  const better = L.trendTest(made((i) => 40 - 2 * i));
  assert.ok(better.r < -0.99 && better.p < 0.001);
  assert.ok(L.trendTest(made((i) => 2 * i)).r > 0.99);
  assert.deepEqual(better, L.trendTest(made((i) => 40 - 2 * i)));
});

test('trend test declines when there is too little to test', () => {
  const r = (guess) => ({ bin: 0, answer: 50, guess });
  assert.equal(L.trendTest([...Array(9).fill(r(40)), ...Array(11).fill(r(null))]), null);
  assert.equal(L.trendTest(Array(20).fill(r(50))), null);
});

test('about 5% of players who do not change are called significant', () => {
  const falseAlarms = rate(25, 25, 1);
  console.log(`false alarms: ${(falseAlarms * 100).toFixed(1)}%`);
  assert.ok(falseAlarms > 0.03 && falseAlarms < 0.07);
});

test('more games make real improvement easier to detect', () => {
  const one = rate(30, 15, 1, 600);
  const five = rate(30, 15, 5, 600);
  console.log(`misses cut in half are detected: 1 game ${(one * 100).toFixed(0)}%, 5 games ${(five * 100).toFixed(0)}%`);
  assert.ok(five > one && five > 0.5);
});
