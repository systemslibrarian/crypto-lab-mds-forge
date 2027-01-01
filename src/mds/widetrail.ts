/**
 * The wide-trail bounds, scoped to AES's round structure: a key-alternating
 * cipher whose round is SubBytes, ShiftRows, a column mixing θ applied to every
 * column, and a round key.
 *
 * Daemen and Rijmen, "The Wide Trail Design Strategy" (Cryptography and Coding
 * 2001): Theorem 1 (§4.3) — any two-round trail has at least B(θ) active
 * S-boxes; Theorem 2 (§5.3) — any four-round trail has at least B(θ) × B(Θ, Ξ);
 * Lemma 2 (§5.4) — when the byte transposition is diffusion-optimal, B(Θ, Ξ) ≥
 * B(θ). ShiftRows is diffusion-optimal (checked below), so four rounds give at
 * least B(θ)². For MixColumns, B = 5: 5 and 25, the 25 of "AES and the Wide
 * Trail Design Strategy" (EUROCRYPT 2002, p. 108).
 *
 * These count active S-boxes in a trail. They say nothing about how good the
 * S-box is; exhibit 05's negative claim is about exactly that gap.
 */

/** ShiftRows moves byte (r, c) to column (c − r) mod 4. */
export const shiftRowsColumnOf = (r: number, c: number): number => (c - r + 4) % 4;

/** Diffusion-optimal (Definition 5): the four bytes of every column land in four different columns. */
export function shiftRowsDiffusionOptimal(): boolean {
  for (let c = 0; c < 4; c++) {
    const dest = new Set([0, 1, 2, 3].map((r) => shiftRowsColumnOf(r, c)));
    if (dest.size !== 4) return false;
  }
  return true;
}

export interface Bounds {
  readonly branch: number;
  readonly twoRound: number;
  readonly fourRound: number;
  readonly eightRound: number;
}

/** Lower bounds on active S-boxes from the column mixing's branch number. Eight rounds: two four-round blocks. */
export function activeSboxBounds(branch: number): Bounds {
  const b = branch;
  return { branch, twoRound: b, fourRound: b * b, eightRound: 2 * b * b };
}

/**
 * A two-round DIFFERENTIAL trail that meets the two-round bound, built from a (differential) branch-number
 * witness x (wt(x) + wt(Mx) = B): the difference x enters column 0's mixing.
 * Before ShiftRows, row r of column 0 sat in column r, so round 1's active
 * S-boxes are at (r, r) for each active x_r; round 2's are at (r, 0) for each
 * active byte of M·x. Grids are 4×4 booleans, [row][column].
 */
export function twoRoundTrail(witness: readonly number[], image: readonly number[]): { round1: boolean[][]; round2: boolean[][]; active: number } {
  const blank = (): boolean[][] => Array.from({ length: 4 }, () => [false, false, false, false]);
  const round1 = blank();
  const round2 = blank();
  witness.forEach((v, r) => {
    if (v !== 0) round1[r][(r + 0) % 4] = true;
  });
  image.forEach((v, r) => {
    if (v !== 0) round2[r][0] = true;
  });
  const count = (g: boolean[][]): number => g.flat().filter(Boolean).length;
  return { round1, round2, active: count(round1) + count(round2) };
}
