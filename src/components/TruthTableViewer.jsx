import React from 'react';

export default function TruthTableViewer({ tableData, onTableDataChange }) {
  if (!tableData || tableData.rows.length === 0) return null;

  const totalCols = tableData.rows[0].length;
  const numInputs =
    typeof tableData.numInputs === 'number' ? tableData.numInputs : Math.max(1, totalCols - 1);

  const toggleCell = (rowIndex, colIndex) => {
    const isOutput = colIndex >= numInputs;
    const current = tableData.rows[rowIndex][colIndex];

    let nextValue;
    if (isOutput) {
      // Output columns cycle: 0 -> 1 -> X -> 0
      if (current === 0 || current === '0') nextValue = 1;
      else if (current === 1 || current === '1') nextValue = 'X';
      else nextValue = 0;
    } else {
      // Input columns toggle: 0 <-> 1
      nextValue = current === 1 || current === '1' ? 0 : 1;
    }

    const newRows = tableData.rows.map((r, rIdx) =>
      rIdx === rowIndex ? r.map((c, cIdx) => (cIdx === colIndex ? nextValue : c)) : r
    );
    onTableDataChange({ ...tableData, rows: newRows });
  };

  const handleHeaderChange = (colIndex, value) => {
    const newHeaders = [...tableData.headers];
    newHeaders[colIndex] = value;
    onTableDataChange({ ...tableData, headers: newHeaders });
  };

  const handleAddRow = () => {
    const newRow = Array.from({ length: totalCols }, () => 0);
    onTableDataChange({ ...tableData, rows: [...tableData.rows, newRow] });
  };

  const handleDeleteRow = (rowIndex) => {
    if (tableData.rows.length <= 1) return;
    const newRows = tableData.rows.filter((_, idx) => idx !== rowIndex);
    onTableDataChange({ ...tableData, rows: newRows });
  };

  const handleNumInputsChange = (delta) => {
    const next = numInputs + delta;
    if (next < 1 || next >= totalCols) return;
    onTableDataChange({ ...tableData, numInputs: next });
  };

  return (
    <div className="glass-panel" style={{ overflowX: 'auto' }}>
      <div className="table-toolbar">
        <div>
          <h2 style={{ margin: 0 }}>Verify & Edit Truth Table</h2>
          <p className="subtitle" style={{ margin: '0.25rem 0 0', textAlign: 'left', fontSize: '0.95rem' }}>
            Click any bit cell to toggle (outputs cycle 0 → 1 → X). Edit headers directly.
          </p>
        </div>
        <div className="toolbar-controls">
          {totalCols > 2 && (
            <div className="input-count-control">
              <span>Outputs: {totalCols - numInputs}</span>
              <button
                type="button"
                className="btn-mini"
                onClick={() => handleNumInputsChange(-1)}
                disabled={numInputs <= 1}
                title="Add output column"
              >
                +
              </button>
              <button
                type="button"
                className="btn-mini"
                onClick={() => handleNumInputsChange(1)}
                disabled={numInputs >= totalCols - 1}
                title="Remove output column"
              >
                −
              </button>
            </div>
          )}
          <button type="button" className="btn btn-secondary" onClick={handleAddRow}>
            + Add Row
          </button>
        </div>
      </div>

      <table style={{ marginTop: '1.25rem' }}>
        <thead>
          <tr>
            {tableData.headers.map((h, i) => (
              <th key={i} className={i >= numInputs ? 'output-col-header' : ''}>
                <input
                  type="text"
                  value={h}
                  onChange={(e) => handleHeaderChange(i, e.target.value)}
                  className="table-cell-input"
                  style={{ width: 'auto', minWidth: '48px' }}
                />
              </th>
            ))}
            <th style={{ width: '48px' }}></th>
          </tr>
        </thead>
        <tbody>
          {tableData.rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => {
                const isOutput = cIdx >= numInputs;
                return (
                  <td
                    key={cIdx}
                    className={isOutput ? 'output-col-cell' : ''}
                  >
                    <button
                      type="button"
                      className={`bit-toggle-btn ${cell === 'X' ? 'dont-care' : ''}`}
                      onClick={() => toggleCell(rIdx, cIdx)}
                    >
                      {cell}
                    </button>
                  </td>
                );
              })}
              <td>
                <button
                  type="button"
                  className="btn-delete-row"
                  onClick={() => handleDeleteRow(rIdx)}
                  disabled={tableData.rows.length <= 1}
                  title="Delete row"
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
