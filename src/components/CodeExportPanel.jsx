import React, { useState, useRef } from 'react';
import {
  sanitizeIdentifier,
  toVerilog,
  toVHDL,
  toCExpression,
} from '../logic/exporters';
import GateSchematicViewer from './GateSchematicViewer';

export default function CodeExportPanel({
  outputVar = 'y',
  inputNames = [],
  sopCubeData,
  posCubeData,
}) {
  const [tab, setTab] = useState('verilog'); // verilog | vhdl | c | schematic
  const [form, setForm] = useState('SOP');
  const [wrapModule, setWrapModule] = useState(false);
  const [cDialect, setCDialect] = useState('logical');
  const [copied, setCopied] = useState(false);
  const svgRef = useRef(null);

  const activeData = form === 'POS' ? posCubeData : sopCubeData;
  if (!activeData) return null;

  let exportResult = { code: '', sanitizedAny: false };
  if (tab === 'verilog') {
    exportResult = toVerilog({
      outputVar,
      cubes: activeData.cubes,
      constant: activeData.constant,
      form,
      inputNames,
      wrapModule,
    });
  } else if (tab === 'vhdl') {
    exportResult = toVHDL({
      outputVar,
      cubes: activeData.cubes,
      constant: activeData.constant,
      form,
      inputNames,
      wrapModule,
    });
  } else if (tab === 'c') {
    exportResult = toCExpression({
      outputVar,
      cubes: activeData.cubes,
      constant: activeData.constant,
      form,
      inputNames,
      dialect: cDialect,
    });
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportResult.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable in some non-HTTPS contexts
    }
  };

  const handleDownload = () => {
    const safeName = sanitizeIdentifier(outputVar, 'logic');
    let content;
    let ext;
    let mime = 'text/plain;charset=utf-8';

    if (tab === 'schematic') {
      if (!svgRef.current) return;
      const serializer = new XMLSerializer();
      content = serializer.serializeToString(svgRef.current);
      ext = 'svg';
      mime = 'image/svg+xml;charset=utf-8';
    } else if (tab === 'verilog') {
      content = exportResult.code;
      ext = 'v';
    } else if (tab === 'vhdl') {
      content = exportResult.code;
      ext = 'vhd';
    } else {
      content = exportResult.code;
      ext = 'c';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}_${form.toLowerCase()}.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="expression-box">
      <div className="bdd-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0 }}>Code &amp; Hardware Export</h3>
          <span className="bdd-meta">
            Export minimized {form} as Verilog, VHDL, C/JS, or a Gate-Level SVG schematic.
          </span>
        </div>

        <div className="mode-toggle-group" style={{ margin: 0 }}>
          <button
            type="button"
            className={`mode-btn ${form === 'SOP' ? 'active' : ''}`}
            onClick={() => setForm('SOP')}
          >
            SOP
          </button>
          <button
            type="button"
            className={`mode-btn ${form === 'POS' ? 'active' : ''}`}
            onClick={() => setForm('POS')}
          >
            POS
          </button>
        </div>
      </div>

      <div className="export-tabs">
        {[
          { id: 'verilog', label: 'Verilog' },
          { id: 'vhdl', label: 'VHDL' },
          { id: 'c', label: 'C / JS' },
          { id: 'schematic', label: 'Gate Schematic' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            className={`btn-mini-pill ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}

        {(tab === 'verilog' || tab === 'vhdl') && (
          <label className="export-inline-check">
            <input
              type="checkbox"
              checked={wrapModule}
              onChange={(e) => setWrapModule(e.target.checked)}
            />
            Full {tab === 'verilog' ? 'Module' : 'Entity'}
          </label>
        )}

        {tab === 'c' && (
          <select
            className="export-select"
            value={cDialect}
            onChange={(e) => setCDialect(e.target.value)}
          >
            <option value="logical">Logical (&amp;&amp;, ||, !)</option>
            <option value="bitwise">Bitwise (&amp;, |, ~)</option>
          </select>
        )}
      </div>

      {tab === 'schematic' ? (
        <GateSchematicViewer
          ref={svgRef}
          outputVar={outputVar}
          cubes={activeData.cubes}
          constant={activeData.constant}
          form={form}
        />
      ) : (
        <>
          <pre className="bdd-text-export">{exportResult.code}</pre>
          {exportResult.sanitizedAny && (
            <p className="bdd-meta" style={{ marginTop: '0.45rem' }}>
              Note: Some variable names were sanitized to valid identifiers.
            </p>
          )}
        </>
      )}

      <div className="export-actions">
        {tab !== 'schematic' && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
            onClick={handleCopy}
          >
            {copied ? 'Copied' : 'Copy Code'}
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
          onClick={handleDownload}
        >
          Download {tab === 'schematic' ? '.svg' : tab === 'verilog' ? '.v' : tab === 'vhdl' ? '.vhd' : '.c'}
        </button>
      </div>
    </div>
  );
}
