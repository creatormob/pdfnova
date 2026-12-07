import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { encryptPdfBytesWithPassword, PdfProtectOptions } from './pdf-crypto';

export interface WatermarkOptions {
  text: string;
  fontSize: number;
  opacity: number;
  rotation: number;
  colorHex: string;
  layout: 'center' | 'tile' | 'top-right' | 'bottom-right';
}

export interface PageNumberOptions {
  position:
    | 'bottom-center'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'top-right';
  format: 'number' | 'slash' | 'page-of';
  startNumber: number;
  fontSize: number;
  skipFirstPage: boolean;
}

export interface TextOverlayItem {
  id: string;
  pageNumber: number; // 1-based
  text: string;
  xPercent: number; // 0 to 100 from left
  yPercent: number; // 0 to 100 from top
  fontSize: number;
  colorHex: string;
}

export interface ImageOverlayItem {
  id: string;
  pageNumber: number; // 1-based
  bytes: Uint8Array;
  kind: 'png' | 'jpg';
  xPercent: number; // 0 to 100 from left
  yPercent: number; // 0 to 100 from top
  widthPercent: number; // 5 to 95 of page width
}

export interface OrganizePagePlanItem {
  sourceIndex: number;
  pageIndex0: number;
  rotationDelta: number;
}

export interface ImagesToPdfOptions {
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'portrait' | 'landscape';
  margin: 'none' | 'small' | 'medium';
}

export interface DocumentTextBlock {
  type: 'h1' | 'h2' | 'p' | 'li';
  text: string;
}

function hexToRgbColor(hex: string) {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0.15, 0.15, 0.18);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Replaces unsupported non-WinAnsi characters cleanly so StandardFonts never throws on emojis/symbols.
 */
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

export async function getPdfPageCount(pdfBytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

export async function mergePdfBytes(files: Uint8Array[]): Promise<Uint8Array> {
  if (files.length < 2) {
    throw new Error('Please upload at least 2 PDF files to merge.');
  }
  const merged = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const src = await PDFDocument.load(files[i], { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return merged.save({ useObjectStreams: true });
}

export async function splitPdfBytes(
  pdfBytes: Uint8Array,
  ranges: number[][],
  baseFilename = 'document'
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const outputs: { name: string; bytes: Uint8Array }[] = [];

  for (let i = 0; i < ranges.length; i++) {
    const pageNums = ranges[i];
    const zeroIndices = pageNums.map((p) => {
      if (p < 1 || p > totalPages) {
        throw new Error(`Page ${p} is outside document bounds (1–${totalPages}).`);
      }
      return p - 1;
    });
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(src, zeroIndices);
    for (const page of copied) {
      outDoc.addPage(page);
    }
    const label =
      pageNums.length === 1
        ? `page-${pageNums[0]}`
        : `pages-${pageNums[0]}-${pageNums[pageNums.length - 1]}`;
    outputs.push({
      name: `${baseFilename}-${label}.pdf`,
      bytes: await outDoc.save({ useObjectStreams: true }),
    });
  }

  return outputs;
}

export async function removePagesBytes(
  pdfBytes: Uint8Array,
  pagesToRemove1Based: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const removeSet = new Set(pagesToRemove1Based);
  const keepIndices: number[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (!removeSet.has(p)) keepIndices.push(p - 1);
  }
  if (keepIndices.length === 0) {
    throw new Error('Cannot remove all pages. Keep at least one page in the PDF.');
  }
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, keepIndices);
  for (const page of copied) outDoc.addPage(page);
  return outDoc.save({ useObjectStreams: true });
}

export async function extractPagesBytes(
  pdfBytes: Uint8Array,
  pagesToKeep1Based: number[]
): Promise<Uint8Array> {
  if (pagesToKeep1Based.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const indices = pagesToKeep1Based.map((p) => {
    if (p < 1 || p > totalPages) {
      throw new Error(`Page ${p} is out of bounds.`);
    }
    return p - 1;
  });
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, indices);
  for (const page of copied) outDoc.addPage(page);
  return outDoc.save({ useObjectStreams: true });
}

export async function reorderPagesBytes(
  pdfBytes: Uint8Array,
  newOrder1Based: number[]
): Promise<Uint8Array> {
  return extractPagesBytes(pdfBytes, newOrder1Based);
}

export async function rotatePagesBytes(
  pdfBytes: Uint8Array,
  rotationsByPage1Based: Record<number, number>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  pages.forEach((page, index) => {
    const delta = rotationsByPage1Based[index + 1] ?? 0;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      const next = (((current + delta) % 360) + 360) % 360;
      page.setRotation(degrees(next));
    }
  });
  return pdfDoc.save({ useObjectStreams: true });
}

export async function organizePdfBytes(
  sourcePdfs: Uint8Array[],
  plan: OrganizePagePlanItem[]
): Promise<Uint8Array> {
  if (plan.length === 0) {
    throw new Error('At least one page must remain to export the PDF.');
  }
  const loadedSources = await Promise.all(
    sourcePdfs.map((bytes) => PDFDocument.load(bytes, { ignoreEncryption: true }))
  );
  const outDoc = await PDFDocument.create();
  for (const item of plan) {
    const src = loadedSources[item.sourceIndex];
    if (!src) throw new Error('Invalid source document index in page plan.');
    const [copied] = await outDoc.copyPages(src, [item.pageIndex0]);
    if (item.rotationDelta !== 0) {
      const current = copied.getRotation().angle;
      const next = (((current + item.rotationDelta) % 360) + 360) % 360;
      copied.setRotation(degrees(next));
    }
    outDoc.addPage(copied);
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function imagesToPdfBytes(
  images: { bytes: Uint8Array; kind: 'jpg' | 'png' }[],
  options: ImagesToPdfOptions
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('Upload at least one image to convert.');
  }

  const pdfDoc = await PDFDocument.create();
  const marginMap = { none: 0, small: 24, medium: 48 };
  const margin = marginMap[options.margin];

  for (const img of images) {
    const embedded =
      img.kind === 'png'
        ? await pdfDoc.embedPng(img.bytes)
        : await pdfDoc.embedJpg(img.bytes);

    const imgW = embedded.width;
    const imgH = embedded.height;

    let pageW: number;
    let pageH: number;

    if (options.pageSize === 'fit') {
      pageW = imgW + margin * 2;
      pageH = imgH + margin * 2;
    } else {
      const baseW = options.pageSize === 'a4' ? 595.28 : 612;
      const baseH = options.pageSize === 'a4' ? 841.89 : 792;
      if (options.orientation === 'landscape') {
        pageW = baseH;
        pageH = baseW;
      } else {
        pageW = baseW;
        pageH = baseH;
      }
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH, options.pageSize === 'fit' ? 1 : Infinity);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;

    page.drawImage(embedded, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

export async function addWatermarkBytes(
  pdfBytes: Uint8Array,
  options: WatermarkOptions
): Promise<Uint8Array> {
  const cleanText = sanitizeWinAnsi(options.text.trim());
  if (!cleanText) {
    throw new Error('Enter watermark text before applying.');
  }

  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const color = hexToRgbColor(options.colorHex);
  const fontSize = Math.max(10, Math.min(120, options.fontSize));
  const opacity = Math.max(0.05, Math.min(1, options.opacity));
  const textWidth = font.widthOfTextAtSize(cleanText, fontSize);
  const textHeight = font.heightAtSize(fontSize);

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();

    if (options.layout === 'tile') {
      const stepX = Math.max(textWidth + 90, 200);
      const stepY = Math.max(textHeight + 110, 160);
      for (let y = 40; y < height + 80; y += stepY) {
        for (let x = -40; x < width + 80; x += stepX) {
          page.drawText(cleanText, {
            x,
            y,
            size: fontSize,
            font,
            color,
            opacity,
            rotate: degrees(options.rotation),
          });
        }
      }
    } else if (options.layout === 'top-right') {
      page.drawText(cleanText, {
        x: Math.max(24, width - textWidth - 36),
        y: Math.max(24, height - textHeight - 36),
        size: fontSize,
        font,
        color,
        opacity,
        rotate: degrees(options.rotation),
      });
    } else if (options.layout === 'bottom-right') {
      page.drawText(cleanText, {
        x: Math.max(24, width - textWidth - 36),
        y: 36,
        size: fontSize,
        font,
        color,
        opacity,
        rotate: degrees(options.rotation),
      });
    } else {
      // Centered watermark accounting for rotation around origin
      const rad = (options.rotation * Math.PI) / 180;
      const centerX = width / 2;
      const centerY = height / 2;
      const x = centerX - (textWidth / 2) * Math.cos(rad) + (textHeight / 2) * Math.sin(rad);
      const y = centerY - (textWidth / 2) * Math.sin(rad) - (textHeight / 2) * Math.cos(rad);

      page.drawText(cleanText, {
        x,
        y,
        size: fontSize,
        font,
        color,
        opacity,
        rotate: degrees(options.rotation),
      });
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}

export async function addPageNumbersBytes(
  pdfBytes: Uint8Array,
  options: PageNumberOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const total = pages.length;
  const fontSize = Math.max(8, Math.min(36, options.fontSize));
  const marginX = 36;
  const marginY = 26;

  pages.forEach((page, idx) => {
    if (options.skipFirstPage && idx === 0) return;

    const displayNum = options.startNumber + idx;
    const displayTotal = options.startNumber + total - 1;
    let label = `${displayNum}`;
    if (options.format === 'slash') label = `${displayNum} / ${displayTotal}`;
    if (options.format === 'page-of') label = `Page ${displayNum} of ${displayTotal}`;

    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(label, fontSize);

    let x = (width - textWidth) / 2;
    let y = marginY;

    if (options.position === 'bottom-left') {
      x = marginX;
      y = marginY;
    } else if (options.position === 'bottom-right') {
      x = width - textWidth - marginX;
      y = marginY;
    } else if (options.position === 'top-center') {
      x = (width - textWidth) / 2;
      y = height - marginY - fontSize;
    } else if (options.position === 'top-right') {
      x = width - textWidth - marginX;
      y = height - marginY - fontSize;
    }

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.22, 0.24, 0.29),
    });
  });

  return pdfDoc.save({ useObjectStreams: true });
}

export async function addTextOverlaysBytes(
  pdfBytes: Uint8Array,
  overlays: TextOverlayItem[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  for (const item of overlays) {
    const page = pages[item.pageNumber - 1];
    if (!page) continue;
    const cleanText = sanitizeWinAnsi(item.text);
    if (!cleanText.trim()) continue;

    const { width, height } = page.getSize();
    const fontSize = Math.max(8, Math.min(72, item.fontSize));
    const x = (item.xPercent / 100) * width;
    // PDF coordinates originate at bottom-left, UI preview at top-left
    const y = height - (item.yPercent / 100) * height - fontSize;
    const lines = cleanText.split('\n');
    const color = hexToRgbColor(item.colorHex);

    lines.forEach((line, lineIdx) => {
      page.drawText(line, {
        x: Math.max(8, Math.min(width - 20, x)),
        y: Math.max(8, Math.min(height - fontSize, y - lineIdx * (fontSize * 1.25))),
        size: fontSize,
        font,
        color,
      });
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

export async function addImageOverlaysBytes(
  pdfBytes: Uint8Array,
  overlays: ImageOverlayItem[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  for (const item of overlays) {
    const page = pages[item.pageNumber - 1];
    if (!page) continue;
    const embedded =
      item.kind === 'png'
        ? await pdfDoc.embedPng(item.bytes)
        : await pdfDoc.embedJpg(item.bytes);

    const { width, height } = page.getSize();
    const drawW = (Math.max(5, Math.min(95, item.widthPercent)) / 100) * width;
    const aspect = embedded.height / Math.max(1, embedded.width);
    const drawH = drawW * aspect;
    const x = (item.xPercent / 100) * width;
    const y = height - (item.yPercent / 100) * height - drawH;

    page.drawImage(embedded, {
      x: Math.max(0, Math.min(width - drawW, x)),
      y: Math.max(0, Math.min(height - drawH, y)),
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

export async function optimizePdfStructuralBytes(
  pdfBytes: Uint8Array,
  stripMetadata = true
): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  // Rebuilding into a fresh PDFDocument drops orphan unreferenced objects & incremental update bloat
  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(src, src.getPageIndices());
  for (const page of copied) {
    clean.addPage(page);
  }
  if (!stripMetadata) {
    const title = src.getTitle();
    if (title) clean.setTitle(title);
  } else {
    clean.setTitle('');
    clean.setAuthor('');
    clean.setSubject('');
    clean.setCreator('');
    clean.setProducer('');
    clean.setKeywords([]);
  }
  return clean.save({ useObjectStreams: true });
}

export async function protectPdfBytes(
  pdfBytes: Uint8Array,
  options: PdfProtectOptions
): Promise<Uint8Array> {
  return encryptPdfBytesWithPassword(pdfBytes, options);
}

/**
 * Converts structured document blocks (from Mammoth DOCX parsing) into a clean paginated A4 PDF.
 */
export async function textSectionsToPdfBytes(
  blocks: DocumentTextBlock[],
  docTitle?: string
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  if (docTitle) {
    pdfDoc.setTitle(sanitizeWinAnsi(docTitle));
  }

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 56;
  const marginTop = 60;
  const marginBottom = 56;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  };

  const wrapLines = (text: string, font: typeof regular, size: number, width: number): string[] => {
    const words = sanitizeWinAnsi(text).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines: string[] = [];
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  };

  const effectiveBlocks =
    blocks.length > 0
      ? blocks
      : [{ type: 'p' as const, text: 'No readable text content was found in the source document.' }];

  for (const block of effectiveBlocks) {
    const text = block.text.trim();
    if (!text) continue;

    const isH1 = block.type === 'h1';
    const isH2 = block.type === 'h2';
    const isLi = block.type === 'li';

    const font = isH1 || isH2 ? bold : regular;
    const size = isH1 ? 18 : isH2 ? 13.5 : 10.5;
    const lineHeight = size * 1.48;
    const indent = isLi ? 16 : 0;
    const spacingBefore = isH1 ? 12 : isH2 ? 10 : 0;
    const spacingAfter = isH1 ? 8 : isH2 ? 6 : 6;

    cursorY -= spacingBefore;
    const lines = wrapLines(isLi ? `- ${text}` : text, font, size, maxWidth - indent);

    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: marginX + indent,
        y: cursorY - size,
        size,
        font,
        color: isH1 || isH2 ? rgb(0.08, 0.09, 0.12) : rgb(0.18, 0.2, 0.24),
      });
      cursorY -= lineHeight;
    }

    cursorY -= spacingAfter;
  }

  return pdfDoc.save({ useObjectStreams: true });
}

export async function createSamplePdfBytes(
  title: string,
  pageCount = 2
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  for (let i = 1; i <= pageCount; i++) {
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawText(sanitizeWinAnsi(`${title} — Page ${i}`), {
      x: 56,
      y: 760,
      size: 20,
      font: bold,
      color: rgb(0.1, 0.12, 0.18),
    });
    page.drawText(
      sanitizeWinAnsi(
        `Sample content generated for page ${i} of ${pageCount}. PDFNova processes documents locally in your browser.`
      ),
      {
        x: 56,
        y: 720,
        size: 12,
        font,
        color: rgb(0.25, 0.27, 0.33),
      }
    );
  }
  return pdfDoc.save({ useObjectStreams: true });
}
