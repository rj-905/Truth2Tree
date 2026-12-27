import React, { forwardRef } from 'react';

const MAX_SCHEMATIC_TERMS = 24;

function AndGate({ x, y, width = 56, height = 40 }) {
  const half = height / 2;
  const straight = width - half;
  return (
    <path
      d={`M ${x} ${y} L ${x + straight} ${y} A ${half} ${half} 0 0 1 ${x + straight} ${y + height} L ${x} ${y + height} Z`}
      fill="#0f294d"
      stroke="#ffffff"
      strokeWidth="2"
    />
  );
}

function OrGate({ x, y, width = 58, height = 40 }) {
  const half = height / 2;
  return (
    <path
      d={`M ${x} ${y} Q ${x + 14} ${y + half} ${x} ${y + height} Q ${x + width * 0.62} ${y + height} ${x + width} ${y + half} Q ${x + width * 0.62} ${y} ${x} ${y} Z`}
      fill="#0f294d"
      stroke="#ffffff"
      strokeWidth="2"
    />
  );
}

function NotGate({ x, y, height = 28 }) {
  const half = height / 2;
  return (
    <g>
      <path
        d={`M ${x} ${y} L ${x + 28} ${y + half} L ${x} ${y + height} Z`}
        fill="#0f294d"
        stroke="#ffffff"
        strokeWidth="2"
      />
      <circle cx={x + 32} cy={y + half} r="4" fill="#0a192f" stroke="#ffffff" strokeWidth="2" />
    </g>
  );
}

const GateSchematicViewer = forwardRef(function GateSchematicViewer(
  { outputVar = 'y', cubes = [], constant = null, form = 'SOP' },
  ref
) {
  const isPOS = form === 'POS';

  if (cubes.length > MAX_SCHEMATIC_TERMS) {
    return (
      <div className="schematic-notice">
        Schematic has {cubes.length} terms (display limit is {MAX_SCHEMATIC_TERMS}). Use Verilog,
        VHDL, or C/JS export for large circuits.
      </div>
    );
  }

  // Case 1: Constant 0 or 1
  if (constant !== null || cubes.length === 0) {
    const val = constant ?? (isPOS ? '1' : '0');
    return (
      <div className="bdd-svg-scroll">
        <svg ref={ref} width="320" height="90" viewBox="0 0 320 90" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="0" width="320" height="90" rx="10" fill="#0a192f" />
          <rect x="44" y="25" width="44" height="40" rx="8" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
          <text x="66" y="45" textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontWeight="700" fontSize="18" fontFamily="monospace">
            {val}
          </text>
          <line x1="88" y1="45" x2="232" y2="45" stroke="#60a5fa" strokeWidth="2.5" />
          <circle cx="232" cy="45" r="4" fill="#60a5fa" />
          <text x="246" y="45" dominantBaseline="central" fill="#ffffff" fontWeight="700" fontSize="16" fontFamily="monospace">
            {outputVar}
          </text>
        </svg>
      </div>
    );
  }

  // Case 2: Single literal (direct wire or NOT gate)
  if (cubes.length === 1 && cubes[0].length === 1) {
    const lit = cubes[0][0];
    return (
      <div className="bdd-svg-scroll">
        <svg ref={ref} width="380" height="90" viewBox="0 0 380 90" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="0" width="380" height="90" rx="10" fill="#0a192f" />
          <text x="46" y="45" textAnchor="end" dominantBaseline="central" fill="#ffffff" fontWeight="700" fontSize="15" fontFamily="monospace">
            {lit.varName}
          </text>
          {lit.negated ? (
            <>
              <line x1="56" y1="45" x2="165" y2="45" stroke="#cbd5e1" strokeWidth="2" />
              <NotGate x={165} y={31} />
              <line x1="201" y1="45" x2="300" y2="45" stroke="#60a5fa" strokeWidth="2.5" />
            </>
          ) : (
            <line x1="56" y1="45" x2="300" y2="45" stroke="#60a5fa" strokeWidth="2.5" />
          )}
          <circle cx="300" cy="45" r="4" fill="#60a5fa" />
          <text x="314" y="45" dominantBaseline="central" fill="#ffffff" fontWeight="700" fontSize="16" fontFamily="monospace">
            {outputVar}
          </text>
        </svg>
      </div>
    );
  }

  // General two-level schematic (or single level-1 gate if cubes.length === 1)
  const inputs = [];
  const inputSet = new Set();
  for (const cube of cubes) {
    for (const lit of cube) {
      if (!inputSet.has(lit.varName)) {
        inputSet.add(lit.varName);
        inputs.push(lit.varName);
      }
    }
  }

  const railStartX = 76;
  const railSpacing = 28;
  const railEndX = railStartX + (inputs.length - 1) * railSpacing;
  const railXByVar = new Map();
  inputs.forEach((v, idx) => railXByVar.set(v, railStartX + idx * railSpacing));

  const singleTermOnly = cubes.length === 1;
  const gate1X = Math.max(210, railEndX + 54);
  const gate1W = 58;
  const gate2X = gate1X + gate1W + 96;
  const gate2W = 58;
  const svgW = singleTermOnly ? gate1X + gate1W + 115 : gate2X + gate2W + 100;

  let cursorY = 58;
  const termLayouts = cubes.map((cube) => {
    const h = Math.max(40, cube.length * 14 + 14);
    const y = cursorY;
    const centerY = y + h / 2;
    cursorY += h + 26;
    return { cube, y, h, centerY };
  });

  const svgH = Math.max(150, cursorY + 20);
  const gate2H = Math.max(52, Math.min(120, cubes.length * 18 + 20));
  const gate2Y = (termLayouts[0].centerY + termLayouts[termLayouts.length - 1].centerY) / 2 - gate2H / 2;
  const gate2CenterY = gate2Y + gate2H / 2;
  const outEndX = singleTermOnly ? gate1X + gate1W + 58 : gate2X + gate2W + 48;
  const outY = singleTermOnly ? termLayouts[0].centerY : gate2CenterY;

  return (
    <div className="bdd-svg-scroll">
      <svg
        ref={ref}
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="0" y="0" width={svgW} height={svgH} rx="10" fill="#0a192f" />

        {/* Vertical input bus rails */}
        {inputs.map((name) => {
          const rx = railXByVar.get(name);
          return (
            <g key={`rail-${name}`}>
              <text
                x={rx}
                y="26"
                textAnchor="middle"
                fill="#93c5fd"
                fontWeight="700"
                fontSize={name.length > 3 ? '10' : '13'}
                fontFamily="monospace"
              >
                {name}
              </text>
              <line x1={rx} y1="36" x2={rx} y2={svgH - 20} stroke="#334155" strokeWidth="2" />
            </g>
          );
        })}

        {/* Wires from input rails to Level-1 gates */}
        {termLayouts.map((tl, tIdx) =>
          tl.cube.map((lit, lIdx) => {
            const rx = railXByVar.get(lit.varName);
            const pinY = tl.y + ((lIdx + 1) * tl.h) / (tl.cube.length + 1);
            const gateLeftOffset = isPOS ? 6 : 0;
            const bubbleOffset = lit.negated ? 8 : 0;
            return (
              <g key={`wire-${tIdx}-${lIdx}`}>
                <circle cx={rx} cy={pinY} r="3" fill="#cbd5e1" />
                <line
                  x1={rx}
                  y1={pinY}
                  x2={gate1X + gateLeftOffset - bubbleOffset}
                  y2={pinY}
                  stroke={lit.negated ? '#fbbf24' : '#cbd5e1'}
                  strokeWidth="1.8"
                />
                {lit.negated && (
                  <circle
                    cx={gate1X + gateLeftOffset - 4}
                    cy={pinY}
                    r="4"
                    fill="#0a192f"
                    stroke="#fbbf24"
                    strokeWidth="1.8"
                  />
                )}
              </g>
            );
          })
        )}

        {/* Connections from Level-1 gates to Level-2 collector gate */}
        {!singleTermOnly &&
          termLayouts.map((tl, tIdx) => {
            const startX = gate1X + gate1W;
            const startY = tl.centerY;
            const endX = gate2X + (isPOS ? 0 : 6);
            const endY = gate2Y + ((tIdx + 1) * gate2H) / (termLayouts.length + 1);
            const midX = startX + 26 + (tIdx % 4) * 10;
            return (
              <path
                key={`bus-${tIdx}`}
                d={`M ${startX} ${startY} L ${midX} ${startY} L ${midX} ${endY} L ${endX} ${endY}`}
                fill="none"
                stroke="#60a5fa"
                strokeWidth="2"
              />
            );
          })}

        {/* Level-1 gates (AND for SOP, OR for POS) */}
        {termLayouts.map((tl, tIdx) =>
          isPOS ? (
            <OrGate key={`g1-${tIdx}`} x={gate1X} y={tl.y} width={gate1W} height={tl.h} />
          ) : (
            <AndGate key={`g1-${tIdx}`} x={gate1X} y={tl.y} width={gate1W} height={tl.h} />
          )
        )}

        {/* Level-2 collector gate (OR for SOP, AND for POS) */}
        {!singleTermOnly &&
          (isPOS ? (
            <AndGate x={gate2X} y={gate2Y} width={gate2W} height={gate2H} />
          ) : (
            <OrGate x={gate2X} y={gate2Y} width={gate2W} height={gate2H} />
          ))}

        {/* Output wire & label */}
        <line
          x1={singleTermOnly ? gate1X + gate1W : gate2X + gate2W}
          y1={outY}
          x2={outEndX}
          y2={outY}
          stroke="#60a5fa"
          strokeWidth="2.5"
        />
        <circle cx={outEndX} cy={outY} r="4" fill="#60a5fa" />
        <text
          x={outEndX + 12}
          y={outY}
          dominantBaseline="central"
          fill="#ffffff"
          fontWeight="700"
          fontSize="16"
          fontFamily="monospace"
        >
          {outputVar}
        </text>
      </svg>
    </div>
  );
});

export default GateSchematicViewer;
