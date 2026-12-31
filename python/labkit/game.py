"""Native mirror of the MDS Forge Challenge: beat the MDS bound.

Each game draws a 4x4 matrix M over GF(2^8) (FIPS 197's field, polynomial
0x11b) exactly as the page does (src/challenge/mds-game.ts), from the same
bytes: the first eight distinct bytes of a 32-byte draw are x0..x3, y0..y3 and
M[i][j] = (x_i ^ y_j)^-1, a Cauchy matrix; bytes 30 and 31 choose the
submatrix an exercise spoils; a draw that breaks the rules is rejected and 32
new bytes drawn. The GF(2^8) arithmetic and the determinants here are written
separately from the page's. python/fixtures/cases.json holds the page's draws
and matrices; the tests rebuild every one.

You win when your nonzero x has wt(x) + wt(M.x) <= 4.
"""

import secrets
from itertools import combinations

DRAW_BYTES = 32
MAX_DRAWS = 64
TARGET = 4
EXERCISES = {"two-by-two": 2, "three-by-three": 3, "mds": 0}
PAIRS = [list(c) for c in combinations(range(4), 2)]
TRIPLES = [list(c) for c in combinations(range(4), 3)]

# The same refusal texts as the page (src/challenge/mds-game.ts).
ARGS_MESSAGE = "matrix takes no arguments."
RETURN_MESSAGE = 'Return {"x": [x0, x1, x2, x3]}: four whole numbers from 0 to 255, not all zero.'
FIRST_MESSAGE = "Look at the matrix first: call oracle.matrix()."
CLOSED_MESSAGE = "This game is already closed."


class GameError(Exception):
    """A fail-closed game contract violation."""


def gf_mul(a, b):
    """Multiply in GF(2^8) modulo x^8 + x^4 + x^3 + x + 1, by a log-free table-free loop."""
    product = 0
    for bit in range(8):
        if (b >> bit) & 1:
            product ^= a << bit
    for bit in range(14, 7, -1):  # reduce degree 14..8
        if (product >> bit) & 1:
            product ^= 0x11B << (bit - 8)
    return product


def gf_inv(a):
    if a == 0:
        raise ZeroDivisionError("{00} has no inverse")
    result, base, e = 1, a, 254
    while e:
        if e & 1:
            result = gf_mul(result, base)
        base = gf_mul(base, base)
        e >>= 1
    return result


def det(m):
    """Determinant over GF(2^8) by cofactor expansion along the first row (signs vanish)."""
    n = len(m)
    if n == 1:
        return m[0][0]
    total = 0
    for j in range(n):
        if m[0][j]:
            minor = [row[:j] + row[j + 1:] for row in m[1:]]
            total ^= gf_mul(m[0][j], det(minor))
    return total


def sub(M, rows, cols):
    return [[M[r][c] for c in cols] for r in rows]


def apply(M, x):
    out = []
    for row in M:
        acc = 0
        for m, v in zip(row, x):
            acc ^= gf_mul(m, v)
        out.append(acc)
    return out


def weight(v):
    return sum(1 for b in v if b)


def score(M, x):
    return weight(x) + weight(apply(M, x))


def matrix_from_draw(exercise, data):
    """One attempt; None when the draw is rejected. The page's rules, line by line."""
    distinct = []
    for b in data:
        if b not in distinct and len(distinct) < 8:
            distinct.append(b)
    if len(distinct) < 8:
        return None
    xs, ys = distinct[:4], distinct[4:8]
    M = [[gf_inv(x ^ y) for y in ys] for x in xs]
    plant = EXERCISES[exercise]
    if plant == 2:
        r1, r2 = PAIRS[data[30] % 6]
        c1, c2 = PAIRS[data[31] % 6]
        M[r2][c2] = gf_mul(gf_mul(M[r1][c2], M[r2][c1]), gf_inv(M[r1][c1]))
    elif plant == 3:
        R, C = TRIPLES[data[30] % 4], TRIPLES[data[31] % 4]
        r, c = R[2], C[2]
        M[r][c] = 0
        d0 = det(sub(M, R, C))
        a = det(sub(M, R[:2], C[:2]))
        if a == 0:
            return None
        M[r][c] = gf_mul(d0, gf_inv(a))
    if det(M) == 0 or any(v == 0 for row in M for v in row):
        return None
    if plant == 3 and any(det(sub(M, R, C)) == 0 for R in PAIRS for C in PAIRS):
        return None
    return M


def draw_matrix(exercise, random_bytes):
    for _ in range(MAX_DRAWS):
        data = random_bytes(DRAW_BYTES)
        if not isinstance(data, (bytes, bytearray)) or len(data) != DRAW_BYTES:
            raise GameError("Random source returned an invalid byte string.")
        M = matrix_from_draw(exercise, bytes(data))
        if M is not None:
            return M
    raise GameError(f"No matrix accepted in {MAX_DRAWS} draws.")


def _is_answer(x):
    return (
        type(x) is list
        and len(x) == 4
        and all(type(v) is int and 0 <= v <= 255 for v in x)
        and any(x)
    )


class MdsGame:
    """One game with a sticky-failure oracle.

    Your program never receives this object: run_game.py gives it an oracle
    with the method matrix and nothing else, as the page does.
    """

    def __init__(self, exercise="two-by-two", random_bytes=None):
        if exercise not in EXERCISES:
            raise GameError("Unknown construction.")
        self._exercise = exercise
        self._matrix = draw_matrix(exercise, random_bytes or secrets.token_bytes)
        self._looked = False
        self._closed = False
        self._failure = None
        self.last_score = None

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED_MESSAGE)

    def matrix(self, argument=None):
        """matrix() -> the 4x4 matrix as four rows of bytes."""
        self._check_open()
        if argument is not None and argument != []:
            self._fail(GameError(ARGS_MESSAGE))
        self._looked = True
        return [list(row) for row in self._matrix]

    def finish(self, answer):
        """Score once: True when wt(x) + wt(M.x) <= 4."""
        self._check_open()
        if not self._looked:
            self._fail(GameError(FIRST_MESSAGE))
        x = answer.get("x") if type(answer) is dict and set(answer) == {"x"} else None
        if not _is_answer(x):
            self._fail(GameError(RETURN_MESSAGE))
        self._closed = True
        self.last_score = score(self._matrix, x)
        return self.last_score <= TARGET
