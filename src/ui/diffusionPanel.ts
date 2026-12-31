import fips from '../kat/fips197-appendix-b.json';
import { MIXCOLUMNS, mixColumns } from '../cipher/aes';
import { apply } from '../linalg/det';
import { PRESETS } from '../mds/catalog';
import { byteStrip, FIELD_CHECKS, FIELD_OK, fieldRefusal, hx } from './common';
import { control, h, panelIntro, rawData, select, selectWrap, threatModel, verdict } from './dom';

const IDENTITY = PRESETS.identity.M;
const fromHex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16)));
const toHex = (b: Uint8Array): string => [...b].map(hx).join('');

/** One byte typed as hex: one or two hex digits, nothing else. */
function readByte(input: HTMLInputElement): number | null {
  const t = input.value.trim().toLowerCase().replace(/^0x/, '');
  const ok = /^[0-9a-f]{1,2}$/.test(t);
  if (ok) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
  return ok ? parseInt(t, 16) : null;
}

export function renderDiffusionPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const start = [0xd4, 0xbf, 0x5d, 0x30];
  const inputs = start.map((v, i) => h('input', { id: `df-x-${i}`, class: 'mono-input byte-input', type: 'text', value: hx(v), size: 3, maxlength: 4, autocomplete: 'off', spellcheck: 'false', 'aria-label': `Input byte ${i}, hex` }) as HTMLInputElement);
  const pos = select('df-pos', [0, 1, 2, 3].map((i) => [String(i), `byte ${i}`]), '0');
  const newVal = h('input', { id: 'df-new', class: 'mono-input byte-input', type: 'text', value: 'd5', size: 3, maxlength: 4, autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
  const out = h('div', { id: 'df-out', 'aria-live': 'polite' });

  function render(): void {
    const x = inputs.map(readByte);
    const v = readByte(newVal);
    if (x.some((b) => b === null) || v === null) {
      const r = verdict('fail', 'INPUT REFUSED — each byte is one or two hexadecimal digits, 00 to ff.');
      r.setAttribute('data-verdict', 'refused-input');
      out.replaceChildren(r);
      return;
    }
    const xs = x as number[];
    const p = Number(pos.value);
    const x2 = [...xs];
    x2[p] = v;
    if (x2[p] === xs[p]) {
      const r = verdict('fail', `NOTHING CHANGED — byte ${p} is already ${hx(v)}. Type a different value to see what one changed byte does.`);
      r.setAttribute('data-verdict', 'no-change');
      out.replaceChildren(r);
      return;
    }
    const rows = [
      { id: 'identity', name: 'The identity (no mixing)', M: IDENTITY },
      { id: 'mixcolumns', name: 'AES MixColumns', M: MIXCOLUMNS },
    ].map((m) => {
      const y = apply(m.M, xs);
      const y2 = apply(m.M, x2);
      const changed = y.map((b, i) => b !== y2[i]);
      return { ...m, y, y2, changed, count: changed.filter(Boolean).length };
    });
    const mc = rows[1];
    out.replaceChildren(
      h('h3', {}, 'One byte in, how many out?'),
      h('p', {}, `Byte ${p} changes from ${hx(xs[p])} to ${hx(v)}. Both columns go through each layer; the page compares the two outputs byte by byte.`),
      ...rows.map((r) =>
        h('div', { class: 'diffuse-row', 'data-matrix': r.id, 'data-changed': String(r.count) },
          h('h4', {}, `${r.name}: ${r.count} of 4 output bytes changed`),
          h('div', { class: 'strip-pair' },
            h('div', {}, h('p', { class: 'strip-label' }, 'Output for the original column'), byteStrip(`df-y-${r.id}`, r.y, `${r.name}, output for the original column`)),
            h('div', {}, h('p', { class: 'strip-label' }, 'Output after the change'), byteStrip(`df-y2-${r.id}`, r.y2, `${r.name}, output after the change`, r.changed)),
          ),
        ),
      ),
      mc.count === 4
        ? verdict('pass', `ALL FOUR OUTPUT BYTES CHANGED — MixColumns spread one changed byte over the whole column; the identity changed ${rows[0].count}.`)
        : verdict('fail', `ONLY ${mc.count} OF 4 OUTPUT BYTES CHANGED.`),
      rawData('df-raw', 'The two columns and both layers’ outputs as data', { x: xs, x2, position: p, identity: { y: rows[0].y, y2: rows[0].y2 }, mixcolumns: { y: mc.y, y2: mc.y2 } }),
    );
    out.querySelector('.verdict')?.setAttribute('data-verdict', mc.count === 4 ? 'diffused' : 'not-diffused');
  }
  for (const el of [...inputs, newVal]) el.addEventListener('input', render);
  pos.addEventListener('change', render);

  // FIPS 197-upd1 Appendix B, round 1: the ShiftRows state through MixColumns, column by column.
  const r1 = fips.rounds[0];
  const got = toHex(mixColumns(fromHex(r1.afterShiftRows)));
  const kat = h(
    'div',
    { class: 'table-wrap', role: 'region', 'aria-label': 'FIPS 197 Appendix B, round 1, MixColumns', tabindex: '0' },
    h('table', { class: 'compare-table', id: 'df-kat' },
      h('caption', {}, 'FIPS 197-upd1 Appendix B, round 1: each column after ShiftRows, MixColumns computed here, and the state the standard prints.'),
      h('thead', {}, h('tr', {}, ...['Column', 'After ShiftRows', 'Computed here', 'Printed in FIPS 197', 'Match'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...[0, 1, 2, 3].map((c) => {
        const a = r1.afterShiftRows.slice(8 * c, 8 * c + 8);
        const g = got.slice(8 * c, 8 * c + 8);
        const e = r1.afterMixColumns!.slice(8 * c, 8 * c + 8);
        return h('tr', { 'data-col': String(c), 'data-match': String(g === e) }, h('th', { scope: 'row' }, String(c)), h('td', {}, h('code', {}, a)), h('td', {}, h('code', {}, g)), h('td', {}, h('code', {}, e)), h('td', {}, g === e ? '✓ same' : '✕ differs'));
      })),
    ),
  );
  const fieldList = h('ul', { class: 'check-list', id: 'df-field', role: 'list', 'aria-label': 'FIPS 197 worked examples' },
    ...FIELD_CHECKS.map((c) => h('li', { class: `check ${c.ok ? 'check-pass' : 'check-fail'}`, 'data-check': c.name, 'data-ok': String(c.ok) },
      h('span', { class: 'check-icon', 'aria-hidden': 'true' }, c.ok ? '✓' : '✕'),
      h('span', {}, `${c.name} = {${hx(c.got)}} (FIPS 197-upd1 ${c.where} prints {${hx(c.expected)}})`))));

  const fipsVerdict = got === r1.afterMixColumns ? verdict('pass', 'MATCHES FIPS 197 — all four columns of round 1 equal the printed state byte for byte.') : verdict('fail', 'DIFFERS FROM FIPS 197.');
  fipsVerdict.id = 'df-fips';
  fipsVerdict.setAttribute('data-verdict', got === r1.afterMixColumns ? 'fips-match' : 'fips-differs');
  root.replaceChildren(
    panelIntro(
      'What diffusion means',
      'A block cipher has to make every part of its output depend on every part of its input. If changing one letter of a message changed only one letter of the ciphertext, an eavesdropper could study the pieces one at a time. Shannon (1949) called the cure diffusion: spread each input’s influence over many outputs.',
      'AES does its spreading with a step called MixColumns. It takes four bytes and returns four bytes, each output a mixture of all four inputs. Change one input byte below and compare what MixColumns does with a layer that does no mixing at all.',
    ),
    h('fieldset', { class: 'controls' },
      h('legend', {}, 'A column of four bytes'),
      h('div', { class: 'byte-inputs' }, ...inputs.map((el, i) => h('div', { class: 'control' }, h('label', { for: `df-x-${i}` }, `Byte ${i}`), el))),
      h('div', { class: 'input-row' },
        control('df-pos', 'Change', selectWrap(pos)),
        control('df-new', 'to the value (hex)', newVal),
      ),
      h('p', { class: 'help' }, 'The starting column is the first column of FIPS 197’s Appendix B example after ShiftRows. Bytes are written in hexadecimal, two digits each: 00 to ff.'),
    ),
    out,
    h('h3', {}, 'The arithmetic is the standard’s'),
    h('p', {}, 'Each byte is an element of the field GF(2⁸): adding is XOR, and multiplying is polynomial multiplication reduced by x⁸ + x⁴ + x³ + x + 1. Before anything on this page runs, the lab checks its arithmetic against every worked example in FIPS 197-upd1; one failure would refuse every exhibit.'),
    fieldList,
    kat,
    fipsVerdict,
    threatModel({
      attacker: 'Nobody yet: this exhibit only measures how far one change spreads through one layer.',
      access: 'The column and the layer, both public.',
      trusted: 'The GF(2⁸) arithmetic, checked against FIPS 197 above.',
      success: 'Not an attack exhibit. A layer that leaves output bytes unchanged gives an attacker a place to start.',
      notShown: 'How far a change spreads over several rounds (exhibit 05), or anything about AES’s security as a whole.',
    }),
  );
  render();
}
