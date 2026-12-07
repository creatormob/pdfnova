'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, Trash2 } from 'lucide-react';
import { getPdfPageCount, imagesToPdfBytes } from '@/lib/pdf-core-ops';
import {
  pdfToDocxBrowser,
  pdfToImagesBrowser,
  wordToPdfBrowser,
} from '@/lib/pdf-browser-ops';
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

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  useEffect(() => {
    recordRecentTool(slug);
  }, [slug]);

  useEffect(() => {
    return () => {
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
        if (check.detectedKind === 'pdf') {
          try {
            pageCount = await getPdfPageCount(bytes);
          } catch {
            setError(
              `Could not read "${file.name}". If it is password-protected, use Unlock PDF first.`
            );
            return;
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
        });
      }

      if (isImageToPdf) {
        setFiles((prev) => [...prev, ...loaded]);
      } else {
        setFiles(loaded);
      }
    },
    [allowedKinds, isImageToPdf, output]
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
    files.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    if (output?.url) URL.revokeObjectURL(output.url);
    setFiles([]);
    setOutput(null);
    setError(null);
    setProgress(0);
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
    setError(null);
    setProcessing(true);
    setProgress(12);

    try {
      let blob: Blob;
      let filename: string;
      let summary = '';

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
          preservePageBreaks,
          onProgress: (p) => setProgress(p),
        });
        blob = res.blob;
        filename = sanitizeFilename(primary.name, '', 'docx');
        summary = `Extracted ${res.wordCount.toLocaleString()} words across ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} into an editable .docx file.`;
      } else {
        throw new Error('Unsupported conversion tool.');
      }

      setProgress(100);
      const url = URL.createObjectURL(blob);
      setOutput({ blob, url, filename, sizeBytes: blob.size, summary });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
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
              : `${files[0].pageCount ? `${files[0].pageCount} pages · ` : ''}${formatFileSize(files[0].size)}`}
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
      )}

      {/* Action / Progress / Result */}
      {processing ? (
        <ToolProcessingBar label="Converting document locally in your browser..." progress={progress} />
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
              ? 'Convert to Word (.docx)'
              : 'Convert to PDF'}
          </button>
        </div>
      )}
    </div>
  );
}
