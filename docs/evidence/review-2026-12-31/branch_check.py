# Independent brute force for review finding M1 (not the lab's code).
import numpy as np, itertools
def gmul(a,b):
    r=0
    while b:
        if b&1: r^=a
        a<<=1
        if a&0x100: a^=0x11b
        b>>=1
    return r
MUL=np.array([[gmul(a,b) for b in range(256)] for a in range(256)],dtype=np.uint8)
def branch(M):
    # projective representatives: first nonzero coordinate = 1 (weights are scale invariant)
    best=99; witness=None
    n=4
    for lead in range(n):
        rest=n-lead-1
        tail=np.indices((256,)*rest).reshape(rest,-1).T.astype(np.uint8) if rest else np.zeros((1,0),np.uint8)
        X=np.zeros((tail.shape[0],n),np.uint8); X[:,lead]=1; X[:,lead+1:]=tail
        Y=np.zeros_like(X)
        for i in range(n):
            acc=np.zeros(X.shape[0],np.uint8)
            for j in range(n):
                acc^=MUL[M[i][j]][X[:,j]]
            Y[:,i]=acc
        w=(X!=0).sum(1)+(Y!=0).sum(1)
        k=int(w.argmin())
        if w[k]<best: best=int(w[k]); witness=X[k].tolist()
    return best,witness
R=[[1,1,0,0],[1,0,1,0],[1,1,1,0],[1,0,0,1]]
RT=[list(r) for r in zip(*R)]
AES=[[2,3,1,1],[1,2,3,1],[1,1,2,3],[3,1,1,2]]
AEST=[list(r) for r in zip(*AES)]
B3=[[0xe9,0x9e,0xdd,0x4b],[0x00,0x6d,0x85,0x63],[0x00,0x52,0x1e,0x0c],[0x98,0xfd,0x5e,0x6a]]
B4=[[0xb4,0xd3,0x66,0xd9],[0x23,0x88,0x25,0x80],[0x5a,0x31,0x4d,0x1e],[0x68,0xdb,0x16,0x1b]]
T=lambda M:[list(r) for r in zip(*M)]
for name,M in [('R',R),('R^T',RT),('AES',AES),('AES^T',AEST),('b3',B3),('b3^T',T(B3)),('b4',B4),('b4^T',T(B4))]:
    print(name, branch(M))
# determinant of R over GF(2) (binary entries): invertible?
A=np.array(R)%2
def rank2(A):
    A=A.copy()%2; r=0
    for c in range(A.shape[1]):
        p=[i for i in range(r,A.shape[0]) if A[i,c]]
        if not p: continue
        A[[r,p[0]]]=A[[p[0],r]]
        for i in range(A.shape[0]):
            if i!=r and A[i,c]: A[i]^=A[r]
        r+=1
    return r
print('rank over GF(2)', rank2(A))
# Dual basis check: for every c, the transpose of x -> c*x (polynomial basis, bit matrix)
# equals G * Mc * G^-1 with G the trace Gram matrix: i.e. Tr(u*(c*a)) = Tr((c*u)*a).
def bits(x): return np.array([(x>>i)&1 for i in range(8)],np.uint8)
def tr(x):
    t=x; s=x
    for _ in range(7): t=gmul(t,t); s^=t
    return s&1
ok=all(tr(gmul(u,gmul(c,a)))==tr(gmul(gmul(c,u),a)) for c in range(256) for u in [1,2,4,8,16,32,64,128] for a in [1,2,4,8,16,32,64,128])
print('trace form symmetric: Tr(u*(c*a)) = Tr((c*u)*a) on bases:', ok)
G=np.array([[tr(gmul(1<<i,1<<j)) for j in range(8)] for i in range(8)],np.uint8)
print('trace Gram matrix rank', rank2(G))
