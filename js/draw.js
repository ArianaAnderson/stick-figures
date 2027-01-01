/*
 * draw.js: turns numbers into pictures made of blocks (SVG).
 *
 * Nothing here knows about timing or scores. Each public function returns SVG
 * text that app.js places on the page. In the browser it is available as `Draw`.
 *
 * Color rules, used everywhere:
 *   blue and yellow  the two numbers being added
 *   two blues        neighboring sticks in multiplication, so each can be seen
 *   solid red        blocks the player added by mistake
 *   red X or stripes real blocks the player left out
 * Shape differs as well as color, so the two kinds of error can be told apart
 * without seeing red.
 */
(function (root) {
  'use strict';
  const Logic = root.Logic;

  const INK = '#14213d';
  const RED = '#cf1f3a';
  const PAINT = { // front, top, and side of a block
    blue: ['#2f6fde', '#6b9bee', '#2257b5'],
    sky: ['#5f97f2', '#93b9f8', '#3f77d2'],
    yellow: ['#f2b51d', '#f9d374', '#cc9409'],
    red: [RED, '#e86a7d', '#a01229'],
  };

  // Stripe pattern for missed blocks that are too narrow for an X.
  const DEFS = `<defs><pattern id="missed" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="7" height="7" fill="#fff"/><rect width="3.5" height="7" fill="${RED}"/></pattern></defs>`;

  const n = (v) => Number(v.toFixed(2)); // shorter numbers in the SVG text

  function svg(w, h, body, label) {
    return `<svg viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}" role="img" aria-label="${label}">${DEFS}${body}</svg>`;
  }

  const text = (x, y, s, anchor = 'middle', weight = 600, color = INK) =>
    `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-weight="${weight}" fill="${color}">${s}</text>`;

  /*
   * One block. `missed` draws it white with a red X (or stripes when small).
   * `d` is how far the top and side faces stick out, which makes it look solid.
   * `top` and `side` say whether those faces are exposed.
   */
  function block(x, y, w, h, color, missed, d, top, side) {
    const [front, upper, edge] = missed ? ['#fff', '#fbe4e8', '#eeb5bf'] : PAINT[color];
    const line = missed ? RED : '#fff';
    const lw = Math.min(1, w * 0.12); // thin lines on small blocks, so the color still shows
    let s = '';
    if (top) s += `<path d="M${n(x)} ${n(y)}l${d} ${-d}h${n(w)}l${-d} ${d}z" fill="${upper}" stroke="${line}" stroke-width="${lw}"/>`;
    if (side) s += `<path d="M${n(x + w)} ${n(y)}l${d} ${-d}v${n(h)}l${-d} ${d}z" fill="${edge}" stroke="${line}" stroke-width="${lw}"/>`;
    const small = missed && w < 9;
    s += `<rect data-kind="${missed ? 'missed' : color}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${small ? 'url(#missed)' : front}" stroke="${line}" stroke-width="${lw}"/>`;
    if (missed && !small) {
      const p = Math.min(w, h) * 0.2;
      s += `<path d="M${n(x + p)} ${n(y + p)}L${n(x + w - p)} ${n(y + h - p)}M${n(x + w - p)} ${n(y + p)}L${n(x + p)} ${n(y + h - p)}" stroke="${RED}" stroke-width="2" stroke-linecap="round"/>`;
    }
    return s;
  }

  // A flat stick: blocks joined end to end. kinds is a list such as ['blue','missed'].
  function stick(x, y, u, h, kinds) {
    const d = Math.min(7, h * 0.3);
    return kinds.map((k, i) => block(x + i * u, y, u, h, k.color, k.missed, d, true, i === kinds.length - 1)).join('');
  }

  // A bracket from x1 to x2. `up` puts its label above, otherwise below.
  function bracket(x1, x2, y, up, label, W) {
    const t = up ? 6 : -6;
    const half = label.length * 4.4; // keeps the label inside the picture
    const mid = Math.max(half, Math.min(W - half, (x1 + x2) / 2));
    return `<path d="M${n(x1)} ${y + t}V${y}H${n(x2)}V${y + t}" fill="none" stroke="${INK}" stroke-width="1.5"/>` +
      text(mid, up ? y - 7 : y + 18, label);
  }

  const PAD = 10; // empty space at the left and right edges

  // Width of one block in addition. It stays the same for a whole level, so a
  // longer stick always means a bigger number.
  function addUnit(level, W) {
    const most = Logic.LEVELS.add[level][1] * 2;
    return Math.min(24, (W - PAD * 2 - 8) / (most * 1.25));
  }
  const stickHeight = (u) => Math.max(20, u);

  // Addition question: two separate sticks. With `numbers` on, each stick has its
  // number beside it. Otherwise no numbers are shown.
  function addQuestion(p, level, W, H, numbers) {
    const u = addUnit(level, W);
    const h = stickHeight(u);
    const y1 = H / 2 - h - 24;
    const y2 = H / 2 + 24;
    const beside = (k, y) => (numbers ? text(PAD + k * u + 18, y + h / 2 + 7, `<tspan font-size="22">${k}</tspan>`, 'start') : '');
    const fill = (c, k) => Array.from({ length: k }, () => ({ color: c }));
    return svg(W, H, stick(PAD, y1, u, h, fill('blue', p.a)) + text(PAD + 8, H / 2 + 8, '<tspan font-size="26">+</tspan>') +
      stick(PAD, y2, u, h, fill('yellow', p.b)) + beside(p.a, y1) + beside(p.b, y2),
    numbers ? `A stick of ${p.a} blocks and a stick of ${p.b} blocks. Guess how many in all.` : 'Two sticks made of blocks. Guess how many blocks in all.');
  }

  /*
   * Addition answer: the two sticks joined into one, with the error marked.
   * A wild guess first shrinks the picture, up to twice the usual length. Past
   * that, `hidden` says how many red blocks could not be drawn.
   */
  function addAnswer(p, guess, level, W, H) {
    const c = Logic.compare(p.answer, guess === null ? p.answer : guess);
    const room = Math.floor((W - PAD * 2 - 8) / addUnit(level, W));
    const shown = Math.min(p.answer + c.extra, Math.max(room * 2, p.answer));
    const u = Math.min(addUnit(level, W), (W - PAD * 2 - 8) / shown);
    const h = stickHeight(u);
    const y = H / 2 - h / 2;
    const kinds = Array.from({ length: shown }, (_, i) =>
      i >= p.answer ? { color: 'red' } : { color: i < p.a ? 'blue' : 'yellow', missed: i >= c.right });
    let s = stick(PAD, y, u, h, kinds);
    // Marks at every ten help the player learn how long ten blocks is.
    const step = u * 10 < 24 ? 20 : 10;
    for (let t = step; t <= shown; t += step) {
      s += `<path d="M${n(PAD + t * u)} ${n(y + h + 2)}v6" stroke="${INK}"/>` + `<text class="tick" x="${n(PAD + t * u)}" y="${n(y + h + 21)}" text-anchor="middle" fill="${INK}">${t}</text>`;
    }
    if (guess !== null) s += bracket(PAD, PAD + Math.min(guess, shown) * u, y - 20, true, `Your guess: ${guess}`, W);
    s += bracket(PAD, PAD + p.answer * u, y + h + 40, false, `Real sum: ${p.answer}`, W);
    return { html: svg(W, H, s, describe(p, guess, c)), hidden: p.answer + c.extra - shown };
  }

  // Cube size in multiplication, also fixed for a whole level.
  function cubeUnit(level, W, H) {
    const most = Logic.LEVELS.multiply[level][1];
    return Math.min(40, (W - 70) / (most * 1.5), (H - 62) / most);
  }

  // Draws sticks standing side by side. kindAt(i) gives the look of cube number i,
  // counting up each stick from the bottom, then moving right to the next stick.
  function slab(x, y, u, tall, count, kindAt) {
    const d = n(u * 0.3);
    let s = '';
    for (let i = 0; i < count; i++) {
      const col = Math.floor(i / tall);
      const row = i % tall; // 0 is the bottom cube
      const k = kindAt(i, col);
      const isTop = row === tall - 1 || i === count - 1;
      const isSide = i + tall >= count; // nothing stands to the right of it
      s += block(x + col * u, y + (tall - 1 - row) * u, u, u, k.color, k.missed, d, isTop, isSide);
    }
    return s;
  }
  const stickColor = (col) => (col % 2 ? 'sky' : 'blue'); // alternate so sticks stand out

  /*
   * Number labels for multiplication: 1, 2, 3... along the bottom (sticks) and up
   * the left side (cubes in each stick). When cubes are too small for every label,
   * only multiples of five and the last number are shown.
   */
  function axes(p, x, y, u) {
    const marks = (last) => Array.from({ length: last }, (_, i) => i + 1)
      .filter((v) => u >= 18 || v === last || (v % 5 === 0 && last - v >= 2));
    const size = u >= 24 ? 16 : 12; // larger labels when there is room
    const label = (lx, ly, v, anchor) => `<text class="tick axis" style="font-size:${size}px" x="${n(lx)}" y="${n(ly)}" text-anchor="${anchor}" fill="${INK}">${v}</text>`;
    return marks(p.a).map((v) => label(x + (v - 0.5) * u, y + p.b * u + size + 4, v, 'middle')).join('') +
      marks(p.b).map((v) => label(x - 6, y + (p.b - v + 0.5) * u + size / 3, v, 'end')).join('');
  }

  // Multiplication question: `a` sticks, each `b` cubes tall, pushed together.
  function multiplyQuestion(p, level, W, H, numbers) {
    const u = cubeUnit(level, W, H);
    const x = (W - p.a * u) / 2;
    const y = (H - p.b * u) / 2 + 4;
    return svg(W, H, slab(x, y, u, p.b, p.answer, (i, col) => ({ color: stickColor(col) })) + (numbers ? axes(p, x, y, u) : ''),
      numbers ? `${p.a} sticks of ${p.b} cubes pushed together. Guess how many cubes in all.` : 'Sticks of cubes pushed together into a block. Guess how many cubes in all.');
  }

  // Multiplication answer. Extra cubes carry on as more red sticks on the right.
  function multiplyAnswer(p, guess, level, W, H, numbers) {
    const c = Logic.compare(p.answer, guess === null ? p.answer : guess);
    const normal = cubeUnit(level, W, H);
    const maxCols = Math.max(p.a, Math.floor((W - 70) / normal) * 2);
    const shown = Math.min(p.answer + c.extra, maxCols * p.b);
    const cols = Math.ceil(shown / p.b);
    const u = Math.min(normal, (W - 70) / cols);
    const x = (W - cols * u) / 2 + 12;
    const y = (H - p.b * u) / 2 + 8;
    let s = slab(x, y, u, p.b, shown, (i, col) =>
      i >= p.answer ? { color: 'red' } : { color: stickColor(col), missed: i >= c.right });
    s += bracket(x, x + p.a * u, y - u * 0.3 - 7, true, `${p.a} sticks`, W);
    // The left side shows the numbered axis, or a bracket when numbers are off.
    if (numbers) s += axes(p, x, y, u);
    else s += `<path d="M${n(x - 6)} ${n(y)}h-6v${n(p.b * u)}h6" fill="none" stroke="${INK}" stroke-width="1.5"/>` +
      text(x - 18, y + (p.b * u) / 2 + 5, p.b, 'end');
    return { html: svg(W, H, s, describe(p, guess, c)), hidden: p.answer + c.extra - shown };
  }

  // Words for people using a screen reader.
  function describe(p, guess, c) {
    if (guess === null) return `The real answer is ${p.answer} blocks.`;
    if (c.extra) return `${p.answer} real blocks, then ${c.extra} red blocks that were added by mistake.`;
    if (c.missed) return `${p.answer} real blocks. The last ${c.missed} are marked in red because they were left out.`;
    return `${p.answer} blocks, all guessed correctly.`;
  }

  /*
   * Results chart: one bar per round (percent off), with a line for the average
   * of each group of five. Bars above the top of the scale are cut and labeled.
   */
  function chart(sum, W) {
    const H = 230, left = 44, bottom = 34, top = 20;
    const biggest = Math.max(...sum.off.map((v) => v || 0));
    const max = biggest <= 20 ? 20 : biggest <= 40 ? 40 : biggest <= 60 ? 60 : 100;
    const bw = (W - left - 6) / sum.off.length;
    const y = (v) => top + (H - top - bottom) * (1 - Math.min(v, max) / max);
    let s = '';
    for (const v of [0, max / 2, max]) {
      s += `<path d="M${left} ${n(y(v))}H${n(W)}" stroke="#c9d6e2"/>` + `<text class="tick" x="${left - 8}" y="${n(y(v) + 4)}" text-anchor="end" fill="${INK}">${v}%</text>`;
    }
    sum.off.forEach((v, i) => {
      const x = left + i * bw;
      if (v === null) s += `<text class="tick" x="${n(x + bw / 2)}" y="${n(y(0) - 5)}" text-anchor="middle" fill="${INK}">–</text>`;
      else {
        s += `<rect x="${n(x + bw * 0.16)}" y="${n(y(v) - (v === 0 ? 2 : 0))}" width="${n(bw * 0.68)}" height="${n(Math.max(2, y(0) - y(v)))}" fill="#9fbdf0"/>`;
        if (v > max) s += `<text class="tick" x="${n(x + bw / 2)}" y="${n(y(max) - 5)}" text-anchor="middle" fill="${INK}">${Math.round(v)}</text>`;
      }
      if (i === 0 || (i + 1) % 5 === 0) s += `<text class="tick" x="${n(x + bw / 2)}" y="${H - 14}" text-anchor="middle" fill="${INK}">${i + 1}</text>`;
    });
    sum.groups.forEach((g, i) => {
      if (g === null) return;
      const x1 = left + i * 5 * bw;
      s += `<path d="M${n(x1 + 2)} ${n(y(g))}H${n(x1 + 5 * bw - 2)}" stroke="${INK}" stroke-width="4"/>`;
    });
    return svg(W, H, s, `Percent off in each round. Averages by group of five: ${sum.groups.map((g) => (g === null ? 'no answers' : Math.round(g) + '%')).join(', ')}.`);
  }

  const question = (mode, ...args) => (mode === 'add' ? addQuestion : multiplyQuestion)(...args);
  const answer = (mode, ...args) => (mode === 'add' ? addAnswer : multiplyAnswer)(...args);
  root.Draw = { question, answer, chart };
})(window);
