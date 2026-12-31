import { describe, it, expect } from 'vitest';
import {
  runMinimizeTruthTable,
  runMinimizeFormulaOrTree,
  runCheckEquivalence,
  runExportHdl,
  runBuildKmap,
} from '../toolApi';

describe('MCP Tool API Wrappers', () => {
  it('minimizes a truth table with don\'t-cares and optional trace', () => {
    const rows = [
      [0, 0, 0],
      [0, 1, 1],
      [1, 0, 'X'],
      [1, 1, 1],
    ];
    const withoutTrace = runMinimizeTruthTable({
      headers: ['A', 'B', 'y'],
      rows,
    });
    expect(withoutTrace.sopSimplified).toBe('B');
    expect(withoutTrace.dontCares).toEqual([2]);
    expect(withoutTrace.sopTrace).toBeUndefined();

    const withTrace = runMinimizeTruthTable({
      headers: ['A', 'B', 'y'],
      rows,
      includeTrace: true,
    });
    expect(withTrace.sopTrace).toBeDefined();
    expect(withTrace.posTrace).toBeDefined();
    expect(withTrace.sopTrace.essentialPIs.length).toBeGreaterThan(0);
  });

  it('rejects malformed truth tables', () => {
    expect(() =>
      runMinimizeTruthTable({
        rows: [
          [0, 0, 1],
          [0, 1],
        ],
      })
    ).toThrow(/inconsistent column count/i);
  });

  it('minimizes Boolean formulas and decision trees up to 32 variables', () => {
    const formulaRes = runMinimizeFormulaOrTree({
      spec: '(A & B) | (A & C)',
      mode: 'formula',
      outputVar: 'out',
    });
    expect(formulaRes.outputVar).toBe('out');
    expect(formulaRes.variables).toEqual(['A', 'B', 'C']);
    expect(formulaRes.sopSimplified).toBe('AB + AC');
    expect(formulaRes.maxVariables).toBe(32);

    const treeRes = runMinimizeFormulaOrTree({
      spec: 'root: A ? n1 : 0\nn1: B ? 1 : C',
      mode: 'tree',
    });
    expect(treeRes.sopSimplified).toBe('AB + AC');
  });

  it('enforces the 32-variable limit on formula minimization', () => {
    const tooMany = Array.from({ length: 33 }, (_, i) => `X${i + 1}`).join(' | ');
    expect(() => runMinimizeFormulaOrTree({ spec: tooMany, mode: 'formula' })).toThrow(/32/);
  });

  it('checks equivalence and returns verified counterexamples when unequal', () => {
    const eq = runCheckEquivalence({
      specA: "!(A & B)",
      modeA: 'formula',
      specB: "A' + B'",
      modeB: 'formula',
    });
    expect(eq.equivalent).toBe(true);
    expect(eq.counterexample).toBeNull();
    expect(eq.diffBddText).toBeNull();

    const neq = runCheckEquivalence({
      specA: '(A & B) | C',
      modeA: 'formula',
      specB: 'A & (B | C)',
      modeB: 'formula',
    });
    expect(neq.equivalent).toBe(false);
    expect(neq.counterexample).not.toBeNull();
    expect(neq.valueA).not.toBe(neq.valueB);
    expect(neq.diffBddNodeCount).toBeGreaterThan(0);
  });

  it('exports HDL and C/JS from formula, tree, or table inputs', () => {
    const verilog = runExportHdl({
      spec: 'A & !B',
      mode: 'formula',
      target: 'verilog',
      wrapModule: true,
    });
    expect(verilog.code).toContain('module y_logic');
    expect(verilog.code).toContain('assign y = (A & ~B);');

    const vhdl = runExportHdl({
      spec: 'A ? (B ? 1 : 0) : 0',
      mode: 'tree',
      target: 'vhdl',
      form: 'SOP',
    });
    expect(vhdl.code).toBe('y <= (A and B);');

    const cBitwise = runExportHdl({
      mode: 'table',
      headers: ['A', 'B', 'y'],
      rows: [
        [0, 0, 0],
        [0, 1, 1],
        [1, 0, 1],
        [1, 1, 0],
      ],
      target: 'c',
      dialect: 'bitwise',
    });
    expect(cBitwise.code).toContain('&');
    expect(cBitwise.code).toContain('|');

    expect(() =>
      runExportHdl({ spec: 'A & B', mode: 'formula', target: 'python' })
    ).toThrow(/Invalid target/i);
  });

  it('builds a Karnaugh Map for 2-4 inputs and rejects out-of-range counts', () => {
    const kmap = runBuildKmap({
      headers: ['A', 'B', 'C', 'y'],
      rows: [
        [0, 0, 0, 0],
        [0, 0, 1, 1],
        [0, 1, 0, 0],
        [0, 1, 1, 1],
        [1, 0, 0, 0],
        [1, 0, 1, 0],
        [1, 1, 0, 1],
        [1, 1, 1, 1],
      ],
      form: 'SOP',
    });
    expect(kmap.colLabels).toEqual(['00', '01', '11', '10']);
    expect(kmap.loops.length).toBeGreaterThan(0);

    expect(() =>
      runBuildKmap({
        headers: ['A', 'y'],
        rows: [
          [0, 0],
          [1, 1],
        ],
      })
    ).toThrow(/2 to 4 input variables/i);
  });
});
