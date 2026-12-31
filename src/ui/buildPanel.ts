import { inv } from '../gf/gf256';
import { apply, kernelVector, sub } from '../linalg/det';
import { weight } from '../mds/branch';
import { assess, customMatrix, parseGrid, PRESETS, setCustomMatrix, SINGULAR_REASON, ZERO_REASON, type PresetId } from '../mds/catalog';
import { DEFAULT_RNG, bytesFrom } from '../rng';
import { FIELD_OK, fieldRefusal, hx, matrixTable, setText, vecHex } from './common';
import { h, note, panelIntro, rawData, threatModel, toneChip, verdict } from './dom';

/** A random Cauchy matrix: eight distinct random bytes x0..x3, y0..y3 and M[i][j] = (x_i ⊕ y_j)^-1. Always MDS. */
function randomCauchy(): number[][] {
  const pts: number[] = [];
  while (pts.length < 8) {
    const b = bytesFrom(DEFAULT_RNG, 1)[0];
    if (!pts.includes(b)) pts.push(b);
  }
  return pts.slice(0, 4).map((x) => pts.slice(4).map((y) => inv(x ^ y)));
}

export function renderBuildPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const start = customMatrix();
  const cells = start.map((row, r) => row.map((v, c) => h('input', { id: `bd-${r}-${c}`, class: 'mono-input byte-input', type: 'text', value: hx(v), size: 3, maxlength: 4, autocomplete: 'off', spellcheck: 'false', 'aria-label': `Row ${r}, column ${c}, hex` }) as HTMLInputElement));
  const out = h('div', { id: 'bd-out', 'aria-live': 'polite' });
  let edits = 0;

  function evaluate(): void {
    const p = parseGrid(cells.map((row) => row.map((el) => el.value)));
    cells.flat().forEach((el) => el.removeAttribute('aria-invalid'));
    if (!p.ok) {
      for (const b of p.bad) cells[b.row][b.col].setAttribute('aria-invalid', 'true');
      const r = verdict('fail', `ENTRY REFUSED — ${p.bad.map((b) => `row ${b.row}, column ${b.col} (“${b.text}”)`).join('; ')}: each entry is one byte, one or two hexadecimal digits from 00 to ff.`);
      r.setAttribute('data-verdict', 'refused-entry');
      out.replaceChildren(r);
      return;
    }
    const M = p.M;
    setCustomMatrix(M);
    const a = assess(M);
    if (a.status !== 'ok') {
      const r = verdict('fail', a.status === 'zero' ? ZERO_REASON : SINGULAR_REASON);
      r.setAttribute('data-verdict', a.status === 'zero' ? 'refused-zero' : 'refused-singular');
      out.replaceChildren(
        r,
        a.status === 'singular' ? note('caveat', `For the record: ${a.mds.singular} of its ${a.mds.examined} square submatrices are singular. Exhibit 03 lists them.`) : '',
        rawData('bd-raw', 'Your matrix and its test as data', { matrix: M, status: a.status, edits }),
      );
      return;
    }
    const f = a.mds.firstFailure;
    let explain: HTMLElement | string = '';
    let fx: number[] | null = null;
    let fy: number[] | null = null;
    if (f) {
      const k = kernelVector(sub(M, f.rows, f.cols), f.cols.length)!;
      fx = [0, 0, 0, 0];
      f.cols.forEach((c, i) => {
        fx![c] = k[i];
      });
      fy = apply(M, fx);
      explain = h('div', { id: 'bd-explain', 'data-rows': f.rows.join(''), 'data-cols': f.cols.join('') },
        h('p', {}, `The first failing piece: rows ${setText(f.rows)}, columns ${setText(f.cols)}, a ${f.size}×${f.size} submatrix with determinant 00. So some input using only columns ${setText(f.cols)} cancels in rows ${setText(f.rows)}. Here is one, from that submatrix’s kernel:`),
        h('dl', { class: 'readout' },
          h('dt', {}, 'x'), h('dd', {}, h('code', { 'data-field': 'x' }, vecHex(fx))),
          h('dt', {}, 'M·x'), h('dd', {}, h('code', { 'data-field': 'mx' }, vecHex(fy))),
          h('dt', {}, 'Active bytes'), h('dd', { 'data-field': 'active' }, `${weight(fx)} in + ${weight(fy)} out = ${weight(fx) + weight(fy)}`),
        ),
      );
    }
    const head = a.mds.mds
      ? verdict('pass', `MDS — all ${a.mds.examined} square submatrices are invertible, and the branch number is ${a.branch.branch}.`)
      : verdict('alarm', `NOT MDS — ${a.mds.singular} singular submatri${a.mds.singular === 1 ? 'x' : 'ces'}; branch number ${a.branch.branch}.`);
    head.setAttribute('data-verdict', a.mds.mds ? 'mds' : 'not-mds');
    out.replaceChildren(
      head,
      h('p', { id: 'bd-chips' },
        toneChip(a.mds.mds ? 'optimal' : 'alarm', `${a.mds.singular} of ${a.mds.examined} submatrices singular`, 'minors'), ' ',
        toneChip(a.branch.branch === 5 ? 'optimal' : 'alarm', `branch number ${a.branch.branch}`, 'branch'), ' ',
        toneChip(a.agree ? 'optimal' : 'alarm', a.agree ? 'the two tests agree' : 'THE TESTS DISAGREE', 'agree')),
      matrixTable('bd-view', M, 'Your matrix.', f ? { rows: f.rows, cols: f.cols } : null),
      explain,
      rawData('bd-raw', 'Your matrix and its test as data', { matrix: M, status: a.status, det: a.det, singular: a.mds.singular, firstFailure: f ? { rows: f.rows, cols: f.cols } : null, x: fx, mx: fy, branch: a.branch.branch, edits }),
    );
  }

  function load(M: number[][]): void {
    M.forEach((row, r) => row.forEach((v, c) => {
      cells[r][c].value = hx(v);
    }));
    edits++;
    evaluate();
  }
  for (const el of cells.flat()) el.addEventListener('input', () => {
    edits++;
    evaluate();
  });
  const presetIds: PresetId[] = ['mixcolumns', 'invmix', 'b4', 'b3', 'identity', 'singular', 'zero'];
  const buttons = presetIds.map((id) => {
    const b = h('button', { type: 'button', class: 'btn btn-ghost', id: `bd-load-${id}` }, PRESETS[id].label.split(' — ')[0].replace('A matrix with ', '').replace(' (the brief’s fixture)', ''));
    b.addEventListener('click', () => load(PRESETS[id].M.map((r) => [...r])));
    return b;
  });
  const cauchy = h('button', { type: 'button', class: 'btn btn-ghost', id: 'bd-cauchy' }, 'Random Cauchy matrix');
  cauchy.addEventListener('click', () => load(randomCauchy()));
  const random = h('button', { type: 'button', class: 'btn btn-ghost', id: 'bd-random' }, 'Random bytes');
  random.addEventListener('click', () => load(Array.from({ length: 4 }, () => [...bytesFrom(DEFAULT_RNG, 4)])));

  root.replaceChildren(
    panelIntro(
      'Build your own',
      'Type a 4×4 matrix of bytes. The page tests it as you type: every square submatrix, and the branch number, computed separately. When the matrix is not MDS, it names the piece that fails and builds an input from it that cancels where the piece says it can.',
      'Whatever you build here is “Your matrix” in exhibits 02, 03, 05 and 06.',
    ),
    h('fieldset', { class: 'controls' },
      h('legend', {}, 'Your matrix, in hexadecimal'),
      h('div', { class: 'grid-editor', id: 'bd-grid' }, ...cells.flat()),
      h('p', { class: 'help' }, 'Tab moves along a row. Each cell takes 00 to ff.'),
      h('div', { class: 'action-row preset-row', role: 'group', 'aria-label': 'Load a matrix' }, ...buttons, cauchy, random),
      h('p', { class: 'help' }, 'A Cauchy matrix, M[i][j] = 1/(xᵢ ⊕ yⱼ) for eight distinct bytes, is always MDS: every piece of it is again a Cauchy matrix. Random bytes may or may not give one — try a few. Being MDS is easy to reach; being MDS with cheap entries is what designers work for (exhibit 06).'),
    ),
    out,
    threatModel({
      attacker: 'Whoever later attacks a cipher built on your matrix.',
      access: 'The matrix.',
      trusted: 'The parser, which refuses anything but a byte, and the arithmetic.',
      success: 'A singular submatrix, and the low-weight input it hands over.',
      notShown: 'Whether a cipher built on it is secure: that also needs the S-box and the rounds (exhibit 05).',
    }),
  );
  evaluate();
}
