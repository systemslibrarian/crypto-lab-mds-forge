/**
 * GF(2^8) as FIPS 197-upd1 §4.2 defines it: a byte is a polynomial over GF(2)
 * of degree < 8 (bit i is the coefficient of x^i), addition is XOR (§4.1) and
 * multiplication is polynomial multiplication reduced modulo
 * m(x) = x^8 + x^4 + x^3 + x + 1, the byte pair {01}{1b}, written 0x11b here.
 *
 * Every byte in this lab is a JavaScript number from 0 to 255; nothing else is
 * accepted at a module boundary (see isByte / assertByte).
 */

// [extension] point: a field selector. GF(2^4) mod x^4 + x + 1 (used by several
// lightweight ciphers) would change DEGREE and POLY here and the byte range
// checks with them. Not built: the page names it as "not built here".
export const DEGREE = 8;
export const POLY = 0x11b;
export const ORDER = 1 << DEGREE;
const TOP = 1 << (DEGREE - 1);
const MASK = ORDER - 1;

export const isByte = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MASK;
export function assertByte(v: unknown, what = 'value'): number {
  if (!isByte(v)) throw new RangeError(`${what} must be a whole number from 0x00 to 0xff.`);
  return v;
}

/** b • {02}: shift left; if a 1 fell off the top, reduce by m(x) (FIPS 197-upd1 eq. 4.5). */
export const xtime = (b: number): number => ((b << 1) ^ (b & TOP ? POLY : 0)) & MASK;

/** a • b by shift-and-add: add a·x^i for every bit i set in b. */
export function mul(a: number, b: number): number {
  let r = 0;
  let p = a;
  for (let i = 0; i < DEGREE; i++) {
    if (b & (1 << i)) r ^= p;
    p = xtime(p);
  }
  return r;
}

export function pow(a: number, e: number): number {
  let r = 1;
  let base = a;
  for (let k = e; k > 0; k >>= 1) {
    if (k & 1) r = mul(r, base);
    base = mul(base, base);
  }
  return r;
}

/** b^-1 = b^254 (FIPS 197-upd1 eq. 4.11). Zero has no inverse. */
export function inv(a: number): number {
  if (a === 0) throw new RangeError('{00} has no multiplicative inverse.');
  return pow(a, ORDER - 2);
}

export const hex2 = (v: number): string => v.toString(16).padStart(2, '0');

/**
 * The FIPS 197-upd1 worked examples (§4.1, §4.2 eq. 4.7, §5.1.1). The lab runs
 * these before it computes anything else; one failure refuses every exhibit
 * (invariant 1). Expected values are the standard's, copied from its text.
 */
export interface FieldCheck { readonly name: string; readonly where: string; readonly expected: number; readonly got: number; readonly ok: boolean }
export function fieldSelfTest(sbox: (b: number) => number): FieldCheck[] {
  const rows: [string, string, number, number][] = [
    ['{57} ⊕ {83}', '§4.1', 0xd4, 0x57 ^ 0x83],
    ['{57} • {02} = xtime({57})', '§4.2', 0xae, mul(0x57, 0x02)],
    ['{57} • {04}', '§4.2', 0x47, mul(0x57, 0x04)],
    ['{57} • {08}', '§4.2', 0x8e, mul(0x57, 0x08)],
    ['{57} • {10}', '§4.2', 0x07, mul(0x57, 0x10)],
    ['{57} • {20}', '§4.2', 0x0e, mul(0x57, 0x20)],
    ['{57} • {40}', '§4.2', 0x1c, mul(0x57, 0x40)],
    ['{57} • {80}', '§4.2', 0x38, mul(0x57, 0x80)],
    ['{57} • {13}', '§4.2, eq. 4.7', 0xfe, mul(0x57, 0x13)],
    ['SBox({53})', '§5.1.1', 0xed, sbox(0x53)],
  ];
  return rows.map(([name, where, expected, got]) => ({ name, where, expected, got, ok: expected === got }));
}

/**
 * The 8×8 matrix over GF(2) of x ↦ c • x: column j holds the bits of c • x^j,
 * row i is output bit i. bits[i][j] ∈ {0, 1}.
 */
export function mulMatrixBits(c: number): number[][] {
  assertByte(c, 'entry');
  const cols = Array.from({ length: DEGREE }, (_, j) => mul(c, 1 << j));
  return Array.from({ length: DEGREE }, (_, i) => cols.map((col) => (col >> i) & 1));
}

/**
 * The XOR count of multiplying by c, in the metric Li and Wang (FSE 2016,
 * Table 1) and Sim et al. use: the number of ones in c's 8×8 binary matrix
 * minus 8. {01} costs 0, {02} costs 3, {03} costs 11. Multiplying by {00} is no
 * wire at all and costs 0 here. Beierle, Kranz and Leander (CRYPTO 2016) count
 * actual XOR operations instead, which can be lower; this lab does not.
 */
export function xorCount(c: number): number {
  if (assertByte(c, 'entry') === 0) return 0;
  return mulMatrixBits(c).flat().reduce((a, b) => a + b, 0) - DEGREE;
}
