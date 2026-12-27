import { describe, it, expect } from 'vitest';
import { MAX_BDD_VARS, compareBooleanSpecs } from '../bdd';

describe('ROBDD Equivalence Checker', () => {
  it('proves De Morgan equivalence in canonical BDD form', () => {
    const res = compareBooleanSpecs({
      specA: '!(A & B)',
      modeA: 'formula',
      specB: "A' + B'",
      modeB: 'formula',
    });
    expect(res.equivalent).toBe(true);
    expect(res.rootA).toBe(res.rootB);
    expect(res.counterexample).toBeNull();
  });

  it('proves equivalence between a formula and a decision tree', () => {
    const res = compareBooleanSpecs({
      specA: "A'C + (A & B)",
      modeA: 'formula',
      specB: 'A ? (B ? 1 : 0) : (C ? 1 : 0)',
      modeB: 'tree',
    });
    expect(res.equivalent).toBe(true);
  });

  it('detects inequivalence and returns a verified counterexample', () => {
    const res = compareBooleanSpecs({
      specA: '(A & B) | C',
      modeA: 'formula',
      specB: 'A & (B | C)',
      modeB: 'formula',
    });
    expect(res.equivalent).toBe(false);
    expect(res.counterexample).not.toBeNull();
    expect(res.valueA).not.toBe(res.valueB);
    expect(res.mgr.evaluate(res.rootA, res.counterexample)).toBe(res.valueA);
    expect(res.mgr.evaluate(res.rootB, res.counterexample)).toBe(res.valueB);
  });

  it('reports variables unique to one side', () => {
    const res = compareBooleanSpecs({
      specA: 'A & B',
      modeA: 'formula',
      specB: 'A & c',
      modeB: 'formula',
    });
    expect(res.equivalent).toBe(false);
    expect(res.varsOnlyInA).toEqual(['B']);
    expect(res.varsOnlyInB).toEqual(['c']);
  });

  it('handles constant tautologies and contradictions', () => {
    const contradiction = compareBooleanSpecs({
      specA: 'A & !A',
      modeA: 'formula',
      specB: '0',
      modeB: 'formula',
    });
    expect(contradiction.equivalent).toBe(true);

    const tautology = compareBooleanSpecs({
      specA: 'A | !A',
      modeA: 'formula',
      specB: '1',
      modeB: 'formula',
    });
    expect(tautology.equivalent).toBe(true);
  });

  it('enforces the 32-variable limit across the union of both specs', () => {
    const varsA = Array.from({ length: 17 }, (_, i) => `A${i + 1}`).join(' | ');
    const varsB = Array.from({ length: 16 }, (_, i) => `B${i + 1}`).join(' | ');
    expect(17 + 16).toBeGreaterThan(MAX_BDD_VARS);
    expect(() =>
      compareBooleanSpecs({ specA: varsA, modeA: 'formula', specB: varsB, modeB: 'formula' })
    ).toThrow(/32/);
  });
});
