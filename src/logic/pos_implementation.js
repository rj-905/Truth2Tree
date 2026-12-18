/**
 * Generates the canonical Product of Sums (OR-AND) expression
 * @param {Object} options
 * @param {Array<string>} options.headers - e.g. ['A', 'B', 'y']
 * @param {Array<number>} options.maxterms - e.g. [1, 2] for 01 and 10
 * @param {number} options.maxInputs - number of input variables
 * @returns {string} The Boolean expression
 */
export function generateCanonicalPOS({ headers, maxterms, maxInputs }) {
  if (!maxterms || maxterms.length === 0) return '1';

  const inputNames = headers.slice(0, maxInputs);

  const terms = maxterms.map((maxterm) => {
    const binary = maxterm.toString(2).padStart(maxInputs, '0');
    const literals = [];
    for (let i = 0; i < binary.length; i++) {
      const varName = inputNames[i];
      // In POS, 0 is the uncomplemented variable, 1 is complemented
      literals.push(binary[i] === '0' ? varName : `${varName}'`);
    }
    return `(${literals.join('+')})`;
  });

  return terms.join('');
}
