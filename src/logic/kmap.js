const GRAY_1 = [0, 1];
const GRAY_2 = [0, 1, 3, 2];

export const KMAP_LOOP_COLORS = [
  '#38bdf8', // sky
  '#34d399', // emerald
  '#fbbf24', // amber
  '#c084fc', // violet
  '#fb7185', // rose
  '#22d3ee', // cyan
  '#f97316', // orange
  '#a3e635', // lime
];

/**
 * Returns Gray-code layout metadata for 2, 3, or 4 variable K-Maps.
 */
export function getKMapLayout(numInputs, inputNames = []) {
  if (numInputs < 2 || numInputs > 4) return null;

  if (numInputs === 2) {
    return {
      rowVars: [inputNames[0] || 'A'],
      colVars: [inputNames[1] || 'B'],
      rowGray: GRAY_1,
      colGray: GRAY_1,
      rowLabels: ['0', '1'],
      colLabels: ['0', '1'],
      colBits: 1,
    };
  }
  if (numInputs === 3) {
    return {
      rowVars: [inputNames[0] || 'A'],
      colVars: [inputNames[1] || 'B', inputNames[2] || 'C'],
      rowGray: GRAY_1,
      colGray: GRAY_2,
      rowLabels: ['0', '1'],
      colLabels: ['00', '01', '11', '10'],
      colBits: 2,
    };
  }
  return {
    rowVars: [inputNames[0] || 'A', inputNames[1] || 'B'],
    colVars: [inputNames[2] || 'C', inputNames[3] || 'D'],
    rowGray: GRAY_2,
    colGray: GRAY_2,
    rowLabels: ['00', '01', '11', '10'],
    colLabels: ['00', '01', '11', '10'],
    colBits: 2,
  };
}

/**
 * Builds the K-Map cell matrix synced with a truth table's rows.
 */
export function buildKMapGrid({ rows, headers, numInputs, outputColIndex }) {
  const layout = getKMapLayout(numInputs, headers.slice(0, numInputs));
  if (!layout) return null;

  const valueByMinterm = new Map();
  for (const row of rows || []) {
    if (!row || row.length < numInputs + 1) continue;
    let minterm = 0;
    let valid = true;
    for (let i = 0; i < numInputs; i++) {
      const bit = row[i];
      if (bit === 1 || bit === '1') minterm = (minterm << 1) | 1;
      else if (bit === 0 || bit === '0') minterm = minterm << 1;
      else {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    const rawOut = row[outputColIndex];
    const outStr = typeof rawOut === 'string' ? rawOut.trim().toUpperCase() : rawOut;
    if (outStr === 1 || outStr === '1') valueByMinterm.set(minterm, 1);
    else if (outStr === 'X' || outStr === '-') valueByMinterm.set(minterm, 'X');
    else valueByMinterm.set(minterm, 0);
  }

  const cells = layout.rowGray.map((rCode, rIdx) =>
    layout.colGray.map((cCode, cIdx) => {
      const minterm = (rCode << layout.colBits) | cCode;
      return {
        r: rIdx,
        c: cIdx,
        minterm,
        value: valueByMinterm.has(minterm) ? valueByMinterm.get(minterm) : 0,
      };
    })
  );

  return { ...layout, cells };
}

function matchesPattern(pattern, minterm) {
  const n = pattern.length;
  const bin = minterm.toString(2).padStart(n, '0');
  for (let i = 0; i < n; i++) {
    if (pattern[i] !== '-' && pattern[i] !== bin[i]) return false;
  }
  return true;
}

function getContiguousRuns(matchedIndices, size) {
  if (matchedIndices.length === 0) return [];
  const sorted = [...matchedIndices].sort((a, b) => a - b);

  // Full axis covered (e.g. [0,1,2,3] or [0,1])
  if (sorted.length === size) {
    return [{ start: 0, end: size - 1, openStart: false, openEnd: false }];
  }

  const runs = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      runs.push({ start, end: prev, openStart: false, openEnd: false });
      start = sorted[i];
      prev = sorted[i];
    }
  }
  runs.push({ start, end: prev, openStart: false, openEnd: false });

  // Detect wrap-around between last index (size - 1) and index 0
  if (runs.length > 1 && runs[0].start === 0 && runs[runs.length - 1].end === size - 1) {
    runs[0].openStart = true;
    runs[runs.length - 1].openEnd = true;
  }

  return runs;
}

/**
 * Decomposes simplified prime-implicant cube patterns into K-Map loop fragments
 * (handling toroidal wrap-around edges cleanly).
 */
export function buildKMapLoops({ kmap, implicants, labels = [] }) {
  if (!kmap || !implicants || implicants.length === 0) return [];

  const rowCount = kmap.rowGray.length;
  const colCount = kmap.colGray.length;

  return implicants.map((pattern, idx) => {
    const matchedRows = new Set();
    const matchedCols = new Set();

    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < colCount; c++) {
        const cell = kmap.cells[r][c];
        if (matchesPattern(pattern, cell.minterm)) {
          matchedRows.add(r);
          matchedCols.add(c);
        }
      }
    }

    const rowRuns = getContiguousRuns(Array.from(matchedRows), rowCount);
    const colRuns = getContiguousRuns(Array.from(matchedCols), colCount);
    const rectangles = [];

    for (const rr of rowRuns) {
      for (const cr of colRuns) {
        rectangles.push({
          rStart: rr.start,
          rEnd: rr.end,
          cStart: cr.start,
          cEnd: cr.end,
          openTop: rr.openStart,
          openBottom: rr.openEnd,
          openLeft: cr.openStart,
          openRight: cr.openEnd,
        });
      }
    }

    return {
      index: idx,
      pattern,
      label: labels[idx] || pattern,
      color: KMAP_LOOP_COLORS[idx % KMAP_LOOP_COLORS.length],
      rectangles,
    };
  });
}

/**
 * Updates a truth table's rows when a K-Map cell is clicked to cycle 0 -> 1 -> X -> 0.
 * If the minterm row is missing (partial table), appends it.
 */
export function cycleKMapMintermInRows({ rows, numInputs, outputColIndex, minterm }) {
  const targetBits = [];
  for (let i = numInputs - 1; i >= 0; i--) {
    targetBits.push((minterm >> i) & 1);
  }

  const nextValOf = (current) => {
    const str = typeof current === 'string' ? current.trim().toUpperCase() : current;
    if (str === 0 || str === '0') return 1;
    if (str === 1 || str === '1') return 'X';
    return 0;
  };

  let found = false;
  const updated = rows.map((row) => {
    let matches = row.length >= numInputs + 1;
    for (let i = 0; i < numInputs && matches; i++) {
      if (Number(row[i]) !== targetBits[i]) matches = false;
    }
    if (!matches) return row;
    found = true;
    const copy = [...row];
    copy[outputColIndex] = nextValOf(copy[outputColIndex]);
    return copy;
  });

  if (!found) {
    const totalCols = rows[0]?.length || numInputs + 1;
    const newRow = Array.from({ length: totalCols }, (_, idx) =>
      idx < numInputs ? targetBits[idx] : idx === outputColIndex ? 1 : 0
    );
    updated.push(newRow);
  }

  return updated;
}
