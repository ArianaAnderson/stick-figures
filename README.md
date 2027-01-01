# Stick Figures

**Be the human calculator.** Stick Figures is a browser game that asks whether pictures can teach people to add and multiply by eye. Numbers appear briefly as sticks made of blocks. The player guesses the total, then sees exactly how far off the guess was.

## Two versions

| Version | Link | What players see |
|---|---|---|
| Pictures ("Stick Figures") | https://arianaanderson.github.io/stick-figures/ | Blocks, then the real answer as blocks with the mistake in red |
| Numbers ("Quick Figures") | https://arianaanderson.github.io/stick-figures/numbers/ | The problem in digits, then the real answer and the size of the mistake in words. No blocks |

Both use the same problems, timing, scoring, and results chart. Neither page mentions or links to the other, so a participant sees only the version they were given.

## How a round works

These steps describe the picture version.

1. A picture appears for 1, 2, or 4 seconds.
   - With **Numbers beside the blocks** on, each addition stick has its number beside it. Multiplication has numbers along the bottom (sticks) and up the left side (cubes in each stick). With it off, the picture has no numbers until the answer is shown.
   - **Addition:** two sticks, one blue and one yellow. Guess how many blocks there are in all.
   - **Multiplication:** several equal sticks of cubes, pushed together. Guess how many cubes there are in all.
2. The player types a guess before the time bar runs out. If time ends, whatever has been typed counts.
3. The real answer appears as one joined picture, with the mistake in red.

| If the answer is 43 and the guess is | The picture shows |
|---|---|
| 56 (too high) | 43 normal blocks joined to 13 solid red blocks |
| 30 (too low) | 30 normal blocks, then 13 blocks with red X's. Small blocks get red stripes |
| 43 | 43 normal blocks |

A game is 20 rounds.

## Run it

Use the links above, or download the files and open `index.html` (pictures) or `numbers/index.html` (numbers) in a browser. Nothing needs to be installed. The fonts come from the internet. Without a connection, the game uses the computer's own fonts.

To check the rules, install [Node.js](https://nodejs.org) 18 or later and run `npm test`.

## Settings

| Number size | Addition: each number | Multiplication: each number |
|---|---|---|
| Small | 3 to 15 | 2 to 6 |
| Medium | 5 to 25 | 3 to 10 |
| Large | 10 to 40 | 6 to 15 |

| Time to look | Total time to answer |
|---|---|
| 4 seconds | 10 seconds |
| 2 seconds | 6 seconds |
| 1 second | 4 seconds |

All of these are at the top of `js/logic.js`.

## How improvement is measured

- **Percent off** is the size of the miss divided by the real answer. Guessing 56 for 43 is 30% off.
- The results page compares the average for the first five rounds with the last five. A change under 2 percentage points is called steady.
- **Each group of five rounds has the same mix of small and large answers.** Otherwise, easier problems at the end could look like learning.
- No problem repeats within a game, so a player cannot improve by remembering an answer.
- Blocks stay the same size for a whole level, so a longer stick always means a bigger number. The one exception is a very high guess, where the answer picture shrinks to fit.
- Unanswered rounds are counted but left out of the averages.
- If the player leaves the tab during a round, that round restarts with a new problem of similar size.

## Significance test

After each game, the results page tests whether accuracy changed over time. Once a player finishes two or more games with the same settings, it also tests them together.

- **Method:** a two-sided permutation test for a trend, with 9,999 shuffles. Percent off is ranked within each of five answer sizes, then compared with the order played. Shuffling also stays within each answer size. The code is `trendTest` in `js/logic.js`.
- **r** runs from -1 to 1. Below 0 means misses got smaller. **p** below 0.05 is called significant.
- Unanswered rounds are left out. At least 10 answers are needed.

**One game is usually too short to detect improvement.** In simulated medium addition games where typical misses fell evenly from 30% to 15%, the test found the change this often:

| Games tested together | Improvement detected |
|---|---|
| 1 | 13% |
| 2 | 24% |
| 5 | 54% |
| 8 | 75% |
| 10 | 84% |

When simulated players did not improve at all, 4% were called significant, close to the intended 5%. Real players may differ from these simulations.

The test describes one player. It cannot say whether a group improved or whether one version teaches better. Checking the result after every game and stopping once it is significant also raises the chance of a false alarm, so a study should fix the number of games in advance.

**What this cannot show yet.** Getting closer could come from the pictures or from practice alone. The numbers version gives a comparison group, but **the two scores do not measure the same skill**: one is judging an amount by eye, the other is quick arithmetic with digits. To compare teaching, give both groups the same short test before and after they play, and assign people to a version at random. One game of 20 rounds is also too short to judge one person's progress with confidence. The game has not been tested in a study.

## Results file

"Download results" saves one row per round for every finished game in the visit. The game sends nothing anywhere and asks for no names. Results disappear when the page closes.

| Column | Meaning |
|---|---|
| `session_id` | Random label for this visit |
| `version` | `pictures` or `numbers` |
| `game`, `round` | Game number in this visit, and round from 1 to 20 |
| `numbers_shown` | 1 if the problem had numbers. Always 1 in the numbers version |
| `size_group` | Answer size within the level, from 1 (smallest) to 5 (largest) |
| `mode`, `level`, `speed` | `add` or `multiply`; `easy`, `medium`, or `hard`; `slow`, `normal`, or `fast` |
| `first_number`, `second_number`, `answer` | The problem. In multiplication, the first number is how many sticks and the second is cubes per stick |
| `guess` | Blank if there was no answer |
| `error` | Guess minus answer. Plus means too high, minus means too low |
| `percent_off` | Size of the error as a percent of the answer |
| `response_ms` | Thousandths of a second from picture to answer |
| `timed_out` | 1 if time ran out, otherwise 0 |
| `finished_at` | Date and time the round ended (UTC) |

## File map

| File | Purpose | Works with |
|---|---|---|
| `index.html` | Picture version: start, play, and results screens | Loads every file below except the tests |
| `numbers/index.html` | Numbers version, for the comparison group | Uses the same `css/` and `js/` files |
| `css/style.css` | Colors, fonts, and layout for computers and phones | Both pages |
| `js/logic.js` | Rules: picking problems, measuring errors, the significance test, building the results file | Used by `draw.js`, `app.js`, and the tests |
| `js/draw.js` | Draws the sticks, cubes, red mistakes, and results chart | Uses `logic.js`; used by `app.js` |
| `js/app.js` | Runs the game: timers, buttons, keyboard, and screens | Uses `logic.js` and `draw.js` |
| `favicon.svg` | Small picture on the browser tab | `index.html` |
| `tests/logic.test.js` | Automatic checks of the rules | `js/logic.js` |
| `package.json` | Project name, version, and the test command | `tests/` |
| `LICENSE.md` | Who may use the game and how | |
| `.gitignore` | Keeps downloaded results and system files off GitHub | |

## Contact

Ariana Anderson, ariana.anderson.ucla@gmail.com
