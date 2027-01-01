/**
 * The branch number of a linear map θ on n bytes (Daemen and Rijmen, "The Wide
 * Trail Design Strategy", Definition 3): B(θ) = min over nonzero x of
 * wt(x) + wt(θ(x)), weights counted in BYTES. For n = 4 it is at most 5.
 *
 * Computed exactly by the support/rank method: a nonzero x supported inside S
 * with (Mx)_Z = 0 exists exactly when the submatrix M[Z, S] has rank < |S|;
 * such an x has wt(x) ≤ |S| and wt(Mx) ≤ n − |Z|. So
 *   B(M) = min { |S| + n − |Z| : S ≠ ∅, M[Z, S] has rank < |S| },
 * over every input support S (weights 1 to n) and every output zero set Z.
 * The minimising pair also gives a witness: a kernel vector of M[Z, S].
 *
 * DIFFERENTIAL vs LINEAR (review of 2026-12-31, M1). `branchNumber(M)` is the
 * DIFFERENTIAL branch number (Definition 3): a difference x goes in, M·x comes out.
 * Linear masks travel the other way. At the bit level, for b = A·a the correlation
 * between the parities uᵗb and wᵗa is nonzero exactly when w = Aᵗu (Daemen, Govaerts
 * and Vandewalle, "Correlation Matrices", FSE 1994, eq. 23). Written per byte with the
 * trace form Tr(u·a) — the dual basis — the transpose of "multiply by c" is again
 * "multiply by c", so the byte-level mask map is Mᵀ and the LINEAR branch number
 * (Definition 4) is B(Mᵀ). Byte activity does not depend on the basis. Daemen and
 * Rijmen: "In general, the linear and differential branch number of a transformation
 * … are not equal." For an MDS matrix both are n + 1.
 */
import { apply, kernelVector, rank, sub, type Matrix } from '../linalg/det';
import { mul } from '../gf/gf256';
import { subsets } from './submatrices';

/** Nonzero bytes in v. A byte is active when it is not {00}; bits do not count separately. */
export const weight = (v: readonly number[]): number => v.filter((b) => b !== 0).length;

export interface BranchResult {
  readonly branch: number;
  readonly support: readonly number[];
  readonly zeros: readonly number[];
  readonly witness: readonly number[];
  readonly image: readonly number[];
  /** wt(witness) + wt(M·witness), measured directly: must equal `branch`. */
  readonly witnessWeight: number;
  readonly pairsExamined: number;
  readonly rankDeficient: number;
  /** The largest input weight the search looked at. */
  readonly maxInputWeight: number;
}

/** Mᵀ over GF(2⁸): entry (i, j) of the result is M[j][i]. */
export const transpose = (M: Matrix): number[][] => M[0].map((_, j) => M.map((row) => row[j]));

/** The linear branch number: masks propagate through Mᵀ (see above), so B_l(M) = B(Mᵀ). */
export function linearBranchNumber(M: Matrix): BranchResult {
  return branchNumber(transpose(M));
}

/** Input supports examined: every size from 1 to n. */
const supportSizes = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

export function branchNumber(M: Matrix): BranchResult {
  const n = M.length;
  let best = Infinity;
  let arg: { S: number[]; Z: number[] } | null = null;
  let pairs = 0;
  let deficient = 0;
  const sizes = supportSizes(n);
  for (const s of sizes) {
    for (const S of subsets(n, s)) {
      for (let z = 0; z <= n; z++) {
        for (const Z of subsets(n, z)) {
          pairs++;
          if (rank(sub(M, Z, S)) >= S.length) continue;
          deficient++;
          const candidate = S.length + n - Z.length;
          if (candidate < best) {
            best = candidate;
            arg = { S, Z };
          }
        }
      }
    }
  }
  if (!arg) throw new Error('No input support was examined.');
  const k = kernelVector(sub(M, arg.Z, arg.S), arg.S.length);
  if (!k) throw new Error('The rank-deficient submatrix gave no kernel vector.');
  const witness = new Array<number>(n).fill(0);
  arg.S.forEach((col, i) => {
    witness[col] = k[i];
  });
  const image = apply(M, witness);
  return {
    branch: best,
    support: arg.S,
    zeros: arg.Z,
    witness,
    image,
    witnessWeight: weight(witness) + weight(image),
    pairsExamined: pairs,
    rankDeficient: deficient,
    maxInputWeight: Math.max(...sizes),
  };
}

/**
 * The INCOMPLETE search the brief warns about: every input of weight 1 or 2 (up
 * to a nonzero scale factor, which changes no weight). It can miss a weight-3
 * minimum, and does for the B = 4 fixture.
 */
export function lowWeightSearch(M: Matrix, maxWeight = 2): { best: number; witness: number[]; inputs: number } {
  const n = M.length;
  let best = Infinity;
  let witness: number[] = [];
  let inputs = 0;
  const consider = (x: number[]): void => {
    inputs++;
    const b = weight(x) + weight(apply(M, x));
    if (b < best) {
      best = b;
      witness = x;
    }
  };
  for (let w = 1; w <= maxWeight; w++) {
    for (const S of subsets(n, w)) {
      const free = w - 1;
      const total = 255 ** free;
      for (let t = 0; t < total; t++) {
        const x = new Array<number>(n).fill(0);
        x[S[0]] = 1;
        let r = t;
        for (let i = 1; i < w; i++) {
          x[S[i]] = (r % 255) + 1;
          r = Math.floor(r / 255);
        }
        consider(x);
      }
    }
  }
  return { best, witness, inputs };
}

/** A multiplication table, for the brute-force cross-check (64 KiB). */
export function mulTable(): Uint8Array {
  const t = new Uint8Array(65536);
  for (let a = 0; a < 256; a++) for (let b = 0; b < 256; b++) t[(a << 8) | b] = mul(a, b);
  return t;
}
