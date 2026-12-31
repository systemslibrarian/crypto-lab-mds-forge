# Challenge: beat the MDS bound

The Challenge tab and the Python kit run the same game. Each game hands you a
4×4 matrix M over GF(2^8) (AES's field, polynomial 0x11b). Return a nonzero
input x of four bytes. You win when x and M·x together have at most 4 nonzero
bytes — fewer than the 5 an MDS matrix guarantees.

## Game contract

- **One game.** The page draws 32 random bytes with `crypto.getRandomValues`,
  the kit with `secrets.token_bytes`. The first eight distinct bytes, in
  order, are x0..x3 and y0..y3, and M[i][j] = (x_i ⊕ y_j)^-1: a Cauchy
  matrix. Bytes 30 and 31 choose which submatrix to spoil. A draw is rejected,
  and 32 new bytes drawn, unless M is invertible with every entry nonzero
  (and, in `three-by-three`, every 2×2 submatrix invertible). The kit draws
  the same matrix from the same bytes; `python/fixtures/cases.json` pins it.
- **Exercises.**
  - `two-by-two`: one entry is changed so that one 2×2 submatrix is singular.
  - `three-by-three`: one entry is changed so that one 3×3 submatrix is
    singular; every 1×1 and 2×2 submatrix stays invertible.
  - `mds`: the Cauchy matrix itself.
- **The oracle.** `oracle.matrix()` takes no arguments and returns M as four
  rows of four integers from 0 to 255.
- **Answer.** `{"x": [x0, x1, x2, x3]}`, integers from 0 to 255, not all zero.
  The checker computes M·x over GF(2^8) and counts nonzero bytes. You win when
  wt(x) + wt(M·x) ≤ 4.
- **Fail-closed.** An argument to `matrix`, an answer before looking at the
  matrix, a malformed answer, the zero vector, an exception or a time-out
  (4 seconds per game) stops the batch, and the batch gives no success rate.

## Predictions derived before implementation

- `two-by-two`: the singular 2×2 submatrix on rows Z and columns S has a
  kernel vector; on S it gives an input of weight 2 that cancels both rows of
  Z: 2 + 2 = 4. Success 1.
- `three-by-three`: every 1×1 and 2×2 submatrix is invertible, so any input
  of weight 1 or 2 scores at least 5. The singular 3×3 submatrix gives an
  input of weight 3 that cancels three rows: 3 + 1 = 4. Success 1 — but only
  for a program that looks at weight 3.
- `mds`: every square submatrix of a Cauchy matrix is a Cauchy matrix, hence
  invertible (Junod and Vaudenay, Theorem 1: MDS ⇔ every square submatrix
  nonsingular), so the branch number is 5 and no input scores 4. Success 0.
- **Worked program** (for every input support S of size 2, 3, 4 and every
  |S| − 1 rows Z, the maximal minors of M[Z, S] — Cramer's rule — give a
  kernel vector; keep the best): 1, 1, 0.
- **Control** (inputs of weight 1 and 2 only — exhibit 02's short search):
  1, 0, 0. **Starter** (one unit vector): 0, 0, 0.

The unit suite plays all three programs on seeded games; the Python suite
runs them through the separate-process runner and replays the page's own
matrices.

## Negative controls and interpretation

- A broken rule ends the run and is never counted as a loss.
- A win shows that one particular matrix is not MDS. It says nothing about a
  cipher: exhibit 05 shows an MDS layer in a cipher that falls anyway.
- A 0% on `mds` is a theorem, not a sample: no program can do better.

## Further reading

- **Branch numbers and the wide trail.** Daemen and Rijmen, “The Wide Trail Design Strategy,” Cryptography and Coding 2001. [doi:10.1007/3-540-45325-3_20](https://doi.org/10.1007/3-540-45325-3_20)
- **Diffusion and confusion.** Shannon, “Communication Theory of Secrecy Systems,” Bell System Technical Journal, 1949. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x)
- **The standard.** NIST, “Advanced Encryption Standard (AES),” FIPS 197-upd1, 2023. [doi:10.6028/NIST.FIPS.197-upd1](https://doi.org/10.6028/NIST.FIPS.197-upd1)
- **Twenty-five active S-boxes.** Daemen and Rijmen, “AES and the Wide Trail Design Strategy,” EUROCRYPT 2002. [doi:10.1007/3-540-46035-7_7](https://doi.org/10.1007/3-540-46035-7_7)
- **Cheap multiplications.** Beierle, Kranz and Leander, “Lightweight Multiplication in GF(2^n) with Applications to MDS Matrices,” CRYPTO 2016. [doi:10.1007/978-3-662-53018-4_23](https://doi.org/10.1007/978-3-662-53018-4_23)
- **Lightweight circulant MDS.** Li and Wang, “On the Construction of Lightweight Circulant Involutory MDS Matrices,” FSE 2016. [doi:10.1007/978-3-662-52993-5_7](https://doi.org/10.1007/978-3-662-52993-5_7)
- **MDS by submatrices.** Junod and Vaudenay, “Perfect Diffusion Primitives for Block Ciphers,” SAC 2004. [doi:10.1007/978-3-540-30564-4_6](https://doi.org/10.1007/978-3-540-30564-4_6)
