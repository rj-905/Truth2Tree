/**
 * Generates an array of variable names (A, B, C ... Z, Aa, Ab, Ac ... Zz)
 * @param {number} count
 * @returns {string[]}
 */
export function generateVariableNames(count) {
  const names = [];
  for (let i = 0; i < count; i++) {
    if (i < 26) {
      names.push(String.fromCharCode(65 + i));
    } else if (i < 702) {
      const firstChar = String.fromCharCode(65 + Math.floor(i / 26) - 1);
      const secondChar = String.fromCharCode(97 + (i % 26));
      names.push(firstChar + secondChar);
    } else {
      names.push(`V${i + 1}`);
    }
  }
  return names;
}

/**
 * Formats a single product (AND) term from literals, separating multi-char variable names.
 * @param {string[]} literals
 * @param {string[]} inputNames
 * @returns {string}
 */
export function formatProductLiterals(literals, inputNames) {
  const hasMultiCharBase = inputNames.some(
    (name) => name.replace(/_(?:\{[^}]+\}|[A-Za-z0-9]+)/g, '').length > 1
  );
  return literals.join(hasMultiCharBase ? ' · ' : '');
}

/**
 * Converts an array of input bits (0/1) to its integer minterm/maxterm index.
 * @param {Array<number|string>} bits
 * @returns {number|null}
 */
export function rowBitsToIndex(bits) {
  let index = 0;
  for (let i = 0; i < bits.length; i++) {
    const bit = bits[i];
    if (bit === 1 || bit === '1') {
      index = (index << 1) | 1;
    } else if (bit === 0 || bit === '0') {
      index = index << 1;
    } else {
      return null;
    }
  }
  return index;
}

/**
 * Processes a truth table into minterms, maxterms, and don't-cares by reading
 * the actual input bit columns rather than assuming sequential row indices.
 *
 * @param {Object} options
 * @param {Array<Array<number|string>>} options.rows
 * @param {Array<string>} [options.headers]
 * @param {number} [options.numInputs] - Number of input columns (defaults to row.length - 1)
 * @param {number} [options.outputColIndex] - Output column index (defaults to last column)
 */
export function processTruthTable({ rows, headers, numInputs, outputColIndex }) {
  if (!rows || rows.length === 0) {
    return { headers: headers || [], minterms: [], maxterms: [], dontCares: [], numInputs: 0 };
  }

  const totalCols = rows[0].length;
  const resolvedNumInputs = typeof numInputs === 'number' ? numInputs : Math.max(0, totalCols - 1);
  const resolvedOutputCol = typeof outputColIndex === 'number' ? outputColIndex : totalCols - 1;

  let finalHeaders = headers;
  if (!finalHeaders || finalHeaders.length !== totalCols) {
    const inputNames = generateVariableNames(resolvedNumInputs);
    const numOutputs = totalCols - resolvedNumInputs;
    const outputNames =
      numOutputs <= 1
        ? ['y']
        : Array.from({ length: numOutputs }, (_, idx) => `y_${idx + 1}`);
    finalHeaders = [...inputNames, ...outputNames];
  }

  const mintermSet = new Set();
  const maxtermSet = new Set();
  const dontCareSet = new Set();

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length < resolvedNumInputs + 1) continue;

    const termIndex = rowBitsToIndex(row.slice(0, resolvedNumInputs));
    if (termIndex === null) continue;

    const rawOut = row[resolvedOutputCol];
    const outStr = typeof rawOut === 'string' ? rawOut.trim().toUpperCase() : rawOut;

    if (outStr === 1 || outStr === '1') {
      mintermSet.add(termIndex);
    } else if (outStr === 0 || outStr === '0') {
      maxtermSet.add(termIndex);
    } else if (outStr === 'X' || outStr === '-') {
      dontCareSet.add(termIndex);
    }
  }

  return {
    headers: finalHeaders,
    minterms: Array.from(mintermSet).sort((a, b) => a - b),
    maxterms: Array.from(maxtermSet).sort((a, b) => a - b),
    dontCares: Array.from(dontCareSet).sort((a, b) => a - b),
    numInputs: resolvedNumInputs,
  };
}
