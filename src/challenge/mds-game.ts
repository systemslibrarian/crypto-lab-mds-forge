/**
 * The Challenge: beat the MDS bound. Each game draws a fresh invertible 4×4
 * matrix M over GF(2^8). oracle.matrix() shows it. Return {"x": [x0, x1, x2,
 * x3]}, a nonzero input of four bytes; you win when wt(x) + wt(M·x) ≤ 4 —
 * fewer active bytes, in and out, than an MDS matrix ever allows.
 *
 * How a game draws M (the Python kit does the same, byte for byte): take 32
 * random bytes; the first eight distinct ones, in order, are x0..x3, y0..y3,
 * and M[i][j] = (x_i ⊕ y_j)^-1 — a Cauchy matrix, every square submatrix of
 * which is nonsingular. Then, by exercise:
 *   two-by-two:     choose rows P2[b30 mod 6], columns P2[b31 mod 6]; set the
 *                   entry at the second row and column so that 2×2 minor is 0.
 *   three-by-three: choose rows P3[b30 mod 4], columns P3[b31 mod 4]; set the
 *                   entry at the third row and column so that 3×3 minor is 0.
 *   mds:            leave the Cauchy matrix alone.
 * A draw is kept only if M is invertible, every entry is nonzero, and (for
 * three-by-three) every 2×2 minor is nonzero; otherwise 32 new bytes are drawn.
 *
 * Exact best success: two-by-two 1 (a weight-2 input zeroes two outputs:
 * 2 + 2 = 4), three-by-three 1 (only a weight-3 input works: 3 + 1 = 4),
 * mds 0 (an MDS matrix has branch number 5, so no input wins).
 */
import type { StudentGame, StudentQuery, WireValue } from 'crypto-lab-hidden-bit/experiments';
import { inv, mul } from '../gf/gf256';
import { apply, det, sub } from '../linalg/det';
import { weight } from '../mds/branch';
import { subsets } from '../mds/submatrices';

export const EXERCISES = {
  'two-by-two': { plant: 2, label: 'One singular 2×2 submatrix' },
  'three-by-three': { plant: 3, label: 'One singular 3×3 submatrix, every 2×2 one invertible' },
  mds: { plant: 0, label: 'A Cauchy matrix — MDS' },
} as const satisfies Record<string, { plant: 0 | 2 | 3; label: string }>;
export type ExerciseId = keyof typeof EXERCISES;
export const DRAW_BYTES = 32;
export const MAX_DRAWS = 64;
/** A win: at most this many active bytes in and out — one fewer than an MDS matrix's 5. */
export const TARGET = 4;
export const PAIRS = subsets(4, 2);
export const TRIPLES = subsets(4, 3);

export interface GamePlatform {
  randomBytes(length: number): Uint8Array;
}
const webPlatform: GamePlatform = { randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) };

export const ARGS_MESSAGE = 'matrix takes no arguments.';
export const RETURN_MESSAGE = 'Return {"x": [x0, x1, x2, x3]}: four whole numbers from 0 to 255, not all zero.';
export const FIRST_MESSAGE = 'Look at the matrix first: call oracle.matrix().';
export const CLOSED_MESSAGE = 'This game is already closed.';

export interface MdsAnswer { readonly x: readonly number[] }

/** One attempt at drawing the game's matrix from 32 bytes; null when the draw is rejected. */
export function matrixFromDraw(id: ExerciseId, bytes: Uint8Array): number[][] | null {
  const distinct: number[] = [];
  for (const b of bytes) if (!distinct.includes(b) && distinct.length < 8) distinct.push(b);
  if (distinct.length < 8) return null;
  const xs = distinct.slice(0, 4);
  const ys = distinct.slice(4, 8);
  const M = xs.map((x) => ys.map((y) => inv(x ^ y)));
  const plant = EXERCISES[id].plant;
  if (plant === 2) {
    const [r1, r2] = PAIRS[bytes[30] % 6];
    const [c1, c2] = PAIRS[bytes[31] % 6];
    // det [[a, b], [c, m]] = a•m ⊕ b•c = 0  ⇔  m = b•c•a^-1.
    M[r2][c2] = mul(mul(M[r1][c2], M[r2][c1]), inv(M[r1][c1]));
  } else if (plant === 3) {
    const R = TRIPLES[bytes[30] % 4];
    const C = TRIPLES[bytes[31] % 4];
    const [r, c] = [R[2], C[2]];
    // The 3×3 minor is affine in its corner entry m: det = m•a ⊕ d0, with a the
    // 2×2 cofactor and d0 the minor with m = 0. So m = d0•a^-1 makes it zero.
    M[r][c] = 0;
    const d0 = det(sub(M, R, C));
    const a = det(sub(M, R.slice(0, 2), C.slice(0, 2)));
    if (a === 0) return null;
    M[r][c] = mul(d0, inv(a));
  }
  if (det(M) === 0) return null;
  if (M.some((row) => row.some((v) => v === 0))) return null;
  if (plant === 3) {
    for (const R of PAIRS) for (const C of PAIRS) if (det(sub(M, R, C)) === 0) return null;
  }
  return M;
}

export function drawMatrix(id: ExerciseId, randomBytes: (n: number) => Uint8Array): number[][] {
  for (let i = 0; i < MAX_DRAWS; i++) {
    const bytes = randomBytes(DRAW_BYTES);
    if (!(bytes instanceof Uint8Array) || bytes.length !== DRAW_BYTES) throw new Error('Random source returned an invalid byte string.');
    const M = matrixFromDraw(id, bytes);
    if (M) return M;
  }
  throw new Error(`No matrix accepted in ${MAX_DRAWS} draws.`);
}

/** The checker: wt(x) + wt(M·x), bytes counted, x nonzero. */
export const score = (M: number[][], x: readonly number[]): number => weight(x) + weight(apply(M, x));

const isAnswer = (x: unknown): x is number[] =>
  Array.isArray(x) && x.length === 4 && x.every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 255) && x.some((v) => v !== 0);

export async function createMdsGame(id: ExerciseId, platform: GamePlatform = webPlatform): Promise<StudentGame<MdsAnswer>> {
  if (!EXERCISES[id]) throw new TypeError('Unknown construction.');
  const M = drawMatrix(id, (n) => platform.randomBytes(n));
  const transcript: StudentQuery[] = [];
  let looked = false;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error(CLOSED_MESSAGE);
  };
  const parseResult = (raw: unknown): MdsAnswer => {
    checkOpen();
    if (!looked) return fail(new Error(FIRST_MESSAGE));
    const x = typeof raw === 'object' && raw !== null && !Array.isArray(raw) && Object.keys(raw).length === 1 ? (raw as Record<string, unknown>).x : undefined;
    if (!isAnswer(x)) return fail(new TypeError(RETURN_MESSAGE));
    return { x: [...x] };
  };
  const hexRow = (r: readonly number[]): string => r.map((v) => v.toString(16).padStart(2, '0')).join(' ');
  return {
    oracles: Object.freeze({
      matrix: async (argument: unknown) => {
        checkOpen();
        try {
          if (argument !== undefined && !(Array.isArray(argument) && argument.length === 0)) throw new TypeError(ARGS_MESSAGE);
          looked = true;
        } catch (error) {
          return fail(error);
        }
        transcript.push({ method: 'matrix', input: '', output: M.map(hexRow).join(' / ') });
        return M.map((r) => [...r]) as unknown as WireValue;
      },
    }),
    parseResult,
    finish: async (answer: MdsAnswer) => {
      const a = parseResult(answer);
      closed = true;
      const y = apply(M, a.x);
      const s = score(M, a.x);
      const won = s <= TARGET;
      return {
        won,
        title: won ? `Below the MDS bound: ${s} active bytes` : `Not below the bound: ${s} active bytes`,
        detail: `x = (${hexRow(a.x)}) has ${weight(a.x)} active byte${weight(a.x) === 1 ? '' : 's'}; M·x = (${hexRow(y)}) has ${weight(y)}. A win needs ${TARGET} or fewer in all.`,
        queries: transcript.map((q) => ({ ...q })),
        record: { construction: id, x: hexRow(a.x), image: hexRow(y), active: s },
      };
    },
    dispose: () => {
      closed = true;
    },
  };
}
