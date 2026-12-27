import React, { useState } from 'react';
import {
  buildKMapGrid,
  buildKMapLoops,
  cycleKMapMintermInRows,
} from '../logic/kmap';

const CELL_SIZE = 68;
const GAP = 6;
const PAD = 6;

function rectPath(rect, inset) {
  const x1 = rect.cStart * (CELL_SIZE + GAP) + inset;
  const y1 = rect.rStart * (CELL_SIZE + GAP) + inset;
  const x2 = (rect.cEnd + 1) * CELL_SIZE + rect.cEnd * GAP - inset;
  const y2 = (rect.rEnd + 1) * CELL_SIZE + rect.rEnd * GAP - inset;
  const rad = 12;

  const rTL = !rect.openTop && !rect.openLeft ? rad : 0;
  const rTR = !rect.openTop && !rect.openRight ? rad : 0;
  const rBR = !rect.openBottom && !rect.openRight ? rad : 0;
  const rBL = !rect.openBottom && !rect.openLeft ? rad : 0;

  const segments = [];
  if (!rect.openTop) {
    segments.push(`M ${x1 + rTL} ${y1} L ${x2 - rTR} ${y1}`);
  }
  if (rTR > 0) {
    segments.push(`M ${x2 - rTR} ${y1} Q ${x2} ${y1} ${x2} ${y1 + rTR}`);
  }
  if (!rect.openRight) {
    segments.push(`M ${x2} ${y1 + rTR} L ${x2} ${y2 - rBR}`);
  }
  if (rBR > 0) {
    segments.push(`M ${x2} ${y2 - rBR} Q ${x2} ${y2} ${x2 - rBR} ${y2}`);
  }
  if (!rect.openBottom) {
    segments.push(`M ${x2 - rBR} ${y2} L ${x1 + rBL} ${y2}`);
  }
  if (rBL > 0) {
    segments.push(`M ${x1 + rBL} ${y2} Q ${x1} ${y2} ${x1} ${y2 - rBL}`);
  }
  if (!rect.openLeft) {
    segments.push(`M ${x1} ${y2 - rBL} L ${x1} ${y1 + rTL}`);
  }
  if (rTL > 0) {
    segments.push(`M ${x1} ${y1 + rTL} Q ${x1} ${y1} ${x1 + rTL} ${y1}`);
  }

  return segments.join(' ');
}

export default function KMapViewer({
  tableData,
  numInputs,
  outputColIndex,
  sopImplicants = [],
  sopLabels = [],
  posImplicants = [],
  posLabels = [],
  onTableDataChange,
}) {
  const [form, setForm] = useState('SOP');
  const [activeLoopIdx, setActiveLoopIdx] = useState(null);

  if (numInputs < 2 || numInputs > 4) return null;

  const kmap = buildKMapGrid({
    rows: tableData.rows,
    headers: tableData.headers,
    numInputs,
    outputColIndex,
  });
  if (!kmap) return null;

  const implicants = form === 'SOP' ? sopImplicants : posImplicants;
  const labels = form === 'SOP' ? sopLabels : posLabels;
  const loops = buildKMapLoops({ kmap, implicants, labels });

  const rowCount = kmap.rowGray.length;
  const colCount = kmap.colGray.length;
  const gridW = colCount * CELL_SIZE + (colCount - 1) * GAP;
  const gridH = rowCount * CELL_SIZE + (rowCount - 1) * GAP;

  const handleCellClick = (minterm) => {
    if (!onTableDataChange) return;
    const nextRows = cycleKMapMintermInRows({
      rows: tableData.rows,
      numInputs,
      outputColIndex,
      minterm,
    });
    onTableDataChange({ ...tableData, rows: nextRows });
  };

  return (
    <div className="expression-box">
      <div className="bdd-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0 }}>Karnaugh Map ({numInputs} Variables)</h3>
          <span className="bdd-meta">
            Click any cell to cycle 0 &rarr; 1 &rarr; X. Hover a term below to isolate its loop.
          </span>
        </div>
        <div className="mode-toggle-group" style={{ margin: 0 }}>
          <button
            type="button"
            className={`mode-btn ${form === 'SOP' ? 'active' : ''}`}
            onClick={() => {
              setForm('SOP');
              setActiveLoopIdx(null);
            }}
          >
            SOP (1s)
          </button>
          <button
            type="button"
            className={`mode-btn ${form === 'POS' ? 'active' : ''}`}
            onClick={() => {
              setForm('POS');
              setActiveLoopIdx(null);
            }}
          >
            POS (0s)
          </button>
        </div>
      </div>

      <div className="kmap-scroll">
        <div className="kmap-wrapper">
          <div className="kmap-axis-corner">
            <span>{kmap.rowVars.join('')}</span>
            <span className="kmap-slash">\</span>
            <span>{kmap.colVars.join('')}</span>
          </div>

          <div
            className="kmap-col-headers"
            style={{
              gridTemplateColumns: `repeat(${colCount}, ${CELL_SIZE}px)`,
              gap: `${GAP}px`,
            }}
          >
            {kmap.colLabels.map((lbl) => (
              <div key={lbl} className="kmap-axis-label">
                {lbl}
              </div>
            ))}
          </div>

          <div
            className="kmap-row-headers"
            style={{
              gridTemplateRows: `repeat(${rowCount}, ${CELL_SIZE}px)`,
              gap: `${GAP}px`,
            }}
          >
            {kmap.rowLabels.map((lbl) => (
              <div key={lbl} className="kmap-axis-label">
                {lbl}
              </div>
            ))}
          </div>

          <div
            className="kmap-grid-stage"
            style={{ width: `${gridW}px`, height: `${gridH}px` }}
          >
            <div
              className="kmap-grid"
              style={{
                gridTemplateColumns: `repeat(${colCount}, ${CELL_SIZE}px)`,
                gridTemplateRows: `repeat(${rowCount}, ${CELL_SIZE}px)`,
                gap: `${GAP}px`,
              }}
            >
              {kmap.cells.flat().map((cell) => (
                <button
                  key={cell.minterm}
                  type="button"
                  className={`kmap-cell ${
                    cell.value === 1 ? 'val-one' : cell.value === 'X' ? 'val-x' : 'val-zero'
                  }`}
                  onClick={() => handleCellClick(cell.minterm)}
                  title={`m${cell.minterm} = ${cell.value} (click to cycle)`}
                >
                  <span className="kmap-cell-val">{cell.value}</span>
                  <span className="kmap-cell-idx">{cell.minterm}</span>
                </button>
              ))}
            </div>

            <svg
              className="kmap-loop-overlay"
              width={gridW + PAD * 2}
              height={gridH + PAD * 2}
              viewBox={`${-PAD} ${-PAD} ${gridW + PAD * 2} ${gridH + PAD * 2}`}
            >
              {loops.map((loop) => {
                const isDimmed = activeLoopIdx !== null && activeLoopIdx !== loop.index;
                const isHighlighted = activeLoopIdx === loop.index;
                const inset = 3 + (loop.index % 4) * 3.5;

                return (
                  <g
                    key={loop.pattern}
                    opacity={isDimmed ? 0.16 : 0.95}
                    style={{ transition: 'opacity 0.15s ease' }}
                  >
                    {loop.rectangles.map((rect, rIdx) => (
                      <g key={rIdx}>
                        <path
                          d={rectPath(rect, inset)}
                          fill="none"
                          stroke={loop.color}
                          strokeWidth={isHighlighted ? 3.5 : 2.5}
                          strokeLinecap="round"
                        />
                        {(rect.openLeft || rect.openRight || rect.openTop || rect.openBottom) && (
                          <rect
                            x={rect.cStart * (CELL_SIZE + GAP) + inset}
                            y={rect.rStart * (CELL_SIZE + GAP) + inset}
                            width={
                              (rect.cEnd - rect.cStart + 1) * CELL_SIZE +
                              (rect.cEnd - rect.cStart) * GAP -
                              inset * 2
                            }
                            height={
                              (rect.rEnd - rect.rStart + 1) * CELL_SIZE +
                              (rect.rEnd - rect.rStart) * GAP -
                              inset * 2
                            }
                            fill={loop.color}
                            fillOpacity={isHighlighted ? 0.14 : 0.06}
                            stroke="none"
                          />
                        )}
                      </g>
                    ))}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {loops.length > 0 && (
        <div className="kmap-legend">
          {loops.map((loop) => (
            <button
              key={loop.pattern}
              type="button"
              className={`kmap-legend-pill ${activeLoopIdx === loop.index ? 'active' : ''}`}
              style={{ borderColor: loop.color }}
              onMouseEnter={() => setActiveLoopIdx(loop.index)}
              onMouseLeave={() => setActiveLoopIdx(null)}
              onFocus={() => setActiveLoopIdx(loop.index)}
              onBlur={() => setActiveLoopIdx(null)}
              onClick={() =>
                setActiveLoopIdx((prev) => (prev === loop.index ? null : loop.index))
              }
            >
              <span className="kmap-dot" style={{ background: loop.color }} />
              <span className="kmap-term-text">{loop.label}</span>
              <span className="kmap-pattern-text">{loop.pattern}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
