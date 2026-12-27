import { describe, it, expect } from 'vitest';
import { minimizeQuineMccluskey, minimizeQuineMccluskeyWithTrace } from '../simplified';

describe('Quine-McCluskey Step-by-Step Trace', () => {
  it('captures grouping rounds, prime implicants, and EPIs on a 3-var function', () => {
    const res = minimizeQuineMccluskeyWithTrace({
      headers: ['A', 'B', 'C', 'y'],
      terms: [1, 3, 5, 7], // simplifies to C
      maxInputs: 3,
      isPOS: false,
    });

    expect(res.expression).toBe('C');
    expect(res.selectedImplicants).toEqual(['--1']);
    expect(res.trace.rounds.length).toBeGreaterThanOrEqual(3);
    expect(res.trace.essentialPIs).toHaveLength(1);
    expect(res.trace.essentialPIs[0].pattern).toBe('--1');
    expect(res.trace.petrick).toBeNull();
  });

  it('records Petrick method clauses for a cyclic prime implicant chart', () => {
    const res = minimizeQuineMccluskeyWithTrace({
      headers: ['A', 'B', 'C', 'y'],
      terms: [0, 1, 3, 4, 6, 7],
      maxInputs: 3,
      isPOS: false,
    });

    expect(res.selectedImplicants).toHaveLength(3);
    expect(res.trace.essentialPIs).toHaveLength(0);
    expect(res.trace.petrick).not.toBeNull();
    expect(res.trace.petrick.usedFallback).toBe(false);
    expect(res.trace.petrick.clauses).toHaveLength(6);
  });

  it('keeps minimizeQuineMccluskey backward compatible', () => {
    const plain = minimizeQuineMccluskey({
      headers: ['A', 'B', 'y'],
      terms: [0, 2],
      maxInputs: 2,
      isPOS: true,
    });
    expect(plain).toBe('(B)');
  });
});
