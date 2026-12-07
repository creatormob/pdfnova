'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  FileText,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  extractPagesBytes,
  getPdfPageCount,
  mergePdfBytes,
  organizePdfBytes,
  removePagesBytes,
  reorderPagesBytes,
  rotatePagesBytes,
  splitPdfBytes,
} from '@/lib/pdf-core-ops';
import {
  packFilesToZipBlob,
  renderPdfThumbnails,
  type RenderedPageThumbnail,
} from '@/lib/pdf-browser-ops';
import {
  formatFileSize,
  hasPdfMagicHeader,
  parsePageRanges,
  parsePageSelection,
  sanitizeFilename,
  validateUploadedFile,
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

interface LoadedPdfFile {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  pageCount: number;
}

interface OrganizePageItem {
  uid: string;
  sourceIndex: number;
  sourceName: string;
  pageIndex0: number;
  pageNumber: number;
  thumbUrl: string;
  rotationDelta: number;
}

export function OrganizeToolsWorkspace({ slug }: { slug: string }) {
  const isMultiFile = slug === 'merge-pdf' || slug === 'organize-pdf';
  const needsThumbnails =
    slug === 'remove-pages' ||
    slug === 'extract-pages' ||
    slug === 'reorder-pages' ||
    slug === 'rotate-pdf' ||
    slug === 'organize-pdf';

  const [files, setFiles] = useState<LoadedPdfFile[]>([]);
  const [thumbnails, setThumbnails] = useState<RenderedPageThumbnail[]>([]);
  const [organizeItems, setOrganizeItems] = useState<OrganizePageItem[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [splitMode, setSplitMode] = useState<'ranges' | 'all'>('ranges');
  const [rangeInput, setRangeInput] = useState('1-1');
  const [extractAsZip, setExtractAsZip] = useState(false);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  const revokeOutput = useCallback((prev: ProcessedOutput | null) => {
    if (prev?.url) URL.revokeObjectURL(prev.url);
  }, []);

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
      setOutput((prev) => {
        revokeOutput(prev);
        return null;
      });

      const list = isMultiFile ? incoming : incoming.slice(0, 1);
      const validLoaded: LoadedPdfFile[] = [];

      for (const file of list) {
        const check = validateUploadedFile(file, ['pdf']);
        if (!check.valid) {
          setError(check.error || 'Unsupported file.');
          return;
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        if (!hasPdfMagicHeader(buf)) {
          setError(`"${file.name}" does not appear to be a valid PDF document.`);
          return;
        }
        try {
          const pageCount = await getPdfPageCount(buf);
          validLoaded.push({
            id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            size: file.size,
            bytes: buf,
            pageCount,
          });
        } catch {
          setError(
            `Could not open "${file.name}". It may be encrypted or damaged. Use Unlock PDF first if it requires a password.`
          );
          return;
        }
      }

      if (validLoaded.length === 0) return;

      if (slug === 'merge-pdf') {
        setFiles((prev) => [...prev, ...validLoaded]);
        return;
      }

      if (slug === 'organize-pdf') {
        setLoadingPreview(true);
        try {
          const startIdx = files.length;
          const nextFiles = [...files, ...validLoaded];
          const newItems: OrganizePageItem[] = [];
          for (let i = 0; i < validLoaded.length; i++) {
            const loaded = validLoaded[i];
            const thumbs = await renderPdfThumbnails(loaded.bytes, { scale: 0.35, maxPages: 80 });
            thumbs.forEach((t) => {
              newItems.push({
                uid: `${loaded.id}-p${t.pageNumber}-${Math.random().toString(36).slice(2, 6)}`,
                sourceIndex: startIdx + i,
                sourceName: loaded.name,
                pageIndex0: t.pageNumber - 1,
                pageNumber: t.pageNumber,
                thumbUrl: t.dataUrl,
                rotationDelta: 0,
              });
            });
          }
          setFiles(nextFiles);
          setOrganizeItems((prev) => [...prev, ...newItems]);
        } catch {
          setError('Failed to render page previews for this PDF.');
        } finally {
          setLoadingPreview(false);
        }
        return;
      }

      // Single-file tools
      const primary = validLoaded[0];
      setFiles([primary]);
      setSelectedPages([]);
      setRotations({});
      const defaultOrder = Array.from({ length: primary.pageCount }, (_, idx) => idx + 1);
      setPageOrder(defaultOrder);
      setRangeInput(
        primary.pageCount > 1
          ? `1-${Math.ceil(primary.pageCount / 2)}, ${Math.ceil(primary.pageCount / 2) + 1}-${primary.pageCount}`
          : '1'
      );

      if (needsThumbnails) {
        setLoadingPreview(true);
        try {
          const thumbs = await renderPdfThumbnails(primary.bytes, { scale: 0.38, maxPages: 80 });
          setThumbnails(thumbs);
        } catch {
          setError('Could not render visual thumbnails. You can still process pages by number.');
        } finally {
          setLoadingPreview(false);
        }
      }
    },
    [files, isMultiFile, needsThumbnails, revokeOutput, slug]
  );

  // Pick up any files dropped on the homepage hero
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
    revokeOutput(output);
    setOutput(null);
    setFiles([]);
    setThumbnails([]);
    setOrganizeItems([]);
    setSelectedPages([]);
    setPageOrder([]);
    setRotations({});
    setError(null);
    setProgress(0);
  };

  const moveMergeFile = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const toggleSelectPage = (pageNum: number) => {
    setSelectedPages((prev) =>
      prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum)
        : [...prev, pageNum].sort((a, b) => a - b)
    );
  };

  const moveOrderItem = (idx: number, dir: -1 | 1) => {
    setPageOrder((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const rotateAllPages = (delta: number) => {
    const total = files[0]?.pageCount || 0;
    setRotations((prev) => {
      const next = { ...prev };
      for (let p = 1; p <= total; p++) {
        next[p] = (((prev[p] || 0) + delta) % 360 + 360) % 360;
      }
      return next;
    });
  };

  const rotateSinglePage = (pageNum: number, delta: number) => {
    setRotations((prev) => ({
      ...prev,
      [pageNum]: (((prev[pageNum] || 0) + delta) % 360 + 360) % 360,
    }));
  };

  const handleProcess = async () => {
    setError(null);
    setProcessing(true);
    setProgress(20);

    try {
      let blob: Blob;
      let filename: string;
      let summary = '';

      if (slug === 'merge-pdf') {
        if (files.length < 2) {
          throw new Error('Add at least 2 PDF files to merge them together.');
        }
        setProgress(55);
        const bytes = await mergePdfBytes(files.map((f) => f.bytes));
        const totalPages = files.reduce((sum, f) => sum + f.pageCount, 0);
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(files[0].name, 'merged', 'pdf');
        summary = `Merged ${files.length} files (${totalPages} total pages).`;
      } else if (slug === 'split-pdf') {
        const primary = files[0];
        if (!primary) throw new Error('Upload a PDF file first.');
        const ranges =
          splitMode === 'all'
            ? Array.from({ length: primary.pageCount }, (_, i) => [i + 1])
            : (() => {
                const parsed = parsePageRanges(rangeInput, primary.pageCount);
                if (parsed.error) throw new Error(parsed.error);
                return parsed.ranges;
              })();
        setProgress(55);
        const base = primary.name.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'document';
        const parts = await splitPdfBytes(primary.bytes, ranges, base);
        if (parts.length === 1) {
          blob = new Blob([parts[0].bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
          filename = parts[0].name;
          summary = `Extracted ${ranges[0].length} page${ranges[0].length === 1 ? '' : 's'} into a new PDF.`;
        } else {
          setProgress(82);
          blob = await packFilesToZipBlob(parts);
          filename = sanitizeFilename(primary.name, 'split', 'zip');
          summary = `Created ${parts.length} separate PDF files packaged in a ZIP archive.`;
        }
      } else if (slug === 'remove-pages') {
        const primary = files[0];
        if (!primary) throw new Error('Upload a PDF file first.');
        if (selectedPages.length === 0) {
          throw new Error('Click at least one page thumbnail to mark it for removal.');
        }
        setProgress(60);
        const bytes = await removePagesBytes(primary.bytes, selectedPages);
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(primary.name, 'cleaned', 'pdf');
        summary = `Removed ${selectedPages.length} page${selectedPages.length === 1 ? '' : 's'}. Remaining pages: ${primary.pageCount - selectedPages.length}.`;
      } else if (slug === 'extract-pages') {
        const primary = files[0];
        if (!primary) throw new Error('Upload a PDF file first.');
        if (selectedPages.length === 0) {
          throw new Error('Select at least one page thumbnail to extract.');
        }
        setProgress(60);
        if (extractAsZip && selectedPages.length > 1) {
          const base = primary.name.replace(/\.pdf$/i, '') || 'document';
          const parts = await splitPdfBytes(
            primary.bytes,
            selectedPages.map((p) => [p]),
            base
          );
          blob = await packFilesToZipBlob(parts);
          filename = sanitizeFilename(primary.name, 'extracted', 'zip');
          summary = `Extracted ${selectedPages.length} individual PDF pages into a ZIP archive.`;
        } else {
          const bytes = await extractPagesBytes(primary.bytes, selectedPages);
          blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
          filename = sanitizeFilename(primary.name, 'extracted', 'pdf');
          summary = `Extracted ${selectedPages.length} selected page${selectedPages.length === 1 ? '' : 's'} into one PDF.`;
        }
      } else if (slug === 'reorder-pages') {
        const primary = files[0];
        if (!primary) throw new Error('Upload a PDF file first.');
        setProgress(60);
        const bytes = await reorderPagesBytes(primary.bytes, pageOrder);
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(primary.name, 'reordered', 'pdf');
        summary = `Saved ${pageOrder.length} pages in your new custom sequence.`;
      } else if (slug === 'rotate-pdf') {
        const primary = files[0];
        if (!primary) throw new Error('Upload a PDF file first.');
        const hasAnyRotation = Object.values(rotations).some((deg) => deg % 360 !== 0);
        if (!hasAnyRotation) {
          throw new Error('Rotate at least one page before saving.');
        }
        setProgress(60);
        const bytes = await rotatePagesBytes(primary.bytes, rotations);
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(primary.name, 'rotated', 'pdf');
        summary = `Applied permanent page rotations across ${primary.pageCount} page${primary.pageCount === 1 ? '' : 's'}.`;
      } else if (slug === 'organize-pdf') {
        if (organizeItems.length === 0) {
          throw new Error('At least one page is required to export the organized PDF.');
        }
        setProgress(60);
        const bytes = await organizePdfBytes(
          files.map((f) => f.bytes),
          organizeItems.map((it) => ({
            sourceIndex: it.sourceIndex,
            pageIndex0: it.pageIndex0,
            rotationDelta: it.rotationDelta,
          }))
        );
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        filename = sanitizeFilename(files[0].name, 'organized', 'pdf');
        summary = `Exported ${organizeItems.length} organized page${organizeItems.length === 1 ? '' : 's'}.`;
      } else {
        throw new Error('Unsupported organize operation.');
      }

      setProgress(100);
      const url = URL.createObjectURL(blob);
      setOutput((prev) => {
        revokeOutput(prev);
        return { blob, url, filename, sizeBytes: blob.size, summary };
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setProcessing(false);
    }
  };

  if (files.length === 0) {
    return (
      <div className="space-y-4">
        <ToolErrorBanner message={error} onDismiss={() => setError(null)} />
        <ToolDropzone
          accept=".pdf,application/pdf"
          multiple={isMultiFile}
          label={isMultiFile ? 'Drop PDF files here to begin' : 'Drop your PDF file here'}
          onFilesAdded={(incoming) => void loadFiles(incoming)}
        />
      </div>
    );
  }

  const primaryFile = files[0];
  const thumbByPage = new Map(thumbnails.map((t) => [t.pageNumber, t]));

  return (
    <div className="space-y-6">
      <ToolErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isMultiFile
              ? `${files.length} PDF file${files.length === 1 ? '' : 's'} loaded`
              : primaryFile.name}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {isMultiFile
              ? `${files.reduce((s, f) => s + f.pageCount, 0)} total pages · ${formatFileSize(files.reduce((s, f) => s + f.size, 0))}`
              : `${primaryFile.pageCount} page${primaryFile.pageCount === 1 ? '' : 's'} · ${formatFileSize(primaryFile.size)}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isMultiFile && (
            <ToolDropzone
              accept=".pdf,application/pdf"
              multiple
              compact
              label="Add More PDFs"
              onFilesAdded={(incoming) => void loadFiles(incoming)}
            />
          )}
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* MERGE PDF FILE ORDER LIST */}
      {slug === 'merge-pdf' && (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
          {files.map((file, idx) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-4 px-4 py-3.5 bg-[#FAFAFB] dark:bg-zinc-950/50 first:rounded-t-xl last:rounded-b-xl"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums w-6">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    {file.pageCount} page{file.pageCount === 1 ? '' : 's'} &middot;{' '}
                    {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveMergeFile(idx, -1)}
                  aria-label={`Move ${file.name} up`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === files.length - 1}
                  onClick={() => moveMergeFile(idx, 1)}
                  aria-label={`Move ${file.name} down`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((f) => f.id !== file.id))}
                  aria-label={`Remove ${file.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* SPLIT PDF OPTIONS */}
      {slug === 'split-pdf' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setSplitMode('ranges')}
              className={`rounded-lg px-4 py-2 text-sm font-medium border transition-colors ${
                splitMode === 'ranges'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              Split by custom ranges
            </button>
            <button
              type="button"
              onClick={() => setSplitMode('all')}
              className={`rounded-lg px-4 py-2 text-sm font-medium border transition-colors ${
                splitMode === 'all'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              Extract every page separately ({primaryFile.pageCount} PDFs)
            </button>
          </div>

          {splitMode === 'ranges' && (
            <div className="max-w-lg">
              <label
                htmlFor="split-range-input"
                className="block text-sm font-medium text-zinc-900 dark:text-zinc-100"
              >
                Page ranges (comma-separated for separate files)
              </label>
              <input
                id="split-range-input"
                type="text"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                placeholder="e.g., 1-2, 3-5, 6"
                className="mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm font-mono text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                Document has {primaryFile.pageCount} page{primaryFile.pageCount === 1 ? '' : 's'}.
                Each comma-separated group creates one PDF file.
              </p>
            </div>
          )}
        </div>
      )}

      {/* REMOVE / EXTRACT VISUAL PAGE GRID */}
      {(slug === 'remove-pages' || slug === 'extract-pages') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-md flex-1">
              <label
                htmlFor="quick-select-range"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                Quick select by page numbers (optional)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="quick-select-range"
                  type="text"
                  placeholder="e.g. 1, 3-5"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = (e.target as HTMLInputElement).value;
                      const parsed = parsePageSelection(val, primaryFile.pageCount);
                      if (parsed.error) setError(parsed.error);
                      else {
                        setError(null);
                        setSelectedPages(parsed.pages);
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
              <span className="font-mono tabular-nums">
                {selectedPages.length} selected
              </span>
              {selectedPages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedPages([])}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  Clear selection
                </button>
              )}
            </div>
          </div>

          {slug === 'extract-pages' && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={extractAsZip}
                onChange={(e) => setExtractAsZip(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-600"
              />
              Export each extracted page as a separate PDF inside a ZIP archive
            </label>
          )}

          {loadingPreview ? (
            <ToolProcessingBar label="Rendering page thumbnails locally..." progress={50} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: primaryFile.pageCount }, (_, idx) => idx + 1).map((pageNum) => {
                const isSelected = selectedPages.includes(pageNum);
                const thumb = thumbByPage.get(pageNum);
                const selectedBorder =
                  slug === 'remove-pages'
                    ? 'border-red-500 ring-2 ring-red-500/20 bg-red-50/40 dark:bg-red-950/20'
                    : 'border-indigo-600 ring-2 ring-indigo-600/20 bg-indigo-50/40 dark:bg-indigo-950/20';

                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => toggleSelectPage(pageNum)}
                    aria-pressed={isSelected}
                    className={`group flex flex-col items-center rounded-lg border p-2.5 text-left transition-colors ${
                      isSelected
                        ? selectedBorder
                        : 'border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 hover:border-zinc-400'
                    }`}
                  >
                    <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-zinc-200 dark:border-zinc-800 bg-white">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${pageNum} preview`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="font-mono text-xs text-zinc-400">Page {pageNum}</span>
                      )}
                    </div>
                    <div className="mt-2 flex w-full items-center justify-between text-xs">
                      <span className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                        Page {pageNum}
                      </span>
                      {isSelected && (
                        <span
                          className={
                            slug === 'remove-pages'
                              ? 'font-medium text-red-600 dark:text-red-400'
                              : 'font-medium text-indigo-600 dark:text-indigo-400'
                          }
                        >
                          {slug === 'remove-pages' ? 'Remove' : 'Keep'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REORDER PAGES GRID */}
      {slug === 'reorder-pages' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Move pages left or right to arrange your desired document order.
            </p>
            <button
              type="button"
              onClick={() => setPageOrder((prev) => [...prev].reverse())}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Reverse Order
            </button>
          </div>
          {loadingPreview ? (
            <ToolProcessingBar label="Rendering page thumbnails..." progress={50} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {pageOrder.map((origPage, idx) => {
                const thumb = thumbByPage.get(origPage);
                return (
                  <div
                    key={`${origPage}-${idx}`}
                    className="flex flex-col rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 p-2.5"
                  >
                    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-zinc-200 dark:border-zinc-800 bg-white">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb.dataUrl}
                          alt={`Original page ${origPage}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="font-mono text-xs text-zinc-400">P.{origPage}</span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                      <span>Pos {idx + 1}</span>
                      <span>Src {origPage}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveOrderItem(idx, -1)}
                        aria-label={`Move position ${idx + 1} left`}
                        className="flex-1 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pageOrder.length - 1}
                        onClick={() => moveOrderItem(idx, 1)}
                        aria-label={`Move position ${idx + 1} right`}
                        className="flex-1 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ROTATE PAGES GRID */}
      {slug === 'rotate-pdf' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => rotateAllPages(90)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate All 90&deg; Right
            </button>
            <button
              type="button"
              onClick={() => rotateAllPages(-90)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate All 90&deg; Left
            </button>
            <button
              type="button"
              onClick={() => rotateAllPages(180)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Rotate All 180&deg;
            </button>
          </div>

          {loadingPreview ? (
            <ToolProcessingBar label="Rendering page thumbnails..." progress={50} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: primaryFile.pageCount }, (_, idx) => idx + 1).map((pageNum) => {
                const deg = rotations[pageNum] || 0;
                const thumb = thumbByPage.get(pageNum);
                return (
                  <div
                    key={pageNum}
                    className="flex flex-col rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 p-2.5"
                  >
                    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-zinc-200 dark:border-zinc-800 bg-white p-2">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${pageNum} rotated ${deg} degrees`}
                          style={{ transform: `rotate(${deg}deg)` }}
                          className="max-h-full max-w-full object-contain transition-transform duration-150"
                        />
                      ) : (
                        <span className="font-mono text-xs text-zinc-400">Page {pageNum}</span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                      <span>Page {pageNum}</span>
                      <span>{deg}&deg;</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => rotateSinglePage(pageNum, -90)}
                        aria-label={`Rotate page ${pageNum} left`}
                        className="flex-1 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateSinglePage(pageNum, 90)}
                        aria-label={`Rotate page ${pageNum} right`}
                        className="flex-1 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ORGANIZE PDF FULL WORKSPACE */}
      {slug === 'organize-pdf' && (
        <div className="space-y-4">
          {loadingPreview ? (
            <ToolProcessingBar label="Loading document pages..." progress={55} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {organizeItems.map((item, idx) => (
                <div
                  key={item.uid}
                  className="flex flex-col rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 p-2.5"
                >
                  <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-zinc-200 dark:border-zinc-800 bg-white p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.thumbUrl}
                      alt={`${item.sourceName} page ${item.pageNumber}`}
                      style={{ transform: `rotate(${item.rotationDelta}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform duration-150"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="font-mono tabular-nums">#{idx + 1}</span>
                    <span className="truncate max-w-[90px]" title={item.sourceName}>
                      P.{item.pageNumber}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setOrganizeItems((prev) => {
                          const next = [...prev];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, moved);
                          return next;
                        })
                      }
                      aria-label={`Move page ${idx + 1} left`}
                      className="inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
                    >
                      <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === organizeItems.length - 1}
                      onClick={() =>
                        setOrganizeItems((prev) => {
                          const next = [...prev];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, moved);
                          return next;
                        })
                      }
                      aria-label={`Move page ${idx + 1} right`}
                      className="inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
                    >
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrganizeItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, rotationDelta: (it.rotationDelta + 90) % 360 } : it
                          )
                        )
                      }
                      aria-label={`Rotate page ${idx + 1}`}
                      className="inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <RotateCw className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrganizeItems((prev) => {
                          const clone = {
                            ...item,
                            uid: `${item.uid}-dup-${Date.now()}`,
                          };
                          const next = [...prev];
                          next.splice(idx + 1, 0, clone);
                          return next;
                        })
                      }
                      aria-label={`Duplicate page ${idx + 1}`}
                      className="inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrganizeItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Delete page ${idx + 1}`}
                      className="inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 py-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Action CTA / Progress / Output */}
      {processing ? (
        <ToolProcessingBar label="Processing PDF locally in your browser..." progress={progress} />
      ) : output ? (
        <ToolResultPanel output={output} onReset={handleReset} />
      ) : (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => void handleProcess()}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {slug === 'merge-pdf'
              ? 'Merge PDF'
              : slug === 'split-pdf'
              ? 'Split PDF'
              : slug === 'remove-pages'
              ? 'Remove Selected Pages'
              : slug === 'extract-pages'
              ? 'Extract Selected Pages'
              : slug === 'reorder-pages'
              ? 'Save Reordered PDF'
              : slug === 'rotate-pdf'
              ? 'Apply Rotations & Save'
              : 'Export Organized PDF'}
          </button>
        </div>
      )}
    </div>
  );
}
