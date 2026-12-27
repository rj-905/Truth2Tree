import React, { useState, useRef } from 'react';
import { extractWithGemini } from '../services/geminiExtractor';
import { extractWithLocalOCR } from '../services/localOcrExtractor';

const DEMO_TABLE = {
  headers: ['A', 'B', 'C', 'y'],
  rows: [
    [0, 0, 0, 0],
    [0, 0, 1, 1],
    [0, 1, 0, 0],
    [0, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 0, 1, 0],
    [1, 1, 0, 1],
    [1, 1, 1, 1],
  ],
};

export default function ImageUploader({
  apiKey,
  onTableExtracted,
  onOpenFormulaTree,
  onOpenEquivalence,
}) {
  const [mode, setMode] = useState(apiKey ? 'gemini' : 'local');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isProcessing) return;
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragging(true);
    } else if (e.type === 'dragleave') {
      setIsDragging(false);
    }
  };

  const processImage = async (file) => {
    if (!file || isProcessing) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (PNG, JPG, WebP, etc.).');
      return;
    }

    setError('');
    setIsProcessing(true);

    try {
      let extracted;
      if (mode === 'gemini') {
        setStatusText('Sending image to Gemini Vision...');
        extracted = await extractWithGemini(file, apiKey);
      } else {
        extracted = await extractWithLocalOCR(file, (msg) => setStatusText(msg));
      }
      onTableExtracted(extracted);
    } catch (err) {
      console.error(err);
      setError(`Failed to extract truth table: ${err.message}`);
    } finally {
      setIsProcessing(false);
      setStatusText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processImage(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processImage(e.target.files[0]);
    }
  };

  const handleCreateBlank = () => {
    onTableExtracted({
      headers: ['A', 'B', 'y'],
      rows: [
        [0, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
        [1, 1, 0],
      ],
    });
  };

  return (
    <div className="glass-panel">
      <h2 style={{ marginTop: 0 }}>Upload Truth Table</h2>
      <p className="subtitle" style={{ marginBottom: '1.25rem' }}>
        Extract logic using offline OpenCV + Tesseract OCR or Gemini Vision AI.
      </p>

      <div className="mode-toggle-group">
        <button
          type="button"
          className={`mode-btn ${mode === 'local' ? 'active' : ''}`}
          disabled={isProcessing}
          onClick={() => setMode('local')}
        >
          Offline OCR (OpenCV + Tesseract)
        </button>
        <button
          type="button"
          className={`mode-btn ${mode === 'gemini' ? 'active' : ''}`}
          disabled={isProcessing || !apiKey}
          title={!apiKey ? 'Set VITE_GEMINI_API_KEY in .env to enable' : ''}
          onClick={() => setMode('gemini')}
        >
          Gemini Vision AI {!apiKey && '(No Key)'}
        </button>
      </div>

      <div
        className={`uploader-box ${isDragging ? 'drag-active' : ''} ${isProcessing ? 'disabled' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !isProcessing && fileInputRef.current.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleChange}
        />
        {isProcessing ? (
          <div style={{ color: '#93c5fd', fontWeight: '600', fontSize: '1.1rem' }}>
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ marginBottom: '0.75rem' }}
            >
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            <div>{statusText || 'Processing Image...'}</div>
          </div>
        ) : (
          <div>
            <svg
              width="44"
              height="44"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#93c5fd"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ marginBottom: '0.75rem' }}
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <h3 style={{ margin: '0 0 0.4rem' }}>Drag & Drop your image here</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>or click to browse files</p>
          </div>
        )}
      </div>

      <div className="uploader-actions">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isProcessing}
          onClick={() => onTableExtracted(DEMO_TABLE)}
        >
          Load Demo Table
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isProcessing}
          onClick={handleCreateBlank}
        >
          Create Blank Table
        </button>
        {onOpenFormulaTree && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isProcessing}
            onClick={onOpenFormulaTree}
          >
            Formula / Decision Tree (32 vars)
          </button>
        )}
        {onOpenEquivalence && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isProcessing}
            onClick={onOpenEquivalence}
          >
            Equivalence Checker
          </button>
        )}
      </div>

      {error && (
        <div style={{ color: '#ef4444', marginTop: '1rem', textAlign: 'center' }}>{error}</div>
      )}
    </div>
  );
}
