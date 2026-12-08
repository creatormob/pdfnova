'use client';

import { hasPdfMagicHeader } from '@/lib/pdf-helpers';
import { analyzeDocumentLayout, inferFontStyle } from './layout-analyzer';
import {
  buildEditableDocxBytes,
  buildOriginalLayoutDocxBytes,
  DOCX_MIME_TYPE,
} from './docx-builder';
import {
  PdfToWordError,
  type PdfToWordOptions,
  type PdfToWordResult,
  type RawExtractedImage,
  type RawLinkAnnotation,
  type RawPdfPageData,
  type RawTextSpan,
  type RenderedPdfPageImage,
} from './types';

type PdfJsLib = typeof import('pdfjs-dist');
let pdfJsPromise: Promise<PdfJsLib> | null = null;

async function getPdfJs(): Promise<PdfJsLib> {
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

function checkAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new PdfToWordError('CANCELLED', 'Conversion was cancelled.');
  }
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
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

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Multiplies two 2D affine PDF transformation matrices [a, b, c, d, e, f].
 */
function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

interface PdfImageObjectLike {
  width?: number;
  height?: number;
  data?: Uint8ClampedArray | Uint8Array;
  kind?: number;
  bitmap?: ImageBitmap;
}

/**
 * Resolves a PDF.js image XObject from page.objs / page.commonObjs without hanging indefinitely.
 */
async function resolvePdfImageObj(
  page: {
    objs: { has: (name: string) => boolean; get: (name: string, cb?: (v: unknown) => void) => unknown };
    commonObjs: {
      has: (name: string) => boolean;
      get: (name: string, cb?: (v: unknown) => void) => unknown;
    };
  },
  imgName: string
): Promise<PdfImageObjectLike | null> {
  const store = imgName.startsWith('g_') ? page.commonObjs : page.objs;
  try {
    if (store.has(imgName)) {
      const direct = store.get(imgName) as PdfImageObjectLike | undefined;
      if (direct) return direct;
    }
  } catch {
    // Fall through to async callback getter
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 350);

    try {
      store.get(imgName, (val: unknown) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve((val as PdfImageObjectLike) || null);
        }
      });
    } catch {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

/**
 * Converts a resolved PDF.js image object (ImageBitmap or raw RGB/RGBA/Grayscale buffer)
 * into clean PNG or JPEG bytes sized safely for browser memory.
 */
function encodePdfImageObject(
  imgObj: PdfImageObjectLike
): { bytes: Uint8Array; type: 'png' | 'jpg'; pixelWidth: number; pixelHeight: number } | null {
  const srcWidth = imgObj.bitmap?.width ?? imgObj.width ?? 0;
  const srcHeight = imgObj.bitmap?.height ?? imgObj.height ?? 0;
  if (srcWidth < 16 || srcHeight < 16) return null;

  const maxSide = 1400;
  const downscale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
  const outWidth = Math.max(1, Math.round(srcWidth * downscale));
  const outHeight = Math.max(1, Math.round(srcHeight * downscale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcWidth;
  srcCanvas.height = srcHeight;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    releaseCanvas(srcCanvas);
    return null;
  }

  let hasAlpha = false;

  try {
    if (imgObj.bitmap) {
      srcCtx.drawImage(imgObj.bitmap, 0, 0, srcWidth, srcHeight);
      hasAlpha = true;
    } else if (imgObj.data && imgObj.data.length > 0) {
      const pixelCount = srcWidth * srcHeight;
      const rgba = new Uint8ClampedArray(pixelCount * 4);
      const data = imgObj.data;

      if (data.length === pixelCount * 4) {
        rgba.set(data);
        // Check if any pixel uses transparency
        for (let i = 3; i < rgba.length; i += 64) {
          if (rgba[i] < 250) {
            hasAlpha = true;
            break;
          }
        }
      } else if (data.length === pixelCount * 3) {
        for (let i = 0, j = 0; i < pixelCount; i++, j += 3) {
          const o = i * 4;
          rgba[o] = data[j];
          rgba[o + 1] = data[j + 1];
          rgba[o + 2] = data[j + 2];
          rgba[o + 3] = 255;
        }
      } else if (data.length === pixelCount) {
        for (let i = 0; i < pixelCount; i++) {
          const v = data[i];
          const o = i * 4;
          rgba[o] = v;
          rgba[o + 1] = v;
          rgba[o + 2] = v;
          rgba[o + 3] = 255;
        }
      } else if (data.length >= Math.ceil(pixelCount / 8)) {
        // 1-bit monochrome mask
        for (let i = 0; i < pixelCount; i++) {
          const bit = (data[i >> 3] >> (7 - (i & 7))) & 1;
          const v = bit ? 255 : 0;
          const o = i * 4;
          rgba[o] = v;
          rgba[o + 1] = v;
          rgba[o + 2] = v;
          rgba[o + 3] = 255;
        }
      } else {
        releaseCanvas(srcCanvas);
        return null;
      }

      const imageData = new ImageData(rgba, srcWidth, srcHeight);
      srcCtx.putImageData(imageData, 0, 0);
    } else {
      releaseCanvas(srcCanvas);
      return null;
    }

    let exportCanvas = srcCanvas;
    if (outWidth !== srcWidth || outHeight !== srcHeight) {
      exportCanvas = document.createElement('canvas');
      exportCanvas.width = outWidth;
      exportCanvas.height = outHeight;
      const outCtx = exportCanvas.getContext('2d');
      if (!outCtx) {
        releaseCanvas(srcCanvas);
        releaseCanvas(exportCanvas);
        return null;
      }
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      outCtx.drawImage(srcCanvas, 0, 0, outWidth, outHeight);
      releaseCanvas(srcCanvas);
    }

    // Use PNG for small logos/diagrams or images with alpha; JPEG for larger raster photos
    const preferPng = hasAlpha || outWidth * outHeight <= 300_000;
    const type: 'png' | 'jpg' = preferPng ? 'png' : 'jpg';
    const dataUrl =
      type === 'png'
        ? exportCanvas.toDataURL('image/png')
        : exportCanvas.toDataURL('image/jpeg', 0.92);

    releaseCanvas(exportCanvas);
    const bytes = dataUrlToUint8Array(dataUrl);
    if (bytes.byteLength < 64) return null;

    return { bytes, type, pixelWidth: outWidth, pixelHeight: outHeight };
  } catch {
    releaseCanvas(srcCanvas);
    return null;
  }
}

/**
 * Extracts embedded raster images and their exact page bounding boxes from a PDF page
 * by walking the PDF.js graphics state operator list.
 */
async function extractPageImages(
  pdfjs: PdfJsLib,
  page: Awaited<ReturnType<Awaited<ReturnType<PdfJsLib['getDocument']>['promise']>['getPage']>>,
  viewport: { width: number; height: number; transform: number[] },
  pageNumber: number
): Promise<RawExtractedImage[]> {
  const images: RawExtractedImage[] = [];
  const OPS = pdfjs.OPS;

  let opList;
  try {
    opList = await page.getOperatorList();
  } catch {
    return images;
  }

  let ctm = [...viewport.transform];
  const stack: number[][] = [];
  const seenKeys = new Set<string>();
  let imgCounter = 0;

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === OPS.save) {
      stack.push([...ctm]);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() ?? [...viewport.transform];
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = multiplyMatrix(ctm, args as number[]);
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageXObjectRepeat
    ) {
      // Transform the unit square [0,0]..[1,1] via current CTM into top-down viewport points
      const corners = [
        applyPoint(ctm, 0, 0),
        applyPoint(ctm, 1, 0),
        applyPoint(ctm, 0, 1),
        applyPoint(ctm, 1, 1),
      ];
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const x0 = Math.max(0, Math.min(...xs));
      const y0 = Math.max(0, Math.min(...ys));
      const x1 = Math.min(viewport.width, Math.max(...xs));
      const y1 = Math.min(viewport.height, Math.max(...ys));
      const width = x1 - x0;
      const height = y1 - y0;

      // Skip tiny decorative hairline/spacer images and full-bleed background wallpaper rectangles
      if (width < 18 || height < 18) continue;
      if (width > viewport.width * 0.94 && height > viewport.height * 0.94) continue;

      const dedupeKey = `${Math.round(x0)}_${Math.round(y0)}_${Math.round(width)}_${Math.round(height)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      let imgObj: PdfImageObjectLike | null = null;
      if (fn === OPS.paintInlineImageXObject && args?.[0]) {
        imgObj = args[0] as PdfImageObjectLike;
      } else if (typeof args?.[0] === 'string') {
        imgObj = await resolvePdfImageObj(
          page as unknown as Parameters<typeof resolvePdfImageObj>[0],
          args[0]
        );
      }

      if (!imgObj) continue;
      const encoded = encodePdfImageObject(imgObj);
      if (!encoded) continue;

      imgCounter++;
      images.push({
        id: `p${pageNumber}-img${imgCounter}`,
        x: x0,
        y: y0,
        width,
        height,
        pixelWidth: encoded.pixelWidth,
        pixelHeight: encoded.pixelHeight,
        bytes: encoded.bytes,
        type: encoded.type,
      });

      // Cap per-page extracted images to protect memory on illustration-heavy vector PDFs
      if (images.length >= 16) break;
    }
  }

  return images;
}

/**
 * Renders a PDF page to a crisp raster image at the requested DPI and immediately releases canvas memory.
 */
async function renderPageToRasterImage(
  page: Awaited<ReturnType<Awaited<ReturnType<PdfJsLib['getDocument']>['promise']>['getPage']>>,
  pageNumber: number,
  dpi: number,
  format: 'jpg' | 'png'
): Promise<RenderedPdfPageImage> {
  const baseViewport = page.getViewport({ scale: 1 });
  // Prevent canvas pixel explosion on very large architectural/poster PDF pages
  const maxDimensionPx = 3200;
  const requestedScale = dpi / 72;
  const maxScale = maxDimensionPx / Math.max(baseViewport.width, baseViewport.height, 1);
  const scale = Math.min(requestedScale, maxScale);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new PdfToWordError('CONVERSION_FAILED', 'Browser 2D canvas context is unavailable.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  try {
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl =
      format === 'png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', 0.93);
    const bytes = dataUrlToUint8Array(dataUrl);
    const pixelWidth = canvas.width;
    const pixelHeight = canvas.height;
    return {
      pageNumber,
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      pixelWidth,
      pixelHeight,
      bytes,
      type: format,
    };
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * Main browser entry point for PDFNova's dual-mode PDF-to-Word conversion engine.
 */
export async function convertPdfToWordBrowser(
  bytes: Uint8Array,
  options: PdfToWordOptions
): Promise<PdfToWordResult> {
  const {
    mode,
    preservePageBreaks = true,
    renderDpi = 200,
    imageFormat = 'jpg',
    password,
    signal,
    onProgress,
  } = options;

  if (!bytes || bytes.byteLength === 0) {
    throw new PdfToWordError('EMPTY_FILE', 'The selected PDF file is empty (0 bytes).');
  }
  if (!hasPdfMagicHeader(bytes)) {
    throw new PdfToWordError(
      'INVALID_TYPE',
      'This file does not contain a valid PDF header (%PDF-).'
    );
  }

  checkAborted(signal);
  onProgress?.(5, 'Opening PDF document...');

  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    password: password || undefined,
    stopAtErrors: false,
  });

  let doc;
  try {
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    try {
      await loadingTask.destroy();
    } catch {
      // ignore cleanup error
    }
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : String(err);
    if (name === 'PasswordException' || /password/i.test(msg)) {
      if (password) {
        throw new PdfToWordError(
          'PASSWORD_INCORRECT',
          'Incorrect PDF password. Please verify the password and try again.'
        );
      }
      throw new PdfToWordError(
        'PASSWORD_REQUIRED',
        'This PDF is password-protected. Enter the document password to convert it.'
      );
    }
    throw new PdfToWordError(
      'CORRUPTED_PDF',
      'Could not read this PDF file. It appears corrupted, truncated, or malformed.'
    );
  }

  const totalPages = doc.numPages;
  if (totalPages === 0) {
    await loadingTask.destroy();
    throw new PdfToWordError('CORRUPTED_PDF', 'This PDF contains zero pages.');
  }

  try {
    // ── MODE B: ORIGINAL LAYOUT WORD ────────────────────────────────────────
    if (mode === 'original-layout') {
      // Auto-tune DPI slightly on very large documents so browser memory stays responsive
      const effectiveDpi =
        totalPages > 60 ? Math.min(renderDpi, 135) : totalPages > 30 ? Math.min(renderDpi, 165) : renderDpi;
      const renderedPages: RenderedPdfPageImage[] = [];

      for (let p = 1; p <= totalPages; p++) {
        checkAborted(signal);
        onProgress?.(
          10 + Math.round(((p - 1) / totalPages) * 75),
          `Rendering page ${p} of ${totalPages} at ${effectiveDpi} DPI...`
        );
        const page = await doc.getPage(p);
        try {
          const rendered = await renderPageToRasterImage(page, p, effectiveDpi, imageFormat);
          renderedPages.push(rendered);
        } finally {
          page.cleanup();
        }
        await yieldToMainThread();
      }

      checkAborted(signal);
      onProgress?.(88, 'Packaging Original Layout Word (.docx) file...');
      const docxBytes = await buildOriginalLayoutDocxBytes(renderedPages);
      const blob = new Blob([docxBytes.buffer as ArrayBuffer], { type: DOCX_MIME_TYPE });
      onProgress?.(100, 'Done');

      const warnings: string[] = [
        'Original Layout mode embeds each PDF page as a high-resolution image to preserve exact visual design. Text is not individually editable in Word.',
      ];
      if (effectiveDpi < renderDpi) {
        warnings.push(
          `Resolution was automatically balanced to ${effectiveDpi} DPI for this ${totalPages}-page document to keep file size and browser memory manageable.`
        );
      }

      return {
        blob,
        bytes: docxBytes,
        mode: 'original-layout',
        pageCount: totalPages,
        wordCount: 0,
        imageCount: renderedPages.length,
        tableCount: 0,
        linkCount: 0,
        scannedPages: [],
        warnings,
      };
    }

    // ── MODE A: EDITABLE WORD ───────────────────────────────────────────────
    const rawPages: RawPdfPageData[] = [];

    for (let p = 1; p <= totalPages; p++) {
      checkAborted(signal);
      onProgress?.(
        10 + Math.round(((p - 1) / totalPages) * 65),
        `Analyzing layout, text, links, and images on page ${p} of ${totalPages}...`
      );

      const page = await doc.getPage(p);
      try {
        const viewport = page.getViewport({ scale: 1 });
        // Extract operator list & embedded images first so page.commonObjs has decoded font descriptors
        let images = await extractPageImages(pdfjs, page, viewport, p);

        const textContent = await page.getTextContent();
        const styles = (textContent.styles || {}) as Record<
          string,
          { fontFamily?: string; ascent?: number; descent?: number }
        >;

        const spans: RawTextSpan[] = [];
        for (const item of textContent.items) {
          if (!('str' in item) || !item.str) continue;
          const tx = pdfjs.Util.transform(viewport.transform, item.transform as number[]);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 11;
          const x = tx[4];
          // tx[5] is baseline Y in top-down viewport coordinates -> top edge is baseline - ascent (~0.85 * fontHeight)
          const y = Math.max(0, tx[5] - fontHeight * 0.85);
          const width = Math.max(0, item.width || 0);
          const styleInfo = styles[item.fontName] || {};

          let resolvedFontName = item.fontName || '';
          try {
            if (resolvedFontName && page.commonObjs.has(resolvedFontName)) {
              const fontObj = page.commonObjs.get(resolvedFontName) as { name?: string } | undefined;
              if (fontObj?.name) resolvedFontName = fontObj.name;
            }
          } catch {
            // Fall back to item.fontName if commonObjs lookup is unavailable
          }

          const { bold, italic, cleanFamily } = inferFontStyle(
            resolvedFontName,
            styleInfo.fontFamily
          );

          spans.push({
            str: item.str,
            x,
            y,
            width,
            height: fontHeight,
            fontSize: fontHeight,
            fontName: resolvedFontName,
            fontFamily: cleanFamily,
            bold,
            italic,
            hasEOL: Boolean(item.hasEOL),
          });
        }

        // Extract clickable URI link annotations
        const links: RawLinkAnnotation[] = [];
        try {
          const annotations = await page.getAnnotations({ intent: 'display' });
          for (const ann of annotations) {
            const url = ann.url || ann.unsafeUrl;
            if (ann.subtype === 'Link' && typeof url === 'string' && /^https?:\/\//i.test(url)) {
              if (Array.isArray(ann.rect) && ann.rect.length === 4) {
                const rawRect = ann.rect as number[];
                const [p1x, p1y] = applyPoint(viewport.transform, rawRect[0], rawRect[1]);
                const [p2x, p2y] = applyPoint(viewport.transform, rawRect[2], rawRect[3]);
                const rx0 = Math.min(p1x, p2x);
                const ry0 = Math.min(p1y, p2y);
                const rx1 = Math.max(p1x, p2x);
                const ry1 = Math.max(p1y, p2y);
                links.push({
                  x: rx0,
                  y: ry0,
                  width: Math.max(1, rx1 - rx0),
                  height: Math.max(1, ry1 - ry0),
                  url,
                });
              }
            }
          }
        } catch {
          // Non-fatal: continue without annotations if malformed
        }

        // If this page has NO selectable text (scanned page / image-only slide), render a
        // full-page fallback image so we never silently output a blank page!
        const nonWhitespaceText = spans.map((s) => s.str).join('').trim();
        if (nonWhitespaceText.length === 0) {
          const fallbackImg = await renderPageToRasterImage(page, p, 180, 'jpg');
          images = [
            {
              id: `p${p}-scanned-fallback`,
              x: 0,
              y: 0,
              width: viewport.width,
              height: viewport.height,
              pixelWidth: fallbackImg.pixelWidth,
              pixelHeight: fallbackImg.pixelHeight,
              bytes: fallbackImg.bytes,
              type: fallbackImg.type,
              isFullPageFallback: true,
            },
          ];
        }

        rawPages.push({
          pageNumber: p,
          widthPt: viewport.width,
          heightPt: viewport.height,
          spans,
          links,
          images,
        });
      } finally {
        page.cleanup();
      }
      await yieldToMainThread();
    }

    checkAborted(signal);
    onProgress?.(82, 'Reconstructing columns, tables, and typography...');
    const analyzed = analyzeDocumentLayout(rawPages);

    checkAborted(signal);
    onProgress?.(92, 'Generating Editable Word (.docx) file...');
    const docxBytes = await buildEditableDocxBytes(analyzed, { preservePageBreaks });
    const blob = new Blob([docxBytes.buffer as ArrayBuffer], { type: DOCX_MIME_TYPE });
    onProgress?.(100, 'Done');

    return {
      blob,
      bytes: docxBytes,
      mode: 'editable',
      pageCount: analyzed.pages.length,
      wordCount: analyzed.totalWords,
      imageCount: analyzed.totalImages,
      tableCount: analyzed.totalTables,
      linkCount: analyzed.totalLinks,
      scannedPages: analyzed.scannedPages,
      warnings: analyzed.warnings,
    };
  } finally {
    try {
      await loadingTask.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}
