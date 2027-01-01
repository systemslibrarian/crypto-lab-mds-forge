# Check: the linear branch number (DR Def. 4, masks propagating as w = A^t u at the bit level,
# Daemen–Govaerts–Vandewalle eq. 23) equals the byte branch number of M^T over GF(2^8).
import numpy as np, random
def gmul(a,b):
    r=0
    while b:
        if b&1: r^=a
        a<<=1
        if a&0x100: a^=0x11b
        b>>=1
    return r
MUL=np.array([[gmul(a,b) for b in range(256)] for a in range(256)],dtype=np.uint8)
n=3
def bytebranch(M):
    best=99
    for lead in range(n):
        rest=n-lead-1
        tail=np.indices((256,)*rest).reshape(rest,-1).T.astype(np.uint8) if rest else np.zeros((1,0),np.uint8)
        X=np.zeros((tail.shape[0],n),np.uint8); X[:,lead]=1; X[:,lead+1:]=tail
        Y=np.zeros_like(X)
        for i in range(n):
            acc=np.zeros(X.shape[0],np.uint8)
            for j in range(n): acc^=MUL[M[i][j]][X[:,j]]
            Y[:,i]=acc
        best=min(best,int(((X!=0).sum(1)+(Y!=0).sum(1)).min()))
    return best
def bitmatrix(M):
    # A[8i+r, 8j+s] = bit r of (M[i][j] * 2^s): y = A x on bits (polynomial basis)
    A=np.zeros((8*n,8*n),np.uint8)
    for i in range(n):
        for j in range(n):
            for s in range(8):
                v=gmul(M[i][j],1<<s)
                for r in range(8): A[8*i+r,8*j+s]=(v>>r)&1
    return A
def bitlinear(M):
    At=bitmatrix(M).T  # input mask w = A^t u
    # all u in GF(2)^24 as integers; compute w = At u by XOR of columns
    cols=[int(sum(int(At[r,c])<<r for r in range(8*n))) for c in range(8*n)]
    N=1<<(8*n)
    u=np.arange(N,dtype=np.uint32)
    w=np.zeros(N,np.uint32)
    for c in range(8*n): w^=np.where((u>>c)&1,np.uint32(cols[c]),np.uint32(0))
    def bw(v): return sum((((v>>(8*k))&0xff)!=0).astype(np.int32) for k in range(n))
    tot=bw(u)+bw(w); tot[0]=99
    return int(tot.min())
random.seed(5)
found=0
for t in range(400):
    M=[[random.choice([0,1,2,3,1,1]) for _ in range(n)] for _ in range(n)]
    MT=[list(r) for r in zip(*M)]
    bd,bt=bytebranch(M),bytebranch(MT)
    if bd!=bt:
        bl=bitlinear(M)
        print('M',M,'B(M)=',bd,'B(M^T)=',bt,'bit-level linear B=',bl)
        assert bl==bt
        found+=1
        if found==3: break
print('checked',found,'matrices with B(M) != B(M^T)')
