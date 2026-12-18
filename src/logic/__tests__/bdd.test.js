import { describe, it, expect } from 'vitest';
import {
  MAX_BDD_VARS,
  buildBDDFromTruthTable,
  buildBDDFromFormula,
  buildBDDFromTreeSpec,
} from '../bdd';

describe('ROBDD Engine (up to 32 variables)', () => {
  it('builds a reduced BDD from a truth table and extracts ISOP/IPOS', () => {
    const rows = [
      [0, 0, 0],
      [0, 1, 1],
      [1, 0, 1],
      [1, 1, 1],
    ];
    const { mgr, root, dcRoot } = buildBDDFromTruthTable({
      rows,
      headers: ['A', 'B', 'y'],
      numInputs: 2,
      outputColIndex: 2,
    });

    expect(mgr.extractSOP(root, dcRoot)).toBe('A + B');
    expect(mgr.extractPOS(root, dcRoot)).toBe('(A+B)');
  });

  it('handles 20+ variables without 2^n memory explosion', () => {
    const vars = Array.from({ length: 24 }, (_, i) => `X${i + 1}`);
    const formula = vars.map((v, i) => (i % 2 === 0 ? v : `!${v}`)).join(' & ');
    const { mgr, root } = buildBDDFromFormula(formula);

    expect(mgr.varNames.length).toBe(24);
    expect(mgr.extractSOP(root)).toContain('X1');
    expect(mgr.extractSOP(root)).toContain("X24'");
  });

  it('enforces the 32-variable limit', () => {
    const vars = Array.from({ length: MAX_BDD_VARS + 1 }, (_, i) => `V${i + 1}`);
    expect(() => buildBDDFromFormula(vars.join(' | '))).toThrow(/32/);
  });

  it('parses node-list decision trees and round-trips tree text', () => {
    const spec = `
      root: A ? n1 : 0
      n1: B ? 1 : C
    `;
    const { mgr, root } = buildBDDFromTreeSpec(spec);
    expect(mgr.extractSOP(root)).toBe('AB + AC');

    // Round-trip formatted tree text back into BDD
    const exported = mgr.formatTreeText(root);
    const { mgr: mgr2, root: root2 } = buildBDDFromTreeSpec(exported);
    expect(mgr2.extractSOP(root2)).toBe(mgr.extractSOP(root));
  });

  it('parses nested ternary decision trees', () => {
    const { mgr, root } = buildBDDFromTreeSpec('A ? (B ? 1 : 0) : (C ? 1 : 0)');
    expect(mgr.extractSOP(root)).toBe("A'C + AB");
  });
});
