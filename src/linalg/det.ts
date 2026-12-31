/**
 * Linear algebra over GF(2^8): determinant, rank and a kernel vector, all by
 * Gaussian elimination WITH row pivoting. In characteristic 2 subtraction is
 * XOR and every sign is +, so the determinant needs no sign bookkeeping: a row
 * swap changes nothing.
 */
import { inv, mul } from '../gf/gf256';

export type Matrix = readonly (readonly number[])[];

/** Row-reduce a copy of M. Returns the reduced rows and the pivot column of each pivot row. */
function rref(M: Matrix): { R: number[][]; pivots: number[] } {
  const R = M.map((r) => [...r]);
  const rows = R.length;
  const cols = rows ? R[0].length : 0;
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    // Pivoting: any row at or below r with a nonzero entry in column c.
    const p = R.findIndex((row, i) => i >= r && row[c] !== 0);
    if (p < 0) continue;
    [R[r], R[p]] = [R[p], R[r]];
    const iv = inv(R[r][c]);
    R[r] = R[r].map((v) => mul(v, iv));
    for (let i = 0; i < rows; i++) {
      if (i === r || R[i][c] === 0) continue;
      const f = R[i][c];
      R[i] = R[i].map((v, j) => v ^ mul(f, R[r][j]));
    }
    pivots.push(c);
    r++;
  }
  return { R, pivots };
}

export function rank(M: Matrix): number {
  if (M.length === 0) return 0;
  return rref(M).pivots.length;
}

/** det of a square matrix over GF(2^8): the product of the pivots, or 0. */
export function det(M: Matrix): number {
  const n = M.length;
  if (n === 0) return 1;
  if (M.some((r) => r.length !== n)) throw new RangeError('det needs a square matrix.');
  const A = M.map((r) => [...r]);
  let d = 1;
  for (let c = 0; c < n; c++) {
    const p = A.findIndex((row, i) => i >= c && row[c] !== 0);
    if (p < 0) return 0;
    [A[c], A[p]] = [A[p], A[c]];
    d = mul(d, A[c][c]);
    const iv = inv(A[c][c]);
    for (let i = c + 1; i < n; i++) {
      if (A[i][c] === 0) continue;
      const f = mul(A[i][c], iv);
      for (let j = c; j < n; j++) A[i][j] ^= mul(f, A[c][j]);
    }
  }
  return d;
}

/**
 * A nonzero x with M·x = 0, or null when M has full column rank. With no rows
 * at all every vector is in the kernel, and e_0 is returned.
 */
export function kernelVector(M: Matrix, cols: number): number[] | null {
  if (M.length === 0) return cols > 0 ? Array.from({ length: cols }, (_, j) => (j === 0 ? 1 : 0)) : null;
  const { R, pivots } = rref(M);
  const free = Array.from({ length: cols }, (_, j) => j).find((j) => !pivots.includes(j));
  if (free === undefined) return null;
  const x = new Array<number>(cols).fill(0);
  x[free] = 1;
  // Pivot row k reads x[pivot] + R[k][free]·x[free] = 0, and in characteristic 2 minus is plus.
  pivots.forEach((pc, k) => {
    x[pc] = R[k][free];
  });
  return x;
}

/** M·x over GF(2^8). */
export const apply = (M: Matrix, x: readonly number[]): number[] =>
  M.map((row) => row.reduce((acc, m, j) => acc ^ mul(m, x[j]), 0));

/** The submatrix with the listed rows and columns, in the order given. */
export const sub = (M: Matrix, rows: readonly number[], cols: readonly number[]): number[][] =>
  rows.map((r) => cols.map((c) => M[r][c]));
