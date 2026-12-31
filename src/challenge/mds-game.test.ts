import { describe, expect, it, vi } from 'vitest';
import { ARGS_MESSAGE, CLOSED_MESSAGE, DRAW_BYTES, EXERCISES, FIRST_MESSAGE, RETURN_MESSAGE, TARGET, createMdsGame, drawMatrix, matrixFromDraw, score, type ExerciseId } from './mds-game';
import { control, starter, worked } from './strategies';
import { branchNumber } from '../mds/branch';
import { mdsTest } from '../mds/submatrices';
import { seededBytes } from '../testing/seeded';

const fixed = (seed: number) => ({ randomBytes: seededBytes(seed) });
async function play(id: ExerciseId, strategy: typeof worked, seed: number): Promise<boolean> {
  const game = await createMdsGame(id, fixed(seed));
  return (await game.finish(await strategy(game.oracles as never))).won;
}
const IDS = Object.keys(EXERCISES) as ExerciseId[];

describe('The MDS Forge Challenge', () => {
  it('the worked program wins exactly as predicted: two-by-two 1, three-by-three 1, mds 0', async () => {
    const expected: Record<ExerciseId, boolean> = { 'two-by-two': true, 'three-by-three': true, mds: false };
    for (const id of IDS) for (const seed of [1, 2, 3, 4, 5, 6]) expect(await play(id, worked, seed), `${id} ${seed}`).toBe(expected[id]);
  });

  it('the control (weights 1 and 2 only) wins two-by-two and nothing else; the starter never wins', async () => {
    const expected: Record<ExerciseId, boolean> = { 'two-by-two': true, 'three-by-three': false, mds: false };
    for (const id of IDS) for (const seed of [7, 8, 9]) {
      expect(await play(id, control, seed), `${id} ${seed}`).toBe(expected[id]);
      expect(await play(id, starter, seed), `${id} ${seed}`).toBe(false);
    }
  });

  it('the matrices: branch number 4 for the planted exercises, 5 (MDS) for the Cauchy one, always invertible with nonzero entries', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const two = drawMatrix('two-by-two', seededBytes(seed));
      const three = drawMatrix('three-by-three', seededBytes(seed));
      const cauchy = drawMatrix('mds', seededBytes(seed));
      for (const M of [two, three, cauchy]) expect(M.flat().every((v) => v > 0 && v < 256)).toBe(true);
      expect(branchNumber(two).branch).toBe(4);
      expect(branchNumber(three).branch).toBe(4);
      expect(branchNumber(three).support).toHaveLength(3);
      expect(mdsTest(three).bySize[1].singular).toBe(0);
      expect(mdsTest(cauchy).mds).toBe(true);
      expect(branchNumber(cauchy).branch).toBe(5);
    }
  });

  it('the checker counts bytes, not bits: a weight-2 input that zeroes two rows scores exactly 4', () => {
    const M = [[1, 1, 3, 4], [2, 2, 5, 6], [7, 8, 9, 10], [11, 12, 13, 14]];
    expect(score(M, [1, 1, 0, 0])).toBe(4);
    expect(score(M, [0xff, 0, 0, 0])).toBe(5);
    // Column 0 times {10}: (10, 20, 70, b0) — every byte active, every low nibble zero.
    expect(score(M, [0x10, 0, 0, 0])).toBe(5);
    expect(TARGET).toBe(4);
  });

  it('fails closed: arguments to matrix, an answer first, malformed answers, the zero vector, sticky failure, a closed game', async () => {
    for (const bad of [1, [1], 'x', { a: 1 }]) {
      const g = await createMdsGame('two-by-two', fixed(1));
      await expect(g.oracles.matrix(bad)).rejects.toThrow(ARGS_MESSAGE);
      await expect(g.oracles.matrix([])).rejects.toThrow(ARGS_MESSAGE);
    }
    const ok = await createMdsGame('two-by-two', fixed(1));
    await expect(ok.oracles.matrix(undefined)).resolves.toBeTruthy();
    await expect(ok.oracles.matrix([])).resolves.toBeTruthy();
    const early = await createMdsGame('mds', fixed(1));
    await expect(early.finish({ x: [1, 0, 0, 0] })).rejects.toThrow(FIRST_MESSAGE);
    for (const bad of [{ x: [0, 0, 0, 0] }, { x: [1, 2, 3] }, { x: [1, 2, 3, 256] }, { x: [1, 2, 3, -1] }, { x: [1.5, 0, 0, 0] }, { x: ['1', 0, 0, 0] }, { y: [1, 0, 0, 0] }, { x: [1, 0, 0, 0], y: 1 }, null, 5]) {
      const g = await createMdsGame('mds', fixed(1));
      await g.oracles.matrix([]);
      await expect(g.finish(bad as never), JSON.stringify(bad)).rejects.toThrow(RETURN_MESSAGE);
    }
    const done = await createMdsGame('mds', fixed(1));
    await done.oracles.matrix([]);
    await done.finish({ x: [1, 0, 0, 0] });
    await expect(done.oracles.matrix([])).rejects.toThrow(CLOSED_MESSAGE);
  });

  it('draws 32 random bytes per attempt, rejects a draw with fewer than eight distinct bytes, and refuses a bad random source', async () => {
    const sizes: number[] = [];
    await createMdsGame('mds', { randomBytes: (n) => { sizes.push(n); return seededBytes(3)(n); } });
    expect(sizes.every((n) => n === DRAW_BYTES)).toBe(true);
    // Eight equal bytes are one distinct byte: the draw is rejected, not used (x_i ⊕ y_j = 0 has no inverse).
    let repeated: unknown = 'threw';
    try {
      repeated = matrixFromDraw('mds', new Uint8Array(32).fill(7));
    } catch {
      /* recorded as 'threw' */
    }
    expect(repeated).toBeNull();
    await expect(createMdsGame('mds', { randomBytes: () => new Uint8Array(3) })).rejects.toThrow('invalid byte string');
    await expect(createMdsGame('mds', { randomBytes: (n) => new Uint8Array(n) })).rejects.toThrow('No matrix accepted');
    const spy = vi.spyOn(crypto, 'getRandomValues');
    await createMdsGame('mds');
    expect(spy).toHaveBeenCalled();
    expect((spy.mock.calls[0][0] as Uint8Array).length).toBe(DRAW_BYTES);
    spy.mockRestore();
  });
});
