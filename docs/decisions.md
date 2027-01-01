# Decisions

Choices made while building MDS Matrix Forge, with the reason for each. The
brief (docs/brief.md) is binding on what to build; these record how.

## Pre-flight

- **No duplicate.** `/tmp/hub/CATALOG.md` (catalog clone, 2026-12-31) was
  searched for MDS, branch number, MixColumns, diffusion layer and wide trail.
  AES Anatomy's "Move and mix" exhibit steps ShiftRows and MixColumns, checks
  ShiftRows' column dispersion and reports the four-round bound from the
  theorem; it does not compute branch numbers or submatrix determinants.
  Code & Design Atlas (shipped the same day, not yet in CATALOG.md) has a short
  MDS section in its exhibit 06: MixColumns' 69 minors as one count and a
  weight-1-and-2 search against an all-ones matrix. This lab goes further
  (every determinant listed, every input weight, any matrix, the bounds, the
  cost) and links Code & Design Atlas at the point of overlap (exhibit 03) and
  in Related demos.
- **Port 4774**, assigned by the coordinating session (the brief's
  `port-sync` step is the catalog session's).
- **Accent #51d147** as the brief assigns; no other accent in the catalog clone
  matches it. Light-audit variant #1f7a17 (3.41:1 against the bar #0b1512,
  white text on it 5.45:1).

## The mathematics

- **Exact branch number.** The support/rank method of FACTS 1a: every nonempty
  input support S (15) against every output zero set Z (16), 240 pairs, rank
  by Gaussian elimination with pivoting. The minimising pair's kernel vector is
  the witness, and wt(witness) + wt(M·witness) is measured and must equal the
  minimum; the page shows both.
- **Brute force as a second route.** 16,843,009 inputs (weights 1–4, first
  active byte fixed to {01}) in a Web Worker with a Stop button and a 30-second
  budget; an unfinished run says "NOT FINISHED WITHIN THE BUDGET" and reports
  nothing. In practice it takes well under a second. It is the only long run,
  so it is the only one in a worker.
- **Short search shown on purpose.** Weights 1 and 2 only (1,534 inputs up to
  scale), beside the exact result, because the brief's B = 4 fixture is where
  it fails.
- **Wide-trail bounds.** Two rounds ≥ B (Theorem 1, §4.3) and four rounds ≥
  B·B (Theorem 2, §5.3, with Lemma 2, §5.4, because ShiftRows is
  diffusion-optimal, checked in code) from "The Wide Trail Design Strategy"
  (CL29706). The brief asked for a quote from CL18852 with a section reference;
  CL18852 is a two-page abstract with no sections, so the page quotes it with
  its page number (p. 108) and takes the two-round statement from CL29706. An
  eight-round column (2B²) is shown as two four-round blocks.
- **The negative-claim fixture** (brief §4.1d) is exhibit 05: MixColumns with
  the identity S-box in a 4-round toy cipher with AES's structure and
  independent random round keys. To make "breakable by linear algebra" a
  computed result and not a sentence, the page runs the attack: 129 chosen
  plaintexts (0 and the 128 unit blocks) give the affine map — the generic
  reconstruction, not a minimum: the linear part comes from the public layers
  alone (the keys move only the constant), which the page checks on every run,
  so an attacker who knows the layers needs only E(0) — and Gaussian
  elimination over GF(2) decrypts an intercepted ciphertext; the secret is
  then revealed and compared. With the AES S-box the same attack fails (shown
  as one attack failing, not as security).
- **XOR count, stated.** Ones in the 8×8 binary matrix minus 8, plus 8·(k − 1)
  per row with k nonzero entries — the metric of Li and Wang's Table 1 (which
  gives MixColumns 14 + 3 × 8 = 38 per row). Beierle, Kranz and Leander's
  different metric (actual XOR operations) is named, not computed.
- **Field.** GF(2^8) mod 0x11b only; the GF(2^4) selector is marked
  `// [extension] point` in `src/gf/gf256.ts` and named on the page as not
  built.

## The Challenge (kind Build, level Advanced)

- Win condition: a nonzero x with wt(x) + wt(M·x) ≤ 4 — beat the MDS bound.
- Matrices are Cauchy matrices (always MDS) with one entry changed to make one
  2×2 or one 3×3 submatrix singular, so the exact best success is 1, 1, 0 by
  construction and by theorem; the 3×3 exercise also keeps every 2×2
  submatrix invertible so that a weight-1-and-2 search (the control) loses.
- Draws are fixed byte by byte (32 bytes per attempt, rejection rules
  stated), so the Python kit rebuilds the page's matrices from the same bytes
  with its own GF(2^8) arithmetic and its own determinants.
- The shared component requires JavaScript sources; the Challenge is
  Python-only, so those fields carry a one-line comment saying so.

## Not done

- *The Design of Rijndael* (named by the brief, not in the library) was not
  obtained; nothing is taken from it.
- The repository About line is not set from this session (the proxy refuses
  repository-settings writes); it is reported for the owner.
