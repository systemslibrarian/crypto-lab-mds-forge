def mul(a, b):
    # GF(2^8) multiplication, reduced by x^8 + x^4 + x^3 + x + 1 (FIPS 197).
    r = 0
    while b:
        if b & 1:
            r ^= a
        a = ((a << 1) ^ 0x11B) if a & 0x80 else (a << 1)
        b >>= 1
    return r


def forge(oracle) -> dict:
    # M[i][j]: the 4x4 matrix as a list of four rows of byte values 0..255.
    M = oracle.matrix()
    # TODO: find a nonzero x with (active bytes of x) + (active bytes of M·x) <= 4.
    # Output byte i of M·x is the XOR over j of mul(M[i][j], x[j]).
    # A single byte in reaches all four outputs here, so this guess scores 5.
    return {"x": [1, 0, 0, 0]}
