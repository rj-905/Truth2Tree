import { describe, it, expect } from 'vitest';
import { processTruthTable, generateVariableNames } from '../core';

describe('Variable Auto-assignment', () => {
  it('should generate variables A, B, C for 3 inputs', () => {
    const names = generateVariableNames(3);
    expect(names).toEqual(['A', 'B', 'C']);
  });

  it('should generate A..Z, Aa..Af for 32 inputs', () => {
    const names = generateVariableNames(32);
    expect(names[0]).toBe('A');
    expect(names[25]).toBe('Z');
    expect(names[26]).toBe('Aa');
    expect(names[31]).toBe('Af');
  });
});

describe('Truth Table Processing', () => {
  it('should extract minterms and maxterms from rows', () => {
    // 2-input AND gate
    const rows = [
      [0, 0, 0],
      [0, 1, 0],
      [1, 0, 0],
      [1, 1, 1]
    ];
    
    // Assume 2 inputs, 1 output. Headers might be undefined.
    const result = processTruthTable({ rows });
    
    // Row indices:
    // 00 -> index 0 (0)
    // 01 -> index 1 (1)
    // 10 -> index 2 (2)
    // 11 -> index 3 (3)
    // Minterms: rows where output (last element) is 1
    // Maxterms: rows where output is 0
    expect(result.minterms).toEqual([3]);
    expect(result.maxterms).toEqual([0, 1, 2]);
    expect(result.headers).toEqual(['A', 'B', 'y']); // Should auto-assign if missing
  });

  it('should preserve provided headers if present', () => {
    const rows = [
      [0, 1]
    ];
    const headers = ['X', 'Z'];
    
    const result = processTruthTable({ rows, headers });
    
    expect(result.headers).toEqual(['X', 'Z']);
  });
});
