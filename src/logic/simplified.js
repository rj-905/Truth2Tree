import { formatProductLiterals } from './core';

function covers(pi, term) {
  for (let i = 0; i < pi.length; i++) {
    if (pi[i] !== '-' && pi[i] !== term[i]) return false;
  }
  return true;
}

function countLiterals(pi) {
  let count = 0;
  for (let i = 0; i < pi.length; i++) {
    if (pi[i] !== '-') count++;
  }
  return count;
}

/**
 * Finds an exact minimum cover for remaining terms using Petrick's method,
 * with a greedy fallback if the product-of-sums expansion grows too large.
 */
function findMinimumCover(remainingTerms, candidatePIs) {
  if (remainingTerms.length === 0) return [];

  // Build POS clauses: each term needs at least one covering PI index
  const clauses = remainingTerms.map((term) => {
    const indices = [];
    for (let idx = 0; idx < candidatePIs.length; idx++) {
      if (covers(candidatePIs[idx], term)) {
        indices.push(idx);
      }
    }
    return indices;
  });

  if (clauses.some((c) => c.length === 0)) {
    return greedyCover(remainingTerms, candidatePIs);
  }

  // Represent each product term as a sorted array of PI indices (or Set)
  let sop = clauses[0].map((idx) => [idx]);

  for (let c = 1; c < clauses.length; c++) {
    const nextSop = [];
    for (const prod of sop) {
      for (const idx of clauses[c]) {
        if (prod.includes(idx)) {
          nextSop.push(prod);
        } else {
          nextSop.push([...prod, idx].sort((a, b) => a - b));
        }
      }
    }

    // Deduplicate and absorb (X + XY = X)
    sop = absorbProducts(nextSop);

    // Guard against combinatorial explosion on very large cyclic tables
    if (sop.length > 1500) {
      return greedyCover(remainingTerms, candidatePIs);
    }
  }

  // Pick the product with fewest PIs, tie-breaking by fewest total literals
  let bestProd = sop[0];
  let bestLiterals = totalLiterals(bestProd, candidatePIs);

  for (let i = 1; i < sop.length; i++) {
    const prod = sop[i];
    const litCount = totalLiterals(prod, candidatePIs);
    if (
      prod.length < bestProd.length ||
      (prod.length === bestProd.length && litCount < bestLiterals)
    ) {
      bestProd = prod;
      bestLiterals = litCount;
    }
  }

  return bestProd.map((idx) => candidatePIs[idx]);
}

function absorbProducts(products) {
  // Sort by length ascending so smaller sets can absorb larger supersets
  products.sort((a, b) => a.length - b.length);
  const kept = [];
  const seen = new Set();

  for (const prod of products) {
    const key = prod.join(',');
    if (seen.has(key)) continue;

    let absorbed = false;
    for (const small of kept) {
      if (isSubset(small, prod)) {
        absorbed = true;
        break;
      }
    }
    if (!absorbed) {
      kept.push(prod);
      seen.add(key);
    }
  }
  return kept;
}

function isSubset(small, large) {
  if (small.length > large.length) return false;
  let i = 0;
  let j = 0;
  while (i < small.length && j < large.length) {
    if (small[i] === large[j]) {
      i++;
      j++;
    } else if (small[i] > large[j]) {
      j++;
    } else {
      return false;
    }
  }
  return i === small.length;
}

function totalLiterals(prod, candidatePIs) {
  return prod.reduce((sum, idx) => sum + countLiterals(candidatePIs[idx]), 0);
}

function greedyCover(remainingTerms, candidatePIs) {
  const uncovered = new Set(remainingTerms);
  const chosen = [];

  while (uncovered.size > 0) {
    let bestPi = null;
    let bestScore = -1;
    let bestLiterals = Infinity;

    for (const pi of candidatePIs) {
      if (chosen.includes(pi)) continue;
      let covered = 0;
      for (const t of uncovered) {
        if (covers(pi, t)) covered++;
      }
      const lits = countLiterals(pi);
      if (covered > bestScore || (covered === bestScore && lits < bestLiterals)) {
        bestScore = covered;
        bestLiterals = lits;
        bestPi = pi;
      }
    }

    if (!bestPi || bestScore <= 0) break;
    chosen.push(bestPi);
    for (const t of Array.from(uncovered)) {
      if (covers(bestPi, t)) uncovered.delete(t);
    }
  }

  return chosen;
}

/**
 * Exact Quine-McCluskey minimizer (Essential Prime Implicants + Petrick's Method).
 * @param {Object} options
 * @param {Array<string>} options.headers
 * @param {Array<number>} options.terms - minterms (for SOP) or maxterms (for POS)
 * @param {Array<number>} [options.dontCares]
 * @param {number} options.maxInputs
 * @param {boolean} [options.isPOS]
 */
export function minimizeQuineMccluskey({ headers, terms, dontCares = [], maxInputs, isPOS = false }) {
  if (!terms || terms.length === 0) return isPOS ? '1' : '0';

  const allCombos = Math.pow(2, maxInputs);
  const uniqueTerms = Array.from(new Set(terms));
  const uniqueAll = Array.from(new Set([...uniqueTerms, ...dontCares]));

  if (uniqueAll.length >= allCombos) {
    return isPOS ? '0' : '1';
  }

  const inputNames = headers.slice(0, maxInputs);

  // 1. Find all Prime Implicants
  let implicants = uniqueAll.map((m) => m.toString(2).padStart(maxInputs, '0'));
  const primeImplicants = new Set();

  while (implicants.length > 0) {
    const nextImplicants = new Set();
    const merged = new Set();

    for (let i = 0; i < implicants.length; i++) {
      for (let j = i + 1; j < implicants.length; j++) {
        let diffCount = 0;
        let diffIndex = -1;

        for (let k = 0; k < maxInputs; k++) {
          if (implicants[i][k] !== implicants[j][k]) {
            diffCount++;
            diffIndex = k;
            if (diffCount > 1) break;
          }
        }

        if (diffCount === 1) {
          const mergedStr =
            implicants[i].substring(0, diffIndex) + '-' + implicants[i].substring(diffIndex + 1);
          nextImplicants.add(mergedStr);
          merged.add(i);
          merged.add(j);
        }
      }
    }

    for (let i = 0; i < implicants.length; i++) {
      if (!merged.has(i)) {
        primeImplicants.add(implicants[i]);
      }
    }

    implicants = Array.from(nextImplicants);
  }

  // 2. Extract Essential Prime Implicants
  const piArray = Array.from(primeImplicants);
  const remainingTerms = new Set(uniqueTerms.map((t) => t.toString(2).padStart(maxInputs, '0')));
  const finalImplicants = [];

  for (const term of Array.from(remainingTerms)) {
    const coveringPIs = piArray.filter((pi) => covers(pi, term));
    if (coveringPIs.length === 1 && !finalImplicants.includes(coveringPIs[0])) {
      finalImplicants.push(coveringPIs[0]);
    }
  }

  for (const epi of finalImplicants) {
    for (const t of Array.from(remainingTerms)) {
      if (covers(epi, t)) remainingTerms.delete(t);
    }
  }

  // 3. Exact minimum cover for remaining terms
  if (remainingTerms.size > 0) {
    const remainingPIs = piArray.filter((pi) => !finalImplicants.includes(pi));
    const extraPIs = findMinimumCover(Array.from(remainingTerms), remainingPIs);
    finalImplicants.push(...extraPIs);
  }

  // 4. Format Prime Implicants into SOP or POS expression
  const strTerms = finalImplicants.map((pi) => {
    const parts = [];
    for (let i = 0; i < pi.length; i++) {
      if (pi[i] === '-') continue;
      const varName = inputNames[i];
      if (isPOS) {
        parts.push(pi[i] === '0' ? varName : `${varName}'`);
      } else {
        parts.push(pi[i] === '1' ? varName : `${varName}'`);
      }
    }

    if (isPOS) {
      return `(${parts.join('+')})`;
    }
    return formatProductLiterals(parts, inputNames);
  });

  return isPOS ? strTerms.join('') : strTerms.join(' + ');
}

export function generateSimplifiedSOP({ headers, minterms, dontCares = [], maxInputs }) {
  return minimizeQuineMccluskey({ headers, terms: minterms, dontCares, maxInputs, isPOS: false });
}

export function generateSimplifiedPOS({ headers, maxterms, dontCares = [], maxInputs }) {
  return minimizeQuineMccluskey({ headers, terms: maxterms, dontCares, maxInputs, isPOS: true });
}
