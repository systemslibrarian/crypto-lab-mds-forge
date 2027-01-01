/**
 * The linear-algebra attack of exhibit 05's negative claim. With the identity
 * S-box, every step of the toy cipher is linear over GF(2) and the round keys
 * are XORed in, so E(p) = A·p ⊕ E(0) for a fixed 128×128 bit matrix A. A does
 * NOT depend on the keys (corrected after the review of 2026-12-31, M2): it is
 * the product of the public ShiftRows and column-mixing layers over the rounds,
 * and the keys only enter the constant E(0). `publicLinearMatches` checks this
 * on every run by rebuilding A with every round key set to zero.
 *
 * The attack here is the GENERIC reconstruction of an unknown affine map: 129
 * chosen plaintexts — 0 and the 128 single-bit blocks — give A column by column,
 * then Gaussian elimination solves A·p = C ⊕ E(0) to decrypt a ciphertext it was
 * never given the plaintext of. It is not a minimum: an attacker who knows the
 * layers computes A itself and needs only E(0). Its purpose is to show that
 * diffusion without nonlinearity buys nothing; it is not an attack on AES. No key
 * bit is ever recovered or needed.
 *
 * Bit encoding: bit k of a block is bit (k mod 8) of byte ⌊k/8⌋.
 */
import { toyEncrypt, type SboxKind } from './aes';
import type { Matrix } from '../linalg/det';
import { bytesFrom, type Rng } from '../rng';

const bit = (b: Uint8Array, k: number): number => (b[k >> 3] >> (k & 7)) & 1;
const unit = (k: number): Uint8Array => {
  const u = new Uint8Array(16);
  u[k >> 3] = 1 << (k & 7);
  return u;
};

/** Solve A·p = y over GF(2) (A given by its 128 columns). Null when A is singular. */
export function solveGf2(columns: readonly Uint8Array[], y: Uint8Array): Uint8Array | null {
  // Row i of the augmented system as a bigint: bits 0..127 are A[i][k], bit 128 is y_i.
  const rows: bigint[] = Array.from({ length: 128 }, (_, i) => {
    let r = BigInt(bit(y, i)) << 128n;
    for (let k = 0; k < 128; k++) if (bit(columns[k], i)) r |= 1n << BigInt(k);
    return r;
  });
  for (let c = 0; c < 128; c++) {
    const m = 1n << BigInt(c);
    const p = rows.findIndex((r, i) => i >= c && (r & m) !== 0n);
    if (p < 0) return null;
    [rows[c], rows[p]] = [rows[p], rows[c]];
    for (let i = 0; i < 128; i++) if (i !== c && (rows[i] & m) !== 0n) rows[i] ^= rows[c];
  }
  const p = new Uint8Array(16);
  for (let k = 0; k < 128; k++) if ((rows[k] >> 128n) & 1n) p[k >> 3] |= 1 << (k & 7);
  return p;
}

export interface LinearAttack {
  readonly rounds: number;
  readonly sbox: SboxKind;
  readonly queries: number;
  readonly roundKeys: string[];
  readonly secret: string;
  readonly ciphertext: string;
  readonly e0: string;
  readonly recovered: string | null;
  /** The attack's answer equals the secret plaintext. */
  readonly success: boolean;
  /** E(recovered) equals the intercepted ciphertext. */
  readonly reencrypts: boolean;
  /** The 128 columns read from the oracle equal A computed from the public layers with all round keys zero (review M2). */
  readonly publicLinearMatches: boolean;
  /** Three random plaintexts a, b, c: E(a) ⊕ E(b) ⊕ E(c) = E(a ⊕ b ⊕ c), the affine test. */
  readonly affineSamples: { a: string; b: string; c: string; lhs: string; rhs: string; holds: boolean }[];
}

const hexOf = (b: Uint8Array): string => [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
const xor = (a: Uint8Array, b: Uint8Array): Uint8Array => a.map((v, i) => v ^ b[i]);

export function linearAttack(M: Matrix, sbox: SboxKind, rounds: number, rng: Rng): LinearAttack {
  const roundKeys = Array.from({ length: rounds + 1 }, () => bytesFrom(rng, 16));
  const secret = bytesFrom(rng, 16);
  let queries = 0;
  const oracle = (p: Uint8Array): Uint8Array => {
    queries++;
    return toyEncrypt(p, roundKeys, M, sbox);
  };
  const ciphertext = toyEncrypt(secret, roundKeys, M, sbox); // intercepted, not an oracle query
  const e0 = oracle(new Uint8Array(16));
  const columns = Array.from({ length: 128 }, (_, k) => xor(oracle(unit(k)), e0));
  const recovered = solveGf2(columns, xor(ciphertext, e0));
  // The same 128 columns from the public layers alone: every round key zero, so E is linear and E(0) = 0.
  const zeroKeys = roundKeys.map(() => new Uint8Array(16));
  const publicColumns = Array.from({ length: 128 }, (_, k) => toyEncrypt(unit(k), zeroKeys, M, sbox));
  const publicLinearMatches = publicColumns.every((c, k) => hexOf(c) === hexOf(columns[k]));
  const affineSamples = Array.from({ length: 3 }, () => {
    const a = bytesFrom(rng, 16);
    const b = bytesFrom(rng, 16);
    const c = bytesFrom(rng, 16);
    const E = (p: Uint8Array): Uint8Array => toyEncrypt(p, roundKeys, M, sbox);
    const lhs = xor(xor(E(a), E(b)), E(c));
    const rhs = E(xor(xor(a, b), c));
    return { a: hexOf(a), b: hexOf(b), c: hexOf(c), lhs: hexOf(lhs), rhs: hexOf(rhs), holds: hexOf(lhs) === hexOf(rhs) };
  });
  return {
    rounds,
    sbox,
    queries,
    roundKeys: roundKeys.map(hexOf),
    secret: hexOf(secret),
    ciphertext: hexOf(ciphertext),
    e0: hexOf(e0),
    recovered: recovered ? hexOf(recovered) : null,
    success: recovered !== null && hexOf(recovered) === hexOf(secret),
    reencrypts: recovered !== null && hexOf(toyEncrypt(recovered, roundKeys, M, sbox)) === hexOf(ciphertext),
    publicLinearMatches,
    affineSamples,
  };
}
