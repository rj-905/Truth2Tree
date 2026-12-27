# Boolean Extractor (`deducing_bool_expr`)

A 100% client-side JavaScript/React application that extracts truth tables from images, Boolean formulas, or Decision Trees (BDDs) and computes canonical and minimized Boolean expressions alongside interactive **Reduced Ordered Binary Decision Diagrams (ROBDDs)**.

---

## Features

- **Two Image Extraction Modes:**
  - **Offline OCR (Default — No API Key Required):** Uses **OpenCV.js** (`@techstark/opencv-js`) for adaptive thresholding, morphological grid-line detection, and cell cropping, paired with **Tesseract.js** (`tesseract.js`) for in-browser character recognition (with a bounding-box clustering fallback for borderless tables).
  - **Gemini Vision AI (Optional):** Uses `gemini-2.5-flash` when `VITE_GEMINI_API_KEY` is configured in `.env`.
- **Interactive Truth Table Editor:**
  - Click any cell to toggle bits (`0 ↔ 1` for inputs, `0 → 1 → X` for don't-care outputs).
  - Edit variable names directly (supports subscript rendering for `Q_N` and `Q_{n+1}`).
  - Add/delete rows, adjust multi-output columns, or start from a Demo or Blank table.
- **Exact Logic Minimization:**
  - **Canonical AND-OR (SOP)** and **Canonical OR-AND (POS)**
  - **Exact Quine-McCluskey + Petrick's Method** (with Essential Prime Implicant extraction and don't-care support)
- **ROBDD Engine (Up to 32 Variables):**
  - Accepts **Boolean Formulas** (`!`, `'`, `~`, `&`, `*`, `·`, `^`, `|`, `+`, parentheses) and **Decision Trees / BDDs** (node-list or nested ternary syntax).
  - Computes irredundant SOP/POS via **Minato-Morreale ISOP** without $2^n$ truth-table expansion.
  - Renders an interactive **SVG Decision Diagram** and exportable BDD node-list text.
- **Equivalence Checker (O(1) ROBDD Comparison):**
  - Compare any two formulas or decision trees over up to 32 combined variables.
  - Displays a concrete **counterexample assignment** and the **difference ROBDD (`A XOR B`)** when circuits disagree, plus variable-mismatch warnings.
- **Interactive Karnaugh Map (2–4 Variables):**
  - Gray-code K-Map with color-coded prime implicant loops (including toroidal wrap-around edges) synced live with the truth table (`0 → 1 → X`).
- **Step-by-Step Solver Trace:**
  - Expandable educational breakdown showing Quine-McCluskey popcount grouping rounds, Prime Implicant Coverage Chart, Essential Prime Implicants, and Petrick's Method reduction.
- **Code & Hardware Export:**
  - Export minimized SOP/POS to **Verilog**, **VHDL**, **C/JS** (logical or bitwise), or a **Gate-Level IEEE/ANSI SVG Schematic** (with copy and download buttons).

---

## Supported Formula & Decision Tree Syntax

### Boolean Formulas
- **Operators:** `'` / `!` / `~` (NOT), `&` / `*` / `·` or space/parenthesis adjacency (AND), `^` (XOR), `|` / `+` (OR)
- **Constants:** `0`, `1`
- **Examples:** `(A & B) | (!C & D)`, `A'B + C'D`, `(X1 ^ X2) & X3`

### Decision Trees / BDDs
- **Node-list format:**
  ```text
  root: A ? n1 : n2
  n1: B ? 1 : C
  n2: B ? C : 0
  ```
- **Nested ternary format:**
  ```text
  S1 ? (S0 ? D : C) : (S0 ? B : A)
  ```

---

## Tech Stack & Dependencies

| Package | Purpose |
| --- | --- |
| `react` / `react-dom` (`^19.2.7`) | UI components and state management |
| `@techstark/opencv-js` (`^4.10.0-release.1`) | In-browser image preprocessing and table grid detection |
| `tesseract.js` (`^6.0.1`) | Client-side WASM OCR for table headers and bit cells |
| `vite` (`^8.1.1`) / `@vitejs/plugin-react` (`^6.0.3`) | Development server and production bundler |
| `vitest` (`^4.1.10`) | Unit testing framework |
| `oxlint` (`^1.71.0`) | Fast JavaScript linter |

---

## Project Structure

```text
src/
├── logic/
│   ├── core.js                  # Variable naming, bit-to-index conversion, truth table processing
│   ├── sop_implementation.js    # Canonical Sum of Products (AND-OR)
│   ├── pos_implementation.js    # Canonical Product of Sums (OR-AND)
│   ├── simplified.js            # Exact Quine-McCluskey + Petrick's Method (with trace)
│   ├── bdd.js                   # ROBDD manager (up to 32 vars), equivalence checker, ISOP/IPOS
│   ├── kmap.js                  # Gray-code K-Map layout & wrap-around loop decomposition
│   ├── exporters.js             # Verilog, VHDL, C/JS & structured cube exporters
│   ├── logic.test.js            # Core & multi-output tests
│   └── __tests__/               # Unit tests for core, canonical, simplified, BDD, equiv, K-Map, trace, export
├── services/
│   ├── localOcrExtractor.js     # Offline OpenCV.js + Tesseract.js extractor (lazy-loaded)
│   └── geminiExtractor.js       # Optional Gemini Vision API extractor
└── components/
    ├── ImageUploader.jsx        # Drag-and-drop image upload & mode selector
    ├── TruthTableViewer.jsx     # Interactive truth table editor
    ├── ExpressionResult.jsx     # Canonical/simplified SOP/POS, K-Map, trace, export & BDD results
    ├── FormulaTreeInput.jsx     # Boolean formula & decision tree (32-var) input view
    ├── EquivalenceChecker.jsx   # O(1) ROBDD equivalence checker & counterexample UI
    ├── KMapViewer.jsx           # Interactive 2-4 variable Karnaugh Map visualizer
    ├── SolverTrace.jsx          # Expandable step-by-step Q-M & Petrick trace panel
    ├── CodeExportPanel.jsx      # Verilog, VHDL, C/JS & schematic export panel
    ├── GateSchematicViewer.jsx  # Two-level IEEE/ANSI gate-level SVG schematic renderer
    └── BddViewer.jsx            # SVG ROBDD visualizer & text exporter
```

---

## Getting Started

1. **Install dependencies:**
   ```powershell
   npm install
   ```

2. **(Optional) Configure Gemini API Key:**
   Copy `.env.example` to `.env` if you want to use Gemini Vision AI alongside Offline OCR:
   ```env
   VITE_GEMINI_API_KEY=your_api_key_here
   ```
   *(`.env` is ignored by Git in `.gitignore`.)*

3. **Run the development server:**
   ```powershell
   npm run dev
   ```

4. **Run tests & lint (PR checks):**
   ```powershell
   npm test
   npm run lint
   npm run build
   ```
   *(On Windows, ensure your terminal path uses uppercase `C:\...` when running Vitest.)*
