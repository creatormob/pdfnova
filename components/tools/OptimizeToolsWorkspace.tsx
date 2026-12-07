'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { getPdfPageCount, optimizePdfStructuralBytes } from '@/lib/pdf-core-ops';
import { compressPdfBrowser } from '@/lib/pdf-browser-ops';
import {
  calculateCompressionStats,
  formatFileSize,
  hasPdfMagicHeader,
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

export function OptimizeToolsWorkspace({ slug }: { slug: string }) {
  const isOptimizeOnly = slug === 'optimize-pdf';

  const [fileInfo, setFileInfo] = useState<{
    name: string;
    size: number;
    bytes: Uint8Array;
    pageCount: number;
  } | null>(null);
  const [level, setLevel] = useState<'lossless' | 'balanced' | 'strong'>(
    slug === 'reduce-pdf-size' ? 'balanced' : 'balanced'
  );
  const [stripMetadata, setStripMetadata] = useState(true);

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

  const loadFile = useCallback(
    async (incoming: File[]) => {
      const file = incoming[0];
      if (!file) return;
      setError(null);
      if (output?.url) {
        URL.revokeObjectURL(output.url);
        setOutput(null);
      }

      const check = validateUploadedFile(file, ['pdf']);
      if (!check.valid) {
        setError(check.error || 'Please upload a valid PDF file.');
        return;
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!hasPdfMagicHeader(bytes)) {
        setError(`"${file.name}" is not a valid PDF document.`);
        return;
      }

      try {
        const pageCount = await getPdfPageCount(bytes);
        setFileInfo({ name: file.name, size: file.size, bytes, pageCount });
      } catch {
        setError(
          `Could not open "${file.name}". If it requires a password, run Unlock PDF first.`
        );
      }
    },
    [output]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const handedOff = consumeHandoffFiles();
      if (handedOff.length > 0) {
        void loadFile(handedOff);
      }
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReset = () => {
    if (output?.url) URL.revokeObjectURL(output.url);
    setOutput(null);
    setFileInfo(null);
    setError(null);
    setProgress(0);
  };

  const handleRun = async () => {
    if (!fileInfo) return;
    setError(null);
    setProcessing(true);
    setProgress(15);

    try {
      if (isOptimizeOnly) {
        const outBytes = await optimizePdfStructuralBytes(fileInfo.bytes, stripMetadata);
        const stats = calculateCompressionStats(fileInfo.size, outBytes.byteLength);
        setProgress(100);
        const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        setOutput({
          blob,
          url,
          filename: sanitizeFilename(fileInfo.name, 'optimized', 'pdf'),
          sizeBytes: outBytes.byteLength,
          summary: stats.smaller
            ? `Reduced from ${formatFileSize(fileInfo.size)} to ${formatFileSize(outBytes.byteLength)} (${stats.percentSaved}% saved).`
            : `Rebuilt clean PDF structure (${formatFileSize(outBytes.byteLength)}).`,
          secondaryDetail: stripMetadata
            ? 'Document author, creator, and producer metadata fields were stripped.'
            : 'Compact object streams enabled while preserving document title.',
        });
      } else {
        const res = await compressPdfBrowser(fileInfo.bytes, level, (p) => setProgress(p));
        const blob = new Blob([res.outputBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        setOutput({
          blob,
          url,
          filename: sanitizeFilename(fileInfo.name, 'compressed', 'pdf'),
          sizeBytes: res.outputSize,
          summary: res.smaller
            ? `Reduced from ${formatFileSize(res.originalSize)} to ${formatFileSize(res.outputSize)} (${res.percentSaved}% smaller).`
            : `Original: ${formatFileSize(res.originalSize)} · Output: ${formatFileSize(res.outputSize)}.`,
          secondaryDetail: res.note,
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Optimization failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (!fileInfo) {
    return (
      <div className="space-y-4">
        <ToolErrorBanner message={error} onDismiss={() => setError(null)} />
        <ToolDropzone
          accept=".pdf,application/pdf"
          label="Drop your PDF file to optimize"
          onFilesAdded={(incoming) => void loadFile(incoming)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ToolErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{fileInfo.name}</p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {fileInfo.pageCount} page{fileInfo.pageCount === 1 ? '' : 's'} &middot; Original size:{' '}
            {formatFileSize(fileInfo.size)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
      </div>

      {isOptimizeOnly ? (
        <div className="space-y-3">
          <label className="flex items-start gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-600"
            />
            <div>
              <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                Strip hidden metadata (Author, Creator, Producer, Keywords)
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Recommended before sharing contracts, resumes, or invoices externally.
              </p>
            </div>
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(
            [
              {
                id: 'lossless',
                title: 'Lossless Cleanup',
                desc: 'Preserves 100% vector text and links while removing redundant internal objects.',
                meta: 'Best for text PDFs',
              },
              {
                id: 'balanced',
                title: 'Balanced Compression',
                desc: 'Optimizes heavy pages at 132 DPI JPEG quality for strong savings and sharp legibility.',
                meta: 'Recommended',
              },
              {
                id: 'strong',
                title: 'Maximum Reduction',
                desc: 'Aggressive 92 DPI re-encoding to fit strict email and portal size caps.',
                meta: 'Smallest file size',
              },
            ] as const
          ).map((opt) => {
            const active = level === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLevel(opt.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{opt.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {opt.desc}
                </p>
                <p className="mt-3 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {opt.meta}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {processing ? (
        <ToolProcessingBar label="Optimizing PDF locally in your browser..." progress={progress} />
      ) : output ? (
        <ToolResultPanel output={output} onReset={handleReset} />
      ) : (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => void handleRun()}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {isOptimizeOnly ? 'Optimize PDF' : 'Compress PDF'}
          </button>
        </div>
      )}
    </div>
  );
}
