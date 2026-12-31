/**
 * Shared browser/Python fixtures: games the page drew (every 32-byte draw the
 * generator consumed, and the matrix it kept), with the answers of the worked
 * program, the control and the starter and whether each won; and known-answer
 * vectors copied from FIPS 197-upd1 (never from this lab's output). The Python
 * kit rebuilds each matrix from the same draws with its own GF(2^8) code and
 * replays the programs.
 * Regenerate with WRITE_FIXTURES=1 npx vitest run src/challenge/fixtures.test.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import fips from '../kat/fips197-appendix-b.json';
import { EXERCISES, createMdsGame, type ExerciseId } from './mds-game';
import { control, starter, worked } from './strategies';
import { seededBytes } from '../testing/seeded';

const FILE = resolve('python/fixtures/cases.json');
const hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
type Strategy = typeof worked;
/** Seeds 148 and 6, 88 make the generator reject a first draw, so the kit's rejection rule is replayed too. */
const SEEDS: Record<ExerciseId, number[]> = { 'two-by-two': [21, 22, 148], 'three-by-three': [21, 6, 88], mds: [21, 22, 23] };

async function record(id: ExerciseId, seed: number, strategy: Strategy) {
  const draws: string[] = [];
  const source = seededBytes(seed);
  const game = await createMdsGame(id, { randomBytes: (n) => { const b = source(n); draws.push(hex(b)); return b; } });
  let matrix: number[][] = [];
  const oracle = { matrix: async () => { matrix = (await game.oracles.matrix([])) as unknown as number[][]; return matrix; } };
  const answer = await strategy(oracle);
  const won = (await game.finish(answer)).won;
  return { draws, matrix, answer: answer.x, won };
}

describe('shared browser/Python fixtures', () => {
  it('cases.json: matrices the page drew, the draws behind them, each program’s answer and the outcome; FIPS 197 vectors', async () => {
    const kat = {
      field: [['57', '02', 'ae'], ['57', '04', '47'], ['57', '08', '8e'], ['57', '10', '07'], ['57', '20', '0e'], ['57', '40', '1c'], ['57', '80', '38'], ['57', '13', 'fe']],
      sbox: fips.sbox,
      mixColumns: fips.rounds.slice(0, 9).map((r) => ({ round: r.round, in: r.afterShiftRows, out: r.afterMixColumns })),
    };
    if (process.env.WRITE_FIXTURES) {
      const cases = [];
      for (const id of Object.keys(EXERCISES) as ExerciseId[]) {
        for (const seed of SEEDS[id]) {
          const w = await record(id, seed, worked);
          const c = await record(id, seed, control);
          const s = await record(id, seed, starter);
          cases.push({ exercise: id, seed, draws: w.draws, matrix: w.matrix, worked: { answer: w.answer, won: w.won }, control: { answer: c.answer, won: c.won }, starter: { answer: s.answer, won: s.won } });
        }
      }
      writeFileSync(FILE, `${JSON.stringify({ kat, cases }, null, 1)}\n`);
    }
    const data = JSON.parse(readFileSync(FILE, 'utf8'));
    expect(data.kat).toEqual(kat);
    expect(data.cases).toHaveLength(9);
    expect(data.cases.filter((c: { draws: string[] }) => c.draws.length > 1)).toHaveLength(3);
    for (const c of data.cases) {
      // Replaying each case's draws through the page's generator gives the recorded matrix and answers.
      const again = await record(c.exercise, c.seed, worked);
      expect(again.matrix).toEqual(c.matrix);
      expect(again.draws).toEqual(c.draws);
      expect(again.answer).toEqual(c.worked.answer);
    }
    expect(data.cases.map((c: { worked: { won: boolean } }) => c.worked.won)).toEqual([true, true, true, true, true, true, false, false, false]);
    expect(data.cases.map((c: { control: { won: boolean } }) => c.control.won)).toEqual([true, true, true, false, false, false, false, false, false]);
    expect(data.cases.every((c: { starter: { won: boolean } }) => !c.starter.won)).toBe(true);
  });
});
