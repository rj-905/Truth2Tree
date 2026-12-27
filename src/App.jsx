import React, { useState } from 'react';
import ImageUploader from './components/ImageUploader';
import TruthTableViewer from './components/TruthTableViewer';
import ExpressionResult from './components/ExpressionResult';
import FormulaTreeInput from './components/FormulaTreeInput';
import EquivalenceChecker from './components/EquivalenceChecker';
import { generateVariableNames } from './logic/core';

function App() {
  const [tableData, setTableData] = useState(null);
  const [activeView, setActiveView] = useState('upload'); // 'upload' | 'formula' | 'equivalence'

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';

  const handleTableExtracted = (data) => {
    if (!data?.rows || data.rows.length === 0) return;

    const totalCols = data.rows[0].length;
    const numInputs = Math.max(1, totalCols - 1);
    let headers = data.headers;

    if (!headers || headers.length !== totalCols) {
      const generated = generateVariableNames(numInputs);
      headers = [...generated, 'y'];
    }

    setActiveView('upload');
    setTableData({ headers, rows: data.rows, numInputs });
  };

  const handleReset = () => {
    setTableData(null);
    setActiveView('upload');
  };

  return (
    <div className="app-container">
      <h1 className="title">Boolean Extractor</h1>
      <p className="subtitle">From pixels, formulas, and decision trees to pure logic</p>

      {tableData ? (
        <div className="grid-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0 }}>Extraction Complete</h2>
            <button type="button" className="btn" onClick={handleReset}>
              Upload New Image
            </button>
          </div>

          <TruthTableViewer tableData={tableData} onTableDataChange={setTableData} />

          <ExpressionResult tableData={tableData} onTableDataChange={setTableData} />
        </div>
      ) : activeView === 'formula' ? (
        <FormulaTreeInput
          onBack={() => setActiveView('upload')}
          onLoadTruthTable={handleTableExtracted}
        />
      ) : activeView === 'equivalence' ? (
        <EquivalenceChecker onBack={() => setActiveView('upload')} />
      ) : (
        <ImageUploader
          apiKey={apiKey}
          onTableExtracted={handleTableExtracted}
          onOpenFormulaTree={() => setActiveView('formula')}
          onOpenEquivalence={() => setActiveView('equivalence')}
        />
      )}
    </div>
  );
}

export default App;
