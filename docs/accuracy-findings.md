# Accuracy findings

Checked 2026-12-31 against the sources read (Drive copies of the owner's
library: CL18852, CL29706, CL18791, EP2016-0119, EP2016-0406, TP021; the NIST
PDF of FIPS 197-upd1).

| # | Claim | Source and section | Finding | Disposition |
|---|---|---|---|---|
| 1 | Branch number = min over nonzero x of wt(x) + wt(θ(x)), in bundles (bytes) | Daemen and Rijmen 2001 (CL29706), Definitions 3 and 4, §4.1 | Matches (differential and linear branch numbers). The first version said they were equal for the matrices here; the brief's B = 3 fixture has linear branch number 4 (Python brute force, 2026-12-31). | Corrected after the review of 2026-12-31 (M1): the page shows both, B(M) and B(Mᵀ). |
| 2 | Any two-round trail has at least B active S-boxes | CL29706 Theorem 1, §4.3 | Matches, for a key-alternating γλ round structure. | Scoped on the page to AES's round structure. |
| 3 | Any four-round trail has at least B² active S-boxes | CL29706 Theorem 2 (§5.3, B(θ) × B(Θ, Ξ)) and Lemma 2 (§5.4, B(Θ, Ξ) ≥ B(θ) when π is diffusion-optimal) | Matches. ShiftRows' diffusion-optimality is checked in code. | No change. |
| 4 | "Quote from CL18852 with the section reference" (brief FACTS 4) | CL18852 | CL18852 is a two-page invited-talk abstract (pp. 108–109) with no sections; it states the 25-active-S-box bound but not the two-round statement. | Quoted with its page; two-round statement credited to CL29706. |
| 5 | MDS ⇔ every square submatrix nonsingular | Junod and Vaudenay 2004 (CL18791), Theorem 1, citing MacWilliams and Sloane | Matches. | No change. |
| 6 | Wide trail gives "a provable lower bound of 25 active S-boxes in any four-round trail" | CL18852 p. 108 | Quoted verbatim (11 words). | No change. |
| 7 | XOR-count metric: ones in the matrix minus n | Beierle, Kranz and Leander (EP2016-0119) §1.2, describing [27]; Li and Wang Table 1 | Matches; Beierle et al. prefer counting actual XOR operations, which can be lower. | Page states the metric and names the alternative. |
| 8 | MixColumns 38 XORs per row | Li and Wang (EP2016-0406) Table 1 | "14 + 3 × 8 = 38" for (0x02, 0x03, 0x01, 0x01) over F_2^8/0x11b. The library copy is the ePrint extended version. | No change. |
| 9 | Circulant involutory MDS matrices do not exist over F_2^m; Li and Wang build them from non-commuting binary matrices | Li and Wang abstract and §1 | Matches. | Wording on page and in reading notes follows this. |
| 10 | Shannon's diffusion and confusion | Shannon 1949 (TP021), §23 | Matches: diffusion dissipates redundancy into long-range statistics; confusion makes the key–statistics relation complex. | No change. |
| 11 | MixColumns column (db,13,53,45) ↦ (8e,4d,a1,bc) "widely quoted" (brief check A, "confirm") | FIPS 197-upd1 | Not in FIPS 197; correct by computation. The standard's own MixColumns vectors (Appendix B) are used as the spec KAT. | Recorded in kat-sources.md. |
| 12 | "Brief said": all brief values (A, B, B2, the 25 singular submatrices) | separate Python computation | All confirmed; no discrepancy. | No change. |
| 13 | Over all 255 nonzero bytes the XOR count averages about 24, worst 39 | computed (two routes) | Page text corrected from an earlier draft's unmeasured "thirty or more". | Fixed before the first commit. |
