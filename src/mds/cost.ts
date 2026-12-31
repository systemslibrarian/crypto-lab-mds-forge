/**
 * The cost panel's metric, stated: the XOR count of an entry c is the number of
 * ones in the 8×8 binary matrix of x ↦ c • x, minus 8 (the count Li and Wang,
 * FSE 2016, Table 1 use; Beierle, Kranz and Leander, CRYPTO 2016, §1.2,
 * describe it and argue for counting actual XOR operations instead). A row
 * with k nonzero entries also needs 8·(k − 1) XORs to add its k products. For
 * MixColumns a row costs 0 + 0 + 3 + 11 + 3 × 8 = 38, Li and Wang's
 * "14 + 3 × 8 = 38", and the matrix 4 × 38 = 152.
 */
import { xorCount } from '../gf/gf256';
import type { Matrix } from '../linalg/det';

export interface RowCost { readonly entries: readonly number[]; readonly entryXors: number; readonly combineXors: number; readonly total: number }
export interface MatrixCost { readonly rows: readonly RowCost[]; readonly total: number }

export function rowCost(row: readonly number[]): RowCost {
  const entries = row.map(xorCount);
  const entryXors = entries.reduce((a, b) => a + b, 0);
  const nonzero = row.filter((v) => v !== 0).length;
  const combineXors = 8 * Math.max(0, nonzero - 1);
  return { entries, entryXors, combineXors, total: entryXors + combineXors };
}

export function matrixCost(M: Matrix): MatrixCost {
  const rows = M.map(rowCost);
  return { rows, total: rows.reduce((a, r) => a + r.total, 0) };
}
