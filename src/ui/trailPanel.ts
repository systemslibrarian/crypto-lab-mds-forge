import { MIXCOLUMNS, type SboxKind } from '../cipher/aes';
import { linearAttack } from '../cipher/linear';
import { branchNumber, linearBranchNumber } from '../mds/branch';
import { assess, labelOf, matrixOf, onCustomChange, SINGULAR_REASON, ZERO_REASON, type MatrixChoice } from '../mds/catalog';
import { activeSboxBounds, shiftRowsDiffusionOptimal, twoRoundTrail } from '../mds/widetrail';
import { DEFAULT_RNG } from '../rng';
import { checkList, type CheckRow } from './checks';
import { FIELD_OK, fieldRefusal, matrixPicker, selectWrap, vecHex } from './common';
import { control, evidenceRetired, h, note, panelIntro, rawData, select, threatModel, verdict } from './dom';

export const NEGATIVE_CLAIM = 'An MDS layer guarantees many active S-boxes in a characteristic. It does not make a cipher secure: a design with an MDS layer and a weak S-box, or too few rounds, may remain insecure — the identity-S-box fixture here is a concrete counterexample.';
export const ROUNDS = 4;

/** A 4×4 activity grid: ■ and the word "active" for an active S-box, never colour alone. */
function grid(id: string, g: boolean[][], label: string): HTMLElement {
  return h('div', { class: 'table-wrap trail-wrap', role: 'region', 'aria-label': label, tabindex: '0' },
    h('table', { class: 'trail-grid', id },
      h('caption', {}, label),
      h('tbody', {}, ...g.map((row, r) => h('tr', {}, ...row.map((on, c) => h('td', { class: on ? 'sbox sbox-on' : 'sbox', 'data-active': String(on), 'aria-label': `row ${r}, column ${c}: ${on ? 'active' : 'inactive'}` }, on ? '■' : '·'))))),
    ));
}

export function renderTrailPanel(root: HTMLElement): void {
  if (!FIELD_OK) {
    root.replaceChildren(fieldRefusal());
    return;
  }
  const pick = matrixPicker('tr-matrix', 'mixcolumns', { omit: ['zero'] });
  const sbox = select('tr-sbox', [['aes', 'The AES S-box'], ['identity', 'The identity S-box: S(x) = x']], 'aes');
  const bounds = h('div', { id: 'tr-bounds', 'aria-live': 'polite' });
  const run = h('button', { type: 'button', class: 'btn btn-primary', id: 'tr-run' }, 'Encrypt 129 chosen plaintexts and decrypt by linear algebra');
  const out = h('div', { id: 'tr-out', 'aria-live': 'polite' });
  let ranFor: string | null = null;
  const choice = (): MatrixChoice => pick.value as MatrixChoice;
  const stateKey = (): string => `${choice()}|${sbox.value}|${matrixOf(choice()).flat().join(',')}`;
  const aesB = branchNumber(MIXCOLUMNS).branch;
  const aes = activeSboxBounds(aesB);
  const aesL = activeSboxBounds(linearBranchNumber(MIXCOLUMNS).branch);

  function renderBounds(): void {
    const M = matrixOf(choice());
    const a = assess(M);
    if (a.status !== 'ok') {
      const r = verdict('fail', a.status === 'zero' ? ZERO_REASON : SINGULAR_REASON);
      r.setAttribute('data-verdict', 'refused-singular');
      bounds.replaceChildren(r);
      return;
    }
    const b = activeSboxBounds(a.branch.branch);
    const l = activeSboxBounds(a.linear.branch);
    const trail = twoRoundTrail(a.branch.witness, a.branch.image);
    const row = (key: string, label: string, kind: 'differential' | 'linear', x: typeof b): HTMLElement =>
      h('tr', { 'data-row': key, 'data-kind': kind, 'data-branch': String(x.branch), 'data-two': String(x.twoRound), 'data-four': String(x.fourRound) },
        h('th', { scope: 'row' }, label), h('td', {}, kind === 'differential' ? 'differential: B(M)' : 'linear: B(Mᵀ)'), ...[x.branch, x.twoRound, x.fourRound, x.eightRound].map((v) => h('td', { class: 'num' }, String(v))));
    bounds.replaceChildren(
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Lower bounds on active S-boxes', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'tr-table' },
          h('caption', {}, 'Lower bounds on active S-boxes through an AES-structured cipher: in any differential trail from the differential branch number B(M), and in any linear trail from the linear branch number B(Mᵀ). For a non-MDS matrix the two can differ.'),
          h('thead', {}, h('tr', {}, ...['Column mixing', 'Kind of trail', 'Branch number B', 'Two rounds ≥ B', 'Four rounds ≥ B²', 'Eight rounds ≥ 2B²'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {},
            row('chosen', labelOf(choice()), 'differential', b),
            row('chosen-linear', labelOf(choice()), 'linear', l),
            row('aes', 'AES (MixColumns)', 'differential', aes),
            row('aes-linear', 'AES (MixColumns)', 'linear', aesL),
          ),
        ),
      ),
      h('p', { id: 'tr-kinds', 'data-differential': String(b.branch), 'data-linear': String(l.branch) }, b.branch === l.branch
        ? `For this matrix the two branch numbers agree: ${b.branch}.`
        : `For this matrix they differ: a difference can get through with ${b.branch} active bytes, but a linear mask needs ${l.branch}. A bound quoted for “any trail” without saying which kind would be wrong for one of them.`),
      h('h3', {}, 'A two-round differential trail that meets the bound'),
      h('p', {}, `Exhibit 02’s witness x = ${vecHex(a.branch.witness)} enters column 0’s mixing in round 1. Before ShiftRows those bytes sat on the diagonal, so round 1 has ${trail.round1.flat().filter(Boolean).length} active S-box${trail.round1.flat().filter(Boolean).length === 1 ? '' : 'es'}; M·x = ${vecHex(a.branch.image)} feeds round 2’s S-boxes in column 0. Total: ${trail.active}, exactly the differential B.`),
      h('div', { class: 'trail-pair', id: 'tr-trail', 'data-active': String(trail.active) },
        grid('tr-round1', trail.round1, 'Round 1: active S-boxes (■)'),
        grid('tr-round2', trail.round2, 'Round 2: active S-boxes (■)'),
      ),
    );
  }

  function attack(): void {
    const M = matrixOf(choice());
    const a = assess(M);
    ranFor = stateKey();
    if (a.status !== 'ok') {
      const r = verdict('fail', a.status === 'zero' ? ZERO_REASON : SINGULAR_REASON);
      r.setAttribute('data-verdict', 'refused-singular');
      out.replaceChildren(r);
      return;
    }
    const kind = sbox.value as SboxKind;
    const r = linearAttack(M, kind, ROUNDS, DEFAULT_RNG);
    const b = activeSboxBounds(a.branch.branch);
    const checks: CheckRow[] = [
      { key: 'invertible', ok: a.det !== 0, enforced: true, text: `The matrix is invertible (determinant ${a.det.toString(16).padStart(2, '0')}).` },
      { key: 'mds', ok: a.mds.mds, enforced: true, text: `Every square submatrix is invertible: ${a.mds.examined - a.mds.singular} of ${a.mds.examined}.` },
      { key: 'branch', ok: a.branch.branch === 5, enforced: true, text: `Differential branch number 5, the maximum, by the support/rank method: measured ${a.branch.branch}.` },
      { key: 'linear-branch', ok: a.linear.branch === 5, enforced: true, text: `Linear branch number B(Mᵀ) 5 as well: measured ${a.linear.branch}.` },
      { key: 'agree', ok: a.agree, enforced: true, text: 'The submatrix test and the branch number agree.' },
      { key: 'shiftrows', ok: shiftRowsDiffusionOptimal(), enforced: true, text: 'ShiftRows is diffusion-optimal: each column’s bytes go to four different columns.' },
      { key: 'bound', ok: b.fourRound >= 25 && activeSboxBounds(a.linear.branch).fourRound >= 25, enforced: true, text: `Any four-round differential trail has at least B² = ${b.fourRound} active S-boxes, and any four-round linear trail at least ${activeSboxBounds(a.linear.branch).fourRound} (AES’s figure is 25 for both).` },
    ];
    const allGreen = checks.every((c) => c.ok && c.enforced);
    const v = r.success
      ? allGreen
        ? verdict('alarm', 'OPTIMAL DIFFUSION — AND A LINEAR CIPHER. Every diffusion check passes, and the secret plaintext was recovered without the key.')
        : verdict('alarm', 'A LINEAR CIPHER — the secret plaintext was recovered without the key.')
      : verdict('pass', 'THE LINEAR ATTACK FAILED — with the AES S-box the cipher is not affine, so 129 plaintexts do not determine it. That is one attack failing, not a proof of security.');
    v.setAttribute('data-verdict', r.success ? (allGreen ? 'optimal-and-linear' : 'linear') : 'attack-failed');
    out.replaceChildren(
      h('h3', {}, 'The diffusion checks'),
      checkList('tr-checks', checks, 'The diffusion checks for this matrix'),
      h('h3', {}, 'The attack'),
      h('ol', { class: 'steps', id: 'tr-steps' },
        h('li', { class: 'step' }, h('p', {}, `Fresh random round keys for a ${ROUNDS}-round cipher: AddRoundKey, then ${ROUNDS} × (SubBytes with ${kind === 'aes' ? 'the AES S-box' : 'the identity S-box'}, ShiftRows, your column mixing, AddRoundKey).`)),
        h('li', { class: 'step' }, h('p', {}, 'A secret plaintext is encrypted; the attacker intercepts only the ciphertext: ', h('code', { 'data-field': 'ciphertext' }, r.ciphertext))),
        h('li', { class: 'step' }, h('p', {}, `The attacker asks for the encryptions of 0 and of the 128 one-bit blocks: ${r.queries} chosen plaintexts. If the cipher is affine, E(p) = A·p ⊕ E(0) and those answers are the columns of A. This is the generic reconstruction of an unknown affine map, not the fewest queries possible.`)),
        h('li', { class: 'step' }, h('p', {}, 'Gaussian elimination over GF(2) solves A·p = C ⊕ E(0): ', h('code', { 'data-field': 'recovered' }, r.recovered ?? 'no unique solution — A is singular'))),
        h('li', { class: 'step' }, h('p', {}, 'The page then reveals the secret plaintext: ', h('code', { 'data-field': 'secret' }, r.secret), r.success ? ' ✓ the same' : ' ✕ different')),
      ),
      h('p', { id: 'tr-affine', 'data-holds': String(r.affineSamples.every((s) => s.holds)) }, `Affine test on three random triples a, b, c: E(a) ⊕ E(b) ⊕ E(c) = E(a ⊕ b ⊕ c) held ${r.affineSamples.filter((s) => s.holds).length} of 3 times.`),
      h('p', { id: 'tr-public', 'data-matches': String(r.publicLinearMatches) }, r.publicLinearMatches
        ? 'The keys are not in A. The 128 columns read from the oracle equal the ones the page computes from the public layers alone, with every round key set to zero: the round keys only move the constant E(0). An attacker who knows the layers needs just one query, E(0) — or one known plaintext–ciphertext pair.'
        : 'The 128 columns read from the oracle do not match the zero-key cipher’s: this cipher is not affine, so there is no fixed A to read.'),
      v,
      r.success && allGreen
        ? h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-head' }, 'What an MDS layer does NOT guarantee'), h('p', {}, NEGATIVE_CLAIM), h('p', {}, 'Here the S-box is the identity, so every step is linear and the whole cipher is an affine map: 129 chosen plaintexts and Gaussian elimination decrypt anything, whatever the keys and however many active S-boxes the bound promises. The bound counts S-boxes; it is worth something only when each S-box is far from linear.'), h('p', { class: 'negative-scope' }, 'An activity count alone does not measure the S-box’s differential probabilities or linear correlations, how many trails cluster into one differential or linear hull, the key schedule, or the security of the full cipher.'))
        : '',
      rawData('tr-raw', 'The attack as data', { matrix: M, sbox: kind, rounds: r.rounds, roundKeys: r.roundKeys, secret: r.secret, ciphertext: r.ciphertext, e0: r.e0, recovered: r.recovered, queries: r.queries, success: r.success, reencrypts: r.reencrypts, affineSamples: r.affineSamples, publicLinearMatches: r.publicLinearMatches, branch: a.branch.branch, linearBranch: a.linear.branch, mds: a.mds.mds }),
    );
  }

  function retire(why: string): void {
    if (ranFor === null || ranFor === stateKey()) return;
    ranFor = null;
    out.replaceChildren(evidenceRetired(`${why} The attack shown before ran on a different cipher and was retired. Run it again for this one.`));
  }
  pick.addEventListener('change', () => {
    renderBounds();
    retire('You chose another matrix.');
  });
  sbox.addEventListener('change', () => retire('You changed the S-box.'));
  onCustomChange(() => {
    if (choice() !== 'custom') return;
    renderBounds();
    retire('Your matrix changed in exhibit 04.');
  });
  run.addEventListener('click', attack);

  root.replaceChildren(
    panelIntro(
      'Active S-boxes',
      'A cipher’s mixing layer is linear; its S-boxes are the only part that is not. An attacker following a difference through the rounds pays a price at every S-box the difference passes through — an active S-box — so the designer wants every path to pass through many. The branch number turns into exactly such a guarantee.',
      'Daemen and Rijmen’s theorems, for AES’s round structure: any two-round trail has at least B active S-boxes, and — because ShiftRows sends each column’s bytes to four different columns — any four-round trail at least B². Which B depends on the trail. A differential trail follows differences x → M·x, so its B is B(M), the number exhibit 02 computes; a linear trail follows masks, which go through the transpose (written in the dual basis), so its B is B(Mᵀ). Daemen and Rijmen point out that the two are in general not equal. For MixColumns, which is MDS, both are 5, giving 5 and 25: in their words, “a provable lower bound of 25 active S-boxes in any four-round trail” (EUROCRYPT 2002, p. 108).',
    ),
    h('div', { class: 'controls' }, control('tr-matrix', 'The column mixing', selectWrap(pick), 'The rest of the round is AES’s: SubBytes, ShiftRows, and a round key.')),
    bounds,
    note('caveat', 'These bounds count active S-boxes in one trail. They say nothing about how much each S-box costs an attacker, and nothing about trails combining. The second half of this exhibit shows what happens when the S-box costs nothing.'),
    h('h3', {}, 'Count S-boxes — then make them worthless'),
    h('p', {}, 'Keep MixColumns and swap the AES S-box for the identity. Every diffusion check still passes and the bound still says 25. Then attack the result with nothing but linear algebra.'),
    h('div', { class: 'controls' }, control('tr-sbox', 'The S-box', selectWrap(sbox), 'The AES S-box is FIPS 197’s: the inverse in GF(2⁸) followed by an affine map.'), h('div', { class: 'action-row' }, run)),
    out,
    threatModel({
      attacker: 'A chosen-plaintext attacker who may have 129 blocks of its choice encrypted under the unknown keys.',
      access: 'An encryption oracle for those 129 blocks, and one intercepted ciphertext whose plaintext it wants.',
      trusted: 'The round keys, drawn from crypto.getRandomValues and never shown to the attacker’s code; the cipher’s structure, which is public.',
      success: 'The attacker’s answer equals the secret plaintext.',
      notShown: 'Differential or linear cryptanalysis of a real S-box, the AES key schedule, or any attack on AES itself. A failed attack here proves nothing about security.',
    }),
  );
  renderBounds();
}
