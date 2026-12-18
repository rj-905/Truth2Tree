import { describe, it, expect } from 'vitest';
import { processTruthTable, generateVariableNames, rowBitsToIndex } from './core';
import { generateCanonicalSOP } from './sop_implementation';
import { generateCanonicalPOS } from './pos_implementation';
import { generateSimplifiedSOP, generateSimplifiedPOS } from './simplified';

describe('Boolean Logic Engine', () => {
  it('computes minterms from actual input bits even when rows are out of order', () => {
    const rows = [
      [1, 1, 1], // minterm 3
      [0, 0, 0], // maxterm 0
      [1, 0, 1], // minterm 2
      [0, 1, 0], // maxterm 1
    ];
    const result = processTruthTable({ rows, headers: ['A', 'B', 'y'] });
    expect(result.minterms).toEqual([2, 3]);
    expect(result.maxterms).toEqual([0, 1]);
    expect(generateSimplifiedSOP({ ...result, maxInputs: 2 })).toBe('A');
  });

  it('supports don’t-care (X) outputs during minimization', () => {
    const rows = [
      [0, 0, 0],
      [0, 1, 1],
      [1, 0, 'X'],
      [1, 1, 1],
    ];
    const result = processTruthTable({ rows, headers: ['A', 'B', 'y'] });
    expect(result.minterms).toEqual([1, 3]);
    expect(result.dontCares).toEqual([2]);
    expect(generateSimplifiedSOP({ ...result, maxInputs: 2 })).toBe('B');
  });

  it('supports multi-output truth tables via outputColIndex', () => {
    // Half adder: A, B -> Sum (col 2), Carry (col 3)
    const rows = [
      [0, 0, 0, 0],
      [0, 1, 1, 0],
      [1, 0, 1, 0],
      [1, 1, 0, 1],
    ];
    const sumRes = processTruthTable({ rows, headers: ['A', 'B', 'S', 'C'], numInputs: 2, outputColIndex: 2 });
    const carryRes = processTruthTable({ rows, headers: ['A', 'B', 'S', 'C'], numInputs: 2, outputColIndex: 3 });

    expect(generateCanonicalSOP({ ...sumRes, maxInputs: 2 })).toBe("A'B + AB'");
    expect(generateSimplifiedSOP({ ...carryRes, maxInputs: 2 })).toBe('AB');
  });

  it('finds exact minimum cover on cyclic prime implicant tables (Petrick’s method)', () => {
    // Cyclic 3-var function: m(0, 1, 3, 4, 6, 7) has 6 PIs, minimum cover is 3 PIs (not 4)
    const minterms = [0, 1, 3, 4, 6, 7];
    const simplified = generateSimplifiedSOP({
      headers: ['A', 'B', 'C', 'y'],
      minterms,
      maxInputs: 3,
    });
    expect(simplified.split(' + ').length).toBe(3);
  });

  it('handles canonical POS and constant 0 / 1 edge cases', () => {
    expect(generateCanonicalPOS({ headers: ['A', 'B', 'y'], maxterms: [1, 2], maxInputs: 2 })).toBe("(A+B')(A'+B)");
    expect(generateSimplifiedSOP({ headers: ['A', 'B', 'y'], minterms: [], maxInputs: 2 })).toBe('0');
    expect(generateSimplifiedPOS({ headers: ['A', 'B', 'y'], maxterms: [], maxInputs: 2 })).toBe('1');
  });

  it('generates variable names and converts bit arrays cleanly', () => {
    expect(generateVariableNames(3)).toEqual(['A', 'B', 'C']);
    expect(rowBitsToIndex([1, 0, 1, 0])).toBe(10);
  });
});
