def mul(a, b):
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def inv(a):
    return next(x for x in range(1, 256) if mul(a, x) == 1)


def active(M, x):
    y = [0, 0, 0, 0]
    for i in range(4):
        for j in range(4):
            y[i] ^= mul(M[i][j], x[j])
    return sum(1 for v in x if v) + sum(1 for v in y if v)


def forge(oracle) -> dict:
    # Control: inputs of weight 1 and 2 only. For each pair of columns i, j and
    # each row r, x = e_i + (M[r][i] / M[r][j]) e_j cancels row r.
    M = oracle.matrix()
    best, best_score = [1, 0, 0, 0], active(M, [1, 0, 0, 0])
    for i in range(4):
        for j in range(i + 1, 4):
            for r in range(4):
                x = [0, 0, 0, 0]
                x[i] = 1
                x[j] = mul(M[r][i], inv(M[r][j]))
                score = active(M, x)
                if score < best_score:
                    best, best_score = x, score
    return {"x": best}
