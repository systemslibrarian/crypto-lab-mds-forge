# Build brief — crypto-lab-mds-forge

Written 23 November 2026; revised the same day after an external review (corrections are built into the text). Paste this whole file to the coding agent, or save it as `brief.md` in the new
repo. It is self-contained apart from `_MASTER-TEMPLATE.md`, which must be in the repo root (or
readable at `audits/_MASTER-TEMPLATE.md` in the crypto-lab catalog repo).

> **STATUS: READY — build after the PRE-FLIGHT checks and the items marked "confirm".**

**Where this lab came from.** The owner's Master Catalog (Google Sheet "00 - Master Catalog - All
Crypto Papers") was matched against all 264 Crypto Lab labs on 23 November 2026. 42 papers in the
owner's library matched no existing lab well and were grouped automatically under
"Proposed: MDS Matrix Forge" (see the catalog's **Proposed New Labs** tab and the packet file
"CL packets - Proposed new labs"). That grouping is loose. Build from the canonical sources below,
not from the whole group.

**Using the owner's papers.** The sources below are in the Master Catalog with Paper IDs, DOIs and
Google Drive links; your session has Drive access — read them there to fill gaps and to confirm
every fact this brief tells you to confirm. Some copies are paywalled or institution-licensed:
use what you learn from them, cite them by title and DOI, quote at most a sentence where exact
wording matters, and never copy text, figures, tables or the PDFs themselves into the repo or the
README. Figures and tables from the papers may be recreated from the underlying concepts and the
lab's own computed data, in the lab's own design. Do not trace or replicate a paper's figure
layout, labels, or styling. Sources marked "not in the library" must be obtained from the
publisher; if you cannot reach one, say so in your report and do not reconstruct its content from
memory.

---

## KICKOFF (read this first)

Build a new Crypto Lab browser demo (Vite + TypeScript, static site, no backend) in the
repository **`crypto-lab-mds-forge`**.

Read `_MASTER-TEMPLATE.md` in full and treat it as the BINDING spec for build, teaching, look,
accessibility, README and deploy. If `audits/kickoff.md` has been given to you, it governs how you
work inside this repo. This brief supplies only the demo-specific facts and the acceptance checks.
Where the template and this brief disagree on build/teach/look/a11y, the template wins. Where this
brief states cryptographic facts, check them against the cited primary source and by computation;
if you find one wrong, do not silently deviate: write "Brief said X; that is wrong because Y
(source or computation)" in your report and build the correct thing.

Build to every standard in the template, in its order: §1 Build, §3 Look, §2 Teach,
§4 Accessibility (including §4.1a setup rules, §4.1b claims suite, §4.1c mutation discipline run
from a script, §4.1d negative claim, §4.1e zero-test guard), §5 README, §6 Deploy with §6.1 and §6.2.

Hard rules (from the template; repeated because they are the ones that get broken): real
computation only, never a canned or simulated verdict; honest scoping in the page and the README;
do NOT weaken a gate to get a green run; if something cannot pass honestly, leave it failing and
say so. Do not touch the shared catalog files. Copy the top bar from an existing lab. Copy the
accessibility gate and `claims.spec.ts` shape from `crypto-lab-schnorr-forge` and rewrite every
lab-specific passage. Tests are written from the expected outcomes in this brief and the cited
sources, never from your own implementation's output; a mutation must break the mechanism behind a
verdict, not the flag that displays it.

When done, report: one-line summary with the test count; the mutation ledger (each mutation,
killed or not); every "confirm" item below with what the source actually says; confirmation that
grouping / auto-merge / PR gate / workflow_dispatch are all present; and the card metadata listed
at the end of this brief.

---

## BATCH-WIDE REQUIREMENTS (apply to every lab in this batch)

1. **Claim-to-evidence table** in the README and in a `claims.md`: claim | execution mode (computed / simulated model / text only) | evidence (test name) | source (section/page) | interpretation limit.
2. **Split the tests:** deterministic correctness; source KATs; property tests; statistical demonstrations. Only the first three gate CI. Statistical results are displayed with N and a 95% confidence interval and never used as flaky pass/fail cut-offs.
3. **Randomness:** the UI uses `crypto.getRandomValues`; tests inject a deterministic seeded RNG through an interface. Test seeding must never leak into the shipped default (a test asserts the default RNG is the cryptographic one).
4. **Exact encodings:** state the byte encoding of every hash/HMAC input, transcript, group element, integer and domain-separation label, in the code comments and the README.
5. **Independent oracle:** every "brief author's computation" is reproduced by a concrete independent route — a published vector, a second algorithm, an algebraic invariant, or a separately written reference in the test — and is never the only oracle.
6. **Boundaries:** subgroup/on-curve checks, canonical encodings, strict parsing and domain-separated transcript hashes wherever group elements, signatures or ciphertexts cross a module boundary.
7. **Threat-model line on every attack exhibit:** attacker inputs, oracle access, trusted components, success event, and what the exhibit does not establish.
8. **Units:** report trials, queries, samples and operations as separate, named quantities.
9. **No stochastic ordering assertions** ("A must be lower than B") unless a theorem guarantees them; use fixed fixtures or estimates with uncertainty.
10. **Wording:** never "secure" from a browser trial. Use "passed this check", "observed in this experiment", or "no distinguisher found within this budget". A timeout is "not completed within the budget".
11. **Figures:** may be recreated from the papers' concepts and the lab's own computed data, in the lab's own design; never trace a paper's layout, labels or styling.

---

## NEW DEMO BRIEF

- Repo name:         crypto-lab-mds-forge
- Short name (H1):   MDS Matrix Forge
- Subtitle:          Branch number · MDS over GF(2^8) · AES MixColumns
- One-liner:         Browser-based diffusion-layer bench — AES MixColumns, non-MDS matrices with branch numbers 2, 3 and 4 and a matrix the learner builds side by side, with every square submatrix checked for invertibility over GF(2^8), branch numbers measured, and the active S-box count each layer guarantees
- Concept to teach:  A diffusion matrix is optimal (MDS) exactly when every square submatrix is invertible; then any change to k input bytes changes at least 5−k output bytes, and the wide-trail argument turns that into a guaranteed count of active S-boxes.
- Primitives/spec:   FIPS 197 MixColumns; J. Daemen, V. Rijmen, "AES and the Wide Trail Design Strategy" (library CL18852); lightweight MDS constructions in the library (EP2016-0119, EP2016-0406, CL18791).
- Accent (--accent): #51d147   (assigned centrally for this batch of 25 to differ from every accent recorded in the crypto-lab corpus on 23 November 2026; confirm against the live catalog and neighbouring cards)
- Favicon emoji:     🧱
- In scope:          see SCOPE below
- Non-goals:         see SCOPE below

GitHub "About" line: use the one-liner above.

---

## PRE-FLIGHT (verify, do not assume)

1. Confirm the repository name is free under `systemslibrarian` and no catalog card is titled
   "MDS Matrix Forge".
2. In the catalog repo, search `CATALOG.md`, `corpus/labs.jsonl` and the lab READMEs for
   `MDS`, `branch number`, `MixColumns`, `diffusion layer`, `wide trail`. If an existing lab already teaches this lab's core
   mechanism, STOP and report which lab and which panel — do not build a duplicate.
3. Labs the brief author expects to be neighbours (link the ones that exist under Related Demos,
   and do not re-teach what they already teach):
   - AES Anatomy (`crypto-lab-aes-anatomy`)
   - Feistel Forge (`crypto-lab-feistel-forge`)
   - Lightweight Bench (`crypto-lab-lightweight-bench`)
   - Iron Serpent (`crypto-lab-iron-serpent`)
   - Biham Lens (`crypto-lab-biham-lens`)
4. Playwright port: ask the catalog tool (`node tools/port-sync.js` in the catalog repo). If you
   cannot reach the catalog repo, stop and ask the owner for a port. Never 4173.

---

## SOURCES AND WHAT EACH IS FOR

In the owner's Master Catalog (rows marked "intake (new)" were supplied on 23 November 2026 and sit in the Drive folder "04 - Upload New Papers Here" until catalogued):

| Paper ID | Title | Year | Venue | DOI | Copy |
|---|---|---|---|---|---|
| CL18852 | AES and the Wide Trail Design Strategy | 2002 | — | 10.1007/3-540-46035-7_7 | [Drive](https://doi.org/10.1007/3-540-46035-7_7) |
| EP2016-0119 | Lightweight Multiplication in GF(2^n) with Applications to MDS Matrices | 2016 | Advances in Cryptology – CRYPTO 2016 | 10.1007/978-3-662-53018-4_23 | [Drive](https://drive.google.com/file/d/14JH7CtvwmQsRm6sh2j3rO9ky_Dqno7w3/view?usp=drivesdk) |
| EP2016-0406 | On the Construction of Lightweight Circulant Involutory MDS Matrices | 2016 | Fast Software Encryption | 10.1007/978-3-662-52993-5_7 | [Drive](https://drive.google.com/file/d/1pZ3s6z2DdWdgP6idPdnQiV0p187AiHjf/view?usp=drivesdk) |
| CL18791 | Perfect Diffusion Primitives for Block Ciphers Building Efficient MDS Matrices | 2005 | — | 10.1007/978-3-540-30564-4_6 | [Drive](https://doi.org/10.1007/978-3-540-30564-4_6) |

Not in the library (obtain from the publisher; cite by title, authors, venue, year):
- Daemen & Rijmen, The Design of Rijndael (book; the wide-trail bound in full)

---

## FACTS (write tests from these, not from your code)

1. **Branch number** of a linear map θ on 4 bytes: B(θ) = min over nonzero x of wt(x) + wt(θ(x)), weights in bytes. The maximum is 5; maps reaching it are MDS.
1a. **Exact computation (complete, feasible):** B(M) = min over nonempty input supports S ⊆ {0..3} and output zero-sets Z ⊆ {0..3} such that the submatrix M[Z, S] has rank < |S| (a nonzero x supported in S with (Mx)_Z = 0 exists) of |S| + 4 − |Z|. This covers inputs of every weight 1–4. Searching only weights 1 and 2 is NOT exact: a weight-3 input can set the minimum (check B2).
2. **MDS criterion:** a square matrix over a field is MDS iff every square submatrix is nonsingular.
3. **AES MixColumns** is circ(02, 03, 01, 01) over GF(2^8) mod 0x11B; it is MDS.
4. **Wide-trail consequence** (Daemen–Rijmen), scoped to the AES round structure (ShiftRows + MixColumns with branch number 5, and the round boundaries as stated in the source): any two-round trail has at least 5 active S-boxes; any four-round trail at least 25. This is not a property of an arbitrary 4×4 matrix on its own. Quote from CL18852 with the section reference before displaying.

---

## SCOPE

In scope, as exhibits in this order:

1. **What diffusion means.** Plain intro, one byte changed in, how many change out.
2. **Branch number, exactly.** The learner flips input bytes and sees output bytes change; then the lab computes B(M) exactly by the support/rank method in FACTS 1a and shows the minimising input (support, output zeros, witness vector).
3. **Submatrix test.** All 69 square submatrices of a 4×4 matrix, each determinant computed over GF(2^8), listed with pass/fail.
4. **Build your own.** An editable 4×4 matrix; the test runs live; non-MDS cells explained by the failing submatrix.
5. **Active S-boxes.** Two- and four-round lower bounds derived from the branch number, shown beside AES.
6. **Cost panel.** XOR count of multiplying by each entry (a stated metric), and why lightweight designs chase cheap MDS matrices.

Non-goals (say so on the page and in the README): search for record-low-XOR matrices; non-square or recursive MDS layers (named); hardware synthesis.

---

## SECURITY / CORRECTNESS INVARIANTS

1. GF(2^8) arithmetic passes FIPS 197 §4.2 examples before anything runs.
2. Branch number is computed by the complete support/rank method (all input weights), never inferred from the MDS test; the two are reported separately and must agree.
3. A singular matrix is flagged as non-invertible before any diffusion claim is shown.

If an invariant conflicts with a feature, the invariant wins.

---

## ARCHITECTURE

`gf/gf256.ts`, `linalg/det.ts`, `mds/submatrices.ts`, `mds/branch.ts`, `src/ui/`. Pure modules with no DOM under `src/`, UI under `src/ui/`, long runs in a cancellable
worker with a time budget ("not finished within the budget" is never reported as a result).

---

## UI AND VISUAL SEMANTICS

Follow §3. Matrix grid editable by keyboard; submatrix list as a table with row/column indices; pass/fail with icon + text. State is never carried by colour alone (icon + text + colour); layout stacks
below 640px; plain-language "what is this / why it matters" intro before any number or hex.

---

## EDGE CASES (each fails closed and teaches via its message)

- Zero matrix or singular matrix: refused as a cipher layer (no bounds, cost comparison or attack), reason shown; its branch number is still computed and shown read-only (review M3, 2026-12-31).
- Entries outside 0x00–0xff: refused.
- Identity matrix: branch number 2, page explains why.
- A singular matrix such as circ(01,01,00,00) (rows sum to zero in characteristic 2): flagged non-invertible; its 25 singular submatrices may be shown as a teaching example, but no diffusion claim is made.

---

## EXTENSION SEAMS (shape now, do not build)

Field selector (GF(2^4) for lightweight ciphers) behind `// [extension] point`. Mark each with `// [extension] point` and name it on the page as "not built here".

---

## ACCEPTANCE CHECKS — expected outcomes, derived independently of any implementation

Values marked "brief author's computation" were computed in Python from the definitions stated
here; reproduce them with your own code. Any value labelled "confirm" must be checked against the
named source before it becomes a test.

**A. MixColumns:** the 69 square submatrices of circ(02,03,01,01) are all nonsingular (0 failures); column (db,13,53,45) maps to (8e,4d,a1,bc); e0 = (01,00,00,00) maps to (02,01,01,03); B = 5. (Brief author's Python; the column vector is the widely quoted MixColumns example — confirm.)
**B. Deterministic branch-number fixtures (rows as hex, GF(2^8) mod 0x11B; brief author's computation with the support/rank method):**
- Identity: B = 2.
- `e9 9e dd 4b / 00 6d 85 63 / 00 52 1e 0c / 98 fd 5e 6a` (invertible): B = 3.
- `b4 d3 66 d9 / 23 88 25 80 / 5a 31 4d 1e / 68 db 16 1b` (invertible): B = 4, while a search over input weights 1 and 2 only reports 5. This fixture is the reason the exact method is required.
- MixColumns: B = 5.
**B2.** For the B = 4 fixture, the test finds an explicit weight-3 input x with wt(Mx) = 1 from the rank-deficient submatrix it identified, and checks Mx directly.
**C. Agreement:** for every fixture, and for optional seeded random invertible matrices, "MDS by submatrices" ⇔ "B = 5". Random matrices are fuzzing, not the gate.
**C2. Added after the outside review of 2026-12-31 (docs/review-2026-12-31.md), values from a separate Python brute force over all 16,843,009 projective inputs:** the matrix with rows 1100 / 1010 / 1110 / 1001 has differential branch number B(M) = 2 (witness e4) and linear branch number B(Mᵀ) = 3; the B = 3 fixture has B(Mᵀ) = 4; the B = 4 fixture 4 and 4; MixColumns 5 and 5. Linear trails are bounded by B(Mᵀ), differential trails by B(M). The zero map has branch number 1 and circ(01, 01, 00, 00) has 3 (shown read-only; neither is a cipher layer). With the identity S-box, E_K(p) ⊕ E_K(0) equals the zero-key encryption of p for every key.
**D. Mutations:** (1) GF multiplication reduces by 0x11D; (2) determinant/rank skips pivoting; (3) only 2×2 minors tested; (4) branch number counts bits instead of bytes; (5) active S-box bound uses branch number 4; (6) branch search limited to weights 1–2 (killed by the B = 4 fixture).
**E. Fail-closed named tests:** each EDGE CASE; invariant 3.

---

## NEGATIVE CLAIM (§4.1d)

Claim, scoped to the construction on the page: **"An MDS layer guarantees many active S-boxes in a characteristic. It does not make a cipher secure: a design with an MDS layer and a weak S-box, or too few rounds, may remain insecure — the identity-S-box fixture here is a concrete counterexample."**

Evidence fixture: Exhibit 5 with MixColumns paired with the identity S-box toggle: MDS check green, branch number 5 green, and `OPTIMAL DIFFUSION — AND A LINEAR CIPHER` with the negative claim visible (the whole cipher is then linear and breakable by linear algebra; say so).

The three §4.1d assertions go in `e2e/claims.spec.ts`. Bite tests: delete the negative-claim text
and assertion 3 must fail; break a check inside the fixture and assertion 2 must fail.

---

## README NOTES

Follow §5. "What It Is" names the exact primitives, the security model, what is real vs modelled,
and "not production software — a teaching demo". "When to Use It" includes at least one "do NOT".
"What Can Go Wrong" is the concept line. "Real-World Usage": only what a cited primary source
states, with dates. "Build & Verify": test count, the KATs above, the mutation ledger summary, and
the a11y gate. Credit papers by title, authors and DOI, linking publisher pages, never PDF copies.
Credit Daemen–Rijmen; Build & Verify lists checks A–C.

---

## CARD METADATA TO REPORT BACK (for the catalog session; do not edit the catalog yourself)

Title: MDS Matrix Forge. Subtitle as above. Suggested category: ENCRYPTION (cipher design). Suggested level:
advanced. Chips: only what the source actually implements. Accent #51d147. After the
lab is live, the catalog session should rerun the Master Catalog lab match so the "Proposed:
MDS Matrix Forge" papers move to this lab.

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
