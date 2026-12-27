import { describe, it, expect } from 'vitest';
import {
  sanitizeIdentifier,
  cubesFromImplicants,
  toVerilog,
  toVHDL,
  toCExpression,
} from '../exporters';

describe('Code & Hardware Exporters', () => {
  it('sanitizes subscripted and digit-prefixed identifiers', () => {
    expect(sanitizeIdentifier('Q_{n+1}')).toBe('Q_n_plus_1');
    expect(sanitizeIdentifier('1A')).toBe('v_1A');
    expect(sanitizeIdentifier('Q_N')).toBe('Q_N');
  });

  it('exports SOP to Verilog, VHDL, and C/JS (logical and bitwise)', () => {
    const { cubes, constant } = cubesFromImplicants(['10', '-1'], ['A', 'B'], false);
    expect(constant).toBeNull();

    const verilog = toVerilog({ outputVar: 'y', cubes, form: 'SOP', inputNames: ['A', 'B'] });
    expect(verilog.code).toBe('assign y = (A & ~B) | B;');

    const vhdl = toVHDL({ outputVar: 'y', cubes, form: 'SOP', inputNames: ['A', 'B'] });
    expect(vhdl.code).toBe('y <= (A and (not B)) or B;');

    const cLogical = toCExpression({
      outputVar: 'y',
      cubes,
      form: 'SOP',
      dialect: 'logical',
    });
    expect(cLogical.code).toBe('y = (A && !B) || B;');

    const cBitwise = toCExpression({
      outputVar: 'y',
      cubes,
      form: 'SOP',
      dialect: 'bitwise',
    });
    expect(cBitwise.code).toBe('y = (A & ~B) | B;');
  });

  it('handles full Verilog module and VHDL entity wrappers', () => {
    const { cubes } = cubesFromImplicants(['11'], ['A', 'B'], false);
    const verilogMod = toVerilog({
      outputVar: 'y',
      cubes,
      form: 'SOP',
      inputNames: ['A', 'B'],
      wrapModule: true,
    });
    expect(verilogMod.code).toContain('module y_logic');
    expect(verilogMod.code).toContain('endmodule');

    const vhdlEnt = toVHDL({
      outputVar: 'y',
      cubes,
      form: 'SOP',
      inputNames: ['A', 'B'],
      wrapModule: true,
    });
    expect(vhdlEnt.code).toContain('entity y_logic is');
    expect(vhdlEnt.code).toContain('end architecture rtl;');
  });

  it('handles constant 0 and 1 outputs cleanly across languages', () => {
    expect(toVerilog({ outputVar: 'y', constant: '0' }).code).toBe("assign y = 1'b0;");
    expect(toVHDL({ outputVar: 'y', constant: '1' }).code).toBe("y <= '1';");
    expect(toCExpression({ outputVar: 'y', constant: '0' }).code).toBe('y = 0;');
  });

  it('exports POS clauses accurately', () => {
    const { cubes } = cubesFromImplicants(['01', '10'], ['A', 'B'], true);
    expect(toVerilog({ outputVar: 'y', cubes, form: 'POS' }).code).toBe(
      'assign y = (A | ~B) & (~A | B);'
    );
  });
});
