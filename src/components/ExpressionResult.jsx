import React from 'react';
import { processTruthTable } from '../logic/core';
import { generateCanonicalSOP } from '../logic/sop_implementation';
import { generateCanonicalPOS } from '../logic/pos_implementation';
import { minimizeQuineMccluskeyWithTrace } from '../logic/simplified';
import { cubesFromImplicants } from '../logic/exporters';
import { buildBDDFromTruthTable } from '../logic/bdd';
import BddViewer from './BddViewer';
import KMapViewer from './KMapViewer';
import SolverTrace from './SolverTrace';
import CodeExportPanel from './CodeExportPanel';

// Parse _text or _{text} and render it as a true subscript
const renderExpression = (expr, prefix = '') => {
  if (!expr) return null;
  const parts = expr.split(/_(?:\{([^}]+)\}|([A-Za-z0-9]+))/g);
  const nodes = [];

  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) {
      nodes.push(<span key={`${prefix}-t-${i}`}>{parts[i]}</span>);
    }
    const sub = parts[i + 1] ?? parts[i + 2];
    if (sub) {
      nodes.push(
        <sub key={`${prefix}-s-${i}`} style={{ fontSize: '0.75em' }}>
          {sub}
        </sub>
      );
    }
  }
  return nodes;
};

export default function ExpressionResult({ tableData, onTableDataChange }) {
  if (!tableData || tableData.rows.length === 0) return null;

  const totalCols = tableData.rows[0].length;
  const numInputs =
    typeof tableData.numInputs === 'number' ? tableData.numInputs : Math.max(1, totalCols - 1);

  const outputIndices = Array.from(
    { length: totalCols - numInputs },
    (_, idx) => numInputs + idx
  );

  return (
    <div className="glass-panel">
      <h2 style={{ marginTop: 0 }}>Results</h2>

      {outputIndices.map((outColIdx) => {
        const { minterms, maxterms, dontCares, headers } = processTruthTable({
          rows: tableData.rows,
          headers: tableData.headers,
          numInputs,
          outputColIndex: outColIdx,
        });

        const inputNames = headers.slice(0, numInputs);
        const sopCanonical = generateCanonicalSOP({ headers, minterms, maxInputs: numInputs });
        const posCanonical = generateCanonicalPOS({ headers, maxterms, maxInputs: numInputs });

        const sopResult = minimizeQuineMccluskeyWithTrace({
          headers,
          terms: minterms,
          dontCares,
          maxInputs: numInputs,
          isPOS: false,
        });
        const posResult = minimizeQuineMccluskeyWithTrace({
          headers,
          terms: maxterms,
          dontCares,
          maxInputs: numInputs,
          isPOS: true,
        });

        const sopCubeData =
          sopResult.trace.constantResult !== null
            ? { constant: sopResult.trace.constantResult, cubes: [] }
            : cubesFromImplicants(sopResult.selectedImplicants, inputNames, false);
        const posCubeData =
          posResult.trace.constantResult !== null
            ? { constant: posResult.trace.constantResult, cubes: [] }
            : cubesFromImplicants(posResult.selectedImplicants, inputNames, true);

        const outputVar = headers[outColIdx] || 'y';
        const { mgr: bddMgr, root: bddRoot } = buildBDDFromTruthTable({
          rows: tableData.rows,
          headers,
          numInputs,
          outputColIndex: outColIdx,
        });

        return (
          <div key={outColIdx} className="output-result-group">
            {outputIndices.length > 1 && (
              <h3 className="output-group-heading">
                Output: {renderExpression(outputVar, `heading-${outColIdx}`)}
              </h3>
            )}

            <div className="expression-box">
              <h3>Canonical AND-OR (SOP)</h3>
              <div className="expression-value">
                {renderExpression(outputVar, `out-sop-can-${outColIdx}`)} ={' '}
                {renderExpression(sopCanonical, `sop-can-${outColIdx}`) || '0'}
              </div>
            </div>

            <div className="expression-box">
              <h3>Simplified AND-OR (Quine-McCluskey)</h3>
              <div className="expression-value">
                {renderExpression(outputVar, `out-sop-sim-${outColIdx}`)} ={' '}
                {renderExpression(sopResult.expression, `sop-sim-${outColIdx}`) || '0'}
              </div>
            </div>

            <div className="expression-box">
              <h3>Canonical OR-AND (POS)</h3>
              <div className="expression-value">
                {renderExpression(outputVar, `out-pos-can-${outColIdx}`)} ={' '}
                {renderExpression(posCanonical, `pos-can-${outColIdx}`) || '1'}
              </div>
            </div>

            <div className="expression-box">
              <h3>Simplified OR-AND (Quine-McCluskey)</h3>
              <div className="expression-value">
                {renderExpression(outputVar, `out-pos-sim-${outColIdx}`)} ={' '}
                {renderExpression(posResult.expression, `pos-sim-${outColIdx}`) || '1'}
              </div>
            </div>

            <KMapViewer
              tableData={tableData}
              numInputs={numInputs}
              outputColIndex={outColIdx}
              sopImplicants={sopResult.selectedImplicants}
              sopLabels={sopResult.selectedTermStrings}
              posImplicants={posResult.selectedImplicants}
              posLabels={posResult.selectedTermStrings}
              onTableDataChange={onTableDataChange}
            />

            <SolverTrace sopTrace={sopResult.trace} posTrace={posResult.trace} />

            <CodeExportPanel
              outputVar={outputVar}
              inputNames={inputNames}
              sopCubeData={sopCubeData}
              posCubeData={posCubeData}
            />

            <BddViewer mgr={bddMgr} root={bddRoot} />
          </div>
        );
      })}
    </div>
  );
}
