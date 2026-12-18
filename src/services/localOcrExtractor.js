import { normalizeExtractedTable } from './geminiExtractor';

let cvReadyPromise = null;

async function getOpenCV() {
  if (!cvReadyPromise) {
    cvReadyPromise = (async () => {
      const { default: cvModule } = await import('@techstark/opencv-js');
      const mod = cvModule instanceof Promise ? await cvModule : cvModule;
      if (mod && typeof mod.Mat === 'function') {
        return mod;
      }
      return new Promise((resolve) => {
        mod.onRuntimeInitialized = () => resolve(mod);
      });
    })();
  }
  return cvReadyPromise;
}

function loadImageToCanvas(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for local OCR.'));
    };
    img.src = url;
  });
}

function clusterPositions(values, tolerance) {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const clusters = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const lastCluster = clusters[clusters.length - 1];
    if (sorted[i] - lastCluster[lastCluster.length - 1] <= tolerance) {
      lastCluster.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }
  return clusters.map((c) => Math.round(c.reduce((s, v) => s + v, 0) / c.length));
}

function detectGridBounds(cv, binaryInv) {
  const height = binaryInv.rows;
  const width = binaryInv.cols;

  const hKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(Math.max(15, Math.floor(width / 15)), 1));
  const vKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, Math.max(15, Math.floor(height / 15))));

  const hLines = new cv.Mat();
  const vLines = new cv.Mat();
  const hContours = new cv.MatVector();
  const vContours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  try {
    cv.morphologyEx(binaryInv, hLines, cv.MORPH_OPEN, hKernel);
    cv.morphologyEx(binaryInv, vLines, cv.MORPH_OPEN, vKernel);

    cv.findContours(hLines, hContours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    cv.findContours(vLines, vContours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const rawYs = [];
    for (let i = 0; i < hContours.size(); i++) {
      const rect = cv.boundingRect(hContours.get(i));
      if (rect.width > width * 0.25) {
        rawYs.push(rect.y + Math.floor(rect.height / 2));
      }
    }

    const rawXs = [];
    for (let i = 0; i < vContours.size(); i++) {
      const rect = cv.boundingRect(vContours.get(i));
      if (rect.height > height * 0.25) {
        rawXs.push(rect.x + Math.floor(rect.width / 2));
      }
    }

    const ys = clusterPositions(rawYs, 10);
    const xs = clusterPositions(rawXs, 10);

    return { xs, ys, hLines, vLines };
  } catch (err) {
    hLines.delete();
    vLines.delete();
    throw err;
  } finally {
    hKernel.delete();
    vKernel.delete();
    hContours.delete();
    vContours.delete();
    hierarchy.delete();
  }
}

function cropMatToDataUrl(cv, mat, x, y, w, h) {
  const padX = Math.min(4, Math.floor(w * 0.1));
  const padY = Math.min(4, Math.floor(h * 0.1));
  const rx = Math.max(0, x + padX);
  const ry = Math.max(0, y + padY);
  const rw = Math.max(1, Math.min(mat.cols - rx, w - 2 * padX));
  const rh = Math.max(1, Math.min(mat.rows - ry, h - 2 * padY));

  const roi = mat.roi(new cv.Rect(rx, ry, rw, rh));
  const upscaled = new cv.Mat();
  const rgba = new cv.Mat();

  try {
    // Upscale 2x for sharper Tesseract recognition on small digits
    cv.resize(roi, upscaled, new cv.Size(rw * 2, rh * 2), 0, 0, cv.INTER_CUBIC);
    cv.cvtColor(upscaled, rgba, cv.COLOR_GRAY2RGBA);

    const canvas = document.createElement('canvas');
    canvas.width = rgba.cols;
    canvas.height = rgba.rows;
    const ctx = canvas.getContext('2d');
    const imgData = new ImageData(new Uint8ClampedArray(rgba.data), rgba.cols, rgba.rows);
    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    roi.delete();
    upscaled.delete();
    rgba.delete();
  }
}

function parseBitToken(text) {
  const cleaned = text.trim().toUpperCase().replace(/[^01X\-|ILO]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes('X') || cleaned.includes('-')) return 'X';
  if (cleaned === 'O') return 0;
  if (cleaned === 'I' || cleaned === 'L' || cleaned === '|') return 1;
  if (cleaned.includes('1')) return 1;
  return 0;
}

/**
 * Fallback for borderless tables: run Tesseract on the preprocessed image
 * and cluster recognized words into rows/columns by bounding-box centers.
 */
async function extractBorderlessWithTesseract(worker, canvas) {
  await worker.setParameters({
    tessedit_char_whitelist: '01XxABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_',
  });

  const { data } = await worker.recognize(canvas);
  const words = (data.words || []).filter((w) => w.text && w.text.trim().length > 0);
  if (words.length < 4) {
    throw new Error('Could not detect a table grid or enough text in the image.');
  }

  const avgHeight =
    words.reduce((sum, w) => sum + (w.bbox.y1 - w.bbox.y0), 0) / words.length;
  const rowTolerance = Math.max(8, avgHeight * 0.6);

  const sortedByY = [...words].sort(
    (a, b) => (a.bbox.y0 + a.bbox.y1) / 2 - (b.bbox.y0 + b.bbox.y1) / 2
  );

  const rowGroups = [];
  for (const w of sortedByY) {
    const cy = (w.bbox.y0 + w.bbox.y1) / 2;
    const lastRow = rowGroups[rowGroups.length - 1];
    if (lastRow && Math.abs(cy - lastRow.avgY) <= rowTolerance) {
      lastRow.items.push(w);
      lastRow.avgY =
        lastRow.items.reduce((s, item) => s + (item.bbox.y0 + item.bbox.y1) / 2, 0) /
        lastRow.items.length;
    } else {
      rowGroups.push({ avgY: cy, items: [w] });
    }
  }

  const parsedLines = rowGroups.map((g) =>
    g.items.sort((a, b) => a.bbox.x0 - b.bbox.x0).map((w) => w.text.trim())
  );

  const firstRowIsBits = parsedLines[0].every((tok) => /^[01Xx-]+$/.test(tok));
  const headers = firstRowIsBits ? [] : parsedLines[0];
  const dataLines = firstRowIsBits ? parsedLines : parsedLines.slice(1);

  const rows = dataLines.map((line) => line.map(parseBitToken));
  return normalizeExtractedTable({ headers, rows });
}

/**
 * Extracts a truth table 100% locally in the browser using OpenCV.js + Tesseract.js.
 * @param {File} file
 * @param {(status: string) => void} [onProgress]
 */
export async function extractWithLocalOCR(file, onProgress) {
  onProgress?.('Loading OpenCV & Tesseract engines...');
  const [{ createWorker }, cv, canvas] = await Promise.all([
    import('tesseract.js'),
    getOpenCV(),
    loadImageToCanvas(file),
  ]);
  const worker = await createWorker('eng');

  const src = cv.imread(canvas);
  const gray = new cv.Mat();
  const binary = new cv.Mat();
  const binaryInv = new cv.Mat();
  let gridLinesMat = null;
  let cleanGray = null;

  try {
    onProgress?.('Detecting table grid with OpenCV...');
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.adaptiveThreshold(
      gray,
      binary,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY,
      15,
      8
    );
    cv.bitwise_not(binary, binaryInv);

    const { xs, ys, hLines, vLines } = detectGridBounds(cv, binaryInv);
    gridLinesMat = new cv.Mat();
    cv.add(hLines, vLines, gridLinesMat);
    hLines.delete();
    vLines.delete();

    // If a clear grid (>= 2 columns and >= 2 rows) was found, slice cells precisely
    if (xs.length >= 3 && ys.length >= 3) {
      cleanGray = new cv.Mat();
      cv.add(binary, gridLinesMat, cleanGray); // Paint detected grid lines white

      const numRows = ys.length - 1;
      const numCols = xs.length - 1;
      const rawGrid = [];

      for (let r = 0; r < numRows; r++) {
        onProgress?.(`Reading row ${r + 1} of ${numRows}...`);
        const isHeaderRow = r === 0;
        await worker.setParameters({
          tessedit_char_whitelist: isHeaderRow
            ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_'
            : '01Xx-',
          tessedit_pageseg_mode: '7', // Single text line per cell
        });

        const rowTokens = [];
        for (let c = 0; c < numCols; c++) {
          const cellUrl = cropMatToDataUrl(
            cv,
            cleanGray,
            xs[c],
            ys[r],
            xs[c + 1] - xs[c],
            ys[r + 1] - ys[r]
          );
          const { data } = await worker.recognize(cellUrl);
          rowTokens.push(data.text.trim());
        }
        rawGrid.push(rowTokens);
      }

      const firstRowIsBits = rawGrid[0].every((tok) => /^[01Xx-]+$/.test(tok));
      const headers = firstRowIsBits ? [] : rawGrid[0];
      const dataRows = (firstRowIsBits ? rawGrid : rawGrid.slice(1)).map((row) =>
        row.map(parseBitToken)
      );

      return normalizeExtractedTable({ headers, rows: dataRows });
    }

    // Fallback for borderless truth tables
    onProgress?.('No grid lines found — running layout OCR...');
    const cleanCanvas = document.createElement('canvas');
    cleanCanvas.width = binary.cols;
    cleanCanvas.height = binary.rows;
    const rgbaOut = new cv.Mat();
    cv.cvtColor(binary, rgbaOut, cv.COLOR_GRAY2RGBA);
    cleanCanvas
      .getContext('2d')
      .putImageData(new ImageData(new Uint8ClampedArray(rgbaOut.data), rgbaOut.cols, rgbaOut.rows), 0, 0);
    rgbaOut.delete();

    return await extractBorderlessWithTesseract(worker, cleanCanvas);
  } finally {
    src.delete();
    gray.delete();
    binary.delete();
    binaryInv.delete();
    if (gridLinesMat) gridLinesMat.delete();
    if (cleanGray) cleanGray.delete();
    await worker.terminate();
  }
}
