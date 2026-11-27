import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const HEADING_RE =
  /^(?:#{1,4}\s+.+|(?:chapter|unit|module|section|topic|part|lesson|lecture|week)\s*\d*[.: -–].+|(?:\d+(?:\.\d+)*)\s+[A-Z][^\n]{3,90})$/i;

function groupItemsIntoLines(items) {
  const lines = [];
  let currentY = null;
  let currentBucket = [];

  for (const item of items) {
    const str = (item.str || '').replace(/[ \t]+/g, ' ').trim();
    if (!str) continue;
    const y = Math.round((item.transform?.[5] ?? 0) / 4);
    const height = Math.hypot(item.transform?.[0] ?? 0, item.transform?.[1] ?? 0) || item.height || 11;

    if (currentY === null || Math.abs(y - currentY) <= 1) {
      currentY = currentY === null ? y : currentY;
      currentBucket.push({ str, height });
    } else {
      if (currentBucket.length) {
        const text = currentBucket.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
        const avgH =
          currentBucket.reduce((acc, x) => acc + x.height, 0) / currentBucket.length;
        if (text) lines.push({ text, height: avgH });
      }
      currentY = y;
      currentBucket = [{ str, height }];
    }
  }

  if (currentBucket.length) {
    const text = currentBucket.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
    const avgH = currentBucket.reduce((acc, x) => acc + x.height, 0) / currentBucket.length;
    if (text) lines.push({ text, height: avgH });
  }
  return lines;
}

export async function extractPdfPagesClient(file) {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const rawPages = [];
  const allHeights = [];

  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = groupItemsIntoLines(content.items || []);
    for (const ln of lines) {
      allHeights.push(ln.height);
    }
    if (lines.length > 0) {
      rawPages.push({ pageNumber: p, lines });
    }
  }

  if (!rawPages.length) {
    throw new Error(
      `No selectable text could be extracted from "${file.name}". If this is a scanned image PDF, please upload a text-searchable PDF or .txt file.`
    );
  }

  const sortedH = [...allHeights].sort((a, b) => a - b);
  const medianH = sortedH.length ? sortedH[Math.floor(sortedH.length / 2)] : 11;

  const pages = rawPages.map(({ pageNumber, lines }) => {
    const headings = [];
    const textLines = [];
    for (const { text, height } of lines) {
      textLines.push(text);
      const words = text.split(/\s+/).length;
      const isCandidate =
        text.length >= 3 &&
        text.length <= 95 &&
        words <= 14 &&
        !/[.,;]$/.test(text) &&
        /[a-zA-Z]/.test(text) &&
        !/^(?:page\s*\d+|\d+)$/i.test(text);

      if (
        isCandidate &&
        (height >= medianH * 1.14 || HEADING_RE.test(text))
      ) {
        const clean = text.replace(/^#+\s*/, '').trim();
        if (clean && !headings.includes(clean)) {
          headings.push(clean);
        }
      }
    }
    return {
      page_number: pageNumber,
      text: textLines.join('\n'),
      headings,
    };
  });

  return {
    filename: file.name,
    pages,
  };
}
