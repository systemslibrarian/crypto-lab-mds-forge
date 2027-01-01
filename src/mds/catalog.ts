/**
 * The matrices the exhibits offer, the learner's own matrix, and the checks
 * every exhibit runs before it makes a diffusion claim.
 */
import { MIXCOLUMNS } from '../cipher/aes';
import { det, type Matrix } from '../linalg/det';
import { branchNumber, linearBranchNumber, type BranchResult } from './branch';
import { mdsTest, type MdsResult } from './submatrices';

const rowsOf = (hex: string): number[][] => hex.split('/').map((r) => r.trim().split(/\s+/).map((b) => parseInt(b, 16)));

export const PRESETS = {
  mixcolumns: { label: 'AES MixColumns — circ(02, 03, 01, 01)', M: MIXCOLUMNS.map((r) => [...r]) },
  invmix: { label: 'AES InvMixColumns — circ(0e, 0b, 0d, 09)', M: rowsOf('0e 0b 0d 09 / 09 0e 0b 0d / 0d 09 0e 0b / 0b 0d 09 0e') },
  b4: { label: 'A matrix with branch number 4 (the brief’s fixture)', M: rowsOf('b4 d3 66 d9 / 23 88 25 80 / 5a 31 4d 1e / 68 db 16 1b') },
  b3: { label: 'A matrix with branch number 3 (the brief’s fixture)', M: rowsOf('e9 9e dd 4b / 00 6d 85 63 / 00 52 1e 0c / 98 fd 5e 6a') },
  asym: { label: 'Binary rows 1100 / 1010 / 1110 / 1001 — differential branch number 2, linear 3', M: rowsOf('01 01 00 00 / 01 00 01 00 / 01 01 01 00 / 01 00 00 01') },
  identity: { label: 'The identity — no mixing at all', M: rowsOf('01 00 00 00 / 00 01 00 00 / 00 00 01 00 / 00 00 00 01') },
  singular: { label: 'circ(01, 01, 00, 00) — singular', M: rowsOf('01 01 00 00 / 00 01 01 00 / 00 00 01 01 / 01 00 00 01') },
  zero: { label: 'The zero matrix', M: rowsOf('00 00 00 00 / 00 00 00 00 / 00 00 00 00 / 00 00 00 00') },
} as const;
export type PresetId = keyof typeof PRESETS;
export type MatrixChoice = PresetId | 'custom';

/** The learner's matrix (exhibit 04), shared by every exhibit that offers "Your matrix". */
let custom: number[][] = MIXCOLUMNS.map((r) => [...r]);
const listeners = new Set<() => void>();
export const customMatrix = (): number[][] => custom.map((r) => [...r]);
export function setCustomMatrix(M: number[][]): void {
  const same = M.every((r, i) => r.every((v, j) => v === custom[i][j]));
  if (same) return;
  custom = M.map((r) => [...r]);
  for (const f of listeners) f();
}
export function onCustomChange(f: () => void): void {
  listeners.add(f);
}
export const matrixOf = (choice: MatrixChoice): number[][] => (choice === 'custom' ? customMatrix() : PRESETS[choice].M.map((r) => [...r]));
export const labelOf = (choice: MatrixChoice): string => (choice === 'custom' ? 'Your matrix (from exhibit 04)' : PRESETS[choice].label);

export type ParseResult = { ok: true; M: number[][] } | { ok: false; bad: { row: number; col: number; text: string }[] };
/** Strict parsing of a typed grid: each cell is one or two hex digits, 00 to ff, nothing else. */
export function parseGrid(cells: readonly (readonly string[])[]): ParseResult {
  const bad: { row: number; col: number; text: string }[] = [];
  const M = cells.map((r, i) =>
    r.map((t, j) => {
      const s = t.trim().toLowerCase().replace(/^0x/, '');
      if (!/^[0-9a-f]{1,2}$/.test(s)) {
        bad.push({ row: i, col: j, text: t });
        return 0;
      }
      return parseInt(s, 16);
    }),
  );
  return bad.length ? { ok: false, bad } : { ok: true, M };
}

export type Assessment =
  /** Not invertible: unsuitable as a cipher layer. `branch` is still computed — the branch number is defined for every linear map (review M3). */
  | { readonly status: 'zero'; readonly det: 0; readonly branch: BranchResult }
  | { readonly status: 'singular'; readonly det: 0; readonly mds: MdsResult; readonly branch: BranchResult }
  | { readonly status: 'ok'; readonly det: number; readonly mds: MdsResult; readonly branch: BranchResult; readonly linear: BranchResult; readonly agree: boolean };

/**
 * Invariant 3: a singular matrix is flagged before any diffusion claim. The
 * zero matrix is refused as a cipher layer. Both still carry their branch number:
 * it is defined for any linear map (the zero map's is 1), but no bound, cost
 * comparison or attack is built on a layer that cannot be inverted — that is this
 * page's policy, not a gap in the definition (review M3). Otherwise the MDS test and the branch
 * number are computed independently and reported side by side (invariant 2);
 * `agree` is "MDS by submatrices ⇔ B = n + 1".
 */
export function assess(M: Matrix): Assessment {
  if (M.every((r) => r.every((v) => v === 0))) return { status: 'zero', det: 0, branch: branchNumber(M) };
  const d = det(M);
  if (d === 0) return { status: 'singular', det: 0, mds: mdsTest(M), branch: branchNumber(M) };
  const mds = mdsTest(M);
  const branch = branchNumber(M);
  return { status: 'ok', det: d, mds, branch, linear: linearBranchNumber(M), agree: mds.mds === (branch.branch === M.length + 1) };
}

export const ZERO_REASON = 'UNSUITABLE AS A CIPHER LAYER — the zero matrix sends every input to zero, so it cannot be inverted and nothing encrypted through it could be decrypted. The page builds no bound, comparison or attack on it. Its branch number is still defined (exhibit 02 computes it): the policy is about cipher layers, not about the definition.';
export const SINGULAR_REASON = 'NOT INVERTIBLE — this matrix has determinant 00 over GF(2⁸): some nonzero input maps to all zeros, so the layer loses information and a cipher could not be decrypted. No diffusion claim is made for it as a cipher layer. Its branch number is still defined (exhibit 02 computes it); what fails is invertibility, not the definition.';
