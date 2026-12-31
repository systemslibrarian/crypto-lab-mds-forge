import { expect, test, type Page } from '@playwright/test';
import { boot } from './gate';

/**
 * The claims suite (§4.1b): what the page SAYS, re-derived here by separate
 * code. Every exhibit publishes its evidence as JSON; this file carries its
 * own GF(2^8) multiply (a log/antilog table built from the generator {03}),
 * its own determinant (cofactor expansion, where the page eliminates), its own
 * low-weight search and its own toy cipher, and checks the page against them.
 */
const EXP: number[] = [];
const LOG: number[] = new Array(256).fill(0);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    // x · {03} = x · {02} ⊕ x, with {02} reducing by 0x1b.
    const x2 = ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 0xff;
    x = x2 ^ x;
  }
}
const gm = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : EXP[(LOG[a] + LOG[b]) % 255]);
const mv = (M: number[][], x: number[]): number[] => M.map((row) => row.reduce((acc, m, j) => acc ^ gm(m, x[j]), 0));
const wt = (v: number[]): number => v.filter((b) => b !== 0).length;
const cof = (m: number[][]): number => (m.length === 1 ? m[0][0] : m[0].reduce((acc, v, j) => acc ^ gm(v, cof(m.slice(1).map((r) => r.filter((_, k) => k !== j)))), 0));
const hexBytes = (s: string): number[] => s.match(/../g)!.map((b) => parseInt(b, 16));

async function raw<T>(page: Page, id: string): Promise<T> {
  return JSON.parse((await page.locator(`#${id} pre`).textContent()) ?? 'null') as T;
}
async function openTab(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

test.describe('displayed claims', () => {
  test('diffusion: both layers recomputed outside the page; FIPS 197 Appendix B round 1 as printed', async ({ page }) => {
    await boot(page, 'dark');
    await expect(page.locator('#df-field [data-ok="true"]')).toHaveCount(10);
    type Data = { x: number[]; x2: number[]; position: number; identity: { y: number[]; y2: number[] }; mixcolumns: { y: number[]; y2: number[] } };
    const MC = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]];
    const check = async (): Promise<void> => {
      const d = await raw<Data>(page, 'df-raw');
      expect(d.mixcolumns.y).toEqual(mv(MC, d.x));
      expect(d.mixcolumns.y2).toEqual(mv(MC, d.x2));
      expect(d.identity.y).toEqual(d.x);
      const changed = d.mixcolumns.y.filter((b, i) => b !== d.mixcolumns.y2[i]).length;
      await expect(page.locator('#df-out [data-matrix="mixcolumns"]')).toHaveAttribute('data-changed', String(changed));
      await expect(page.locator('#df-out [data-matrix="identity"]')).toHaveAttribute('data-changed', '1');
      expect(changed).toBe(4);
    };
    await check();
    await page.locator('#df-x-0').fill('db');
    await page.locator('#df-x-1').fill('13');
    await page.locator('#df-x-2').fill('53');
    await page.locator('#df-x-3').fill('45');
    await page.locator('#df-pos').selectOption('3');
    await page.locator('#df-new').fill('00');
    await expect.poll(async () => (await raw<Data>(page, 'df-raw')).position).toBe(3);
    await check();
    // The widely quoted MixColumns example column, and FIPS 197-upd1 Appendix B's round 1 (typed from the standard).
    expect(mv(MC, [0xdb, 0x13, 0x53, 0x45])).toEqual([0x8e, 0x4d, 0xa1, 0xbc]);
    expect((await raw<Data>(page, 'df-raw')).mixcolumns.y).toEqual([0x8e, 0x4d, 0xa1, 0xbc]);
    const printed = ['046681e5', 'e0cb199a', '48f8d37a', '2806264c'];
    for (let c = 0; c < 4; c++) {
      const row = page.locator(`#df-kat tr[data-col="${c}"]`);
      await expect(row.locator('td').nth(1)).toHaveText(printed[c]);
      await expect(row).toHaveAttribute('data-match', 'true');
    }
    await expect(page.locator('#df-fips')).toHaveAttribute('data-verdict', 'fips-match');
  });

  test('branch number: the witness recomputed, the minimum confirmed by a separate search, brute force agreeing', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Branch number, exactly/);
    await page.locator('#br-run').click();
    type Data = { matrix: number[][]; branch: number; support: number[]; zeros: number[]; witness: number[]; image: number[]; lowWeight: { best: number }; mdsBySubmatrices: boolean };
    const d = await raw<Data>(page, 'br-raw');
    // The brief's B = 4 fixture, typed from the brief.
    expect(d.matrix).toEqual([[0xb4, 0xd3, 0x66, 0xd9], [0x23, 0x88, 0x25, 0x80], [0x5a, 0x31, 0x4d, 0x1e], [0x68, 0xdb, 0x16, 0x1b]]);
    expect(d.branch).toBe(4);
    expect(mv(d.matrix, d.witness)).toEqual(d.image);
    expect(wt(d.witness) + wt(d.image)).toBe(4);
    expect(wt(d.witness)).toBe(3);
    for (const z of d.zeros) expect(d.image[z]).toBe(0);
    // A separate search: every input of weight ≤ 3 up to scale (first active byte {01}).
    let best = 9;
    for (let mask = 1; mask < 16; mask++) {
      const S = [0, 1, 2, 3].filter((i) => mask & (1 << i));
      if (S.length > 3) continue;
      const total = 255 ** (S.length - 1);
      for (let t = 0; t < total; t++) {
        const x = [0, 0, 0, 0];
        x[S[0]] = 1;
        let r = t;
        for (let i = 1; i < S.length; i++) {
          x[S[i]] = (r % 255) + 1;
          r = Math.floor(r / 255);
        }
        const s = S.length + wt(mv(d.matrix, x));
        if (s < best) best = s;
        if (S.length <= 2 && s < 5) throw new Error('a weight-1 or -2 input reached below 5');
      }
    }
    expect(best).toBe(4);
    expect(d.lowWeight.best).toBe(5);
    expect(d.mdsBySubmatrices).toBe(false);
    await expect(page.locator('#br-out .verdict[data-verdict="short-search-overstates"]')).toBeVisible();
    await page.locator('#br-brute-run').click();
    await expect(page.locator('#br-brute-out .verdict[data-verdict="agree"]')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#br-brute-summary')).toHaveAttribute('data-best', '4');
    await expect(page.locator('#br-brute-summary')).toHaveAttribute('data-inputs', '16843009');
    // Retirement: another matrix retires the result and says so; re-selecting the same one does not.
    await page.locator('#br-matrix').selectOption('mixcolumns');
    await expect(page.locator('#br-out .evidence-retired')).toContainText('retired');
    await expect(page.locator('#br-raw')).toHaveCount(0);
    await page.locator('#br-run').click();
    await expect(page.locator('#br-out .verdict[data-verdict="b5"]')).toBeVisible();
    await page.locator('#br-matrix').selectOption('mixcolumns');
    await expect(page.locator('#br-out .verdict[data-verdict="b5"]')).toBeVisible();
    await expect(page.locator('#br-out .evidence-retired')).toHaveCount(0);
    const mc = await raw<Data>(page, 'br-raw');
    expect(mc.branch).toBe(5);
    expect(wt(mc.witness) + wt(mv(mc.matrix, mc.witness))).toBe(5);
  });

  test('every submatrix: all 69 determinants recomputed by cofactor expansion; the counts the brief states', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Every square submatrix/);
    type Data = { matrix: number[][]; examined: number; singular: number; minors: { rows: number[]; cols: number[]; det: number }[] };
    const expected: Record<string, number> = { mixcolumns: 0, b3: 5, b4: 1, identity: 54, singular: 25 };
    for (const [id, singular] of Object.entries(expected)) {
      await page.locator('#mn-matrix').selectOption(id);
      await expect.poll(async () => (await raw<Data>(page, 'mn-raw')).singular).toBe(singular);
      const d = await raw<Data>(page, 'mn-raw');
      expect(d.examined).toBe(69);
      for (const m of d.minors) expect(m.det, `${id} ${m.rows} ${m.cols}`).toBe(cof(m.rows.map((r) => m.cols.map((c) => d.matrix[r][c]))));
      await expect(page.locator('#mn-table tbody tr[data-ok="false"]')).toHaveCount(singular);
      await expect(page.locator('#mn-out .verdict')).toHaveAttribute('data-verdict', id === 'singular' ? 'singular' : singular === 0 ? 'mds' : 'not-mds');
    }
    await page.locator('#mn-matrix').selectOption('b4');
    await expect(page.locator('#mn-agree')).toHaveAttribute('data-agree', 'true');
    await expect(page.locator('#mn-agree')).toHaveAttribute('data-branch', '4');
    await page.locator('#mn-matrix').selectOption('singular');
    await expect(page.locator('#mn-out .verdict')).toContainText('No diffusion claim');
    await expect(page.locator('#mn-agree')).toHaveCount(0);
  });

  test('build your own: the failing submatrix’s input cancels where the page says; bad entries and singular matrices refused', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Build your own/);
    await page.locator('#bd-load-b3').click();
    type Data = { matrix: number[][]; singular: number; firstFailure: { rows: number[]; cols: number[] } | null; x: number[] | null; mx: number[] | null; branch: number };
    await expect.poll(async () => (await raw<Data>(page, 'bd-raw')).singular).toBe(5);
    const d = await raw<Data>(page, 'bd-raw');
    expect(d.firstFailure).not.toBeNull();
    const f = d.firstFailure!;
    expect(cof(f.rows.map((r) => f.cols.map((c) => d.matrix[r][c])))).toBe(0);
    expect(mv(d.matrix, d.x!)).toEqual(d.mx);
    for (const r of f.rows) expect(d.mx![r]).toBe(0);
    d.x!.forEach((v, c) => {
      if (!f.cols.includes(c)) expect(v).toBe(0);
    });
    expect(d.branch).toBe(3);
    await expect(page.locator('#bd-view td.cell-mark')).toHaveCount(f.rows.length * f.cols.length);
    // A hand edit: a cell typed by the reader feeds the same test.
    await page.locator('#bd-0-0').fill('02');
    await page.locator('#bd-1-0').fill('01');
    await expect.poll(async () => (await raw<Data>(page, 'bd-raw')).matrix[1][0]).toBe(1);
    const e = await raw<Data>(page, 'bd-raw');
    const minors = [1, 2, 3, 4].flatMap((k) => {
      const sets = (n: number, kk: number, s = 0): number[][] => (kk === 0 ? [[]] : Array.from({ length: n - s }, (_, i) => s + i).flatMap((i) => sets(n, kk - 1, i + 1).map((t) => [i, ...t])));
      return sets(4, k).flatMap((R) => sets(4, k).map((C) => cof(R.map((r) => C.map((c) => e.matrix[r][c])))));
    });
    expect(e.singular).toBe(minors.filter((v) => v === 0).length);
    await page.locator('#bd-1-1').fill('100');
    await expect(page.locator('#bd-out .verdict[data-verdict="refused-entry"]')).toContainText('row 1, column 1');
    await expect(page.locator('#bd-1-1')).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#bd-load-zero').click();
    await expect(page.locator('#bd-out .verdict[data-verdict="refused-zero"]')).toBeVisible();
    await page.locator('#bd-load-singular').click();
    await expect(page.locator('#bd-out .verdict[data-verdict="refused-singular"]')).toContainText('No diffusion claim');
  });

  test('wide-trail bounds: B and B² from the page’s own branch number, and a trail with exactly B active S-boxes', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Active S-boxes/);
    for (const [id, b] of [['mixcolumns', 5], ['b4', 4], ['b3', 3], ['identity', 2]] as const) {
      await page.locator('#tr-matrix').selectOption(id);
      const row = page.locator('#tr-table tr[data-row="chosen"]');
      await expect(row).toHaveAttribute('data-branch', String(b));
      await expect(row).toHaveAttribute('data-two', String(b));
      await expect(row).toHaveAttribute('data-four', String(b * b));
      await expect(page.locator('#tr-trail')).toHaveAttribute('data-active', String(b));
      await expect(page.locator('#tr-trail td[data-active="true"]')).toHaveCount(b);
    }
    // AES: 5 and 25 (Daemen and Rijmen, EUROCRYPT 2002, p. 108).
    await expect(page.locator('#tr-table tr[data-row="aes"]')).toHaveAttribute('data-four', '25');
  });

  test('the negative claim: MixColumns with an identity S-box passes every diffusion check and is decrypted without the key', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Active S-boxes/);
    await page.locator('#tr-sbox').selectOption('identity');
    await page.locator('#tr-run').click();
    const out = page.locator('#tr-out');
    // 1. Reached.
    await expect(out.locator('.verdict[data-verdict="optimal-and-linear"]')).toBeVisible({ timeout: 30_000 });
    // 2. Every check is enforced and green.
    const keys = await out.locator('#tr-checks [data-check]').evaluateAll((n) => n.map((e) => `${(e as HTMLElement).dataset.check}:${(e as HTMLElement).dataset.ok}`));
    expect(keys.length).toBeGreaterThanOrEqual(6);
    for (const k of keys) expect(k.endsWith(':true'), k).toBe(true);
    await expect(out.locator('#tr-checks [data-enforced="false"]')).toHaveCount(0);
    // The attack, re-derived: the toy cipher rebuilt here encrypts the secret to the intercepted ciphertext,
    // and the page's recovered plaintext is that secret.
    type Data = { sbox: string; rounds: number; roundKeys: string[]; secret: string; ciphertext: string; recovered: string; queries: number; success: boolean; mds: boolean; branch: number };
    const d = await raw<Data>(page, 'tr-raw');
    expect(d.sbox).toBe('identity');
    expect(d.queries).toBe(129);
    const MC = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]];
    const enc = (p: number[]): number[] => {
      let s = p.map((v, i) => v ^ hexBytes(d.roundKeys[0])[i]);
      for (let r = 1; r < d.roundKeys.length; r++) {
        const shifted = s.map((_, i) => s[(i % 4) + 4 * ((Math.floor(i / 4) + (i % 4)) % 4)]);
        const mixed = [0, 1, 2, 3].flatMap((c) => mv(MC, shifted.slice(4 * c, 4 * c + 4)));
        s = mixed.map((v, i) => v ^ hexBytes(d.roundKeys[r])[i]);
      }
      return s;
    };
    expect(d.roundKeys).toHaveLength(5);
    expect(enc(hexBytes(d.secret))).toEqual(hexBytes(d.ciphertext));
    expect(d.recovered).toBe(d.secret);
    // 3. The limitation is stated, visibly, in this state.
    const claim = out.locator('.negative-claim[data-claim="negative"]');
    await expect(claim).toBeVisible();
    await expect(claim).toContainText('An MDS layer guarantees many active S-boxes in a characteristic. It does not make a cipher secure: a design with an MDS layer and a weak S-box, or too few rounds, still falls.');
    await expect(claim).toContainText('the whole cipher is an affine map');
    // Control: the AES S-box. The same attack fails, and no negative-claim box claims success.
    await page.locator('#tr-sbox').selectOption('aes');
    await expect(out.locator('.evidence-retired')).toBeVisible();
    await page.locator('#tr-run').click();
    await expect(out.locator('.verdict[data-verdict="attack-failed"]')).toBeVisible();
    const a = await raw<Data>(page, 'tr-raw');
    expect(a.recovered).not.toBe(a.secret);
  });

  test('cost: every entry’s XOR count recomputed from its bit matrix; MixColumns 38 per row and 152 in all', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /What it costs/);
    type Data = { matrix: number[][]; entryXors: number[][]; rowTotals: number[]; total: number };
    const ones = (c: number): number => [0, 1, 2, 3, 4, 5, 6, 7].reduce((n, j) => n + wt([...gm(c, 1 << j).toString(2)].map(Number)), 0);
    for (const id of ['mixcolumns', 'invmix', 'b4']) {
      await page.locator('#ct-matrix').selectOption(id);
      const d = await raw<Data>(page, 'ct-raw');
      d.matrix.forEach((row, i) => {
        const xs = row.map((c) => (c === 0 ? 0 : ones(c) - 8));
        expect(d.entryXors[i]).toEqual(xs);
        expect(d.rowTotals[i]).toBe(xs.reduce((a, b) => a + b, 0) + 8 * (row.filter((v) => v !== 0).length - 1));
      });
      expect(d.total).toBe(d.rowTotals.reduce((a, b) => a + b, 0));
      if (id === 'mixcolumns') {
        expect(d.rowTotals).toEqual([38, 38, 38, 38]);
        expect(d.total).toBe(152);
      }
    }
    await page.locator('#ct-matrix').selectOption('mixcolumns');
    await page.locator('#ct-entry').selectOption('02');
    await expect(page.locator('#ct-bit-table')).toHaveAttribute('data-ones', '11');
  });
});
