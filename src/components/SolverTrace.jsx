import React, { useState } from 'react';

export default function SolverTrace({ sopTrace, posTrace }) {
  const [open, setOpen] = useState(false);
  const [activeForm, setActiveForm] = useState('SOP');

  if (!sopTrace && !posTrace) return null;

  const trace = activeForm === 'SOP' ? sopTrace : posTrace;
  const termWord = trace?.isPOS ? 'Maxterm' : 'Minterm';
  const termPrefix = trace?.isPOS ? 'M' : 'm';

  const colCoverCounts =
    trace?.chart?.columns.map((_, cIdx) =>
      trace.chart.rows.reduce((sum, r) => sum + (r.covers[cIdx] ? 1 : 0), 0)
    ) || [];

  return (
    <div className="expression-box">
      <div className="bdd-header">
        <div>
          <h3 style={{ margin: 0 }}>Step-by-Step Solver Trace</h3>
          <span className="bdd-meta">
            Quine-McCluskey grouping rounds, Prime Implicant chart &amp; Petrick&apos;s Method.
          </span>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem' }}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide Trace' : 'Show Step-by-Step Solution'}
        </button>
      </div>

      {open && trace && (
        <div className="trace-body">
          <div className="mode-toggle-group" style={{ justifyContent: 'flex-start', marginBottom: '1rem' }}>
            <button
              type="button"
              className={`mode-btn ${activeForm === 'SOP' ? 'active' : ''}`}
              onClick={() => setActiveForm('SOP')}
            >
              SOP Trace (Minterms)
            </button>
            <button
              type="button"
              className={`mode-btn ${activeForm === 'POS' ? 'active' : ''}`}
              onClick={() => setActiveForm('POS')}
            >
              POS Trace (Maxterms)
            </button>
          </div>

          {trace.constantResult !== null ? (
            <p className="bdd-meta" style={{ fontSize: '0.95rem' }}>
              Trivial constant function ({trace.constantResult}): no grouping rounds needed.
            </p>
          ) : (
            <>
              {/* 1. Grouping & Combining Rounds */}
              <div className="trace-section">
                <h4>1. Popcount Grouping &amp; Combining Rounds</h4>
                <div className="trace-rounds">
                  {trace.rounds.map((round) => (
                    <div key={round.roundIndex} className="trace-round-card">
                      <div className="trace-round-title">Round {round.roundIndex + 1}</div>
                      <table className="trace-table">
                        <thead>
                          <tr>
                            <th>#1s</th>
                            <th>Pattern</th>
                            <th>{termWord}s</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {round.groups.map((grp) =>
                            grp.items.map((item, idx) => (
                              <tr key={`${grp.onesCount}-${item.pattern}`}>
                                <td>{idx === 0 ? grp.onesCount : ''}</td>
                                <td className="trace-mono">{item.pattern}</td>
                                <td className="trace-mono">{item.sources.join(', ')}</td>
                                <td>
                                  {item.merged ? (
                                    <span className="trace-badge merged">Merged</span>
                                  ) : (
                                    <span className="trace-badge pi">PI</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Prime Implicant Chart */}
              <div className="trace-section">
                <h4>2. Prime Implicant Coverage Chart</h4>
                <div style={{ overflowX: 'auto' }}>
                  <table className="trace-table trace-chart-table">
                    <thead>
                      <tr>
                        <th>Prime Implicant</th>
                        <th>Pattern</th>
                        {trace.chart.columns.map((col, cIdx) => (
                          <th
                            key={col.decimal}
                            className={colCoverCounts[cIdx] === 1 ? 'trace-col-epi' : ''}
                          >
                            {termPrefix}
                            {col.decimal}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {trace.chart.rows.map((row) => (
                        <tr
                          key={row.pattern}
                          className={
                            row.isEssential ? 'trace-row-epi' : row.isSelected ? 'trace-row-sel' : ''
                          }
                        >
                          <td className="trace-mono">
                            {row.label}
                            {row.isEssential && <span className="trace-tag">EPI</span>}
                          </td>
                          <td className="trace-mono">{row.pattern}</td>
                          {row.covers.map((isCovered, cIdx) => (
                            <td
                              key={cIdx}
                              className={colCoverCounts[cIdx] === 1 && isCovered ? 'trace-cell-epi' : ''}
                            >
                              {isCovered ? 'X' : ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Essential Prime Implicants */}
              <div className="trace-section">
                <h4>3. Essential Prime Implicants (EPIs)</h4>
                {trace.essentialPIs.length === 0 ? (
                  <p className="bdd-meta">
                    No essential prime implicants found — cyclic chart resolved with Petrick&apos;s Method.
                  </p>
                ) : (
                  <div className="ce-chips">
                    {trace.essentialPIs.map((epi) => (
                      <span key={epi.pattern} className="ce-chip constrained">
                        {epi.label} (forced by {termPrefix}
                        {epi.soleTerm})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Petrick's Method (only when remaining terms exist) */}
              {trace.petrick && (
                <div className="trace-section">
                  <h4>4. Petrick&apos;s Method (Remaining Uncovered Terms)</h4>
                  {trace.petrick.usedFallback && (
                    <p className="eq-warning" style={{ marginBottom: '0.75rem' }}>
                      Chart exceeded exact expansion cap; greedy minimum-literal fallback used.
                    </p>
                  )}
                  <div className="ce-chips" style={{ marginBottom: '0.75rem' }}>
                    {trace.petrick.remainingPIs.map((pi) => (
                      <span key={pi.id} className="ce-chip">
                        {pi.id} = {pi.label} ({pi.pattern})
                      </span>
                    ))}
                  </div>
                  <div className="trace-petrick-formula">
                    P = {trace.petrick.clauses.map((c) => `(${c.piIds.join(' + ')})`).join(' · ')}
                  </div>
                  <p className="bdd-meta" style={{ marginTop: '0.5rem' }}>
                    Selected minimal cover:{' '}
                    <strong style={{ color: '#ffffff' }}>
                      {trace.petrick.minimalSolutions[0].map((s) => s.label).join(', ')}
                    </strong>
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
