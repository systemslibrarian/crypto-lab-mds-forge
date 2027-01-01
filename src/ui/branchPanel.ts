import { apply } from '../linalg/det';
import { lowWeightSearch, weight } from '../mds/branch';
import { BRUTE_INPUTS } from '../mds/brute';
import { assess, labelOf, matrixOf, onCustomChange, SINGULAR_REASON, ZERO_REASON, type MatrixChoice } from '../mds/catalog';
import { byteStrip, FIELD_OK, fieldRefusal, hx, matrixPicker, matrixTable, selectWrap, setText, vecHex } from './common';
import { control, evidenceRetired, h, note, panelIntro, rawData, threatModel, verdict } from './dom';

/** The brute force may run this long before the worker is stopped and the run reported unfinished. */
export const BRUTE_BUDGET_MS = 30_000;

function readByte(input: HTMLInputElement): number | null {
  const t = input.value.trim().toLowerCase().replace(/^0x/, '');
  const ok = /^[0-9a-f]{1,2}$/.test(t);
  if (ok) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
  return ok ? parseInt(t, 16) : null;
}

export function renderBranchPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const pick = matrixPicker('br-matrix', 'b4');
  const matrixView = h('div', { id: 'br-matrix-view' });
  const xs = [1, 0, 0, 0].map((v, i) => h('input', { id: `br-x-${i}`, class: 'mono-input byte-input', type: 'text', value: hx(v), size: 3, maxlength: 4, autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement);
  const tryOut = h('div', { id: 'br-try', 'aria-live': 'polite' });
  const run = h('button', { type: 'button', class: 'btn btn-primary', id: 'br-run' }, 'Compute B(M) exactly');
  const out = h('div', { id: 'br-out', 'aria-live': 'polite' });
  const bruteRun = h('button', { type: 'button', class: 'btn', id: 'br-brute-run' }, `Check by brute force: all ${BRUTE_INPUTS.toLocaleString('en-US')} inputs`);
  const bruteStop = h('button', { type: 'button', class: 'btn btn-ghost', id: 'br-brute-stop', disabled: true }, 'Stop');
  const bruteOut = h('div', { id: 'br-brute-out', 'aria-live': 'polite' });
  let computedFor: { choice: MatrixChoice; key: string } | null = null;
  let worker: Worker | null = null;
  let timer: number | undefined;
  let runId = 0;

  const choice = (): MatrixChoice => pick.value as MatrixChoice;
  const keyOf = (M: number[][]): string => M.map(vecHex).join('/');

  function showMatrix(): void {
    matrixView.replaceChildren(matrixTable('br-matrix-table', matrixOf(choice()), `${labelOf(choice())}.`));
  }

  function renderTry(): void {
    const x = xs.map(readByte);
    if (x.some((b) => b === null)) {
      const r = verdict('fail', 'INPUT REFUSED — each byte is one or two hexadecimal digits, 00 to ff.');
      r.setAttribute('data-verdict', 'refused-input');
      tryOut.replaceChildren(r);
      return;
    }
    const v = x as number[];
    const y = apply(matrixOf(choice()), v);
    if (weight(v) === 0) {
      tryOut.replaceChildren(note('info', 'The zero input does not count: the branch number takes the minimum over nonzero inputs.'));
      return;
    }
    tryOut.replaceChildren(
      h('div', { class: 'strip-pair' },
        h('div', {}, h('p', { class: 'strip-label' }, `Input x: ${weight(v)} active`), byteStrip('br-try-x', v, 'Input x')),
        h('div', {}, h('p', { class: 'strip-label' }, `Output M·x: ${weight(y)} active`), byteStrip('br-try-y', y, 'Output M times x')),
      ),
      h('p', { id: 'br-try-total', 'data-total': String(weight(v) + weight(y)) }, `wt(x) + wt(M·x) = ${weight(v)} + ${weight(y)} = ${weight(v) + weight(y)} active bytes.`),
    );
  }

  function compute(): void {
    const M = matrixOf(choice());
    computedFor = { choice: choice(), key: keyOf(M) };
    const a = assess(M);
    if (a.status !== 'ok') {
      const r = verdict('fail', a.status === 'zero' ? ZERO_REASON : SINGULAR_REASON);
      r.setAttribute('data-verdict', a.status === 'zero' ? 'refused-zero' : 'refused-singular');
      const d = a.branch;
      // Review M3: the number is defined for any linear map; the refusal is about cipher layers.
      out.replaceChildren(r,
        h('p', { id: 'br-defined', 'data-branch': String(d.branch), 'data-witness': d.witness.join(','), 'data-image': d.image.join(',') },
          `Read-only: the branch number itself is defined for any linear map, invertible or not. Here B(M) = ${d.branch}: the input x = ${vecHex(d.witness)} has ${weight(d.witness)} active byte${weight(d.witness) === 1 ? '' : 's'} and M·x = ${vecHex(d.image)} has ${weight(d.image)}. A layer that cannot be inverted is unsuitable for a cipher, so no bound, cost comparison or attack is built on this number.`),
      );
      return;
    }
    const b = a.branch;
    const low = lowWeightSearch(M);
    out.replaceChildren(
      h('h3', {}, `B(M) = ${b.branch}`),
      h('p', {}, `The page examined every input support S (all ${b.pairsExamined / 16} nonempty sets of input bytes, weights 1 to ${b.maxInputWeight}) against every set Z of output bytes that should be zero (16 sets, including none): ${b.pairsExamined} pairs. For ${b.rankDeficient} of them the submatrix M[Z, S] has rank below |S|, so some input inside S makes the outputs in Z vanish. The smallest |S| + 4 − |Z| among them is the branch number.`),
      h('dl', { class: 'readout', id: 'br-result' },
        h('dt', {}, 'Minimising input support S'), h('dd', { 'data-field': 'support' }, setText(b.support)),
        h('dt', {}, 'Output bytes forced to zero, Z'), h('dd', { 'data-field': 'zeros' }, setText(b.zeros)),
        h('dt', {}, 'Witness x (a kernel vector of M[Z, S])'), h('dd', {}, h('code', { 'data-field': 'witness' }, vecHex(b.witness))),
        h('dt', {}, 'M·x'), h('dd', {}, h('code', { 'data-field': 'image' }, vecHex(b.image))),
        h('dt', {}, 'Measured on the witness'), h('dd', { 'data-field': 'witness-weight' }, `${weight(b.witness)} + ${weight(b.image)} = ${b.witnessWeight}`),
        h('dt', {}, 'Linear branch number, B(Mᵀ) — for masks, by the same method on the transpose'), h('dd', { 'data-field': 'linear-branch' }, `${a.linear.branch} (witness mask ${vecHex(a.linear.witness)})`),
      ),
      note('info', 'B(M) above is the differential branch number: differences go in as x and come out as M·x. Linear masks travel through the transpose (written in the dual basis), so linear trails are governed by B(Mᵀ). An MDS matrix has 5 for both; a non-MDS matrix may not — the binary preset has 2 and 3.'),
      matrixTable('br-minimiser', M, 'The submatrix M[Z, S] that sets the branch number.', { rows: b.zeros, cols: b.support }),
      b.witnessWeight === b.branch
        ? verdict(b.branch === 5 ? 'pass' : 'alarm', b.branch === 5
          ? 'B = 5, THE MAXIMUM — every nonzero input has at least 5 active bytes in and out together. That is what MDS means for a 4×4 matrix.'
          : `B = ${b.branch} — the input above has only ${b.branch} active bytes in and out together. The maximum for a 4×4 matrix is 5.`)
        : verdict('fail', 'INCONSISTENT — the witness does not measure the computed branch number.'),
      h('h3', {}, 'Why every weight has to be searched'),
      h('p', { id: 'br-low', 'data-best': String(low.best), 'data-inputs': String(low.inputs) }, `A search over inputs of weight 1 and 2 only (${low.inputs.toLocaleString('en-US')} inputs, each up to a nonzero scale factor) finds a minimum of ${low.best}.`),
      low.best !== b.branch
        ? verdict('alarm', `THE SHORT SEARCH OVERSTATES DIFFUSION — it reports ${low.best}, but a weight-${weight(b.witness)} input reaches ${b.branch}. Only the complete method sees it.`)
        : note('info', `Here the short search happens to agree (${low.best}). On the branch-number-4 matrix it does not: try it.`),
      rawData('br-raw', 'The branch-number computation as data', { matrix: M, branch: b.branch, support: b.support, zeros: b.zeros, witness: b.witness, image: b.image, witnessWeight: b.witnessWeight, pairsExamined: b.pairsExamined, rankDeficient: b.rankDeficient, lowWeight: { best: low.best, inputs: low.inputs, witness: low.witness }, mdsBySubmatrices: a.mds.mds, linearBranch: a.linear.branch, linearWitness: a.linear.witness }),
    );
    out.querySelectorAll('.verdict')[0]?.setAttribute('data-verdict', b.witnessWeight !== b.branch ? 'inconsistent' : b.branch === 5 ? 'b5' : `b${b.branch}`);
    const second = out.querySelectorAll('.verdict')[1];
    second?.setAttribute('data-verdict', 'short-search-overstates');
    const load = h('button', { type: 'button', class: 'btn', id: 'br-load' }, 'Put the witness in the input above');
    load.addEventListener('click', () => {
      b.witness.forEach((v, i) => {
        xs[i].value = hx(v);
      });
      renderTry();
      xs[0].focus();
    });
    out.querySelector('#br-result')?.after(h('div', { class: 'action-row' }, load));
  }

  function retire(why: string): void {
    if (!computedFor) return;
    computedFor = null;
    out.replaceChildren(evidenceRetired(`${why} The branch number shown before belonged to the old matrix and was retired. Press “Compute B(M) exactly” to compute it for this one.`));
    stopBrute(null);
    bruteOut.replaceChildren();
  }

  function stopBrute(reason: 'stopped' | 'budget' | null): void {
    if (worker) worker.terminate();
    worker = null;
    window.clearTimeout(timer);
    bruteStop.setAttribute('disabled', '');
    bruteRun.removeAttribute('disabled');
    if (reason) {
      const r = verdict('alarm', reason === 'budget' ? `NOT FINISHED WITHIN THE BUDGET — the search was stopped after ${BRUTE_BUDGET_MS / 1000} seconds. No result is reported.` : 'STOPPED — the search was stopped before it finished. No result is reported.');
      r.setAttribute('data-verdict', reason);
      bruteOut.replaceChildren(r);
    }
  }

  function runBrute(): void {
    const M = matrixOf(choice());
    const a = assess(M);
    if (a.status !== 'ok') {
      const r = verdict('fail', a.status === 'zero' ? ZERO_REASON : SINGULAR_REASON);
      r.setAttribute('data-verdict', 'refused');
      bruteOut.replaceChildren(r);
      return;
    }
    stopBrute(null);
    const id = ++runId;
    worker = new Worker(new URL('../mds/brute.worker.ts', import.meta.url), { type: 'module' });
    bruteRun.setAttribute('disabled', '');
    bruteStop.removeAttribute('disabled');
    bruteOut.replaceChildren(note('info', 'Running in a separate worker…'));
    bruteOut.setAttribute('aria-busy', 'true');
    timer = window.setTimeout(() => {
      bruteOut.removeAttribute('aria-busy');
      stopBrute('budget');
    }, BRUTE_BUDGET_MS);
    worker.onmessage = (e: MessageEvent<{ id: number; best: number; witness: number[]; inputs: number; byWeight: number[]; ms: number }>) => {
      if (e.data.id !== id) return;
      stopBrute(null);
      bruteOut.removeAttribute('aria-busy');
      const r = e.data;
      const agree = r.best === a.branch.branch;
      bruteOut.replaceChildren(
        h('p', { id: 'br-brute-summary', 'data-best': String(r.best), 'data-inputs': String(r.inputs) }, `Tried ${r.inputs.toLocaleString('en-US')} inputs (weight 1: ${r.byWeight[1]}, 2: ${r.byWeight[2].toLocaleString('en-US')}, 3: ${r.byWeight[3].toLocaleString('en-US')}, 4: ${r.byWeight[4].toLocaleString('en-US')}) in ${r.ms} ms. Smallest wt(x) + wt(M·x): ${r.best}, at x = ${vecHex(r.witness)}.`),
        agree ? verdict('pass', `AGREES — brute force and the support/rank method both give B = ${r.best}.`) : verdict('fail', `DISAGREES — brute force gives ${r.best}, the support/rank method ${a.branch.branch}.`),
      );
      bruteOut.querySelector('.verdict')?.setAttribute('data-verdict', agree ? 'agree' : 'disagree');
    };
    worker.onerror = () => {
      stopBrute(null);
      bruteOut.removeAttribute('aria-busy');
      const r = verdict('fail', 'THE WORKER FAILED — no result is reported.');
      r.setAttribute('data-verdict', 'worker-error');
      bruteOut.replaceChildren(r);
    };
    worker.postMessage({ id, M });
  }

  pick.addEventListener('change', () => {
    showMatrix();
    renderTry();
    if (computedFor && (computedFor.choice !== choice() || computedFor.key !== keyOf(matrixOf(choice())))) retire('You chose another matrix.');
  });
  onCustomChange(() => {
    if (choice() !== 'custom') return;
    showMatrix();
    renderTry();
    retire('Your matrix changed in exhibit 04.');
  });
  for (const el of xs) el.addEventListener('input', renderTry);
  run.addEventListener('click', compute);
  bruteRun.addEventListener('click', runBrute);
  bruteStop.addEventListener('click', () => {
    bruteOut.removeAttribute('aria-busy');
    stopBrute('stopped');
  });

  root.replaceChildren(
    panelIntro(
      'Branch number, exactly',
      'How good is a mixing layer? Count the bytes that are active — not zero — going in and coming out, and look for the input that makes that total smallest. Daemen and Rijmen call the smallest total the branch number. A low one means some change slips through touching few bytes; for four bytes in and four out the best possible is 5.',
      'First try inputs by hand. Then let the page find the true minimum. Trying every input is possible here (the brute-force check below does it), but the page’s main method is exact and fast: a nonzero input confined to the bytes S that zeroes the outputs Z exists exactly when the submatrix M[Z, S] loses rank.',
    ),
    h('div', { class: 'controls' },
      control('br-matrix', 'The matrix', selectWrap(pick), 'Entries are bytes in hexadecimal; the arithmetic is GF(2⁸) as in exhibit 01.'),
      matrixView,
    ),
    h('fieldset', { class: 'controls' },
      h('legend', {}, 'Try an input x'),
      h('div', { class: 'byte-inputs' }, ...xs.map((el, i) => h('div', { class: 'control' }, h('label', { for: `br-x-${i}` }, `x${i}`), el))),
      tryOut,
    ),
    h('div', { class: 'action-row' }, run),
    out,
    h('h3', {}, 'A second route: brute force'),
    h('p', {}, 'Every nonzero input of weight 1 to 4, each up to a nonzero scale factor (scaling an input changes no weight): 4 + 6·255 + 4·255² + 255³ inputs. It runs in a separate worker, never forms a submatrix, and has a time budget.'),
    h('div', { class: 'action-row' }, bruteRun, bruteStop),
    bruteOut,
    threatModel({
      attacker: 'A cryptanalyst looking for a difference that touches few bytes through the layer.',
      access: 'The matrix, which is public in any cipher.',
      trusted: 'The GF(2⁸) arithmetic (FIPS 197 checks, exhibit 01).',
      success: 'An input whose active bytes in and out total less than 5.',
      notShown: 'What the branch number means over several rounds (exhibit 05), or the probability of any difference through an S-box.',
    }),
  );
  showMatrix();
  renderTry();
}
