'use client';

import {
  DocumentTextBlock,
  imagesToPdfBytes,
  optimizePdfStructuralBytes,
  textSectionsToPdfBytes,
} from './pdf-core-ops';
import { calculateCompressionStats } from './pdf-helpers';

type PdfJsLib = typeof import('pdfjs-dist');
let pdfJsPromise: Promise<PdfJsLib> | null = null;

export async function loadPdfJs(): Promise<PdfJsLib> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((mod) => {
      if (typeof window !== 'undefined' && mod.GlobalWorkerOptions) {
        mod.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      }
      return mod;
    });
  }
  return pdfJsPromise;
}

export interface RenderedPageThumbnail {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export async function inspectPdfDocument(
  bytes: Uint8Array,
  password?: string
): Promise<{ pageCount: number; encrypted: boolean }> {
  const pdfjs = await loadPdfJs();
  const copy = bytes.slice();
  const loadingTask = pdfjs.getDocument({ data: copy, password });
  try {
    const doc = await loadingTask.promise;
    const pageCount = doc.numPages;
    await loadingTask.destroy();
    return { pageCount, encrypted: Boolean(password) };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password/i.test(message)) {
      throw new Error(
        password
          ? 'Incorrect password. Please verify the document password and try again.'
          : 'This PDF is password-protected.'
      );
    }
    throw new Error('Could not read this PDF file. It may be corrupted or malformed.');
  }
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  options: { scale?: number; maxPages?: number; password?: string } = {}
): Promise<RenderedPageThumbnail[]> {
  const { scale = 0.42, maxPages = 60, password } = options;
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice(), password });
  const doc = await loadingTask.promise;
  const count = Math.min(doc.numPages, maxPages);
  const results: RenderedPageThumbnail[] = [];

  for (let p = 1; p <= count; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    results.push({
      pageNumber: p,
      dataUrl: canvas.toDataURL('image/jpeg', 0.8),
      width: viewport.width,
      height: viewport.height,
    });
    page.cleanup();
  }

  await loadingTask.destroy();
  return results;
}

export async function renderSinglePdfPage(
  bytes: Uint8Array,
  pageNumber: number,
  options: {
    scale?: number;
    format?: 'image/jpeg' | 'image/png';
    quality?: number;
    password?: string;
  } = {}
): Promise<{ dataUrl: string; width: number; height: number; totalPages: number }> {
  const { scale = 1.4, format = 'image/png', quality = 0.92, password } = options;
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice(), password });
  const doc = await loadingTask.promise;
  const clampedPage = Math.max(1, Math.min(doc.numPages, pageNumber));
  const page = await doc.getPage(clampedPage);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    await loadingTask.destroy();
    throw new Error('Browser canvas context is unavailable.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const dataUrl =
    format === 'image/jpeg'
      ? canvas.toDataURL('image/jpeg', quality)
      : canvas.toDataURL('image/png');

  const totalPages = doc.numPages;
  page.cleanup();
  await loadingTask.destroy();

  return { dataUrl, width: canvas.width, height: canvas.height, totalPages };
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function packFilesToZipBlob(
  files: { name: string; bytes: Uint8Array }[]
): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.name, file.bytes);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function pdfToImagesBrowser(
  bytes: Uint8Array,
  options: {
    format: 'jpg' | 'png';
    dpi: number;
    quality: number;
    baseFilename: string;
    onProgress?: (pct: number) => void;
  }
): Promise<{ blob: Blob; filename: string; pageCount: number; isZip: boolean }> {
  const { format, dpi, quality, baseFilename, onProgress } = options;
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await loadingTask.promise;
  const total = doc.numPages;
  const scale = dpi / 72;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';

  const renderedFiles: { name: string; bytes: Uint8Array }[] = [];

  for (let p = 1; p <= total; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const dataUrl =
      mime === 'image/jpeg' ? canvas.toDataURL('image/jpeg', quality) : canvas.toDataURL('image/png');
    renderedFiles.push({
      name: `${baseFilename}-page-${String(p).padStart(2, '0')}.${ext}`,
      bytes: dataUrlToUint8Array(dataUrl),
    });

    page.cleanup();
    onProgress?.(Math.round((p / total) * 90));
  }

  await loadingTask.destroy();

  if (renderedFiles.length === 1) {
    onProgress?.(100);
    return {
      blob: new Blob([renderedFiles[0].bytes.buffer as ArrayBuffer], { type: mime }),
      filename: renderedFiles[0].name,
      pageCount: 1,
      isZip: false,
    };
  }

  const zipBlob = await packFilesToZipBlob(renderedFiles);
  onProgress?.(100);
  return {
    blob: zipBlob,
    filename: `${baseFilename}-${ext}-pages.zip`,
    pageCount: renderedFiles.length,
    isZip: true,
  };
}

export async function compressPdfBrowser(
  bytes: Uint8Array,
  level: 'lossless' | 'balanced' | 'strong',
  onProgress?: (pct: number) => void
): Promise<{
  outputBytes: Uint8Array;
  originalSize: number;
  outputSize: number;
  savedBytes: number;
  percentSaved: number;
  smaller: boolean;
  note: string;
}> {
  const originalSize = bytes.byteLength;
  onProgress?.(15);

  const structuralBytes = await optimizePdfStructuralBytes(bytes, true);
  if (level === 'lossless') {
    onProgress?.(100);
    const chosen = structuralBytes.byteLength <= originalSize ? structuralBytes : bytes;
    const stats = calculateCompressionStats(originalSize, chosen.byteLength);
    return {
      outputBytes: chosen,
      originalSize,
      outputSize: chosen.byteLength,
      ...stats,
      note: stats.smaller
        ? 'Lossless structural optimization preserved selectable text and vector fidelity.'
        : 'This PDF is already tightly packed structurally. Try Balanced or Strong mode for image-heavy pages.',
    };
  }

  // Balanced / Strong visual re-encoding via PDF.js + JPEG + pdf-lib
  const dpi = level === 'balanced' ? 132 : 92;
  const jpegQuality = level === 'balanced' ? 0.68 : 0.48;
  const scale = dpi / 72;

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await loadingTask.promise;
  const total = doc.numPages;
  const pageImages: { bytes: Uint8Array; kind: 'jpg' }[] = [];

  for (let p = 1; p <= total; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      pageImages.push({ bytes: dataUrlToUint8Array(dataUrl), kind: 'jpg' });
    }
    page.cleanup();
    onProgress?.(15 + Math.round((p / total) * 75));
  }

  await loadingTask.destroy();

  const rasterizedBytes = await imagesToPdfBytes(pageImages, {
    pageSize: 'fit',
    orientation: 'portrait',
    margin: 'none',
  });
  onProgress?.(100);

  // Pick whichever valid result is genuinely smaller so we never bloat tiny vector PDFs unnecessarily
  const bestBytes =
    rasterizedBytes.byteLength < structuralBytes.byteLength ? rasterizedBytes : structuralBytes;
  const finalBytes = bestBytes.byteLength <= originalSize ? bestBytes : structuralBytes;
  const stats = calculateCompressionStats(originalSize, finalBytes.byteLength);

  const usedRaster = finalBytes === rasterizedBytes;
  return {
    outputBytes: finalBytes,
    originalSize,
    outputSize: finalBytes.byteLength,
    ...stats,
    note: usedRaster
      ? `Re-encoded ${total} page${total === 1 ? '' : 's'} at ${dpi} DPI JPEG for maximum reduction.`
      : stats.smaller
      ? 'Structural optimization produced a smaller file than raster compression while preserving vector text.'
      : 'Your source PDF is already highly compact (mostly lightweight vector text), so further compression cannot shrink it further without quality loss.',
  };
}

export async function extractPdfTextBrowser(
  bytes: Uint8Array,
  onProgress?: (pct: number) => void
): Promise<{
  fullText: string;
  pages: { pageNumber: number; text: string; lines: string[] }[];
  totalPages: number;
  wordCount: number;
}> {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await loadingTask.promise;
  const totalPages = doc.numPages;
  const pages: { pageNumber: number; text: string; lines: string[] }[] = [];

  for (let p = 1; p <= totalPages; p++) {
    const page = await doc.getPage(p);
    const textContent = await page.getTextContent();

    // Group text items by vertical baseline Y coordinate to preserve readable line flow
    const lineBuckets = new Map<number, { x: number; str: string }[]>();
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str) continue;
      const transform = item.transform as number[];
      const x = transform[4] ?? 0;
      const y = Math.round((transform[5] ?? 0) / 4) * 4;
      const bucket = lineBuckets.get(y) ?? [];
      bucket.push({ x, str: item.str });
      lineBuckets.set(y, bucket);
    }

    const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
    const lines: string[] = [];
    for (const y of sortedYs) {
      const bucket = lineBuckets.get(y)!.sort((a, b) => a.x - b.x);
      const line = bucket
        .map((b) => b.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) lines.push(line);
    }

    pages.push({
      pageNumber: p,
      text: lines.join('\n'),
      lines,
    });

    page.cleanup();
    onProgress?.(Math.round((p / totalPages) * 100));
  }

  await loadingTask.destroy();

  const fullText = pages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n')
    .trim();
  const wordCount = fullText
    .replace(/--- Page \d+ ---/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return { fullText, pages, totalPages, wordCount };
}

export async function pdfToDocxBrowser(
  bytes: Uint8Array,
  options: { preservePageBreaks?: boolean; onProgress?: (pct: number) => void } = {}
): Promise<{ blob: Blob; pageCount: number; wordCount: number }> {
  const { preservePageBreaks = true, onProgress } = options;
  const extracted = await extractPdfTextBrowser(bytes, (pct) => onProgress?.(Math.round(pct * 0.7)));

  if (extracted.wordCount === 0) {
    throw new Error(
      'No selectable text was found in this PDF. It appears to be a scanned image-only PDF without an embedded OCR text layer.'
    );
  }

  const { Document, Packer, Paragraph, TextRun, PageBreak, HeadingLevel } = await import('docx');

  const children: InstanceType<typeof Paragraph>[] = [];

  extracted.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0 && preservePageBreaks) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    if (page.lines.length === 0) {
      children.push(new Paragraph({ text: '' }));
      return;
    }

    page.lines.forEach((line, lineIdx) => {
      const looksLikeHeading =
        lineIdx === 0 && line.length > 2 && line.length <= 80 && !line.endsWith('.');
      if (looksLikeHeading) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 160, after: 120 },
            children: [new TextRun({ text: line, bold: true })],
          })
        );
      } else {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({ text: line })],
          })
        );
      }
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  onProgress?.(100);
  return { blob, pageCount: extracted.totalPages, wordCount: extracted.wordCount };
}

export async function wordToPdfBrowser(
  docxBytes: Uint8Array,
  filename: string,
  onProgress?: (pct: number) => void
): Promise<{ outputBytes: Uint8Array; blockCount: number }> {
  onProgress?.(20);
  const mammoth = await import('mammoth');
  const arrayBuffer = docxBytes.buffer.slice(
    docxBytes.byteOffset,
    docxBytes.byteOffset + docxBytes.byteLength
  ) as ArrayBuffer;

  const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
  onProgress?.(55);

  const blocks: DocumentTextBlock[] = [];
  if (typeof DOMParser !== 'undefined' && htmlResult.value) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlResult.value, 'text/html');
    const nodes = doc.body.querySelectorAll('h1, h2, h3, h4, p, li');
    nodes.forEach((el) => {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return;
      const tag = el.tagName.toLowerCase();
      if (tag === 'h1') blocks.push({ type: 'h1', text });
      else if (tag === 'h2' || tag === 'h3' || tag === 'h4') blocks.push({ type: 'h2', text });
      else if (tag === 'li') blocks.push({ type: 'li', text });
      else blocks.push({ type: 'p', text });
    });
  }

  if (blocks.length === 0) {
    const raw = await mammoth.extractRawText({ arrayBuffer });
    raw.value
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((text) => blocks.push({ type: 'p', text }));
  }

  const outputBytes = await textSectionsToPdfBytes(blocks, filename.replace(/\.docx$/i, ''));
  onProgress?.(100);
  return { outputBytes, blockCount: blocks.length };
}

export async function unlockPdfBrowser(
  bytes: Uint8Array,
  password: string,
  onProgress?: (pct: number) => void
): Promise<{ outputBytes: Uint8Array; pageCount: number; method: 'lossless' | 'decrypted-rebuild' }> {
  onProgress?.(10);
  const pdfjs = await loadPdfJs();

  const loadingTask = pdfjs.getDocument({ data: bytes.slice(), password: password || undefined });
  let doc;
  try {
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password/i.test(msg)) {
      throw new Error(
        password
          ? 'Incorrect password. Enter the authorized password for this PDF.'
          : 'This PDF requires an open password. Please enter the authorized password.'
      );
    }
    throw new Error('Could not open this PDF file. Please verify the file is not corrupted.');
  }

  const total = doc.numPages;

  // Check if pdf-lib can load it cleanly without encryption (e.g., owner-only restrictions or unencrypted)
  const { PDFDocument } = await import('pdf-lib');
  let isStreamEncrypted = false;
  try {
    await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch {
    isStreamEncrypted = true;
  }

  if (!isStreamEncrypted) {
    await loadingTask.destroy();
    const cleaned = await optimizePdfStructuralBytes(bytes, false);
    onProgress?.(100);
    return { outputBytes: cleaned, pageCount: total, method: 'lossless' };
  }

  // Reconstruct decrypted pages cleanly at crisp 180 DPI using PDF.js decryption
  const scale = 180 / 72;
  const pageImages: { bytes: Uint8Array; kind: 'jpg' }[] = [];

  for (let p = 1; p <= total; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      pageImages.push({
        bytes: dataUrlToUint8Array(canvas.toDataURL('image/jpeg', 0.92)),
        kind: 'jpg',
      });
    }
    page.cleanup();
    onProgress?.(15 + Math.round((p / total) * 80));
  }

  await loadingTask.destroy();

  const outputBytes = await imagesToPdfBytes(pageImages, {
    pageSize: 'fit',
    orientation: 'portrait',
    margin: 'none',
  });
  onProgress?.(100);
  return { outputBytes, pageCount: total, method: 'decrypted-rebuild' };
}
