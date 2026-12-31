/** Pieces several exhibits share: the matrix picker, the matrix grid, byte formatting, the field gate. */
import { fieldSelfTest } from '../gf/gf256';
import { sboxOf } from '../cipher/aes';
import { labelOf, PRESETS, type MatrixChoice, type PresetId } from '../mds/catalog';
import { h, select, selectWrap, verdict } from './dom';

export const hx = (v: number): string => v.toString(16).padStart(2, '0');
export const vecHex = (v: readonly number[]): string => v.map(hx).join(' ');
export const setText = (xs: readonly number[]): string => `{${xs.join(', ')}}`;

/** Invariant 1: the field passes FIPS 197-upd1's examples before any exhibit computes. Run once. */
export const FIELD_CHECKS = fieldSelfTest(sboxOf);
export const FIELD_OK = FIELD_CHECKS.every((c) => c.ok);
export function fieldRefusal(): HTMLElement {
  const failed = FIELD_CHECKS.filter((c) => !c.ok).map((c) => c.name).join(', ');
  const v = verdict('fail', `REFUSED — the GF(2⁸) arithmetic failed FIPS 197’s worked examples (${failed}). Nothing on this page is computed until it passes.`);
  v.setAttribute('data-verdict', 'field-refused');
  return v;
}

export function matrixPicker(id: string, value: MatrixChoice, options: { custom?: boolean; omit?: PresetId[] } = {}): HTMLSelectElement {
  const ids = (Object.keys(PRESETS) as PresetId[]).filter((k) => !(options.omit ?? []).includes(k));
  const opts: [string, string][] = ids.map((k) => [k, labelOf(k)]);
  if (options.custom !== false) opts.push(['custom', labelOf('custom')]);
  return select(id, opts, value);
}
export { selectWrap };

export interface MatrixMark { readonly rows: readonly number[]; readonly cols: readonly number[] }
/**
 * A 4×4 matrix as a table with row and column indices. Cells of a marked
 * submatrix carry a ◆ and the words in the caption, never colour alone.
 */
export function matrixTable(id: string, M: readonly (readonly number[])[], caption: string, mark?: MatrixMark | null): HTMLElement {
  const marked = (r: number, c: number): boolean => !!mark && mark.rows.includes(r) && mark.cols.includes(c);
  return h(
    'div',
    { class: 'table-wrap matrix-wrap', role: 'region', 'aria-label': caption, tabindex: '0' },
    h(
      'table',
      { class: 'matrix-table', id },
      h('caption', {}, caption, mark ? ` Marked ◆: rows ${setText(mark.rows)}, columns ${setText(mark.cols)}.` : ''),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr-caption' }, 'row')), ...M[0].map((_, c) => h('th', { scope: 'col' }, `col ${c}`)))),
      h(
        'tbody',
        {},
        ...M.map((row, r) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, `row ${r}`),
            ...row.map((v, c) => h('td', { class: marked(r, c) ? 'cell cell-mark' : 'cell', 'data-r': String(r), 'data-c': String(c) }, marked(r, c) ? h('span', { class: 'mark', 'aria-hidden': 'true' }, '◆ ') : '', h('code', {}, hx(v)))),
          ),
        ),
      ),
    ),
  );
}

/** A byte vector drawn as four cells, active bytes boxed and labelled. */
export function byteStrip(id: string, v: readonly number[], label: string, changed?: readonly boolean[]): HTMLElement {
  return h(
    'ol',
    { class: 'byte-strip', id, role: 'list', 'aria-label': label },
    ...v.map((b, i) =>
      h(
        'li',
        { class: `byte${b !== 0 ? ' byte-active' : ''}${changed?.[i] ? ' byte-changed' : ''}`, 'data-byte': hx(b), 'data-active': String(b !== 0), ...(changed ? { 'data-changed': String(changed[i]) } : {}) },
        h('span', { class: 'byte-index' }, `byte ${i}`),
        h('code', { class: 'byte-value' }, hx(b)),
        changed ? h('span', { class: 'byte-flag' }, changed[i] ? '● changed' : '○ same') : h('span', { class: 'byte-flag' }, b !== 0 ? '● active' : '○ zero'),
      ),
    ),
  );
}
