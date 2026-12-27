import React, { useState } from 'react';
import {
  MAX_BDD_VARS,
  buildBDDFromFormula,
  buildBDDFromTreeSpec,
} from '../logic/bdd';
import BddViewer from './BddViewer';
import CodeExportPanel from './CodeExportPanel';

const PRESETS = [
  {
    label: 'Majority (Formula)',
    mode: 'formula',
    text: '(A & B) | (B & C) | (A & C)',
  },
  {
    label: 'Decision Tree (Node List)',
    mode: 'tree',
    text: 'root: A ? n1 : n2\nn1: B ? 1 : C\nn2: B ? C : 0',
  },
  {
    label: 'Nested Ternary Tree',
    mode: 'tree',
    text: 'S1 ? (S0 ? D : C) : (S0 ? B : A)',
  },
  {
    label: '16-Var Chain (BDD)',
    mode: 'formula',
    text: '(X1 & X2) | (X3 & X4) | (X5 & X6) | (X7 & X8) | (X9 & X10) | (X11 & X12) | (X13 & X14) | (X15 & X16)',
  },
];

export default function FormulaTreeInput({ onBack, onLoadTruthTable }) {
  const [inputMode, setInputMode] = useState('formula');
  const [outputVar, setOutputVar] = useState('y');
  const [specText, setSpecText] = useState('(A & B) | (B & C) | (A & C)');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleSolve = () => {
    setError('');
    try {
      const compiled =
        inputMode === 'formula'
          ? buildBDDFromFormula(specText)
          : buildBDDFromTreeSpec(specText);

      const sop = compiled.mgr.extractSOP(compiled.root, compiled.dcRoot);
      const pos = compiled.mgr.extractPOS(compiled.root, compiled.dcRoot);
      const sopCubeData = compiled.mgr.extractStructuredCubes(
        compiled.root,
        compiled.dcRoot,
        false
      );
      const posCubeData = compiled.mgr.extractStructuredCubes(
        compiled.root,
        compiled.dcRoot,
        true
      );
      setResult({ ...compiled, sop, pos, sopCubeData, posCubeData });
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  };

  const handleApplyPreset = (preset) => {
    setInputMode(preset.mode);
    setSpecText(preset.text);
    setError('');
    setResult(null);
  };

  const handleExportTruthTable = () => {
    if (!result || result.mgr.varNames.length > 5) return;
    const n = result.mgr.varNames.length;
    const totalRows = 1 << n;
    const rows = [];

    for (let m = 0; m < totalRows; m++) {
      let node = result.root;
      const bits = [];
      for (let i = 0; i < n; i++) {
        const bit = (m >> (n - 1 - i)) & 1;
        bits.push(bit);
        node = result.mgr.cofactor(node, i, bit);
      }
      const outBit = node === result.mgr.ONE ? 1 : 0;
      rows.push([...bits, outBit]);
    }

    onLoadTruthTable({
      headers: [...result.mgr.varNames, outputVar || 'y'],
      rows,
    });
  };

  return (
    <div className="grid-container">
      <div className="glass-panel">
        <div className="table-toolbar" style={{ marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>Formula &amp; Decision Tree (BDD)</h2>
            <p className="subtitle" style={{ margin: '0.25rem 0 0', textAlign: 'left', fontSize: '0.95rem' }}>
              Supports up to {MAX_BDD_VARS} variables using Reduced Ordered BDDs.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            ← Back to Image Upload
          </button>
        </div>

        <div className="mode-toggle-group" style={{ justifyContent: 'flex-start' }}>
          <button
            type="button"
            className={`mode-btn ${inputMode === 'formula' ? 'active' : ''}`}
            onClick={() => setInputMode('formula')}
          >
            Boolean Formula
          </button>
          <button
            type="button"
            className={`mode-btn ${inputMode === 'tree' ? 'active' : ''}`}
            onClick={() => setInputMode('tree')}
          >
            Decision Tree / BDD
          </button>
        </div>

        <div className="preset-row">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn-mini-pill"
              onClick={() => handleApplyPreset(p)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem', alignItems: 'center' }}>
          <label style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
            Output Variable:
          </label>
          <input
            type="text"
            value={outputVar}
            onChange={(e) => setOutputVar(e.target.value)}
            style={{ width: '110px', padding: '0.45rem 0.75rem' }}
          />
        </div>

        <textarea
          className="spec-textarea"
          rows={5}
          value={specText}
          onChange={(e) => setSpecText(e.target.value)}
          placeholder={
            inputMode === 'formula'
              ? "e.g. (A & B) | (!C & D)  or  A'B + C'D"
              : 'e.g.\nroot: A ? n1 : 0\nn1: B ? 1 : C\n\nor nested: A ? (B ? 1 : C) : 0'
          }
        />

        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={handleSolve}>
            Build BDD &amp; Minimize
          </button>
          {result && result.mgr.varNames.length <= 5 && (
            <button type="button" className="btn btn-secondary" onClick={handleExportTruthTable}>
              Open as Truth Table ({1 << result.mgr.varNames.length} rows)
            </button>
          )}
        </div>

        {error && <div style={{ color: '#fca5a5', marginTop: '1rem' }}>{error}</div>}
      </div>

      {result && (
        <div className="glass-panel">
          <h2 style={{ marginTop: 0 }}>
            BDD Results ({result.mgr.varNames.length} / {MAX_BDD_VARS} variables)
          </h2>

          <div className="expression-box">
            <h3>Minimized AND-OR (ISOP)</h3>
            <div className="expression-value">
              {outputVar || 'y'} = {result.sop}
            </div>
          </div>

          <div className="expression-box">
            <h3>Minimized OR-AND (IPOS)</h3>
            <div className="expression-value">
              {outputVar || 'y'} = {result.pos}
            </div>
          </div>

          <BddViewer mgr={result.mgr} root={result.root} />

          <CodeExportPanel
            outputVar={outputVar || 'y'}
            inputNames={result.mgr.varNames}
            sopCubeData={result.sopCubeData}
            posCubeData={result.posCubeData}
          />
        </div>
      )}
    </div>
  );
}
