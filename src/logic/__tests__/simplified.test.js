import { describe, it, expect } from 'vitest';
import { generateSimplifiedSOP, generateSimplifiedPOS } from '../simplified';

describe('Simplified SOP (Quine-McCluskey)', () => {
  it('should simplify 2-variable expression', () => {
    // A, B. Minterms at 01 (1) and 11 (3) => B
    const headers = ['A', 'B', 'y'];
    const minterms = [1, 3];
    const expr = generateSimplifiedSOP({ headers, minterms, maxInputs: 2 });
    expect(expr).toBe("B");
  });

  it('should handle all 1s (tautology)', () => {
    const headers = ['A', 'B', 'y'];
    const minterms = [0, 1, 2, 3];
    const expr = generateSimplifiedSOP({ headers, minterms, maxInputs: 2 });
    expect(expr).toBe("1");
  });

  it('should handle all 0s (contradiction)', () => {
    const headers = ['A', 'B', 'y'];
    const minterms = [];
    const expr = generateSimplifiedSOP({ headers, minterms, maxInputs: 2 });
    expect(expr).toBe("0");
  });
});

describe('Simplified POS (Quine-McCluskey)', () => {
  it('should simplify 2-variable expression', () => {
    // A, B. Maxterms at 00 (0) and 10 (2) => B
    const headers = ['A', 'B', 'y'];
    const maxterms = [0, 2];
    const expr = generateSimplifiedPOS({ headers, maxterms, maxInputs: 2 });
    expect(expr).toBe("(B)");
  });

  it('should handle all 1s (contradiction in POS is maxterm covering all)', () => {
    const headers = ['A', 'B', 'y'];
    const maxterms = [0, 1, 2, 3];
    const expr = generateSimplifiedPOS({ headers, maxterms, maxInputs: 2 });
    expect(expr).toBe("0");
  });

  it('should handle all 0s (tautology in POS is no maxterms)', () => {
    const headers = ['A', 'B', 'y'];
    const maxterms = [];
    const expr = generateSimplifiedPOS({ headers, maxterms, maxInputs: 2 });
    expect(expr).toBe("1");
  });
});
