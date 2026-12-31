/**
 * The worked program, the control and the starter, written once in TypeScript
 * so the unit tests and the shared fixtures run exactly what python/solutions
 * and python/starters do. None uses the lab's linear-algebra module: each
 * carries its own 2×2 and 3×3 determinants, as the Python does.
 */
import { inv, mul } from '../gf/gf256';

type Oracle = { matrix(): Promise<unknown> };
type Answer = { x: number[] };

const det2 = (a: number, b: number, c: number, d: number): number => mul(a, d) ^ mul(b, c);
const det3 = (m: number[][]): number =>
  mul(m[0][0], det2(m[1][1], m[1][2], m[2][1], m[2][2])) ^ mul(m[0][1], det2(m[1][0], m[1][2], m[2][0], m[2][2])) ^ mul(m[0][2], det2(m[1][0], m[1][1], m[2][0], m[2][1]));
const applyM = (M: number[][], x: number[]): number[] => M.map((row) => row.reduce((acc, m, j) => acc ^ mul(m, x[j]), 0));
const wt = (v: number[]): number => v.filter((b) => b !== 0).length;
/** k-element subsets of {0..n−1}, in lexicographic order. */
const combos = (n: number, k: number): number[][] => {
  const out: number[][] = [];
  const go = (start: number, acc: number[]): void => {
    if (acc.length === k) {
      out.push(acc);
      return;
    }
    for (let i = start; i < n; i++) go(i + 1, [...acc, i]);
  };
  go(0, []);
  return out;
};

/**
 * For every input support S and every |S| − 1 output rows Z, the vector of
 * maximal minors of M[Z, S] (Cramer's rule; in characteristic 2 every sign is
 * +) lies in its kernel: it zeroes the rows Z. Try them all and keep the input
 * with the fewest active bytes in and out.
 */
export async function worked(oracle: Oracle): Promise<Answer> {
  const M = (await oracle.matrix()) as number[][];
  let best: number[] = [1, 0, 0, 0];
  let bestScore = wt(best) + wt(applyM(M, best));
  for (const k of [2, 3, 4]) {
    for (const S of combos(4, k)) {
      for (const Z of combos(4, k - 1)) {
        const minor = (skip: number): number => {
          const cols = S.filter((_, i) => i !== skip);
          const m = Z.map((r) => cols.map((c) => M[r][c]));
          return k === 2 ? m[0][0] : k === 3 ? det2(m[0][0], m[0][1], m[1][0], m[1][1]) : det3(m);
        };
        const x = [0, 0, 0, 0];
        S.forEach((c, i) => {
          x[c] = minor(i);
        });
        if (wt(x) === 0) continue;
        const s = wt(x) + wt(applyM(M, x));
        if (s < bestScore) {
          best = x;
          bestScore = s;
        }
      }
    }
  }
  return { x: best };
}

/** Control: inputs of weight 1 and 2 only — for each pair of columns, cancel one output row. */
export async function control(oracle: Oracle): Promise<Answer> {
  const M = (await oracle.matrix()) as number[][];
  let best: number[] = [1, 0, 0, 0];
  let bestScore = wt(best) + wt(applyM(M, best));
  for (const [i, j] of combos(4, 2)) {
    for (let r = 0; r < 4; r++) {
      const x = [0, 0, 0, 0];
      x[i] = 1;
      x[j] = mul(M[r][i], inv(M[r][j]));
      const s = wt(x) + wt(applyM(M, x));
      if (s < bestScore) {
        best = x;
        bestScore = s;
      }
    }
  }
  return { x: best };
}

/** The starter: one unit vector. Never below the bound when every entry is nonzero. */
export async function starter(oracle: Oracle): Promise<Answer> {
  await oracle.matrix();
  return { x: [1, 0, 0, 0] };
}
