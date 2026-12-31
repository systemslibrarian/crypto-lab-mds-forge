# Claims and their evidence — MDS Matrix Forge

Every claim the page makes, how it is produced, the test that pins it, the source, and how far it can be read.

| Claim | Execution mode | Evidence (test name) | Source | Interpretation limit |
|---|---|---|---|---|
| GF(2^8) arithmetic passes every FIPS 197-upd1 worked example before any exhibit runs | computed | unit `passes every FIPS 197-upd1 worked example…`; claims `diffusion: both layers recomputed…` | FIPS 197-upd1 §4.1, §4.2 | Field and polynomial of AES only |
| MixColumns, ShiftRows, the S-box and AES-128 reproduce FIPS 197 Appendix B | computed | unit `MixColumns maps every ShiftRows state…`, `AES-128 encrypts the Appendix B input…` | FIPS 197-upd1 Appendix B, Table 4 | — |
| One changed input byte changes all four MixColumns output bytes and one identity output byte | computed | claims `diffusion: both layers recomputed outside the page…` | FIPS 197-upd1 §5.1.3 | One layer, one column |
| Branch numbers: identity 2, the brief's fixtures 3 and 4, MixColumns 5, by the support/rank method over every input weight | computed | unit `identity 2, B=3 fixture 3…`, `brute force over all 16,843,009 inputs…`; claims `branch number: the witness recomputed…` | Daemen and Rijmen 2001, Def. 3 | 4×4 matrices over GF(2^8) |
| A search of weights 1 and 2 only reports 5 for the B = 4 fixture | computed | unit `searching only weights 1 and 2 reports 5…`; claims (separate search) | the brief, check B2 | — |
| MDS ⇔ all 69 square submatrices invertible; the two tests agree | computed | unit `MixColumns: 69 square submatrices…`, `check C…`; claims `every submatrix: all 69 determinants recomputed…` | Junod and Vaudenay 2004, Thm 1 | — |
| A non-MDS matrix's first singular submatrix yields an input that cancels in its rows | computed | claims `build your own: the failing submatrix’s input cancels…` | Junod and Vaudenay 2004 | — |
| Singular and zero matrices are refused for diffusion metrics; entries outside 00–ff refused | computed (fail-closed) | unit `the zero matrix is refused…`, `circ(01,01,00,00) is flagged…`, `entries outside 00–ff…`; claims build and minors tests | the brief, edge cases | — |
| Two rounds ≥ B, four rounds ≥ B² active S-boxes; 5 and 25 for AES | computed from the measured B; theorem cited | unit `MixColumns: at least 5 active S-boxes…`; claims `wide-trail bounds…` | Daemen and Rijmen 2001 Thm 1, 2, Lemma 2; 2002 p. 108 | AES's round structure only; the page does not prove the theorems |
| XOR count per entry and row; MixColumns 38 per row, 152 in all | computed (stated metric) | unit `MixColumns: 14 + 3 × 8 = 38…`; claims `cost: every entry’s XOR count recomputed…` | Li and Wang 2016, Table 1 | A metric on paper, not gates |
| Challenge: worked 1, 1, 0; control 1, 0, 0; starter 0; the kit rebuilds the page's matrices from the same draws | computed | unit `the worked program wins exactly as predicted…`, fixtures; Python `test_the_page_matrices_rebuilt_from_its_draws`, `test_worked_control_and_starter_win_exactly_as_predicted`; claims `the worked Python program wins exactly as predicted…` | Junod and Vaudenay 2004 | Matrices drawn by the stated rule |
| Negative claim | computed | claims `the negative claim: MixColumns with an identity S-box passes every diffusion check and is decrypted without the key` | Shannon 1949 (confusion); Daemen and Rijmen 2001 | See below |

## Negative claim (§4.1d)

> An MDS layer guarantees many active S-boxes in a characteristic. It does not make a cipher secure: a design with an MDS layer and a weak S-box, or too few rounds, still falls.

Fixture: exhibit 05, MixColumns, identity S-box, "Encrypt 129 chosen plaintexts and decrypt by linear algebra". Every check is enforced and green, the secret plaintext is recovered, and the statement is on screen. Bites: `scripts/mutate.mjs` M15 (text removed) and M16 (a check switched off).
