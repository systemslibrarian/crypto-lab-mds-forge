/**
 * The MDS criterion (Junod and Vaudenay, SAC 2004, Theorem 1, after MacWilliams
 * and Sloane): a square matrix over a field is MDS exactly when every square
 * submatrix is nonsingular. A 4×4 matrix has C(4,1)² + C(4,2)² + C(4,3)² +
 * C(4,4)² = 16 + 36 + 16 + 1 = 69 of them.
 */
import { det, sub, type Matrix } from '../linalg/det';

export interface Minor {
  readonly size: number;
  readonly rows: readonly number[];
  readonly cols: readonly number[];
  readonly det: number;
  readonly ok: boolean;
}

/** Every k-element subset of {0..n−1}, in lexicographic order. */
export function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  const go = (start: number, acc: number[]): void => {
    if (acc.length === k) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < n; i++) go(i + 1, [...acc, i]);
  };
  go(0, []);
  return out;
}

/** The sizes of square submatrix the test examines: all of them, 1 to n. */
export const minorSizes = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

export function allMinors(M: Matrix): Minor[] {
  const n = M.length;
  const out: Minor[] = [];
  for (const size of minorSizes(n)) {
    for (const rows of subsets(n, size)) {
      for (const cols of subsets(n, size)) {
        const d = det(sub(M, rows, cols));
        out.push({ size, rows, cols, det: d, ok: d !== 0 });
      }
    }
  }
  return out;
}

export interface MdsResult {
  readonly minors: readonly Minor[];
  readonly examined: number;
  readonly singular: number;
  readonly bySize: readonly { size: number; examined: number; singular: number }[];
  readonly mds: boolean;
  readonly firstFailure: Minor | null;
}

export function mdsTest(M: Matrix): MdsResult {
  const minors = allMinors(M);
  const bad = minors.filter((m) => !m.ok);
  const bySize = minorSizes(M.length).map((size) => ({
    size,
    examined: minors.filter((m) => m.size === size).length,
    singular: bad.filter((m) => m.size === size).length,
  }));
  return { minors, examined: minors.length, singular: bad.length, bySize, mds: bad.length === 0, firstFailure: bad[0] ?? null };
}
