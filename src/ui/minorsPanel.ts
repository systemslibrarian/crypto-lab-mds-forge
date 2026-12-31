import { assess, labelOf, matrixOf, onCustomChange, SINGULAR_REASON, ZERO_REASON, type MatrixChoice } from '../mds/catalog';
import { FIELD_OK, fieldRefusal, hx, matrixPicker, matrixTable, selectWrap, setText } from './common';
import { control, h, note, panelIntro, rawData, threatModel, toneChip, verdict } from './dom';

export const ATLAS_URL = 'https://systemslibrarian.github.io/crypto-lab-code-design-atlas/';

export function renderMinorsPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const pick = matrixPicker('mn-matrix', 'mixcolumns');
  const out = h('div', { id: 'mn-out', 'aria-live': 'polite' });
  const choice = (): MatrixChoice => pick.value as MatrixChoice;

  function render(): void {
    const M = matrixOf(choice());
    const a = assess(M);
    if (a.status === 'zero') {
      const r = verdict('fail', ZERO_REASON);
      r.setAttribute('data-verdict', 'refused-zero');
      out.replaceChildren(matrixTable('mn-matrix-table', M, `${labelOf(choice())}.`), r);
      return;
    }
    const mds = a.mds;
    const first = mds.firstFailure;
    const head = a.status === 'singular'
      ? verdict('fail', SINGULAR_REASON)
      : mds.mds
        ? verdict('pass', `MDS — all ${mds.examined} square submatrices are invertible over GF(2⁸).`)
        : verdict('alarm', `NOT MDS — ${mds.singular} of the ${mds.examined} square submatrices are singular (determinant 00).`);
    head.setAttribute('data-verdict', a.status === 'singular' ? 'singular' : mds.mds ? 'mds' : 'not-mds');
    const rows = mds.minors.map((m, i) =>
      h('tr', { 'data-size': String(m.size), 'data-rows': m.rows.join(''), 'data-cols': m.cols.join(''), 'data-det': hx(m.det), 'data-ok': String(m.ok), class: m.ok ? '' : 'row-fail' },
        h('td', { class: 'num' }, String(i + 1)),
        h('td', {}, `${m.size}×${m.size}`),
        h('td', {}, setText(m.rows)),
        h('td', {}, setText(m.cols)),
        h('td', {}, h('code', {}, hx(m.det))),
        h('td', {}, m.ok ? '✓ invertible' : '✕ singular'),
      ),
    );
    out.replaceChildren(
      matrixTable('mn-matrix-table', M, `${labelOf(choice())}.`, first ? { rows: first.rows, cols: first.cols } : null),
      head,
      h('ul', { class: 'chip-list', id: 'mn-by-size', role: 'list', 'aria-label': 'Singular submatrices by size' },
        ...mds.bySize.map((s) => h('li', { 'data-size': String(s.size), 'data-examined': String(s.examined), 'data-singular': String(s.singular) },
          toneChip(s.singular === 0 ? 'optimal' : 'alarm', `${s.size}×${s.size}: ${s.examined} examined, ${s.singular} singular`, `size-${s.size}`)))),
      a.status === 'ok'
        ? h('p', { id: 'mn-agree', 'data-agree': String(a.agree), 'data-branch': String(a.branch.branch) },
          toneChip(a.agree ? 'optimal' : 'alarm', a.agree ? 'agrees' : 'DISAGREES', 'agree'),
          ` Computed separately (exhibit 02’s method): branch number ${a.branch.branch}. MDS by submatrices ${mds.mds ? 'yes' : 'no'}; branch number 5 ${a.branch.branch === 5 ? 'yes' : 'no'}. The two tests must agree, and the page reports both.`)
        : note('caveat', `Shown as a teaching example only: ${mds.singular} of the ${mds.examined} submatrices are singular, the whole matrix among them. No branch number or diffusion claim is made for a matrix that cannot be inverted.`),
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Every square submatrix and its determinant', tabindex: '0' },
        h('table', { class: 'compare-table minors-table', id: 'mn-table' },
          h('caption', {}, `Every square submatrix: its rows, its columns, its determinant over GF(2⁸), and whether it is invertible. ${mds.examined} in all.`),
          h('thead', {}, h('tr', {}, ...['#', 'Size', 'Rows', 'Columns', 'Determinant', 'Invertible?'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, ...rows),
        ),
      ),
      rawData('mn-raw', 'Every submatrix and its determinant as data', { matrix: M, status: a.status, examined: mds.examined, singular: mds.singular, minors: mds.minors.map((m) => ({ rows: m.rows, cols: m.cols, det: m.det })) }),
    );
  }
  pick.addEventListener('change', render);
  onCustomChange(() => {
    if (choice() === 'custom') render();
  });

  root.replaceChildren(
    panelIntro(
      'Every square submatrix',
      'The branch number asks about inputs. There is an equivalent question about the matrix itself: a matrix is MDS — maximum distance separable, the best possible diffuser — exactly when every square piece cut from it, rows and columns chosen freely, can be inverted. If some piece cannot, an input on those columns can cancel those rows.',
      'A 4×4 matrix has 16 one-by-one pieces, 36 two-by-two, 16 three-by-three and the whole matrix: 69. The page computes every determinant.',
    ),
    note('info', 'Code & Design Atlas (exhibit 06) reports MixColumns’ 69 determinants as one count and searches inputs of weight 1 and 2. This exhibit lists every determinant, for any matrix, and exhibit 02 searches every weight. ', h('a', { href: ATLAS_URL }, 'Code & Design Atlas')),
    h('div', { class: 'controls' }, control('mn-matrix', 'The matrix', selectWrap(pick), 'Try the singular circ(01, 01, 00, 00): its rows add up to zero.')),
    out,
    threatModel({
      attacker: 'A cryptanalyst choosing an input that cancels in some output bytes.',
      access: 'The public matrix.',
      trusted: 'The GF(2⁸) arithmetic and the elimination with row pivoting that computes each determinant.',
      success: 'A singular submatrix: rows Z and columns S with determinant 00, so an input on S vanishes in Z.',
      notShown: 'How cheap the matrix is to build (exhibit 06), or matrices over other fields.',
    }),
  );
  render();
}
