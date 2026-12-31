import { formatProductLiterals } from './core.js';

/**
 * Generates the canonical Sum of Products (AND-OR) expression
 * @param {Object} options
 * @param {Array<string>} options.headers - e.g. ['A', 'B', 'y']
 * @param {Array<number>} options.minterms - e.g. [0, 3] for 00 and 11
 * @param {number} options.maxInputs - number of input variables
 * @returns {string} The Boolean expression
 */
export function generateCanonicalSOP({ headers, minterms, maxInputs }) {
  if (!minterms || minterms.length === 0) return '0';

  const inputNames = headers.slice(0, maxInputs);

  const terms = minterms.map((minterm) => {
    const binary = minterm.toString(2).padStart(maxInputs, '0');
    const literals = [];
    for (let i = 0; i < binary.length; i++) {
      const varName = inputNames[i];
      literals.push(binary[i] === '1' ? varName : `${varName}'`);
    }
    return formatProductLiterals(literals, inputNames);
  });

  return terms.join(' + ');
}
