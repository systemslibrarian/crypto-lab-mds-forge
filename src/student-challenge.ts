import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createMdsGame, EXERCISES, type ExerciseId, type MdsAnswer } from './challenge/mds-game';
import { withReading } from './reading';

export const PYTHON_WORKED = `def mul(a, b):
    # GF(2^8) multiplication, reduced by x^8 + x^4 + x^3 + x + 1 (FIPS 197).
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def det2(a, b, c, d):
    return mul(a, d) ^ mul(b, c)


def det3(m):
    return (mul(m[0][0], det2(m[1][1], m[1][2], m[2][1], m[2][2]))
            ^ mul(m[0][1], det2(m[1][0], m[1][2], m[2][0], m[2][2]))
            ^ mul(m[0][2], det2(m[1][0], m[1][1], m[2][0], m[2][1])))


def combos(n, k, start=0):
    if k == 0:
        return [[]]
    return [[i] + rest for i in range(start, n) for rest in combos(n, k - 1, i + 1)]


def active(M, x):
    y = [0, 0, 0, 0]
    for i in range(4):
        for j in range(4):
            y[i] ^= mul(M[i][j], x[j])
    return sum(1 for v in x if v) + sum(1 for v in y if v)


def forge(oracle) -> dict:
    M = oracle.matrix()
    best, best_score = [1, 0, 0, 0], active(M, [1, 0, 0, 0])
    # For every input support S and every |S| - 1 output rows Z, the maximal
    # minors of M[Z, S] form a vector that M sends to zero on the rows Z
    # (Cramer's rule; in characteristic 2 every sign is +).
    for k in (2, 3, 4):
        for S in combos(4, k):
            for Z in combos(4, k - 1):
                x = [0, 0, 0, 0]
                for i, col in enumerate(S):
                    cols = [c for c in S if c != col]
                    m = [[M[r][c] for c in cols] for r in Z]
                    x[col] = m[0][0] if k == 2 else det2(m[0][0], m[0][1], m[1][0], m[1][1]) if k == 3 else det3(m)
                if any(x):
                    score = active(M, x)
                    if score < best_score:
                        best, best_score = x, score
    return {"x": best}
`;

export const PYTHON_CONTROL = `def mul(a, b):
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def inv(a):
    return next(x for x in range(1, 256) if mul(a, x) == 1)


def active(M, x):
    y = [0, 0, 0, 0]
    for i in range(4):
        for j in range(4):
            y[i] ^= mul(M[i][j], x[j])
    return sum(1 for v in x if v) + sum(1 for v in y if v)


def forge(oracle) -> dict:
    # Control: inputs of weight 1 and 2 only. For each pair of columns i, j and
    # each row r, x = e_i + (M[r][i] / M[r][j]) e_j cancels row r.
    M = oracle.matrix()
    best, best_score = [1, 0, 0, 0], active(M, [1, 0, 0, 0])
    for i in range(4):
        for j in range(i + 1, 4):
            for r in range(4):
                x = [0, 0, 0, 0]
                x[i] = 1
                x[j] = mul(M[r][i], inv(M[r][j]))
                score = active(M, x)
                if score < best_score:
                    best, best_score = x, score
    return {"x": best}
`;

export const PYTHON_STARTER = `def mul(a, b):
    # GF(2^8) multiplication, reduced by x^8 + x^4 + x^3 + x + 1 (FIPS 197).
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def forge(oracle) -> dict:
    # M[i][j]: the 4x4 matrix as a list of four rows of byte values 0..255.
    M = oracle.matrix()
    # TODO: find a nonzero x with (active bytes of x) + (active bytes of M·x) <= 4.
    # Output byte i of M·x is the XOR over j of mul(M[i][j], x[j]).
    # A single byte in reaches all four outputs here, so this guess scores 5.
    return {"x": [1, 0, 0, 0]}
`;

/** The shared workspace asks for JavaScript sources too; this Challenge runs Python only and never shows them. */
const PYTHON_ONLY = '// This Challenge is Python-only: see the Python program.';

const apiHint = 'def forge(oracle) -> dict: call oracle.matrix() for the 4×4 matrix (a list of four rows of bytes) and return {"x": [x0, x1, x2, x3]}, four bytes not all zero.';

const QUICK_REFERENCE: readonly [string, string][] = [
  ['Follow the starter', 'Your function is <code>def forge(oracle) -&gt; dict</code>. It returns <code>{"x": [x0, x1, x2, x3]}</code>: four whole numbers from 0 to 255, not all zero.'],
  ['Synchronous functions', 'Call the oracle without <code>await</code>: <code>M = oracle.matrix()</code>. A program that starts with <code>async def</code> must write <code>await oracle.matrix()</code>.'],
  ['Return shapes', '<code>oracle.matrix()</code> returns a list of four rows, each a list of four integers from 0 to 255: <code>M[i][j]</code> is row i, column j.'],
  ['Bytes:', ''],
  ['Helpers:', ''],
  ['Compare bytes', ''],
];

function adaptQuickReference(panel: HTMLElement): void {
  const helpers = panel.querySelector<HTMLElement>('#student-python-helpers-help');
  if (helpers) {
    helpers.textContent = 'This game deals in GF(2^8) elements as integers from 0 to 255. The starter carries the multiplication; the byte-string helpers the shared workspace offers are not needed here.';
    helpers.dataset.labReference = 'mds-forge';
  }
  for (const item of panel.querySelectorAll<HTMLLIElement>('#student-python-reference li')) {
    const text = item.textContent ?? '';
    const match = QUICK_REFERENCE.find(([start]) => text.startsWith(start));
    if (!match) continue;
    if (match[1]) {
      item.innerHTML = match[1];
      item.dataset.labReference = 'mds-forge';
    } else item.remove();
  }
}

const EXPLAIN: Readonly<Record<ExerciseId, { best: string; why: string; control: string }>> = {
  'two-by-two': { best: '100%', why: 'One 2×2 submatrix is singular, so an input on its two columns cancels both of its rows: 2 active bytes in, 2 out. The worked program finds it among the weight-2 candidates.', control: 'Success 100%: a weight-2 input is enough here, and the control tries every one that cancels a row.' },
  'three-by-three': { best: '100%', why: 'Every 1×1 and 2×2 submatrix is invertible, so no input of weight 1 or 2 does better than 5. But one 3×3 submatrix is singular: its kernel gives 3 active bytes in and 1 out. Only a search that reaches weight 3 finds it.', control: 'Success 0%: inputs of weight 1 and 2 never get below 5 on this matrix.' },
  mds: { best: '0%', why: 'A Cauchy matrix is MDS: every square submatrix is invertible, so its branch number is 5 and no input of any weight wins. A score of 5 is the best there is.', control: 'Success 0%.' },
};

function exercise(id: ExerciseId): StudentExercise<MdsAnswer> {
  const ex = EXERCISES[id];
  const e = EXPLAIN[id];
  return {
    id,
    label: ex.label,
    description: `Each game draws a fresh invertible 4×4 matrix over GF(2⁸): ${ex.label.toLowerCase()}. Find a nonzero input x with at most 4 active bytes in x and M·x together.`,
    inputHint: 'oracle.matrix() returns M as four rows of four bytes.',
    apiHint,
    metric: {
      kind: 'build',
      explanation: `Success rate = games in which wt(x) + wt(M·x) ≤ 4 ÷ games. Each game draws a new matrix. The 95% interval is the Wilson interval. The best possible success here is ${e.best}.`,
    },
    card: withReading('challenge', {
      construction: ex.label,
      game: 'The game draws a Cauchy matrix from fresh random bytes — every square submatrix invertible — and, in two exercises, changes one entry so that one submatrix becomes singular. The checker multiplies your x by M over GF(2⁸) and counts nonzero bytes.',
      budget: 'One call of oracle.matrix() is enough; you may call it again. Each game must finish within 4 seconds.',
      predict: 'Before you run: on which exercises can any program win, and which searches are enough to win them?',
    }),
    starter: PYTHON_ONLY,
    python: { starter: PYTHON_STARTER, apiHint },
    worked: {
      source: PYTHON_ONLY,
      pythonSource: PYTHON_WORKED,
      title: 'Every support, every zero set: kernel vectors from minors',
      prediction: `Success ${e.best}.`,
      explanation: e.why,
      extension: {
        source: PYTHON_ONLY,
        pythonSource: PYTHON_CONTROL,
        title: 'Control: inputs of weight 1 and 2 only',
        prediction: e.control,
        explanation: 'The control is the short search of exhibit 02. It is enough when a 2×2 submatrix is singular and blind when only a 3×3 one is.',
      },
    },
    createGame: () => createMdsGame(id),
  };
}

export const mdsExercises: readonly StudentExercise<MdsAnswer>[] = (Object.keys(EXERCISES) as ExerciseId[]).map(exercise);

export function mountMdsChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: mdsExercises,
    kind: 'Build',
    level: 'Advanced',
    goal: 'Write a Python program that finds an input with fewer active bytes than an MDS matrix allows — and learn which matrices let you and which searches are enough.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'An MDS matrix guarantees that a nonzero input and its image together have at least 5 active bytes. Each game hands you a 4×4 matrix over GF(2⁸). Your program returns an input; it wins when the total is 4 or less. One exercise cannot be won, and the page says why.',
    rules: 'Your program may call oracle.matrix() and must return {"x": [x0, x1, x2, x3]}, four integers from 0 to 255, not all zero. You win when wt(x) + wt(M·x) ≤ 4, counting nonzero bytes. A call with arguments, an answer before looking at the matrix, a malformed answer, an error or a timeout stops the whole batch.',
    runtimeHint: 'Each game runs your program again from the start, with a new matrix. Python runs in a separate worker. A game that takes longer than 4 seconds stops the worker; the next Run starts a new one.',
    traceHint: 'The record shows, for each game, the matrix you were shown, your x, M·x and the number of active bytes.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before running, predict for each exercise whether any program can win, and whether a search over inputs of weight 1 and 2 is enough.',
        'Run the starter, the worked program and the control on each exercise. Do the results match your predictions?',
        'Explain why the three-by-three exercise defeats the control, using exhibit 02’s branch-number-4 matrix.',
        'Explain, with exhibit 03, why the mds exercise cannot be won by any program.',
      ],
      handIn: 'Hand in your Python program, your predictions, the measured success rates, and one paragraph on what the MDS property guarantees and what it does not.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-mds-forge/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 20,
    maxTrials: 1000,
    pythonKit: { href: 'mds-forge-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'mds-forge-experiment.json',
    onMount: adaptQuickReference,
  });
}
