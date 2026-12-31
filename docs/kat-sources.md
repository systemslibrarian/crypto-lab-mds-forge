# Known-answer test sources

Every vector in the tests was copied from its specification or paper, read on
2026-12-31, never from this lab's output.

| Vector | Where it was read | Used in |
|---|---|---|
| GF(2^8): {57} ⊕ {83} = {d4}; the xtime chain {57}•{02} = {ae} … {57}•{80} = {38}; {57}•{13} = {fe} | NIST FIPS 197-upd1 (2023), §4.1 and §4.2 eq. 4.7, from nvlpubs.nist.gov | `src/gf/gf256.ts` self-test (run before any exhibit), `src/mds/mds.test.ts`, the Python kit (`fixtures/cases.json`, `kat.field`) |
| SBox({53}) = {ed}; the full S-box (Table 4, 256 bytes) | FIPS 197-upd1 §5.1.1, Table 4, parsed from the PDF text | `src/kat/fips197-appendix-b.json` (`sbox`); unit and Python tests |
| AES-128 Appendix B trace: input 3243f6a8…0734, key 2b7e1516…4f3c, every state of all 10 rounds, output 3925841d02dc09fbdc118597196a0b32 | FIPS 197-upd1 Appendix B, transcribed by a parser from the PDF text into `src/kat/fips197-appendix-b.json` | Unit: MixColumns on rounds 1–9 (36 columns), SubBytes and ShiftRows on all 10, full encryption; Python kit: MixColumns rounds 1–9 |
| MixColumns matrix circ(02, 03, 01, 01) (eq. 5.7) and InvMixColumns [0e, 09, 0d, 0b] (eq. 5.13) | FIPS 197-upd1 §5.1.3, §5.3.3 | `src/cipher/aes.ts`, `src/mds/catalog.ts`; unit test that their product is the identity |
| MixColumns column (db, 13, 53, 45) ↦ (8e, 4d, a1, bc); e0 ↦ (02, 01, 01, 03) | The brief (check A), "widely quoted": it is not in FIPS 197. Confirmed by a separate Python script before the build | Unit test; claims suite (recomputed with the test's own log-table multiply) |
| The 69 submatrices of MixColumns all nonsingular; branch numbers 2, 3, 4, 5 for the identity and the brief's two fixtures and MixColumns; 1,534-input short search reports 5 for the B = 4 fixture | The brief (checks A, B, B2), each reproduced first by a separate Python script (`/tmp` scratch, not committed) and again in the tests by brute force over all 16,843,009 inputs | `src/mds/mds.test.ts`; claims suite |
| Singular-submatrix counts: identity 54, B = 3 fixture 5, B = 4 fixture 1, circ(01, 01, 00, 00) 25 | The brief states 25 for circ(01,01,00,00); the rest computed by the same separate Python script | Unit test; claims suite (cofactor expansion) |
| Four-round bound 25 for AES | Daemen and Rijmen, EUROCRYPT 2002, p. 108 | Unit test |
| XOR count: MixColumns row 14 + 3 × 8 = 38 | Li and Wang, FSE 2016 (ePrint extended version, library EP2016-0406), Table 1 | Unit test; claims suite |
| XOR counts of {01}, {02}, {03} = 0, 3, 11; all 255 nonzero bytes sum to 6,152, max 39 | Hand derivation of xtime's bit matrix (in the test), and a separate Python count | Unit test |
