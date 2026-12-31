/**
 * AES round functions from FIPS 197-upd1 §5.1, with the column-mixing matrix
 * as a parameter so a learner's matrix can stand in for MixColumns, and a toy
 * key-alternating cipher built from them.
 *
 * Byte encoding: a 16-byte state is the input order of FIPS 197 — column by
 * column, s[r + 4c] = s_{r,c} (§3.4).
 */
import { assertByte, inv, mul } from '../gf/gf256';
import type { Matrix } from '../linalg/det';

/** MixColumns' matrix, FIPS 197-upd1 eq. 5.7: circ(02, 03, 01, 01). */
export const MIXCOLUMNS: Matrix = [
  [0x02, 0x03, 0x01, 0x01],
  [0x01, 0x02, 0x03, 0x01],
  [0x01, 0x01, 0x02, 0x03],
  [0x03, 0x01, 0x01, 0x02],
];

/** SBox(b): the inverse in GF(2^8) ({00} ↦ {00}), then the affine map of eq. 5.3 with c = {63}. */
export function sboxOf(b: number): number {
  assertByte(b, 'S-box input');
  const t = b === 0 ? 0 : inv(b);
  let out = 0;
  for (let i = 0; i < 8; i++) {
    const bit = ((t >> i) ^ (t >> ((i + 4) % 8)) ^ (t >> ((i + 5) % 8)) ^ (t >> ((i + 6) % 8)) ^ (t >> ((i + 7) % 8)) ^ (0x63 >> i)) & 1;
    out |= bit << i;
  }
  return out;
}
export const SBOX: Uint8Array = Uint8Array.from({ length: 256 }, (_, b) => sboxOf(b));

export type SboxKind = 'aes' | 'identity';
export const subBytes = (s: Uint8Array, kind: SboxKind = 'aes'): Uint8Array => (kind === 'aes' ? s.map((b) => SBOX[b]) : Uint8Array.from(s));

/** Row r moves left by r positions (§5.1.2). */
export function shiftRows(s: Uint8Array): Uint8Array {
  const o = new Uint8Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[r + 4 * c] = s[r + 4 * ((c + r) % 4)];
  return o;
}

/** Multiply every column by M (§5.1.3 when M is MIXCOLUMNS). */
export function mixColumns(s: Uint8Array, M: Matrix = MIXCOLUMNS): Uint8Array {
  const o = new Uint8Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let acc = 0;
      for (let k = 0; k < 4; k++) acc ^= mul(M[r][k], s[k + 4 * c]);
      o[r + 4 * c] = acc;
    }
  }
  return o;
}

export const xorBytes = (a: Uint8Array, b: Uint8Array): Uint8Array => a.map((v, i) => v ^ b[i]);

/** AES-128 KEYEXPANSION (§5.2): eleven 16-byte round keys. */
export function expandKey128(key: Uint8Array): Uint8Array[] {
  if (key.length !== 16) throw new RangeError('AES-128 takes a 16-byte key.');
  const w: number[][] = [];
  for (let i = 0; i < 4; i++) w.push([...key.slice(4 * i, 4 * i + 4)]);
  let rcon = 1;
  for (let i = 4; i < 44; i++) {
    let t = [...w[i - 1]];
    if (i % 4 === 0) {
      t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
      rcon = mul(rcon, 2);
    }
    w.push(w[i - 4].map((v, k) => v ^ t[k]));
  }
  return Array.from({ length: 11 }, (_, r) => Uint8Array.from(w.slice(4 * r, 4 * r + 4).flat()));
}

/** AES-128 CIPHER (§5.1), recording the state after each step for the Appendix B comparison. */
export function aes128Encrypt(pt: Uint8Array, key: Uint8Array): { out: Uint8Array; trace: { start: Uint8Array; sub: Uint8Array; shift: Uint8Array; mix?: Uint8Array }[] } {
  const k = expandKey128(key);
  let s = xorBytes(pt, k[0]);
  const trace = [];
  for (let r = 1; r <= 10; r++) {
    const start = s;
    const sub = subBytes(s);
    const shift = shiftRows(sub);
    const mix = r < 10 ? mixColumns(shift) : undefined;
    s = xorBytes(mix ?? shift, k[r]);
    trace.push({ start, sub, shift, mix });
  }
  return { out: s, trace };
}

/**
 * The toy cipher of exhibit 05: a key-alternating cipher with AES's structure —
 * k_0 added, then `rounds` rounds of SubBytes (the AES S-box or the identity),
 * ShiftRows, column mixing by M and the round key. Round keys are independent
 * random bytes, not an AES key schedule.
 */
export function toyEncrypt(pt: Uint8Array, roundKeys: readonly Uint8Array[], M: Matrix, sbox: SboxKind): Uint8Array {
  let s = xorBytes(pt, roundKeys[0]);
  for (let r = 1; r < roundKeys.length; r++) s = xorBytes(mixColumns(shiftRows(subBytes(s, sbox)), M), roundKeys[r]);
  return s;
}
