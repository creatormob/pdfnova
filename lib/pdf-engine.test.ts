import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  calculateCompressionStats,
  formatFileSize,
  hasPdfMagicHeader,
  parsePageRanges,
  parsePageSelection,
  sanitizeFilename,
  validateUploadedFile,
} from './pdf-helpers';
import {
  addPageNumbersBytes,
  addTextOverlaysBytes,
  addWatermarkBytes,
  createSamplePdfBytes,
  extractPagesBytes,
  getPdfPageCount,
  mergePdfBytes,
  optimizePdfStructuralBytes,
  organizePdfBytes,
  protectPdfBytes,
  removePagesBytes,
  reorderPagesBytes,
  rotatePagesBytes,
  splitPdfBytes,
  textSectionsToPdfBytes,
} from './pdf-core-ops';
import { PDF_TOOLS, TOOL_BY_SLUG } from './tools-registry';

test('tools registry has unique slugs, complete SEO fields, and valid related links', () => {
  assert.ok(PDF_TOOLS.length >= 24, 'Expected at least 24 tools in registry');
  const seen = new Set<string>();
  for (const tool of PDF_TOOLS) {
    assert.ok(!seen.has(tool.slug), `Duplicate slug: ${tool.slug}`);
    seen.add(tool.slug);
    assert.ok(tool.seoTitle.length >= 25 && tool.seoTitle.length <= 72, `SEO title length out of bounds for ${tool.slug}: ${tool.seoTitle.length}`);
    assert.ok(tool.seoDescription.length >= 100 && tool.seoDescription.length <= 180, `SEO desc length out of bounds for ${tool.slug}`);
    assert.ok(tool.howToSteps.length >= 3, `Expected 3+ steps for ${tool.slug}`);
    assert.ok(tool.relatedSlugs.length >= 3, `Expected 3+ related slugs for ${tool.slug}`);
    for (const rel of tool.relatedSlugs) {
      assert.ok(TOOL_BY_SLUG[rel], `Broken related slug "${rel}" on ${tool.slug}`);
    }
  }
});

test('parsePageRanges and parsePageSelection handle valid and invalid inputs', () => {
  const r1 = parsePageRanges('1-3, 5, 7-8', 10);
  assert.equal(r1.error, undefined);
  assert.deepEqual(r1.ranges, [[1, 2, 3], [5], [7, 8]]);

  const r2 = parsePageRanges('3-1', 10);
  assert.ok(r2.error);

  const r3 = parsePageRanges('1-12', 10);
  assert.ok(r3.error);

  const r4 = parsePageRanges('abc', 10);
  assert.ok(r4.error);

  const sel = parsePageSelection('5, 1-2, 2', 10);
  assert.equal(sel.error, undefined);
  assert.deepEqual(sel.pages, [1, 2, 5]);
});

test('file validation, magic header checks, and formatting work accurately', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(1536), '1.50 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB');

  const ok = validateUploadedFile({ name: 'report.pdf', size: 1024, type: 'application/pdf' }, ['pdf']);
  assert.equal(ok.valid, true);

  const badType = validateUploadedFile({ name: 'photo.jpg', size: 1024, type: 'image/jpeg' }, ['pdf']);
  assert.equal(badType.valid, false);

  const tooBig = validateUploadedFile({ name: 'huge.pdf', size: 60 * 1024 * 1024, type: 'application/pdf' }, ['pdf']);
  assert.equal(tooBig.valid, false);

  const pdfBytes = new TextEncoder().encode('%PDF-1.7\n...');
  assert.equal(hasPdfMagicHeader(pdfBytes), true);
  assert.equal(hasPdfMagicHeader(new TextEncoder().encode('NOT_A_PDF')), false);

  assert.equal(sanitizeFilename('Q4 Report (Final)!.pdf', 'merged', 'pdf'), 'Q4-Report-Final-merged.pdf');

  const stats = calculateCompressionStats(1000, 400);
  assert.equal(stats.smaller, true);
  assert.equal(stats.percentSaved, 60);
});

test('merge, split, remove, extract, reorder, rotate, and organize produce valid PDFs', async () => {
  const pdfA = await createSamplePdfBytes('Doc A', 2);
  const pdfB = await createSamplePdfBytes('Doc B', 3);

  const merged = await mergePdfBytes([pdfA, pdfB]);
  assert.equal(hasPdfMagicHeader(merged), true);
  assert.equal(await getPdfPageCount(merged), 5);

  const splits = await splitPdfBytes(merged, [[1, 2], [3, 4, 5]], 'combined');
  assert.equal(splits.length, 2);
  assert.equal(await getPdfPageCount(splits[0].bytes), 2);
  assert.equal(await getPdfPageCount(splits[1].bytes), 3);

  const removed = await removePagesBytes(merged, [2, 4]);
  assert.equal(await getPdfPageCount(removed), 3);

  const extracted = await extractPagesBytes(merged, [1, 5]);
  assert.equal(await getPdfPageCount(extracted), 2);

  const reordered = await reorderPagesBytes(merged, [5, 4, 3, 2, 1]);
  assert.equal(await getPdfPageCount(reordered), 5);

  const rotated = await rotatePagesBytes(pdfA, { 1: 90, 2: 180 });
  const rotatedDoc = await PDFDocument.load(rotated);
  assert.equal(rotatedDoc.getPages()[0].getRotation().angle, 90);
  assert.equal(rotatedDoc.getPages()[1].getRotation().angle, 180);

  const organized = await organizePdfBytes([pdfA, pdfB], [
    { sourceIndex: 0, pageIndex0: 0, rotationDelta: 90 },
    { sourceIndex: 1, pageIndex0: 2, rotationDelta: 0 },
  ]);
  assert.equal(await getPdfPageCount(organized), 2);
});

test('watermark, page numbers, text overlays, structural optimize, text-to-pdf, and encryption produce valid PDFs', async () => {
  const sample = await createSamplePdfBytes('Invoice', 2);

  const watermarked = await addWatermarkBytes(sample, {
    text: 'CONFIDENTIAL',
    fontSize: 42,
    opacity: 0.25,
    rotation: 45,
    colorHex: '#4F46E5',
    layout: 'center',
  });
  assert.equal(await getPdfPageCount(watermarked), 2);

  const numbered = await addPageNumbersBytes(sample, {
    position: 'bottom-right',
    format: 'page-of',
    startNumber: 1,
    fontSize: 11,
    skipFirstPage: false,
  });
  assert.equal(await getPdfPageCount(numbered), 2);

  const annotated = await addTextOverlaysBytes(sample, [
    {
      id: 't1',
      pageNumber: 1,
      text: 'Approved by Finance',
      xPercent: 20,
      yPercent: 30,
      fontSize: 14,
      colorHex: '#111827',
    },
  ]);
  assert.equal(await getPdfPageCount(annotated), 2);

  const optimized = await optimizePdfStructuralBytes(sample, true);
  assert.equal(await getPdfPageCount(optimized), 2);

  const fromDocxBlocks = await textSectionsToPdfBytes(
    [
      { type: 'h1', text: 'Quarterly Review' },
      { type: 'p', text: 'All browser-side PDF conversions completed with deterministic output.' },
      { type: 'li', text: 'Zero server file storage' },
    ],
    'Quarterly Review'
  );
  assert.equal(hasPdfMagicHeader(fromDocxBlocks), true);
  assert.equal(await getPdfPageCount(fromDocxBlocks), 1);

  const encrypted = await protectPdfBytes(sample, {
    userPassword: 'secret-password',
    allowPrint: true,
    allowCopy: false,
  });
  assert.equal(hasPdfMagicHeader(encrypted), true);
  const rawString = new TextDecoder('latin1').decode(encrypted);
  assert.ok(rawString.includes('/Encrypt'), 'Encrypted PDF must contain /Encrypt dictionary');
  assert.ok(rawString.includes('/Filter /Standard'), 'Encrypted PDF must use Standard security handler');
  // Attempting to load without ignoreEncryption should fail because it is genuinely encrypted
  await assert.rejects(() => PDFDocument.load(encrypted, { ignoreEncryption: false }));
});
