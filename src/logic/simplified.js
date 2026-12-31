import { formatProductLiterals } from './core.js';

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

function countOnes(pattern) {
  let count = 0;
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] === '1') count++;
  }
  return count;
}

function formatImplicant(pi, inputNames, isPOS) {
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
}

/**
 * Finds an exact minimum cover for remaining terms using Petrick's method,
 * with a greedy fallback if the product-of-sums expansion grows too large.
 */
function findMinimumCoverWithTrace(remainingTerms, candidatePIs) {
  if (remainingTerms.length === 0) {
    return {
      chosen: [],
      petrick: null,
    };
  }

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
    const chosen = greedyCover(remainingTerms, candidatePIs);
    return {
      chosen,
      petrick: {
        usedFallback: true,
        clauses,
        minimalSolutions: [chosen],
      },
    };
  }

  let sop = clauses[0].map((idx) => [idx]);
  let usedFallback = false;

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

    sop = absorbProducts(nextSop);

    if (sop.length > 1500) {
      usedFallback = true;
      break;
    }
  }

  if (usedFallback) {
    const chosen = greedyCover(remainingTerms, candidatePIs);
    return {
      chosen,
      petrick: {
        usedFallback: true,
        clauses,
        minimalSolutions: [chosen],
      },
    };
  }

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

  const chosen = bestProd.map((idx) => candidatePIs[idx]);
  const minimalSolutions = sop
    .filter((p) => p.length === bestProd.length)
    .slice(0, 5)
    .map((p) => p.map((idx) => candidatePIs[idx]));

  return {
    chosen,
    petrick: {
      usedFallback: false,
      clauses,
      minimalSolutions,
    },
  };
}

function absorbProducts(products) {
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
 * Exact Quine-McCluskey minimizer returning both the minimized expression,
 * selected cube patterns, and a full step-by-step educational trace.
 */
export function minimizeQuineMccluskeyWithTrace({
  headers,
  terms,
  dontCares = [],
  maxInputs,
  isPOS = false,
}) {
  const inputNames = headers.slice(0, maxInputs);
  const uniqueTerms = Array.from(new Set(terms || [])).sort((a, b) => a - b);
  const uniqueDCs = Array.from(new Set(dontCares || [])).sort((a, b) => a - b);
  const uniqueAll = Array.from(new Set([...uniqueTerms, ...uniqueDCs])).sort((a, b) => a - b);

  const emptyTrace = (constantValue) => ({
    expression: constantValue,
    selectedImplicants: [],
    selectedTermStrings: [],
    trace: {
      isPOS,
      maxInputs,
      inputNames,
      constantResult: constantValue,
      initialTerms: uniqueTerms.map((d) => ({
        decimal: d,
        binary: d.toString(2).padStart(maxInputs, '0'),
      })),
      dontCares: uniqueDCs.map((d) => ({
        decimal: d,
        binary: d.toString(2).padStart(maxInputs, '0'),
      })),
      rounds: [],
      primeImplicants: [],
      chart: { columns: [], rows: [] },
      essentialPIs: [],
      remainingTerms: [],
      petrick: null,
    },
  });

  if (uniqueTerms.length === 0) {
    return emptyTrace(isPOS ? '1' : '0');
  }

  const allCombos = Math.pow(2, maxInputs);
  if (uniqueAll.length >= allCombos) {
    return emptyTrace(isPOS ? '0' : '1');
  }

  // 1. Iterative popcount-bucketed combining rounds
  let currentMap = new Map();
  for (const d of uniqueAll) {
    const bin = d.toString(2).padStart(maxInputs, '0');
    currentMap.set(bin, new Set([d]));
  }

  const piSourceMap = new Map();
  const rounds = [];
  let roundIndex = 0;

  while (currentMap.size > 0) {
    const buckets = new Map();
    for (const [pattern, sources] of currentMap.entries()) {
      const ones = countOnes(pattern);
      if (!buckets.has(ones)) buckets.set(ones, []);
      buckets.get(ones).push({ pattern, sources, merged: false });
    }

    const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
    const nextMap = new Map();
    const merges = [];

    for (let b = 0; b < sortedKeys.length - 1; b++) {
      const k1 = sortedKeys[b];
      const k2 = sortedKeys[b + 1];
      if (k2 !== k1 + 1) continue;

      const groupA = buckets.get(k1);
      const groupB = buckets.get(k2);

      for (const itemA of groupA) {
        for (const itemB of groupB) {
          let diffCount = 0;
          let diffIndex = -1;

          for (let k = 0; k < maxInputs; k++) {
            if (itemA.pattern[k] !== itemB.pattern[k]) {
              diffCount++;
              diffIndex = k;
              if (diffCount > 1) break;
            }
          }

          if (diffCount === 1) {
            const mergedPattern =
              itemA.pattern.substring(0, diffIndex) + '-' + itemA.pattern.substring(diffIndex + 1);
            itemA.merged = true;
            itemB.merged = true;
            merges.push({
              fromA: itemA.pattern,
              fromB: itemB.pattern,
              result: mergedPattern,
            });

            if (!nextMap.has(mergedPattern)) {
              nextMap.set(mergedPattern, new Set());
            }
            const dest = nextMap.get(mergedPattern);
            for (const s of itemA.sources) dest.add(s);
            for (const s of itemB.sources) dest.add(s);
          }
        }
      }
    }

    const roundGroups = sortedKeys.map((onesCount) => ({
      onesCount,
      items: buckets.get(onesCount).map((item) => {
        if (!item.merged) {
          piSourceMap.set(item.pattern, Array.from(item.sources).sort((a, b) => a - b));
        }
        return {
          pattern: item.pattern,
          sources: Array.from(item.sources).sort((a, b) => a - b),
          merged: item.merged,
        };
      }),
    }));

    rounds.push({ roundIndex, groups: roundGroups, merges });
    currentMap = nextMap;
    roundIndex++;
  }

  // 2. Build Prime Implicant Coverage Matrix (required terms only, no don't-cares)
  const piArray = Array.from(piSourceMap.keys());
  const requiredTermEntries = uniqueTerms.map((d) => ({
    decimal: d,
    binary: d.toString(2).padStart(maxInputs, '0'),
  }));

  const essentialSet = new Set();
  const essentialPIs = [];

  for (const termEntry of requiredTermEntries) {
    const coveringPIs = piArray.filter((pi) => covers(pi, termEntry.binary));
    if (coveringPIs.length === 1) {
      const pi = coveringPIs[0];
      if (!essentialSet.has(pi)) {
        essentialSet.add(pi);
        essentialPIs.push({
          pattern: pi,
          label: formatImplicant(pi, inputNames, isPOS),
          soleTerm: termEntry.decimal,
        });
      }
    }
  }

  const finalImplicants = Array.from(essentialSet);
  const remainingTermEntries = requiredTermEntries.filter(
    (entry) => !finalImplicants.some((epi) => covers(epi, entry.binary))
  );

  // 3. Exact minimum cover for remaining terms via Petrick's Method
  let petrickTrace = null;
  if (remainingTermEntries.length > 0) {
    const remainingPIs = piArray.filter((pi) => !essentialSet.has(pi));
    const { chosen, petrick } = findMinimumCoverWithTrace(
      remainingTermEntries.map((t) => t.binary),
      remainingPIs
    );
    finalImplicants.push(...chosen);

    if (petrick) {
      const labels = remainingPIs.map((pi) => formatImplicant(pi, inputNames, isPOS));
      petrickTrace = {
        usedFallback: petrick.usedFallback,
        remainingPIs: remainingPIs.map((pi, idx) => ({
          id: `P${idx}`,
          pattern: pi,
          label: labels[idx],
        })),
        clauses: petrick.clauses.map((indices, idx) => ({
          term: remainingTermEntries[idx].decimal,
          piIds: indices.map((i) => `P${i}`),
        })),
        minimalSolutions: petrick.minimalSolutions.map((sol) =>
          sol.map((pi) => ({
            pattern: pi,
            label: formatImplicant(pi, inputNames, isPOS),
          }))
        ),
      };
    }
  }

  const selectedSet = new Set(finalImplicants);
  const selectedTermStrings = finalImplicants.map((pi) => formatImplicant(pi, inputNames, isPOS));
  const expression = isPOS ? selectedTermStrings.join('') : selectedTermStrings.join(' + ');

  const primeImplicants = piArray.map((pi) => ({
    pattern: pi,
    label: formatImplicant(pi, inputNames, isPOS),
    sources: piSourceMap.get(pi) || [],
    isEssential: essentialSet.has(pi),
    isSelected: selectedSet.has(pi),
  }));

  const chart = {
    columns: requiredTermEntries,
    rows: primeImplicants.map((pi) => ({
      pattern: pi.pattern,
      label: pi.label,
      isEssential: pi.isEssential,
      isSelected: pi.isSelected,
      covers: requiredTermEntries.map((col) => covers(pi.pattern, col.binary)),
    })),
  };

  return {
    expression,
    selectedImplicants: finalImplicants,
    selectedTermStrings,
    trace: {
      isPOS,
      maxInputs,
      inputNames,
      constantResult: null,
      initialTerms: requiredTermEntries,
      dontCares: uniqueDCs.map((d) => ({
        decimal: d,
        binary: d.toString(2).padStart(maxInputs, '0'),
      })),
      rounds,
      primeImplicants,
      chart,
      essentialPIs,
      remainingTerms: remainingTermEntries,
      petrick: petrickTrace,
    },
  };
}

/**
 * Exact Quine-McCluskey minimizer (Essential Prime Implicants + Petrick's Method).
 */
export function minimizeQuineMccluskey({ headers, terms, dontCares = [], maxInputs, isPOS = false }) {
  return minimizeQuineMccluskeyWithTrace({ headers, terms, dontCares, maxInputs, isPOS })
    .expression;
}

export function generateSimplifiedSOP({ headers, minterms, dontCares = [], maxInputs }) {
  return minimizeQuineMccluskey({ headers, terms: minterms, dontCares, maxInputs, isPOS: false });
}

export function generateSimplifiedPOS({ headers, maxterms, dontCares = [], maxInputs }) {
  return minimizeQuineMccluskey({ headers, terms: maxterms, dontCares, maxInputs, isPOS: true });
}
