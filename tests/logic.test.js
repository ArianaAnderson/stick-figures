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
  const g = { session: 's', version: 'pictures', mode: 'add', level: 'easy', speed: 'fast', rounds: [
    { a: 4, b: 6, answer: 10, guess: 8, ms: 900, timedOut: false, at: 't' },
    { a: 4, b: 6, answer: 10, guess: null, ms: 4000, timedOut: true, at: 't' }] };
  const lines = L.toCSV([g]).trim().split('\r\n');
  assert.equal(lines[1], 's,pictures,1,add,easy,fast,1,4,6,10,8,-2,20.0,900,0,t');
  assert.equal(lines[2], 's,pictures,1,add,easy,fast,2,4,6,10,,,,4000,1,t');
});
