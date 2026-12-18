/**
 * Validates and normalizes extracted truth-table JSON from any extractor.
 * @param {any} raw
 * @returns {{ headers: string[], rows: Array<Array<number|string>> }}
 */
export function normalizeExtractedTable(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rows) || raw.rows.length === 0) {
    throw new Error('Could not find any truth table rows in the image.');
  }

  const colCount = Array.isArray(raw.rows[0]) ? raw.rows[0].length : 0;
  if (colCount < 2) {
    throw new Error('Truth table must have at least 1 input column and 1 output column.');
  }

  const normalizedRows = raw.rows
    .filter((row) => Array.isArray(row) && row.length === colCount)
    .map((row) =>
      row.map((cell) => {
        if (cell === 1 || cell === '1') return 1;
        if (cell === 0 || cell === '0') return 0;
        const str = String(cell).trim().toUpperCase();
        if (str === 'X' || str === '-') return 'X';
        return 0;
      })
    );

  if (normalizedRows.length === 0) {
    throw new Error('Extracted rows had inconsistent column counts.');
  }

  const headers = Array.isArray(raw.headers)
    ? raw.headers.map((h) => String(h).trim())
    : [];

  return { headers, rows: normalizedRows };
}

/**
 * Extracts a truth table from an image File using Google Gemini Vision API.
 * @param {File} file
 * @param {string} apiKey
 */
export async function extractWithGemini(file, apiKey) {
  if (!apiKey) {
    throw new Error('Missing Gemini API key.');
  }

  const base64Image = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result ? reader.result.toString() : '';
      const b64 = result.split(',')[1];
      if (!b64) reject(new Error('Failed to encode image as base64.'));
      else resolve(b64);
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const prompt = `Extract the truth table from this image.
Return ONLY a valid JSON object with two keys:
1. "headers": an array of strings representing the column headers. If no headers are visible, return an empty array [].
2. "rows": an array of arrays where each cell is 0, 1, or "X" (for don't-care).`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: file.type || 'image/png',
                  data: base64Image,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || `Gemini API Error (${response.status})`);
  }

  const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!resultText) {
    const blockReason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason;
    throw new Error(
      blockReason
        ? `Gemini returned no content (${blockReason}).`
        : 'Gemini returned an empty response.'
    );
  }

  const cleaned = resultText.replace(/```json/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(cleaned);
  return normalizeExtractedTable(parsed);
}
