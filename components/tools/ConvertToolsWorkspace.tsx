'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Info,
  Layers,
  Lock,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { getPdfPageCount, imagesToPdfBytes } from '@/lib/pdf-core-ops';
import {
  inspectPdfDocument,
  pdfToDocxBrowser,
  pdfToImagesBrowser,
  wordToPdfBrowser,
} from '@/lib/pdf-browser-ops';
import type { PdfToWordMode } from '@/lib/pdf-to-word/types';
import {
  formatFileSize,
  hasJpegMagicHeader,
  hasPdfMagicHeader,
  hasPngMagicHeader,
  hasZipMagicHeader,
  sanitizeFilename,
  validateUploadedFile,
  type AllowedFileKind,
} from '@/lib/pdf-helpers';
import { consumeHandoffFiles } from '@/lib/file-handoff';
import { recordRecentTool } from '@/lib/recent-tools';
import {
  ToolDropzone,
  ToolErrorBanner,
  ToolProcessingBar,
  ToolResultPanel,
  type ProcessedOutput,
} from './ToolDropzone';

interface LoadedConvertFile {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  kind: AllowedFileKind;
  previewUrl?: string;
  pageCount?: number;
  requiresPassword?: boolean;
}

export function ConvertToolsWorkspace({ slug }: { slug: string }) {
  const isImageToPdf = slug === 'jpg-to-pdf' || slug === 'png-to-pdf';
  const isPdfToImage = slug === 'pdf-to-jpg' || slug === 'pdf-to-png';
  const isWordToPdf = slug === 'word-to-pdf';
  const isPdfToWord = slug === 'pdf-to-word';

  const allowedKinds = useMemo<AllowedFileKind[]>(
    () =>
      slug === 'jpg-to-pdf'
        ? ['jpg']
        : slug === 'png-to-pdf'
        ? ['png']
        : slug === 'word-to-pdf'
        ? ['docx']
        : ['pdf'],
    [slug]
  );

  const accept =
    slug === 'jpg-to-pdf'
      ? '.jpg,.jpeg,image/jpeg'
      : slug === 'png-to-pdf'
      ? '.png,image/png'
      : slug === 'word-to-pdf'
      ? '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : '.pdf,application/pdf';

  const [files, setFiles] = useState<LoadedConvertFile[]>([]);
  const [dpi, setDpi] = useState<number>(150);
  const [jpegQuality, setJpegQuality] = useState<number>(0.85);
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [margin, setMargin] = useState<'none' | 'small' | 'medium'>('small');
  const [preservePageBreaks, setPreservePageBreaks] = useState<boolean>(true);
  const [wordMode, setWordMode] = useState<PdfToWordMode>('editable');
  const [wordRenderDpi, setWordRenderDpi] = useState<number>(200);
  const [wordImageFormat, setWordImageFormat] = useState<'jpg' | 'png'>('jpg');
  const [pdfPassword, setPdfPassword] = useState<string>('');

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('Converting document locally in your browser...');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    recordRecentTool(slug);
  }, [slug]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (output?.url) URL.revokeObjectURL(output.url);
    };
  }, [output]);

  const loadFiles = useCallback(
    async (incoming: File[]) => {
      setError(null);
      if (output?.url) {
        URL.revokeObjectURL(output.url);
        setOutput(null);
      }

      const list = isImageToPdf ? incoming : incoming.slice(0, 1);
      const loaded: LoadedConvertFile[] = [];

      for (const file of list) {
        const check = validateUploadedFile(file, allowedKinds);
        if (!check.valid || !check.detectedKind) {
          setError(check.error || 'Unsupported file.');
          return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (check.detectedKind === 'pdf' && !hasPdfMagicHeader(bytes)) {
          setError(`"${file.name}" is not a valid PDF file.`);
          return;
        }
        if (check.detectedKind === 'jpg' && !hasJpegMagicHeader(bytes)) {
          setError(`"${file.name}" is not a valid JPG image.`);
          return;
        }
        if (check.detectedKind === 'png' && !hasPngMagicHeader(bytes)) {
          setError(`"${file.name}" is not a valid PNG image.`);
          return;
        }
        if (check.detectedKind === 'docx' && !hasZipMagicHeader(bytes)) {
          setError(`"${file.name}" is not a valid .docx OpenXML document.`);
          return;
        }

        let pageCount: number | undefined;
        let requiresPassword = false;
        if (check.detectedKind === 'pdf') {
          if (isPdfToWord) {
            try {
              const info = await inspectPdfDocument(bytes);
              pageCount = info.pageCount;
            } catch (inspectErr: unknown) {
              const msg = inspectErr instanceof Error ? inspectErr.message : '';
              if (/password/i.test(msg)) {
                requiresPassword = true;
              } else {
                setError(
                  `Could not read "${file.name}". The file appears corrupted or malformed.`
                );
                return;
              }
            }
          } else {
            try {
              pageCount = await getPdfPageCount(bytes);
            } catch {
              setError(
                `Could not read "${file.name}". If it is password-protected, use Unlock PDF first.`
              );
              return;
            }
          }
        }

        let previewUrl: string | undefined;
        if (check.detectedKind === 'jpg' || check.detectedKind === 'png') {
          previewUrl = URL.createObjectURL(file);
        }

        loaded.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          bytes,
          kind: check.detectedKind,
          previewUrl,
          pageCount,
          requiresPassword,
        });
      }

      if (isImageToPdf) {
        setFiles((prev) => [...prev, ...loaded]);
      } else {
        setPdfPassword('');
        setFiles(loaded);
      }
    },
    [allowedKinds, isImageToPdf, isPdfToWord, output]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const handedOff = consumeHandoffFiles();
      if (handedOff.length > 0) {
        void loadFiles(handedOff);
      }
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    files.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    if (output?.url) URL.revokeObjectURL(output.url);
    setFiles([]);
    setOutput(null);
    setError(null);
    setProgress(0);
    setPdfPassword('');
    setProcessing(false);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProcessing(false);
    setProgress(0);
    setError('Conversion cancelled. Your file remains loaded if you want to try again.');
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleConvert = async () => {
    if (files.length === 0) return;
    if (isPdfToWord && files[0].requiresPassword && !pdfPassword.trim()) {
      setError('Enter the document password to unlock and convert this password-protected PDF.');
      return;
    }

    setError(null);
    if (output?.url) {
      URL.revokeObjectURL(output.url);
      setOutput(null);
    }
    setProcessing(true);
    setProgress(8);
    setProgressLabel('Converting document locally in your browser...');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let blob: Blob;
      let filename: string;
      let summary = '';
      let secondaryDetail: string | undefined;

      if (isPdfToImage) {
        const primary = files[0];
        const base = primary.name.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'document';
        const res = await pdfToImagesBrowser(primary.bytes, {
          format: slug === 'pdf-to-png' ? 'png' : 'jpg',
          dpi,
          quality: jpegQuality,
          baseFilename: base,
          onProgress: (p) => setProgress(p),
        });
        blob = res.blob;
        filename = res.filename;
        summary = res.isZip
          ? `Rendered ${res.pageCount} pages at ${dpi} DPI into a ZIP archive.`
          : `Rendered 1 page at ${dpi} DPI.`;
      } else if (isImageToPdf) {
        setProgress(45);
        const bytes = await imagesToPdfBytes(
          files.map((f) => ({ bytes: f.bytes, kind: f.kind === 'png' ? 'png' : 'jpg' })),
          { pageSize, orientation, margin }
        );
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(files[0].name, 'converted', 'pdf');
        summary = `Combined ${files.length} image${files.length === 1 ? '' : 's'} into a formatted PDF.`;
      } else if (isWordToPdf) {
        const primary = files[0];
        const res = await wordToPdfBrowser(primary.bytes, primary.name, (p) => setProgress(p));
        blob = new Blob([res.outputBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(primary.name, '', 'pdf');
        summary = `Converted ${res.blockCount} document text blocks into a paginated A4 PDF.`;
      } else if (isPdfToWord) {
        const primary = files[0];
        const res = await pdfToDocxBrowser(primary.bytes, {
          mode: wordMode,
          preservePageBreaks,
          renderDpi: wordRenderDpi,
          imageFormat: wordImageFormat,
          password: pdfPassword.trim() || undefined,
          signal: controller.signal,
          onProgress: (p, stage) => {
            setProgress(p);
            if (stage) setProgressLabel(stage);
          },
        });
        blob = res.blob;
        const suffix = wordMode === 'original-layout' ? 'original-layout' : '';
        filename = sanitizeFilename(primary.name, suffix, 'docx');

        if (res.mode === 'original-layout') {
          summary = `Original Layout: Preserved ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} as high-resolution full-page Word images (${wordRenderDpi} DPI).`;
          secondaryDetail = res.warnings.join(' ');
        } else {
          const parts: string[] = [
            `${res.wordCount.toLocaleString()} words`,
            `${res.pageCount} page${res.pageCount === 1 ? '' : 's'}`,
          ];
          if (res.tableCount > 0) {
            parts.push(`${res.tableCount} table/column block${res.tableCount === 1 ? '' : 's'}`);
          }
          if (res.imageCount > 0) {
            parts.push(`${res.imageCount} image${res.imageCount === 1 ? '' : 's'}`);
          }
          if (res.linkCount > 0) {
            parts.push(`${res.linkCount} hyperlink${res.linkCount === 1 ? '' : 's'}`);
          }
          summary = `Editable Word: Reconstructed ${parts.join(' · ')}.`;
          if (res.warnings.length > 0) {
            secondaryDetail = res.warnings.join(' ');
          }
        }
      } else {
        throw new Error('Unsupported conversion tool.');
      }

      setProgress(100);
      const url = URL.createObjectURL(blob);
      setOutput({ blob, url, filename, sizeBytes: blob.size, summary, secondaryDetail });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'Conversion was cancelled.') {
        setError('Conversion cancelled. Your file remains loaded if you want to try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Conversion failed.');
      }
    } finally {
      abortRef.current = null;
      setProcessing(false);
    }
  };

  if (files.length === 0) {
    return (
      <div className="space-y-4">
        <ToolErrorBanner message={error} onDismiss={() => setError(null)} />
        <ToolDropzone
          accept={accept}
          multiple={isImageToPdf}
          label={
            slug === 'jpg-to-pdf'
              ? 'Drop JPG / JPEG images here'
              : slug === 'png-to-pdf'
              ? 'Drop PNG images here'
              : slug === 'word-to-pdf'
              ? 'Drop a Word (.docx) document here'
              : 'Drop your PDF file here'
          }
          onFilesAdded={(incoming) => void loadFiles(incoming)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ToolErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isImageToPdf
              ? `${files.length} image${files.length === 1 ? '' : 's'} ready`
              : files[0].name}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {isImageToPdf
              ? formatFileSize(files.reduce((sum, f) => sum + f.size, 0))
              : `${
                  files[0].requiresPassword
                    ? 'Password-protected · '
                    : files[0].pageCount
                    ? `${files[0].pageCount} pages · `
                    : ''
                }${formatFileSize(files[0].size)}`}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isImageToPdf && (
            <ToolDropzone
              accept={accept}
              multiple
              compact
              label="Add More Images"
              onFilesAdded={(incoming) => void loadFiles(incoming)}
            />
          )}
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* PDF TO IMAGE OPTIONS */}
      {isPdfToImage && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="dpi-select" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Output resolution (DPI)
            </label>
            <select
              id="dpi-select"
              value={dpi}
              onChange={(e) => setDpi(Number(e.target.value))}
              className="mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            >
              <option value={96}>Standard — 96 DPI (Smaller files)</option>
              <option value={150}>High — 150 DPI (Recommended)</option>
              <option value={220}>Print — 220 DPI (Sharpest detail)</option>
            </select>
          </div>

          {slug === 'pdf-to-jpg' && (
            <div>
              <label
                htmlFor="jpeg-quality-range"
                className="flex items-center justify-between text-sm font-medium text-zinc-900 dark:text-zinc-100"
              >
                <span>JPEG quality</span>
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  {Math.round(jpegQuality * 100)}%
                </span>
              </label>
              <input
                id="jpeg-quality-range"
                type="range"
                min={0.5}
                max={0.98}
                step={0.02}
                value={jpegQuality}
                onChange={(e) => setJpegQuality(Number(e.target.value))}
                className="mt-4 w-full accent-indigo-600"
              />
            </div>
          )}
        </div>
      )}

      {/* IMAGE TO PDF FILE LIST & OPTIONS */}
      {isImageToPdf && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="img-pagesize" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Page size
              </label>
              <select
                id="img-pagesize"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'fit' | 'a4' | 'letter')}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <option value="fit">Fit to image size</option>
                <option value="a4">A4 (210 &times; 297 mm)</option>
                <option value="letter">US Letter (8.5 &times; 11 in)</option>
              </select>
            </div>
            <div>
              <label htmlFor="img-orient" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Orientation
              </label>
              <select
                id="img-orient"
                value={orientation}
                disabled={pageSize === 'fit'}
                onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label htmlFor="img-margin" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Page margin
              </label>
              <select
                id="img-margin"
                value={margin}
                onChange={(e) => setMargin(e.target.value as 'none' | 'small' | 'medium')}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <option value="none">No margin</option>
                <option value="small">Small (24 pt)</option>
                <option value="medium">Medium (48 pt)</option>
              </select>
            </div>
          </div>

          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
            {files.map((item, idx) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 px-4 py-3 bg-[#FAFAFB] dark:bg-zinc-950/50 first:rounded-t-xl last:rounded-b-xl"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.previewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="h-12 w-12 rounded border border-zinc-200 dark:border-zinc-800 object-cover bg-white shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-mono text-zinc-500 tabular-nums">
                      Page {idx + 1} &middot; {formatFileSize(item.size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    aria-label={`Move ${item.name} up`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === files.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    aria-label={`Move ${item.name} down`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
                      setFiles((prev) => prev.filter((f) => f.id !== item.id));
                    }}
                    aria-label={`Remove ${item.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* PDF TO WORD OPTIONS */}
      {isPdfToWord && (
        <div className="space-y-5">
          {files[0]?.requiresPassword && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Password-protected PDF detected
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                    Enter the authorized document password below. It stays strictly in your browser.
                  </p>
                </div>
              </div>
              <input
                type="password"
                aria-label="PDF document password"
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                placeholder="Enter PDF password"
                className="w-full max-w-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}

          <fieldset>
            <legend className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Conversion mode
            </legend>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup">
              <button
                type="button"
                role="radio"
                aria-checked={wordMode === 'editable'}
                onClick={() => {
                  setWordMode('editable');
                  setOutput(null);
                }}
                className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  wordMode === 'editable'
                    ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
                    : 'border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/40 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    wordMode === 'editable'
                      ? 'border-indigo-200 dark:border-indigo-800 bg-white dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Editable Word
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    Convert PDF content into editable Word elements.
                  </p>
                  <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Reconstructs headings, paragraphs, columns, tables, hyperlinks, headers, footers, and images.
                  </p>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={wordMode === 'original-layout'}
                onClick={() => {
                  setWordMode('original-layout');
                  setOutput(null);
                }}
                className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  wordMode === 'original-layout'
                    ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
                    : 'border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/40 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    wordMode === 'original-layout'
                      ? 'border-indigo-200 dark:border-indigo-800 bg-white dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Original Layout
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    Preserve the original PDF appearance in Word.
                  </p>
                  <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Best for slides, diagrams, brochures, and scanned pages. Matches exact page size 1:1.
                  </p>
                </div>
              </button>
            </div>
          </fieldset>

          {wordMode === 'editable' ? (
            <div>
              <label className="inline-flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preservePageBreaks}
                  onChange={(e) => setPreservePageBreaks(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-600"
                />
                Insert Word page breaks between each source PDF page
              </label>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/60 p-3.5 text-xs text-zinc-600 dark:text-zinc-400">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <p>
                  Original Layout mode embeds each PDF page as a high-resolution full-page image so
                  logos, diagrams, colors, and card positioning remain identical to the PDF. Text in
                  this mode is not individually editable in Microsoft Word.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="word-layout-dpi"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Rendering resolution
                  </label>
                  <select
                    id="word-layout-dpi"
                    value={wordRenderDpi}
                    onChange={(e) => setWordRenderDpi(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  >
                    <option value={150}>Standard — 150 DPI (Smaller DOCX)</option>
                    <option value={200}>High — 200 DPI (Recommended)</option>
                    <option value={260}>Print — 260 DPI (Maximum clarity)</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="word-layout-fmt"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Embedded image format
                  </label>
                  <select
                    id="word-layout-fmt"
                    value={wordImageFormat}
                    onChange={(e) => setWordImageFormat(e.target.value as 'jpg' | 'png')}
                    className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="jpg">High-quality JPEG (Recommended)</option>
                    <option value="png">Lossless PNG (Larger file size)</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action / Progress / Result */}
      {processing ? (
        <ToolProcessingBar
          label={progressLabel}
          progress={progress}
          onCancel={isPdfToWord ? handleCancel : undefined}
        />
      ) : output ? (
        <ToolResultPanel output={output} onReset={handleReset} />
      ) : (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => void handleConvert()}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {slug === 'pdf-to-jpg'
              ? 'Convert to JPG'
              : slug === 'pdf-to-png'
              ? 'Convert to PNG'
              : slug === 'pdf-to-word'
              ? wordMode === 'original-layout'
                ? 'Convert with Original Layout (.docx)'
                : 'Convert to Editable Word (.docx)'
              : 'Convert to PDF'}
          </button>
        </div>
      )}
    </div>
  );
}
