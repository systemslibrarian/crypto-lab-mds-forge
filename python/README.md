# MDS Matrix Forge — Python kit

Beat the MDS bound in plain Python: find a nonzero input x of four bytes with
at most 4 active bytes in x and M·x together.

```bash
python run_game.py starters/matrix.py --exercise two-by-two
python run_game.py solutions/worked.py --exercise three-by-three --trials 64
python -m unittest discover -s tests -v
```

Your program defines `def forge(oracle) -> dict:`. It calls `oracle.matrix()`
for the 4×4 matrix over GF(2^8) (four rows of four integers from 0 to 255) and
returns `{"x": [x0, x1, x2, x3]}`, four integers from 0 to 255, not all zero.
You win when wt(x) + wt(M·x) ≤ 4, counting nonzero bytes.

As on the page, your program runs in a separate Python process. It receives an
oracle with the method `matrix` and nothing else. An argument to `matrix`, an
answer before looking, a malformed answer, an exception or more than 4 seconds
ends the whole run.

## Exercises

- `two-by-two`: one 2×2 submatrix is singular.
- `three-by-three`: one 3×3 submatrix is singular; every 1×1 and 2×2 is not.
- `mds`: a Cauchy matrix — every square submatrix invertible.

## Files

- `labkit/game.py` — the game. It draws each matrix from 32 random bytes by
  the page's rules, with GF(2^8) arithmetic and determinants written
  separately from the page's.
- `fixtures/cases.json` — FIPS 197-upd1 vectors (field examples, the S-box
  table, Appendix B's MixColumns states) and nine games the page drew: the
  draws, the matrix, and each program's answer. The tests rebuild every
  matrix from its draws.
- `starters/matrix.py` — one unit vector: never a win.
- `solutions/worked.py` — kernel vectors from maximal minors over every
  support: success 1, 1, 0.
- `solutions/control.py` — inputs of weight 1 and 2 only: success 1, 0, 0.
