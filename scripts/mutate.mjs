#!/usr/bin/env node
/*
 * Mutation runner (§4.1c). Every mutation is a CONCRETE PATCH — file, an anchor
 * that must occur exactly once, its replacement — never a sentence. A KILL is
 * defined by four rules, all enforced here:
 *   1. the owning test PASSED unmutated, in this same run;
 *   2. the patch actually CHANGED the file (anchor found exactly once);
 *   3. the run served the MUTATED code — the built bundle's hash moved;
 *   4. a patch that does not compile is DOES NOT BUILD, never a kill.
 * A red run whose output is a build error, a server that never started or a
 * refused connection is classified, not counted. Playwright runs with CI=1 so
 * `reuseExistingServer` is off and no stale server can answer.
 *
 * The records in mutations/observed.json are written by this script from what
 * it ran. Nothing in that file is typed by hand.
 *
 * Usage: node scripts/mutate.mjs            all mutations
 *        node scripts/mutate.mjs M03 M07    selected ids
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

// Both runners treat the name as a REGULAR EXPRESSION. An unescaped "[00]" in a
// test name once matched nothing, ran zero tests and passed — the §4.1e hazard —
// so names are escaped here AND every owner run must report a nonzero count.
const re = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const UNIT = (name) => `npx vitest run -t ${JSON.stringify(re(name))}`;
// --retries=0: a retry that passes on a lucky draw would read as a survivor.
const CLAIM = (name) => `npx playwright test --project=claims --retries=0 -g ${JSON.stringify(re(name))}`;
const A11Y = `npx playwright test --project=a11y --retries=0 -g "dark theme$"`;

export const MUTATIONS = [
  {
    id: 'M01', what: 'GF(2^8) multiplication reduces by 0x11d instead of 0x11b (brief D1)',
    file: 'src/gf/gf256.ts',
    anchor: 'export const POLY = 0x11b;',
    replace: 'export const POLY = 0x11d;',
    owner: UNIT('passes every FIPS 197-upd1 worked example'),
  },
  {
    id: 'M02', what: 'the determinant skips row pivoting: a zero pivot reads as singular (brief D2)',
    file: 'src/linalg/det.ts',
    anchor: '    const p = A.findIndex((row, i) => i >= c && row[c] !== 0);',
    replace: '    const p = A[c][c] !== 0 ? c : -1;',
    owner: UNIT('det by hand'),
  },
  {
    id: 'M03', what: 'the MDS test looks at 2×2 submatrices only (brief D3)',
    file: 'src/mds/submatrices.ts',
    anchor: 'export const minorSizes = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);',
    replace: 'export const minorSizes = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1).filter((k) => k === 2);',
    owner: UNIT('singular-minor counts match'),
  },
  {
    id: 'M04', what: 'weights count bits instead of bytes (brief D4)',
    file: 'src/mds/branch.ts',
    anchor: 'export const weight = (v: readonly number[]): number => v.filter((b) => b !== 0).length;',
    replace: 'export const weight = (v: readonly number[]): number => v.reduce((n, b) => n + b.toString(2).split(\'1\').length - 1, 0);',
    owner: UNIT('identity 2, B=3 fixture 3'),
  },
  {
    id: 'M05', what: 'the active S-box bounds use branch number 4 (brief D5)',
    file: 'src/mds/widetrail.ts',
    anchor: '  const b = branch;',
    replace: '  const b = Math.min(branch, 4);',
    owner: UNIT('MixColumns: at least 5 active S-boxes'),
  },
  {
    id: 'M06', what: 'the branch-number search stops at input weight 2 (brief D6)',
    file: 'src/mds/branch.ts',
    anchor: 'const supportSizes = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);',
    replace: 'const supportSizes = (n: number): number[] => Array.from({ length: Math.min(n, 2) }, (_, i) => i + 1);',
    owner: UNIT('identity 2, B=3 fixture 3'),
  },
  {
    id: 'M07', what: 'a singular matrix is not flagged before the diffusion metrics (invariant 3)',
    file: 'src/mds/catalog.ts',
    anchor: "  if (d === 0) return { status: 'singular', det: 0, mds: mdsTest(M), branch: branchNumber(M) };",
    replace: "  if (d === 0 && M.length > 4) return { status: 'singular', det: 0, mds: mdsTest(M), branch: branchNumber(M) };",
    owner: UNIT('circ(01,01,00,00) is flagged non-invertible'),
  },
  {
    id: 'M08', what: 'the grid parser accepts three hex digits: an entry above ff gets through',
    file: 'src/mds/catalog.ts',
    anchor: "      if (!/^[0-9a-f]{1,2}$/.test(s)) {",
    replace: "      if (!/^[0-9a-f]{1,3}$/.test(s)) {",
    owner: UNIT('entries outside 00–ff, or not hex'),
  },
  {
    id: 'M09', what: 'the MDS test passes every 3×3 submatrix (shown on the page)',
    file: 'src/mds/submatrices.ts',
    anchor: '        out.push({ size, rows, cols, det: d, ok: d !== 0 });',
    replace: '        out.push({ size, rows, cols, det: d, ok: d !== 0 || size === 3 });',
    owner: CLAIM('every submatrix: all 69 determinants recomputed'),
  },
  {
    id: 'M10', what: 'exhibit 04 builds its cancelling input from the transposed submatrix (shown on the page)',
    file: 'src/ui/buildPanel.ts',
    anchor: '      const k = kernelVector(sub(M, f.rows, f.cols), f.cols.length)!;',
    replace: '      const k = kernelVector(sub(M, f.cols, f.rows), f.cols.length)!;',
    owner: CLAIM('build your own: the failing submatrix'),
  },
  {
    id: 'M11', what: 'the brute force counts one active byte too many (shown on the page)',
    file: 'src/mds/brute.ts',
    anchor: '      const total = w + activeBytes(img);',
    replace: '      const total = w + activeBytes(img) + 1;',
    owner: CLAIM('branch number: the witness recomputed'),
  },
  {
    id: 'M12', what: 'a changed matrix does not retire the computed branch number (§4.1b retirement)',
    file: 'src/ui/branchPanel.ts',
    anchor: '    if (!computedFor) return;\n    computedFor = null;',
    replace: '    if (!computedFor || why.length > 0) return;\n    computedFor = null;',
    owner: CLAIM('branch number: the witness recomputed'),
  },
  {
    id: 'M13', what: 'Gaussian elimination over GF(2) skips back-substitution: the attack decrypts wrongly (shown on the page)',
    file: 'src/cipher/linear.ts',
    anchor: '    for (let i = 0; i < 128; i++) if (i !== c && (rows[i] & m) !== 0n) rows[i] ^= rows[c];',
    replace: '    for (let i = 0; i < 128; i++) if (i > c && (rows[i] & m) !== 0n) rows[i] ^= rows[c];',
    owner: CLAIM('the negative claim: MixColumns with an identity S-box'),
  },
  {
    id: 'M14', what: 'a row adds its terms with 8 XORs too many (the cost table shown on the page)',
    file: 'src/mds/cost.ts',
    anchor: '  const combineXors = 8 * Math.max(0, nonzero - 1);',
    replace: '  const combineXors = 8 * Math.max(0, nonzero);',
    owner: CLAIM('cost: every entry'),
  },
  {
    id: 'M15', what: 'negative-claim statement removed from the fixture (§4.1d bite, assertion 3)',
    file: 'src/ui/trailPanel.ts',
    anchor: "        ? h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-head' }, 'What an MDS layer does NOT guarantee'), h('p', {}, NEGATIVE_CLAIM),",
    replace: "        ? h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-head' }, 'What an MDS layer does NOT guarantee'),",
    owner: CLAIM('the negative claim: MixColumns with an identity S-box'),
  },
  {
    id: 'M16', what: 'a check inside the fixture not enforced: the submatrix test (§4.1d bite, assertion 2)',
    file: 'src/ui/trailPanel.ts',
    anchor: "      { key: 'mds', ok: a.mds.mds, enforced: true,",
    replace: "      { key: 'mds', ok: a.mds.mds, enforced: false,",
    owner: CLAIM('the negative claim: MixColumns with an identity S-box'),
  },
  // Review of 2026-12-31 — M1: differential and linear branch numbers.
  {
    id: 'M18', what: 'review M1: the linear branch number computed on M instead of Mᵀ',
    file: 'src/mds/branch.ts',
    anchor: '  return branchNumber(transpose(M));',
    replace: '  return branchNumber(transpose(transpose(M)));',
    owner: UNIT('M1 the review’s binary matrix'),
  },
  {
    id: 'M19', what: 'review M1: the linear bounds row shows the differential numbers (shown on the page)',
    file: 'src/ui/trailPanel.ts',
    anchor: "            row('chosen-linear', labelOf(choice()), 'linear', l),",
    replace: "            row('chosen-linear', labelOf(choice()), 'linear', l.branch > 0 ? b : l),",
    owner: CLAIM('wide-trail bounds: B and B² from the page’s own branch number'),
  },
  {
    id: 'M20', what: 'review M1: the linear branch shown in exhibit 02 is the differential one (shown on the page)',
    file: 'src/ui/branchPanel.ts',
    anchor: "h('dd', { 'data-field': 'linear-branch' }, `${a.linear.branch} (witness mask",
    replace: "h('dd', { 'data-field': 'linear-branch' }, `${a.branch.branch} (witness mask",
    owner: CLAIM('branch number: the witness recomputed'),
  },
  // M2: the key-independence check.
  {
    id: 'M21', what: 'review M2: the public columns keep the key constant (compared without removing E(0))',
    file: 'src/cipher/linear.ts',
    anchor: '  const zeroKeys = roundKeys.map(() => new Uint8Array(16));',
    replace: '  const zeroKeys = roundKeys.map((k) => k.slice());',
    owner: UNIT('M2 the attack reports it'),
  },
  // M3: the branch number of a non-invertible map.
  {
    id: 'M22', what: 'review M3: the zero map’s branch number computed for the identity instead (shown on the page)',
    file: 'src/mds/catalog.ts',
    anchor: "  if (M.every((r) => r.every((v) => v === 0))) return { status: 'zero', det: 0, branch: branchNumber(M) };",
    replace: "  if (M.every((r) => r.every((v) => v === 0))) return { status: 'zero', det: 0, branch: branchNumber(M.map((r, i) => r.map((_, j) => Number(i === j)))) };",
    owner: CLAIM('branch number: the witness recomputed'),
  },
  // M4: the negative claim's wording.
  {
    id: 'M23', what: 'review M4: the negative claim back to the universal “still falls”',
    file: 'src/ui/trailPanel.ts',
    anchor: 'may remain insecure — the identity-S-box fixture here is a concrete counterexample.',
    replace: 'still falls.',
    owner: CLAIM('the negative claim: MixColumns with an identity S-box'),
  },
  {
    id: 'M17', what: 'gate bite: muted text token darkened below 4.5:1',
    file: 'src/style.css',
    anchor: '--text-dim: #b3bdc8;',
    replace: '--text-dim: #4a525c;',
    owner: A11Y,
  },
];

// Vitest colours its summary even through a pipe, and the colour codes sit between
// "Tests" and the count. Strip them here, before anything parses the output.
const sh = (cmd) => {
  try {
    return { ok: true, out: stripVTControlCharacters(execSync(cmd, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CI: '1' }, maxBuffer: 64 << 20 })) };
  } catch (e) {
    return { ok: false, out: stripVTControlCharacters(`${e.stdout ?? ''}${e.stderr ?? ''}`) };
  }
};
const bundleHash = () => {
  const dir = join('dist', 'assets');
  const h = createHash('md5');
  for (const f of readdirSync(dir).sort()) h.update(f).update(readFileSync(join(dir, f)));
  return h.digest('hex');
};
/** Tests actually executed, from the runner's own summary line; 0 means the run proved nothing. */
const testsRan = (out) => {
  const v = /Tests\s+(?:\d+ failed \| )?(\d+) passed/.exec(out) ?? /Tests\s+(\d+) failed/.exec(out);
  const p = /(\d+) passed \(/.exec(out) ?? /(\d+) failed/.exec(out);
  return Number((v ?? p)?.[1] ?? 0);
};
const INFRA = /webServer|ECONNREFUSED|was not able to start|Error: Cannot find module|error TS\d+/;

const wanted = process.argv.slice(2);
const list = wanted.length ? MUTATIONS.filter((m) => wanted.includes(m.id)) : MUTATIONS;

const build0 = sh('npm run build');
if (!build0.ok) throw new Error('baseline build fails; refusing to mutate');
const baseHash = bundleHash();
const ownerBaseline = new Map();
for (const owner of new Set(list.map((m) => m.owner))) {
  const r = sh(owner);
  const n = testsRan(r.out);
  ownerBaseline.set(owner, r.ok && n > 0);
  console.log(`baseline ${r.ok ? 'PASS' : 'FAIL'} (${n} test${n === 1 ? '' : 's'})  ${owner}`);
}

const records = [];
for (const m of list) {
  const src = readFileSync(m.file, 'utf8');
  const count = src.split(m.anchor).length - 1;
  const rec = { id: m.id, what: m.what, file: m.file, owner: m.owner, ownerPassedUnmutated: ownerBaseline.get(m.owner) };
  if (count !== 1) {
    records.push({ ...rec, result: `ANCHOR FOUND ${count} TIMES` });
    console.log(`${m.id} ANCHOR FOUND ${count} TIMES`);
    continue;
  }
  let mutated = src.replace(m.anchor, m.replace);
  if (m.prelude) mutated = mutated.replace(m.prelude.anchor, m.prelude.replace);
  writeFileSync(m.file, mutated);
  try {
    const b = sh('npm run build');
    if (!b.ok) {
      records.push({ ...rec, result: 'DOES NOT BUILD' });
      console.log(`${m.id} DOES NOT BUILD`);
      continue;
    }
    const h = bundleHash();
    const t = sh(m.owner);
    const infra = !t.ok && INFRA.test(t.out);
    const killed = rec.ownerPassedUnmutated && h !== baseHash && !t.ok && !infra;
    const result = killed ? 'KILLED' : infra ? 'INCONCLUSIVE (infrastructure failure)' : h === baseHash ? 'INCONCLUSIVE (bundle unchanged)' : 'SURVIVED';
    const failLine = t.out.split('\n').find((l) => /✘|FAIL|AssertionError|Expected|expect\(/.test(l)) ?? '';
    records.push({ ...rec, bundleHashChanged: h !== baseHash, ownerFailedMutated: !t.ok, result, evidence: failLine.trim().slice(0, 240) });
    console.log(`${m.id} ${result}  ${m.what}`);
  } finally {
    writeFileSync(m.file, src);
  }
}
const restored = sh('npm run build');
const restoredHash = restored.ok ? bundleHash() : 'BUILD FAILED';
const summary = {
  ranAt: new Date().toISOString(),
  baselineBundle: baseHash,
  restoredBundleMatches: restoredHash === baseHash,
  killed: records.filter((r) => r.result === 'KILLED').length,
  total: records.length,
  records,
};
mkdirSync('mutations', { recursive: true });
if (!wanted.length) writeFileSync('mutations/observed.json', JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${summary.killed}/${summary.total} killed; restored bundle matches baseline: ${summary.restoredBundleMatches}`);
if (summary.killed !== summary.total || !summary.restoredBundleMatches) process.exit(1);
