import { describe, it, expect } from 'vitest';
import { buildKMapGrid, buildKMapLoops, cycleKMapMintermInRows } from '../kmap';

describe('Karnaugh Map (K-Map) Logic', () => {
  it('places minterms in Gray-code order for a 3-variable map', () => {
    const rows = [
      [0, 0, 0, 0],
      [0, 0, 1, 1],
      [0, 1, 0, 0],
      [0, 1, 1, 1],
      [1, 0, 0, 0],
      [1, 0, 1, 0],
      [1, 1, 0, 'X'],
      [1, 1, 1, 1],
    ];
    const kmap = buildKMapGrid({ rows, headers: ['A', 'B', 'C', 'y'], numInputs: 3, outputColIndex: 3 });

    // Columns should be Gray code 00, 01, 11, 10
    expect(kmap.colLabels).toEqual(['00', '01', '11', '10']);
    // Row 0 minterms: 0, 1, 3, 2
    expect(kmap.cells[0].map((c) => c.minterm)).toEqual([0, 1, 3, 2]);
    // Row 1 minterms: 4, 5, 7, 6
    expect(kmap.cells[1].map((c) => c.minterm)).toEqual([4, 5, 7, 6]);
    // Don't care preserved at m6 (row 1, col 3)
    expect(kmap.cells[1][3].value).toBe('X');
  });

  it('splits 4-corner wrap-around implicant B\'D\' into 4 open corner rectangles', () => {
    // 4-var map with all four corners = 1: m0 (0000), m2 (0010), m8 (1000), m10 (1010)
    const rows = [];
    for (let m = 0; m < 16; m++) {
      const bits = [3, 2, 1, 0].map((s) => (m >> s) & 1);
      const out = m === 0 || m === 2 || m === 8 || m === 10 ? 1 : 0;
      rows.push([...bits, out]);
    }
    const kmap = buildKMapGrid({
      rows,
      headers: ['A', 'B', 'C', 'D', 'y'],
      numInputs: 4,
      outputColIndex: 4,
    });
    const loops = buildKMapLoops({ kmap, implicants: ['-0-0'], labels: ["B'D'"] });
    expect(loops).toHaveLength(1);
    expect(loops[0].rectangles).toHaveLength(4);
    expect(loops[0].rectangles.every((r) => r.openLeft || r.openRight)).toBe(true);
    expect(loops[0].rectangles.every((r) => r.openTop || r.openBottom)).toBe(true);
  });

  it('cycles a K-Map cell value through 0 -> 1 -> X -> 0', () => {
    const initial = [
      [0, 0, 0],
      [0, 1, 0],
      [1, 0, 0],
      [1, 1, 0],
    ];
    const r1 = cycleKMapMintermInRows({ rows: initial, numInputs: 2, outputColIndex: 2, minterm: 3 });
    expect(r1[3][2]).toBe(1);
    const r2 = cycleKMapMintermInRows({ rows: r1, numInputs: 2, outputColIndex: 2, minterm: 3 });
    expect(r2[3][2]).toBe('X');
    const r3 = cycleKMapMintermInRows({ rows: r2, numInputs: 2, outputColIndex: 2, minterm: 3 });
    expect(r3[3][2]).toBe(0);
  });
});
