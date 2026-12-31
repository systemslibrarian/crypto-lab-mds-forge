import { mulMatrixBits, xorCount } from '../gf/gf256';
import { matrixCost } from '../mds/cost';
import { assess, labelOf, matrixOf, onCustomChange, PRESETS, type MatrixChoice } from '../mds/catalog';
import { FIELD_OK, fieldRefusal, hx, matrixPicker, selectWrap } from './common';
import { control, h, note, panelIntro, rawData, select, threatModel, verdict } from './dom';

export function renderCostPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const pick = matrixPicker('ct-matrix', 'mixcolumns');
  const out = h('div', { id: 'ct-out', 'aria-live': 'polite' });
  const entry = select('ct-entry', [], '');
  const bitsOut = h('div', { id: 'ct-bits', 'aria-live': 'polite' });
  const choice = (): MatrixChoice => pick.value as MatrixChoice;

  function renderBits(): void {
    const c = parseInt(entry.value, 16);
    if (!Number.isInteger(c)) return;
    const bits = mulMatrixBits(c);
    const ones = bits.flat().filter(Boolean).length;
    bitsOut.replaceChildren(
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': `The 8 by 8 bit matrix of multiplication by ${hx(c)}`, tabindex: '0' },
        h('table', { class: 'bit-matrix', id: 'ct-bit-table', 'data-entry': hx(c), 'data-ones': String(ones) },
          h('caption', {}, `Multiplication by ${hx(c)} as an 8×8 matrix over GF(2): column j is ${hx(c)} • x^j; row i is output bit i. A 1 means that input bit feeds that output bit.`),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'out \\ in'), ...[0, 1, 2, 3, 4, 5, 6, 7].map((j) => h('th', { scope: 'col' }, `b${j}`)))),
          h('tbody', {}, ...bits.map((row, i) => h('tr', {}, h('th', { scope: 'row' }, `b${i}`), ...row.map((v) => h('td', { class: v ? 'bit-one' : 'bit-zero' }, String(v)))))),
        ),
      ),
      h('p', { id: 'ct-bits-sum' }, c === 0 ? 'Multiplying by 00 is no wire at all: cost 0.' : `${ones} ones − 8 = ${xorCount(c)} XORs. Each output bit with k ones needs k − 1 XORs; eight bits with one 1 each would be pure wiring.`),
    );
  }

  function render(): void {
    const M = matrixOf(choice());
    const a = assess(M);
    const cost = matrixCost(M);
    const mc = matrixCost(PRESETS.mixcolumns.M);
    const distinct = [...new Set(M.flat())].sort((x, y) => x - y);
    entry.replaceChildren(...distinct.map((v) => h('option', { value: hx(v) }, hx(v))));
    entry.value = hx(distinct.includes(3) ? 3 : distinct[0]);
    out.replaceChildren(
      a.status !== 'ok' ? verdict('fail', a.status === 'zero' ? 'The zero matrix costs nothing and diffuses nothing.' : 'NOT INVERTIBLE — its cost is shown, but no cipher could use it.') : '',
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'XOR count of each entry and each row', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'ct-table', 'data-total': String(cost.total) },
          h('caption', {}, `${labelOf(choice())}: the XOR count of multiplying by each entry, plus 8 XORs for each extra term a row adds up.`),
          h('thead', {}, h('tr', {}, ...['Row', 'Entries (XORs each)', 'Entry XORs', 'Adding the terms', 'Row total'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, ...cost.rows.map((r, i) => h('tr', { 'data-row': String(i), 'data-total': String(r.total) },
            h('th', { scope: 'row' }, `row ${i}`),
            h('td', {}, h('code', {}, M[i].map((v, j) => `${hx(v)}(${r.entries[j]})`).join(' '))),
            h('td', { class: 'num' }, String(r.entryXors)),
            h('td', { class: 'num' }, String(r.combineXors)),
            h('td', { class: 'num' }, String(r.total)),
          ))),
          h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Matrix'), h('td', {}, ''), h('td', {}, ''), h('td', {}, ''), h('td', { class: 'num', 'data-field': 'total' }, String(cost.total)))),
        ),
      ),
      h('p', { id: 'ct-compare' }, `For comparison, MixColumns costs ${mc.rows[0].total} per row and ${mc.total} in all; Li and Wang’s Table 1 lists MixColumns at 14 + 3 × 8 = 38 per row. ${a.status === 'ok' ? `This matrix: ${cost.total}, ${a.mds.mds ? 'MDS' : 'not MDS'}.` : ''}`),
      rawData('ct-raw', 'The cost computation as data', { matrix: M, entryXors: cost.rows.map((r) => r.entries), rowTotals: cost.rows.map((r) => r.total), total: cost.total }),
    );
    renderBits();
  }
  pick.addEventListener('change', render);
  entry.addEventListener('change', renderBits);
  onCustomChange(() => {
    if (choice() === 'custom') render();
  });

  root.replaceChildren(
    panelIntro(
      'What it costs',
      'In hardware, multiplying a byte by a constant is a small network of XOR gates, and the constant decides how many. Multiplying by 01 is just wires; by 02 it is a shift with three XORs; across all 255 nonzero bytes the average is about 24, and the worst is 39. AES’s MixColumns uses only 01, 02 and 03.',
      'The metric here, stated: the number of ones in the constant’s 8×8 bit matrix, minus 8, plus 8 XORs for every extra term a row has to add. It is the count Li and Wang (FSE 2016) and earlier work use. Beierle, Kranz and Leander (CRYPTO 2016) point out that it can overstate the true number of XOR operations and count those instead; this page does not.',
    ),
    h('div', { class: 'controls' }, control('ct-matrix', 'The matrix', selectWrap(pick), 'Compare MixColumns with InvMixColumns, which AES decryption needs, and with a random Cauchy matrix from exhibit 04.')),
    out,
    h('h3', {}, 'One entry, bit by bit'),
    h('div', { class: 'controls' }, control('ct-entry', 'Entry', selectWrap(entry))),
    bitsOut,
    note('info', 'Why lightweight designs chase cheap MDS matrices: a round-based hardware AES computes 4 copies of this layer every round, and every XOR is area and power. The literature searches for MDS matrices with the fewest XORs, changes the field’s basis, and builds involutory matrices, each its own inverse, so that “the same circuit can be used both in encryption and decryption” (Li and Wang, who also note that circulant involutory MDS matrices do not exist over a finite field like this one, and build them from binary matrices instead).'),
    h('h3', {}, 'Where this lab stops'),
    h('ul', { class: 'plain-list', id: 'ct-nongoals', role: 'list' },
      h('li', {}, 'No search for record-low-XOR matrices: the page measures a matrix you give it; it does not hunt for the cheapest one.'),
      h('li', {}, 'No non-square or recursive MDS layers — for example serial (recursive) MDS matrices of the kind PHOTON introduced, applied as a matrix power — and no matrices over GF(2)⁸ that are not field multiplications.'),
      h('li', {}, 'No hardware synthesis: XOR counts are a metric on paper, not gate counts from a tool.'),
      h('li', {}, 'One field only: GF(2⁸) with AES’s polynomial. A field selector — GF(2⁴), common in lightweight ciphers — is an extension point in the code, not built here.'),
    ),
    threatModel({
      attacker: 'None: this exhibit is about cost, not security.',
      access: '—',
      trusted: 'The stated metric.',
      success: 'Not an attack exhibit.',
      notShown: 'Exact XOR operations (Beierle, Kranz and Leander’s metric), circuit depth, or any measurement of real hardware.',
    }),
  );
  render();
}
