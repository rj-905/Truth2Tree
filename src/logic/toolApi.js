import { processTruthTable } from './core.js';
import { generateCanonicalSOP } from './sop_implementation.js';
import { generateCanonicalPOS } from './pos_implementation.js';
import { minimizeQuineMccluskeyWithTrace } from './simplified.js';
import {
  MAX_BDD_VARS,
  buildBDDFromFormula,
  buildBDDFromTreeSpec,
  buildBDDFromTruthTable,
  compareBooleanSpecs,
} from './bdd.js';
import {
  cubesFromImplicants,
  toVerilog,
  toVHDL,
  toCExpression,
} from './exporters.js';
import { buildKMapGrid, buildKMapLoops } from './kmap.js';

function validateTableInput({ rows, headers, numInputs, outputColIndex }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('rows must be a non-empty array of truth-table rows.');
  }
  const totalCols = Array.isArray(rows[0]) ? rows[0].length : 0;
  if (totalCols < 2) {
    throw new Error('Each row must have at least 1 input column and 1 output column.');
  }
  for (let i = 0; i < rows.length; i++) {
    if (!Array.isArray(rows[i]) || rows[i].length !== totalCols) {
      throw new Error(`Row ${i} has inconsistent column count (expected ${totalCols}).`);
    }
  }

  const resolvedNumInputs =
    typeof numInputs === 'number' ? numInputs : totalCols - 1;
  if (resolvedNumInputs < 1 || resolvedNumInputs >= totalCols) {
    throw new Error(`numInputs must be between 1 and ${totalCols - 1}.`);
  }

  const resolvedOutputCol =
    typeof outputColIndex === 'number' ? outputColIndex : totalCols - 1;
  if (resolvedOutputCol < resolvedNumInputs || resolvedOutputCol >= totalCols) {
    throw new Error(
      `outputColIndex must be between ${resolvedNumInputs} and ${totalCols - 1}.`
    );
  }

  const processed = processTruthTable({
    rows,
    headers,
    numInputs: resolvedNumInputs,
    outputColIndex: resolvedOutputCol,
  });

  return {
    ...processed,
    outputColIndex: resolvedOutputCol,
    inputNames: processed.headers.slice(0, processed.numInputs),
    outputVar: processed.headers[resolvedOutputCol] || 'y',
  };
}

function compileSpec(spec, mode = 'formula') {
  if (typeof spec !== 'string' || !spec.trim()) {
    throw new Error('spec must be a non-empty string.');
  }
  if (mode === 'tree') {
    return buildBDDFromTreeSpec(spec);
  }
  if (mode === 'formula') {
    return buildBDDFromFormula(spec);
  }
  throw new Error(`Invalid mode "${mode}". Use "formula" or "tree".`);
}

/**
 * Tool 1: Minimize a truth table (0/1 inputs, 0/1/X outputs).
 */
export function runMinimizeTruthTable({
  headers,
  rows,
  numInputs,
  outputColIndex,
  includeTrace = false,
}) {
  const table = validateTableInput({ rows, headers, numInputs, outputColIndex });

  const sopCanonical = generateCanonicalSOP({
    headers: table.headers,
    minterms: table.minterms,
    maxInputs: table.numInputs,
  });
  const posCanonical = generateCanonicalPOS({
    headers: table.headers,
    maxterms: table.maxterms,
    maxInputs: table.numInputs,
  });

  const sopResult = minimizeQuineMccluskeyWithTrace({
    headers: table.headers,
    terms: table.minterms,
    dontCares: table.dontCares,
    maxInputs: table.numInputs,
    isPOS: false,
  });
  const posResult = minimizeQuineMccluskeyWithTrace({
    headers: table.headers,
    terms: table.maxterms,
    dontCares: table.dontCares,
    maxInputs: table.numInputs,
    isPOS: true,
  });

  const { mgr, root } = buildBDDFromTruthTable({
    rows,
    headers: table.headers,
    numInputs: table.numInputs,
    outputColIndex: table.outputColIndex,
  });

  const response = {
    outputVar: table.outputVar,
    inputNames: table.inputNames,
    minterms: table.minterms,
    maxterms: table.maxterms,
    dontCares: table.dontCares,
    sopCanonical,
    sopSimplified: sopResult.expression,
    posCanonical,
    posSimplified: posResult.expression,
    bddNodeCount: mgr
      .getReachableNodes(root)
      .filter((n) => n.id !== mgr.ZERO && n.id !== mgr.ONE).length,
    bddText: mgr.formatTreeText(root),
  };

  if (includeTrace) {
    response.sopTrace = sopResult.trace;
    response.posTrace = posResult.trace;
  }

  return response;
}

/**
 * Tool 2: Minimize a Boolean formula or Decision Tree / BDD (up to 32 variables).
 */
export function runMinimizeFormulaOrTree({
  spec,
  mode = 'formula',
  outputVar = 'y',
}) {
  const { mgr, root, dcRoot } = compileSpec(spec, mode);
  const internalNodes = mgr
    .getReachableNodes(root)
    .filter((n) => n.id !== mgr.ZERO && n.id !== mgr.ONE);

  return {
    outputVar: outputVar || 'y',
    variables: mgr.varNames,
    variableCount: mgr.varNames.length,
    maxVariables: MAX_BDD_VARS,
    sopSimplified: mgr.extractSOP(root, dcRoot),
    posSimplified: mgr.extractPOS(root, dcRoot),
    bddNodeCount: internalNodes.length,
    bddText: mgr.formatTreeText(root),
  };
}

/**
 * Tool 3: O(1) canonical equivalence check between two formulas or decision trees.
 */
export function runCheckEquivalence({
  specA,
  modeA = 'formula',
  specB,
  modeB = 'formula',
}) {
  if (!specA || !specB) {
    throw new Error('Both specA and specB are required.');
  }
  if (modeA !== 'formula' && modeA !== 'tree') {
    throw new Error(`Invalid modeA "${modeA}". Use "formula" or "tree".`);
  }
  if (modeB !== 'formula' && modeB !== 'tree') {
    throw new Error(`Invalid modeB "${modeB}". Use "formula" or "tree".`);
  }

  const res = compareBooleanSpecs({ specA, modeA, specB, modeB });
  const internalDiffNodes = res.equivalent
    ? 0
    : res.mgr
        .getReachableNodes(res.diffRoot)
        .filter((n) => n.id !== res.mgr.ZERO && n.id !== res.mgr.ONE).length;

  return {
    equivalent: res.equivalent,
    variables: res.mgr.varNames,
    rootNodeA: res.rootA,
    rootNodeB: res.rootB,
    counterexample: res.counterexample,
    constrainedVars: res.constrainedVars,
    valueA: res.valueA,
    valueB: res.valueB,
    varsOnlyInA: res.varsOnlyInA,
    varsOnlyInB: res.varsOnlyInB,
    diffBddNodeCount: internalDiffNodes,
    diffBddText: res.equivalent ? null : res.mgr.formatTreeText(res.diffRoot),
  };
}

/**
 * Tool 4: Export minimized SOP or POS to Verilog, VHDL, or C/JS.
 */
export function runExportHdl({
  spec,
  mode = 'formula',
  headers,
  rows,
  numInputs,
  outputColIndex,
  outputVar = 'y',
  form = 'SOP',
  target = 'verilog',
  wrapModule = false,
  dialect = 'logical',
}) {
  const normalizedForm = String(form).toUpperCase();
  if (normalizedForm !== 'SOP' && normalizedForm !== 'POS') {
    throw new Error(`Invalid form "${form}". Use "SOP" or "POS".`);
  }
  const isPOS = normalizedForm === 'POS';

  let inputNames = [];
  let resolvedOutputVar = outputVar || 'y';
  let cubeData;

  if (mode === 'table') {
    const table = validateTableInput({ rows, headers, numInputs, outputColIndex });
    inputNames = table.inputNames;
    resolvedOutputVar = outputVar || table.outputVar;

    const minResult = minimizeQuineMccluskeyWithTrace({
      headers: table.headers,
      terms: isPOS ? table.maxterms : table.minterms,
      dontCares: table.dontCares,
      maxInputs: table.numInputs,
      isPOS,
    });

    cubeData =
      minResult.trace.constantResult !== null
        ? { constant: minResult.trace.constantResult, cubes: [] }
        : cubesFromImplicants(minResult.selectedImplicants, inputNames, isPOS);
  } else {
    const { mgr, root, dcRoot } = compileSpec(spec, mode);
    inputNames = mgr.varNames;
    cubeData = mgr.extractStructuredCubes(root, dcRoot, isPOS);
  }

  let exported;
  const normalizedTarget = String(target).toLowerCase();
  if (normalizedTarget === 'verilog') {
    exported = toVerilog({
      outputVar: resolvedOutputVar,
      cubes: cubeData.cubes,
      constant: cubeData.constant,
      form: normalizedForm,
      inputNames,
      wrapModule,
    });
  } else if (normalizedTarget === 'vhdl') {
    exported = toVHDL({
      outputVar: resolvedOutputVar,
      cubes: cubeData.cubes,
      constant: cubeData.constant,
      form: normalizedForm,
      inputNames,
      wrapModule,
    });
  } else if (normalizedTarget === 'c' || normalizedTarget === 'js') {
    exported = toCExpression({
      outputVar: resolvedOutputVar,
      cubes: cubeData.cubes,
      constant: cubeData.constant,
      form: normalizedForm,
      inputNames,
      dialect,
    });
  } else {
    throw new Error(`Invalid target "${target}". Use "verilog", "vhdl", "c", or "js".`);
  }

  return {
    target: normalizedTarget,
    form: normalizedForm,
    outputVar: resolvedOutputVar,
    inputNames,
    code: exported.code,
    sanitizedIdentifiers: exported.sanitizedAny,
  };
}

/**
 * Tool 5: Build a Gray-code Karnaugh Map and prime-implicant loops (2-4 variables).
 */
export function runBuildKmap({
  headers,
  rows,
  numInputs,
  outputColIndex,
  form = 'SOP',
}) {
  const table = validateTableInput({ rows, headers, numInputs, outputColIndex });
  if (table.numInputs < 2 || table.numInputs > 4) {
    throw new Error(`Karnaugh Maps require 2 to 4 input variables (got ${table.numInputs}).`);
  }

  const normalizedForm = String(form).toUpperCase();
  if (normalizedForm !== 'SOP' && normalizedForm !== 'POS') {
    throw new Error(`Invalid form "${form}". Use "SOP" or "POS".`);
  }
  const isPOS = normalizedForm === 'POS';

  const kmap = buildKMapGrid({
    rows,
    headers: table.headers,
    numInputs: table.numInputs,
    outputColIndex: table.outputColIndex,
  });

  const minResult = minimizeQuineMccluskeyWithTrace({
    headers: table.headers,
    terms: isPOS ? table.maxterms : table.minterms,
    dontCares: table.dontCares,
    maxInputs: table.numInputs,
    isPOS,
  });

  const loops = buildKMapLoops({
    kmap,
    implicants: minResult.selectedImplicants,
    labels: minResult.selectedTermStrings,
  });

  return {
    outputVar: table.outputVar,
    form: normalizedForm,
    expression: minResult.expression,
    rowVars: kmap.rowVars,
    colVars: kmap.colVars,
    rowLabels: kmap.rowLabels,
    colLabels: kmap.colLabels,
    cells: kmap.cells,
    loops,
  };
}
