import React, { useState } from 'react';
import { MAX_BDD_VARS, compareBooleanSpecs } from '../logic/bdd';
import BddViewer from './BddViewer';

const EQ_PRESETS = [
  {
    label: "De Morgan's Law",
    modeA: 'formula',
    specA: '!(A & B)',
    modeB: 'formula',
    specB: "A' + B'",
  },
  {
    label: 'Formula vs Decision Tree',
    modeA: 'formula',
    specA: "A'C + (A & B)",
    modeB: 'tree',
    specB: 'A ? (B ? 1 : 0) : (C ? 1 : 0)',
  },
  {
    label: 'Consensus Theorem',
    modeA: 'formula',
    specA: "(A & B) + (A' & C) + (B & C)",
    modeB: 'formula',
    specB: "(A & B) + (A' & C)",
  },
  {
    label: 'Mismatch Example',
    modeA: 'formula',
    specA: '(A & B) | C',
    modeB: 'formula',
    specB: 'A & (B | C)',
  },
];

export default function EquivalenceChecker({ onBack }) {
  const [modeA, setModeA] = useState('formula');
  const [modeB, setModeB] = useState('formula');
  const [specA, setSpecA] = useState('!(A & B)');
  const [specB, setSpecB] = useState("A' + B'");
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleCompare = () => {
    setError('');
    try {
      const comparison = compareBooleanSpecs({ specA, modeA, specB, modeB });
      setResult(comparison);
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  };

  const applyPreset = (preset) => {
    setModeA(preset.modeA);
    setSpecA(preset.specA);
    setModeB(preset.modeB);
    setSpecB(preset.specB);
    setResult(null);
    setError('');
  };

  const hasVarMismatch =
    result && (result.varsOnlyInA.length > 0 || result.varsOnlyInB.length > 0);

  return (
    <div className="grid-container">
      <div className="glass-panel">
        <div className="table-toolbar" style={{ marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>Equivalence Checker (ROBDD)</h2>
            <p className="subtitle" style={{ margin: '0.25rem 0 0', textAlign: 'left', fontSize: '0.95rem' }}>
              Compare two formulas or decision trees in O(1) after ROBDD construction (up to{' '}
              {MAX_BDD_VARS} combined variables).
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            &larr; Back to Image Upload
          </button>
        </div>

        <div className="preset-row">
          {EQ_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn-mini-pill"
              onClick={() => applyPreset(p)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="eq-grid">
          <div className="eq-input-card">
            <div className="eq-card-header">
              <h3 style={{ margin: 0 }}>Circuit A</h3>
              <div className="mode-toggle-group" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={`mode-btn ${modeA === 'formula' ? 'active' : ''}`}
                  onClick={() => setModeA('formula')}
                >
                  Formula
                </button>
                <button
                  type="button"
                  className={`mode-btn ${modeA === 'tree' ? 'active' : ''}`}
                  onClick={() => setModeA('tree')}
                >
                  Tree
                </button>
              </div>
            </div>
            <textarea
              className="spec-textarea"
              rows={5}
              value={specA}
              onChange={(e) => setSpecA(e.target.value)}
              placeholder={
                modeA === 'formula'
                  ? "e.g. !(A & B) or A'C + (A & B)"
                  : 'e.g. A ? (B ? 1 : 0) : (C ? 1 : 0)'
              }
            />
          </div>

          <div className="eq-input-card">
            <div className="eq-card-header">
              <h3 style={{ margin: 0 }}>Circuit B</h3>
              <div className="mode-toggle-group" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={`mode-btn ${modeB === 'formula' ? 'active' : ''}`}
                  onClick={() => setModeB('formula')}
                >
                  Formula
                </button>
                <button
                  type="button"
                  className={`mode-btn ${modeB === 'tree' ? 'active' : ''}`}
                  onClick={() => setModeB('tree')}
                >
                  Tree
                </button>
              </div>
            </div>
            <textarea
              className="spec-textarea"
              rows={5}
              value={specB}
              onChange={(e) => setSpecB(e.target.value)}
              placeholder={
                modeB === 'formula'
                  ? "e.g. A' + B'"
                  : 'e.g.\nroot: A ? n1 : 0\nn1: B ? 1 : C'
              }
            />
          </div>
        </div>

        <div style={{ marginTop: '1.25rem' }}>
          <button type="button" className="btn" onClick={handleCompare}>
            Check Equivalence
          </button>
        </div>

        {error && <div style={{ color: '#fca5a5', marginTop: '1rem' }}>{error}</div>}
      </div>

      {result && (
        <div className="glass-panel">
          <div className={`eq-banner ${result.equivalent ? 'eq-pass' : 'eq-fail'}`}>
            <div className="eq-banner-title">
              {result.equivalent ? 'Logically Equivalent' : 'Not Equivalent'}
            </div>
            <p className="eq-banner-sub">
              {result.equivalent
                ? `Canonical ROBDD root nodes match identically (node #${result.rootA}) across ${result.mgr.varNames.length} variable${result.mgr.varNames.length === 1 ? '' : 's'}.`
                : `Circuit A outputs ${result.valueA} while Circuit B outputs ${result.valueB} on the counterexample below (root #${result.rootA} vs #${result.rootB}).`}
            </p>
          </div>

          {hasVarMismatch && (
            <div className="eq-warning">
              <strong>Note — Variable mismatch detected:</strong>{' '}
              {result.varsOnlyInA.length > 0 && (
                <span>Only in A: {result.varsOnlyInA.join(', ')}. </span>
              )}
              {result.varsOnlyInB.length > 0 && (
                <span>Only in B: {result.varsOnlyInB.join(', ')}.</span>
              )}
            </div>
          )}

          {!result.equivalent && result.counterexample && (
            <div className="expression-box">
              <h3>Counterexample Assignment</h3>
              <div className="ce-chips">
                {result.mgr.varNames.map((name) => {
                  const isConstrained = result.constrainedVars.includes(name);
                  return (
                    <span
                      key={name}
                      className={`ce-chip ${isConstrained ? 'constrained' : ''}`}
                      title={
                        isConstrained
                          ? 'Required to trigger disagreement'
                          : "Don't-care variable (defaulted to 0)"
                      }
                    >
                      {name} = {result.counterexample[name]}
                      {!isConstrained && ' (X)'}
                    </span>
                  );
                })}
                <span className="ce-chip ce-out-a">A &rarr; {result.valueA}</span>
                <span className="ce-chip ce-out-b">B &rarr; {result.valueB}</span>
              </div>
            </div>
          )}

          <div style={{ marginTop: '1rem' }}>
            <BddViewer
              mgr={result.mgr}
              root={result.equivalent ? result.rootA : result.diffRoot}
            />
            <p className="bdd-caption">
              {result.equivalent
                ? 'Showing the shared canonical ROBDD for both circuits.'
                : 'Showing the difference ROBDD (A XOR B) — every path to 1 is a counterexample.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
