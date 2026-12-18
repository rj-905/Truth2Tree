import React, { useState } from 'react';

export default function BddViewer({ mgr, root }) {
  const [showText, setShowText] = useState(false);
  if (!mgr || root === undefined || root === null) return null;

  const reachable = mgr.getReachableNodes(root);
  const internalNodes = reachable.filter((n) => n.id !== mgr.ZERO && n.id !== mgr.ONE);
  const terminals = reachable.filter((n) => n.id === mgr.ZERO || n.id === mgr.ONE);
  const treeText = mgr.formatTreeText(root);

  // Group internal nodes by variable level
  const levelMap = new Map();
  for (const node of internalNodes) {
    if (!levelMap.has(node.varIdx)) levelMap.set(node.varIdx, []);
    levelMap.get(node.varIdx).push(node);
  }
  const sortedLevels = Array.from(levelMap.keys()).sort((a, b) => a - b);
  const rows = sortedLevels.map((vIdx) => levelMap.get(vIdx));
  if (terminals.length > 0) {
    rows.push(terminals.sort((a, b) => a.id - b.id));
  }

  const maxPerRow = Math.max(1, ...rows.map((r) => r.length));
  const colSpacing = 110;
  const rowSpacing = 76;
  const svgWidth = Math.max(360, maxPerRow * colSpacing + 80);
  const svgHeight = Math.max(140, rows.length * rowSpacing + 40);

  const positions = new Map();
  rows.forEach((rowNodes, rIdx) => {
    const y = 45 + rIdx * rowSpacing;
    const totalW = (rowNodes.length - 1) * colSpacing;
    const startX = svgWidth / 2 - totalW / 2;
    rowNodes.forEach((node, cIdx) => {
      positions.set(node.id, { x: startX + cIdx * colSpacing, y });
    });
  });

  const tooLargeForSvg = reachable.length > 60;

  return (
    <div className="expression-box bdd-viewer-box">
      <div className="bdd-header">
        <div>
          <h3 style={{ margin: 0 }}>Decision Diagram (ROBDD Tree)</h3>
          <span className="bdd-meta">
            {internalNodes.length} decision node{internalNodes.length === 1 ? '' : 's'} ·{' '}
            {mgr.varNames.length} variable{mgr.varNames.length === 1 ? '' : 's'}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem' }}
          onClick={() => setShowText((v) => !v)}
        >
          {showText ? 'Hide Tree Text' : 'Show Tree Text'}
        </button>
      </div>

      {!tooLargeForSvg ? (
        <>
          <div className="bdd-legend">
            <span>
              <span className="legend-line solid" /> 1-branch (True)
            </span>
            <span>
              <span className="legend-line dashed" /> 0-branch (False)
            </span>
          </div>

          <div className="bdd-svg-scroll">
            <svg width={svgWidth} height={svgHeight} className="bdd-svg">
              {/* Edges */}
              {internalNodes.map((node) => {
                const from = positions.get(node.id);
                const lowPos = positions.get(node.low);
                const highPos = positions.get(node.high);
                if (!from || !lowPos || !highPos) return null;

                return (
                  <g key={`edges-${node.id}`}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={lowPos.x}
                      y2={lowPos.y}
                      stroke="#cbd5e1"
                      strokeWidth="2"
                      strokeDasharray="6,4"
                      opacity="0.85"
                    />
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={highPos.x}
                      y2={highPos.y}
                      stroke="#60a5fa"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })}

              {/* Nodes */}
              {reachable.map((node) => {
                const pos = positions.get(node.id);
                if (!pos) return null;
                const isTerminal = node.id === mgr.ZERO || node.id === mgr.ONE;

                if (isTerminal) {
                  return (
                    <g key={`node-${node.id}`} transform={`translate(${pos.x}, ${pos.y})`}>
                      <rect
                        x="-18"
                        y="-18"
                        width="36"
                        height="36"
                        rx="8"
                        fill={node.id === mgr.ONE ? '#2563eb' : '#1e293b'}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontWeight="700"
                        fontSize="15"
                      >
                        {node.id}
                      </text>
                    </g>
                  );
                }

                const label = mgr.varNames[node.varIdx];
                return (
                  <g key={`node-${node.id}`} transform={`translate(${pos.x}, ${pos.y})`}>
                    <circle
                      r="22"
                      fill="#0f294d"
                      stroke={node.id === root ? '#60a5fa' : '#ffffff'}
                      strokeWidth={node.id === root ? '3' : '2'}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontWeight="600"
                      fontSize={label.length > 3 ? '11' : '14'}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      ) : (
        <p style={{ color: 'var(--text-muted)', margin: '0.75rem 0' }}>
          Diagram has {reachable.length} nodes (too large for inline SVG). View the text tree below.
        </p>
      )}

      {(showText || tooLargeForSvg) && (
        <pre className="bdd-text-export">{treeText}</pre>
      )}
    </div>
  );
}
