# MDS Matrix Forge

**Branch number · MDS over GF(2^8) · AES MixColumns**

Browser-based diffusion-layer bench — AES MixColumns, non-MDS matrices with branch numbers 2, 3 and 4 and a matrix the learner builds side by side, with every square submatrix checked for invertibility over GF(2^8), branch numbers measured, and the active S-box count each layer guarantees

## What It Is

A block cipher's linear layer has one job: spread every change over many bytes. The measure of how well it does is the **branch number** — the smallest number of nonzero ("active") bytes in a nonzero input and its output together (Daemen and Rijmen). For a 4×4 matrix of bytes the best possible is 5, and the matrices that reach it are **MDS**: exactly those whose every square submatrix is invertible (Junod and Vaudenay, Theorem 1). AES's MixColumns, circ(02, 03, 01, 01) over GF(2^8) modulo x^8 + x^4 + x^3 + x + 1 (FIPS 197-upd1 §4.2, §5.1.3), is one. In AES's round structure, Daemen and Rijmen's wide-trail theorems turn branch number B into at least B active S-boxes in any two-round trail and B² in any four-round trail: 5 and 25 for AES.

This lab computes all of it in the page. The GF(2^8) arithmetic is hand-written and checked against every FIPS 197-upd1 worked example before anything runs; MixColumns, ShiftRows and the S-box reproduce the standard's Appendix B trace. Determinants come from Gaussian elimination with pivoting; the branch number from the complete support/rank method (every input weight from 1 to 4), cross-checked on request by brute force over all 16,843,009 inputs up to scale. The wide-trail bounds are the cited theorems applied to the measured branch number — the page does not prove them. Exhibit 05's toy cipher (AES's round structure, independent random round keys, a choice of S-box) is real computation, not AES. **Not production software — a teaching demo.**

## Exhibits

1. **What diffusion means** — change one byte of a column; MixColumns changes all four output bytes, the identity one. The field's FIPS 197 examples and Appendix B's round-1 MixColumns, recomputed.
2. **Branch number, exactly** — try inputs by hand, then the exact branch number by the support/rank method with the minimising support, zero set and witness; the weights-1-and-2 search that reports 5 for a matrix whose branch number is 4; a brute-force cross-check in a worker with a time budget.
3. **Every square submatrix** — all 69 determinants over GF(2^8) with row and column indices and pass/fail; the MDS verdict and the separately computed branch number, which must agree. The singular circ(01, 01, 00, 00) is shown as a teaching example and refused for diffusion claims.
4. **Build your own** — an editable 4×4 grid tested as you type; a non-MDS matrix is explained by its first singular submatrix and the cancelling input built from that submatrix's kernel.
5. **Active S-boxes** — two- and four-round lower bounds, differential from B(M) and linear from B(Mᵀ) (they differ for non-MDS matrices: the binary preset has 2 and 3, the brief's B = 3 fixture 3 and 4), beside AES; a two-round trail that meets the bound; and the negative claim: MixColumns with an identity S-box passes every diffusion check and is decrypted by linear algebra from 129 chosen plaintexts — the generic reconstruction of an affine map, whose linear part the page shows to be the public layers' alone (the keys move only the constant, so one query, E(0), would do for an attacker who knows the layers).
6. **What it costs** — the XOR count of each entry (a stated metric: ones in its 8×8 binary matrix minus 8), each row and the matrix; MixColumns at 38 per row and 152 in all; the bit matrix of any entry.
7. **Challenge** — `def forge(oracle) -> dict:` in Python: find an input with at most 4 active bytes in and out.

## When to Use It

- To see what "optimal diffusion" means, measured rather than asserted.
- To check a 4×4 matrix over GF(2^8) for the MDS property and find its weakest input.
- To see why a search over low-weight inputs is not enough to compute a branch number.
- **Do NOT** read an MDS layer, or a large active-S-box bound, as a security guarantee: exhibit 05.
- **Do NOT** use this page to choose a matrix for a real cipher; it measures one metric and searches nothing.

## Live Demo

https://systemslibrarian.github.io/crypto-lab-mds-forge/

## What Can Go Wrong

A diffusion matrix is optimal (MDS) exactly when every square submatrix is invertible; then any change to k input bytes changes at least 5 − k output bytes, and the wide-trail argument turns that into a guaranteed count of active S-boxes. One singular submatrix and an input confined to its columns cancels in its rows. A search that looks only at inputs of weight 1 and 2 can miss a weight-3 minimum and overstate the branch number. And a guaranteed count of active S-boxes is worth nothing if the S-boxes are linear.

## Real-World Usage

- AES (FIPS 197, 2001; updated 2023) uses MixColumns, an MDS matrix over GF(2^8); Daemen and Rijmen (EUROCRYPT 2002) give its provable lower bound of 25 active S-boxes in any four-round trail. MixColumns is MDS, so its differential and linear branch numbers are both 5; for a non-MDS matrix the differential branch number B(M) and the linear one B(Mᵀ) (masks in the dual basis) can differ, and a bound must say which kind of trail it covers.
- A non-invertible matrix still has a branch number (the zero map's is 1); the page computes it read-only and refuses only to treat such a matrix as a cipher layer.
- Lightweight designs look for MDS matrices with fewer XORs: Li and Wang (FSE 2016) and Beierle, Kranz and Leander (CRYPTO 2016) compare constructions by XOR count, and Li and Wang list MixColumns at 38 XORs per row.

## How to Run Locally

```bash
npm ci
npm run dev          # http://localhost:5173/crypto-lab-mds-forge/
npm test             # unit tests (Vitest)
npm run test:e2e:all # accessibility gate + claims suite (Playwright, builds first)
npm run test:python  # native Python kit and shared fixtures
npm run test:mutations
npm run test:student-mutations
```

## Build & Verify

- **Unit tests (Vitest): 54 tests in 5 files** — from the review of 2026-12-31: the reviewer's binary matrix at differential 2 and linear 3, MDS matrices linear 5, the linear branch number checked by bit-level mask propagation over all 2²⁴ masks of two 3×3 matrices, the brief's B = 3 fixture at linear 4, the affine map independent of the keys, and the zero map's and circ(01, 01, 00, 00)'s branch numbers 1 and 3; and GF(2^8) against every FIPS 197-upd1 worked example, a second multiply on all 65,536 pairs and Table 4's S-box; MixColumns on 36 columns of Appendix B, SubBytes and ShiftRows on all ten rounds and the full AES-128 encryption; InvMixColumns × MixColumns = I; hand-checked determinants (including a zero pivot) and kernels; 69 submatrices with the brief's singular counts; branch numbers 2, 3, 4, 5 (check B), the weight-3 witness of the B = 4 fixture checked with a separate multiply (B2), the short search reporting 5, a brute force over all 16,843,009 inputs agreeing on five matrices, and MDS ⇔ B = 5 on 60 seeded random matrices (check C, fuzzing); the wide-trail bounds 5 and 25; XOR counts 0, 3, 11, 38 per MixColumns row and 152; every fail-closed edge case; the linear attack with each S-box; the Challenge game, its fail-closed paths and its shared fixtures; the reading list; the default RNG.
- **KATs:** FIPS 197-upd1 §4.1, §4.2 (eq. 4.7), §5.1.1 and Table 4, and the Appendix B trace (`src/kat/fips197-appendix-b.json`, parsed from the NIST PDF); the brief's checks A, B, B2 and C; Daemen and Rijmen's 25; Li and Wang's 38. Sources in [docs/kat-sources.md](docs/kat-sources.md).
- **Native Python kit: 15 tests** — its own GF(2^8), S-box and MixColumns against the FIPS vectors; nine of the page's matrices rebuilt from the page's own random draws (three with a rejected first draw); worked, control and starter programs at 1, 1, 0 / 1, 0, 0 / 0; the planted structure; an oracle that offers `matrix` and nothing else in a separate process; caught misuse; answers sent as on the page; async programs; the 4-second limit and the `run_game.py` command. Passes on Python 3.13 and 3.14.
- **Claims suite (Playwright): 23 tests** — seven displayed-claim tests that re-derive the page with code written in the test (a log-table GF(2^8) multiply, cofactor-expansion determinants, a separate low-weight search, a separate toy cipher): both layers of exhibit 01 and Appendix B's round 1, the B = 4 witness and minimum plus the brute force and the retirement of a stale result, all 69 determinants of five matrices, the build exhibit's cancelling input and refusals, the bounds and trail, the negative-claim fixture, and the cost table; the reading section; and fifteen Challenge tests (exact runs of the worked program and the control, fail-closed paths, identity, lifecycle, sharing and four accessibility states).
- **Maintenance controls: 12 tests** on the workflow, pinning and provenance, run before every build.
- **Mutation ledgers: 36 of 36 killed** — 23 in `scripts/mutate.mjs` (six from the review of 2026-12-31: the linear number computed on M, the linear bounds row showing the differential numbers, exhibit 02's linear line showing B(M), the key constant kept in the public columns, the zero map's number computed for the identity, and the universal "still falls" restored; the brief's six: reduction by 0x11d, no pivoting, 2×2 minors only, bits for bytes, bounds from B = 4, weights 1–2 only; plus a singular matrix not flagged, a three-digit entry accepted, 3×3 minors passed, a transposed kernel, a miscounting brute force, a stale result not retired, elimination without back-substitution, a miscosted row, both §4.1d bites and an accessibility bite) and 13 in `mutations/check-student-challenge.mjs` (inverted scorer, target raised to 5, both plants missed, 2×2 minors left singular, a nibble-counting checker, the zero vector, byte 256, sticky failure, an answer before looking, arguments accepted, duplicate bytes, the random source). Evidence in `mutations/observed.json` and `docs/evidence/student-challenge-mutations.json`.
- **Accessibility gate: 4 full-drive tests** — axe-core WCAG 2.1 A/AA, arithmetic and non-text contrast, reflow at 380px, scroll-region and focus oracles over every driven state of all six exhibits and the Challenge, in dark and light.

## Claim-to-evidence table

The full table is in [claims.md](claims.md).

## Negative claim

> An MDS layer guarantees many active S-boxes in a characteristic. It does not make a cipher secure: a design with an MDS layer and a weak S-box, or too few rounds, may remain insecure — the identity-S-box fixture here is a concrete counterexample.

Evidence fixture (exhibit 05): MixColumns with the identity S-box in a 4-round cipher with AES's structure and random round keys. Every diffusion check passes — invertible, 69 of 69 submatrices invertible, branch number 5, the two tests agree, ShiftRows diffusion-optimal, at least 25 active S-boxes in four rounds — and an attacker with 129 chosen plaintexts recovers an intercepted message by Gaussian elimination over GF(2): **OPTIMAL DIFFUSION — AND A LINEAR CIPHER**.

## Notes on the brief

The brief is in [docs/brief.md](docs/brief.md). Decisions are in [docs/decisions.md](docs/decisions.md), the KAT sources in [docs/kat-sources.md](docs/kat-sources.md), the accuracy findings in [docs/accuracy-findings.md](docs/accuracy-findings.md), and the DOI checks in [docs/doi-verification.json](docs/doi-verification.json).

## Performance

Everything but the brute force runs on the main thread in milliseconds: 240 small rank computations for a branch number, 69 determinants for the MDS test. The brute force (16,843,009 inputs, each a few XORs of precomputed columns) runs in a Web Worker with a Stop button and a 30-second budget; an unfinished run reports no result. The linear attack encrypts 129 blocks and solves a 128×128 system over GF(2).

## Non-goals

A search for record-low-XOR matrices; non-square or recursive (serial) MDS layers; hardware synthesis; fields other than GF(2^8) with AES's polynomial (a GF(2^4) selector is marked `// [extension] point` in `src/gf/gf256.ts`, not built); differential or linear cryptanalysis of a real S-box.

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Diffusion and confusion.** C. E. Shannon, “Communication Theory of Secrecy Systems,” Bell System Technical Journal 28(4), 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x). What diffusion means: Names the method of diffusion: the redundancy of a message is dissipated into long-range statistics, so an enemy must study long combinations of letters at once. Section 23 sets it beside confusion. Active S-boxes: Confusion, the other half of the pair: a complex relation between key and ciphertext. An identity S-box removes it, which is what the negative claim shows.
- **The standard.** National Institute of Standards and Technology, “Advanced Encryption Standard (AES),” FIPS 197, November 26, 2001, updated May 9, 2023 (FIPS 197-upd1). [doi:10.6028/NIST.FIPS.197-upd1](https://doi.org/10.6028/NIST.FIPS.197-upd1). What diffusion means: GF(2^8) arithmetic (sections 4.1 to 4.4), MixColumns as multiplication by circ(02, 03, 01, 01) (section 5.1.3), and the Appendix B trace whose round-1 columns this exhibit recomputes. Active S-boxes: The AES S-box (section 5.1.1, Table 4), ShiftRows (section 5.1.2) and the round structure the toy cipher keeps.
- **Branch numbers and the wide trail.** Joan Daemen and Vincent Rijmen, “The Wide Trail Design Strategy,” Cryptography and Coding 2001, LNCS 2260, pp. 222–238. [doi:10.1007/3-540-45325-3_20](https://doi.org/10.1007/3-540-45325-3_20). Branch number, exactly: Defines the differential and linear branch numbers (Definitions 3 and 4, section 4.1): the minimum, over nonzero inputs, of the active bundles before and after the map. Active S-boxes: Theorem 1 (section 4.3): at least B active S-boxes in any two-round trail. Theorem 2 (section 5.3) with Lemma 2 (section 5.4): at least B² in four rounds when the byte transposition is diffusion-optimal. Challenge: The branch number the game asks you to beat: fewer than five active bytes in and out of one column mixing.
- **Twenty-five active S-boxes.** Joan Daemen and Vincent Rijmen, “AES and the Wide Trail Design Strategy,” EUROCRYPT 2002, LNCS 2332, pp. 108–109. [doi:10.1007/3-540-46035-7_7](https://doi.org/10.1007/3-540-46035-7_7). Active S-boxes: States the AES consequence: combining MDS-based diffusion with byte transpositions gives a provable minimum of 25 active S-boxes in every four-round trail.
- **MDS by submatrices.** Pascal Junod and Serge Vaudenay, “Perfect Diffusion Primitives for Block Ciphers,” Selected Areas in Cryptography (SAC 2004), LNCS 3357, pp. 84–99. [doi:10.1007/978-3-540-30564-4_6](https://doi.org/10.1007/978-3-540-30564-4_6). Every square submatrix: Theorem 1, after MacWilliams and Sloane: a matrix is MDS exactly when every square submatrix is nonsingular. The paper then builds efficient 4×4 and 8×8 MDS matrices and checks the AES one. Build your own: The same criterion is the test this exhibit runs as you type, and the reason a failing submatrix hands over a low-weight input. Challenge: Why the planted matrices can be beaten and the Cauchy one cannot: one singular submatrix is enough, and a matrix with none is MDS.
- **Cheap multiplications.** Christof Beierle, Thorsten Kranz and Gregor Leander, “Lightweight Multiplication in GF(2^n) with Applications to MDS Matrices,” CRYPTO 2016, pp. 625–653. [doi:10.1007/978-3-662-53018-4_23](https://doi.org/10.1007/978-3-662-53018-4_23). What it costs: Studies the cost of multiplying by one fixed element, shows how the choice of basis changes it, and argues for counting actual XOR operations rather than ones in the matrix.
- **Lightweight circulant MDS.** Yongqiang Li and Mingsheng Wang, “On the Construction of Lightweight Circulant Involutory MDS Matrices,” FSE 2016, pp. 121–139. [doi:10.1007/978-3-662-52993-5_7](https://doi.org/10.1007/978-3-662-52993-5_7). Build your own: Circulant involutory MDS matrices cannot exist over a finite field such as GF(2^8); built from non-commuting binary matrices instead, they can, and one circuit then serves encryption and decryption. What it costs: Table 1 counts XORs as ones in the binary matrix minus its size and lists MixColumns at 14 + 3 × 8 = 38 per row, beside lighter circulant and Hadamard constructions.

<!-- END GENERATED FURTHER READING -->

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Code & Design Atlas](https://systemslibrarian.github.io/crypto-lab-code-design-atlas/)
- [AES Anatomy](https://systemslibrarian.github.io/crypto-lab-aes-anatomy/)
- [Lightweight Bench](https://systemslibrarian.github.io/crypto-lab-lightweight-bench/)
- [Biham Lens](https://systemslibrarian.github.io/crypto-lab-biham-lens/)
- [Feistel Forge](https://systemslibrarian.github.io/crypto-lab-feistel-forge/)

<!-- END GENERATED RELATED DEMOS -->

## Challenge and Python kit

The final tab uses the shared Challenge component and self-hosted Pyodide. Your Python `forge(oracle)` calls `oracle.matrix()` and returns `{"x": [x0, x1, x2, x3]}`. You win when x and M·x together have at most 4 nonzero bytes.

- **One singular 2×2 submatrix:** a weight-2 input wins — success 1 (the weights-1-and-2 control also wins).
- **One singular 3×3 submatrix, every 2×2 invertible:** only a weight-3 input wins — success 1 for the worked program, 0 for the control.
- **A Cauchy matrix (MDS):** success 0, by theorem.

Download `mds-forge-python-kit.zip` from the panel for `oracle.py`, `run_game.py`, the starter, worked solutions, shared fixtures and native tests. The contract and derivations are in [docs/attack-challenge.md](docs/attack-challenge.md).

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
