/**
 * The brute-force cross-check of the branch number: every nonzero input x of
 * weights 1 to 4, up to a nonzero scale factor (wt(cx) = wt(x) and
 * wt(M·cx) = wt(M·x), so the first active byte can be fixed to {01}). That is
 * 4 + 6·255 + 4·255² + 255³ = 16,843,009 inputs for n = 4. It shares nothing
 * with branch.ts but the field multiplication: it never forms a submatrix.
 */
import { mul } from '../gf/gf256';
import type { Matrix } from '../linalg/det';

export const BRUTE_INPUTS = 4 + 6 * 255 + 4 * 255 ** 2 + 255 ** 3;

export interface BruteResult {
  readonly best: number;
  readonly witness: number[];
  readonly inputs: number;
  readonly byWeight: number[];
}

const activeBytes = (w: number): number => (w & 0xff ? 1 : 0) + (w & 0xff00 ? 1 : 0) + (w & 0xff0000 ? 1 : 0) + (w & 0xff000000 ? 1 : 0);

export function bruteBranch(M: Matrix): BruteResult {
  const n = 4;
  if (M.length !== n || M.some((r) => r.length !== n)) throw new RangeError('The brute-force check is written for 4×4 matrices.');
  // col[j][v]: column j of M times v, the four output bytes packed into one 32-bit word.
  const col = Array.from({ length: n }, (_, j) => {
    const t = new Int32Array(256);
    for (let v = 0; v < 256; v++) t[v] = mul(M[0][j], v) | (mul(M[1][j], v) << 8) | (mul(M[2][j], v) << 16) | (mul(M[3][j], v) << 24);
    return t;
  });
  let best = Infinity;
  let witness: number[] = [];
  let inputs = 0;
  const byWeight = [0, 0, 0, 0, 0];
  const supports: number[][] = [];
  for (let mask = 1; mask < 16; mask++) supports.push([0, 1, 2, 3].filter((i) => mask & (1 << i)));
  supports.sort((a, b) => a.length - b.length);
  for (const S of supports) {
    const w = S.length;
    const [a, b, c, d] = S;
    const base = col[a][1];
    const record = (img: number, xs: number[]): void => {
      const total = w + activeBytes(img);
      if (total < best) {
        best = total;
        witness = [0, 0, 0, 0];
        S.forEach((i, k) => {
          witness[i] = xs[k];
        });
      }
    };
    if (w === 1) {
      inputs++;
      record(base, [1]);
    } else if (w === 2) {
      for (let v = 1; v < 256; v++) {
        inputs++;
        const img = base ^ col[b][v];
        if (w + activeBytes(img) < best) record(img, [1, v]);
      }
    } else if (w === 3) {
      for (let v = 1; v < 256; v++) {
        const t = base ^ col[b][v];
        for (let u = 1; u < 256; u++) {
          inputs++;
          const img = t ^ col[c][u];
          if (w + activeBytes(img) < best) record(img, [1, v, u]);
        }
      }
    } else {
      for (let v = 1; v < 256; v++) {
        const t = base ^ col[b][v];
        for (let u = 1; u < 256; u++) {
          const t2 = t ^ col[c][u];
          for (let s = 1; s < 256; s++) {
            inputs++;
            const img = t2 ^ col[d][s];
            if (w + activeBytes(img) < best) record(img, [1, v, u, s]);
          }
        }
      }
    }
    byWeight[w] += 255 ** (w - 1);
  }
  return { best, witness, inputs, byWeight };
}
