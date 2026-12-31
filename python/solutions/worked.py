def mul(a, b):
    # GF(2^8) multiplication, reduced by x^8 + x^4 + x^3 + x + 1 (FIPS 197).
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def det2(a, b, c, d):
    return mul(a, d) ^ mul(b, c)


def det3(m):
    return (mul(m[0][0], det2(m[1][1], m[1][2], m[2][1], m[2][2]))
            ^ mul(m[0][1], det2(m[1][0], m[1][2], m[2][0], m[2][2]))
            ^ mul(m[0][2], det2(m[1][0], m[1][1], m[2][0], m[2][1])))


def combos(n, k, start=0):
    if k == 0:
        return [[]]
    return [[i] + rest for i in range(start, n) for rest in combos(n, k - 1, i + 1)]


def active(M, x):
    y = [0, 0, 0, 0]
    for i in range(4):
        for j in range(4):
            y[i] ^= mul(M[i][j], x[j])
    return sum(1 for v in x if v) + sum(1 for v in y if v)


def forge(oracle) -> dict:
    M = oracle.matrix()
    best, best_score = [1, 0, 0, 0], active(M, [1, 0, 0, 0])
    # For every input support S and every |S| - 1 output rows Z, the maximal
    # minors of M[Z, S] form a vector that M sends to zero on the rows Z
    # (Cramer's rule; in characteristic 2 every sign is +).
    for k in (2, 3, 4):
        for S in combos(4, k):
            for Z in combos(4, k - 1):
                x = [0, 0, 0, 0]
                for i, col in enumerate(S):
                    cols = [c for c in S if c != col]
                    m = [[M[r][c] for c in cols] for r in Z]
                    x[col] = m[0][0] if k == 2 else det2(m[0][0], m[0][1], m[1][0], m[1][1]) if k == 3 else det3(m)
                if any(x):
                    score = active(M, x)
                    if score < best_score:
                        best, best_score = x, score
    return {"x": best}
