import { describe, it, expect } from 'vitest';
import { generateCanonicalSOP } from '../sop_implementation';
import { generateCanonicalPOS } from '../pos_implementation';

describe('Canonical SOP (Sum of Products)', () => {
  it('should generate correct SOP for 2 variables', () => {
    // A, B. Minterms at 00 (0) and 11 (3)
    const headers = ['A', 'B', 'y'];
    const minterms = [0, 3];
    const expr = generateCanonicalSOP({ headers, minterms, maxInputs: 2 });
    expect(expr).toBe("A'B' + AB");
  });

  it('should generate correct SOP for 3 variables', () => {
    // A, B, C. Minterm at 010 (2)
    const headers = ['A', 'B', 'C', 'y'];
    const minterms = [2];
    const expr = generateCanonicalSOP({ headers, minterms, maxInputs: 3 });
    expect(expr).toBe("A'BC'");
  });
});

describe('Canonical POS (Product of Sums)', () => {
  it('should generate correct POS for 2 variables', () => {
    // A, B. Maxterms at 01 (1) and 10 (2)
    const headers = ['A', 'B', 'y'];
    const maxterms = [1, 2];
    const expr = generateCanonicalPOS({ headers, maxterms, maxInputs: 2 });
    expect(expr).toBe("(A+B')(A'+B)");
  });

  it('should generate correct POS for 3 variables', () => {
    // A, B, C. Maxterm at 101 (5)
    const headers = ['A', 'B', 'C', 'y'];
    const maxterms = [5];
    const expr = generateCanonicalPOS({ headers, maxterms, maxInputs: 3 });
    expect(expr).toBe("(A'+B+C')");
  });
});
