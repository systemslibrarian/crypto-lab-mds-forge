/**
 * Correctness and known-answer tests. Every expected value comes from a
 * specification, a paper, the brief (whose fixtures were recomputed by a
 * separate Python script before the build: docs/kat-sources.md), or a hand
 * derivation written out beside it — never from this lab's own output.
 */
import { describe, expect, it } from 'vitest';
import fips from '../kat/fips197-appendix-b.json';
import { assertByte, fieldSelfTest, inv, isByte, mul, mulMatrixBits, xorCount, xtime } from '../gf/gf256';
import { aes128Encrypt, MIXCOLUMNS, mixColumns, SBOX, sboxOf, shiftRows, toyEncrypt } from '../cipher/aes';
import { linearAttack, solveGf2 } from '../cipher/linear';
import { apply, det, kernelVector, rank } from '../linalg/det';
import { branchNumber, linearBranchNumber, lowWeightSearch, transpose, weight } from './branch';
import { bruteBranch, BRUTE_INPUTS } from './brute';
import { assess, parseGrid, PRESETS } from './catalog';
import { matrixCost, rowCost } from './cost';
import { mdsTest } from './submatrices';
import { activeSboxBounds, shiftRowsDiffusionOptimal, twoRoundTrail } from './widetrail';
import { seeded } from '../testing/seeded';

const fromHex = (h: string): Uint8Array => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));
const toHex = (b: Uint8Array): string => [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
/** A second, separately written GF(2^8) multiply (Russian-peasant with 0x1b), for the B2 check. */
const mul2 = (a: number, b: number): number => {
  let r = 0;
  while (b) {
    if (b & 1) r ^= a;
    a = a & 0x80 ? ((a << 1) ^ 0x1b) & 0xff : a << 1;
    b >>= 1;
  }
  return r;
};
const applyIndependent = (M: number[][], x: number[]): number[] => M.map((row) => row.reduce((acc, m, j) => acc ^ mul2(m, x[j]), 0));
const M = (id: keyof typeof PRESETS): number[][] => PRESETS[id].M.map((r) => [...r]);

describe('GF(2^8) — FIPS 197-upd1 §4', () => {
  it('passes every FIPS 197-upd1 worked example before anything runs (invariant 1)', () => {
    const checks = fieldSelfTest(sboxOf);
    expect(checks).toHaveLength(10);
    for (const c of checks) expect(c.got, c.name).toBe(c.expected);
  });
  it('xtime is eq. 4.5: shift, and XOR {1b} when b7 was set', () => {
    expect(xtime(0x57)).toBe(0xae);
    expect(xtime(0xae)).toBe(0x47);
    expect(xtime(0x80)).toBe(0x1b);
  });
  it('every nonzero byte has an inverse: b • b^-1 = {01} (eq. 4.10); {00} has none', () => {
    for (let b = 1; b < 256; b++) expect(mul(b, inv(b))).toBe(1);
    expect(() => inv(0)).toThrow('no multiplicative inverse');
  });
  it('the shift-and-add multiply agrees with a separately written one on all 65,536 pairs', () => {
    for (let a = 0; a < 256; a++) for (let b = 0; b < 256; b++) if (mul(a, b) !== mul2(a, b)) throw new Error(`${a}·${b}`);
  });
  it('SBox equals FIPS 197-upd1 Table 4 on all 256 inputs', () => {
    expect(toHex(SBOX)).toBe(fips.sbox);
  });
});

describe('AES round functions — FIPS 197-upd1 Appendix B', () => {
  it('MixColumns maps every ShiftRows state of rounds 1–9 to the printed MixColumns state (36 columns)', () => {
    for (const r of fips.rounds.slice(0, 9)) expect(toHex(mixColumns(fromHex(r.afterShiftRows!))), `round ${r.round}`).toBe(r.afterMixColumns);
  });
  it('SubBytes and ShiftRows reproduce all ten rounds', () => {
    for (const r of fips.rounds) {
      expect(toHex(fromHex(r.start).map((b) => SBOX[b]))).toBe(r.afterSubBytes);
      expect(toHex(shiftRows(fromHex(r.afterSubBytes)))).toBe(r.afterShiftRows);
    }
  });
  it('AES-128 encrypts the Appendix B input to 3925841d02dc09fbdc118597196a0b32, every intermediate state as printed', () => {
    const { out, trace } = aes128Encrypt(fromHex(fips.input), fromHex(fips.key));
    expect(toHex(out)).toBe(fips.output);
    trace.forEach((t, i) => expect(toHex(t.start), `round ${i + 1}`).toBe(fips.rounds[i].start));
  });
  it('MixColumns: e0 = (01,00,00,00) ↦ (02,01,01,03) and (db,13,53,45) ↦ (8e,4d,a1,bc) (brief check A)', () => {
    expect(apply(MIXCOLUMNS, [1, 0, 0, 0])).toEqual([0x02, 0x01, 0x01, 0x03]);
    expect(apply(MIXCOLUMNS, [0xdb, 0x13, 0x53, 0x45])).toEqual([0x8e, 0x4d, 0xa1, 0xbc]);
  });
  it('InvMixColumns (eq. 5.13) times MixColumns is the identity — an algebraic route independent of the vectors', () => {
    const inv4 = M('invmix');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let acc = 0;
      for (let k = 0; k < 4; k++) acc ^= mul2(inv4[i][k], MIXCOLUMNS[k][j]);
      expect(acc).toBe(i === j ? 1 : 0);
    }
  });
});

describe('Linear algebra over GF(2^8)', () => {
  it('det by hand: [[02,03],[01,02]] = 02•02 ⊕ 03•01 = 04 ⊕ 03 = 07; a zero pivot needs a row swap: [[00,01],[01,00]] = 01', () => {
    expect(det([[2, 3], [1, 2]])).toBe(7);
    expect(det([[0, 1], [1, 0]])).toBe(1);
    expect(det([[0, 0x6d], [0x98, 0xfd]])).toBe(mul2(0x6d, 0x98));
    expect(det(M('identity'))).toBe(1);
  });
  it('rank and a kernel vector: [[01,01],[01,01]] has rank 1 and kernel (01,01)', () => {
    expect(rank([[1, 1], [1, 1]])).toBe(1);
    const k = kernelVector([[1, 1], [1, 1]], 2)!;
    expect(apply([[1, 1], [1, 1]], k)).toEqual([0, 0]);
    expect(weight(k)).toBeGreaterThan(0);
    expect(kernelVector(MIXCOLUMNS, 4)).toBeNull();
  });
});

describe('The MDS test — every square submatrix (FACTS 2)', () => {
  it('MixColumns: 69 square submatrices, 16 + 36 + 16 + 1, none singular (brief check A)', () => {
    const r = mdsTest(MIXCOLUMNS);
    expect(r.examined).toBe(69);
    expect(r.bySize.map((s) => s.examined)).toEqual([16, 36, 16, 1]);
    expect(r.singular).toBe(0);
    expect(r.mds).toBe(true);
  });
  it('singular-minor counts match the separate Python computation: identity 54, B=3 fixture 5, B=4 fixture 1, InvMixColumns 0', () => {
    expect(mdsTest(M('identity')).singular).toBe(54);
    expect(mdsTest(M('b3')).singular).toBe(5);
    const b4 = mdsTest(M('b4'));
    expect(b4.singular).toBe(1);
    expect(b4.firstFailure?.size).toBe(3);
    expect(mdsTest(M('invmix')).mds).toBe(true);
  });
});

describe('The branch number — exact, by the support/rank method (FACTS 1a)', () => {
  const expected: [keyof typeof PRESETS, number][] = [['identity', 2], ['b3', 3], ['b4', 4], ['mixcolumns', 5], ['invmix', 5]];
  it('identity 2, B=3 fixture 3, B=4 fixture 4, MixColumns 5 (brief check B); the witness measures the same number', () => {
    for (const [id, b] of expected) {
      const r = branchNumber(M(id));
      expect(r.branch, id).toBe(b);
      expect(r.witnessWeight, id).toBe(b);
      expect(r.pairsExamined).toBe(15 * 16);
      expect(r.maxInputWeight).toBe(4);
    }
  });
  it('B2: the B = 4 fixture has a weight-3 input x with wt(Mx) = 1, checked by a separate multiply', () => {
    const r = branchNumber(M('b4'));
    expect(weight(r.witness)).toBe(3);
    expect(r.support).toHaveLength(3);
    const y = applyIndependent(M('b4'), [...r.witness]);
    expect(y).toEqual(r.image);
    expect(weight(y)).toBe(1);
  });
  it('searching only weights 1 and 2 reports 5 for the B = 4 fixture — why the exact method is required', () => {
    const s = lowWeightSearch(M('b4'));
    expect(s.best).toBe(5);
    expect(s.inputs).toBe(4 + 6 * 255);
    expect(lowWeightSearch(M('b3')).best).toBe(3);
  });
  it('brute force over all 16,843,009 inputs (up to scale) agrees with the support/rank method on every fixture', () => {
    expect(BRUTE_INPUTS).toBe(16_843_009);
    for (const [id, b] of expected) {
      const r = bruteBranch(M(id));
      expect(r.best, id).toBe(b);
      expect(r.inputs).toBe(BRUTE_INPUTS);
      expect(r.byWeight).toEqual([0, 4, 1530, 260_100, 16_581_375]);
      expect(weight(r.witness) + weight(applyIndependent(M(id), r.witness))).toBe(b);
    }
  }, 60_000);
  it('check C: MDS by submatrices ⇔ B = 5, on every fixture and on 60 seeded random invertible matrices (fuzzing, not the gate)', () => {
    for (const [id] of expected) {
      const a = assess(M(id));
      expect(a.status).toBe('ok');
      if (a.status === 'ok') expect(a.agree, id).toBe(true);
    }
    const rng = seeded(7);
    let tried = 0;
    let mdsSeen = 0;
    while (tried < 60) {
      const R = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => Math.floor(rng() * 256)));
      if (det(R) === 0) continue;
      tried++;
      const a = assess(R);
      if (a.status !== 'ok') throw new Error('invertible matrix not assessed');
      expect(a.agree).toBe(true);
      if (a.mds.mds) mdsSeen++;
    }
    expect(mdsSeen).toBeGreaterThan(0);
  });
});

describe('Wide-trail bounds (FACTS 4), scoped to AES’s round structure', () => {
  it('MixColumns: at least 5 active S-boxes in two rounds and 25 in four (EUROCRYPT 2002, p. 108)', () => {
    const b = activeSboxBounds(branchNumber(MIXCOLUMNS).branch);
    expect(b.twoRound).toBe(5);
    expect(b.fourRound).toBe(25);
  });
  it('ShiftRows is diffusion-optimal, which Lemma 2 needs for the B² four-round bound', () => {
    expect(shiftRowsDiffusionOptimal()).toBe(true);
  });
  it('a two-round trail built from each witness activates exactly B S-boxes', () => {
    for (const id of ['identity', 'b3', 'b4', 'mixcolumns'] as const) {
      const r = branchNumber(M(id));
      expect(twoRoundTrail(r.witness, r.image).active, id).toBe(r.branch);
    }
  });
});

describe('The cost panel’s XOR count (stated metric)', () => {
  it('by hand: {01} is wires only (0); {02} is xtime, three XORs into bits 1, 3, 4 (3); {03} = {02} ⊕ {01} (11)', () => {
    expect(xorCount(1)).toBe(0);
    expect(xorCount(2)).toBe(3);
    expect(xorCount(3)).toBe(11);
    // xtime's matrix: bit i+1 ← bit i, and bit 7 also feeds bits 0, 1, 3, 4: 7 + 4 = 11 ones, 11 − 8 = 3.
    expect(mulMatrixBits(2).flat().filter(Boolean)).toHaveLength(11);
  });
  it('over all 255 nonzero bytes the XOR counts sum to 6,152 (mean about 24) with a maximum of 39 (separate Python count)', () => {
    const c = Array.from({ length: 255 }, (_, i) => xorCount(i + 1));
    expect(c.reduce((a, b) => a + b, 0)).toBe(6152);
    expect(Math.max(...c)).toBe(39);
  });
  it('MixColumns: 14 + 3 × 8 = 38 per row (Li and Wang, FSE 2016, Table 1) and 152 in all', () => {
    expect(rowCost(MIXCOLUMNS[0])).toEqual({ entries: [3, 11, 0, 0], entryXors: 14, combineXors: 24, total: 38 });
    expect(matrixCost(MIXCOLUMNS).total).toBe(152);
  });
});

describe('Fail-closed edge cases (EDGE CASES, invariant 3)', () => {
  it('the zero matrix is refused for diffusion metrics', () => {
    expect(assess(M('zero')).status).toBe('zero');
  });
  it('circ(01,01,00,00) is flagged non-invertible, with its 25 singular submatrices, and no linear bound or attack built on it', () => {
    const a = assess(M('singular'));
    expect(a.status).toBe('singular');
    if (a.status === 'singular') expect(a.mds.singular).toBe(25);
    expect('linear' in a).toBe(false);
  });
  it('entries outside 00–ff, or not hex, are refused by the parser and by assertByte', () => {
    const grid = [['02', '03', '01', '01'], ['1', 'ff', '0x0a', 'FF'], ['100', 'g1', '', '-1'], ['01', '01', '02', '03']];
    const p = parseGrid(grid);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.bad.map((b) => b.text)).toEqual(['100', 'g1', '', '-1']);
    const good = parseGrid([['02', '03', '01', '01'], ['1', 'ff', '0x0a', 'FF'], ['0', '0', '0', '1'], ['01', '01', '02', '03']]);
    expect(good.ok && good.M[1]).toEqual([1, 255, 10, 255]);
    expect(isByte(256)).toBe(false);
    expect(() => assertByte(-1)).toThrow('0x00 to 0xff');
    expect(() => mulMatrixBits(256)).toThrow();
  });
  it('the identity matrix has branch number 2: one byte in, the same one byte out', () => {
    const a = assess(M('identity'));
    expect(a.status === 'ok' && a.branch.branch).toBe(2);
  });
});

describe('The negative claim’s mechanism: an identity S-box makes the cipher linear', () => {
  it('with MixColumns and the identity S-box, 129 chosen plaintexts decrypt an intercepted ciphertext; the affine relation holds', () => {
    const r = linearAttack(MIXCOLUMNS, 'identity', 4, seeded(11));
    expect(r.queries).toBe(129);
    expect(r.success).toBe(true);
    expect(r.reencrypts).toBe(true);
    expect(r.affineSamples.every((s) => s.holds)).toBe(true);
  });
  it('with the AES S-box the same attack fails and the affine relation breaks', () => {
    const r = linearAttack(MIXCOLUMNS, 'aes', 4, seeded(11));
    expect(r.success).toBe(false);
    expect(r.affineSamples.some((s) => s.holds)).toBe(false);
  });
  it('solveGf2 inverts a known system: the identity map returns its right-hand side', () => {
    const cols = Array.from({ length: 128 }, (_, k) => { const u = new Uint8Array(16); u[k >> 3] = 1 << (k & 7); return u; });
    const y = Uint8Array.from({ length: 16 }, (_, i) => i * 17);
    expect(toHex(solveGf2(cols, y)!)).toBe(toHex(y));
    expect(solveGf2(cols.map(() => new Uint8Array(16)), y)).toBeNull();
  });
});

/*
 * Review of 2026-12-31. Expected values by hand (worked in the comments) and from a
 * separate Python brute force over all 16,843,009 projective inputs (docs/review-2026-12-31.md).
 */
describe('review M1: differential and linear branch numbers', () => {
  // Rows 1100 / 1010 / 1110 / 1001 (entries 00 or 01).
  const R = [[1, 1, 0, 0], [1, 0, 1, 0], [1, 1, 1, 0], [1, 0, 0, 1]];

  it('M1 the review’s binary matrix: differential B(M) = 2, linear B(Mᵀ) = 3; invertible; bounds 2/4 and 3/9', () => {
    // B(M) = 2: column 4 is (0,0,0,1), so x = e4 has 1 active byte in and 1 out. It cannot be 1 (M is invertible).
    // B(Mᵀ) = 3: the columns of Mᵀ are the rows of M, each of weight ≥ 2, so a weight-1 input gives ≥ 3, and row 1
    // (weight 2) gives exactly 3; a weight-2 input with weight-0 output is impossible (Mᵀ is invertible).
    // With entries in {0, 1} the minimum over GF(2⁸) is reached by a 0/1 vector (each bit-plane of x maps
    // separately), so the 15 binary inputs below settle both, and the Python brute force agrees.
    const binMin = (A: number[][]): number => {
      let best = 99;
      for (let v = 1; v < 16; v++) {
        const x = [0, 1, 2, 3].map((i) => (v >> i) & 1);
        const y = A.map((row) => row.reduce((acc, m, j) => acc ^ (m & x[j]), 0));
        best = Math.min(best, x.filter(Boolean).length + y.filter(Boolean).length);
      }
      return best;
    };
    const RT = [[1, 1, 1, 1], [1, 0, 1, 0], [0, 1, 1, 0], [0, 0, 0, 1]];
    expect(transpose(R)).toEqual(RT);
    expect([binMin(R), binMin(RT)]).toEqual([2, 3]);
    expect(det(R)).not.toBe(0);
    expect(branchNumber(R).branch).toBe(2);
    expect(linearBranchNumber(R).branch).toBe(3);
    expect(branchNumber(R).witness.map((v) => v !== 0)).toEqual([false, false, false, true]);
    const a = assess(M('asym'));
    expect(a.status === 'ok' && [a.branch.branch, a.linear.branch]).toEqual([2, 3]);
    expect([activeSboxBounds(2).twoRound, activeSboxBounds(2).fourRound, activeSboxBounds(3).twoRound, activeSboxBounds(3).fourRound]).toEqual([2, 4, 3, 9]);
  });

  it('M1 MDS matrices: MixColumns and InvMixColumns have linear branch number 5 too (a transposed minor is the same minor)', () => {
    for (const id of ['mixcolumns', 'invmix'] as const) {
      expect(linearBranchNumber(M(id)).branch, id).toBe(5);
      expect(mdsTest(transpose(M(id))).mds, id).toBe(true);
    }
  });

  it('M1 the linear branch number is mask propagation at the bit level: w = Aᵗu (Daemen–Govaerts–Vandewalle eq. 23), checked on 3×3 matrices whose B(M) and B(Mᵀ) differ', () => {
    // Independent of `transpose`: build the 24×24 bit matrix A of y = M·x (polynomial basis), and search every
    // output mask u ≠ 0 for min bytewt(u) + bytewt(Aᵗu). The matrices come from the Python search.
    const cases: [number[][], number, number][] = [
      [[[3, 1, 0], [1, 1, 0], [1, 1, 3]], 2, 3],
      [[[3, 1, 1], [0, 1, 0], [2, 3, 1]], 3, 2],
    ];
    for (const [A3, bd, bl] of cases) {
      expect(branchNumber(A3).branch).toBe(bd);
      expect(linearBranchNumber(A3).branch).toBe(bl);
      // Column (8j + s) of A, as a 24-bit integer: the bits of M[·][j] • 2^s in each output byte.
      const col = (c: number): number => {
        const j = c >> 3, sbit = c & 7;
        let v = 0;
        for (let i = 0; i < 3; i++) v |= mul2(A3[i][j], 1 << sbit) << (8 * i);
        return v;
      };
      // Row r of Aᵗ is column r of A; (Aᵗu) bit c = parity(u & col(c)).
      const cols = Array.from({ length: 24 }, (_, c) => col(c));
      const parity = (x: number): number => { let p = 0; while (x) { p ^= 1; x &= x - 1; } return p; };
      const bw = (v: number): number => ((v & 0xff) ? 1 : 0) + ((v & 0xff00) ? 1 : 0) + ((v & 0xff0000) ? 1 : 0);
      let best = 99;
      for (let u = 1; u < 1 << 24; u++) {
        const wu = bw(u);
        if (wu >= best) continue; // cannot improve
        let w = 0;
        for (let c = 0; c < 24; c++) if (parity(u & cols[c])) w |= 1 << c;
        best = Math.min(best, wu + bw(w));
      }
      expect(best).toBe(bl);
    }
  });
});

describe('review M1: the brief’s fixtures', () => {
  it('M1 the B = 3 fixture has linear branch number 4; the B = 4 fixture has 4 and 4 (separate Python brute force over 16,843,009 inputs of M and of Mᵀ)', () => {
    expect([branchNumber(M('b3')).branch, linearBranchNumber(M('b3')).branch]).toEqual([3, 4]);
    expect([branchNumber(M('b4')).branch, linearBranchNumber(M('b4')).branch]).toEqual([4, 4]);
    expect([branchNumber(M('identity')).branch, linearBranchNumber(M('identity')).branch]).toEqual([2, 2]);
  });
});

describe('review M2: the affine map does not depend on the keys', () => {
  it('M2 with the identity S-box, E_K(p) ⊕ E_K(0) is the same for two unrelated key sets, and equals the zero-key cipher', () => {
    const rng = seeded(41);
    const keys = (): Uint8Array[] => Array.from({ length: 5 }, () => Uint8Array.from({ length: 16 }, () => Math.floor(rng() * 256)));
    const K1 = keys(), K2 = keys(), Z = Array.from({ length: 5 }, () => new Uint8Array(16));
    const lin = (K: Uint8Array[], p: Uint8Array): string => {
      const a = toyEncrypt(p, K, MIXCOLUMNS, 'identity'), b = toyEncrypt(new Uint8Array(16), K, MIXCOLUMNS, 'identity');
      return toHex(a.map((v, i) => v ^ b[i]));
    };
    for (let t = 0; t < 20; t++) {
      const p = Uint8Array.from({ length: 16 }, () => Math.floor(rng() * 256));
      expect(lin(K1, p)).toBe(lin(K2, p));
      expect(lin(K1, p)).toBe(toHex(toyEncrypt(p, Z, MIXCOLUMNS, 'identity')));
    }
    // The constant does depend on the keys.
    expect(toHex(toyEncrypt(new Uint8Array(16), K1, MIXCOLUMNS, 'identity'))).not.toBe(toHex(toyEncrypt(new Uint8Array(16), K2, MIXCOLUMNS, 'identity')));
  });
  it('M2 the attack reports it: the 128 oracle columns equal the public zero-key columns with the identity S-box, and not with the AES S-box', () => {
    expect(linearAttack(MIXCOLUMNS, 'identity', 4, seeded(12)).publicLinearMatches).toBe(true);
    expect(linearAttack(MIXCOLUMNS, 'aes', 4, seeded(12)).publicLinearMatches).toBe(false);
  });
});

describe('review M3: the branch number is defined for maps that are not invertible', () => {
  it('M3 the zero map has branch number 1; circ(01,01,00,00) has 3 — computed although neither is offered as a cipher layer', () => {
    // Zero: x = e1 has 1 active byte and M·x = 0 has none → 1, the least possible for x ≠ 0.
    const z = assess(M('zero'));
    expect(z.status).toBe('zero');
    expect(z.branch.branch).toBe(1);
    expect(weight(z.branch.witness) + weight(apply(M('zero'), [...z.branch.witness]))).toBe(1);
    // circ(01,01,00,00): every column has weight 2, so one active byte in gives 1 + 2 = 3; 2 would need a
    // weight-1 column or a weight-1 kernel vector, and there is neither. (Its kernel is (c, c, c, c): 4 + 0.)
    const s = assess(M('singular'));
    expect(s.status).toBe('singular');
    expect(s.branch.branch).toBe(3);
    expect(apply(M('singular'), [7, 7, 7, 7])).toEqual([0, 0, 0, 0]);
  });
});
